#!/usr/bin/python3
"""Private IBus bridge. Text is transient and is never logged or persisted."""
import json
import os
from pathlib import Path
import re
import socket
import sys

directory = (Path('/run/phone-desktop/input') if os.environ.get('PHONE_INPUT') == '1'
             else Path.home() / '.cache' / 'input-method')
socket_path = directory / 'input.sock'
limit = 32768


def read_stdin_request():
    data = sys.stdin.buffer.readline(limit + 1)
    if not data:
        raise EOFError
    if len(data) > limit or not data.endswith(b'\n'):
        raise ValueError('Invalid input request')
    return data


def request():
    data = read_stdin_request()
    with socket.socket(socket.AF_UNIX) as client:
        client.settimeout(3)
        client.connect(str(socket_path))
        client.sendall(data)
        result = client.makefile('rb').readline(limit + 1)
    if len(result) > limit or not result.endswith(b'\n'):
        raise ValueError('Invalid input response')
    sys.stdout.buffer.write(result)
    sys.stdout.buffer.flush()


if __name__ == '__main__' and sys.argv[1:] == ['--request']:
    try:
        request()
    except (OSError, ValueError, EOFError):
        print('{"available":false}')
    sys.exit(0)

if __name__ == '__main__' and sys.argv[1:] == ['--relay']:
    # One authorized caller sends consecutive requests, one line each, over a
    # persistent Unix socket so keystrokes pay neither process nor connect cost.
    conn = None
    reader = None

    def close_conn():
        global conn, reader
        if reader is not None:
            try:
                reader.close()
            except OSError:
                pass
            reader = None
        if conn is not None:
            try:
                conn.close()
            except OSError:
                pass
            conn = None

    while True:
        try:
            data = read_stdin_request()
        except EOFError:
            close_conn()
            break
        except ValueError:
            close_conn()
            sys.exit(1)
        replied = False
        for _ in range(2):
            try:
                if conn is None:
                    conn = socket.socket(socket.AF_UNIX)
                    conn.settimeout(3)
                    conn.connect(str(socket_path))
                    reader = conn.makefile('rb')
                conn.sendall(data)
                result = reader.readline(limit + 1)
                if not result or len(result) > limit or not result.endswith(b'\n'):
                    raise OSError('Invalid or closed input response')
                sys.stdout.buffer.write(result)
                sys.stdout.buffer.flush()
                replied = True
                break
            except OSError:
                close_conn()
        if not replied:
            print('{"available":false}', flush=True)
    sys.exit(0)

import gi
import secrets
import socketserver
import subprocess
import threading
import time

gi.require_version('IBus', '1.0')
from gi.repository import IBus, GLib

IBus.init()
active = None
engines = []
probe_key = 0xffd5  # F24: consumed by this engine to refresh Chromium's caret.
probe_wait = 0.12  # Longest wait for the probe key before a field counts as unavailable.
probe_fresh_for = 2.0  # Skip redundant F24 probe on begin/insert right after a fresh check.
status_fresh_for = 0.20  # Coalesce overlapping status polls without re-injecting F24.
probe_keycode = None
probe_xdisplay = None
probe_xtest = None
probe_xpress = None
probe_xrelease = None
activity_sock = None


def prepare_probe():
    # xdotool temporarily maps an absent keysym and immediately restores it.
    # GTK can then receive NoSymbol on later probes. Reserve one otherwise
    # empty keycode for this private virtual display's lifetime instead.
    global probe_keycode, probe_xdisplay, probe_xtest, probe_xpress, probe_xrelease
    try:
        mapping = subprocess.check_output(['xmodmap', '-pke'], text=True)
        empty = []
        chosen = None
        for line in mapping.splitlines():
            match = re.fullmatch(r'keycode\s+(\d+)\s*=\s*(.*)', line)
            if not match:
                continue
            code = int(match[1])
            symbols = match[2].split()
            if symbols and symbols[0] == 'F24':
                chosen = code
                break
            if code >= 128 and not symbols:
                empty.append(code)
        if chosen is None:
            if not empty:
                return False
            chosen = max(empty)
            subprocess.run(['xmodmap', '-e', f'keycode {chosen} = F24'],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        probe_keycode = chosen
        try:
            from Xlib import X, display as xdisplay
            from Xlib.ext import xtest
            dpy = xdisplay.Display()
            if dpy.query_extension('XTEST') is not None:
                probe_xdisplay = dpy
                probe_xtest = xtest
                probe_xpress = X.KeyPress
                probe_xrelease = X.KeyRelease
            else:
                dpy.close()
        except Exception:
            probe_xdisplay = None
        return True
    except (OSError, subprocess.SubprocessError):
        return False


def send_probe_key():
    # Called exclusively on the GLib main thread. In-process XTest avoids
    # forking xdotool (~15ms) on every caret poll or composition start.
    global probe_xdisplay
    if probe_xdisplay is not None and probe_keycode is not None:
        try:
            probe_xtest.fake_input(probe_xdisplay, probe_xpress, probe_keycode)
            probe_xtest.fake_input(probe_xdisplay, probe_xrelease, probe_keycode)
            probe_xdisplay.flush()
            return
        except Exception:
            try:
                probe_xdisplay.close()
            except Exception:
                pass
            probe_xdisplay = None
    subprocess.Popen(['xdotool', 'key', '--delay', '0', 'F24'],
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def notify_display_activity():
    # Wake display-governor to 60 Hz during IME preedit/commit, which otherwise
    # bypasses X11 RawKeyPress events and leaves the display at 30/20 Hz.
    global activity_sock
    path = os.environ.get('DISPLAY_ACTIVITY_SOCKET')
    if not path:
        return
    for _ in range(2):
        try:
            if activity_sock is None:
                s = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
                s.setblocking(False)
                s.connect(path)
                activity_sock = s
            activity_sock.send(b'\x01')
            return
        except BlockingIOError:
            return
        except OSError:
            if activity_sock is not None:
                try:
                    activity_sock.close()
                except OSError:
                    pass
                activity_sock = None


probe_ready = prepare_probe()


class Engine(IBus.Engine):
    __gtype_name__ = 'BridgeInputEngine'

    def __init__(self, **args):
        super().__init__(**args)
        self.context = ''
        self.session = ''
        self.sequence = -1
        self.rect = None
        self.purpose = 0
        self.probing = False
        self.probe_seen = False
        self.probe_timer = 0
        self.probe_waiters = []
        self.reachable = False
        self.probed_at = 0.0
        self.updated = 0

    def clear(self):
        self.update_preedit_text(IBus.Text.new_from_string(''), 0, False)
        self.session = ''
        self.sequence = -1

    def cancel_probe(self, reachable=False):
        if self.probe_timer:
            GLib.source_remove(self.probe_timer)
            self.probe_timer = 0
        self.probing = False
        self.reachable = reachable
        if reachable:
            self.probed_at = time.monotonic()
        waiters, self.probe_waiters = self.probe_waiters[:], []
        for waiter in waiters:
            GLib.idle_add(waiter)

    def do_focus_in(self):
        global active
        if active is not self:
            self.context = secrets.token_hex(16)
            self.rect = None
            self.reachable = False
            self.probed_at = 0.0
            active = self

    def do_focus_in_id(self, path, client):
        # A single engine can be reused for different application fields.
        global active
        if self.context_path != str(path):
            self.clear()
            self.context = secrets.token_hex(16)
            self.rect = None
            self.probed_at = 0.0
        self.context_path = str(path)
        self.do_focus_in()

    context_path = ''

    def do_focus_out(self):
        global active
        self.clear()
        self.rect = None
        self.probed_at = 0.0
        if active is self:
            active = None
        self.cancel_probe(False)

    def do_focus_out_id(self, path):
        self.do_focus_out()

    def do_reset(self):
        self.clear()
        self.context = secrets.token_hex(16)
        self.reachable = False
        self.probed_at = 0.0

    def do_set_cursor_location(self, x, y, width, height):
        self.rect = [x, y, width, height]

    def do_set_content_type(self, purpose, hints):
        self.purpose = int(purpose)

    def do_process_key_event(self, keyval, keycode, state):
        if self.probing and keyval == probe_key:
            self.probe_seen = True
            self.cancel_probe(self is active)
            return True
        return False


bus = IBus.Bus()
if not bus.is_connected():
    raise RuntimeError('Private input bus unavailable')


class Factory(IBus.Factory):
    def do_create_engine(self, name):
        options = dict(connection=bus.get_connection(),
                       object_path='/org/freedesktop/IBus/HostInput/' + str(len(engines)))
        # Older IBus releases use the original per-context focus signals.
        # Newer IBus can reuse engines and supplies the explicit focus ID.
        if IBus.Engine.find_property('has-focus-id') is not None:
            options['has_focus_id'] = True
        engine = Engine(**options)
        engines.append(engine)
        return engine


factory = Factory(connection=bus.get_connection(), object_path=IBus.PATH_FACTORY)
component = IBus.Component(name='org.freedesktop.IBus.HostInput', description='Host input',
                           version='1', license='MIT', author='', homepage='',
                           command_line='', textdomain='')
component.add_engine(IBus.EngineDesc(name='host-input', longname='Host Input',
                                   description='Host input transport', language='en',
                                   license='MIT', author='', icon='', layout='us'))
if not bus.register_component(component):
    raise RuntimeError('Private input engine unavailable')


def snapshot(engine):
    if engine is None or engine is not active or not engine.reachable or engine.purpose in (8, 9):
        return {'available': False}
    return {'available': True, 'context': engine.context, 'rect': engine.rect}


def utf16_index(text, offset):
    if type(offset) is not int or offset < 0:
        raise ValueError('Invalid input range')
    data = text.encode('utf-16-le')
    if offset * 2 > len(data):
        raise ValueError('Invalid input range')
    return len(data[:offset * 2].decode('utf-16-le'))


def apply(value):
    engine = active
    mode = value.get('mode')
    if mode in ('phone-status', 'phone-text', 'phone-char') and os.environ.get('PHONE_INPUT') == '1':
        if engine is None or not engine.reachable or not engine.context:
            return {'available': False}
        password = engine.purpose in (8, 9)
        if mode == 'phone-status':
            return {'available': True, 'context': engine.context, 'password': password}
        text = value.get('text', '')
        if engine.context != value.get('context') or not isinstance(text, str) or not text:
            return {'available': False}
        if mode == 'phone-text' and (password or len(text.encode()) > 8192):
            return {'available': False}
        if mode == 'phone-char' and (len(text) != 1 or not (' ' <= text <= '~')):
            return {'available': False}
        notify_display_activity()
        engine.commit_text(IBus.Text.new_from_string(text))
        return {'available': True}
    if mode == 'status':
        if engine is not None and engine.session and value.get('session') == engine.session:
            engine.updated = time.monotonic()
        return snapshot(engine)
    if mode == 'insert':
        if not snapshot(engine)['available']:
            return {'available': False}
        if value.get('context') != engine.context:
            raise ValueError('Input target changed')
        text = value.get('text', '')
        if not isinstance(text, str) or len(text.encode('utf-8')) > 8192:
            raise ValueError('Input text too large')
        notify_display_activity()
        engine.clear()
        if text:
            engine.commit_text(IBus.Text.new_from_string(text))
        return snapshot(engine)
    session = value.get('session', '')
    sequence = value.get('sequence')
    if not isinstance(session, str) or not re.fullmatch('[a-f0-9]{32}', session):
        raise ValueError('Invalid input session')
    if type(sequence) is not int or sequence < 0:
        raise ValueError('Invalid input sequence')
    if mode == 'cancel':
        # Cleanup can target an older field; it must never clear a newer session.
        for old in engines:
            if old.session == session and sequence > old.sequence:
                old.clear()
        return {'available': False}
    if not snapshot(engine)['available']:
        return {'available': False}
    if mode == 'begin':
        if value.get('context') != engine.context:
            raise ValueError('Input target changed')
        notify_display_activity()
        engine.clear()
        engine.session = session
        engine.sequence = sequence
        engine.updated = time.monotonic()
        return snapshot(engine)
    if engine.session != session or sequence <= engine.sequence:
        raise ValueError('Input session expired')
    text = value.get('text', '')
    if not isinstance(text, str) or len(text.encode('utf-8')) > 8192:
        raise ValueError('Input text too large')
    if mode == 'update':
        start = utf16_index(text, value.get('selectionStart', 0))
        end = utf16_index(text, value.get('selectionEnd', 0))
        if end < start:
            raise ValueError('Invalid input range')
        notify_display_activity()
        preedit = IBus.Text.new_from_string(text)
        preedit.append_attribute(IBus.AttrType.UNDERLINE, IBus.AttrUnderline.SINGLE, 0, len(text))
        if end > start:
            preedit.append_attribute(IBus.AttrType.BACKGROUND, 0x3584e4, start, end)
            preedit.append_attribute(IBus.AttrType.FOREGROUND, 0xffffff, start, end)
        engine.update_preedit_text_with_mode(preedit, end, bool(text), IBus.PreeditFocusMode.CLEAR)
        engine.sequence = sequence
        engine.updated = time.monotonic()
    elif mode == 'commit':
        notify_display_activity()
        engine.clear()
        if text:
            engine.commit_text(IBus.Text.new_from_string(text))
    else:
        raise ValueError('Invalid input mode')
    return snapshot(engine)


class Handler(socketserver.StreamRequestHandler):
    def handle(self):
        while True:
            self.connection.settimeout(None)
            try:
                line = self.rfile.readline(limit + 1)
                if not line:
                    break
                if len(line) > limit or not line.endswith(b'\n'):
                    raise ValueError('Invalid input request')
                value = json.loads(line)
                if not isinstance(value, dict):
                    raise ValueError('Invalid input request')
                done = threading.Event()
                result = {}

                def dispatch():
                    try:
                        result.update(apply(value))
                    except UnicodeError:
                        result.update(error='Invalid input range')
                    except ValueError as error:
                        # All ValueErrors above contain fixed protocol messages.
                        # Never include an exception that can contain input text.
                        result.update(error=str(error))
                    finally:
                        done.set()
                    return False

                def probe():
                    engine = active
                    mode = value.get('mode')
                    desktop_probe = (os.environ.get('PHONE_INPUT') == '1' and
                                     mode in ('phone-status', 'phone-text', 'phone-char'))
                    ordinary_probe = mode in ('status', 'begin', 'insert') and engine is not None and engine.purpose not in (8, 9)
                    # Skip redundant F24 probe on status/begin/insert when verified very recently.
                    if (ordinary_probe and engine.reachable and engine.context and not engine.probing and
                            ((mode == 'status' and time.monotonic() - engine.probed_at < status_fresh_for) or
                             (mode in ('begin', 'insert') and value.get('context') == engine.context and
                              time.monotonic() - engine.probed_at < probe_fresh_for))):
                        dispatch()
                        return False
                    if probe_ready and engine is not None and (desktop_probe or ordinary_probe):
                        engine.probe_waiters.append(dispatch)
                        if not engine.probing:
                            engine.probing = True
                            engine.probe_seen = False

                            def timeout_probe():
                                engine.probe_timer = 0
                                if engine.probing:
                                    engine.cancel_probe(engine.probe_seen and engine is active)
                                return False

                            engine.probe_timer = GLib.timeout_add(int(probe_wait * 1000), timeout_probe)
                            send_probe_key()
                    else:
                        dispatch()
                    return False

                GLib.idle_add(probe)
                if not done.wait(2):
                    result = {'error': 'Input bridge timed out'}
                self.connection.settimeout(3)
                self.wfile.write((json.dumps(result, separators=(',', ':')) + '\n').encode())
                self.wfile.flush()
            except (OSError, ValueError):
                break


class Server(socketserver.ThreadingUnixStreamServer):
    daemon_threads = True


directory.mkdir(mode=0o700, parents=True, exist_ok=True)
os.chmod(directory, 0o700)
socket_path.unlink(missing_ok=True)
server = Server(str(socket_path), Handler)
os.chmod(socket_path, 0o600)
threading.Thread(target=server.serve_forever, daemon=True).start()


def activate():
    def finish(source, result):
        if source.set_global_engine_async_finish(result):
            (directory / 'ready').touch(mode=0o600)
    bus.set_global_engine_async('host-input', 10000, None, finish)
    return False


def expire():
    for engine in engines:
        if engine.session and time.monotonic() - engine.updated > 10:
            engine.clear()
    return True


GLib.timeout_add(200, activate)
GLib.timeout_add_seconds(1, expire)
GLib.MainLoop().run()

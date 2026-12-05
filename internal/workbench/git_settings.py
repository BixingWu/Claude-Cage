#!/usr/bin/env python3
import json
import os
import pty
import re
import select
import shutil
import signal
import stat
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HOOK_SCRIPT = """#!/bin/sh
set -eu

# Chain into any repository-local pre-push hook first so project hooks keep working.
git_dir=$(git rev-parse --git-dir 2>/dev/null || true)
local_hook=""
if [ -n "$git_dir" ] && [ -x "$git_dir/hooks/pre-push" ]; then
  case "$git_dir/hooks/pre-push" in
    "$HOME/.config/workbench/git-hooks/"*) ;;
    *) local_hook="$git_dir/hooks/pre-push" ;;
  esac
fi

stdin_buf=$(cat)
if [ -n "$local_hook" ]; then
  printf '%s' "$stdin_buf" | "$local_hook" "$@" || exit $?
fi

zero="0000000000000000000000000000000000000000"
zero64="0000000000000000000000000000000000000000000000000000000000000000"

is_zero() {
  [ "$1" = "$zero" ] || [ "$1" = "$zero64" ]
}

if [ -n "$stdin_buf" ]; then
  printf '%s\n' "$stdin_buf" | while IFS=' ' read -r local_ref local_oid remote_ref remote_oid; do
    [ -n "${remote_ref:-}" ] || continue
    case "$remote_ref" in
      refs/heads/main|refs/heads/master)
        echo "[Git Guard] Direct push to protected branch (${remote_ref#refs/heads/}) blocked. Push a feature branch and open a PR, or disable push protection in Settings." >&2
        exit 1
        ;;
    esac
    if is_zero "$local_oid"; then
      echo "[Git Guard] Remote ref deletion ($remote_ref) blocked while push protection is enabled." >&2
      exit 1
    fi
    if [ -n "${remote_oid:-}" ] && ! is_zero "$remote_oid"; then
      if ! git merge-base --is-ancestor "$remote_oid" "$local_oid" 2>/dev/null; then
        echo "[Git Guard] Non-fast-forward / force push to $remote_ref blocked while push protection is enabled." >&2
        exit 1
      fi
    fi
  done
fi
"""

DEVICE_WORKER = r"""
import json, os, pty, re, select, signal, subprocess, sys, time
from pathlib import Path

state_file = Path(sys.argv[1])
code_re = re.compile(r"\b([A-Z0-9]{4}-[A-Z0-9]{4})\b")
ansi_re = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")

def write_state(data):
    tmp = state_file.with_suffix(".tmp")
    tmp.write_text(json.dumps(data), encoding="utf-8")
    os.chmod(tmp, 0o600)
    tmp.replace(state_file)

master, slave = pty.openpty()
env = dict(os.environ)
env["BROWSER"] = env.get("BROWSER") or "/usr/local/bin/xdg-open"
env["GH_PROMPT_DISABLED"] = "0"
proc = subprocess.Popen(
    ["gh", "auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--web", "--insecure-storage"],
    stdin=slave,
    stdout=slave,
    stderr=slave,
    env=env,
    close_fds=True,
)
os.close(slave)

state = {
    "active": True,
    "pid": os.getpid(),
    "child_pid": proc.pid,
    "user_code": "",
    "verification_uri": "https://github.com/login/device",
    "error": "",
    "started_at": int(time.time()),
}
write_state(state)

def cleanup(*_):
    try:
        proc.terminate()
    except OSError:
        pass
    state["active"] = False
    write_state(state)
    sys.exit(0)

signal.signal(signal.SIGTERM, cleanup)
signal.signal(signal.SIGINT, cleanup)

buf = ""
sent_enter = False
deadline = time.time() + 600

try:
    while time.time() < deadline:
        if proc.poll() is not None:
            break
        r, _, _ = select.select([master], [], [], 0.4)
        if master in r:
            try:
                chunk = os.read(master, 4096).decode("utf-8", errors="replace")
            except OSError:
                break
            if not chunk:
                break
            buf += ansi_re.sub("", chunk)
            if not state["user_code"]:
                m = code_re.search(buf)
                if m:
                    state["user_code"] = m.group(1)
                    write_state(state)
                    try:
                        subprocess.Popen(
                            ["/usr/local/bin/xdg-open", state["verification_uri"]],
                            stdin=subprocess.DEVNULL,
                            stdout=subprocess.DEVNULL,
                            stderr=subprocess.DEVNULL,
                            close_fds=True,
                        )
                    except OSError:
                        pass
            if not sent_enter and "Press Enter" in buf:
                try:
                    os.write(master, b"\n")
                    sent_enter = True
                except OSError:
                    pass
    if proc.poll() is None:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
        state["error"] = "GitHub 授权超时，请重试"
    elif proc.returncode == 0:
        subprocess.run(
            ["gh", "auth", "setup-git", "--hostname", "github.com"],
            capture_output=True,
            text=True,
            timeout=10,
            env=env,
        )
    else:
        tail = [line.strip() for line in buf.splitlines() if line.strip()]
        state["error"] = tail[-1] if tail else "GitHub 授权未完成"
finally:
    try:
        os.close(master)
    except OSError:
        pass
    state["active"] = False
    write_state(state)
"""


def home_dir() -> Path:
    return Path.home()


def hooks_dir() -> Path:
    return home_dir() / ".config" / "workbench" / "git-hooks"


def share_flag_file() -> Path:
    return home_dir() / ".config" / "workbench" / "share-git-desktops"


def device_state_file() -> Path:
    return home_dir() / ".cache" / "workbench" / "gh-device-flow" / "state.json"


def run(args, input_text=None, timeout=10):
    return subprocess.run(
        args,
        input=input_text,
        capture_output=True,
        text=True,
        timeout=timeout,
    )


def git_get(key: str) -> str:
    res = run(["git", "config", "--global", "--get", key])
    return res.stdout.strip() if res.returncode == 0 else ""


def git_get_all(key: str) -> list[str]:
    res = run(["git", "config", "--global", "--get-all", key])
    if res.returncode != 0:
        return []
    return [line.strip() for line in res.stdout.splitlines() if line.strip()]


def git_set_or_unset(key: str, value: str) -> None:
    value = value.strip()
    if value:
        res = run(["git", "config", "--global", key, value])
        if res.returncode != 0:
            raise RuntimeError(res.stderr.strip() or f"Failed to set {key}")
    else:
        res = run(["git", "config", "--global", "--unset-all", key])
        if res.returncode not in (0, 5):
            raise RuntimeError(res.stderr.strip() or f"Failed to unset {key}")


def set_https_instead_of_ssh(enabled: bool) -> None:
    key = "url.https://github.com/.insteadOf"
    run(["git", "config", "--global", "--unset-all", key])
    if enabled:
        for prefix in ("git@github.com:", "ssh://git@github.com/"):
            res = run(["git", "config", "--global", "--add", key, prefix])
            if res.returncode != 0:
                raise RuntimeError(res.stderr.strip() or "Failed to configure HTTPS URL rewrite")


def set_push_guardrail(enabled: bool) -> None:
    hdir = hooks_dir()
    hook = hdir / "pre-push"
    current = git_get("core.hooksPath")
    managed_paths = {str(hdir), "~/.config/workbench/git-hooks"}
    if enabled:
        hdir.mkdir(mode=0o700, parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(prefix=".pre-push.", dir=hdir)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(HOOK_SCRIPT)
            os.chmod(tmp_name, 0o755)
            os.replace(tmp_name, hook)
        except BaseException:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise
        res = run(["git", "config", "--global", "core.hooksPath", str(hdir)])
        if res.returncode != 0:
            raise RuntimeError(res.stderr.strip() or "Failed to configure core.hooksPath")
    else:
        if current in managed_paths:
            run(["git", "config", "--global", "--unset-all", "core.hooksPath"])
        try:
            hook.unlink()
        except FileNotFoundError:
            pass


def set_share_desktops(enabled: bool) -> None:
    flag = share_flag_file()
    if enabled:
        flag.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        flag.write_text("1\n", encoding="utf-8")
        os.chmod(flag, 0o600)
    else:
        try:
            flag.unlink()
        except FileNotFoundError:
            pass


def pid_alive(pid: int) -> bool:
    if not isinstance(pid, int) or pid <= 1:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def stop_device_flow() -> None:
    sf = device_state_file()
    if not sf.is_file():
        return
    try:
        data = json.loads(sf.read_text(encoding="utf-8"))
    except Exception:
        data = {}
    for key in ("child_pid", "pid"):
        pid = data.get(key)
        if isinstance(pid, int) and pid > 1:
            try:
                os.kill(pid, signal.SIGTERM)
            except OSError:
                pass
    try:
        sf.unlink()
    except OSError:
        pass


def read_device_flow(logged_in: bool) -> dict:
    default = {"active": False, "user_code": "", "verification_uri": "https://github.com/login/device", "error": ""}
    sf = device_state_file()
    if not sf.is_file():
        return default
    if logged_in:
        stop_device_flow()
        return default
    try:
        data = json.loads(sf.read_text(encoding="utf-8"))
    except Exception:
        return default
    active = bool(data.get("active")) and pid_alive(data.get("pid"))
    if not active and data.get("active"):
        data["active"] = False
    return {
        "active": active,
        "user_code": str(data.get("user_code") or ""),
        "verification_uri": str(data.get("verification_uri") or "https://github.com/login/device"),
        "error": "" if active else str(data.get("error") or ""),
    }


def read_github_status() -> dict:
    out = {"logged_in": False, "login": "", "git_protocol": "", "scopes": ""}
    if not shutil.which("gh"):
        return out
    res = run(["gh", "auth", "status", "--hostname", "github.com", "--json", "hosts"], timeout=8)
    if res.returncode != 0 or not res.stdout.strip():
        return out
    try:
        payload = json.loads(res.stdout)
        entries = (payload.get("hosts") or {}).get("github.com") or []
    except Exception:
        return out
    chosen = None
    for item in entries:
        if isinstance(item, dict) and item.get("state") == "success":
            if item.get("active"):
                chosen = item
                break
            if chosen is None:
                chosen = item
    if chosen:
        out["logged_in"] = True
        out["login"] = str(chosen.get("login") or "")
        out["git_protocol"] = str(chosen.get("gitProtocol") or "")
        out["scopes"] = str(chosen.get("scopes") or "")
    return out


def collect_status() -> dict:
    git_ok = bool(shutil.which("git"))
    gh_ok = bool(shutil.which("gh"))
    hdir = hooks_dir()
    hook = hdir / "pre-push"
    instead = git_get_all("url.https://github.com/.insteadOf") if git_ok else []
    hooks_path = git_get("core.hooksPath") if git_ok else ""
    guard_on = (
        hooks_path in {str(hdir), "~/.config/workbench/git-hooks"}
        and hook.is_file()
        and bool(hook.stat().st_mode & stat.S_IXUSR)
    )
    gh = read_github_status() if gh_ok else {"logged_in": False, "login": "", "git_protocol": "", "scopes": ""}
    return {
        "vm_ready": True,
        "git_installed": git_ok,
        "gh_installed": gh_ok,
        "user_name": git_get("user.name") if git_ok else "",
        "user_email": git_get("user.email") if git_ok else "",
        "https_instead_of_ssh": "git@github.com:" in instead,
        "push_guardrail": guard_on,
        "share_desktops": share_flag_file().is_file(),
        "github": gh,
        "device_flow": read_device_flow(gh["logged_in"]),
    }


def start_device_flow() -> dict:
    if not shutil.which("gh"):
        raise RuntimeError("环境内未安装 GitHub CLI (gh)，请先更新环境工具")
    stop_device_flow()
    sf = device_state_file()
    sf.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    subprocess.Popen(
        [sys.executable, "-I", "-c", DEVICE_WORKER, str(sf)],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
        close_fds=True,
    )
    deadline = time.time() + 4.0
    while time.time() < deadline:
        if sf.is_file():
            try:
                data = json.loads(sf.read_text(encoding="utf-8"))
                if data.get("user_code") or not data.get("active"):
                    break
            except Exception:
                pass
        time.sleep(0.12)
    return collect_status()


def main() -> None:
    raw = sys.stdin.read()
    req = json.loads(raw) if raw.strip() else {"action": "status"}
    action = req.get("action") or "status"

    if action == "status":
        print(json.dumps(collect_status()))
        return

    if action == "save":
        if not shutil.which("git"):
            raise RuntimeError("环境内未安装 Git")
        if "user_name" in req:
            git_set_or_unset("user.name", str(req.get("user_name") or ""))
        if "user_email" in req:
            git_set_or_unset("user.email", str(req.get("user_email") or ""))
        if "https_instead_of_ssh" in req:
            set_https_instead_of_ssh(bool(req.get("https_instead_of_ssh")))
        if "push_guardrail" in req:
            set_push_guardrail(bool(req.get("push_guardrail")))
        if "share_desktops" in req:
            set_share_desktops(bool(req.get("share_desktops")))
        print(json.dumps(collect_status()))
        return

    if action == "github_login_web":
        print(json.dumps(start_device_flow()))
        return

    if action == "github_cancel_login":
        stop_device_flow()
        print(json.dumps(collect_status()))
        return

    if action == "github_login_token":
        if not shutil.which("gh"):
            raise RuntimeError("环境内未安装 GitHub CLI (gh)，请先更新环境工具")
        token = str(req.get("token") or "").strip()
        if not token:
            raise RuntimeError("请输入有效的 GitHub Personal Access Token")
        stop_device_flow()
        res = run(
            ["gh", "auth", "login", "--hostname", "github.com", "--git-protocol", "https", "--insecure-storage", "--with-token"],
            input_text=token + "\n",
            timeout=20,
        )
        if res.returncode != 0:
            msg = (res.stderr or res.stdout or "").strip()
            raise RuntimeError(msg or "GitHub Token 验证失败，请检查权限范围（至少需 repo、read:org）")
        run(["gh", "auth", "setup-git", "--hostname", "github.com"], timeout=10)
        print(json.dumps(collect_status()))
        return

    if action == "github_logout":
        stop_device_flow()
        if shutil.which("gh"):
            res = run(["gh", "auth", "logout", "--hostname", "github.com"], input_text="y\n", timeout=10)
            if res.returncode != 0:
                hosts_yml = home_dir() / ".config" / "gh" / "hosts.yml"
                try:
                    hosts_yml.unlink()
                except FileNotFoundError:
                    pass
        print(json.dumps(collect_status()))
        return

    raise RuntimeError(f"Unsupported git action: {action}")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        sys.stderr.write(str(exc) + "\n")
        sys.exit(1)

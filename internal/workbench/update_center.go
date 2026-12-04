package workbench

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"sync"
	"time"

	"github.com/Lee-xeo/Claude-Cage/internal/appupdate"
	"github.com/Lee-xeo/Claude-Cage/internal/cage"
)

const (
	updateCenterCacheTTL = 30 * time.Minute
	updateCenterRetryTTL = 60 * time.Second
)

type updateCenterItem struct {
	ID      string `json:"id"`
	Kind    string `json:"kind"`
	Title   string `json:"title"`
	Current string `json:"current,omitempty"`
	Latest  string `json:"latest,omitempty"`
	Action  string `json:"action"`
	URL     string `json:"url,omitempty"`
}

type updateCenterSnapshot struct {
	CheckedAt int64              `json:"checked_at"`
	Items     []updateCenterItem `json:"items"`
}

type guestToolUpdate struct {
	Installed       bool   `json:"installed"`
	Current         string `json:"current"`
	Latest          string `json:"latest"`
	UpdateAvailable bool   `json:"update_available"`
}

type guestUpdateProbeResult struct {
	ClaudeDesktop guestToolUpdate `json:"claude_desktop"`
	ClaudeCode    guestToolUpdate `json:"claude_code"`
}

const guestUpdateProbeScript = `bash -lc '
set -a
if [ -f /etc/workbench/environment ]; then
  source /etc/workbench/environment
elif [ -f /etc/claude-cage/environment ]; then
  source /etc/claude-cage/environment
fi
set +a
python3 - <<"CAGE_UPDATE_PROBE"
import concurrent.futures, gzip, json, os, re, shutil, subprocess
from pathlib import Path

def run_cmd(args, timeout=5, env=None):
    try:
        return subprocess.run(args, capture_output=True, text=True, timeout=timeout, env=env)
    except (OSError, subprocess.TimeoutExpired):
        return None

def dpkg_gt(a, b):
    if not a or not b:
        return False
    res = run_cmd(["dpkg", "--compare-versions", a, "gt", b], timeout=3)
    return bool(res and res.returncode == 0)

def check_desktop():
    out = {"installed": False, "current": "", "latest": "", "update_available": False}
    q = run_cmd(["dpkg-query", "-W", "-f=${Status}\n${Version}", "claude-desktop"], timeout=4)
    if not q or q.returncode != 0:
        return out
    lines = q.stdout.strip().splitlines()
    if len(lines) < 2 or lines[0] != "install ok installed":
        return out
    current = lines[1].strip()
    out["installed"] = True
    out["current"] = current
    arch_res = run_cmd(["dpkg", "--print-architecture"], timeout=3)
    arch = arch_res.stdout.strip() if arch_res and arch_res.returncode == 0 else ""
    if arch not in ("arm64", "amd64"):
        return out
    url = f"https://downloads.claude.ai/claude-desktop/apt/stable/dists/stable/main/binary-{arch}/Packages.gz"
    try:
        proc = subprocess.run(
            ["curl", "-fsSL", "--proto", "=https", "--proto-redir", "=https", "--max-time", "8", url],
            capture_output=True, timeout=10,
        )
        if proc.returncode != 0 or not proc.stdout:
            return out
        text = gzip.decompress(proc.stdout).decode("utf-8", errors="replace")
    except Exception:
        return out
    best = ""
    in_pkg = False
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            in_pkg = False
            continue
        if line.startswith("Package:"):
            in_pkg = line.split(":", 1)[1].strip() == "claude-desktop"
        elif in_pkg and line.startswith("Version:"):
            ver = line.split(":", 1)[1].strip()
            if ver and (not best or dpkg_gt(ver, best)):
                best = ver
    if best:
        out["latest"] = best
        out["update_available"] = dpkg_gt(best, current)
    return out

def check_claude_code():
    out = {"installed": False, "current": "", "latest": "", "update_available": False}
    local_bin = str(Path.home() / ".local/bin")
    env = {**os.environ, "DISABLE_AUTOUPDATER": "1", "PATH": local_bin + ":" + os.environ.get("PATH", "")}
    exe = shutil.which("claude", path=env["PATH"])
    if not exe:
        return out
    q = run_cmd([exe, "--version"], timeout=4, env=env)
    if not q or q.returncode != 0:
        return out
    m = re.search(r"(\d+\.\d+\.\d+)", q.stdout)
    if not m:
        return out
    current = m.group(1)
    out["installed"] = True
    out["current"] = current
    proc = run_cmd(
        ["curl", "-fsSL", "--proto", "=https", "--proto-redir", "=https", "--max-time", "8",
         "https://registry.npmjs.org/@anthropic-ai/claude-code/latest"],
        timeout=10,
    )
    if not proc or proc.returncode != 0:
        return out
    try:
        latest = str(json.loads(proc.stdout).get("version") or "").strip()
    except ValueError:
        return out
    if re.fullmatch(r"\d+\.\d+\.\d+", latest):
        out["latest"] = latest
        out["update_available"] = dpkg_gt(latest, current)
    return out

with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    f_desktop = pool.submit(check_desktop)
    f_code = pool.submit(check_claude_code)
    result = {"claude_desktop": f_desktop.result(), "claude_code": f_code.result()}
print(json.dumps(result))
CAGE_UPDATE_PROBE
'`

func (s *Server) invalidateUpdateCenter() {
	s.updateCenterMu.Lock()
	s.updateCenterCache = nil
	s.updateCenterCheckedAt = time.Time{}
	s.updateCenterGuestChecked = false
	s.updateCenterUpstreamChecked = false
	s.updateCenterMu.Unlock()
}

func (s *Server) probeUpstreamCage(ctx context.Context) (appupdate.State, error) {
	if s.updateCenterAppCheck != nil {
		return s.updateCenterAppCheck(ctx)
	}
	cfgPath := s.appUpdateConfigPath
	if cfgPath == "" {
		cfgPath = s.configPath
	}
	return appupdate.Check(ctx, cfgPath)
}

func (s *Server) probeGuestUpdates(ctx context.Context) (guestUpdateProbeResult, error) {
	if s.updateCenterGuestCheck != nil {
		return s.updateCenterGuestCheck(ctx)
	}
	var res guestUpdateProbeResult
	data, err := s.guestQuick(ctx, guestUpdateProbeScript)
	if err != nil {
		return res, err
	}
	if err := json.Unmarshal(data, &res); err != nil {
		return res, err
	}
	return res, nil
}

func (s *Server) updatesAvailable(w http.ResponseWriter, r *http.Request) {
	force := r.URL.Query().Get("force") == "1"

	s.mu.Lock()
	guestUpdateRequired := s.guestUpdateRequired
	networkPaused := s.networkPaused
	closing := s.closing
	s.mu.Unlock()
	vmOpen := !s.clientOnly && s.vmRunning() && !networkPaused && !closing

	s.updateCenterMu.Lock()
	if !force && s.updateCenterCache != nil {
		ttl := updateCenterCacheTTL
		if !s.updateCenterUpstreamChecked || (vmOpen && !s.updateCenterGuestChecked) {
			ttl = updateCenterRetryTTL
		}
		if time.Since(s.updateCenterCheckedAt) < ttl {
			cached := s.snapshotWithComponentState(*s.updateCenterCache, guestUpdateRequired)
			s.updateCenterMu.Unlock()
			jsonReply(w, cached)
			return
		}
	}
	s.updateCenterMu.Unlock()

	ctx, cancel := context.WithTimeout(r.Context(), 28*time.Second)
	defer cancel()

	var (
		wg            sync.WaitGroup
		upstreamState appupdate.State
		upstreamErr   error
		guestRes      guestUpdateProbeResult
		guestErr      error
		guestChecked  bool
	)

	wg.Add(1)
	go func() {
		defer wg.Done()
		// Allow enough room for appupdate's 12s host-direct timeout plus
		// fallback through Cage's managed proxy when direct GitHub access hangs.
		uCtx, uCancel := context.WithTimeout(ctx, 24*time.Second)
		defer uCancel()
		upstreamState, upstreamErr = s.probeUpstreamCage(uCtx)
	}()

	if vmOpen {
		guestChecked = true
		wg.Add(1)
		go func() {
			defer wg.Done()
			gCtx, gCancel := context.WithTimeout(ctx, 16*time.Second)
			defer gCancel()
			guestRes, guestErr = s.probeGuestUpdates(gCtx)
		}()
	}

	wg.Wait()

	items := []updateCenterItem{}
	if guestChecked && guestErr == nil {
		if guestRes.ClaudeDesktop.Installed && guestRes.ClaudeDesktop.UpdateAvailable {
			items = append(items, updateCenterItem{
				ID:      "claude-desktop",
				Kind:    "claude-desktop",
				Title:   "Claude Desktop",
				Current: guestRes.ClaudeDesktop.Current,
				Latest:  guestRes.ClaudeDesktop.Latest,
				Action:  "update",
			})
		}
		if guestRes.ClaudeCode.Installed && guestRes.ClaudeCode.UpdateAvailable {
			items = append(items, updateCenterItem{
				ID:      "claude-code",
				Kind:    "claude-code",
				Title:   "Claude Code",
				Current: guestRes.ClaudeCode.Current,
				Latest:  guestRes.ClaudeCode.Latest,
				Action:  "update",
			})
		}
	}
	if upstreamErr == nil && upstreamState.Phase == "available" && upstreamState.LatestVersion != "" {
		items = append(items, updateCenterItem{
			ID:      "upstream-cage",
			Kind:    "upstream-cage",
			Title:   "Cage",
			Current: upstreamState.CurrentVersion,
			Latest:  upstreamState.LatestVersion,
			Action:  "review",
			URL:     "https://github.com/Lee-xeo/Claude-Cage/releases/tag/v" + upstreamState.LatestVersion,
		})
	}

	base := updateCenterSnapshot{
		CheckedAt: time.Now().Unix(),
		Items:     items,
	}

	s.updateCenterMu.Lock()
	s.updateCenterCache = &base
	s.updateCenterCheckedAt = time.Now()
	s.updateCenterGuestChecked = guestChecked && guestErr == nil
	s.updateCenterUpstreamChecked = upstreamErr == nil
	s.updateCenterMu.Unlock()

	jsonReply(w, s.snapshotWithComponentState(base, guestUpdateRequired))
}

func (s *Server) snapshotWithComponentState(base updateCenterSnapshot, guestUpdateRequired bool) updateCenterSnapshot {
	out := updateCenterSnapshot{
		CheckedAt: base.CheckedAt,
		Items:     make([]updateCenterItem, 0, len(base.Items)+1),
	}
	if guestUpdateRequired {
		out.Items = append(out.Items, updateCenterItem{
			ID:     "components",
			Kind:   "components",
			Title:  "环境组件",
			Action: "sync",
		})
	}
	out.Items = append(out.Items, base.Items...)
	return out
}

func (s *Server) updateClaudeCode(w http.ResponseWriter, r *http.Request) {
	var input struct{}
	if !readJSON(w, r, &input) {
		return
	}
	if !s.vmRunning() {
		http.Error(w, "请先启动 Cage 环境", 409)
		return
	}
	s.launchRequest(w, r, "claude-code-update", func() error {
		defer s.invalidateUpdateCenter()
		s.mu.Lock()
		allowed := s.toolsNetworkAllowedLocked()
		manifest := s.guestManifest
		tls12Compat := s.preferences.InstallTLS12Compat
		s.mu.Unlock()
		if !allowed {
			return errors.New("工作台正在退出，请稍后重试更新")
		}
		if manifest == nil || manifest.Updating {
			return errGuestRecoveryRequired
		}
		if !manifest.Current() {
			return errGuestUpdateRequired
		}
		stopMonitor := s.keepNetworkAliveDuringInstall(s.operationContext())
		defer stopMonitor()
		s.setMessage("正在更新 Claude Code，可在操作详情查看进度…")
		script := "set -euo pipefail\n" + cage.InstallTLS12Prelude(tls12Compat) + cage.ToolInstallPrelude() + "CAGE_SETUP_PROGRESS=1 cage_install_tool claude\n"
		return RunMaintenanceScript(s.operationContext(), s.configPath, script, s.jobs.execution(), s.jobs.execution())
	})
}

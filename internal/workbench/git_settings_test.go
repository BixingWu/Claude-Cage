package workbench

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestGitSettingsHTTPValidationAndOfflineFallback(t *testing.T) {
	s := &Server{profile: t.TempDir()}
	ctrl := &gitSettingsController{
		execute: func(_ context.Context, req map[string]any) ([]byte, error) {
			return json.Marshal(map[string]any{"vm_ready": true, "echo": req})
		},
	}

	// Offline VM returns vm_ready: false with HTTP 200 instead of an error.
	w := httptest.NewRecorder()
	s.serveGitSettingsStatus(ctrl, w, httptest.NewRequest("GET", "/api/environment/git", nil))
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"vm_ready":false`) {
		t.Fatalf("expected offline vm_ready=false, got %d: %s", w.Code, w.Body.String())
	}

	// Mutations while VM is offline return 409 Conflict.
	w = httptest.NewRecorder()
	s.serveGitSettingsAction(ctrl, w, httptest.NewRequest("POST", "/api/environment/git", strings.NewReader(`{"action":"save","user_name":"Alice"}`)))
	if w.Code != http.StatusConflict {
		t.Fatalf("expected 409 when VM offline, got %d", w.Code)
	}

	// Invalid action or unknown fields return 400 BadRequest.
	w = httptest.NewRecorder()
	s.serveGitSettingsAction(ctrl, w, httptest.NewRequest("POST", "/api/environment/git", strings.NewReader(`{"action":"unknown"}`)))
	if w.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for unknown action, got %d", w.Code)
	}
}

func TestGitSettingsPythonConfigAndPushGuardrail(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("guest git_settings.py executes inside the Linux VM with POSIX shell hooks")
	}
	pythonBin, err := exec.LookPath("python3")
	if err != nil {
		t.Skip("python3 not installed")
	}
	if _, err := exec.LookPath("git"); err != nil {
		t.Skip("git not installed")
	}

	home := t.TempDir()
	binDir := filepath.Join(t.TempDir(), "bin")
	if err := os.MkdirAll(binDir, 0o755); err != nil {
		t.Fatal(err)
	}
	// Provide a deterministic stand-in gh CLI so unit tests never touch host GitHub auth.
	fakeGH := filepath.Join(binDir, "gh")
	ghScript := `#!/bin/sh
if [ "$1" = "auth" ] && [ "$2" = "status" ]; then
  if [ -f "$HOME/.config/gh/hosts.yml" ]; then
    printf '{"hosts":{"github.com":[{"state":"success","active":true,"login":"BixingWu","gitProtocol":"https","scopes":"repo, read:org"}]}}\n'
  else
    printf '{"hosts":{}}\n'
  fi
  exit 0
fi
if [ "$1" = "auth" ] && [ "$2" = "login" ]; then
  tok=$(cat)
  [ -n "$tok" ] || exit 1
  mkdir -p "$HOME/.config/gh"
  printf 'logged_in\n' > "$HOME/.config/gh/hosts.yml"
  exit 0
fi
if [ "$1" = "auth" ] && [ "$2" = "setup-git" ]; then
  exit 0
fi
if [ "$1" = "auth" ] && [ "$2" = "logout" ]; then
  rm -f "$HOME/.config/gh/hosts.yml"
  exit 0
fi
exit 1
`
	if err := os.WriteFile(fakeGH, []byte(ghScript), 0o755); err != nil {
		t.Fatal(err)
	}

	runHelper := func(req map[string]any) map[string]any {
		t.Helper()
		raw, err := json.Marshal(req)
		if err != nil {
			t.Fatal(err)
		}
		cmd := exec.Command(pythonBin, "-I", "-c", gitSettingsScript)
		cmd.Env = append(os.Environ(),
			"HOME="+home,
			"GIT_CONFIG_NOSYSTEM=1",
			"PATH="+binDir+":"+os.Getenv("PATH"),
		)
		cmd.Stdin = bytes.NewReader(raw)
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("git_settings.py %v failed: %v\n%s", req["action"], err, out)
		}
		var parsed map[string]any
		if err := json.Unmarshal(out, &parsed); err != nil {
			t.Fatalf("invalid json %q: %v", out, err)
		}
		return parsed
	}

	// 1. Save identity, SSH->HTTPS rewrite, push guardrail, and explicit desktop opt-in.
	st := runHelper(map[string]any{
		"action":               "save",
		"user_name":            "Bixing Wu",
		"user_email":           "bixing@example.com",
		"https_instead_of_ssh": true,
		"push_guardrail":       true,
		"share_desktops":       false,
	})
	if st["user_name"] != "Bixing Wu" || st["user_email"] != "bixing@example.com" {
		t.Fatalf("unexpected identity: %+v", st)
	}
	if st["https_instead_of_ssh"] != true || st["push_guardrail"] != true || st["share_desktops"] != false {
		t.Fatalf("unexpected flags: %+v", st)
	}

	// 2. Verify token login and logout never leak and update status accurately.
	st = runHelper(map[string]any{"action": "github_login_token", "token": "ghp_test_token_123"})
	ghMap, _ := st["github"].(map[string]any)
	if ghMap["logged_in"] != true || ghMap["login"] != "BixingWu" {
		t.Fatalf("expected logged in BixingWu, got %+v", ghMap)
	}

	// 3. Verify pre-push guardrail blocks direct pushes to main & force-pushes, while allowing feature branches!
	remoteDir := filepath.Join(t.TempDir(), "remote.git")
	workDir := filepath.Join(t.TempDir(), "work")
	gitEnv := append(os.Environ(), "HOME="+home, "GIT_CONFIG_NOSYSTEM=1")
	execGit := func(dir string, args ...string) (string, error) {
		cmd := exec.Command("git", args...)
		cmd.Dir = dir
		cmd.Env = gitEnv
		out, err := cmd.CombinedOutput()
		return string(out), err
	}
	if out, err := execGit(t.TempDir(), "init", "--bare", "-b", "main", remoteDir); err != nil {
		t.Fatalf("init bare: %v %s", err, out)
	}
	if out, err := execGit(t.TempDir(), "clone", remoteDir, workDir); err != nil {
		t.Fatalf("clone: %v %s", err, out)
	}
	if out, err := execGit(workDir, "checkout", "-b", "main"); err != nil {
		t.Fatalf("checkout main: %v %s", err, out)
	}
	_ = os.WriteFile(filepath.Join(workDir, "README.md"), []byte("hello\n"), 0o644)
	if out, err := execGit(workDir, "add", "README.md"); err != nil {
		t.Fatalf("add: %v %s", err, out)
	}
	if out, err := execGit(workDir, "commit", "-m", "init"); err != nil {
		t.Fatalf("commit: %v %s", err, out)
	}

	// Direct push to main MUST be blocked while guardrail is enabled.
	if out, err := execGit(workDir, "push", "-u", "origin", "main"); err == nil || !strings.Contains(out, "[Git Guard]") {
		t.Fatalf("expected direct push to main to be blocked, got err=%v out=%s", err, out)
	}

	// Feature branch push MUST succeed.
	if out, err := execGit(workDir, "checkout", "-b", "feat/git-card"); err != nil {
		t.Fatalf("checkout feat: %v %s", err, out)
	}
	if out, err := execGit(workDir, "push", "-u", "origin", "feat/git-card"); err != nil {
		t.Fatalf("expected feature branch push to succeed, got %v: %s", err, out)
	}

	// Amending and force-pushing feature branch MUST be blocked while guardrail is enabled.
	_ = os.WriteFile(filepath.Join(workDir, "README.md"), []byte("rewritten\n"), 0o644)
	_, _ = execGit(workDir, "commit", "-am", "amend", "--amend")
	if out, err := execGit(workDir, "push", "--force", "origin", "feat/git-card"); err == nil || !strings.Contains(out, "[Git Guard]") {
		t.Fatalf("expected force push to be blocked, got err=%v out=%s", err, out)
	}

	// Disabling guardrail restores normal push behavior cleanly.
	st = runHelper(map[string]any{"action": "save", "push_guardrail": false})
	if st["push_guardrail"] != false {
		t.Fatalf("expected guardrail off: %+v", st)
	}
	if out, err := execGit(workDir, "push", "--force", "origin", "feat/git-card"); err != nil {
		t.Fatalf("expected force push after disabling guardrail to succeed: %v %s", err, out)
	}

	// Logout clears GitHub status.
	st = runHelper(map[string]any{"action": "github_logout"})
	ghMap, _ = st["github"].(map[string]any)
	if ghMap["logged_in"] != false {
		t.Fatalf("expected logged_in=false after logout, got %+v", ghMap)
	}
}

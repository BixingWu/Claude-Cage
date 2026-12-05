package workbench

import (
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"al.essio.dev/pkg/shellescape"
)

//go:embed git_settings.py
var gitSettingsScript string

type gitSettingsController struct {
	mu      sync.Mutex
	execute func(context.Context, map[string]any) ([]byte, error)
}

type gitSettingsRequest struct {
	Action            string `json:"action"`
	UserName          *string `json:"user_name,omitempty"`
	UserEmail         *string `json:"user_email,omitempty"`
	HTTPSInsteadOfSSH *bool  `json:"https_instead_of_ssh,omitempty"`
	PushGuardrail     *bool  `json:"push_guardrail,omitempty"`
	ShareDesktops     *bool  `json:"share_desktops,omitempty"`
	Token             string `json:"token,omitempty"`
}

func hasControlChars(s string) bool {
	for _, r := range s {
		if unicode.IsControl(r) {
			return true
		}
	}
	return false
}

func (s *Server) registerGitSettings(mux *discoverableMux) {
	ctrl := &gitSettingsController{execute: s.runGitSettings}
	mux.HandleFunc("GET /api/environment/git", func(w http.ResponseWriter, r *http.Request) {
		s.serveGitSettingsStatus(ctrl, w, r)
	})
	mux.HandleFunc("POST /api/environment/git", func(w http.ResponseWriter, r *http.Request) {
		s.serveGitSettingsAction(ctrl, w, r)
	})
}

func (s *Server) gitSettingsReady() bool {
	s.mu.Lock()
	ready := s.ready && !s.closing
	s.mu.Unlock()
	return !s.clientOnly && ready && s.vmRunning()
}

func (s *Server) serveGitSettingsStatus(ctrl *gitSettingsController, w http.ResponseWriter, r *http.Request) {
	if !s.gitSettingsReady() {
		jsonReply(w, map[string]any{"vm_ready": false})
		return
	}
	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()
	data, err := ctrl.execute(ctx, map[string]any{"action": "status"})
	if err != nil {
		requestError(w, err)
		return
	}
	var parsed map[string]any
	if json.Unmarshal(data, &parsed) != nil {
		requestError(w, errors.New("无法解析环境内 Git 状态"))
		return
	}
	jsonReply(w, json.RawMessage(data))
}

func (s *Server) serveGitSettingsAction(ctrl *gitSettingsController, w http.ResponseWriter, r *http.Request) {
	var req gitSettingsRequest
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16<<10))
	decoder.DisallowUnknownFields()
	if decoder.Decode(&req) != nil || decoder.Decode(new(any)) != io.EOF {
		http.Error(w, "Git 设置请求无效", http.StatusBadRequest)
		return
	}
	switch req.Action {
	case "save", "github_login_web", "github_cancel_login", "github_login_token", "github_logout":
	default:
		http.Error(w, "不支持的 Git 操作", http.StatusBadRequest)
		return
	}
	if !s.gitSettingsReady() {
		http.Error(w, "请先启动 Cage 环境后再配置 Git 与 GitHub", http.StatusConflict)
		return
	}

	payload := map[string]any{"action": req.Action}
	if req.Action == "save" {
		if req.UserName != nil {
			name := strings.TrimSpace(*req.UserName)
			if utf8.RuneCountInString(name) > 120 || hasControlChars(name) {
				http.Error(w, "Git 提交者姓名格式无效（最多 120 个字符）", http.StatusBadRequest)
				return
			}
			payload["user_name"] = name
		}
		if req.UserEmail != nil {
			email := strings.TrimSpace(*req.UserEmail)
			if utf8.RuneCountInString(email) > 200 || hasControlChars(email) || (email != "" && !strings.Contains(email, "@")) {
				http.Error(w, "请输入有效的 Git 提交者邮箱", http.StatusBadRequest)
				return
			}
			payload["user_email"] = email
		}
		if req.HTTPSInsteadOfSSH != nil {
			payload["https_instead_of_ssh"] = *req.HTTPSInsteadOfSSH
		}
		if req.PushGuardrail != nil {
			payload["push_guardrail"] = *req.PushGuardrail
		}
		if req.ShareDesktops != nil {
			payload["share_desktops"] = *req.ShareDesktops
		}
	} else if req.Action == "github_login_token" {
		tok := strings.TrimSpace(req.Token)
		if tok == "" || len(tok) > 512 || hasControlChars(tok) {
			http.Error(w, "请输入有效的 GitHub Personal Access Token", http.StatusBadRequest)
			return
		}
		payload["token"] = tok
	}

	ctrl.mu.Lock()
	defer ctrl.mu.Unlock()

	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()
	data, err := ctrl.execute(ctx, payload)
	if err != nil {
		requestError(w, err)
		return
	}
	var parsed map[string]any
	if json.Unmarshal(data, &parsed) != nil {
		requestError(w, errors.New("Git 操作未返回有效状态"))
		return
	}
	jsonReply(w, json.RawMessage(data))
}

func (s *Server) runGitSettings(ctx context.Context, request map[string]any) ([]byte, error) {
	input, err := json.Marshal(request)
	if err != nil {
		return nil, err
	}
	pythonCmd := shellescape.QuoteCommand([]string{"/usr/bin/python3", "-I", "-c", gitSettingsScript})
	command := "bash -lc " + shellescape.Quote(
		"set -a; if [ -f /etc/workbench/environment ]; then . /etc/workbench/environment; fi; set +a; export PATH=\"$HOME/.local/bin:/usr/local/bin:$PATH\"; exec "+pythonCmd,
	)
	stdout, stderr, err := s.guestSharedInput(ctx, command, input, 64<<10)
	if err != nil {
		msg := strings.TrimSpace(stderr)
		if msg != "" {
			return nil, errors.New(msg)
		}
		return nil, err
	}
	return stdout, nil
}

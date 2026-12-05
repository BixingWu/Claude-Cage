import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy, ExternalLink, KeyRound, LoaderCircle } from "lucide-react";
import { api } from "./api";
import { activeInterfaceLanguage, useTranslation } from "./interface-language.mjs";

function copy(zh, en, zhTW) {
  const lang = activeInterfaceLanguage();
  if (lang === "zh-TW" || lang === "zh-HK") return zhTW || zh;
  if (lang === "zh-CN") return zh;
  return en;
}

export function GitSettings({ ready, disabled = false }) {
  useTranslation();
  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(false);
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [savedTick, setSavedTick] = useState(false);
  const [busyToggle, setBusyToggle] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [tokenMode, setTokenMode] = useState(false);
  const [tokenValue, setTokenValue] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [emailDraft, setEmailDraft] = useState("");
  const [error, setError] = useState("");
  const mountedRef = useRef(true);
  const identityTouchedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const applyServerState = useCallback((data, syncInputs = false) => {
    if (!mountedRef.current || !data) return;
    setState(data);
    if (syncInputs || !identityTouchedRef.current) {
      setNameDraft(data.user_name || "");
      setEmailDraft(data.user_email || "");
      if (syncInputs) identityTouchedRef.current = false;
    }
  }, []);

  const refresh = useCallback(
    async (syncInputs = false) => {
      if (!ready) {
        setState({ vm_ready: false });
        return;
      }
      setLoading(true);
      try {
        const data = await api("/environment/git");
        applyServerState(data, syncInputs);
      } catch (err) {
        if (mountedRef.current) setError(err.message);
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [ready, applyServerState],
  );

  useEffect(() => {
    identityTouchedRef.current = false;
    setError("");
    void refresh(true);
  }, [ready, refresh]);

  // Poll while GitHub browser OAuth device flow is active until login finishes.
  const deviceActive = Boolean(state?.device_flow?.active);
  useEffect(() => {
    if (!ready || !deviceActive) return;
    const timer = setInterval(() => {
      if (!document.hidden) void refresh(false);
    }, 2200);
    return () => clearInterval(timer);
  }, [ready, deviceActive, refresh]);

  const vmReady = Boolean(ready && state?.vm_ready);
  const identityDirty =
    vmReady &&
    (nameDraft.trim() !== (state?.user_name || "") ||
      emailDraft.trim() !== (state?.user_email || ""));

  const saveIdentity = async (event) => {
    event?.preventDefault();
    if (!vmReady || !identityDirty || savingIdentity || disabled) return;
    setSavingIdentity(true);
    setError("");
    try {
      const data = await api("/environment/git", {
        action: "save",
        user_name: nameDraft.trim(),
        user_email: emailDraft.trim(),
      });
      applyServerState(data, true);
      setSavedTick(true);
      setTimeout(() => {
        if (mountedRef.current) setSavedTick(false);
      }, 1800);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setSavingIdentity(false);
    }
  };

  const toggleFlag = async (field, nextValue) => {
    if (!vmReady || busyToggle || disabled) return;
    setBusyToggle(field);
    setError("");
    try {
      const data = await api("/environment/git", {
        action: "save",
        [field]: nextValue,
      });
      applyServerState(data, false);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setBusyToggle("");
    }
  };

  const startWebLogin = async () => {
    if (!vmReady || authBusy || disabled) return;
    setAuthBusy(true);
    setError("");
    setTokenMode(false);
    try {
      const data = await api("/environment/git", { action: "github_login_web" });
      applyServerState(data, false);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setAuthBusy(false);
    }
  };

  const cancelWebLogin = async () => {
    if (!vmReady || authBusy) return;
    setAuthBusy(true);
    setError("");
    try {
      const data = await api("/environment/git", { action: "github_cancel_login" });
      applyServerState(data, false);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setAuthBusy(false);
    }
  };

  const submitToken = async (event) => {
    event?.preventDefault();
    const trimmed = tokenValue.trim();
    if (!vmReady || !trimmed || authBusy || disabled) return;
    setAuthBusy(true);
    setError("");
    try {
      const data = await api("/environment/git", {
        action: "github_login_token",
        token: trimmed,
      });
      setTokenValue("");
      setTokenMode(false);
      applyServerState(data, false);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setAuthBusy(false);
    }
  };

  const logoutGitHub = async () => {
    if (!vmReady || authBusy || disabled) return;
    setAuthBusy(true);
    setError("");
    try {
      const data = await api("/environment/git", { action: "github_logout" });
      applyServerState(data, false);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setAuthBusy(false);
    }
  };

  const copyDeviceCode = async (code) => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => {
        if (mountedRef.current) setCopiedCode(false);
      }, 1600);
    } catch {
      // Clipboard write may fail in restricted contexts; code remains selectable.
    }
  };

  const gh = state?.github || {};
  const flow = state?.device_flow || {};

  return (
    <>
      <h4>{copy("Git 与 GitHub", "Git & GitHub", "Git 與 GitHub")}</h4>
      <div className="settings-card settings-git-card">
        {!ready || (!vmReady && !loading) ? (
          <div className="settings-row">
            <div className="settings-row-copy">
              <strong>{copy("启动环境后可用", "Available when environment is running", "啟動環境後可用")}</strong>
              <small>
                {copy(
                  "启动隔离环境后，可在此配置环境内的 Git 提交身份、GitHub 授权与推送保护，不影响本机配置。",
                  "Start the isolated environment to configure guest Git identity, GitHub auth, and push guardrails without touching host settings.",
                  "啟動隔離環境後，可在此設定環境內的 Git 提交身分、GitHub 授權與推送保護，不影響本機設定。",
                )}
              </small>
            </div>
          </div>
        ) : !state ? (
          <div className="settings-row">
            <div className="settings-row-copy">
              <small className="settings-git-inline-status">
                <LoaderCircle size={14} className="spin" />
                <span>{copy("正在读取环境 Git 状态…", "Reading guest Git status…", "正在讀取環境 Git 狀態…")}</span>
              </small>
            </div>
          </div>
        ) : (
          <>
            <div className="settings-row settings-git-identity-row">
              <div className="settings-row-copy">
                <strong>{copy("提交者身份", "Commit Identity", "提交者身分")}</strong>
                <small>
                  {copy(
                    "仅写入环境内全局 .gitconfig，不修改本机配置。",
                    "Stored only in the guest's global .gitconfig; host settings stay untouched.",
                    "僅寫入環境內全域 .gitconfig，不修改本機設定。",
                  )}
                </small>
              </div>
              <div className="settings-git-identity-fields">
                <input
                  aria-label={copy("Git 提交者姓名", "Git user.name", "Git 提交者姓名")}
                  placeholder={copy("姓名 (user.name)", "Name (user.name)", "姓名 (user.name)")}
                  value={nameDraft}
                  disabled={disabled || savingIdentity}
                  maxLength={120}
                  spellCheck="false"
                  onChange={(e) => {
                    identityTouchedRef.current = true;
                    setNameDraft(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && identityDirty) void saveIdentity(e);
                  }}
                />
                <input
                  aria-label={copy("Git 提交者邮箱", "Git user.email", "Git 提交者信箱")}
                  placeholder={copy("邮箱 (user.email)", "Email (user.email)", "信箱 (user.email)")}
                  value={emailDraft}
                  disabled={disabled || savingIdentity}
                  maxLength={200}
                  spellCheck="false"
                  onChange={(e) => {
                    identityTouchedRef.current = true;
                    setEmailDraft(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && identityDirty) void saveIdentity(e);
                  }}
                />
                {(identityDirty || savingIdentity || savedTick) && (
                  <button
                    type="button"
                    className={identityDirty ? "primary settings-git-save" : "quiet-button settings-git-save"}
                    disabled={!identityDirty || savingIdentity || disabled}
                    onClick={saveIdentity}
                  >
                    {savingIdentity ? (
                      <LoaderCircle size={13} className="spin" />
                    ) : savedTick ? (
                      <>
                        <Check size={13} />
                        <span>{copy("已保存", "Saved", "已儲存")}</span>
                      </>
                    ) : (
                      <span>{copy("保存", "Save", "儲存")}</span>
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="settings-row settings-git-auth-row">
              <div className="settings-row-copy">
                <strong>GitHub CLI (gh)</strong>
                {gh.logged_in ? (
                  <small className="settings-git-inline-status">
                    <span className="settings-git-dot ready" aria-hidden="true" />
                    <span>
                      @{gh.login} · {copy("HTTPS Git 凭据已就绪", "HTTPS Git credentials active", "HTTPS Git 憑證已就緒")}
                    </span>
                  </small>
                ) : flow.active ? (
                  <small className="settings-git-device-hint">
                    <span>
                      {copy(
                        "在内置或本机浏览器打开 github.com/login/device 并输入验证码：",
                        "Open github.com/login/device in built-in or host browser and enter:",
                        "在內建或本機瀏覽器開啟 github.com/login/device 並輸入驗證碼：",
                      )}
                    </span>
                    {flow.user_code ? (
                      <button
                        type="button"
                        className="settings-git-code-chip"
                        title={copy("点击复制一次性验证码", "Copy one-time code", "點擊複製一次性驗證碼")}
                        onClick={() => void copyDeviceCode(flow.user_code)}
                      >
                        <code>{flow.user_code}</code>
                        {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                      </button>
                    ) : (
                      <LoaderCircle size={12} className="spin" />
                    )}
                  </small>
                ) : (
                  <small>
                    {copy(
                      "授权后可在环境内直接拉取/推送私有仓库并创建 PR。",
                      "Authorize to pull/push private repositories and manage PRs inside the guest.",
                      "授權後可在環境內直接拉取/推送私有倉庫並建立 PR。",
                    )}
                  </small>
                )}
              </div>
              <div className="settings-row-inline">
                {gh.logged_in ? (
                  <button
                    type="button"
                    className="quiet-button"
                    disabled={disabled || authBusy}
                    onClick={logoutGitHub}
                  >
                    {authBusy ? <LoaderCircle size={13} className="spin" /> : copy("退出登录", "Sign out", "登出")}
                  </button>
                ) : flow.active ? (
                  <button
                    type="button"
                    className="quiet-button"
                    disabled={authBusy}
                    onClick={cancelWebLogin}
                  >
                    {copy("取消", "Cancel", "取消")}
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="quiet-button"
                      disabled={disabled || authBusy}
                      onClick={() => {
                        setTokenMode((v) => !v);
                        setError("");
                      }}
                    >
                      <KeyRound size={13} />
                      <span>Token</span>
                    </button>
                    <button
                      type="button"
                      className="primary settings-git-btn"
                      disabled={disabled || authBusy}
                      onClick={startWebLogin}
                    >
                      {authBusy ? <LoaderCircle size={13} className="spin" /> : <ExternalLink size={13} />}
                      <span>{copy("浏览器登录", "Sign in", "瀏覽器登入")}</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {tokenMode && !gh.logged_in && !flow.active && (
              <div className="settings-row settings-git-token-row">
                <input
                  type="password"
                  className="settings-mono-input"
                  aria-label="GitHub Personal Access Token"
                  placeholder={copy(
                    "粘贴 GitHub Personal Access Token（需 repo、read:org 权限）",
                    "Paste GitHub Personal Access Token (repo, read:org)",
                    "貼上 GitHub Personal Access Token（需 repo、read:org 權限）",
                  )}
                  value={tokenValue}
                  disabled={disabled || authBusy}
                  autoComplete="off"
                  spellCheck="false"
                  onChange={(e) => setTokenValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && tokenValue.trim()) void submitToken(e);
                    if (e.key === "Escape") {
                      setTokenMode(false);
                      setTokenValue("");
                    }
                  }}
                />
                <div className="settings-row-inline">
                  <button
                    type="button"
                    className="quiet-button"
                    disabled={authBusy}
                    onClick={() => {
                      setTokenMode(false);
                      setTokenValue("");
                    }}
                  >
                    {copy("取消", "Cancel", "取消")}
                  </button>
                  <button
                    type="button"
                    className="primary settings-git-btn"
                    disabled={!tokenValue.trim() || authBusy || disabled}
                    onClick={submitToken}
                  >
                    {authBusy ? <LoaderCircle size={13} className="spin" /> : copy("验证并保存", "Verify", "驗證並儲存")}
                  </button>
                </div>
              </div>
            )}

            <label className="settings-row settings-switch-row">
              <span className="settings-row-copy">
                <strong>{copy("GitHub SSH 地址自动转 HTTPS", "Rewrite GitHub SSH URLs to HTTPS", "GitHub SSH 位址自動轉 HTTPS")}</strong>
                <small>
                  {copy(
                    "在环境内将 git@github.com 透明映射为 HTTPS，无需修改本机仓库的 .git/config。",
                    "Transparently maps git@github.com to HTTPS inside the guest without altering host .git/config.",
                    "在環境內將 git@github.com 透明映射為 HTTPS，無需修改本機倉庫的 .git/config。",
                  )}
                </small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={Boolean(state.https_instead_of_ssh)}
                disabled={disabled || busyToggle === "https_instead_of_ssh"}
                onChange={(e) => void toggleFlag("https_instead_of_ssh", e.target.checked)}
              />
            </label>

            <label className="settings-row settings-switch-row">
              <span className="settings-row-copy">
                <strong>{copy("主分支与强推保护", "Protect main branch & block force-push", "主分支與強推保護")}</strong>
                <small>
                  {copy(
                    "拦截 --force 强推、远端分支删除及直接推送到 main / master，保留仓库自有钩子。",
                    "Blocks --force pushes, remote branch deletions, and direct pushes to main/master while chaining repo hooks.",
                    "攔截 --force 強推、遠端分支刪除及直接推送到 main / master，保留倉庫自有鉤子。",
                  )}
                </small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={Boolean(state.push_guardrail)}
                disabled={disabled || busyToggle === "push_guardrail"}
                onChange={(e) => void toggleFlag("push_guardrail", e.target.checked)}
              />
            </label>

            <label className="settings-row settings-switch-row">
              <span className="settings-row-copy">
                <strong>{copy("多账号 Desktop 复用 Git 与 GitHub", "Share Git & GitHub with multi-account Desktops", "多帳號 Desktop 複用 Git 與 GitHub")}</strong>
                <small>
                  {copy(
                    "默认关闭以保持多账号身份隔离；开启后新启动的多账号 Desktop 实例可复用上述配置（不共享 SSH 套接字或网络命名空间）。",
                    "Off by default to preserve multi-account isolation. When on, newly started Desktop instances inherit Git/gh config without sharing SSH sockets or network namespaces.",
                    "預設關閉以保持多帳號身分隔離；開啟後新啟動的多帳號 Desktop 實例可複用上述設定（不共享 SSH 套接字或網路命名空間）。",
                  )}
                </small>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={Boolean(state.share_desktops)}
                disabled={disabled || busyToggle === "share_desktops"}
                onChange={(e) => void toggleFlag("share_desktops", e.target.checked)}
              />
            </label>

            {(error || flow.error) && (
              <div className="settings-row settings-git-error-row" role="alert">
                <small>{error || flow.error}</small>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

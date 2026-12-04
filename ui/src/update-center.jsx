import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronUp, ExternalLink, LoaderCircle, RefreshCw, X } from "lucide-react";
import { api, native, nativeAvailable } from "./api";
import { activeInterfaceLanguage, useTranslation } from "./interface-language.mjs";
import { localizeBackendMessage } from "./backend-message.mjs";
import {
  UPDATE_JOB_KINDS,
  filterVisibleUpdateItems,
  formatVersionSpan,
  readDismissedUpstreamVersion,
  shouldRefreshOnWake,
  writeDismissedUpstreamVersion,
} from "./update-center-state.mjs";

const CHECK_INTERVAL_MS = 30 * 60 * 1000;
const WAKE_RECHECK_MIN_MS = 2 * 60 * 1000;

function isChineseLocale() {
  const lang = activeInterfaceLanguage();
  return lang === "zh-CN" || lang === "zh-TW" || lang === "zh-HK";
}

function copy(zh, en, zhTW) {
  const lang = activeInterfaceLanguage();
  if (lang === "zh-TW" || lang === "zh-HK") return zhTW || zh;
  if (lang === "zh-CN") return zh;
  return en;
}

export function useUpdateCenter({ authenticated, vmRunning, ready, networkPaused, job, onConfirm }) {
  const [items, setItems] = useState([]);
  const [checking, setChecking] = useState(false);
  const [activeKind, setActiveKind] = useState("");
  const [error, setError] = useState("");
  const [dismissedUpstream, setDismissedUpstream] = useState(readDismissedUpstreamVersion);
  const lastVmOpenRef = useRef(false);
  const lastUpdateJobRunningRef = useRef(false);
  const lastCheckAtRef = useRef(0);
  const mountedRef = useRef(true);
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const vmOpen = Boolean(vmRunning && ready && !networkPaused);

  const refresh = useCallback(
    async (force = false) => {
      if (!authenticated) return;
      lastCheckAtRef.current = Date.now();
      setChecking(true);
      try {
        const res = await api(force ? "/updates/available?force=1" : "/updates/available");
        if (!mountedRef.current) return;
        setItems(Array.isArray(res?.items) ? res.items : []);
        if (force) setError("");
      } catch {
        // Silent background check: never clutter the sidebar on transient offline states.
      } finally {
        if (mountedRef.current) setChecking(false);
      }
    },
    [authenticated],
  );

  // Initial check + re-check when VM transitions to online/open; clear local state if unauthenticated or switched to remote host.
  useEffect(() => {
    if (!authenticated) {
      lastVmOpenRef.current = false;
      lastCheckAtRef.current = 0;
      setItems([]);
      setError("");
      return;
    }
    const becameOpen = vmOpen && !lastVmOpenRef.current;
    lastVmOpenRef.current = vmOpen;
    if (becameOpen || items.length === 0) {
      void refresh(becameOpen);
    }
  }, [authenticated, vmOpen]);

  // Periodic background refresh while window is visible, plus immediate stale-check
  // when returning from sleep, switching back to the window, or regaining network.
  useEffect(() => {
    if (!authenticated) return;
    const isWindowVisible = () =>
      document.visibilityState !== "hidden" && window.cageWindowVisible !== false;
    const maybeWakeRefresh = () => {
      if (!isWindowVisible()) return;
      if (shouldRefreshOnWake(lastCheckAtRef.current, Date.now(), WAKE_RECHECK_MIN_MS)) {
        void refresh(false);
      }
    };
    const timer = setInterval(() => {
      if (isWindowVisible()) {
        void refresh(false);
      }
    }, CHECK_INTERVAL_MS);
    document.addEventListener("visibilitychange", maybeWakeRefresh);
    window.addEventListener("cage-window-visibility", maybeWakeRefresh);
    window.addEventListener("cage-window-focus", maybeWakeRefresh);
    window.addEventListener("online", maybeWakeRefresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", maybeWakeRefresh);
      window.removeEventListener("cage-window-visibility", maybeWakeRefresh);
      window.removeEventListener("cage-window-focus", maybeWakeRefresh);
      window.removeEventListener("online", maybeWakeRefresh);
    };
  }, [authenticated, refresh]);

  // Re-check automatically when an update job completes.
  const updateJobRunning = Boolean(job?.running && UPDATE_JOB_KINDS.has(job.kind));
  useEffect(() => {
    const finished = lastUpdateJobRunningRef.current && !updateJobRunning;
    lastUpdateJobRunningRef.current = updateJobRunning;
    if (finished && authenticated) {
      void refresh(true);
    }
  }, [updateJobRunning, authenticated, refresh]);

  const visibleItems = useMemo(
    () => filterVisibleUpdateItems(items, dismissedUpstream),
    [items, dismissedUpstream],
  );

  const dismissUpstream = useCallback((version) => {
    writeDismissedUpstreamVersion(version);
    setDismissedUpstream(version);
  }, []);

  const waitJob = async (initial) => {
    let current = initial;
    while (current?.running) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      current = await api(`/agent/jobs/${current.id}`);
    }
    if (current?.error || current?.canceled) {
      throw new Error(current.error || copy("操作已取消", "Operation canceled", "操作已取消"));
    }
  };

  const runAction = useCallback(
    async (item) => {
      if (!item) return;
      setError("");
      if (item.kind === "upstream-cage") {
        if (nativeAvailable()) {
          await native("appReference", { kind: "releases" }).catch((err) => {
            if (mountedRef.current) setError(err.message);
          });
        } else if (item.url) {
          window.open(item.url, "_blank", "noopener,noreferrer");
        }
        return;
      }

      if (activeKind || job?.running) return;

      if (item.kind === "claude-desktop") {
        const ok = await onConfirmRef.current({
          title: copy("更新 Claude Desktop？", "Update Claude Desktop?", "更新 Claude Desktop？"),
          body: copy(
            "将通过已配置代理原地更新 Claude Desktop，账号与对话记录完整保留，运行中的实例会自动恢复。",
            "Update Claude Desktop in place via your proxy. Accounts and chats are preserved, and running instances restart automatically.",
            "將透過已設定代理原地更新 Claude Desktop，帳號與對話紀錄完整保留，執行中的實例會自動恢復。",
          ),
          confirm: copy("立即更新", "Update now", "立即更新"),
        });
        if (!ok) return;
        setActiveKind("claude-desktop");
        try {
          await waitJob(await api("/claude-desktop/update", {}));
          await refresh(true);
        } catch (err) {
          if (mountedRef.current) setError(err.message);
        } finally {
          if (mountedRef.current) setActiveKind("");
        }
        return;
      }

      if (item.kind === "claude-code") {
        setActiveKind("claude-code");
        try {
          await waitJob(await api("/environment/claude-code/update", {}));
          await refresh(true);
        } catch (err) {
          if (mountedRef.current) setError(err.message);
        } finally {
          if (mountedRef.current) setActiveKind("");
        }
        return;
      }

      if (item.kind === "components") {
        const ok = await onConfirmRef.current({
          title: copy("更新环境组件？", "Sync environment components?", "更新環境元件？"),
          body: copy(
            "请先保存浏览器和编辑器中的内容。浏览器和编辑器会短暂重启，项目文件与登录状态保留。",
            "Save open work in Browser and Editor first. They will briefly restart while projects and sessions are preserved.",
            "請先儲存瀏覽器和編輯器中的內容。瀏覽器和編輯器會短暫重啟，專案檔案與登入狀態會保留。",
          ),
          confirm: copy("更新组件", "Sync now", "更新元件"),
        });
        if (!ok) return;
        setActiveKind("components");
        try {
          await waitJob(await api("/environment/update", {}));
          await refresh(true);
        } catch (err) {
          if (mountedRef.current) setError(err.message);
        } finally {
          if (mountedRef.current) setActiveKind("");
        }
      }
    },
    [activeKind, job?.running, refresh],
  );

  const busy = Boolean(activeKind) || updateJobRunning;
  const busyKind = activeKind || (updateJobRunning ? job?.kind : "");

  return {
    items,
    visibleItems,
    checking,
    busy,
    busyKind,
    error,
    clearError: () => setError(""),
    refresh,
    runAction,
    dismissUpstream,
  };
}

export function UpdateCenterNotice({ model, collapsed = false }) {
  const tr = useTranslation();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const triggerRef = useRef(null);
  const popoverRef = useRef(null);

  const count = model?.visibleItems?.length || 0;
  const busy = Boolean(model?.busy);
  const showTrigger = busy || count > 0;

  useEffect(() => {
    if (!showTrigger && open) setOpen(false);
  }, [showTrigger, open]);

  const reposition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = Math.min(300, Math.max(200, window.innerWidth - 20));
    const left = Math.max(10, Math.min(rect.left, window.innerWidth - width - 10));
    const bottom = Math.max(10, window.innerHeight - rect.top + 8);
    const maxHeight = Math.max(140, window.innerHeight - bottom - 12);
    setCoords({ left, bottom, width, maxHeight });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    window.addEventListener("resize", reposition);
    return () => window.removeEventListener("resize", reposition);
  }, [open, reposition, count]);

  useEffect(() => {
    if (!open) return;
    const closeAndFocus = () => {
      setOpen(false);
      if (triggerRef.current?.isConnected) triggerRef.current.focus();
    };
    const onPointerDown = (event) => {
      if (triggerRef.current?.contains(event.target) || popoverRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeAndFocus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("cage-close-modal", closeAndFocus);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("cage-close-modal", closeAndFocus);
    };
  }, [open]);

  if (!showTrigger) return null;

  const busyLabel =
    model.busyKind === "claude-desktop" || model.busyKind === "claude-desktop-update"
      ? copy("正在更新 Claude Desktop…", "Updating Claude Desktop…", "正在更新 Claude Desktop…")
      : model.busyKind === "claude-code" || model.busyKind === "claude-code-update"
        ? copy("正在更新 Claude Code…", "Updating Claude Code…", "正在更新 Claude Code…")
        : copy("正在更新组件…", "Updating components…", "正在更新元件…");

  const summaryLabel = busy
    ? busyLabel
    : isChineseLocale()
      ? copy(`${count} 项可用更新`, `${count} updates available`, `${count} 項可用更新`)
      : count === 1
        ? "1 update available"
        : `${count} updates available`;

  const renderTitle = (item) => {
    if (item.kind === "upstream-cage") return copy("Cage 上游新版", "Upstream Cage", "Cage 上游新版");
    if (item.kind === "components") return copy("环境组件", "Environment Components", "環境元件");
    return item.title;
  };

  const renderSubtitle = (item) => {
    if (item.kind === "components") return copy("需要同步运行环境", "Sync required", "需要同步執行環境");
    const span = formatVersionSpan(item.current, item.latest);
    if (item.kind === "upstream-cage") {
      const note = copy("手动合并", "Manual merge", "手動合併");
      return span ? `${span} · ${note}` : note;
    }
    return span;
  };

  const renderActionLabel = (item) => {
    if (item.kind === "upstream-cage") return copy("查看", "View", "檢視");
    if (item.kind === "components") return copy("同步", "Sync", "同步");
    return copy("更新", "Update", "更新");
  };

  const popover =
    open &&
    coords &&
    createPortal(
      <div
        ref={popoverRef}
        className="update-center-popover"
        role="region"
        aria-label={copy("可用更新", "Available updates", "可用更新")}
        style={{
          left: `${coords.left}px`,
          bottom: `${coords.bottom}px`,
          width: `${coords.width}px`,
          maxHeight: `${coords.maxHeight}px`,
        }}
      >
        <div className="update-center-header">
          <strong>{copy("可用更新", "Updates", "可用更新")}</strong>
          <div className="update-center-header-actions">
            <button
              type="button"
              className="icon-button"
              disabled={model.checking || busy}
              aria-label={copy("重新检查更新", "Check again", "重新檢查更新")}
              title={copy("重新检查更新", "Check again", "重新檢查更新")}
              onClick={() => void model.refresh(true)}
            >
              <RefreshCw size={13} className={model.checking ? "spin" : undefined} />
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label={copy("关闭", "Close", "關閉")}
              onClick={() => setOpen(false)}
            >
              <X size={14} />
            </button>
          </div>
        </div>
        <div className="update-center-list">
          {model.visibleItems.map((item) => {
            const itemBusy =
              busy &&
              (model.busyKind === item.kind ||
                model.busyKind === `${item.kind}-update` ||
                (item.kind === "components" && model.busyKind === "environment-update"));
            return (
              <div className="update-center-row" key={item.id}>
                <div className="update-center-row-copy">
                  <span className="update-center-row-title">{renderTitle(item)}</span>
                  <span className="update-center-row-meta">{renderSubtitle(item)}</span>
                </div>
                <div className="update-center-row-actions">
                  <button
                    type="button"
                    className={`update-center-action ${item.kind === "upstream-cage" ? "secondary" : "primary"}`}
                    disabled={busy && item.kind !== "upstream-cage"}
                    onClick={() => {
                      if (item.kind !== "claude-code") setOpen(false);
                      void model.runAction(item);
                    }}
                  >
                    {itemBusy ? <LoaderCircle size={12} className="spin" /> : null}
                    <span>{renderActionLabel(item)}</span>
                    {item.kind === "upstream-cage" ? <ExternalLink size={11} aria-hidden="true" /> : null}
                  </button>
                  {item.kind === "upstream-cage" && item.latest && (
                    <button
                      type="button"
                      className="icon-button update-center-dismiss"
                      aria-label={copy("忽略此版本", "Dismiss this version", "略過此版本")}
                      title={copy("忽略此版本，下次有更新再提醒", "Dismiss until a newer release", "略過此版本，下次有更新再提醒")}
                      onClick={() => model.dismissUpstream(item.latest)}
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        {model.error && (
          <p className="update-center-error" role="alert">
            {localizeBackendMessage(model.error, tr)}
          </p>
        )}
      </div>,
      document.body,
    );

  if (collapsed) {
    return (
      <>
        <button
          ref={triggerRef}
          type="button"
          className={`update-center-collapsed-trigger${open ? " open" : ""}${busy ? " busy" : ""}`}
          aria-expanded={open}
          title={summaryLabel}
          onClick={() => setOpen((v) => !v)}
        >
          {busy ? <LoaderCircle size={12} className="spin" /> : <i className="update-center-dot" aria-hidden="true" />}
          <span>{summaryLabel}</span>
        </button>
        {popover}
      </>
    );
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`update-center-trigger${open ? " open" : ""}${busy ? " busy" : ""}`}
        aria-expanded={open}
        title={summaryLabel}
        onClick={() => setOpen((v) => !v)}
      >
        {busy ? (
          <LoaderCircle size={13} className="spin update-center-spinner" aria-hidden="true" />
        ) : (
          <i className="update-center-dot" aria-hidden="true" />
        )}
        <span className="update-center-trigger-label">{summaryLabel}</span>
        <ChevronUp size={13} className="update-center-chevron" aria-hidden="true" />
      </button>
      {popover}
    </>
  );
}

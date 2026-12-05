import { DesktopList } from "./account-desktops";
import { HostPluginsNav, HostPluginsSidebar, PluginPagesNav } from "./host-plugins";
import { RowActionMenu } from "./row-action-menu";
import { shortcut } from "./platform.mjs";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ChevronRight,
  CircleAlert,
  FileCode2,
  Folder,
  Monitor,
  MoreHorizontal,
  Palette,
  PanelLeftClose,
  Pencil,
  PencilLine,
  Pin,
  PinOff,
  Plus,
  Power,
  RefreshCw,
  Settings,
  Server,
  SquareTerminal,
  Trash2,
} from "lucide-react";
import { ChromeNavIcon, ClawdNavIcon, TailscaleNavIcon } from "./sidebar-icons";
import logo from "./logo.png";
import claudeLogo from "./claude-logo.svg";
import { dropAfter, isClientProjectPath, isPlainShellTerminal, moveItem, orderedProjects as sortProjects, projectAppearance, projectName, readLocal } from "./workspace-state.mjs";
import { ProjectAppearanceDialog, ProjectIcon } from "./project-appearance";
import { WorkspaceTabs } from "./workspace-tabs";
import { SESSION_PREVIEW_LIMIT, previewSessionRows, projectSessionRows, sessionKey, unassignedTerminalTabs } from "./session-order.mjs";
import { AccountMenu } from "./account";
import { useSSHNavigation } from "./remote-hosts";
import { isRemoteClient } from "./client-context.mjs";
import {
  SIDEBAR_VISIBILITY_EVENT,
  readSidebarVisibility,
  resolveSidebarVisibility,
} from "./sidebar-visibility.mjs";
import { useTranslation } from "./interface-language.mjs";

function ProjectActionMenu({
  menu,
  project,
  pinned,
  clientShare,
  ready,
  busy,
  onClose,
  onEditor,
  onPin,
  onRename,
  onAppearance,
  onEdit,
  onRemove,
}) {
  const tr = useTranslation();
  const items = [
    {
      id: "editor",
      label: tr("打开文件"),
      title: tr("在 code-server 中打开项目目录"),
      icon: FileCode2,
      disabled: !ready || busy,
      onSelect: () => onEditor?.(),
    },
    {
      id: "pin",
      label: pinned ? tr("取消置顶") : tr("置顶"),
      icon: pinned ? PinOff : Pin,
      disabled: busy || !onPin,
      onSelect: () => onPin?.(),
    },
    {
      id: "rename",
      label: tr("重命名"),
      icon: Pencil,
      disabled: busy || clientShare || !onRename,
      onSelect: () => onRename?.(),
    },
    {
      id: "appearance",
      label: tr("外观"),
      icon: Palette,
      disabled: busy || !onAppearance,
      onSelect: () => onAppearance?.(),
    },
    {
      id: "edit",
      label: tr("编辑项目"),
      icon: PencilLine,
      disabled: busy || !ready || clientShare || !onEdit,
      onSelect: () => onEdit?.(),
    },
    {
      id: "remove",
      label: tr("移除项目"),
      icon: Trash2,
      danger: true,
      separatorBefore: true,
      disabled: busy || clientShare || !onRemove,
      onSelect: () => onRemove?.(),
    },
  ];
  return (
    <RowActionMenu
      key={menu.path}
      menu={menu}
      menuId="project-action-menu"
      label={tr("{0} 的操作", project)}
      items={items}
      onClose={onClose}
    />
  );
}

export function WorkspaceSidebar({
  workspace,
  projects,
  projectGroups = [],
  projectOrder = [],
  pinnedProjects = [],
  projectAppearances = {},
  tabs,
  sessions = [],
  sessionError,
  sessionRefreshing,
  onSessionRefresh,
  onProjectRefresh,
  projectRefreshing,
  onSessionOpen,
  openingSession,
  sessionOpenError,
  onSessionAccount,
  onSessionArchive,
  onSessionPin,
  onSessionRename,
  saved,
  active,
  home,
  busy,
  ready,
  running,
  runtimeLabel,
  network,
  onHome,
  onOpenProject,
  onProjectSelect,
  onProjectReorder,
  onProjectPin,
  onProjectRename,
  onProjectAppearance,
  onProjectEdit,
  onProjectRemove,
  onSelect,
  onClose,
  onRename,
  onPin,
  onSessionReorder,
  splitDrag,
  onOpenTerminal,
  onCreateShellTerminal,
  onNewTerminal,
  terminalMenuAt,
  onBrowser,
  onTailscale,
  tailscaleOpen,
  plugins,
  onClaudeAccounts,
  claudeAccountsOpen,
  onClaudeWeb,
  onClaudeDesktop,
  defaultDesktopRunning,
  onDefaultDesktopStop,
  accountDesktops,
  onDesktopRename,
  desktopOpen,
  onEditor,
  onSettings,
  onAccountConfirm,
  onAccountStatus,
  onSafety,
  onCollapse,
  updateAction,
  updateNotice,
}) {
  const tr = useTranslation();
  const ssh = useSSHNavigation();
  const [sidebarPrefs, setSidebarPrefs] = useState(() => readSidebarVisibility());
  useEffect(() => {
    const syncPrefs = (event) => setSidebarPrefs(event?.detail || readSidebarVisibility());
    const onStorage = (event) => {
      if (!event.key || event.key === "cage.sidebarVisibility") setSidebarPrefs(readSidebarVisibility());
    };
    window.addEventListener(SIDEBAR_VISIBILITY_EVENT, syncPrefs);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(SIDEBAR_VISIBILITY_EVENT, syncPrefs);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  const navVisibility = resolveSidebarVisibility(sidebarPrefs, { remoteActive: isRemoteClient() });
  const showSSH = Boolean(ssh && navVisibility.ssh);
  const showBrowser = navVisibility.browser;
  const showPlugins = Boolean(plugins && navVisibility.plugins);
  const showTailscale = Boolean(onTailscale && navVisibility.tailscale);
  const showSecondaryNav = showPlugins || showTailscale;
  const [collapsed, setCollapsed] = useState(() => readLocal("claudecage:sidebar-projects-collapsed", {}));
  const updateCollapsed = (updater) => {
    setCollapsed((previous) => {
      const next = typeof updater === "function" ? updater(previous) : updater;
      try { localStorage.setItem("claudecage:sidebar-projects-collapsed", JSON.stringify(next)); } catch {}
      return next;
    });
  };
  const [allSessionsShown, setAllSessionsShown] = useState({});
  const [projectMenu, setProjectMenu] = useState(null);
  const [fallbackDesktopMenu, setFallbackDesktopMenu] = useState(null);
  const [appearanceFor, setAppearanceFor] = useState("");
  const sessionBaseline = useRef(new Map());
  const scroll = useRef(null);
  const projectPointer = useRef(null);
  const suppressProjectClick = useRef(false);
  const [projectDrag, setProjectDrag] = useState(null);
  const pinnedSet = new Set(pinnedProjects);
  const orderedProjects = sortProjects(projects, projectOrder, pinnedProjects);
  const moveProject = (from, to, after) => {
    if (pinnedSet.has(from) !== pinnedSet.has(to)) return;
    const order = moveItem(orderedProjects, from, to, after);
    if (order !== orderedProjects) onProjectReorder(order);
  };
  const projectDrop = (event, from) => {
    const section = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-sidebar-project]");
    const to = section?.dataset.sidebarProject;
    if (!to || to === from || pinnedSet.has(from) !== pinnedSet.has(to) || !scroll.current?.contains(section)) return null;
    return { to, after: dropAfter(section.querySelector(".project-heading"), event.clientY) };
  };
  const endProjectDrag = (event, commit = false) => {
    const current = projectPointer.current;
    if (!current || current.pointerId !== event.pointerId) return;
    projectPointer.current = null;
    if (!current.moved) return;
    suppressProjectClick.current = true;
    setProjectDrag(null);
    const drop = commit && projectDrop(event, current.path);
    if (drop) moveProject(current.path, drop.to, drop.after);
  };
  const openProjectMenu = (path, anchor, point = null) => {
    setProjectMenu((current) => !point && current?.path === path ? null : { path, anchor, point });
  };
  useEffect(() => {
    if (projectMenu && !projects.includes(projectMenu.path)) setProjectMenu(null);
    if (appearanceFor && !projects.includes(appearanceFor)) setAppearanceFor("");
  }, [projectMenu, appearanceFor, projects]);
  const closeAppearance = () => {
    const path = appearanceFor;
    setAppearanceFor("");
    // Return focus to the row's "..." button; compare datasets instead of building a selector from the path.
    requestAnimationFrame(() => [...document.querySelectorAll("[data-sidebar-project]")]
      .find(node => node.dataset.sidebarProject === path)?.querySelector(".project-more-button")?.focus());
  };
  useEffect(() => {
    if (fallbackDesktopMenu && (!defaultDesktopRunning || !onDefaultDesktopStop || accountDesktops)) {
      setFallbackDesktopMenu(null);
    }
  }, [fallbackDesktopMenu, defaultDesktopRunning, onDefaultDesktopStop, accountDesktops]);
  useEffect(() => {
    if (!projectDrag) return;
    const cancel = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      endProjectDrag(projectPointer.current);
    };
    document.addEventListener("keydown", cancel, true);
    return () => document.removeEventListener("keydown", cancel, true);
  }, [Boolean(projectDrag)]);
  const activeTab = tabs.find((tab) => tab.id === active);
  const activeFolder = activeTab && !isPlainShellTerminal(activeTab) ? activeTab.workspace : "";
  const activeWorkspace = projectGroups.find(group => group.folders.includes(activeFolder))?.workspace || activeFolder;
  useEffect(() => {
    if (activeWorkspace)
      updateCollapsed((previous) => previous[activeWorkspace] ? { ...previous, [activeWorkspace]: false } : previous);
  }, [active, activeWorkspace]);
  if (ssh?.expanded) return null;
  const healthy = ready && network.mode === "open";
  const shellTabs = projectSessionRows(tabs.filter(isPlainShellTerminal), [], saved, undefined, sessionBaseline.current);
  // Terminals whose project was removed still count toward the host limit and must stay closable.
  const otherTerminals = projectSessionRows(
    unassignedTerminalTabs(tabs.filter(tab => !isPlainShellTerminal(tab)), projects, projectGroups),
    [], saved, undefined, sessionBaseline.current,
  );
  const mainSidebar = (
    <aside className="workspace-sidebar" aria-label={tr("项目与终端")} inert={plugins?.open}>
      <div className="sidebar-top">
        <button
          type="button"
          className={`sidebar-brand ${home ? "selected" : ""}`}
          onClick={onHome}
          aria-label={tr("工作台")}
          aria-current={home ? "page" : undefined}
          title={tr("工作台")}
        >
          <img className="brand-logo" src={logo} alt="" />
          <span className="brand-name">ClaudeCage</span>
        </button>
        <button
          className="icon-button"
          onClick={onCollapse}
          aria-label={tr("收起侧栏")}
          title={tr("收起侧栏")}
        >
          <PanelLeftClose size={17} />
        </button>
      </div>
      <nav className="sidebar-navigation" aria-label={tr("主导航")}>
        {showSSH && <button className="sidebar-link ssh-navigation" onClick={ssh.open} aria-label={tr("SSH 主机")}><Server size={16} strokeWidth={1.7} /><span className="sidebar-link-label">SSH</span></button>}
        {showBrowser && (
          <div className={`sidebar-browser-row ${!desktopOpen && !home && tabs.some((tab) => tab.id === active && tab.kind !== "terminal") ? "selected" : ""}`}>
            <button
              className="sidebar-link"
              onClick={onBrowser}
              disabled={!ready || busy}
              aria-label={tr("打开浏览器")}
              title={tr("打开浏览器")}
            >
              <ChromeNavIcon size={16} />
              <span className="sidebar-link-label">{tr("浏览器")}</span>
            </button>
            <button
              className="icon-button sidebar-claude-shortcut"
              onClick={onClaudeWeb}
              disabled={!ready || busy}
              aria-label="claude.ai"
              title={tr("打开 claude.ai")}
            >
              <img src={claudeLogo} width="15" height="15" alt="" />
            </button>
          </div>
        )}
        {accountDesktops ? (
          <DesktopList
            model={accountDesktops}
            disabled={!running || busy}
            selected={desktopOpen}
            defaultRunning={defaultDesktopRunning}
            onDefault={onClaudeDesktop}
            onDefaultStop={onDefaultDesktopStop}
            onRename={onDesktopRename}
          />
        ) : (
          <div className={`account-desktop-row ${desktopOpen ? "active" : ""}`}>
            <button
              className="sidebar-link"
              onClick={onClaudeDesktop}
              disabled={!running || busy}
              onContextMenu={(event) => {
                if (!defaultDesktopRunning || !onDefaultDesktopStop || !running || busy) return;
                event.preventDefault();
                const more = event.currentTarget.parentElement?.querySelector(".row-more-button") || event.currentTarget;
                setFallbackDesktopMenu({ anchor: more, point: { x: event.clientX, y: event.clientY } });
              }}
              onKeyDown={(event) => {
                if ((event.key === "F10" && event.shiftKey) || event.key === "ContextMenu") {
                  if (!defaultDesktopRunning || !onDefaultDesktopStop || !running || busy) return;
                  event.preventDefault();
                  const more = event.currentTarget.parentElement?.querySelector(".row-more-button") || event.currentTarget;
                  setFallbackDesktopMenu((current) => current ? null : { anchor: more, point: null });
                }
              }}
            >
              <Monitor size={16} strokeWidth={1.7} />
              <span className="sidebar-link-label">Claude Desktop</span>
            </button>
            {defaultDesktopRunning && (
              <div className="row-action-slot">
                <span className="account-desktop-status" aria-hidden="true"><span className="account-desktop-dot" /></span>
                {onDefaultDesktopStop && (
                  <button
                    type="button"
                    className="icon-button row-more-button"
                    aria-label={tr("{0} 的操作", "Claude Desktop")}
                    title={tr("{0} 的操作", "Claude Desktop")}
                    aria-haspopup="menu"
                    aria-expanded={Boolean(fallbackDesktopMenu)}
                    aria-controls={fallbackDesktopMenu ? "fallback-desktop-action-menu" : undefined}
                    disabled={!running || busy}
                    onClick={(event) => {
                      const anchor = event.currentTarget;
                      setFallbackDesktopMenu((current) => current ? null : { anchor, point: null });
                    }}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                )}
              </div>
            )}
          </div>
        )}
        {onOpenTerminal && (
          <div className="sidebar-terminal-group">
            <div className="sidebar-browser-row sidebar-terminal-row">
              <button
                className="sidebar-link"
                onClick={onOpenTerminal}
                disabled={!running || busy}
                aria-label={tr("终端")}
                title={`${tr("终端")} ${shortcut("⇧⌘↵")}`}
              >
                <SquareTerminal size={16} strokeWidth={1.7} />
                <span className="sidebar-link-label">{tr("终端")}</span>
                {shellTabs.length > 0 && <span className="sidebar-count-badge" aria-hidden="true">{shellTabs.length}</span>}
              </button>
              <button
                className="icon-button sidebar-terminal-new"
                onClick={onCreateShellTerminal || onOpenTerminal}
                disabled={!running || busy}
                aria-label={tr("新建终端")}
                title={tr("新建终端")}
              >
                <Plus size={15} />
              </button>
            </div>
            {shellTabs.length > 0 && (
              <div className="sidebar-terminal-children">
                <WorkspaceTabs
                  tabs={shellTabs}
                  saved={saved}
                  active={home || desktopOpen ? "" : active}
                  label={tr("终端")}
                  busy={busy}
                  ready={ready}
                  onSelect={onSelect}
                  onClose={onClose}
                  onRename={onRename}
                  onPin={onPin}
                  splitDrag={splitDrag}
                />
              </div>
            )}
          </div>
        )}
        <button className={`sidebar-link ${claudeAccountsOpen ? "selected" : ""}`} onClick={onClaudeAccounts}
          aria-current={claudeAccountsOpen ? "page" : undefined} title={tr("Claude 账号管理")}>
          <ClawdNavIcon size={16} /><span className="sidebar-link-label">{tr("Claude 账号管理")}</span>
        </button>
        {showSecondaryNav && (
          <>
            <div className="sidebar-nav-divider" aria-hidden="true" />
            {showPlugins && <HostPluginsNav open={plugins.open} onOpen={plugins.onOpen} />}
            {showTailscale && <button className={`sidebar-link ${tailscaleOpen ? "selected" : ""}`} aria-current={tailscaleOpen ? "page" : undefined} onClick={onTailscale} aria-label={tr("打开 Tailscale")}><TailscaleNavIcon size={16} /><span className="sidebar-link-label">Tailscale</span></button>}
            {showPlugins && plugins?.pages?.length > 0 && (
              <PluginPagesNav
                pages={plugins.pages}
                selected={plugins.pageOpen}
                floatingOpen={plugins.floatingOpen}
                desktopRunning={plugins.desktopRunning}
                disabled={!running}
                onOpen={plugins.onView}
                onDesktopStop={plugins.onDesktopStop}
              />
            )}
          </>
        )}
      </nav>
      <div className="sidebar-scroll" ref={scroll}>
        <div className="sidebar-section-heading">
          <span>{tr("项目")}</span>
          <span className="sidebar-section-actions">
            {onProjectRefresh && (
              <button
                className="icon-button"
                onClick={onProjectRefresh}
                aria-label={tr("刷新项目文件")}
                title={tr("刷新项目文件：让环境立即看到在本机上所做的改动")}
                disabled={busy || !running || projectRefreshing}
              >
                <RefreshCw size={14} className={projectRefreshing ? "spin" : undefined} />
              </button>
            )}
            <button
              className="icon-button"
              onClick={() => onOpenProject()}
              aria-label={tr("添加项目")}
              title={tr("添加项目")}
              disabled={busy}
            >
              <Plus size={15} />
            </button>
          </span>
        </div>
        {sessionError && (
          <div className="sidebar-session-error">
            <div role="alert">
              <div className="sidebar-session-error-heading">
                <CircleAlert size={16} aria-hidden="true" />
                <strong>{tr("会话列表暂未更新")}</strong>
              </div>
              <p>{sessionError}</p>
            </div>
            <button
              onClick={onSessionRefresh}
              disabled={sessionRefreshing || busy || !running}
              aria-busy={sessionRefreshing || undefined}
            >
              <RefreshCw size={14} aria-hidden="true" />
              {sessionRefreshing ? tr("正在读取…") : tr("重新读取会话")}
            </button>
          </div>
        )}
        {orderedProjects.map((path, index) => {
          const group = projectGroups.find(group => group.workspace === path);
          const folders = group?.folders || [path];
          const project = projectName(path, projectGroups);
          const pinned = pinnedSet.has(path);
          const appearance = projectAppearance(projectAppearances, path);
          const rows = projectSessionRows(tabs.filter(tab => tab.kind === "terminal" && !isPlainShellTerminal(tab) && folders.includes(tab.workspace)),
            sessions.filter(session => folders.includes(session.workspace)), saved, saved.sessionOrder?.[path], sessionBaseline.current);
          const rowMetadata = { ...saved };
          for (const row of rows) rowMetadata[row.id] = { ...saved[row.id], pinned: row.sessionPinned };
          const expanded = !collapsed[path];
          const showAllSessions = Boolean(allSessionsShown[path]);
          const visibleRows = previewSessionRows(rows, active, showAllSessions);
          return (
            <section
              className="sidebar-project"
              key={path}
              aria-label={tr("项目 {0}", (project))}
              data-sidebar-project={path}
              data-project-pinned={pinned || undefined}
              data-project-color={appearance.color || undefined}
              data-project-icon={appearance.icon || undefined}
              data-drop-position={projectDrag?.drop?.to === path ? projectDrag.drop.after ? "after" : "before" : undefined}
              data-project-dragging={projectDrag?.from === path || undefined}
            >
              <div
                className={`project-heading ${folders.includes(workspace) ? "current-project" : ""}`}
              >
                <button
                  className="project-disclosure"
                  title={folders.join("\n")}
                  aria-expanded={expanded}
                  aria-keyshortcuts={[
                    !busy && !isClientProjectPath(path) && onProjectRename ? "F2" : "",
                    projects.length > 1 ? "Alt+ArrowUp Alt+ArrowDown" : "",
                  ].filter(Boolean).join(" ") || undefined}
                  onContextMenu={event => {
                    if (busy) return;
                    event.preventDefault();
                    const more = event.currentTarget.parentElement?.querySelector(".project-more-button") || event.currentTarget;
                    openProjectMenu(path, more, { x: event.clientX, y: event.clientY });
                  }}
                  onPointerDown={event => {
                    if (event.button !== 0 || !event.isPrimary) return;
                    suppressProjectClick.current = false;
                    if (projects.length < 2) return;
                    projectPointer.current = { path, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={event => {
                    const current = projectPointer.current;
                    if (!current || current.pointerId !== event.pointerId) return;
                    if (!event.buttons) return endProjectDrag(event);
                    if (!current.moved && Math.hypot(event.clientX - current.x, event.clientY - current.y) < 5) return;
                    current.moved = true;
                    setProjectDrag({ from: path, drop: projectDrop(event, path) });
                  }}
                  onPointerUp={event => endProjectDrag(event, true)}
                  onPointerCancel={endProjectDrag}
                  onLostPointerCapture={endProjectDrag}
                  onKeyDown={event => {
                    if (event.key === "F2" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.repeat) {
                      if (busy || isClientProjectPath(path) || !onProjectRename) return;
                      event.preventDefault();
                      onProjectRename(path);
                      return;
                    }
                    if ((event.key === "F10" && event.shiftKey) || event.key === "ContextMenu") {
                      if (busy) return;
                      event.preventDefault();
                      const more = event.currentTarget.parentElement?.querySelector(".project-more-button") || event.currentTarget;
                      openProjectMenu(path, more);
                      return;
                    }
                    if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
                    event.preventDefault();
                    const after = event.key === "ArrowDown";
                    const target = orderedProjects[index + (after ? 1 : -1)];
                    if (target && pinnedSet.has(target) === pinned) {
                      moveProject(path, target, after);
                      const button = event.currentTarget;
                      requestAnimationFrame(() => button.focus());
                    }
                  }}
                  onClick={event => {
                    if (event.detail && suppressProjectClick.current) {
                      suppressProjectClick.current = false;
                      return;
                    }
                    updateCollapsed((previous) => ({
                      ...previous,
                      [path]: expanded,
                    }));
                    setAllSessionsShown((previous) => ({ ...previous, [path]: false }));
                    onProjectSelect(path);
                  }}
                >
                  <ChevronRight size={12} className={`project-chevron ${expanded ? "expanded" : ""}`} aria-hidden="true" />
                  <ProjectIcon icon={appearance.icon} expanded={expanded} />
                  <span className="project-name-label">{project}</span>
                  {pinned && <Pin size={11} className="project-pin" aria-label={tr("已置顶")} />}
                </button>
                {rows.length > 0 && (
                  <span className="project-count-badge" aria-hidden="true">{rows.length}</span>
                )}
                <div className="project-heading-actions">
                  <button
                    className="icon-button"
                    aria-label={tr("在 {0} 新建终端", (project))}
                    title={tr("新建终端")}
                    aria-haspopup="menu"
                    data-terminal-location={path}
                    disabled={!running || busy}
                    onClick={(event) => {
                      setProjectMenu(null);
                      updateCollapsed((previous) => ({
                        ...previous,
                        [path]: false,
                      }));
                      onNewTerminal(path, event.currentTarget);
                    }}
                  >
                    <Plus size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon-button project-more-button"
                    aria-label={tr("{0} 的操作", (project))}
                    title={tr("{0} 的操作", (project))}
                    aria-haspopup="menu"
                    aria-expanded={projectMenu?.path === path}
                    aria-controls={projectMenu?.path === path ? "project-action-menu" : undefined}
                    disabled={busy}
                    onClick={(event) => openProjectMenu(path, event.currentTarget)}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                </div>
              </div>
              {terminalMenuAt(path)}
              {expanded && folders.length > 1 && <div className="sidebar-project-folders" aria-label={tr("{0} 的文件夹", (project))}>
                {folders.map((folder, index) => <button key={folder} title={folder} disabled={!ready || busy} onClick={() => onEditor(folder)} aria-label={tr("打开文件夹 {0} 的编辑器", (projectName(folder)))}><Folder size={13} /><span>{projectName(folder)}</span>{index === 0 && <small>{tr("默认")}</small>}</button>)}
              </div>}
              <div
                className={`project-children ${expanded ? "expanded" : ""}`}
                inert={!expanded}
              >
                <div>
                  {!!rows.length && (
                    <WorkspaceTabs
                      tabs={visibleRows}
                      saved={rowMetadata}
                      openingSession={openingSession}
                      sessionOpenError={sessionOpenError}
                      onSessionAccount={onSessionAccount}
                      active={home || desktopOpen ? "" : active}
                      label={tr("{0} 的终端", (project))}
                      busy={busy}
                      ready={ready}
                      onSelect={(id, ...args) => {
                        const row = rows.find(row => row.id === id);
                        if (row?.historySession) onSessionOpen(row.historySession);
                        else onSelect(id, ...args);
                      }}
                      onClose={(row, anchor) => row.historySession ? onSessionArchive(row.historySession, anchor) : onClose(row, anchor)}
                      onRename={row => row.historySession ? onSessionRename(row.historySession) : onRename(row)}
                      onPin={id => {
                        const row = rows.find(row => row.id === id);
                        if (row?.historySession) onSessionPin(row.historySession);
                        else onPin(id);
                      }}
                      onSidebarReorder={(from, to, after) => {
                        const keys = rows.map(sessionKey);
                        const keyFor = id => {
                          const row = rows.find(row => row.id === id);
                          return row && sessionKey(row);
                        };
                        const order = moveItem(keys, keyFor(from), keyFor(to), after);
                        if (order !== keys) onSessionReorder(path, order);
                      }}
                      splitDrag={splitDrag}
                    />
                  )}
                  {(showAllSessions ? rows.length > SESSION_PREVIEW_LIMIT : rows.length > visibleRows.length) && (
                    <button
                      className="project-session-toggle"
                      aria-expanded={showAllSessions}
                      onClick={() => setAllSessionsShown((previous) => ({
                        ...previous,
                        [path]: !showAllSessions,
                      }))}
                    >
                      {showAllSessions ? tr("收起显示") : tr("展开显示")}
                    </button>
                  )}
                  {!rows.length && !running && (
                    <p className="sidebar-empty">{tr("启动后可新建终端")}</p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
        {!!otherTerminals.length && (
          <section className="sidebar-project sidebar-other-terminals" aria-label={tr("其他终端")}>
            <div className="sidebar-section-heading"><span>{tr("其他终端")}</span></div>
            <WorkspaceTabs
              tabs={otherTerminals}
              saved={saved}
              active={home || desktopOpen ? "" : active}
              label={tr("其他终端")}
              busy={busy}
              ready={ready}
              onSelect={onSelect}
              onClose={onClose}
              onRename={onRename}
              onPin={onPin}
              splitDrag={splitDrag}
            />
          </section>
        )}
        {!projects.length && (
          <p className="sidebar-empty">{tr("打开本地文件夹开始工作")}</p>
        )}
      </div>
      <div className="sidebar-bottom">
        {updateNotice}
        <button className="sidebar-status" onClick={onSafety}>
          <i className={`status-dot ${network.mode}`} />
          <span>{healthy ? tr("环境运行正常") : runtimeLabel}</span>
        </button>
        <div className="sidebar-footer-actions">
          <AccountMenu onSettings={onSettings} onConfirm={onAccountConfirm} onStatus={onAccountStatus} busy={busy} />
          <button className="icon-button" aria-label={tr("设置")} title={`${tr("设置")} ${shortcut("⌘,")}`} onClick={() => onSettings("keyboard")}><Settings size={17} /></button>
          {updateAction}
        </div>
      </div>
    </aside>
  );
  const activeProjectMenu = projectMenu && projects.includes(projectMenu.path) ? (
    <ProjectActionMenu
      menu={projectMenu}
      project={projectName(projectMenu.path, projectGroups)}
      pinned={pinnedSet.has(projectMenu.path)}
      clientShare={isClientProjectPath(projectMenu.path)}
      ready={ready}
      busy={busy}
      onClose={() => setProjectMenu(null)}
      onEditor={() => onEditor(projectMenu.path)}
      onPin={onProjectPin ? () => onProjectPin(projectMenu.path) : undefined}
      onRename={onProjectRename ? () => onProjectRename(projectMenu.path) : undefined}
      onAppearance={onProjectAppearance ? () => setAppearanceFor(projectMenu.path) : undefined}
      onEdit={onProjectEdit ? () => onProjectEdit(projectMenu.path) : undefined}
      onRemove={onProjectRemove ? () => onProjectRemove(projectMenu.path) : undefined}
    />
  ) : null;
  return (
    <div className="workspace-sidebar-stack">
      {mainSidebar}
      {activeProjectMenu}
      {fallbackDesktopMenu && defaultDesktopRunning && onDefaultDesktopStop && (
        <RowActionMenu
          menu={fallbackDesktopMenu}
          menuId="fallback-desktop-action-menu"
          label={tr("{0} 的操作", "Claude Desktop")}
          items={[
            {
              id: "stop",
              label: tr("关闭应用"),
              icon: Power,
              disabled: !running || busy,
              onSelect: (anchor) => onDefaultDesktopStop(null, anchor),
            },
          ]}
          onClose={() => setFallbackDesktopMenu(null)}
        />
      )}
      {appearanceFor && onProjectAppearance && projects.includes(appearanceFor) && createPortal(
        <ProjectAppearanceDialog
          key={appearanceFor}
          path={appearanceFor}
          project={projectName(appearanceFor, projectGroups)}
          saved={projectAppearances}
          onClose={closeAppearance}
          onSave={value => {
            if (onProjectAppearance(appearanceFor, value)) closeAppearance();
          }}
        />,
        document.body,
      )}
      {plugins && <HostPluginsSidebar visible={plugins.open} model={plugins.model} page={plugins.page} onPage={plugins.onPage}
        onBack={plugins.onBack} onConfirm={plugins.onConfirm} />}
    </div>
  );
}

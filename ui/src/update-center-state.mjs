const DISMISSED_UPSTREAM_KEY = "claudecage:dismissed-upstream-version";

export const UPDATE_JOB_KINDS = new Set([
  "claude-desktop-update",
  "claude-code-update",
  "environment-update",
  "environment-tools",
]);

export function readDismissedUpstreamVersion(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(DISMISSED_UPSTREAM_KEY) || "";
  } catch {
    return "";
  }
}

export function writeDismissedUpstreamVersion(version, storage = globalThis.localStorage) {
  try {
    if (!storage) return;
    if (version) storage.setItem(DISMISSED_UPSTREAM_KEY, version);
    else storage.removeItem(DISMISSED_UPSTREAM_KEY);
  } catch {
    // Ignore restricted storage contexts.
  }
}

export function filterVisibleUpdateItems(items, dismissedUpstream) {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => {
    if (!item || !item.id) return false;
    if (item.kind === "upstream-cage" && dismissedUpstream && item.latest === dismissedUpstream) {
      return false;
    }
    return true;
  });
}

export function formatVersionSpan(current, latest) {
  const fmt = (v) => (v ? (v.startsWith("v") ? v : `v${v}`) : "");
  if (current && latest) return `${fmt(current)} → ${fmt(latest)}`;
  if (latest) return fmt(latest);
  return "";
}

export function shouldRefreshOnWake(lastCheckedMs, nowMs, minIntervalMs = 2 * 60 * 1000) {
  if (!Number.isFinite(nowMs) || nowMs <= 0) return false;
  if (!Number.isFinite(lastCheckedMs) || lastCheckedMs <= 0) return true;
  return nowMs - lastCheckedMs >= minIntervalMs;
}

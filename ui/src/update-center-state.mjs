export const UPDATE_JOB_KINDS = new Set([
  "claude-desktop-update",
  "claude-code-update",
]);

const ALLOWED_UPDATE_KINDS = new Set(["claude-desktop", "claude-code"]);

export function filterVisibleUpdateItems(items) {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => Boolean(item && item.id && ALLOWED_UPDATE_KINDS.has(item.kind)));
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

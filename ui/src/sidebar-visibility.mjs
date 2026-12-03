const STORAGE_KEY = "claudecage:sidebar-visibility";
export const SIDEBAR_VISIBILITY_EVENT = "claudecage-sidebar-visibility";

export const DEFAULT_SIDEBAR_VISIBILITY = Object.freeze({
  ssh: false,
  browser: true,
  plugins: true,
  tailscale: true,
});

export function normalizeSidebarVisibility(raw) {
  const next = { ...DEFAULT_SIDEBAR_VISIBILITY };
  if (!raw || typeof raw !== "object") return next;
  for (const key of Object.keys(DEFAULT_SIDEBAR_VISIBILITY)) {
    if (typeof raw[key] === "boolean") next[key] = raw[key];
  }
  return next;
}

export function readSidebarVisibility(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SIDEBAR_VISIBILITY };
    return normalizeSidebarVisibility(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SIDEBAR_VISIBILITY };
  }
}

export function writeSidebarVisibility(patch, storage = globalThis.localStorage) {
  const merged = normalizeSidebarVisibility({ ...readSidebarVisibility(storage), ...patch });
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignore restricted storage contexts.
  }
  if (typeof globalThis.dispatchEvent === "function" && typeof globalThis.CustomEvent === "function") {
    globalThis.dispatchEvent(new globalThis.CustomEvent(SIDEBAR_VISIBILITY_EVENT, { detail: merged }));
  }
  return merged;
}

export function resolveSidebarVisibility(prefs, { remoteActive = false } = {}) {
  const normalized = normalizeSidebarVisibility(prefs);
  return {
    ...normalized,
    // Never hide SSH navigation while an active remote host session is connected.
    ssh: normalized.ssh || Boolean(remoteActive),
  };
}

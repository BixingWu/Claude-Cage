import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SIDEBAR_VISIBILITY,
  normalizeSidebarVisibility,
  readSidebarVisibility,
  resolveSidebarVisibility,
  writeSidebarVisibility,
} from "./sidebar-visibility.mjs";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test("sidebar visibility defaults hide SSH and preserve other primary items", () => {
  const storage = memoryStorage();
  assert.deepEqual(readSidebarVisibility(storage), DEFAULT_SIDEBAR_VISIBILITY);
  assert.equal(readSidebarVisibility(storage).ssh, false);
  assert.equal(readSidebarVisibility(storage).browser, true);
  assert.equal(readSidebarVisibility(storage).plugins, true);
  assert.equal(readSidebarVisibility(storage).tailscale, true);
});

test("writeSidebarVisibility persists partial updates and ignores invalid fields", () => {
  const storage = memoryStorage();
  const updated = writeSidebarVisibility({ ssh: true, tailscale: false, bogus: 123 }, storage);
  assert.deepEqual(updated, { ssh: true, browser: true, plugins: true, tailscale: false });
  assert.deepEqual(readSidebarVisibility(storage), updated);
  assert.deepEqual(normalizeSidebarVisibility({ ssh: "yes", browser: false }), {
    ssh: false,
    browser: false,
    plugins: true,
    tailscale: true,
  });
});

test("resolveSidebarVisibility always surfaces SSH while connected to a remote host", () => {
  const resolved = resolveSidebarVisibility({ ssh: false, browser: true, plugins: false, tailscale: false }, { remoteActive: true });
  assert.equal(resolved.ssh, true);
  assert.equal(resolved.plugins, false);
  assert.equal(resolved.tailscale, false);
});

import assert from "node:assert/strict";
import test from "node:test";
import { filterVisibleUpdateItems, formatVersionSpan, shouldRefreshOnWake } from "./update-center-state.mjs";

test("filterVisibleUpdateItems hides dismissed upstream version while preserving newer ones and Claude updates", () => {
  const items = [
    { id: "claude-desktop", kind: "claude-desktop", title: "Claude Desktop", current: "1.20186.1", latest: "1.20186.7" },
    { id: "claude-code", kind: "claude-code", title: "Claude Code", current: "2.1.334", latest: "2.1.335" },
    { id: "upstream-cage", kind: "upstream-cage", title: "Cage", current: "0.2.4", latest: "0.2.5" },
  ];

  assert.equal(filterVisibleUpdateItems(items, "").length, 3);

  const dismissed025 = filterVisibleUpdateItems(items, "0.2.5");
  assert.deepEqual(dismissed025.map((i) => i.id), ["claude-desktop", "claude-code"]);

  const dismissed024 = filterVisibleUpdateItems(items, "0.2.4");
  assert.equal(dismissed024.length, 3);

  const onlyUpstream = [items[2]];
  assert.deepEqual(filterVisibleUpdateItems(onlyUpstream, "0.2.5"), []);
  assert.equal(formatVersionSpan("1.20186.1", "1.20186.7"), "v1.20186.1 → v1.20186.7");
  assert.equal(formatVersionSpan("", "0.2.5"), "v0.2.5");
});

test("shouldRefreshOnWake throttles rapid refocuses and refreshes after sleep or backgrounding", () => {
  const now = 1_700_000_000_000;
  assert.equal(shouldRefreshOnWake(0, now), true);
  assert.equal(shouldRefreshOnWake(now - 30_000, now), false);
  assert.equal(shouldRefreshOnWake(now - 120_000, now), true);
  assert.equal(shouldRefreshOnWake(now - 35 * 60 * 1000, now), true);
});

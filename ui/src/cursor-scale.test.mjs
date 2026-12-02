import assert from "node:assert/strict";
import test from "node:test";

const noop = () => {};
Object.assign(globalThis, {
  window: globalThis,
  addEventListener: noop,
  removeEventListener: noop,
  MutationObserver: class { observe() {} disconnect() {} },
});
globalThis.document = {
  documentElement: {},
  body: { appendChild: noop, removeChild: noop },
  addEventListener: noop,
  removeEventListener: noop,
  getElementById: () => null,
  createElement: () => ({ style: {}, getContext: () => ({}), appendChild: noop, remove: noop }),
};

const Cursor = (await import("../vendor/novnc/core/util/cursor.js")).default;
const { normalizeDensity: normalizeCursorDensity, scaleHotspot, formatCursorValue } = Cursor;
const RFB = (await import("../vendor/novnc/core/rfb.js")).default;

test("normalizeCursorDensity clamps non-HiDPI and extreme values safely", () => {
  assert.equal(normalizeCursorDensity(1), 1);
  assert.equal(normalizeCursorDensity(0.5), 1);
  assert.equal(normalizeCursorDensity(0), 1);
  assert.equal(normalizeCursorDensity(NaN), 1);
  assert.equal(normalizeCursorDensity(1.5), 1.5);
  assert.equal(normalizeCursorDensity(2), 2);
  assert.equal(normalizeCursorDensity(1.999), 2);
  assert.equal(normalizeCursorDensity(6), 4);
});

test("scaleHotspot converts framebuffer cursor hotspot to CSS pixels within bounds", () => {
  assert.equal(scaleHotspot(0, 48, 2), 0);
  assert.equal(scaleHotspot(16, 48, 2), 8);
  assert.equal(scaleHotspot(47, 48, 2), 23);
  assert.equal(scaleHotspot(48, 48, 2), 23);
  assert.equal(scaleHotspot(15, 36, 1.5), 10);
});

test("formatCursorValue keeps 1x cursors unchanged", () => {
  const result = formatCursorValue("data:image/png;base64,AA", 4, 6, 24, 24, 1, () => true);
  assert.equal(result.css, "url(data:image/png;base64,AA) 4 6, default");
  assert.equal(result.downsample, false);
  assert.equal(result.density, 1);
});

test("formatCursorValue uses image-set for Retina 2x and 1.5x cursors", () => {
  const supportsStandard = (val) => val.startsWith("image-set(");
  const r2 = formatCursorValue("data:image/png;base64,AA", 12, 8, 48, 48, 2, supportsStandard);
  assert.equal(r2.css, "image-set(url(data:image/png;base64,AA) 2x) 6 4, default");
  assert.equal(r2.hotx, 6);
  assert.equal(r2.hoty, 4);
  assert.equal(r2.downsample, false);

  const r15 = formatCursorValue("data:image/png;base64,AA", 9, 12, 36, 36, 1.5, supportsStandard);
  assert.equal(r15.css, "image-set(url(data:image/png;base64,AA) 1.5x) 6 8, default");
  assert.equal(r15.downsample, false);
});

test("formatCursorValue falls back to -webkit-image-set and downsampling when needed", () => {
  const supportsWebkitOnly = (val) => val.startsWith("-webkit-image-set(");
  const rw = formatCursorValue("data:image/png;base64,AA", 10, 14, 48, 48, 2, supportsWebkitOnly);
  assert.equal(rw.css, "-webkit-image-set(url(data:image/png;base64,AA) 2x) 5 7, default");
  assert.equal(rw.downsample, false);

  const rd = formatCursorValue("data:image/png;base64,AA", 10, 14, 48, 48, 2, () => false);
  assert.equal(rd.css, "url(data:image/png;base64,AA) 5 7, default");
  assert.equal(rd.downsample, true);
});

test("RFB._cursorDensity derives density from CageDisplay scale and CageBrowserDisplay rect", () => {
  assert.equal(RFB.prototype._cursorDensity.call({ _display: { scale: 0.5 } }), 2);
  assert.equal(RFB.prototype._cursorDensity.call({ _display: { scale: 2 / 3 } }), 1.5);
  assert.equal(RFB.prototype._cursorDensity.call({ _display: { scale: 1, width: 3024 }, _canvas: { getBoundingClientRect: () => ({ width: 1512 }) } }), 2);
  assert.equal(RFB.prototype._cursorDensity.call({ _display: { scale: 1, width: 1280 }, _canvas: { getBoundingClientRect: () => ({ width: 1280 }) } }), 1);
});

test("RFB._refreshCursor passes HiDPI density for guest cursors but keeps dot cursor at 1x", () => {
  const calls = [];
  const rfb = Object.create(RFB.prototype);
  rfb._rfbConnectionState = "connected";
  rfb._showDotCursor = false;
  rfb._display = { scale: 0.5 };
  rfb._cursorImage = { rgbaPixels: new Uint8Array([0, 0, 0, 255]), hotx: 8, hoty: 12, w: 48, h: 48 };
  rfb._cursor = { change: (...args) => calls.push(args) };

  rfb._refreshCursor();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][5], 2);

  rfb._showDotCursor = true;
  rfb._cursorImage = { rgbaPixels: new Uint8Array([0, 0, 0, 0]), hotx: 0, hoty: 0, w: 1, h: 1 };
  rfb._refreshCursor();
  assert.equal(calls.length, 2);
  assert.equal(calls[1][5], 1);
});

import assert from "node:assert/strict";
import test from "node:test";
import { applyDisplayQuality } from "./remote-display.mjs";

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

const RFB = (await import("../vendor/novnc/core/rfb.js")).default;
const { encodings } = await import("../vendor/novnc/core/encodings.js");

test("applyDisplayQuality enables lossless Tight mode locally and preserves WAN quality remotely", () => {
  const local = {};
  applyDisplayQuality(local, { remote: false });
  assert.equal(local.lossless, true);
  assert.equal(local.compressionLevel, 1);

  const remote = {};
  applyDisplayQuality(remote, { remote: true });
  assert.equal(remote.lossless, false);
  assert.equal(remote.qualityLevel, 8);
  assert.equal(remote.compressionLevel, 2);
});

test("RFB._sendEncodings omits lossy JPEG and QualityLevel pseudo-encoding when lossless is true", () => {
  const sent = [];
  const orig = RFB.messages.clientEncodings;
  RFB.messages.clientEncodings = (_sock, encs) => sent.push([...encs]);
  try {
    const rfb = Object.create(RFB.prototype);
    rfb._fbDepth = 24;
    rfb._qualityLevel = 8;
    rfb._compressionLevel = 1;
    rfb._lossless = true;
    rfb._sock = {};
    rfb._cageBrowserDisplay = false;
    rfb._sendEncodings();

    const localEncs = sent.at(-1);
    assert.ok(localEncs.includes(encodings.encodingTight));
    assert.ok(localEncs.includes(encodings.encodingTightPNG));
    assert.ok(localEncs.includes(encodings.encodingCopyRect));
    assert.ok(localEncs.includes(encodings.pseudoEncodingCompressLevel0 + 1));
    assert.ok(!localEncs.includes(encodings.encodingJPEG));
    assert.ok(!localEncs.includes(encodings.encodingH264));
    for (let q = 0; q <= 9; q++) {
      assert.ok(!localEncs.includes(encodings.pseudoEncodingQualityLevel0 + q));
    }

    rfb._lossless = false;
    rfb._compressionLevel = 2;
    rfb._sendEncodings();
    const remoteEncs = sent.at(-1);
    assert.ok(remoteEncs.includes(encodings.encodingJPEG));
    assert.ok(remoteEncs.includes(encodings.pseudoEncodingQualityLevel0 + 8));
    assert.ok(remoteEncs.includes(encodings.pseudoEncodingCompressLevel0 + 2));
  } finally {
    RFB.messages.clientEncodings = orig;
  }
});

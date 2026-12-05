export async function commitDesktopText(request, state, text, valid) {
  if (!state.available || !state.context || !valid()) throw new Error("输入位置已失去焦点，请重新点击输入框");
  try {
    const direct = await request({ mode: "insert", context: state.context, text });
    if (!direct.available) throw new Error("文字输入未完成，请重新点击输入框");
    return;
  } catch (error) {
    // Fall back to two-step begin+commit on older guest bridges without "insert".
    if (!String(error?.message || "").includes("Invalid input mode")) throw error;
  }
  const session = crypto.randomUUID().replaceAll("-", "");
  const begun = await request({ mode: "begin", context: state.context, session, sequence: 0 });
  if (!begun.available || !valid()) throw new Error("输入位置已失去焦点，请重新点击输入框");
  const result = await request({ mode: "commit", session, sequence: 1, text });
  if (!result.available) throw new Error("文字输入未完成，请重新点击输入框");
}

// Fence VNC clicks/keys only when beginning a composition, keep subsequent
// updates/commits ordered in the RFB input chain without per-keystroke VNC
// fence stalls, and drop intermediate preedit updates superseded while queued.
export function coalescedComposition(client, send) {
  const latestUpdate = new Map();
  const enqueue = typeof client._cageQueueInput === "function"
    ? (fn) => client._cageQueueInput(fn)
    : (fn) => client.cageRunInput(fn);
  return (id, value) => {
    const { session, mode, sequence } = value;
    if (session) {
      if (mode === "update") latestUpdate.set(session, sequence);
      else if (mode === "commit" || mode === "cancel") latestUpdate.delete(session);
    }
    if (mode === "begin") {
      return client.cageRunInput(() => send(id, value));
    }
    return enqueue(async () => {
      if (mode === "update" && session && latestUpdate.get(session) !== sequence) {
        return { available: true };
      }
      try {
        return await send(id, value);
      } finally {
        if (mode === "update" && session && latestUpdate.get(session) === sequence) {
          latestUpdate.delete(session);
        }
      }
    });
  };
}

// Default Desktop uses the workbench input endpoint (or direct WebSocket relay).
// Older guest sessions expose no editable context and rely on VNC paste for committed text.
export function desktopTextInput(client, request, valid, sharedClipboard) {
  let seenContext = false;
  const status = async (session) => {
    const state = await request({ mode: "status", session });
    if (state.available && state.context) seenContext = true;
    return state;
  };
  return {
    status,
    insert(text, { committed = false } = {}) {
      if (!committed && !sharedClipboard()) return client.cagePasteText(text);
      return client.cageRunInput(async (_sendKey, paste) => {
        const state = await status();
        if (committed && !state.available && !seenContext && !sharedClipboard() && valid(committed)) return paste(text);
        return commitDesktopText(request, state, text, () => valid(committed));
      });
    },
  };
}

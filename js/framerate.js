// 🎞️ Frame rate setting (in-game ⚙️ Settings → Graphics → Frame rate).
//
// Every game draws a new picture when it calls requestAnimationFrame(callback). Normally the browser runs that
// callback once per screen refresh (60 times a second on most screens): that's vsync. A web page can't switch vsync
// off in the browser itself, so this file swaps requestAnimationFrame for our own version that every game (and
// three.js) uses without knowing:
//   "vsync"     the browser's own: one frame per screen refresh (smoothest, the default)
//   "uncapped"  the next frame starts as soon as the last one is done (a MessageChannel message is the fastest
//               way to say "run this next" in a browser; setTimeout waits at least ~4 ms)
//   a number    at most that many frames a second (saves battery): screen refreshes are skipped until it's time
// Your screen still only SHOWS as many frames as its refresh rate. Uncapped draws more in between, so what you see
// is a little newer (controls can feel snappier), and the FPS counter shows how fast your computer really is.
// It costs more power and heat, so it only applies inside games (the dashboard, Studio and so on stay synced). When the tab is hidden it goes back to the browser's own (which pauses), so a
// background tab doesn't keep your computer busy.
const KEY = "bh-fpsmode";
export const FPS_OPTIONS = [["vsync", "Synced to screen (vsync)"], ["uncapped", "Uncapped"], ["30", "Limit 30"], ["60", "Limit 60"], ["120", "Limit 120"], ["144", "Limit 144"]];
let mode = "vsync";
try { const v = localStorage.getItem(KEY); if (FPS_OPTIONS.some(([k]) => k === v)) mode = v; } catch { /* storage blocked */ }
export const getFpsMode = () => mode;
// only inside games (pages in games/): menus and editors stay synced, so they don't keep your computer busy for nothing
const inGame = /\/games\//.test(location.pathname);
const active = () => (inGame ? mode : "vsync");
export function setFpsMode(v) {
  mode = FPS_OPTIONS.some(([k]) => k === String(v)) ? String(v) : "vsync";
  try { localStorage.setItem(KEY, mode); } catch { /* storage blocked */ }
}

if (!window.__bhFrameRate && typeof window.requestAnimationFrame === "function") {
  window.__bhFrameRate = true;
  const nativeRaf = window.requestAnimationFrame.bind(window), nativeCaf = window.cancelAnimationFrame.bind(window);
  const queue = new Map();    // our id → callback, waiting for the next frame (uncapped / limited)
  const viaNative = new Map(); // our id → the browser's id (vsync, or a hidden tab)
  let nextId = 1, pumping = false, limitWaiting = false, lastFrame = 0;
  // run everything that asked for this frame (anything asked for during it waits for the next one)
  const runQueue = t => {
    const list = [...queue.values()];
    queue.clear();
    for (const cb of list) { try { cb(t); } catch (e) { setTimeout(() => { throw e; }); } }
  };
  // uncapped: a message to ourselves runs straight after the current work
  const mc = new MessageChannel();
  mc.port1.onmessage = () => { pumping = false; if (queue.size) runQueue(performance.now()); };
  // limited: wait for screen refreshes until enough time has passed
  const limitTick = t => {
    limitWaiting = false;
    if (!queue.size) return;
    const gap = 1000 / Number(mode);
    if (t - lastFrame < gap - 1.5) { limitWaiting = true; nativeRaf(limitTick); return; }
    lastFrame = t;
    runQueue(t);
  };
  window.requestAnimationFrame = cb => {
    const id = nextId++;
    const m = active();
    if (m === "vsync" || document.hidden) {
      viaNative.set(id, nativeRaf(t => { viaNative.delete(id); cb(t); }));
      return id;
    }
    queue.set(id, cb);
    if (m === "uncapped") { if (!pumping) { pumping = true; mc.port2.postMessage(0); } }
    else if (!limitWaiting) { limitWaiting = true; nativeRaf(limitTick); }
    return id;
  };
  window.cancelAnimationFrame = id => {
    if (viaNative.has(id)) { nativeCaf(viaNative.get(id)); viaNative.delete(id); }
    queue.delete(id);
  };
  // the tab was hidden while frames were waiting: hand them to the browser's own (it runs them when you come back)
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden || !queue.size) return;
    const list = [...queue.entries()];
    queue.clear();
    for (const [id, cb] of list) viaNative.set(id, nativeRaf(t => { viaNative.delete(id); cb(t); }));
  });
}

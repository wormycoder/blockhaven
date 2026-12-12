// Graphics helpers that keep three.js games smooth on Chromebooks (and other low-power computers).
//
// What goes wrong on Chromebooks, and what this file does about it:
//  1. Slow GPU + sharp screen: drawing at full screen resolution is too much work, so the game stutters.
//     -> tuneRenderer() watches the frame rate and lowers the resolution a little when it drops (and raises it again when it's smooth).
//  2. Running out of graphics memory: Chrome throws the 3D away ("WebGL context lost") and the screen goes black or frozen.
//     -> tuneRenderer() catches that, shows a message and reloads the game.
//  3. Mouse jumps: with the mouse locked, Chrome sometimes reports one huge mouse movement, so the camera snaps sideways.
//     -> mouseDelta() throws away those impossible jumps, and lockPointer() asks for raw mouse input on Chromebooks, which doesn't have the bug.

import { addSettingsSection } from "./game-settings.js";
import { perfSettingsHTML, wirePerfSettings } from "./perf.js";
import { FPS_OPTIONS, getFpsMode, setFpsMode } from "./framerate.js";

export const isChromebook = /\bCrOS\b/.test(navigator.userAgent);
/** Antialiasing (smooth edges) costs a lot on weak GPUs, so it's off on Chromebooks. */
export const ANTIALIAS = !isChromebook;
/** Soft shadows are a lot of extra work too: Chromebooks get the plain (still nice) kind. */
export const shadowType = THREE => (isChromebook ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap);

// ---------- resolution setting (in-game Settings -> Graphics) ----------
// "auto" = start sharp and lower it if the game stutters. A number = always that share of full resolution.
export const RES_OPTIONS = [["auto", "Auto (recommended)"], [1, "High (100%)"], [0.75, "Medium (75%)"], [0.5, "Low (50%)"], [0.35, "Very low (35%)"]];
const RES_KEY = "bh-resolution", FPS_KEY = "bh-showfps";
export function getResolution() {
  const v = localStorage.getItem(RES_KEY);
  return RES_OPTIONS.some(([k]) => String(k) === v) && v !== "auto" ? Number(v) : "auto";
}
/** Picked resolution applied to a pixel ratio (for games that size their own canvas). */
export const resRatio = base => { const r = getResolution(); return r === "auto" ? base : Math.max(0.3, base * r); };
const tuned = new Set(); // every tuned renderer on the page
export function setResolution(v) {
  try { localStorage.setItem(RES_KEY, String(v)); } catch { /* private mode */ }
  tuned.forEach(t => t.reset());
}
let showFps = localStorage.getItem(FPS_KEY) === "1", fpsEl = null;
export function setShowFps(on) {
  showFps = !!on;
  try { localStorage.setItem(FPS_KEY, showFps ? "1" : "0"); } catch { /* private mode */ }
  if (!showFps) { fpsEl?.remove(); fpsEl = null; }
}
const fpsText = (fps, ratio) => {
  if (!showFps) return;
  if (!fpsEl) {
    fpsEl = document.createElement("div");
    fpsEl.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:60;background:rgba(0,0,0,.55);color:#fff;font:800 12px monospace;padding:3px 7px;border-radius:6px;pointer-events:none";
    document.body.appendChild(fpsEl);
  }
  fpsEl.textContent = `${Math.round(fps)} FPS · ${Math.round(ratio * 100 / Math.min(devicePixelRatio || 1, 2))}% res`;
};

/** The Graphics part of a settings panel (used by the in-game gear panel and Blitz Arena's Settings tab). */
export function graphicsSettingsHTML() {
  const cur = String(getResolution());
  return `<label class="sl-row gs-col"><span><b>Resolution</b><small>Lower = smoother on slow computers (like Chromebooks), but blurrier. Auto lowers it only when the game stutters.</small></span>
      <select class="gs-select" data-gfx="res">${RES_OPTIONS.map(([k, l]) => `<option value="${k}" ${String(k) === cur ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="sl-row gs-col"><span><b>Frame rate</b><small>Synced = one frame per screen refresh (smoothest). Uncapped = as many as your computer can draw: your screen still shows its refresh rate, but controls feel a bit snappier (more heat and battery). A limit saves battery.</small></span>
      <select class="gs-select" data-gfx="fpsmode">${FPS_OPTIONS.map(([k, l]) => `<option value="${k}" ${k === getFpsMode() ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <label class="sl-row"><input type="checkbox" data-gfx="fps" ${showFps ? "checked" : ""}><span><b>Show FPS</b><small>Frames per second and resolution, in the bottom-left corner.</small></span></label>
    ${perfSettingsHTML()}`;
}
export function wireGraphicsSettings(el) {
  el.querySelector('[data-gfx="res"]')?.addEventListener("change", e => setResolution(e.target.value === "auto" ? "auto" : Number(e.target.value)));
  el.querySelector('[data-gfx="fps"]')?.addEventListener("change", e => setShowFps(e.target.checked));
  el.querySelector('[data-gfx="fpsmode"]')?.addEventListener("change", e => setFpsMode(e.target.value));
  wirePerfSettings(el);   // shadows, far shadows, detail, view distance, mipmaps, off-screen (perf.js)
}

/**
 * Call once after making a WebGLRenderer.
 * opts.max = highest pixel ratio, opts.adaptive = false if the game sets the pixel ratio itself
 * (then it should use resRatio(); it still gets the crash protection and a redraw when the setting changes).
 */
export function tuneRenderer(renderer, opts = {}) {
  const canvas = renderer.domElement;
  const full = Math.min(devicePixelRatio || 1, opts.max || 2);
  let ratio = full, maxRatio = full, minRatio = 0.6, auto = true;
  const apply = r => {
    ratio = r;
    renderer.setPixelRatio(r);
    const size = { x: 0, y: 0, set(x, y) { this.x = x; this.y = y; return this; } };
    renderer.getSize(size);
    if (size.x && size.y) renderer.setSize(size.x, size.y, false);
  };
  const reset = () => {
    const pick = getResolution();
    if (opts.adaptive === false) { dispatchEvent(new Event("resize")); return; } // the game resizes itself using resRatio()
    auto = pick === "auto";
    // auto on a Chromebook starts a bit lower; a picked resolution is used exactly
    maxRatio = auto ? Math.min(full, isChromebook ? 1.25 : 2) : Math.max(0.3, full * pick);
    minRatio = Math.min(maxRatio, 0.6);
    apply(maxRatio);
  };
  const entry = { reset };
  tuned.add(entry);
  reset();
  // count frames for 2 seconds at a time
  let frames = 0, since = performance.now(), good = 0;
  const tick = now => {
    if (!canvas.isConnected) { tuned.delete(entry); return; }
    requestAnimationFrame(tick);
    if (document.hidden) { frames = 0; since = now; return; }
    frames++;
    if (now - since < 2000) return;
    const fps = (frames * 1000) / (now - since);
    frames = 0; since = now;
    fpsText(fps, opts.adaptive === false ? renderer.getPixelRatio() : ratio);
    if (!auto || opts.adaptive === false) return;
    if (fps < 45 && ratio > minRatio) { apply(Math.max(minRatio, +(ratio - 0.15).toFixed(2))); good = 0; }
    else if (fps > 57 && ratio < maxRatio && ++good >= 3) { apply(Math.min(maxRatio, +(ratio + 0.1).toFixed(2))); good = 0; }   // only go back up after 6 smooth seconds
  };
  requestAnimationFrame(tick);
  // graphics crash: Chrome threw the 3D away. Reload instead of sitting on a black screen.
  canvas.addEventListener("webglcontextlost", e => {
    e.preventDefault();
    if (document.getElementById("gfx-lost")) return;
    const d = document.createElement("div");
    d.id = "gfx-lost";
    d.style.cssText = "position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(10,12,18,.92);color:#fff;font:800 18px system-ui,sans-serif;text-align:center;padding:20px";
    d.innerHTML = "The graphics crashed (this happens when the computer runs low on memory).<br>Reloading the game…";
    document.body.appendChild(d);
    setTimeout(() => location.reload(), 1800);
  });
  addSettingsSection("graphics", 1, "Graphics", el => { el.innerHTML = graphicsSettingsHTML(); wireGraphicsSettings(el); });
  return { get ratio() { return ratio; } };
}

let avg = 0;
/**
 * Mouse movement while the pointer is locked, with Chrome's random huge jumps removed.
 * Returns [dx, dy], or null when the event should be ignored.
 */
export function mouseDelta(e) {
  const dx = e.movementX || 0, dy = e.movementY || 0, size = Math.abs(dx) + Math.abs(dy);
  // a real flick builds up over a few events; a bug jump comes out of nowhere and is huge
  if (size > Math.max(180, avg * 8)) return null;
  avg = avg * 0.8 + size * 0.2;
  return [dx, dy];
}

/** Locks the mouse to the canvas. On Chromebooks it asks for raw mouse input first (no jumps), then falls back to normal. */
export async function lockPointer(el) {
  if (!el.requestPointerLock) throw new Error("no pointer lock");
  if (isChromebook) {
    try { await el.requestPointerLock({ unadjustedMovement: true }); return; } catch { /* not supported here: use the normal one */ }
  }
  await el.requestPointerLock();
}

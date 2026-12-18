// 🎨 The Studio: a full-screen editor for Body Paint. Upload any picture (png, jpg, gif, webp, svg, bmp, avif...), move / resize /
// rotate / flip it, draw with a brush, add shapes and text, stack as many layers as you like, and watch it on your avatar in 3D.
//
// How it works (read this first, it's all in this one file):
//  - Every body part is a box, and its picture is a flat "net" (a cross shape, see netRect in assets.js). The Studio edits one
//    part's net at a time. The 6 body parts each have their own list of LAYERS (bottom to top).
//  - A layer is { kind: "image" | "shape" | "text" | "paint", cx, cy, w, h, rot, fx, fy, op, blend, vis, lock, ... }.
//    cx / cy / w / h are in "working pixels": the net is drawn R = 16 pixels per paint pixel, so it stays sharp when you zoom in.
//  - When you press Done, each part's layers are flattened, shrunk to the quality you picked (k pixels per paint pixel) and saved as
//    a small webp/png picture. That's what the marketplace stores (art = { style: "tex", k, parts }, see assets.js).
//  - A "session" (the layers, undo history) is kept by the marketplace while the Create window is open, so you can come back to
//    the Studio and carry on. An item you already published opens with its saved pictures as the bottom layer of each part.
import { PAINT_PARTS, SIDES, SIDE_LABEL, netSize, netRect, TEX_KS, TEX_K, TEX_PART_MAX, TEX_TOTAL_MAX, cleanArt } from "./assets.js";
import { drawSide, MIRROR_SIDE } from "./bodypaint.js";
import { fixA } from "./avatar.js";
import { openColorWheel } from "./colorwheel.js";

const R = 16;                       // working pixels per paint pixel
const PARTS = Object.keys(PAINT_PARTS);
const MIRROR_PART = { head: "head", torso: "torso", rarm: "larm", larm: "rarm", rleg: "lleg", lleg: "rleg" };
const FONTS = ["Nunito", "Arial", "Georgia", "Impact", "Courier New", "Comic Sans MS", "Trebuchet MS", "Verdana", "Times New Roman"];
const BLENDS = [["source-over", "Normal"], ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"], ["darken", "Darken"], ["lighten", "Lighten"], ["color-dodge", "Dodge"], ["hard-light", "Hard light"], ["difference", "Difference"]];
const SHAPES = [["rect", "Rectangle"], ["ellipse", "Circle"], ["tri", "Triangle"], ["star", "Star"], ["heart", "Heart"], ["diamond", "Diamond"], ["hex", "Hexagon"], ["plus", "Plus"]];
const SWATCHES = ["#000000", "#ffffff", "#ef4444", "#f97316", "#facc15", "#22c55e", "#14b8a6", "#38bdf8", "#4f7cff", "#a855f7", "#ec4899", "#7c2d12", "#ffcf9e", "#c68642", "#9ca3af", "#2f3542"];
const MAX_UNDO = 40, MAX_LAYERS = 60;
let uid = 1;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mk = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const rad = d => (d * Math.PI) / 180;
const round1 = v => Math.round(v * 10) / 10;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------------- the data ----------------
/** A fresh Studio session: every part has an empty layer list and an empty undo history. */
export function newSession() {
  const s = { k: TEX_K, hide: {}, parts: {} };
  for (const p of PARTS) s.parts[p] = { layers: [], undo: [], redo: [], sel: null };
  return s;
}
const netPx = part => { const [w, h] = netSize(part, R); return { w, h }; };
/** Turns saved art ({ style: "tex" }) back into a session: each saved picture becomes the bottom layer of its part. */
export async function sessionFromArt(art) {
  const s = newSession();
  if (!art || art.style !== "tex") return s;
  s.k = art.k || TEX_K; s.hide = { ...(art.hide || {}) };
  await Promise.all(PARTS.map(async part => {
    const u = art.parts?.[part]; if (!u) return;
    const img = await loadImage(u).catch(() => null); if (!img) return;
    const { w, h } = netPx(part);
    s.parts[part].layers.push(imageLayer(img, "Saved picture", w / 2, h / 2, w, h, { crisp: false }));
  }));
  return s;
}
function baseLayer(kind, name, cx, cy, w, h) {
  return { id: uid++, kind, name, cx, cy, w, h, rot: 0, fx: false, fy: false, op: 1, blend: "source-over", vis: true, lock: false };
}
function imageLayer(src, name, cx, cy, w, h, extra = {}) { return { ...baseLayer("image", name, cx, cy, w, h), src, crisp: false, ...extra }; }
function shapeLayer(shape, cx, cy, w, h, fill) { return { ...baseLayer("shape", SHAPES.find(s => s[0] === shape)?.[1] || "Shape", cx, cy, w, h), shape, fill, stroke: "#000000", sw: 0, rd: 0 }; }
function textLayer(text, cx, cy) { const l = { ...baseLayer("text", "Text", cx, cy, 10, 10), text, font: "Nunito", size: 120, bold: true, italic: false, fill: "#ffffff", stroke: "#000000", sw: 0, align: "center" }; fitText(l); return l; }
function paintLayer(part) { const { w, h } = netPx(part); return { ...baseLayer("paint", "Drawing", w / 2, h / 2, w, h), canvas: mk(w, h) }; }
function fitText(l) {
  const x = mk(4, 4).getContext("2d"); x.font = fontOf(l);
  const lines = l.text.split("\n"); let mw = 1;
  for (const t of lines) mw = Math.max(mw, x.measureText(t).width);
  l.w = Math.ceil(mw + l.sw * 2 + 8); l.h = Math.ceil(lines.length * l.size * 1.2 + l.sw * 2 + 8);
}
const fontOf = l => `${l.italic ? "italic " : ""}${l.bold ? "800 " : "500 "}${l.size}px "${l.font}", sans-serif`;
function copyLayer(l) {   // an exact copy (same id): used by undo
  const c = { ...l }; delete c.live;
  if (l.canvas) { c.canvas = mk(l.canvas.width, l.canvas.height); c.canvas.getContext("2d").drawImage(l.canvas, 0, 0); }
  return c;
}
const cloneLayer = l => ({ ...copyLayer(l), id: uid++ });   // a duplicate (new id)
/** Loads any picture file (or data URL) into an image. */
export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That picture couldn't be opened.")); i.src = src; });
}
async function fileToImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    // draw it once onto a canvas: the picture is then ours (an svg or animated gif becomes one still picture) and the blob can go
    const w = img.naturalWidth || img.width || 512, h = img.naturalHeight || img.height || 512;
    const sc = Math.min(1, 2048 / Math.max(w, h)), c = mk(w * sc, h * sc);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}

// ---------------- drawing a layer ----------------
function shapePath(x, shape, w, h, rd) {
  const hw = w / 2, hh = h / 2;
  x.beginPath();
  if (shape === "rect") { const r = clamp((rd || 0) / 100, 0, 0.5) * Math.min(w, h); if (r > 0 && x.roundRect) x.roundRect(-hw, -hh, w, h, r); else x.rect(-hw, -hh, w, h); }
  else if (shape === "ellipse") x.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
  else if (shape === "tri") { x.moveTo(0, -hh); x.lineTo(hw, hh); x.lineTo(-hw, hh); x.closePath(); }
  else if (shape === "diamond") { x.moveTo(0, -hh); x.lineTo(hw, 0); x.lineTo(0, hh); x.lineTo(-hw, 0); x.closePath(); }
  else if (shape === "star") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1; x[i ? "lineTo" : "moveTo"](Math.cos(a) * hw * r, Math.sin(a) * hh * r); } x.closePath(); }
  else if (shape === "hex") { for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; x[i ? "lineTo" : "moveTo"](Math.cos(a) * hw, Math.sin(a) * hh); } x.closePath(); }
  else if (shape === "heart") { x.moveTo(0, hh); x.bezierCurveTo(-hw * 1.25, hh * 0.1, -hw * 0.75, -hh * 1.1, 0, -hh * 0.35); x.bezierCurveTo(hw * 0.75, -hh * 1.1, hw * 1.25, hh * 0.1, 0, hh); x.closePath(); }
  else if (shape === "plus") { const t = 0.32; x.rect(-hw * t, -hh, hw * 2 * t, h); x.rect(-hw, -hh * t, w, hh * 2 * t); }
}
/** Draws a layer onto a context in net coordinates. */
function drawLayer(x, l) {
  if (!l.vis) return;
  x.save();
  x.globalAlpha = clamp(l.op, 0, 1); x.globalCompositeOperation = l.blend || "source-over";
  x.translate(l.cx, l.cy); x.rotate(rad(l.rot)); x.scale(l.fx ? -1 : 1, l.fy ? -1 : 1);
  if (l.kind === "image") {
    x.imageSmoothingEnabled = !l.crisp; x.imageSmoothingQuality = "high";
    x.drawImage(l.src, -l.w / 2, -l.h / 2, l.w, l.h);
  } else if (l.kind === "paint") {
    x.drawImage(l.canvas, -l.w / 2, -l.h / 2, l.w, l.h);
    if (l.live) { x.globalAlpha = clamp(l.op, 0, 1) * (l.live.op ?? 1); x.drawImage(l.live.canvas, -l.w / 2, -l.h / 2, l.w, l.h); }
  } else if (l.kind === "shape") {
    shapePath(x, l.shape, l.w, l.h, l.rd);
    x.fillStyle = l.fill; x.fill(l.shape === "plus" ? "nonzero" : undefined);
    if (l.sw > 0) { x.lineWidth = l.sw; x.strokeStyle = l.stroke; x.lineJoin = "round"; x.stroke(); }
  } else if (l.kind === "text") {
    x.font = fontOf(l); x.textBaseline = "middle"; x.textAlign = l.align; x.lineJoin = "round";
    const lines = l.text.split("\n"), lh = l.size * 1.2, ox = l.align === "left" ? -l.w / 2 + 4 + l.sw : l.align === "right" ? l.w / 2 - 4 - l.sw : 0;
    lines.forEach((t, i) => {
      const y = (i - (lines.length - 1) / 2) * lh;
      if (l.sw > 0) { x.lineWidth = l.sw * 2; x.strokeStyle = l.stroke; x.strokeText(t, ox, y); }
      x.fillStyle = l.fill; x.fillText(t, ox, y);
    });
  }
  x.restore();
}
function composite(part, layers, c) {
  const { w, h } = netPx(part);
  c = c || mk(w, h);
  const x = c.getContext("2d");
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = "source-over"; x.globalAlpha = 1; x.clearRect(0, 0, c.width, c.height);
  for (const l of layers) drawLayer(x, l);
  return c;
}
const corners = l => {
  const c = Math.cos(rad(l.rot)), s = Math.sin(rad(l.rot));
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [l.cx + c * a * l.w / 2 - s * b * l.h / 2, l.cy + s * a * l.w / 2 + c * b * l.h / 2]);
};
const toLocal = (l, px, py) => { const c = Math.cos(rad(-l.rot)), s = Math.sin(rad(-l.rot)), dx = px - l.cx, dy = py - l.cy; return [dx * c - dy * s, dx * s + dy * c]; };
const toWorld = (l, lx, ly) => { const c = Math.cos(rad(l.rot)), s = Math.sin(rad(l.rot)); return [l.cx + lx * c - ly * s, l.cy + lx * s + ly * c]; };

// ---------------- saving ----------------
const canWebp = (() => { try { return mk(2, 2).toDataURL("image/webp").startsWith("data:image/webp"); } catch { return false; } })();
function isBlank(c) { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; }
/** Flattens a part's layers into one small picture. Returns a data URL, or null if the part is empty. */
export function bakePart(part, layers, k) {
  const full = composite(part, layers);
  if (isBlank(full)) return null;
  const [w, h] = netSize(part, k);
  let c = mk(w, h);
  const x = c.getContext("2d"); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high"; x.drawImage(full, 0, 0, w, h);
  // squeeze it under the size limit: lower the quality first, then the size
  for (let scale = 1; scale >= 0.4; scale -= 0.15) {
    if (scale < 1) { const c2 = mk(w * scale, h * scale); const x2 = c2.getContext("2d"); x2.imageSmoothingQuality = "high"; x2.drawImage(c, 0, 0, c2.width, c2.height); c = c2; }
    for (const q of [0.92, 0.8, 0.65, 0.5]) {
      const u = canWebp ? c.toDataURL("image/webp", q) : c.toDataURL("image/png");
      if (u.length <= TEX_PART_MAX) return u;
      if (!canWebp) break;
    }
  }
  return null;
}
/** Bakes the whole session into art ({ style: "tex" }), or null if nothing is drawn. Sets .tooBig if it had to drop something. */
export function sessionToArt(s) {
  const parts = {}; let total = 0, any = false;
  for (const part of PARTS) {
    const u = bakePart(part, s.parts[part].layers, s.k);
    if (u) { if (total + u.length > TEX_TOTAL_MAX) return { tooBig: true }; parts[part] = u; total += u.length; any = true; }
  }
  const hide = {}; for (const p of PARTS) if (s.hide[p]) { hide[p] = 1; any = true; }
  if (!any) return null;
  return cleanArt({ style: "tex", k: s.k, parts, hide }, "skin");
}

// ---------------- the window ----------------
const CSS = `
.ss{position:fixed;inset:0;z-index:100000;display:grid;grid-template-rows:54px 1fr;background:#0e1016;color:#e8eaf2;font:600 13px/1.35 Nunito,system-ui,sans-serif}
.ss *{box-sizing:border-box}
.ss button,.ss select,.ss input,.ss textarea{font:inherit}
.ss-top{display:flex;align-items:center;gap:8px;padding:0 12px;background:#161923;border-bottom:1px solid #262b3b;min-width:0}
.ss-top h2{margin:0;font-size:17px;font-weight:900;white-space:nowrap}
.ss-parts{display:flex;gap:4px;overflow:auto;flex:1;min-width:0;padding:0 6px}
.ss-b{background:#222738;color:#e8eaf2;border:1px solid #30364a;border-radius:9px;padding:7px 11px;cursor:pointer;white-space:nowrap}
.ss-b:hover:not(:disabled){background:#2c3350}.ss-b:disabled{opacity:.4;cursor:default}
.ss-b.on{background:#4f7cff;border-color:#7ba0ff;color:#fff}
.ss-b.go{background:#22c55e;border-color:#4ade80;color:#04210f;font-weight:900}
.ss-b.sm{padding:4px 8px;border-radius:7px}
.ss-body{display:grid;grid-template-columns:62px 1fr 340px;min-height:0}
.ss-tools{background:#12151e;border-right:1px solid #262b3b;display:flex;flex-direction:column;gap:6px;padding:8px 6px;overflow:auto}
.ss-tools .ss-b{padding:8px 0;text-align:center;font-size:19px;line-height:1}
.ss-tools .ss-b small{display:block;font-size:10px;font-weight:700;opacity:.8;margin-top:2px}
.ss-stage{position:relative;min-width:0;min-height:0;background:#1a1d29;overflow:hidden}
.ss-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.ss-opts{position:absolute;left:10px;right:10px;top:8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;background:rgba(22,25,35,.92);border:1px solid #30364a;border-radius:10px;padding:6px 10px;z-index:3;min-height:38px}
.ss-opts label{display:flex;align-items:center;gap:6px}
.ss-hint{position:absolute;left:12px;bottom:10px;background:rgba(14,16,22,.8);padding:5px 10px;border-radius:8px;font-size:12px;opacity:.85;z-index:2;pointer-events:none}
.ss-side{background:#12151e;border-left:1px solid #262b3b;display:flex;flex-direction:column;min-height:0;overflow:auto}
.ss-prev{height:300px;flex:none;position:relative;background:linear-gradient(#26304a,#161a28)}
.ss-prev canvas{width:100%;height:100%;display:block;cursor:grab}
.ss-prev .ss-pb{position:absolute;right:8px;top:8px;display:flex;gap:4px}
.ss-sec{padding:10px 12px;border-top:1px solid #262b3b}
.ss-sec h3{margin:0 0 8px;font-size:12px;letter-spacing:.04em;opacity:.7;text-transform:uppercase;display:flex;align-items:center;gap:6px;justify-content:space-between}
.ss-layers{display:flex;flex-direction:column;gap:3px;max-height:240px;overflow:auto}
.ss-row{display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:8px;border:1px solid transparent;cursor:pointer;background:#1a1e2b}
.ss-row.sel{border-color:#7ba0ff;background:#232a42}
.ss-row canvas{width:34px;height:26px;border-radius:4px;background:repeating-conic-gradient(#3a3f52 0 25%,#2a2e3d 0 50%) 0 0/8px 8px;flex:none}
.ss-row .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ss-row .ic{background:none;border:0;color:inherit;cursor:pointer;padding:2px 4px;opacity:.8}.ss-row .ic.off{opacity:.3}
.ss-grid{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center}
.ss-grid input[type=number],.ss-grid select,.ss-grid input[type=text],.ss-grid textarea{width:100%;background:#1a1e2b;color:#e8eaf2;border:1px solid #30364a;border-radius:7px;padding:4px 7px}
.ss-grid textarea{resize:vertical;min-height:54px}
.ss-grid input[type=range]{width:100%}
.ss-wide{grid-column:1/-1;display:flex;gap:5px;flex-wrap:wrap}
.ss-sw{width:20px;height:20px;border-radius:5px;border:2px solid #0006;cursor:pointer;padding:0}.ss-sw.sel{outline:2px solid #fff}
.ss-color{width:34px;height:26px;border-radius:6px;border:2px solid #fff6;cursor:pointer;padding:0}
.ss-msg{position:absolute;left:50%;top:60px;transform:translateX(-50%);background:#0b0d13;border:1px solid #4f7cff;border-radius:10px;padding:8px 14px;z-index:5;max-width:80%;text-align:center}
.ss-drop{position:absolute;inset:0;border:3px dashed #7ba0ff;background:#4f7cff22;z-index:4;display:none;align-items:center;justify-content:center;font-size:22px;font-weight:900;pointer-events:none}
.ss.dragging .ss-drop{display:flex}
@media (max-width:1000px){.ss-body{grid-template-columns:54px 1fr}.ss-side{position:absolute;right:0;top:54px;bottom:0;width:min(340px,86vw);z-index:6;transform:translateX(100%);transition:transform .2s}.ss.sideopen .ss-side{transform:none}}
`;

/**
 * Opens the Studio. opts = { session, look, name, onDone(art | null), onCancel() }.
 * session: from newSession() / sessionFromArt(); the Studio changes it as you work, so the caller can keep it and reopen later.
 * look: the avatar to show in 3D (its own Body Paint is ignored).
 */
export function openStudio({ session, look, onDone, onCancel }) {
  const S = session;
  if (!document.getElementById("ss-css")) { const st = document.createElement("style"); st.id = "ss-css"; st.textContent = CSS; document.head.appendChild(st); }
  const root = document.createElement("div");
  root.className = "ss"; root.tabIndex = -1;
  root.innerHTML = `
    <div class="ss-top">
      <h2>🎨 Studio</h2>
      <div class="ss-parts" id="ss-parts"></div>
      <button class="ss-b sm" id="ss-undo" title="Undo (Ctrl+Z)">↶ Undo</button>
      <button class="ss-b sm" id="ss-redo" title="Redo (Ctrl+Y)">↷ Redo</button>
      <button class="ss-b sm" id="ss-fit" title="Fit the picture on screen">Fit</button>
      <span id="ss-zoom" style="min-width:42px;text-align:center">100%</span>
      <button class="ss-b sm" id="ss-sidebtn" title="Layers and preview" style="display:none">☰</button>
      <button class="ss-b" id="ss-cancel">Cancel</button>
      <button class="ss-b go" id="ss-done">Done ✓</button>
    </div>
    <div class="ss-body">
      <div class="ss-tools" id="ss-tools"></div>
      <div class="ss-stage" id="ss-stage">
        <canvas id="ss-cv"></canvas>
        <div class="ss-opts" id="ss-opts"></div>
        <div class="ss-hint" id="ss-hint"></div>
        <div class="ss-drop">Drop pictures here</div>
      </div>
      <div class="ss-side">
        <div class="ss-prev" id="ss-prev"><div class="ss-pb"><button class="ss-b sm" id="ss-spin" title="Auto-spin on or off">⟳</button><button class="ss-b sm" id="ss-clothes" title="Show your clothes over the paint">👕</button></div></div>
        <div class="ss-sec"><h3>Layers <span><button class="ss-b sm" id="ss-addpaint" title="New drawing layer">＋ Draw</button> <button class="ss-b sm" id="ss-addimg" title="Add pictures">＋ Picture</button></span></h3><div class="ss-layers" id="ss-layers"></div></div>
        <div class="ss-sec" id="ss-props"></div>
        <div class="ss-sec" id="ss-part"></div>
      </div>
    </div>
    <input type="file" id="ss-file" accept="image/*,.svg,.bmp,.gif,.webp,.avif,.ico,.tif,.tiff" multiple hidden>`;
  document.body.appendChild(root);
  const $ = id => root.querySelector("#" + id);
  const cv = $("ss-cv"), stage = $("ss-stage"), ctx = cv.getContext("2d");

  let part = PARTS[0], tool = "move", zoom = 1, panX = 0, panY = 0, dirty = true, alive = true, msgT = 0, space = false, showGuides = true, showClothes = false, autoSpin = true;
  const brush = { color: "#ef4444", size: 40, op: 1 };
  const P = () => S.parts[part];
  const layers = () => P().layers;
  const sel = () => P().layers.find(l => l.id === P().sel) || null;

  // ----- history -----
  const snapshot = () => ({ layers: layers().map(copyLayer), sel: P().sel });
  function pushUndo() { const p = P(); p.undo.push(snapshot()); if (p.undo.length > MAX_UNDO) p.undo.shift(); p.redo.length = 0; updateButtons(); }
  function restore(snap) { const p = P(); p.layers = snap.layers.map(copyLayer); p.sel = p.layers.some(l => l.id === snap.sel) ? snap.sel : null; }
  function undo() { const p = P(); if (!p.undo.length) return; p.redo.push(snapshot()); restore(p.undo.pop()); changed(true); }
  function redo() { const p = P(); if (!p.redo.length) return; p.undo.push(snapshot()); restore(p.redo.pop()); changed(true); }
  function updateButtons() { $("ss-undo").disabled = !P().undo.length; $("ss-redo").disabled = !P().redo.length; }

  // ----- messages -----
  function say(text, ms = 3200) {
    root.querySelector(".ss-msg")?.remove();
    const m = document.createElement("div"); m.className = "ss-msg"; m.textContent = text; stage.appendChild(m);
    clearTimeout(msgT); msgT = setTimeout(() => m.remove(), ms);
  }

  // ----- view -----
  function fitView() {
    const { w, h } = netPx(part), W = stage.clientWidth, H = stage.clientHeight;
    zoom = Math.min((W - 40) / w, (H - 130) / h); panX = (W - w * zoom) / 2; panY = 62 + (H - 62 - h * zoom) / 2; dirty = true;
  }
  const toNet = (cx, cy) => [(cx - panX) / zoom, (cy - panY) / zoom];
  function evNet(e) { const r = cv.getBoundingClientRect(); return toNet(e.clientX - r.left, e.clientY - r.top); }

  // ----- drawing the stage -----
  let comp = null, compKey = "";
  function render() {
    const W = stage.clientWidth, H = stage.clientHeight;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; dirty = true; }
    if (!dirty) return; dirty = false;
    const { w, h } = netPx(part);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.setTransform(zoom, 0, 0, zoom, panX, panY);
    // checkerboard under the picture (so see-through parts are easy to see)
    const cs = 16;
    for (let y = 0; y < h; y += cs) for (let x = 0; x < w; x += cs) { ctx.fillStyle = ((x / cs + y / cs) & 1) ? "#2b3042" : "#363c52"; ctx.fillRect(x, y, Math.min(cs, w - x), Math.min(cs, h - y)); }
    comp = composite(part, layers(), comp && comp.width === w && comp.height === h ? comp : null);
    ctx.imageSmoothingEnabled = zoom < 1.5; ctx.drawImage(comp, 0, 0);
    // the net: dim the corners that aren't on the body, outline each side
    if (showGuides) {
      const sides = SIDES.map(s => [s, netRect(part, s, R)]);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h);
      for (const [, [x, y, rw, rh]] of sides) ctx.rect(x, y, rw, rh);
      ctx.fillStyle = "rgba(8,10,16,.62)"; ctx.fill("evenodd"); ctx.restore();
      ctx.lineWidth = 1.5 / zoom; ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.setLineDash([6 / zoom, 5 / zoom]);
      ctx.font = `800 ${14 / zoom}px Nunito, sans-serif`; ctx.textBaseline = "top";
      for (const [s, [x, y, rw, rh]] of sides) {
        ctx.strokeRect(x, y, rw, rh);
        ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(x + 3 / zoom, y + 3 / zoom, ctx.measureText(SIDE_LABEL[s]).width + 8 / zoom, 19 / zoom);
        ctx.fillStyle = "#fff"; ctx.fillText(SIDE_LABEL[s], x + 7 / zoom, y + 5 / zoom);
      }
      ctx.setLineDash([]);
    }
    // selection box and handles
    const l = sel();
    if (l && tool === "move" && l.vis) {
      const c = corners(l);
      ctx.lineWidth = 2 / zoom; ctx.strokeStyle = "#7ba0ff";
      ctx.beginPath(); c.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y)); ctx.closePath(); ctx.stroke();
      const hs = 9 / zoom;
      for (const [hx, hy] of handlePoints(l)) { ctx.fillStyle = "#fff"; ctx.strokeStyle = "#4f7cff"; ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs); ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs); }
      const [rx, ry] = rotHandle(l); const [tx, ty] = toWorld(l, 0, -l.h / 2);
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(rx, ry); ctx.stroke();
      ctx.beginPath(); ctx.arc(rx, ry, 6 / zoom, 0, 7); ctx.fillStyle = "#4f7cff"; ctx.fill(); ctx.strokeStyle = "#fff"; ctx.stroke();
    }
    // brush circle
    if ((tool === "brush" || tool === "erase") && hover) {
      ctx.lineWidth = 1.5 / zoom; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(hover[0], hover[1], brush.size / 2, 0, 7); ctx.stroke();
      ctx.strokeStyle = "#000"; ctx.beginPath(); ctx.arc(hover[0], hover[1], brush.size / 2 + 1 / zoom, 0, 7); ctx.stroke();
    }
    $("ss-zoom").textContent = Math.round(zoom * 100 / R * 10) / 10 + "×";
  }
  const HANDLES = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
  const handlePoints = l => HANDLES.map(([a, b]) => toWorld(l, a * l.w / 2, b * l.h / 2));
  const rotHandle = l => toWorld(l, 0, -l.h / 2 - 28 / zoom);

  // ----- preview in 3D -----
  let three = null;
  async function startPreview() {
    const THREE = await import("three");
    const { buildAvatar } = await import("./avatar3d.js");
    if (!alive) return;
    const box = $("ss-prev"), canvas = document.createElement("canvas"); box.prepend(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.7));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 5, 4); scene.add(sun);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
    const t = { THREE, buildAvatar, renderer, scene, camera, model: null, yaw: 0.6, drag: null, mats: [], idle: 0 };
    three = t;
    canvas.addEventListener("pointerdown", e => { t.drag = { x: e.clientX }; t.idle = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", e => { if (!t.drag) return; t.yaw += (e.clientX - t.drag.x) * 0.012; t.drag.x = e.clientX; t.idle = 0; });
    canvas.addEventListener("pointerup", () => { t.drag = null; });
    canvas.addEventListener("wheel", e => { e.preventDefault(); t.zoom = clamp((t.zoom || 1) * (e.deltaY > 0 ? 1.1 : 0.9), 0.5, 2.2); }, { passive: false });
    buildModel();
    const loop = () => {
      if (!alive) return; requestAnimationFrame(loop);
      const w = box.clientWidth || 300, h = box.clientHeight || 300;
      if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      if (autoSpin && !t.drag) t.yaw += 0.008;
      if (t.model) t.model.rotation.y = t.yaw;
      const z = t.zoom || 1; camera.position.set(0, 1.7, 7.4 * z); camera.lookAt(0, 1.55, 0);
      renderer.render(scene, camera);
    };
    loop();
  }
  // the pictures the avatar wears while you edit: each part's net at working size
  const nets = {};
  function previewLook() { const a = { ...fixA(look || {}) }; delete a.skin; delete a.hat; if (!showClothes) { delete a.shirt; delete a.face; } return a; }
  function drawOpts() { return { texSrc: nets, texK: R, noClothes: !showClothes }; }
  // (only parts that have layers get a picture, exactly like the saved item: the others keep the plain body color)
  function syncNets(list) { for (const p of list) { if (S.parts[p].layers.some(l => l.vis)) nets[p] = composite(p, S.parts[p].layers, nets[p]); else delete nets[p]; } }
  function buildModel() {
    const t = three; if (!t) return;
    syncNets(PARTS);
    if (t.model) { t.scene.remove(t.model); }
    const a = previewLook();
    t.model = t.buildAvatar(t.THREE, a, { sides: true, editor: { draw: () => drawOpts() }, showHidden: true });
    t.model.traverse(o => { if (o.isMesh && Array.isArray(o.material)) for (const m of o.material) if (m.map) { m.map.magFilter = t.THREE.LinearFilter; m.map.minFilter = t.THREE.LinearFilter; m.map.anisotropy = 4; } });
    t.look = a; t.scene.add(t.model);
    for (const p of PARTS) { const m = t.model.userData.meshes?.[p]; if (m) m.visible = !S.hide[p]; }
  }
  let prevT = 0;
  function refreshPreview(partOnly) {
    const t = three; if (!t?.model) return;
    clearTimeout(prevT);
    prevT = setTimeout(() => {
      const list = partOnly ? [part] : PARTS;
      syncNets(list);
      for (const p of list) {
        const mesh = t.model.userData.meshes?.[p]; if (!mesh) continue;
        mesh.visible = !S.hide[p];
        mesh.material.forEach((m, i) => { const c = m.userData.canvas; if (!c) return; drawSide(c, t.look, p, SIDES[i], drawOpts()); if (m.userData.lw !== c.width) { m.userData.lw = c.width; m.map.dispose(); } m.map.needsUpdate = true; });
      }
    }, 40);
  }

  // ----- the panels -----
  function drawParts() {
    $("ss-parts").innerHTML = PARTS.map(p => `<button class="ss-b ${p === part ? "on" : ""}" data-part="${p}">${PAINT_PARTS[p].label}${S.parts[p].layers.length ? " •" : ""}</button>`).join("");
    $("ss-parts").querySelectorAll("[data-part]").forEach(b => (b.onclick = () => { part = b.dataset.part; fitView(); drawAll(); }));
  }
  const TOOLS = [["move", "🖐️", "Move", "V"], ["brush", "🖌️", "Brush", "B"], ["erase", "🧽", "Erase", "E"], ["pick", "💧", "Pick", "I"], ["text", "🔤", "Text", "T"], ["shape", "⬛", "Shape", "S"], ["img", "🖼️", "Picture", "U"]];
  function drawTools() {
    $("ss-tools").innerHTML = TOOLS.map(([k, ic, n, key]) => `<button class="ss-b ${tool === k ? "on" : ""}" data-tool="${k}" title="${n} (${key})">${ic}<small>${n}</small></button>`).join("")
      + `<button class="ss-b" data-tool="grid" title="Show or hide the side names and dimmed corners (G)">${showGuides ? "▦" : "▢"}<small>Guides</small></button>`;
    $("ss-tools").querySelectorAll("[data-tool]").forEach(b => (b.onclick = () => setTool(b.dataset.tool)));
  }
  function setTool(t) {
    if (t === "img") return $("ss-file").click();
    if (t === "grid") { showGuides = !showGuides; dirty = true; return drawTools(); }
    if (t === "shape") { addShape("rect"); t = "move"; }
    tool = t; drawTools(); drawOpts2(); dirty = true;
  }
  function colorBtn(id, value) { return `<button class="ss-color" id="${id}" style="background:${value}" title="Pick any color"></button>`; }
  function wireColor(id, get, set) { const b = root.querySelector("#" + id); if (b) b.onclick = () => openColorWheel(b, get(), c => { set(c); b.style.background = c; }); }
  function swatches(cur, attr) { return SWATCHES.map(c => `<button class="ss-sw ${cur === c ? "sel" : ""}" style="background:${c}" data-${attr}="${c}"></button>`).join(""); }
  function drawOpts2() {
    const o = $("ss-opts"), l = sel();
    let h = "";
    if (tool === "brush" || tool === "erase") {
      h = `<label>Size <input type="range" id="ob-size" min="1" max="300" value="${brush.size}"><b id="ob-sizen">${brush.size}</b></label>
        ${tool === "brush" ? `<label>Strength <input type="range" id="ob-op" min="5" max="100" value="${Math.round(brush.op * 100)}"><b id="ob-opn">${Math.round(brush.op * 100)}%</b></label>
        ${colorBtn("ob-color", brush.color)}<span>${swatches(brush.color, "bc")}</span>` : ""}`;
    } else if (tool === "pick") h = `Click anywhere on the picture to pick up that color for the brush.`;
    else if (tool === "text") h = `Click the picture to add text. Change the words, font and color on the right.`;
    else if (!l) h = `Click a layer to move it. Add pictures with 🖼️ or by dropping files here. <button class="ss-b sm" id="ob-pic">Add a picture…</button>`;
    else h = `<b>${esc(l.name)}</b> · drag to move · corners resize · the top dot rotates · arrow keys nudge (Shift = bigger steps) <label><input type="checkbox" id="ob-lock" ${P().aspect === false ? "" : "checked"}> keep proportions</label>`;
    o.innerHTML = h;
    const sz = o.querySelector("#ob-size"); if (sz) sz.oninput = () => { brush.size = +sz.value; o.querySelector("#ob-sizen").textContent = brush.size; };
    const op = o.querySelector("#ob-op"); if (op) op.oninput = () => { brush.op = +op.value / 100; o.querySelector("#ob-opn").textContent = op.value + "%"; };
    wireColor("ob-color", () => brush.color, c => { brush.color = c; });
    o.querySelectorAll("[data-bc]").forEach(b => (b.onclick = () => { brush.color = b.dataset.bc; drawOpts2(); }));
    o.querySelector("#ob-pic")?.addEventListener("click", () => $("ss-file").click());
    const lk = o.querySelector("#ob-lock"); if (lk) lk.onchange = () => { P().aspect = lk.checked; };
  }
  function drawLayers() {
    const list = $("ss-layers"); list.innerHTML = "";
    const L = layers();
    if (!L.length) list.innerHTML = `<div style="opacity:.7;padding:6px">No layers yet. Add a picture, a shape, text or a drawing layer.</div>`;
    for (let i = L.length - 1; i >= 0; i--) {
      const l = L[i], row = document.createElement("div");
      row.className = "ss-row" + (l.id === P().sel ? " sel" : ""); row.dataset.id = l.id;
      row.innerHTML = `<button class="ic ${l.vis ? "" : "off"}" data-eye title="Show or hide">${l.vis ? "👁" : "🚫"}</button><canvas width="34" height="26"></canvas><span class="nm">${esc(l.name)}</span><button class="ic ${l.lock ? "" : "off"}" data-lock title="Lock">${l.lock ? "🔒" : "🔓"}</button>`;
      const tc = row.querySelector("canvas"), tx = tc.getContext("2d");
      if (l.kind === "paint") { tx.drawImage(l.canvas, 0, 0, 34, 26); }
      else { const k = Math.min(32 / (l.w || 1), 24 / (l.h || 1)); tx.translate(17, 13); tx.scale(k, k); drawLayer(tx, { ...l, cx: 0, cy: 0, rot: 0, vis: true, op: 1, blend: "source-over" }); }
      row.onclick = e => {
        if (e.target.closest("[data-eye]")) { pushUndo(); l.vis = !l.vis; return changed(); }
        if (e.target.closest("[data-lock]")) { l.lock = !l.lock; return drawAll(); }
        P().sel = l.id; drawAll();
      };
      list.appendChild(row);
    }
  }
  function drawProps() {
    const box = $("ss-props"), l = sel();
    if (!l) { box.innerHTML = `<h3>Selected layer</h3><div style="opacity:.7">Nothing selected.</div>`; return; }
    const isT = l.kind === "text", isS = l.kind === "shape", isI = l.kind === "image";
    let h = `<h3>${esc(l.name)} <span><button class="ss-b sm" data-a="up" title="Move up">▲</button> <button class="ss-b sm" data-a="down" title="Move down">▼</button> <button class="ss-b sm" data-a="dup" title="Duplicate (Ctrl+D)">⧉</button> <button class="ss-b sm" data-a="del" title="Delete">🗑</button></span></h3><div class="ss-grid">
      <span>Name</span><input type="text" data-f="name" value="${esc(l.name)}" maxlength="30">
      <span>Left–right</span><input type="number" data-f="cx" step="0.5" value="${round1(l.cx / R)}">
      <span>Up–down</span><input type="number" data-f="cy" step="0.5" value="${round1(l.cy / R)}">
      ${isT ? "" : `<span>Width</span><input type="number" data-f="w" step="0.5" min="0.5" value="${round1(l.w / R)}"><span>Height</span><input type="number" data-f="h" step="0.5" min="0.5" value="${round1(l.h / R)}">`}
      <span>Turn</span><input type="range" data-f="rot" min="-180" max="180" step="1" value="${Math.round(l.rot)}">
      <span></span><div class="ss-wide"><input type="number" data-f="rotn" step="1" value="${Math.round(l.rot)}" style="width:70px;background:#1a1e2b;color:#e8eaf2;border:1px solid #30364a;border-radius:7px;padding:4px"><button class="ss-b sm" data-a="r90">⟳ 90°</button><button class="ss-b sm" data-a="fx">⇋ Flip</button><button class="ss-b sm" data-a="fy">⇵ Flip</button></div>
      <span>Opacity</span><input type="range" data-f="op" min="0" max="100" value="${Math.round(l.op * 100)}">
      <span>Blend</span><select data-f="blend">${BLENDS.map(([v, n]) => `<option value="${v}" ${l.blend === v ? "selected" : ""}>${n}</option>`).join("")}</select>`;
    if (isI) h += `<span>Pixels</span><label><input type="checkbox" data-f="crisp" ${l.crisp ? "checked" : ""}> keep sharp (pixel art)</label>`;
    if (isS) h += `<span>Shape</span><select data-f="shape">${SHAPES.map(([v, n]) => `<option value="${v}" ${l.shape === v ? "selected" : ""}>${n}</option>`).join("")}</select>
      <span>Fill</span><div class="ss-wide">${colorBtn("pf-fill", l.fill)}</div>
      <span>Outline</span><div class="ss-wide">${colorBtn("pf-stroke", l.stroke)}<input type="number" data-f="sw" min="0" max="80" value="${l.sw}" style="width:64px;background:#1a1e2b;color:#e8eaf2;border:1px solid #30364a;border-radius:7px;padding:4px"></div>
      ${l.shape === "rect" ? `<span>Corners</span><input type="range" data-f="rd" min="0" max="50" value="${l.rd}">` : ""}`;
    if (isT) h += `<span>Words</span><textarea data-f="text">${esc(l.text)}</textarea>
      <span>Font</span><select data-f="font">${FONTS.map(f => `<option ${l.font === f ? "selected" : ""}>${f}</option>`).join("")}</select>
      <span>Size</span><input type="number" data-f="size" min="8" max="600" value="${Math.round(l.size)}">
      <span>Style</span><div class="ss-wide"><label><input type="checkbox" data-f="bold" ${l.bold ? "checked" : ""}> Bold</label><label><input type="checkbox" data-f="italic" ${l.italic ? "checked" : ""}> Italic</label>
        <select data-f="align"><option value="left" ${l.align === "left" ? "selected" : ""}>Left</option><option value="center" ${l.align === "center" ? "selected" : ""}>Center</option><option value="right" ${l.align === "right" ? "selected" : ""}>Right</option></select></div>
      <span>Color</span><div class="ss-wide">${colorBtn("pf-fill", l.fill)}</div>
      <span>Outline</span><div class="ss-wide">${colorBtn("pf-stroke", l.stroke)}<input type="number" data-f="sw" min="0" max="80" value="${l.sw}" style="width:64px;background:#1a1e2b;color:#e8eaf2;border:1px solid #30364a;border-radius:7px;padding:4px"></div>`;
    h += `<span>Fit to</span><div class="ss-wide"><select id="pf-fitsel">${SIDES.map(s => `<option value="${s}">${SIDE_LABEL[s]}</option>`).join("")}<option value="all">The whole picture</option></select><button class="ss-b sm" data-a="fit">Fit</button><button class="ss-b sm" data-a="fill">Cover</button><button class="ss-b sm" data-a="center">Center</button></div>`;
    h += `</div>`;
    box.innerHTML = h;
    wireColor("pf-fill", () => l.fill, c => { l.fill = c; changed(); });
    wireColor("pf-stroke", () => l.stroke, c => { l.stroke = c; changed(); });
    box.querySelectorAll("[data-f]").forEach(el => {
      const f = el.dataset.f;
      const commit = () => {
        let v = el.type === "checkbox" ? el.checked : el.value;
        if (["cx", "cy"].includes(f)) l[f] = (+v || 0) * R;
        else if (f === "w" || f === "h") { v = Math.max(0.5, +v || 1) * R; if (P().aspect !== false) { const k = v / l[f]; l.w *= k; l.h *= k; } else l[f] = v; }
        else if (f === "rot" || f === "rotn") l.rot = clamp(+v || 0, -360, 360);
        else if (f === "op") l.op = clamp(+v / 100, 0, 1);
        else if (["sw", "size", "rd"].includes(f)) l[f] = Math.max(0, +v || 0);
        else l[f] = v;
        if (isT) { if (f === "size") l.size = clamp(l.size, 8, 600); fitText(l); }
        changed(false, slow || f === "text" ? null : true);
      };
      const slow = el.type === "range";
      el.addEventListener(slow || f === "text" ? "input" : "change", () => { if (!el._u) { pushUndo(); el._u = 1; } commit(); if (f === "rot" || f === "rotn") { const r = box.querySelector("[data-f=rot]"), n = box.querySelector("[data-f=rotn]"); if (r !== el) r.value = l.rot; if (n !== el) n.value = Math.round(l.rot); } });
      el.addEventListener("change", () => { el._u = 0; if (!slow || ["name", "text", "w", "h"].includes(f)) drawAll(); else drawLayers(); });
    });
    box.querySelectorAll("[data-a]").forEach(b => (b.onclick = () => action(b.dataset.a)));
  }
  function drawPartBox() {
    const mirrorable = MIRROR_PART[part] !== part;
    $("ss-part").innerHTML = `<h3>${PAINT_PARTS[part].label}</h3><div class="ss-grid">
      <span>Quality</span><select id="pp-k">${TEX_KS.map(k => `<option value="${k}" ${S.k === k ? "selected" : ""}>${{ 4: "Light", 6: "Normal", 8: "Sharp", 12: "Ultra" }[k]} (${k} per block)</option>`).join("")}</select>
      <span>Invisible</span><label><input type="checkbox" id="pp-hide" ${S.hide[part] ? "checked" : ""}> hide this body part in games that allow it</label>
      <div class="ss-wide">${mirrorable ? `<button class="ss-b sm" id="pp-mirror">Copy to ${PAINT_PARTS[MIRROR_PART[part]].label} (mirrored)</button>` : `<button class="ss-b sm" id="pp-mirror">Mirror left to right</button>`}<button class="ss-b sm" id="pp-flat" title="Join every layer into one">Flatten</button><button class="ss-b sm" id="pp-clear">Clear part</button></div></div>
      <div style="opacity:.7;margin-top:8px;font-size:12px">Higher quality looks sharper but makes a bigger file. Pictures are shrunk to fit.</div>`;
    $("pp-k").onchange = e => { S.k = +e.target.value; };
    $("pp-hide").onchange = e => { if (e.target.checked) S.hide[part] = 1; else delete S.hide[part]; refreshPreview(true); };
    $("pp-mirror").onclick = mirrorPart;
    $("pp-flat").onclick = () => { if (layers().length < 2) return; pushUndo(); const { w, h } = netPx(part), c = composite(part, layers()); const l = imageLayer(c, "Flattened", w / 2, h / 2, w, h); P().layers = [l]; P().sel = l.id; changed(true); };
    $("pp-clear").onclick = () => { if (!layers().length) return; pushUndo(); P().layers = []; P().sel = null; changed(true); };
  }
  function drawAll() { drawParts(); drawLayers(); drawProps(); drawOpts2(); drawPartBox(); updateButtons(); dirty = true; }
  /** Something about the layers changed: draw again (and keep the panels in step). */
  function changed(panels = false, props = null) {
    dirty = true; refreshPreview(true);
    if (panels) drawAll(); else { drawLayers(); drawParts(); updateButtons(); if (props === true) drawProps(); }
  }

  // ----- actions -----
  function addLayer(l, name) {
    if (layers().length >= MAX_LAYERS) return say(`A part can have ${MAX_LAYERS} layers. Delete or flatten some first.`);
    pushUndo(); layers().push(l); P().sel = l.id; if (name) l.name = name; changed(true);
  }
  async function addFiles(files) {
    const list = [...files].filter(f => f.type.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp|avif|ico|tiff?)$/i.test(f.name));
    if (!list.length) return say("That doesn't look like a picture.");
    const { w, h } = netPx(part);
    for (const f of list.slice(0, 12)) {
      try {
        const c = await fileToImage(f);
        // a new picture starts at a sensible size: about as wide as the front of the body part, in the middle of the front
        const [fx, fy, fw, fh] = netRect(part, "f", R), sc = Math.min(fw / c.width, fh / c.height);
        const l = imageLayer(c, f.name.replace(/\.[^.]+$/, "").slice(0, 28) || "Picture", fx + fw / 2, fy + fh / 2, c.width * sc, c.height * sc);
        addLayer(l);
      } catch (e) { say(`“${f.name}” couldn't be opened: ${e.message}`); }
    }
    void w; void h; setTool("move");
  }
  function addShape(shape) {
    const [fx, fy, fw, fh] = netRect(part, "f", R), s = Math.min(fw, fh) * 0.5;
    addLayer(shapeLayer(shape, fx + fw / 2, fy + fh / 2, s, s, brush.color));
  }
  function addText(x, y) { const l = textLayer("Hello", x, y); l.fill = brush.color === "#000000" ? "#ffffff" : brush.color; addLayer(l); tool = "move"; drawTools(); }
  function action(a) {
    const l = sel(); if (!l) return;
    const L = layers(), i = L.indexOf(l);
    if (a === "del") { pushUndo(); L.splice(i, 1); P().sel = L[Math.min(i, L.length - 1)]?.id ?? null; return changed(true); }
    if (a === "dup") { pushUndo(); const c = cloneLayer(l); c.cx += 12; c.cy += 12; c.name = (l.name + " copy").slice(0, 30); L.splice(i + 1, 0, c); P().sel = c.id; return changed(true); }
    if (a === "up") { if (i < L.length - 1) { pushUndo(); [L[i], L[i + 1]] = [L[i + 1], L[i]]; changed(true); } return; }
    if (a === "down") { if (i > 0) { pushUndo(); [L[i], L[i - 1]] = [L[i - 1], L[i]]; changed(true); } return; }
    pushUndo();
    if (a === "r90") l.rot = ((Math.round(l.rot) + 90 + 180) % 360) - 180;
    else if (a === "fx") l.fx = !l.fx; else if (a === "fy") l.fy = !l.fy;
    else if (a === "center") { const { w, h } = netPx(part); l.cx = w / 2; l.cy = h / 2; }
    else if (a === "fit" || a === "fill") {
      const side = root.querySelector("#pf-fitsel").value, { w, h } = netPx(part);
      const [rx, ry, rw, rh] = side === "all" ? [0, 0, w, h] : netRect(part, side, R);
      const turned = Math.abs(l.rot % 180) === 90, lw = turned ? l.h : l.w, lh = turned ? l.w : l.h;
      if (l.kind === "text") { const s = Math.min(rw / lw, rh / lh) * l.size; l.size = clamp(s, 8, 600); fitText(l); }
      else { const k = a === "fit" ? Math.min(rw / lw, rh / lh) : Math.max(rw / lw, rh / lh); if (a === "fill" && l.kind !== "image") { l.w = turned ? rh : rw; l.h = turned ? rw : rh; } else { l.w *= k; l.h *= k; } }
      l.cx = rx + rw / 2; l.cy = ry + rh / 2;
    }
    changed(true);
  }
  function mirrorPart() {
    const target = MIRROR_PART[part], src = composite(part, layers()), { w, h } = netPx(target);
    const c = mk(w, h), x = c.getContext("2d");
    for (const s of SIDES) {
      const [sx, sy, sw, sh] = netRect(part, s, R), [dx, dy, dw, dh] = netRect(target, MIRROR_SIDE[s], R);
      x.save(); x.translate(dx + dw, dy); x.scale(-1, 1); x.drawImage(src, sx, sy, sw, sh, 0, 0, dw, dh); x.restore();
    }
    const old = part; part = target; pushUndo();
    const l = imageLayer(c, "Mirrored from " + PAINT_PARTS[old].label, w / 2, h / 2, w, h);
    layers().push(l); P().sel = l.id; fitView(); changed(true);
    say(`Copied to the ${PAINT_PARTS[target].label}.`);
  }
  /** Brush or eraser needs a drawing layer: use the selected one, or turn a picture into one, or make a new one. */
  function paintTarget() {
    let l = sel();
    if (l && l.kind === "paint" && !l.lock) return l;
    if (l && !l.lock && l.kind !== "paint") {   // turn it into a drawing layer so you can paint on it
      const { w, h } = netPx(part), c = mk(w, h); drawLayer(c.getContext("2d"), { ...l, op: 1, blend: "source-over" });
      Object.assign(l, { kind: "paint", canvas: c, cx: w / 2, cy: h / 2, w, h, rot: 0, fx: false, fy: false, src: undefined });
      say("That layer is now a drawing layer, so you can draw on it.");
      return l;
    }
    const n = paintLayer(part); layers().push(n); P().sel = n.id; drawLayers(); drawProps(); return n;
  }

  // ----- the mouse -----
  let hover = null, drag = null;
  function hit(px, py) {
    const L = layers();
    for (let i = L.length - 1; i >= 0; i--) {
      const l = L[i]; if (!l.vis || l.lock) continue;
      const [lx, ly] = toLocal(l, px, py);
      if (Math.abs(lx) > l.w / 2 || Math.abs(ly) > l.h / 2) continue;
      if (l.kind === "paint") { const c = l.canvas, sx = Math.floor((lx + l.w / 2) / l.w * c.width), sy = Math.floor((ly + l.h / 2) / l.h * c.height); if (c.getContext("2d").getImageData(sx, sy, 1, 1).data[3] < 8) continue; }
      return l;
    }
    return null;
  }
  function pickHandle(l, px, py) {
    const r = 11 / zoom;
    const [rx, ry] = rotHandle(l); if (Math.hypot(px - rx, py - ry) < r) return "rot";
    const pts = handlePoints(l);
    for (let i = 0; i < 8; i++) if (Math.hypot(px - pts[i][0], py - pts[i][1]) < r) return i;
    return null;
  }
  cv.addEventListener("pointerdown", e => {
    root.focus(); const [px, py] = evNet(e);
    if (e.button === 1 || e.button === 2 || space) { drag = { kind: "pan", x: e.clientX, y: e.clientY, px: panX, py: panY }; cv.setPointerCapture(e.pointerId); e.preventDefault(); return; }
    if (e.button !== 0) return;
    if (tool === "pick") { const c = comp.getContext("2d").getImageData(clamp(Math.floor(px), 0, comp.width - 1), clamp(Math.floor(py), 0, comp.height - 1), 1, 1).data; if (c[3]) { brush.color = "#" + [c[0], c[1], c[2]].map(v => v.toString(16).padStart(2, "0")).join(""); tool = "brush"; drawTools(); drawOpts2(); } return; }
    if (tool === "text") return addText(px, py);
    if (tool === "brush" || tool === "erase") {
      const l = paintTarget(); pushUndo();
      const live = tool === "brush" ? { canvas: mk(l.canvas.width, l.canvas.height), op: brush.op } : null;
      l.live = live; drag = { kind: "paint", l, live, last: null, erase: tool === "erase" }; cv.setPointerCapture(e.pointerId); stroke(e, true); return;
    }
    // move tool
    const cur = sel();
    if (cur && !cur.lock) {
      const hnd = pickHandle(cur, px, py);
      if (hnd !== null) { drag = { kind: hnd === "rot" ? "rot" : "scale", h: hnd, start: { ...cur }, l: cur, snap: snapshot() }; cv.setPointerCapture(e.pointerId); return; }
    }
    const l = hit(px, py);
    if (l) { P().sel = l.id; drag = { kind: "move", l, ox: px - l.cx, oy: py - l.cy, snap: snapshot() }; cv.setPointerCapture(e.pointerId); drawLayers(); drawProps(); drawOpts2(); dirty = true; }
    else { P().sel = null; drawLayers(); drawProps(); drawOpts2(); dirty = true; }
  });
  function stroke(e, first) {
    const { l, live, erase } = drag, [px, py] = evNet(e);
    let [lx, ly] = toLocal(l, px, py); if (l.fx) lx = -lx; if (l.fy) ly = -ly;
    lx = (lx + l.w / 2) * l.canvas.width / l.w; ly = (ly + l.h / 2) * l.canvas.height / l.h;
    const c = erase ? l.canvas : live.canvas, x = c.getContext("2d");
    x.lineCap = x.lineJoin = "round"; x.lineWidth = brush.size;
    if (erase) { x.globalCompositeOperation = "destination-out"; x.strokeStyle = "#000"; x.fillStyle = "#000"; }
    else { x.globalCompositeOperation = "source-over"; x.strokeStyle = x.fillStyle = brush.color; }
    if (first || !drag.last) { x.beginPath(); x.arc(lx, ly, brush.size / 2, 0, 7); x.fill(); }
    else { x.beginPath(); x.moveTo(drag.last[0], drag.last[1]); x.lineTo(lx, ly); x.stroke(); }
    x.globalCompositeOperation = "source-over";
    drag.last = [lx, ly]; if (live) l.live.op = brush.op; dirty = true;
  }
  addEventListener("pointermove", onMove);
  function onMove(e) {
    if (!alive) return;
    if (e.target === cv || drag) { const [px, py] = evNet(e); hover = [px, py]; if (tool === "brush" || tool === "erase") dirty = true; }
    if (!drag) { if (e.target === cv && tool === "move") { const cur = sel(), [px, py] = evNet(e), hnd = cur && !cur.lock ? pickHandle(cur, px, py) : null; cv.style.cursor = space ? "grab" : hnd === "rot" ? "crosshair" : hnd !== null ? "nwse-resize" : hit(px, py) ? "move" : "default"; } else if (e.target === cv) cv.style.cursor = tool === "text" ? "text" : "crosshair"; return; }
    const [px, py] = evNet(e);
    if (drag.snap) {   // the first real movement: remember how things were (a plain click makes no undo step)
      if (drag.kind === "move" && Math.hypot(px - drag.l.cx - drag.ox, py - drag.l.cy - drag.oy) < 1) return;
      const p = P(); p.undo.push(drag.snap); if (p.undo.length > MAX_UNDO) p.undo.shift(); p.redo.length = 0; drag.snap = null; updateButtons();
    }
    if (drag.kind === "pan") { panX = drag.px + e.clientX - drag.x; panY = drag.py + e.clientY - drag.y; dirty = true; }
    else if (drag.kind === "paint") stroke(e, false);
    else if (drag.kind === "move") { const l = drag.l; l.cx = px - drag.ox; l.cy = py - drag.oy; if (e.shiftKey) { /* hold Shift to keep it on a straight line */ } liveChange(); }
    else if (drag.kind === "rot") { const l = drag.l; let a = Math.atan2(py - l.cy, px - l.cx) * 180 / Math.PI + 90; if (e.shiftKey) a = Math.round(a / 15) * 15; l.rot = ((a + 540) % 360) - 180; liveChange(); }
    else if (drag.kind === "scale") scaleDrag(px, py, e.shiftKey);
  }
  function scaleDrag(px, py, shift) {
    const { l, start: s, h } = drag, [sx, sy] = HANDLES[h];
    const A = (() => { const c = Math.cos(rad(s.rot)), sn = Math.sin(rad(s.rot)), ax = -sx * s.w / 2, ay = -sy * s.h / 2; return [s.cx + ax * c - ay * sn, s.cy + ax * sn + ay * c]; })();
    const c = Math.cos(rad(-s.rot)), sn = Math.sin(rad(-s.rot)), dx = px - A[0], dy = py - A[1];
    const vx = dx * c - dy * sn, vy = dx * sn + dy * c;
    let nw = sx ? Math.max(6, vx * sx) : s.w, nh = sy ? Math.max(6, vy * sy) : s.h;
    const keep = (sx && sy) ? (P().aspect !== false) !== !!shift : false;   // corners keep the shape (Shift flips it)
    if (keep || l.kind === "text") { const k = Math.max(nw / s.w, nh / s.h); nw = s.w * k; nh = s.h * k; }
    if (l.kind === "text") { l.size = clamp(s.size * nw / s.w, 8, 600); fitText(l); nw = l.w; nh = l.h; }
    l.w = nw; l.h = nh;
    const cc = Math.cos(rad(s.rot)), ss = Math.sin(rad(s.rot)), ox = sx * nw / 2, oy = sy * nh / 2;
    l.cx = A[0] + ox * cc - oy * ss; l.cy = A[1] + ox * ss + oy * cc;
    liveChange();
  }
  let liveT = 0;
  function liveChange() { dirty = true; refreshPreview(true); if (!liveT) liveT = setTimeout(() => { liveT = 0; drawProps(); }, 120); }
  addEventListener("pointerup", onUp);
  function onUp() {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.kind === "paint") {
      const l = d.l, x = l.canvas.getContext("2d");
      if (d.live) { x.save(); x.globalAlpha = brush.op; x.drawImage(d.live.canvas, 0, 0); x.restore(); }
      l.live = null; refreshPreview(true); drawLayers(); dirty = true;
    } else if (d.kind !== "pan") { drawLayers(); drawProps(); }
    dirty = true;
  }
  cv.addEventListener("wheel", e => {
    e.preventDefault();
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (e.ctrlKey || e.metaKey || !e.shiftKey) {
      const k = Math.exp(-e.deltaY * 0.0015), nz = clamp(zoom * k, 0.08, 12);
      panX = mx - (mx - panX) * (nz / zoom); panY = my - (my - panY) * (nz / zoom); zoom = nz;
    } else panX -= e.deltaY;
    dirty = true;
  }, { passive: false });
  cv.addEventListener("contextmenu", e => e.preventDefault());
  cv.addEventListener("pointerleave", () => { hover = null; dirty = true; });

  // ----- drop, paste, keys -----
  stage.addEventListener("dragover", e => { e.preventDefault(); root.classList.add("dragging"); });
  stage.addEventListener("dragleave", e => { if (e.target === stage || e.target.classList?.contains("ss-drop")) root.classList.remove("dragging"); });
  stage.addEventListener("drop", e => { e.preventDefault(); root.classList.remove("dragging"); if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); });
  const onPaste = e => { if (!alive) return; const files = [...(e.clipboardData?.files || [])]; if (files.length) { e.preventDefault(); addFiles(files); } };
  addEventListener("paste", onPaste);
  $("ss-file").onchange = e => { if (e.target.files.length) addFiles(e.target.files); e.target.value = ""; };
  const onKey = e => {
    if (!alive) return;
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== "range" && e.target.type !== "checkbox";
    if (e.code === "Space" && !typing) { space = true; cv.style.cursor = "grab"; e.preventDefault(); return; }
    if (typing) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === "z") { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
    if (mod && k === "y") { e.preventDefault(); return redo(); }
    if (mod && k === "d") { e.preventDefault(); return action("dup"); }
    if (mod) return;
    const l = sel();
    if ((k === "delete" || k === "backspace") && l) { e.preventDefault(); return action("del"); }
    if (k === "escape") { P().sel = null; drawAll(); return; }
    if (l && !l.lock && tool === "move" && k.startsWith("arrow")) {
      e.preventDefault(); const st = e.shiftKey ? 16 : 2; pushUndo();
      if (k === "arrowleft") l.cx -= st; if (k === "arrowright") l.cx += st; if (k === "arrowup") l.cy -= st; if (k === "arrowdown") l.cy += st;
      changed(false, true); return;
    }
    const map = { v: "move", b: "brush", e: "erase", i: "pick", t: "text", s: "shape", u: "img", g: "grid" };
    if (map[k]) return setTool(map[k]);
    if (k === "[") { brush.size = Math.max(1, Math.round(brush.size * 0.8)); drawOpts2(); }
    if (k === "]") { brush.size = Math.min(300, Math.round(brush.size * 1.25) + 1); drawOpts2(); }
  };
  const onKeyUp = e => { if (e.code === "Space") { space = false; cv.style.cursor = ""; } };
  addEventListener("keydown", onKey); addEventListener("keyup", onKeyUp);

  // ----- buttons -----
  $("ss-undo").onclick = undo; $("ss-redo").onclick = redo;
  $("ss-fit").onclick = () => { fitView(); };
  $("ss-addimg").onclick = () => $("ss-file").click();
  $("ss-addpaint").onclick = () => { const n = paintLayer(part); addLayer(n); setTool("brush"); };
  $("ss-spin").onclick = () => { autoSpin = !autoSpin; $("ss-spin").classList.toggle("on", autoSpin); };
  $("ss-spin").classList.add("on");
  $("ss-clothes").onclick = () => { showClothes = !showClothes; $("ss-clothes").classList.toggle("on", showClothes); buildModel(); };
  $("ss-sidebtn").onclick = () => root.classList.toggle("sideopen");
  if (matchMedia("(max-width: 1000px)").matches) $("ss-sidebtn").style.display = "";
  function close() {
    alive = false; clearTimeout(prevT); clearTimeout(liveT); clearTimeout(msgT);
    removeEventListener("pointermove", onMove); removeEventListener("pointerup", onUp); removeEventListener("paste", onPaste); removeEventListener("keydown", onKey); removeEventListener("keyup", onKeyUp);
    if (three) { three.renderer.dispose(); }
    root.remove();
  }
  $("ss-cancel").onclick = () => { close(); onCancel?.(); };
  $("ss-done").onclick = () => {
    const btn = $("ss-done"); btn.disabled = true; btn.textContent = "Saving…";
    setTimeout(() => {
      const art = sessionToArt(S);
      if (art?.tooBig) { btn.disabled = false; btn.textContent = "Done ✓"; return say("That's too much picture for one item. Choose a lower Quality (right side, under your body part) or clear a part, then press Done again.", 6000); }
      close(); onDone?.(art);
    }, 30);
  };
  $("ss-hint").textContent = "Scroll to zoom · hold Space and drag (or right-drag) to move around · drop or paste pictures anywhere";

  // go
  const loop = () => { if (!alive) return; requestAnimationFrame(loop); render(); };
  fitView(); drawTools(); drawAll(); loop();
  new ResizeObserver(() => { if (alive) { dirty = true; } }).observe(stage);
  startPreview().catch(e => { console.error(e); $("ss-prev").insertAdjacentHTML("afterbegin", `<div style="padding:20px">3D preview needs WebGL.</div>`); });
  root.focus();
  // handy for tests (localhost only)
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__studio = { S, addFiles, action, get part() { return part; }, set part(v) { part = v; fitView(); drawAll(); }, sel, layers, setTool, brush, sessionToArt, three: () => three, addShape, addText, root, undo, redo };
  return { close };
}

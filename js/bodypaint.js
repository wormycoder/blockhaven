// Body paint: builds a picture for every side of every body part.
// Each picture is stacked in layers, bottom to top:
//   1. the body color          2. body paint from a Body Paint item
//   3. clothes (shirt, sleeves) 4. the face
//   5. invisible bits are rubbed out (only in games that allow invisibility)
// The 3D avatar puts these pictures on its boxes, and the 2D avatar uses the front ones,
// so a pixel you paint shows up in the same spot everywhere.
import { PAINT_PARTS, SIDES, sideSize, partRes, pxColor, drawArt, cutCanvas, hasCut, invisAllowed, netRect, netSize } from "./assets.js";

export const PARTS = Object.keys(PAINT_PARTS);
export const PART_COLOR = { head: "head", torso: "torso", rarm: "arms", larm: "arms", rleg: "legs", lleg: "legs" };
const SCALE = { head: 16, torso: 12 }; // screen pixels per paint pixel (the face and shirt need more detail)
// lower detail = bigger screen pixels per paint pixel, so the pictures stay about the same size
export const scaleOf = (part, res = 1) => Math.max(2, Math.round((SCALE[part] || 8) / res));
export const resOf = (a, part) => partRes(a.skin?.art, part);
const sleeveFrac = s => (s === "long" ? 1 : s === "short" ? 0.42 : 0);

// ---------- Studio pictures ("tex" body paint) ----------
// A picture is a data URL. It has to be decoded before it can be drawn, so the first time it's asked for we start decoding
// and draw nothing; when it's ready the caches are emptied and "bh:texready" fires so avatars draw themselves again.
const texImgs = new Map();
export function texImage(url) {
  if (!url) return null;
  let e = texImgs.get(url);
  if (!e) {
    const img = new Image(); e = { img, ok: false, wait: null };
    e.wait = new Promise(res => { img.onload = () => { e.ok = true; sideCache.clear(); urlCache.clear(); dispatchEvent(new Event("bh:texready")); res(); }; img.onerror = () => res(); });
    img.src = url; texImgs.set(url, e);
    if (texImgs.size > 80) texImgs.delete(texImgs.keys().next().value);
  }
  return e.ok ? e.img : null;
}
/** Resolves when every Studio picture this avatar wears is decoded (right away if there are none). */
export function texPending(a) {
  const art = a.skin?.art;
  if (art?.style !== "tex") return null;
  texAll(art);
  const waits = Object.values(art.parts).map(u => texImgs.get(u)).filter(e => e && !e.ok).map(e => e.wait);
  return waits.length ? Promise.all(waits) : null;
}
const texAll = art => { for (const u of Object.values(art.parts)) texImage(u); };

let defaultFaceCanvas = null;
/** The smiley every avatar has when it isn't wearing a face. */
export function defaultFace() {
  if (defaultFaceCanvas) return defaultFaceCanvas;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "#1b1d22";
  x.beginPath(); x.roundRect(17, 18, 7, 12, 3.5); x.roundRect(40, 18, 7, 12, 3.5); x.fill();
  x.lineWidth = 4.5; x.lineCap = "round"; x.strokeStyle = "#1b1d22";
  x.beginPath(); x.moveTo(19, 41); x.quadraticCurveTo(32, 52, 45, 41); x.stroke();
  return (defaultFaceCanvas = c);
}

/** Which body parts are hidden (empty if the game turned invisibility off). */
export function hiddenParts(a) {
  if (!invisAllowed() || (!a.skin?.art.hide && !a.hide)) return {};
  return { ...(a.skin?.art.hide || {}), ...(a.hide || {}) };   // Body Paint's hidden parts + parts switched off in the Avatar editor
}

/** True if this avatar needs per-side pictures (it has body paint or see-through clothes). */
export function usesSides(a) {
  if (a.skin) return true;
  if (!invisAllowed()) return false;
  if (a.hide && Object.keys(a.hide).length) return true;
  return hasCut(a.face?.art) || hasCut(a.shirt?.art) || hasCut(a.shirt?.back);
}

/** The paint on one side as a list of colors ("#rrggbb", "." or "~"). */
export function paintCells(a, part, side) {
  const art = a.skin?.art, [w, h] = sideSize(part, side, resOf(a, part));
  const s = art?.p?.[part]?.[side];
  if (!s) return null;
  const out = new Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = pxColor(art, s[i]) || ".";
  return out;
}

let checker = null;
function invisPattern(ctx) {
  if (!checker) {
    checker = document.createElement("canvas"); checker.width = checker.height = 8;
    const x = checker.getContext("2d");
    x.fillStyle = "rgba(255,80,220,.45)"; x.fillRect(0, 0, 8, 8);
    x.fillStyle = "rgba(255,255,255,.55)"; x.fillRect(0, 0, 4, 4); x.fillRect(4, 4, 4, 4);
  }
  return ctx.createPattern(checker, "repeat");
}

/**
 * Draws one side of one body part into a canvas (resizing it).
 * opts: cells = paint to use instead of the avatar's (with res = its detail level), noClothes = skip shirt/face/sleeves,
 *       editor = show invisible pixels as a pink checkerboard, hover = [[x, y], ...] cells to outline, grid = pixel lines.
 */
export function drawSide(canvas, a, part, side, opts = {}) {
  const tart = a.skin?.art?.style === "tex" ? a.skin.art : null;
  // the Studio's picture of this body part (if it's ready). The Studio editor hands over its own canvases in opts.texSrc.
  const TS = opts.texSrc ? opts.texSrc[part] || null : tart?.parts[part] ? texImage(tart.parts[part]) : null;
  const TK = opts.texK || tart?.k || 8;
  const res = opts.res || resOf(a, part), [w, h] = sideSize(part, side, res), s = TS ? TK : scaleOf(part, res);
  const W = w * s, H = h * s;
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const x = canvas.getContext("2d");
  x.globalCompositeOperation = "source-over";
  x.imageSmoothingEnabled = false;
  x.clearRect(0, 0, W, H);
  // 1. body color
  x.fillStyle = a[PART_COLOR[part]];
  x.fillRect(0, 0, W, H);
  // 2. paint: a Studio picture (a slice of the part's net), then any pixel paint
  if (TS) {
    const [rx, ry, rw, rh] = netRect(part, side, TK), [nw, nh] = netSize(part, TK);
    const sx = (TS.naturalWidth || TS.width) / nw, sy = (TS.naturalHeight || TS.height) / nh;
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = "high";
    x.drawImage(TS, rx * sx, ry * sy, rw * sx, rh * sy, 0, 0, W, H);
    x.imageSmoothingEnabled = false;
  }
  const cells = opts.cells || paintCells(a, part, side);
  const holes = [];
  let paintedHere = !!TS;   // (a part with a Studio picture draws its own face, so the smiley stays out of it)
  if (cells) for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (c === ".") continue;
    paintedHere = true;
    if (c === "~") { holes.push(i); continue; }
    x.fillStyle = c;
    x.fillRect((i % w) * s, Math.floor(i / w) * s, s, s);
  }
  // 3. clothes
  const shirt = opts.noClothes ? null : a.shirt;
  const torsoColor = shirt?.base || a.torso;
  const cuts = [];
  if (part === "torso" && shirt) {
    if (shirt.base) { x.fillStyle = shirt.base; x.fillRect(0, 0, W, H); }
    const art = side === "f" ? shirt.art : side === "b" ? shirt.back : null;
    if (art) { drawArt(x, art, "shirt", 0, 0, W, H); if (hasCut(art)) cuts.push(cutCanvas(art, "shirt")); }
  }
  if ((part === "rarm" || part === "larm") && shirt) {
    const f = sleeveFrac(shirt.sleeves);
    if (f > 0) {
      x.fillStyle = torsoColor;
      if (side === "t") x.fillRect(0, 0, W, H);
      else if (side === "d") { if (f >= 1) x.fillRect(0, 0, W, H); }
      else x.fillRect(0, 0, W, Math.round(h * f) * s);
    }
  }
  // 4. face (the default smiley is skipped if you painted your own face)
  if (part === "head" && side === "f") {
    const face = opts.noClothes ? null : a.face;
    if (face) { drawArt(x, face.art, "face", 0, 0, W, H); if (hasCut(face.art)) cuts.push(cutCanvas(face.art, "face")); }
    else if (!paintedHere && !opts.noFace) {
      x.imageSmoothingEnabled = true;
      x.drawImage(defaultFace(), W * (0.1 / 1.2), H * (0.1 / 1.2), W * (1 / 1.2), H * (1 / 1.2));
      x.imageSmoothingEnabled = false;
    }
  }
  // 5. invisible
  if (opts.editor) {
    if (holes.length) {
      x.fillStyle = invisPattern(x);
      for (const i of holes) { x.clearRect((i % w) * s, Math.floor(i / w) * s, s, s); x.fillRect((i % w) * s, Math.floor(i / w) * s, s, s); }
    }
  } else if (invisAllowed()) {
    for (const i of holes) x.clearRect((i % w) * s, Math.floor(i / w) * s, s, s);
    x.globalCompositeOperation = "destination-out";
    for (const c of cuts) x.drawImage(c, 0, 0, W, H);
    x.globalCompositeOperation = "source-over";
  }
  // pixel grid in the editor (thin lines between paint pixels)
  if (opts.grid) gridLines(x, w, h, s);
  // brush outline in the editor
  if (opts.hover) {
    x.lineWidth = Math.max(2, s / 5);
    for (const [hx, hy] of opts.hover) {
      if (hx < 0 || hy < 0 || hx >= w || hy >= h) continue;
      x.strokeStyle = "rgba(0,0,0,.75)"; x.strokeRect(hx * s + 1, hy * s + 1, s - 2, s - 2);
      x.strokeStyle = "#fff"; x.strokeRect(hx * s + 2.5, hy * s + 2.5, s - 5, s - 5);
    }
  }
  return canvas;
}

/** Thin lines between the pixels of a side (the Body Paint editor's Grid button). */
export function gridLines(x, w, h, s, cell) {
  x.fillStyle = "rgba(0,0,0,.16)";
  if (cell) { const [cx, cy] = cell; x.fillRect(cx * s, cy * s, s, 1); x.fillRect(cx * s, cy * s, 1, s); return; }
  for (let i = 1; i < w; i++) x.fillRect(i * s, 0, 1, h * s);
  for (let j = 1; j < h; j++) x.fillRect(0, j * s, w * s, 1);
}
/** The invisible-pixel checkerboard used in the editor. */
export const invisFill = ctx => invisPattern(ctx);

// ---------- caches (lots of avatars share looks, so pictures are made once) ----------
const keyCache = new WeakMap();
/** A string that changes whenever anything about the look changes. */
export function lookKey(a) {
  let k = keyCache.get(a);
  if (!k) { k = JSON.stringify(a); keyCache.set(a, k); }
  return (invisAllowed() ? "i" : "n") + k;
}
const sideCache = new Map(), urlCache = new Map();
const trim = (m, n) => { while (m.size > n) m.delete(m.keys().next().value); };
export function sideCanvas(a, part, side) {
  const k = lookKey(a) + part + side;
  let c = sideCache.get(k);
  if (!c) { c = drawSide(document.createElement("canvas"), a, part, side); sideCache.set(k, c); trim(sideCache, 900); }
  return c;
}
export function sideURL(a, part, side) {
  const k = lookKey(a) + part + side;
  let u = urlCache.get(k);
  if (!u) { u = sideCanvas(a, part, side).toDataURL(); urlCache.set(k, u); trim(urlCache, 400); }
  return u;
}

/** Mirror of a body-paint cell across the middle of the body (used by the Mirror button). */
export const MIRROR_PART = { head: "head", torso: "torso", rarm: "larm", larm: "rarm", rleg: "lleg", lleg: "rleg" };
export const MIRROR_SIDE = { f: "f", b: "b", t: "t", d: "d", l: "r", r: "l" };
export { SIDES, PAINT_PARTS, sideSize };

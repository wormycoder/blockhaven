// Item art: cleaning, drawing, converting and 3D shapes for hats, faces, shirts and body paint.
// Art styles:
//   pixel  { style:"pixel",  w, h, px, pal }  px = one char per pixel. "." = empty, "~" = invisible (a see-through hole).
//                                             With pal: 0-9 a-z pick pal[0..35] (any colors). Old items have no pal and use ITEM_PALETTE.
//   vector { style:"vector", shapes:[...] }    shapes: t (rect/ellipse/tri/star/heart/diamond/hex/plus), x, y, w, h,
//                                             r (rotation), c (color), rd (corner %), o (opacity), cut (1 = invisible hole)
//   voxel  { style:"voxel",  vox, pal }        hats and accessories: 12 x 12 x 12 blocks, same chars as pixel
//   tex    { style:"tex", k, parts:{ part: "data:image/webp;base64,..." }, hide }  Studio: one picture per body part, drawn as a flat
//                                             "net" (see netRect). k = picture pixels per paint pixel. Only png/webp data URLs are allowed.
//   paint  { style:"paint",  pal, p, hide }    body paint: p[part][side] = a pixel string for that side of that body part,
//                                             hide[part] = 1 makes the whole part invisible
// Everything is drawn from integer-aligned canvases, so pixel art never shows gaps or seams.

import { cleanMeshArt, decodeMesh, encodeMesh, meshCanvas, meshFromBoxes, HAT_LIMIT } from "./meshart.js";

export const PALETTE = [
  "#ffcf9e", "#f2b27c", "#c68642", "#8d5524", "#5a3825", "#ffffff",
  "#9ca3af", "#2f3542", "#ef4444", "#f97316", "#facc15", "#22c55e",
  "#14b8a6", "#38bdf8", "#4f7cff", "#a855f7", "#ec4899", "#7c2d12",
];
export const ITEM_PALETTE = [...PALETTE, "#111111"];
export const MAX_COLORS = 36; // one char per color: 0-9 and a-z

// cut: true = this item can have invisible pixels / shapes that cut holes in your body
export const ITEM_TYPES = {
  hat: { label: "Hat", plural: "Hats", styles: ["pixel", "vector", "voxel", "mesh"], pixel: [18, 12], box: [150, 100] },
  face: { label: "Face", plural: "Faces", styles: ["pixel", "vector"], pixel: [12, 12], box: [100, 100], cut: true },
  shirt: { label: "Shirt", plural: "Shirts", styles: ["pixel", "vector"], pixel: [12, 12], box: [100, 100], cut: true },
  skin: { label: "Body Paint", plural: "Body Paints", styles: ["tex", "paint"] },
  // 🧊 Accessory: a 3D Blocks or 3D Mesh thing you wear on ANY part of the body (back, shoulders, chest, hands,
  // feet...). Not worn like the others (one per type): it goes in your avatar's 3D gear list as "m:{itemId}", so
  // you can wear several, and gear.js puts it on the spot the creator picked (item.slot) at their size (item.sz).
  acc: { label: "Accessory", plural: "Accessories", styles: ["voxel", "mesh"], box: [150, 150], gear: true },
};
export const STYLE_LABEL = { pixel: "Pixel", vector: "Vector", voxel: "3D Blocks", mesh: "3D Mesh", paint: "3D Paint", tex: "Studio" };
export const SHAPES = ["rect", "ellipse", "tri", "star", "heart", "diamond", "hex", "plus"];
export const SHAPE_LABEL = { rect: "Square", ellipse: "Circle", tri: "Triangle", star: "Star", heart: "Heart", diamond: "Diamond", hex: "Hexagon", plus: "Plus" };
export const MAX_SHAPES = 200;
// voxel hat grid: 12 wide (x), 12 tall (y), 12 deep (z, 11 = front). The head fills x 2-9, z 2-9, y 0-3.
export const VX = 12, VY = 12, VZ = 12;
export const HEAD_VOX = { x0: 2, x1: 9, z0: 2, z1: 9, y1: 3 };
export const inHead = (x, y, z) => x >= HEAD_VOX.x0 && x <= HEAD_VOX.x1 && z >= HEAD_VOX.z0 && z <= HEAD_VOX.z1 && y <= HEAD_VOX.y1;

// ---------- body paint layout ----------
// Each body part is a box. Its sizes are in paint pixels (20 per avatar unit), so every pixel is a square on the 3D model.
// Sides follow the three.js box face order: +x, -x, +y, -y, +z, -z. The avatar faces +z, so +x is its left side.
export const SIDES = ["l", "r", "t", "d", "f", "b"];
export const SIDE_LABEL = { f: "Front", b: "Back", l: "Left side", r: "Right side", t: "Top", d: "Bottom" };
export const PAINT_PARTS = {
  head: { w: 12, h: 12, d: 12, label: "Head" },
  torso: { w: 19, h: 17, d: 10, label: "Torso" },
  rarm: { w: 8, h: 17, d: 9, label: "Right arm" },
  larm: { w: 8, h: 17, d: 9, label: "Left arm" },
  rleg: { w: 9, h: 18, d: 9, label: "Right leg" },
  lleg: { w: 9, h: 18, d: 9, label: "Left leg" },
};
// Body paint detail: how many pixels a body part uses, compared to normal (1 = a 12 x 12 head).
// Lower = chunkier pixels, higher = finer pixels. Every body part can have its own detail
// (art.pr = { head: 2, rleg: 0.5, ... }; older Body Paints have one art.res for the whole body).
// ---------- Studio textures ("tex") ----------
// A body part is a box, so its picture is a cross-shaped net:        [ top ]
//                                                         [right][front][left][back]
//                                                                    [bottom]
// k = picture pixels per paint pixel (8 = sharp, 4 = light). netSize gives the whole picture's size, netRect one side's place in it.
export const TEX_KS = [4, 6, 8, 12], TEX_K = 8;
export const TEX_URL = /^data:image\/(png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
export const TEX_PART_MAX = 120000, TEX_TOTAL_MAX = 420000;   // (characters; the Studio compresses to fit)
export const netSize = (part, k = TEX_K) => { const p = PAINT_PARTS[part]; return [(2 * p.d + 2 * p.w) * k, (2 * p.d + p.h) * k]; };
export function netRect(part, side, k = TEX_K) {
  const { w, h, d } = PAINT_PARTS[part];
  const r = { r: [0, d, d, h], f: [d, d, w, h], l: [d + w, d, d, h], b: [d + w + d, d, w, h], t: [d, 0, w, d], d: [d, d + h, w, d] }[side];
  return r.map(v => v * k);
}
export const PAINT_RES = [0.25, 0.5, 0.75, 1, 1.5, 2];
export const DEFAULT_RES = 1;
const validRes = v => (PAINT_RES.includes(Number(v)) ? Number(v) : null);
/** The detail of one body part in a Body Paint. */
export const partRes = (art, part) => validRes(art?.pr?.[part]) ?? validRes(art?.res) ?? DEFAULT_RES;
/** [width, height] in pixels of one side of a body part, at a detail level (res). */
export function sideSize(part, side, res = 1) {
  const p = PAINT_PARTS[part], n = v => Math.max(1, Math.round(v * res));
  if (side === "f" || side === "b") return [n(p.w), n(p.h)];
  if (side === "l" || side === "r") return [n(p.d), n(p.h)];
  return [n(p.w), n(p.d)];
}
/** Resizes a side's pixels to a new size (each new pixel copies the old pixel under its centre). */
export function resampleCells(cells, w1, h1, w2, h2) {
  const out = new Array(w2 * h2);
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++)
    out[y * w2 + x] = cells[Math.floor(((y + 0.5) * h1) / h2) * w1 + Math.floor(((x + 0.5) * w1) / w2)];
  return out;
}

// ---------- invisibility switch ----------
// Games can turn invisibility off (Blitz Arena does, so nobody can hide). Then hidden parts and
// invisible pixels just show the normal body color instead.
let invisOn = true;
export function allowInvisible(v) { invisOn = v !== false; }
export const invisAllowed = () => invisOn;

const HEX = /^#[0-9a-fA-F]{6}$/;
const PX = /^[0-9a-z.~]+$/;
export const isHex = c => typeof c === "string" && HEX.test(c);
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 10) / 10 : d; };
const asList = v => (Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v) : null); // the database can turn arrays into objects

/** Color of one pixel char: a hex color, "~" for invisible, or null for empty. */
export function pxColor(art, ch) {
  if (!ch || ch === ".") return null;
  if (ch === "~") return "~";
  return (art.pal || ITEM_PALETTE)[parseInt(ch, 36)] || null;
}
function cleanPal(p) {
  const l = asList(p);
  if (!l || l.length > MAX_COLORS || !l.every(isHex)) return null;
  return l.map(c => c.toLowerCase());
}
function charsOK(s, n) {
  if (typeof s !== "string" || !PX.test(s)) return false;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (c !== "." && c !== "~" && parseInt(c, 36) >= n) return false; }
  return true;
}

function cleanShape(s, cut) {
  if (!s || !SHAPES.includes(s.t)) return null;
  const out = { t: s.t, x: num(s.x, -100, 300, 50), y: num(s.y, -100, 300, 50), w: num(s.w, 1, 400, 20), h: num(s.h, 1, 400, 20), r: num(s.r, -360, 360, 0), c: isHex(s.c) ? s.c.toLowerCase() : "#ffffff" };
  if (s.t === "rect") out.rd = num(s.rd, 0, 50, 0);
  const o = num(s.o, 0.05, 1, 1);
  if (o < 1) out.o = o;
  if (cut && s.cut) out.cut = 1;
  return out;
}

/** Returns a safe copy of art, or null if it isn't valid. */
export function cleanArt(art, type) {
  const T = ITEM_TYPES[type];
  if (!art || typeof art !== "object" || !T) return null;
  const hasPal = art.pal != null, pal = hasPal ? cleanPal(art.pal) : null;
  if (hasPal && !pal) return null;
  const nColors = (pal || ITEM_PALETTE).length;
  if (art.style === "pixel" && T.pixel) {
    const w = art.w | 0, h = art.h | 0;
    if (w < 1 || h < 1 || w > 32 || h > 32 || typeof art.px !== "string" || art.px.length !== w * h || !charsOK(art.px, nColors)) return null;
    const out = { style: "pixel", w, h, px: T.cut ? art.px : art.px.replace(/~/g, ".") };
    if (pal) out.pal = pal;
    return out;
  }
  if (art.style === "vector" && T.box) {
    const sh = asList(art.shapes);
    if (!sh) return null;
    const shapes = sh.slice(0, MAX_SHAPES).map(s => cleanShape(s, T.cut)).filter(Boolean);
    return shapes.length ? { style: "vector", shapes } : null;
  }
  if (art.style === "voxel" && (type === "hat" || type === "acc")) {
    if (typeof art.vox !== "string" || art.vox.length !== VX * VY * VZ || !charsOK(art.vox, nColors)) return null;
    const vox = art.vox.replace(/~/g, ".");
    if (!/[^.]/.test(vox)) return null;
    const out = { style: "voxel", vox };
    if (pal) out.pal = pal;
    return out;
  }
  if (art.style === "mesh" && (type === "hat" || type === "acc")) return cleanMeshArt(art, HAT_LIMIT);   // points + faces (see meshart.js)
  if (art.style === "tex" && type === "skin") {
    const parts = {}, hide = {};
    let any = false, total = 0;
    for (const part of Object.keys(PAINT_PARTS)) {
      if (art.hide?.[part]) { hide[part] = 1; any = true; }
      const u = art.parts?.[part];
      if (typeof u === "string" && u.length <= TEX_PART_MAX && total + u.length <= TEX_TOTAL_MAX && TEX_URL.test(u)) { parts[part] = u; total += u.length; any = true; }
    }
    if (!any) return null;
    const out = { style: "tex", k: TEX_KS.includes(Number(art.k)) ? Number(art.k) : TEX_K, parts };
    if (Object.keys(hide).length) out.hide = hide;
    return out;
  }
  if (art.style === "paint" && type === "skin") {
    const P = pal || [], p = {}, hide = {};
    const pr = {};
    let any = false;
    for (const part of Object.keys(PAINT_PARTS)) {
      const src = art.p?.[part];
      if (art.hide?.[part]) { hide[part] = 1; any = true; }
      const res = partRes(art, part);
      if (res !== DEFAULT_RES) pr[part] = res;
      if (!src || typeof src !== "object") continue;
      const o = {};
      for (const side of SIDES) {
        const s = src[side], [w, h] = sideSize(part, side, res);
        if (typeof s === "string" && s.length === w * h && charsOK(s, P.length) && /[^.]/.test(s)) { o[side] = s; any = true; }
      }
      if (Object.keys(o).length) p[part] = o;
    }
    if (!any) return null;
    const out = { style: "paint", pal: P, p };
    if (Object.keys(pr).length) out.pr = pr;
    if (Object.keys(hide).length) out.hide = hide;
    return out;
  }
  return null;
}

const LEGACY = { hat: [12, 8], face: [8, 8], shirt: [8, 8] };
/** Art for an item or equipped item, including items made with the first (pixel-only) version. */
export function itemArt(it, type) {
  if (!it) return null;
  const a = cleanArt(it.art, type);
  if (a) return a;
  if (typeof it.px === "string" && LEGACY[type]) return cleanArt({ style: "pixel", w: LEGACY[type][0], h: LEGACY[type][1], px: it.px }, type);
  return null;
}

/** The data copied onto an avatar when an item is worn. */
export function cleanEquip(it, type) {
  if (!it || typeof it !== "object") return null;
  const out = { id: String(it.id || "").slice(0, 40) };
  const art = itemArt(it, type);
  if (type === "shirt") {
    const back = cleanArt(it.back, "shirt");
    const base = isHex(it.base) ? it.base.toLowerCase() : null;
    if (!art && !back && !base) return null;
    if (art) out.art = art;
    if (back) out.back = back;
    if (base) out.base = base;
    out.sleeves = ["short", "long"].includes(it.sleeves) ? it.sleeves : "none";
    return out;
  }
  if (!art) return null;
  out.art = art;
  return out;
}

/** True if the art has invisible pixels or shapes. */
export function hasCut(art) {
  if (!art) return false;
  if (art.style === "pixel") return art.px.includes("~");
  if (art.style === "vector") return art.shapes.some(s => s.cut);
  return false;
}

// ---------- vector shapes ----------
function starPoints(w, h) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1;
    pts.push([Math.cos(a) * r * w / 2, Math.sin(a) * r * h / 2 + h * 0.06]);
  }
  return pts;
}
function heartPoints(w, h) {
  const pts = [];
  for (let i = 0; i < 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push([(x / 32) * w, (-(y + 2.5) / 29.5) * h]); // the curve is about 32 wide and 29.5 tall
  }
  return pts;
}
/** Outline of a shape (centred on 0,0) as points, or null for rect / ellipse. */
export function shapePoints(s) {
  const { w, h } = s;
  if (s.t === "tri") return [[0, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
  if (s.t === "star") return starPoints(w, h);
  if (s.t === "heart") return heartPoints(w, h);
  if (s.t === "diamond") return [[0, -h / 2], [w / 2, 0], [0, h / 2], [-w / 2, 0]];
  if (s.t === "hex") return [[-w / 4, -h / 2], [w / 4, -h / 2], [w / 2, 0], [w / 4, h / 2], [-w / 4, h / 2], [-w / 2, 0]];
  if (s.t === "plus") {
    const a = w / 6, b = h / 6;
    return [[-a, -h / 2], [a, -h / 2], [a, -b], [w / 2, -b], [w / 2, b], [a, b], [a, h / 2], [-a, h / 2], [-a, b], [-w / 2, b], [-w / 2, -b], [-a, -b]];
  }
  return null;
}
/** SVG for one shape. fill overrides its color (the editor uses it to show invisible shapes). */
export function shapeSVG(s, extra = "", fill = null) {
  const tr = `transform="translate(${s.x} ${s.y}) rotate(${s.r})" fill="${fill || s.c}" ${s.o != null && s.o < 1 ? `fill-opacity="${s.o}"` : ""} ${extra}`;
  if (s.t === "rect") return `<rect ${tr} x="${-s.w / 2}" y="${-s.h / 2}" width="${s.w}" height="${s.h}" rx="${((s.rd || 0) / 100) * Math.min(s.w, s.h)}"/>`;
  if (s.t === "ellipse") return `<ellipse ${tr} rx="${s.w / 2}" ry="${s.h / 2}"/>`;
  return `<polygon ${tr} points="${shapePoints(s).map(p => p.map(n => n.toFixed(1)).join(",")).join(" ")}"/>`;
}
function shapePath(ctx, s) {
  ctx.beginPath();
  if (s.t === "rect") ctx.roundRect(-s.w / 2, -s.h / 2, s.w, s.h, ((s.rd || 0) / 100) * Math.min(s.w, s.h));
  else if (s.t === "ellipse") ctx.ellipse(0, 0, s.w / 2, s.h / 2, 0, 0, Math.PI * 2);
  else { shapePoints(s).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
}
function drawShape(ctx, s, color) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate((s.r * Math.PI) / 180);
  ctx.fillStyle = color || s.c;
  ctx.globalAlpha = s.o != null ? s.o : 1;
  shapePath(ctx, s);
  ctx.fill();
  ctx.restore();
}

// ---------- 2D drawing ----------
const canvasCache = new Map(), urlCache = new Map(), cutCache = new Map();
const keyOf = (art, type) => type + JSON.stringify(art);
function trimCache(m) { if (m.size > 300) m.delete(m.keys().next().value); }

/** Front-view canvas of the art (transparent background, invisible parts left clear). */
const objCache = new WeakMap();
export function artCanvas(art, type) {
  const hit = objCache.get(art);
  if (hit && hit.type === type) return hit.c;
  const k = keyOf(art, type);
  if (canvasCache.has(k)) { objCache.set(art, { type, c: canvasCache.get(k) }); return canvasCache.get(k); }
  const c = document.createElement("canvas");
  const x = c.getContext("2d");
  if (art.style === "pixel") {
    const scale = Math.max(1, Math.ceil(144 / Math.max(art.w, art.h)));
    c.width = art.w * scale; c.height = art.h * scale;
    for (let i = 0; i < art.w * art.h; i++) {
      const col = pxColor(art, art.px[i]);
      if (!col || col === "~") continue;
      x.fillStyle = col;
      x.fillRect((i % art.w) * scale, Math.floor(i / art.w) * scale, scale, scale);
    }
  } else if (art.style === "vector") {
    const [bw, bh] = ITEM_TYPES[type].box, scale = 3;
    c.width = bw * scale; c.height = bh * scale;
    x.scale(scale, scale);
    for (const s of art.shapes) {
      // an invisible shape rubs out whatever is under it
      x.globalCompositeOperation = s.cut ? "destination-out" : "source-over";
      drawShape(x, s, s.cut ? "#000" : null);
    }
  } else if (art.style === "voxel") {
    const scale = 12;
    c.width = VX * scale; c.height = VY * scale;
    for (let gx = 0; gx < VX; gx++) for (let gy = 0; gy < VY; gy++) {
      const front = type === "hat" && gy <= HEAD_VOX.y1 && gx >= HEAD_VOX.x0 && gx <= HEAD_VOX.x1;   // (a hat: the head hides what's behind it)
      for (let gz = VZ - 1; gz >= (front ? HEAD_VOX.z1 + 1 : 0); gz--) {
        const col = pxColor(art, art.vox[voxIndex(gx, gy, gz)]);
        if (!col) continue;
        x.fillStyle = col;
        x.fillRect(gx * scale, (VY - 1 - gy) * scale, scale, scale);
        const shade = (VZ - 1 - gz) / (VZ - 1); // further back = darker
        if (shade > 0) { x.fillStyle = `rgba(0,0,0,${(shade * 0.35).toFixed(2)})`; x.fillRect(gx * scale, (VY - 1 - gy) * scale, scale, scale); }
        break;
      }
    }
  }
  else if (art.style === "mesh") {
    // a picture of the mesh from the front, hiding whatever is behind the head (see meshCanvas in meshart.js)
    const m = decodeMesh(art, HAT_LIMIT);
    const pic = m ? meshCanvas(m, 192, 192, MESH_VIEW, type === "hat" ? (x, y, z) => x > -0.5 && x < 0.5 && y < 0 && z < 0.5 : () => false) : null;
    c.width = c.height = 192;
    if (pic) x.drawImage(pic, 0, 0);
  }
  canvasCache.set(k, c); trimCache(canvasCache);
  objCache.set(art, { type, c });
  return c;
}
// the part of a Mesh hat the 2D picture shows (head units, same box as a 3D Blocks hat)
const MESH_VIEW = { x0: -0.75, x1: 0.75, y0: -0.5, y1: 1.0 };
/** Canvas the same size as artCanvas that is solid wherever the art is invisible, or null if nothing is. */
export function cutCanvas(art, type) {
  if (!hasCut(art)) return null;
  const k = keyOf(art, type);
  if (cutCache.has(k)) return cutCache.get(k);
  const src = artCanvas(art, type);
  const c = document.createElement("canvas"); c.width = src.width; c.height = src.height;
  const x = c.getContext("2d");
  if (art.style === "pixel") {
    const s = c.width / art.w;
    x.fillStyle = "#000";
    for (let i = 0; i < art.px.length; i++) if (art.px[i] === "~") x.fillRect((i % art.w) * s, Math.floor(i / art.w) * s, s, s);
  } else {
    x.scale(3, 3);
    for (const s of art.shapes) {
      // invisible shapes add to the hole, normal shapes on top of them fill it back in
      x.globalCompositeOperation = s.cut ? "source-over" : "destination-out";
      drawShape(x, { ...s, o: s.cut ? 1 : s.o }, "#000");
    }
  }
  cutCache.set(k, c); trimCache(cutCache);
  return c;
}
export function artURL(art, type) {
  const k = keyOf(art, type);
  if (!urlCache.has(k)) { urlCache.set(k, artCanvas(art, type).toDataURL()); trimCache(urlCache); }
  return urlCache.get(k);
}
/** SVG fragment drawing the art into the box (x, y, w, h). */
export function artSVG(art, type, x, y, w, h) {
  if (!art) return "";
  const smooth = art.style === "vector" || art.style === "mesh";
  if (art.style === "vector" && !hasCut(art)) {
    const [bw, bh] = ITEM_TYPES[type].box;
    return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${bw} ${bh}" preserveAspectRatio="none" overflow="hidden">${art.shapes.map(s => shapeSVG(s)).join("")}</svg>`;
  }
  return `<image href="${artURL(art, type)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" style="image-rendering:${smooth ? "auto" : "pixelated;image-rendering:crisp-edges"}"/>`;
}
/** Draw the art on a 2D canvas inside (x, y, w, h). */
export function drawArt(ctx, art, type, x, y, w, h) {
  if (!art) return;
  ctx.save();
  ctx.imageSmoothingEnabled = art.style === "vector" || art.style === "mesh";
  ctx.drawImage(artCanvas(art, type), x, y, w, h);
  ctx.restore();
}
/** Where a hat goes in 2D, given the head square (hx, hy, size hs). */
export function hatBox(art, hx, hy, hs) {
  if (art.style === "voxel" || art.style === "mesh") return { x: hx - hs * 0.25, y: hy - hs, w: hs * 1.5, h: hs * 1.5 };
  return { x: hx - hs * 0.25, y: hy - hs * 0.75, w: hs * 1.5, h: hs };
}

// ---------- 3D ----------
export const voxIndex = (x, y, z) => (y * VZ + z) * VX + x;

/**
 * Boxes that make a hat in 3D, measured in "head units" (head = 1 x 1 x 1),
 * with (0,0,0) at the centre of the top of the head. Front of the face is +z.
 */
export function hatBoxes(art, free = false) {   // free = an accessory: no head in the middle, so keep every block
  const out = [];
  if (art.style === "mesh") return out;   // Mesh hats are built from their faces instead (buildHat in avatar3d.js)
  if (art.style === "voxel") {
    const s = 1 / 8;
    for (let y = 0; y < VY; y++) for (let z = 0; z < VZ; z++) for (let x = 0; x < VX; x++) {
      const col = pxColor(art, art.vox[voxIndex(x, y, z)]);
      if (!col || col === "~" || (!free && inHead(x, y, z))) continue;
      out.push({ x: -0.75 + (x + 0.5) * s, y: -0.5 + (y + 0.5) * s, z: -0.75 + (z + 0.5) * s, sx: s, sy: s, sz: s, color: col });
    }
    return out;
  }
  // pixel and vector hats are turned into a solid shape the depth of the head
  let w, h, get;
  if (art.style === "pixel") { w = art.w; h = art.h; get = i => { const c = pxColor(art, art.px[i]); return c === "~" ? null : c; }; }
  else {
    w = 36; h = 24;
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d");
    x.drawImage(artCanvas(art, "hat"), 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    get = i => d[i * 4 + 3] > 110 ? `rgb(${d[i * 4]},${d[i * 4 + 1]},${d[i * 4 + 2]})` : null;
  }
  const sx = 1.5 / w, sy = 1 / h;
  for (let i = 0; i < w * h; i++) {
    const col = get(i);
    if (!col) continue;
    const cx = i % w, cy = Math.floor(i / w);
    out.push({ x: -0.75 + (cx + 0.5) * sx, y: 0.75 - (cy + 0.5) * sy, z: 0, sx, sy, sz: 1.12, color: col });
  }
  return out;
}

/** Canvas for a shirt panel: base color with the art on top. */
export function shirtPanel(shirt, side, torsoColor) {
  const c = document.createElement("canvas");
  c.width = 192; c.height = 184;
  const x = c.getContext("2d");
  x.fillStyle = shirt.base || torsoColor;
  x.fillRect(0, 0, c.width, c.height);
  const art = side === "back" ? shirt.back : shirt.art;
  if (art) drawArt(x, art, "shirt", 0, 0, c.width, c.height);
  return c;
}

// ---------- switching styles: pixel <-> vector <-> 3D blocks ----------
const toHex = (r, g, b) => "#" + [r, g, b].map(v => v.toString(16).padStart(2, "0")).join("");
const rgbOf = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** Keeps at most 36 colors: rarer colors turn into the closest common one. */
function limitColors(cells) {
  const count = new Map();
  for (const c of cells) if (c !== "." && c !== "~") count.set(c, (count.get(c) || 0) + 1);
  if (count.size <= MAX_COLORS) return cells;
  const keep = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, MAX_COLORS).map(e => e[0]);
  const keepSet = new Set(keep), keepRGB = keep.map(rgbOf), near = new Map();
  return cells.map(c => {
    if (c === "." || c === "~" || keepSet.has(c)) return c;
    if (!near.has(c)) {
      const [r, g, b] = rgbOf(c);
      let best = 0, bd = Infinity;
      keepRGB.forEach(([r2, g2, b2], i) => { const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2; if (d < bd) { bd = d; best = i; } });
      near.set(c, keep[best]);
    }
    return near.get(c);
  });
}
// where a pixel of a pixel/vector hat lands in the voxel grid (see hatBoxes)
const hatPxToVox = (cx, cy, w, h) => [Math.floor(((cx + 0.5) * 1.5) / w * 8), Math.floor((0.5 + 0.75 - (cy + 0.5) / h) * 8)];

/** The art as a grid of colors at the item's pixel size: { w, h, cells } where a cell is "#rrggbb", "." (empty) or "~" (invisible). */
export function artGrid(art, type) {
  const [w, h] = ITEM_TYPES[type].pixel;
  let cells = new Array(w * h).fill(".");
  if (!art) return { w, h, cells };
  if (art.style === "pixel") {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = Math.floor((x * art.w) / w), sy = Math.floor((y * art.h) / h);
      cells[y * w + x] = pxColor(art, art.px[sy * art.w + sx]) || ".";
    }
  } else if (art.style === "vector") {
    const src = artCanvas(art, type), cut = cutCanvas(art, type);
    const d = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
    const dc = cut ? cut.getContext("2d").getImageData(0, 0, cut.width, cut.height).data : null;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (Math.floor(((y + 0.5) * src.height) / h) * src.width + Math.floor(((x + 0.5) * src.width) / w)) * 4;
      if (dc && dc[i + 3] > 127) cells[y * w + x] = "~";
      else if (d[i + 3] > 127) cells[y * w + x] = toHex(d[i], d[i + 1], d[i + 2]);
    }
  } else if (art.style === "mesh") {
    // sample the front picture: pixel (x, y) of the grid covers the same spot as in hatBoxes / hatPxToVox
    const src = artCanvas(art, "hat"), d = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const hx = -0.75 + ((x + 0.5) * 1.5) / w, hy = 0.75 - (y + 0.5) / h;
      const px = Math.min(src.width - 1, Math.floor(((hx - MESH_VIEW.x0) / 1.5) * src.width)), py = Math.min(src.height - 1, Math.floor(((MESH_VIEW.y1 - hy) / 1.5) * src.height));
      const i = (py * src.width + px) * 4;
      if (d[i + 3] > 127) cells[y * w + x] = toHex(d[i], d[i + 1], d[i + 2]);
    }
  } else if (art.style === "voxel") {
    // look at the hat from the front: each pixel shows the first block it hits
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [vx, vy] = hatPxToVox(x, y, w, h);
      if (vx < 0 || vy < 0 || vx >= VX || vy >= VY) continue;
      for (let vz = VZ - 1; vz >= 0; vz--) {
        const c = pxColor(art, art.vox[voxIndex(vx, vy, vz)]);
        if (c) { cells[y * w + x] = c; break; }
      }
    }
  }
  cells = limitColors(cells);
  return { w, h, cells };
}

/** Turns a list of colors into { pal, chars } for saving. */
export function packColors(cells) {
  const pal = [], idx = new Map();
  let chars = "";
  for (const c of cells) {
    if (c === "." || c === "~") { chars += c; continue; }
    if (!idx.has(c)) { idx.set(c, pal.length); pal.push(c); }
    chars += idx.get(c).toString(36);
  }
  return { pal, chars };
}

/** Builds art in a style from a color grid (from artGrid). */
export function gridToArt(grid, style, type) {
  const { w, h } = grid, cells = limitColors(grid.cells);
  if (!cells.some(c => c !== ".")) return null;
  if (style === "pixel") {
    const { pal, chars } = packColors(cells);
    return cleanArt({ style: "pixel", w, h, pal, px: chars }, type);
  }
  if (style === "vector") {
    // join same-colored pixels into as few rectangles as possible
    const [bw, bh] = ITEM_TYPES[type].box, sx = bw / w, sy = bh / h;
    const used = new Array(w * h).fill(false), shapes = [];
    const r1 = v => Math.round(v * 10) / 10;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = cells[y * w + x];
      if (c === "." || used[y * w + x]) continue;
      let ww = 1;
      while (x + ww < w && cells[y * w + x + ww] === c && !used[y * w + x + ww]) ww++;
      let hh = 1;
      grow: while (y + hh < h) {
        for (let k = 0; k < ww; k++) if (cells[(y + hh) * w + x + k] !== c || used[(y + hh) * w + x + k]) break grow;
        hh++;
      }
      for (let j = 0; j < hh; j++) for (let k = 0; k < ww; k++) used[(y + j) * w + x + k] = true;
      const s = { t: "rect", x: r1((x + ww / 2) * sx), y: r1((y + hh / 2) * sy), w: r1(ww * sx + 0.4), h: r1(hh * sy + 0.4), r: 0, c: c === "~" ? "#ffffff" : c, rd: 0 };
      if (c === "~") s.cut = 1;
      shapes.push(s);
    }
    shapes.sort((a, b) => (b.cut || 0) - (a.cut || 0)); // holes first, so colors drawn after them keep crisp edges
    return cleanArt({ style: "vector", shapes: shapes.slice(0, MAX_SHAPES) }, type);
  }
  if (style === "voxel" && type === "hat") {
    // stand the picture up as a solid slab, the same depth a pixel hat has in 3D
    const colors = new Array(VX * VY * VZ).fill(".");
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = cells[y * w + x];
      if (c === "." || c === "~") continue;
      const [vx, vy] = hatPxToVox(x, y, w, h);
      if (vx < 0 || vy < 0 || vx >= VX || vy >= VY) continue;
      for (let vz = 1; vz <= 10; vz++) if (!inHead(vx, vy, vz)) colors[voxIndex(vx, vy, vz)] = c;
    }
    const { pal, chars } = packColors(colors);
    if (!pal.length) return null;
    return cleanArt({ style: "voxel", pal, vox: chars }, type);
  }
  return null;
}

/** The same art in another style (pixel, vector or voxel). */
export function convertArt(art, type, style) {
  if (!art || art.style === style) return art || null;
  // an accessory: 3D Blocks -> 3D Mesh builds the mesh out of its blocks (there's no flat drawing to go through)
  if (type === "acc") { if (style !== "mesh" || art.style !== "voxel") return null; const m = meshFromBoxes(hatBoxes(art, true), HAT_LIMIT); return m ? cleanArt(encodeMesh(m), type) : null; }
  if (!ITEM_TYPES[type]?.styles.includes(style) || !ITEM_TYPES[type].pixel) return null;
  if (style === "mesh") {
    // build it out of boxes: the same boxes a 3D hat of this art is made of
    const m = meshFromBoxes(hatBoxes(art), HAT_LIMIT);
    return m ? cleanArt(encodeMesh(m), type) : null;
  }
  return gridToArt(artGrid(art, type), style, type);
}

// ---------- copy checking ----------
// A fingerprint of how an item looks. Two items with the same fingerprint look exactly the same,
// even if their colors are stored in a different order.
function hash(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36);
}
const expand = (art, s) => Array.from(s, ch => pxColor(art, ch) || ".").join(",");
function artText(art) {
  if (!art) return "-";
  if (art.style === "pixel") return `p${art.w}x${art.h}:${expand(art, art.px)}`;
  if (art.style === "voxel") return "x:" + expand(art, art.vox);
  if (art.style === "vector") return "v:" + JSON.stringify(art.shapes);
  if (art.style === "mesh") return `m:${art.s ? 1 : 0}:${art.pal.join(",")}:${art.v}:${art.f}`;
  if (art.style === "tex") return "t:" + art.k + Object.keys(PAINT_PARTS).map(part => (art.hide?.[part] ? "H" : "") + (art.parts[part] || "")).join("|");
  if (art.style === "paint") {
    return "s:" + Object.keys(PAINT_PARTS).map(part => partRes(art, part) + (art.hide?.[part] ? "H" : "") + SIDES.map(side => expand(art, art.p[part]?.[side] || "")).join("/")).join("|");
  }
  return "?";
}
/** Fingerprint of an item (or the item data you'd wear). */
export function itemPrint(it, type) {
  const eq = cleanEquip(it, type);
  if (!eq) return null;
  let t = type + "|" + artText(eq.art);
  if (type === "shirt") t += `|${artText(eq.back)}|${eq.base || ""}|${eq.sleeves}`;
  return hash(t);
}

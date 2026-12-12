// Mesh art: 3D models made of points (vertices) and the faces between them, like Blender but simpler.
// Used by Mesh hats in the Marketplace and by "Mesh art" models in Studio (see meshedit.js for the editor).
//
// How a mesh is kept while you edit it:
//   { V: [[x, y, z], ...],                  every point (vertex)
//     F: [{ v: [a, b, c] or [a, b, c, d], c: colorIndex }, ...],   every face: 3 or 4 points, in order
//     pal: ["#rrggbb", ...],                the colors faces can use
//     smooth: true/false }                  smooth shading (round look) or flat (sharp edges)
// Faces list their points counter-clockwise when you look at the outside of the face (that's how
// the computer knows which side is "out", for lighting).
//
// How it's saved (small, so it fits in the database):
//   { style: "mesh", v: "...", f: "...", pal: [...], s: 1 }
//   v = every x, y, z times 1000 as 16-bit whole numbers, written as base64 text (2 bytes each)
//   f = every face as 5 numbers (a, b, c, d, color; d = 65535 for a triangle), base64 text too
// This file has no three.js in it on purpose (except meshGeometry, which is handed THREE), so the
// 2D pictures of mesh hats can be drawn on pages that never load 3D.

export const Q = 1000;            // saved precision: 1/1000 of a unit
export const NO_D = 65535;        // "no 4th point" (the face is a triangle)
export const HAT_LIMIT = { v: 1200, f: 2400 };
export const MODEL_LIMIT = { v: 4000, f: 8000 };
// where a hat may go, in head units (head = 1 x 1 x 1, 0,0,0 = middle of the top of the head, +z = face)
export const HAT_BOUNDS = { x0: -0.75, x1: 0.75, y0: -0.5, y1: 1.0, z0: -0.75, z1: 0.75 };
export const MODEL_BOUNDS = { x0: -12, x1: 12, y0: -12, y1: 12, z0: -12, z1: 12 };
const HEX = /^#[0-9a-f]{6}$/i;

// ---------- saving & loading ----------
function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(str) {
  const s = atob(str), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** Editing mesh -> saved art object. */
export function encodeMesh(m) {
  const v = new DataView(new ArrayBuffer(m.V.length * 6));
  m.V.forEach((p, i) => { for (let k = 0; k < 3; k++) v.setInt16(i * 6 + k * 2, Math.max(-32767, Math.min(32767, Math.round(p[k] * Q))), true); });
  const f = new DataView(new ArrayBuffer(m.F.length * 10));
  m.F.forEach((face, i) => {
    for (let k = 0; k < 4; k++) f.setUint16(i * 10 + k * 2, face.v[k] ?? NO_D, true);
    f.setUint16(i * 10 + 8, face.c | 0, true);
  });
  return { style: "mesh", v: toB64(new Uint8Array(v.buffer)), f: toB64(new Uint8Array(f.buffer)), pal: m.pal.slice(), s: m.smooth ? 1 : 0 };
}

/**
 * Saved art -> editing mesh, checking everything on the way (art from the database could be anything).
 * Returns null if it's broken or too big.
 */
export function decodeMesh(art, limit = MODEL_LIMIT) {
  try {
    if (!art || typeof art.v !== "string" || typeof art.f !== "string" || !Array.isArray(art.pal)) return null;
    if (art.v.length > limit.v * 8 + 8 || art.f.length > limit.f * 14 + 8) return null;
    const pal = art.pal.slice(0, 36).map(String);
    if (!pal.length || !pal.every(c => HEX.test(c))) return null;
    const vb = fromB64(art.v), fb = fromB64(art.f);
    if (vb.length % 6 || fb.length % 10) return null;
    const nv = vb.length / 6, nf = fb.length / 10;
    if (!nv || !nf || nv > limit.v || nf > limit.f) return null;
    const dv = new DataView(vb.buffer), df = new DataView(fb.buffer);
    const V = [];
    for (let i = 0; i < nv; i++) V.push([dv.getInt16(i * 6, true) / Q, dv.getInt16(i * 6 + 2, true) / Q, dv.getInt16(i * 6 + 4, true) / Q]);
    const F = [];
    for (let i = 0; i < nf; i++) {
      const ids = [0, 1, 2, 3].map(k => df.getUint16(i * 10 + k * 2, true));
      const c = df.getUint16(i * 10 + 8, true);
      const v = ids[3] === NO_D ? ids.slice(0, 3) : ids;
      if (v.some(x => x >= nv) || new Set(v).size !== v.length || c >= pal.length) return null;
      F.push({ v, c });
    }
    return { V, F, pal, smooth: !!art.s };
  } catch { return null; }
}

/** Checks saved mesh art and gives back a clean copy (or null). */
export function cleanMeshArt(art, limit = HAT_LIMIT) {
  const m = decodeMesh(art, limit);
  return m ? encodeMesh(m) : null;
}

// ---------- helpers ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Every face as triangles: [a, b, c, faceIndex]. A 4-point face is split into two. */
export function triangles(m) {
  const out = [];
  m.F.forEach((f, i) => {
    out.push([f.v[0], f.v[1], f.v[2], i]);
    if (f.v.length === 4) out.push([f.v[0], f.v[2], f.v[3], i]);
  });
  return out;
}
/** The direction a face points (its normal). */
export function faceNormal(m, f) {
  const [a, b, c] = f.v.map(i => m.V[i]);
  let n = cross(sub(b, a), sub(c, a));
  if (f.v.length === 4) n = n.map((x, k) => x + cross(sub(c, a), sub(m.V[f.v[3]], a))[k]);
  return norm(n);
}
/** Smallest box around all the points. */
export function meshBounds(m) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of m.V) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  return m.V.length ? { lo, hi } : { lo: [0, 0, 0], hi: [0, 0, 0] };
}

// ---------- 3D (three.js) ----------
/**
 * A three.js geometry for a mesh, with a color on every face (vertexColors).
 * Flat: every triangle gets its own corners, so edges look sharp.
 * Smooth: each corner's normal is the average of the faces around that point, so curves look round.
 * userData.faceOf[t] tells you which face triangle t came from (for clicking).
 */
export function meshGeometry(THREE, m) {
  const tris = triangles(m);
  const pos = new Float32Array(tris.length * 9), col = new Float32Array(tris.length * 9), nrm = new Float32Array(tris.length * 9);
  const c = new THREE.Color(), pc = m.pal.map(h => new THREE.Color(h));
  let vn = null;
  if (m.smooth) {
    vn = m.V.map(() => [0, 0, 0]);
    for (const [a, b, d] of tris) {
      const n = cross(sub(m.V[b], m.V[a]), sub(m.V[d], m.V[a]));  // longer for bigger triangles: big faces count more
      for (const i of [a, b, d]) for (let k = 0; k < 3; k++) vn[i][k] += n[k];
    }
    vn = vn.map(norm);
  }
  tris.forEach(([a, b, d, fi], t) => {
    const fc = pc[m.F[fi].c] || c.set("#ffffff");
    const fn = vn ? null : norm(cross(sub(m.V[b], m.V[a]), sub(m.V[d], m.V[a])));
    [a, b, d].forEach((vi, k) => {
      const o = t * 9 + k * 3;
      pos[o] = m.V[vi][0]; pos[o + 1] = m.V[vi][1]; pos[o + 2] = m.V[vi][2];
      col[o] = fc.r; col[o + 1] = fc.g; col[o + 2] = fc.b;
      const n = vn ? vn[vi] : fn;
      nrm[o] = n[0]; nrm[o + 1] = n[1]; nrm[o + 2] = n[2];
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.userData.faceOf = tris.map(t => t[3]);
  return g;
}
/** A ready-to-show three.js mesh (both sides drawn, so open shapes like a plane still show). */
export function meshObject(THREE, m) {
  const mesh = new THREE.Mesh(meshGeometry(THREE, m), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// ---------- 2D picture (no three.js) ----------
/**
 * Draws the mesh seen from the front onto a canvas, with simple lighting.
 * It's a tiny "software renderer": for every triangle, every pixel inside it is coloured if it's
 * closer to you than what's already there (a depth buffer, the same trick graphics cards use).
 * view = { x0, x1, y0, y1 } is the part of the world the canvas shows. hide(x, y, z) can hide
 * points (used to hide whatever is behind the avatar's head).
 */
export function meshCanvas(m, w, h, view, hide) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(w, h), px = img.data;
  const depth = new Float32Array(w * h).fill(-Infinity);
  const sx = x => ((x - view.x0) / (view.x1 - view.x0)) * w, sy = y => ((view.y1 - y) / (view.y1 - view.y0)) * h;
  const light = norm([0.35, 0.65, 0.75]);
  const rgb = m.pal.map(hx => [1, 3, 5].map(i => parseInt(hx.slice(i, i + 2), 16)));
  for (const [a, b, c, fi] of triangles(m)) {
    const A = m.V[a], B = m.V[b], C = m.V[c];
    const n = norm(cross(sub(B, A), sub(C, A)));
    const facing = n[2] < 0 ? n.map(x => -x) : n;           // both sides are drawn
    const k = 0.5 + 0.5 * Math.max(0, facing[0] * light[0] + facing[1] * light[1] + facing[2] * light[2]);
    const [r, g, bl] = rgb[m.F[fi].c] || [255, 255, 255];
    const P = [[sx(A[0]), sy(A[1]), A[2]], [sx(B[0]), sy(B[1]), B[2]], [sx(C[0]), sy(C[1]), C[2]]];
    const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    const minX = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))), maxX = Math.min(w - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
    const minY = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))), maxY = Math.min(h - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
    for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
      const qx = x + 0.5, qy = y + 0.5;
      // barycentric weights: how much of each corner this pixel is
      const w0 = ((P[1][0] - qx) * (P[2][1] - qy) - (P[2][0] - qx) * (P[1][1] - qy)) / area;
      const w1 = ((P[2][0] - qx) * (P[0][1] - qy) - (P[0][0] - qx) * (P[2][1] - qy)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < -1e-6 || w1 < -1e-6 || w2 < -1e-6) continue;
      const z = w0 * P[0][2] + w1 * P[1][2] + w2 * P[2][2], i = y * w + x;
      if (z <= depth[i]) continue;
      if (hide && hide(view.x0 + (qx / w) * (view.x1 - view.x0), view.y1 - (qy / h) * (view.y1 - view.y0), z)) continue;
      depth[i] = z;
      px[i * 4] = r * k; px[i * 4 + 1] = g * k; px[i * 4 + 2] = bl * k; px[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// ---------- starting shapes ----------
// Each returns { V, F } around (0, 0, 0), about 1 unit big, every face using color c.
const quad = (a, b, c2, d, c) => ({ v: [a, b, c2, d], c });
export const SHAPES3D = {
  cube(c) {
    const V = [], F = [];
    for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) for (const x of [-0.5, 0.5]) V.push([x, y, z]);
    // corners: index = y*4 + z*2 + x
    F.push(quad(0, 1, 3, 2, c), quad(4, 6, 7, 5, c), quad(0, 4, 5, 1, c), quad(2, 3, 7, 6, c), quad(0, 2, 6, 4, c), quad(1, 5, 7, 3, c));
    return { V, F };
  },
  sphere(c, seg = 16, rings = 10) {
    const V = [[0, 0.5, 0]], F = [];
    for (let r = 1; r < rings; r++) {
      const t = (r / rings) * Math.PI;
      for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2; V.push([Math.sin(t) * Math.cos(a) * 0.5, Math.cos(t) * 0.5, -Math.sin(t) * Math.sin(a) * 0.5]); }
    }
    V.push([0, -0.5, 0]);
    const ring = (r, s) => 1 + (r - 1) * seg + (s % seg), bottom = V.length - 1;
    for (let s = 0; s < seg; s++) F.push({ v: [0, ring(1, s), ring(1, s + 1)], c });
    for (let r = 1; r < rings - 1; r++) for (let s = 0; s < seg; s++) F.push(quad(ring(r, s), ring(r + 1, s), ring(r + 1, s + 1), ring(r, s + 1), c));
    for (let s = 0; s < seg; s++) F.push({ v: [ring(rings - 1, s), bottom, ring(rings - 1, s + 1)], c });
    return { V, F };
  },
  cylinder(c, seg = 16, top = 0.5) {
    const V = [], F = [];
    for (const y of [-0.5, 0.5]) for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2, r = y > 0 ? top : 0.5; V.push([Math.cos(a) * r, y, -Math.sin(a) * r]); }
    const lo = s => s % seg, hi = s => seg + (s % seg);
    V.push([0, -0.5, 0], [0, 0.5, 0]);
    const cb = V.length - 2, ct = V.length - 1;
    for (let s = 0; s < seg; s++) {
      F.push(quad(lo(s), lo(s + 1), hi(s + 1), hi(s), c));
      F.push({ v: [ct, hi(s), hi(s + 1)], c }, { v: [cb, lo(s + 1), lo(s)], c });
    }
    return { V, F };
  },
  cone(c, seg = 16) {
    const V = [], F = [];
    for (let s = 0; s < seg; s++) { const a = (s / seg) * Math.PI * 2; V.push([Math.cos(a) * 0.5, -0.5, -Math.sin(a) * 0.5]); }
    V.push([0, 0.5, 0], [0, -0.5, 0]);
    const tip = seg, cb = seg + 1;
    for (let s = 0; s < seg; s++) F.push({ v: [s, (s + 1) % seg, tip], c }, { v: [cb, (s + 1) % seg, s], c });
    return { V, F };
  },
  wedge(c) {
    // a ramp: full height at the back, sloping down to the front
    const V = [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]];
    const F = [quad(0, 1, 3, 2, c), quad(2, 3, 5, 4, c), quad(0, 4, 5, 1, c), { v: [0, 2, 4], c }, { v: [1, 5, 3], c }];
    return { V, F };
  },
  plane(c, n = 4) {
    const V = [], F = [];
    for (let z = 0; z <= n; z++) for (let x = 0; x <= n; x++) V.push([x / n - 0.5, 0, z / n - 0.5]);
    const at = (x, z) => z * (n + 1) + x;
    for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) F.push(quad(at(x, z), at(x, z + 1), at(x + 1, z + 1), at(x + 1, z), c));
    return { V, F };
  },
  torus(c, seg = 20, tube = 8, r1 = 0.36, r2 = 0.14) {
    const V = [], F = [];
    for (let s = 0; s < seg; s++) for (let t = 0; t < tube; t++) {
      const a = (s / seg) * Math.PI * 2, b = (t / tube) * Math.PI * 2, r = r1 + Math.cos(b) * r2;
      V.push([Math.cos(a) * r, Math.sin(b) * r2, -Math.sin(a) * r]);
    }
    const at = (s, t) => (s % seg) * tube + (t % tube);
    for (let s = 0; s < seg; s++) for (let t = 0; t < tube; t++) F.push(quad(at(s, t), at(s + 1, t), at(s + 1, t + 1), at(s, t + 1), c));
    return { V, F };
  },
};
export const SHAPE3D_LABEL = { cube: "Cube", sphere: "Ball", cylinder: "Cylinder", cone: "Cone", wedge: "Wedge", plane: "Flat sheet", torus: "Ring" };

/**
 * Builds a mesh out of boxes (used to turn a pixel / vector / 3D-blocks hat into a Mesh hat).
 * Boxes next to each other in a row with the same color are joined into one long box first.
 */
export function meshFromBoxes(boxes, limit = HAT_LIMIT) {
  const key = b => [b.y.toFixed(4), b.z.toFixed(4), b.sy.toFixed(4), b.sz.toFixed(4), b.color].join("|");
  const rows = new Map();
  for (const b of boxes) { const k = key(b); if (!rows.has(k)) rows.set(k, []); rows.get(k).push(b); }
  const merged = [];
  for (const list of rows.values()) {
    list.sort((a, b) => a.x - b.x);
    let cur = null;
    for (const b of list) {
      if (cur && Math.abs(cur.x + cur.sx / 2 - (b.x - b.sx / 2)) < 1e-4) { const x0 = cur.x - cur.sx / 2, x1 = b.x + b.sx / 2; cur.x = (x0 + x1) / 2; cur.sx = x1 - x0; }
      else { cur = { ...b }; merged.push(cur); }
    }
  }
  const toHex = c => { if (HEX.test(c)) return c.toLowerCase(); const m = /rgb\((\d+),(\d+),(\d+)\)/.exec(c); return m ? "#" + [m[1], m[2], m[3]].map(n => (+n).toString(16).padStart(2, "0")).join("") : "#ffffff"; };
  const pal = [], V = [], F = [];
  for (const b of merged) {
    const hex = toHex(b.color);
    let ci = pal.indexOf(hex);
    if (ci < 0) { if (pal.length >= 36) ci = 0; else { pal.push(hex); ci = pal.length - 1; } }
    const cube = SHAPES3D.cube(ci), o = V.length;
    for (const p of cube.V) V.push([b.x + p[0] * b.sx, b.y + p[1] * b.sy, b.z + p[2] * b.sz]);
    for (const f of cube.F) F.push({ v: f.v.map(i => i + o), c: f.c });
  }
  if (!F.length || V.length > limit.v || F.length > limit.f) return null;
  return { V, F, pal, smooth: false };
}

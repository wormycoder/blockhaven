// Mesh art inside a Studio game (both Beginner and Advanced use this).
// A mesh is kept with the game's other uploads as a 3D model asset:
//   assets[id] = { n: "Mesh_art", t: "model", f: "mesh", d: "<the saved mesh as JSON text>" }
// so anything that shows a 3D model (a Beginner model part, an Advanced MeshPart, the game itself)
// shows Mesh art too: media.js turns it into a three.js mesh when it loads models.
import { encodeMesh, decodeMesh, meshBounds, SHAPES3D } from "./meshart.js";
import { registerMedia } from "./media.js";

const MAX_TOTAL = 9 * 1024 * 1024;   // all of a game's uploads together (same as uploads)

export const isMesh = a => a?.t === "model" && a.f === "mesh";
/** The editing mesh inside a Mesh art asset (or null if it's broken). */
export function meshOfAsset(a) {
  try { return decodeMesh(JSON.parse(a.d)); } catch { return null; }
}
/** What a brand-new Mesh art starts as: a 2-stud cube. */
export function startMesh() {
  const c = SHAPES3D.cube(0);
  return { V: c.V.map(p => p.map(x => x * 2)).map(p => [p[0], p[1] + 1, p[2]]), F: c.F, pal: ["#4f7cff"], smooth: false };
}
const sizeOf = m => { const { lo, hi } = meshBounds(m); return [0, 1, 2].map(k => hi[k] - lo[k]); };

/** Adds a new Mesh art asset with a free name. Returns { id, ...asset }. */
export function addMeshAsset(assets, mesh) {
  const d = JSON.stringify(encodeMesh(mesh));
  const used = Object.values(assets || {}).reduce((n, x) => n + (x?.d?.length || 0), 0);
  if (used + d.length > MAX_TOTAL) throw new Error("This game's uploads are full (about 9 MB). Delete some first.");
  const taken = new Set(Object.values(assets).map(x => x.n));
  let name = "Mesh_art", n = 2;
  while (taken.has(name)) name = "Mesh_art_" + n++;
  const id = Math.random().toString(36).slice(2, 10);
  assets[id] = { n: name, t: "model", f: "mesh", d };
  registerMedia({ [id]: assets[id] });
  return { id, ...assets[id] };
}

/**
 * Saves a changed mesh into asset assets[id]. Returns how much bigger it got on each axis ([x, y, z], 1 = same),
 * so parts that show it can grow or shrink with it instead of stretching the new shape into the old box.
 */
export function updateMeshAsset(assets, id, mesh) {
  const old = meshOfAsset(assets[id]);
  // a new object (not a change to the old one), so registerMedia sees the data changed and rebuilds the model
  assets[id] = { ...assets[id], d: JSON.stringify(encodeMesh(mesh)) };
  registerMedia({ [id]: assets[id] });
  if (!old) return [1, 1, 1];
  const s0 = sizeOf(old), s1 = sizeOf(mesh);
  return s0.map((v, k) => (v > 0.01 && s1[k] > 0.01 ? s1[k] / v : 1));
}

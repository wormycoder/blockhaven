// The Toolbox: ready-made models you can click or drag into your game (like Roblox Studio's Toolbox).
// Both Studios use it. Models are lists of Beginner-style parts ({ t, x, y, z, w, h, d, c, ... });
// x/z are around 0 and the bottom of the model sits at y = 0, so it can be dropped onto any surface.
// "My Models" are models you saved yourself; they're kept in this browser (localStorage).
import * as THREE from "three";
import { partMesh, PART_TYPES } from "./engine.js";
import { esc, toast } from "./ui.js";

// b(): a block whose BOTTOM is at y0 (easier to stack than centers)
const b = (x, y0, z, w, h, d, c, ex = {}) => ({ t: "normal", x, y: y0 + h / 2, z, w, h, d, c, ...ex });
const typed = (t, x, y0, z, w, h, d, ex = {}) => ({ t, x, y: y0 + h / 2, z, w, h, d, c: PART_TYPES[t]?.color, ...ex });

export const TOOLBOX_CATS = ["Obby", "Buildings", "Nature", "Props", "Fun"];
export const TOOLBOX = [
  // ---------- Obby ----------
  { id: "stairs", n: "Stairs", cat: "Obby", parts: () => Array.from({ length: 8 }, (_, i) => b(0, i, i * 2 - 7, 4, 1, 2, "#a3a8b3")) },
  { id: "lavajumps", n: "Lava jumps", cat: "Obby", parts: () => [
    typed("kill", 0, 0, 0, 6, 0.3, 20),
    ...[0, 1, 2, 3].map(i => b(i % 2 ? 1.2 : -1.2, 0, -7 + i * 4.5, 2.5, 1, 2.5, ["#4ade80", "#60a5fa", "#f472b6", "#fbbf24"][i])),
  ] },
  { id: "laddertower", n: "Ladder tower", cat: "Obby", parts: () => [
    b(0, 0, 0, 4, 12, 4, "#78716c"), typed("ladder", 0, 0, 2.3, 2, 12, 0.6), b(0, 12, 0, 6, 0.5, 6, "#a3a8b3"),
  ] },
  { id: "spinner", n: "Spinner room", cat: "Obby", parts: () => [
    b(0, 0, 0, 12, 1, 12, "#e2e8f0"), typed("spin", 0, 1.4, 0, 11, 0.4, 0.5, { spd: 1.4 }), typed("spin", 0, 1.4, 0, 0.5, 0.4, 11, { spd: 1.4 }),
  ] },
  { id: "fadebridge", n: "Vanishing bridge", cat: "Obby", parts: () => Array.from({ length: 6 }, (_, i) => typed("fade", 0, 0, -8 + i * 3.2, 3, 1, 3)) },
  { id: "bouncecourse", n: "Bounce course", cat: "Obby", parts: () => [
    typed("bounce", 0, 0, -8, 3, 0.5, 3, { pw: 26 }), b(0, 3, 0, 4, 1, 4, "#60a5fa"), typed("bounce", 0, 4, 0, 2, 0.5, 2, { pw: 30 }), b(0, 8, 8, 4, 1, 4, "#f472b6"),
  ] },
  { id: "conveyorrun", n: "Conveyor run", cat: "Obby", parts: () => [
    typed("conveyor", 0, 0, 0, 4, 0.5, 16, { dir: "z-", spd: 8 }), typed("kill", -2.6, 0, 0, 0.6, 1.2, 16), typed("kill", 2.6, 0, 0, 0.6, 1.2, 16),
  ] },
  { id: "checkpoint", n: "Checkpoint platform", cat: "Obby", parts: () => [b(0, 0, 0, 8, 1, 8, "#cbd5e1"), typed("checkpoint", 0, 1, 0, 4, 0.4, 4)] },
  { id: "startfinish", n: "Start + finish", cat: "Obby", parts: () => [typed("spawn", 0, 0, -10, 6, 1, 6), typed("finish", 0, 0, 10, 6, 1, 6)] },
  { id: "kilbrickwalk", n: "Kill brick walk", cat: "Obby", parts: () => [
    b(0, 0, 0, 4, 1, 18, "#e5e7eb"), ...[-6, -1, 4].map((z, i) => typed("kill", i % 2 ? 1 : -1, 1, z, 2, 0.6, 1)),
  ] },

  // ---------- Buildings ----------
  { id: "room", n: "Walled room", cat: "Buildings", parts: () => [
    b(0, 0, 0, 16, 0.5, 16, "#d6d3d1"), b(-8, 0.5, 0, 0.5, 6, 16, "#e7e5e4"), b(8, 0.5, 0, 0.5, 6, 16, "#e7e5e4"),
    b(0, 0.5, -8, 16, 6, 0.5, "#e7e5e4"), b(-5, 0.5, 8, 6, 6, 0.5, "#e7e5e4"), b(5, 0.5, 8, 6, 6, 0.5, "#e7e5e4"),
  ] },
  { id: "house", n: "Little house", cat: "Buildings", parts: () => [
    b(0, 0, 0, 14, 0.5, 12, "#a8a29e"),
    b(-7, 0.5, 0, 0.6, 7, 12, "#fde68a"), b(7, 0.5, 0, 0.6, 7, 12, "#fde68a"), b(0, 0.5, -6, 14, 7, 0.6, "#fde68a"),
    b(-4.5, 0.5, 6, 5, 7, 0.6, "#fde68a"), b(4.5, 0.5, 6, 5, 7, 0.6, "#fde68a"), b(0, 4.5, 6, 4, 3, 0.6, "#fde68a"),
    b(-4.5, 3, 6.05, 2.4, 2, 0.4, "#bae6fd", { glass: true }), b(4.5, 3, 6.05, 2.4, 2, 0.4, "#bae6fd", { glass: true }),
    b(0, 7.5, -3.5, 15, 3.5, 7, "#b91c1c", { shape: "wedge", ry: 180 }), b(0, 7.5, 3.5, 15, 3.5, 7, "#b91c1c", { shape: "wedge" }),
  ] },
  { id: "castle", n: "Castle tower", cat: "Buildings", parts: () => [
    b(0, 0, 0, 10, 14, 10, "#9ca3af"), b(0, 0, 5.1, 3, 5, 0.4, "#78350f"),
    ...[[-4, -4], [-4, 0], [-4, 4], [0, -4], [0, 4], [4, -4], [4, 0], [4, 4]].map(([x, z]) => b(x, 14, z, 2, 2, 2, "#9ca3af")),
    b(0, 16, 0, 0.3, 5, 0.3, "#57534e"), b(1.2, 19.5, 0, 2.2, 1.4, 0.15, "#ef4444"),
  ] },
  { id: "bridge", n: "Wooden bridge", cat: "Buildings", parts: () => [
    ...Array.from({ length: 10 }, (_, i) => b(0, 0, -9 + i * 2, 5, 0.4, 1.8, i % 2 ? "#a16207" : "#92400e")),
    b(-2.6, 0.4, 0, 0.3, 1.6, 20, "#78350f"), b(2.6, 0.4, 0, 0.3, 1.6, 20, "#78350f"),
  ] },
  { id: "stand", n: "Shop stand", cat: "Buildings", parts: () => [
    b(0, 0, 0, 8, 3, 3, "#a16207"), b(0, 3, 0, 8.4, 0.3, 3.4, "#78350f"),
    b(-3.8, 0, -1.5, 0.4, 7, 0.4, "#78350f"), b(3.8, 0, -1.5, 0.4, 7, 0.4, "#78350f"),
    ...[0, 1, 2, 3].map(i => b(-3 + i * 2, 7, -0.5, 2, 0.4, 5, i % 2 ? "#f8fafc" : "#ef4444")),
  ] },
  { id: "arch", n: "Archway", cat: "Buildings", parts: () => [b(-4, 0, 0, 2, 8, 2, "#d6d3d1"), b(4, 0, 0, 2, 8, 2, "#d6d3d1"), b(0, 8, 0, 10, 2, 2.4, "#a8a29e")] },
  { id: "platformbig", n: "Big platform", cat: "Buildings", parts: () => [b(0, 0, 0, 24, 1, 24, "#e5e7eb")] },

  // ---------- Nature ----------
  { id: "tree", n: "Tree", cat: "Nature", parts: () => [
    b(0, 0, 0, 1.2, 6, 1.2, "#92400e", { shape: "cylinder", rz: 90, w: 6, h: 1.2, d: 1.2, y: 3 }),
    b(0, 5, 0, 5.5, 5, 5.5, "#22c55e", { shape: "ball" }), b(1.6, 6.5, 0.6, 3.5, 3.5, 3.5, "#16a34a", { shape: "ball" }),
  ] },
  { id: "pine", n: "Pine tree", cat: "Nature", parts: () => [
    b(0, 0, 0, 1, 3, 1, "#78350f"), b(0, 2.5, 0, 6, 2, 6, "#15803d"), b(0, 4.5, 0, 4.5, 2, 4.5, "#16a34a"), b(0, 6.5, 0, 3, 2, 3, "#22c55e"), b(0, 8.5, 0, 1.4, 1.5, 1.4, "#4ade80"),
  ] },
  { id: "rocks", n: "Rocks", cat: "Nature", parts: () => [
    b(0, -0.6, 0, 4, 3, 3.5, "#78716c", { shape: "ball" }), b(2.4, -0.3, 1.2, 2.2, 1.8, 2, "#a8a29e", { shape: "ball" }), b(-2, -0.3, 1.4, 1.6, 1.2, 1.6, "#57534e", { shape: "ball" }),
  ] },
  { id: "bush", n: "Bushes", cat: "Nature", parts: () => [
    b(0, -0.4, 0, 3, 2.6, 3, "#16a34a", { shape: "ball" }), b(2.2, -0.4, 0.4, 2.4, 2, 2.4, "#22c55e", { shape: "ball" }), b(-2, -0.4, 0.3, 2.2, 1.8, 2.2, "#15803d", { shape: "ball" }),
  ] },
  { id: "flowers", n: "Flower patch", cat: "Nature", parts: () => [
    b(0, 0, 0, 6, 0.3, 4, "#65a30d"),
    ...[[-2, -1, "#f472b6"], [0, 1, "#fbbf24"], [2, -0.5, "#f87171"], [-1, 1.2, "#a78bfa"], [1.5, 1.3, "#f8fafc"]].flatMap(([x, z, c]) => [b(x, 0.3, z, 0.15, 1, 0.15, "#15803d"), b(x, 1.2, z, 0.6, 0.6, 0.6, c, { shape: "ball" })]),
  ] },
  { id: "pond", n: "Pond", cat: "Nature", parts: () => [
    b(0, 0, 0, 12, 0.3, 8, "#38bdf8", { glass: true, nc: true, shape: "cylinder", rz: 90, w: 0.3, h: 8, d: 12, y: 0.15 }),
    ...[[-6, 0], [6, 0], [0, -4.2], [0, 4.2], [-4.5, 3], [4.5, -3]].map(([x, z]) => b(x, -0.4, z, 1.8, 1.4, 1.8, "#a8a29e", { shape: "ball" })),
  ] },
  { id: "hill", n: "Grassy hill", cat: "Nature", parts: () => [
    b(-6, 0, 0, 12, 4, 10, "#4ade80", { shape: "wedge", ry: 90 }), b(6, 0, 0, 12, 4, 10, "#4ade80", { shape: "wedge", ry: -90 }),
  ] },

  // ---------- Props ----------
  { id: "bench", n: "Bench", cat: "Props", parts: () => [
    b(0, 1.2, 0, 5, 0.3, 1.6, "#a16207"), b(0, 1.5, -0.7, 5, 1.4, 0.25, "#a16207"), b(-2.2, 0, 0, 0.4, 1.2, 1.4, "#374151"), b(2.2, 0, 0, 0.4, 1.2, 1.4, "#374151"),
  ] },
  { id: "lamp", n: "Lamp post", cat: "Props", parts: () => [
    b(0, 0, 0, 1.2, 0.4, 1.2, "#1f2937"), b(0, 0.4, 0, 0.35, 7, 0.35, "#1f2937"), b(0, 7.4, 0, 1.2, 1.2, 1.2, "#fde68a", { neon: true }), b(0, 8.6, 0, 1.6, 0.3, 1.6, "#1f2937"),
  ] },
  { id: "table", n: "Table + chairs", cat: "Props", parts: () => [
    b(0, 2.2, 0, 5, 0.3, 3, "#a16207"), ...[[-2.2, -1.2], [2.2, -1.2], [-2.2, 1.2], [2.2, 1.2]].map(([x, z]) => b(x, 0, z, 0.3, 2.2, 0.3, "#78350f")),
    ...[-1, 1].flatMap(s => [b(0, 1.2, s * 2.6, 1.6, 0.25, 1.6, "#ef4444"), b(0, 1.45, s * 3.3, 1.6, 1.6, 0.25, "#ef4444"), b(0, 0, s * 2.6, 0.3, 1.2, 0.3, "#374151")]),
  ] },
  { id: "fence", n: "Fence", cat: "Props", parts: () => [
    ...[-6, -3, 0, 3, 6].map(x => b(x, 0, 0, 0.5, 3, 0.5, "#f5f5f4")), b(0, 1, 0, 12.5, 0.35, 0.3, "#f5f5f4"), b(0, 2.2, 0, 12.5, 0.35, 0.3, "#f5f5f4"),
  ] },
  { id: "crates", n: "Crate stack", cat: "Props", parts: () => [
    b(-1.3, 0, 0, 2.5, 2.5, 2.5, "#b45309"), b(1.3, 0, 0.2, 2.5, 2.5, 2.5, "#a16207"), b(0, 2.5, 0.1, 2.5, 2.5, 2.5, "#b45309", { ry: 20 }),
  ] },
  { id: "campfire", n: "Campfire", cat: "Props", parts: () => [
    ...[0, 60, 120].map(r => b(0, 0, 0, 3, 0.5, 0.5, "#78350f", { ry: r })),
    b(0, 0.4, 0, 1, 1.4, 1, "#f97316", { neon: true, nc: true, shape: "wedge" }), b(0, 0.4, 0, 0.6, 2, 0.6, "#fde047", { neon: true, nc: true, shape: "ball" }),
    ...[0, 72, 144, 216, 288].map(a => b(Math.sin(a * Math.PI / 180) * 2, -0.2, Math.cos(a * Math.PI / 180) * 2, 0.9, 0.7, 0.9, "#78716c", { shape: "ball" })),
  ] },
  { id: "car", n: "Car", cat: "Props", parts: () => [
    b(0, 0.8, 0, 4, 1.2, 8, "#ef4444"), b(0, 2, 0.5, 3.6, 1.3, 4, "#bae6fd", { glass: true }), b(0, 3.3, 0.5, 3.8, 0.2, 4.2, "#ef4444"),
    ...[[-2, -2.6], [2, -2.6], [-2, 2.6], [2, 2.6]].map(([x, z]) => b(x, 0, z, 0.6, 1.6, 1.6, "#111827", { shape: "cylinder" })),
    b(-1.3, 1.2, -4.05, 0.8, 0.4, 0.15, "#fde68a", { neon: true }), b(1.3, 1.2, -4.05, 0.8, 0.4, 0.15, "#fde68a", { neon: true }),
  ] },
  { id: "signpost", n: "Sign post", cat: "Props", parts: () => [b(0, 0, 0, 0.4, 4, 0.4, "#78350f"), b(0, 3, 0.25, 4, 2, 0.2, "#fef3c7"), typed("sign", 0, 0, 2, 3, 0.5, 3, { txt: "Welcome to my game!" })] },
  { id: "chest", n: "Treasure chest", cat: "Props", parts: () => [b(0, 0, 0, 3, 1.6, 2, "#92400e"), b(0, 1.6, 0, 3, 0.9, 2, "#b45309", { shape: "cylinder", rz: 0, w: 3, h: 0.9, d: 2 }), b(0, 1.2, 1.02, 0.6, 0.7, 0.1, "#fbbf24", { neon: true })] },

  // ---------- Fun ----------
  { id: "coins", n: "Coin line", cat: "Fun", parts: () => Array.from({ length: 6 }, (_, i) => typed("coin", 0, 1, -6 + i * 2.5, 1, 1, 0.3)) },
  { id: "teleporters", n: "Teleporter pair", cat: "Fun", parts: () => [typed("teleport", 0, 0, -10, 3, 0.5, 3, { ch: 1 }), typed("teleport", 0, 0, 10, 3, 0.5, 3, { ch: 1 })] },
  { id: "speedstrip", n: "Speed strip", cat: "Fun", parts: () => [b(0, 0, 0, 5, 0.5, 20, "#d1d5db"), typed("speed", 0, 0.5, -6, 3, 0.2, 3), typed("speed", 0, 0.5, 4, 3, 0.2, 3)] },
  { id: "elevator", n: "Moving platform", cat: "Fun", parts: () => [typed("move", 0, 0, 0, 4, 1, 4, { ax: "y", dist: 4, spd: 0.8 })] },
  { id: "moonzone", n: "Low-gravity zone", cat: "Fun", parts: () => [b(0, 0, 0, 14, 0.5, 14, "#312e81"), typed("lowgrav", 0, 0.5, 0, 12, 12, 12)] },
  { id: "trampoline", n: "Trampoline", cat: "Fun", parts: () => [
    ...[[-2, -2], [2, -2], [-2, 2], [2, 2]].map(([x, z]) => b(x, 0, z, 0.4, 1, 0.4, "#374151")), typed("bounce", 0, 1, 0, 4.6, 0.3, 4.6, { pw: 34 }),
  ] },
];

// ---------------- My Models (saved in this browser) ----------------
const MINE_KEY = "bh_toolbox_mine";
export function myModels() { try { return JSON.parse(localStorage.getItem(MINE_KEY)) || []; } catch { return []; } }
function setMyModels(list) { try { localStorage.setItem(MINE_KEY, JSON.stringify(list.slice(0, 60))); return true; } catch { return false; } }
/** Save parts (world positions) as one of My Models. Moves them so the bottom-middle is at 0,0,0. */
export function saveMyModel(name, parts) {
  if (!parts.length) return toast("Select a part or model first.", "err");
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity;
  for (const p of parts) { x0 = Math.min(x0, p.x - p.w / 2); x1 = Math.max(x1, p.x + p.w / 2); z0 = Math.min(z0, p.z - p.d / 2); z1 = Math.max(z1, p.z + p.d / 2); y0 = Math.min(y0, p.y - p.h / 2); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = v => Math.round(v * 1000) / 1000;
  const clean = parts.map(p => { const o = { ...p, x: r(p.x - cx), y: r(p.y - y0), z: r(p.z - cz) }; delete o.id; for (const k in o) if (o[k] === undefined) delete o[k]; return o; });
  const list = myModels();
  list.unshift({ id: "m" + Date.now().toString(36), n: String(name || "My model").slice(0, 40), cat: "Mine", parts: clean });
  if (!setMyModels(list)) return toast("Couldn't save (browser storage is full).", "err");
  toast(`Saved "${list[0].n}" to My Models`);
  return list[0];
}
export const modelParts = m => (typeof m.parts === "function" ? m.parts() : m.parts.map(p => ({ ...p })));

// ---------------- thumbnails: draw each model once with a small offscreen 3D renderer ----------------
const thumbCache = new Map();
let thumbRenderer = null;
function thumbOf(m) {
  const key = m.id + (m.cat === "Mine" ? JSON.stringify(m.parts).length : "");
  if (thumbCache.has(key)) return thumbCache.get(key);
  try {
    if (!thumbRenderer) { thumbRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); thumbRenderer.setSize(120, 96); }
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(30, 50, 40); scene.add(sun);
    const box = new THREE.Box3();
    for (const p of modelParts(m)) { const mesh = partMesh(THREE, p); scene.add(mesh); box.expandByObject(mesh); }
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(2, box.getSize(new THREE.Vector3()).length() / 2);
    const cam = new THREE.PerspectiveCamera(40, 120 / 96, 0.1, 500);
    cam.position.set(c.x + r * 1.7, c.y + r * 1.25, c.z + r * 1.9); cam.lookAt(c);
    thumbRenderer.render(scene, cam);
    const url = thumbRenderer.domElement.toDataURL("image/png");
    scene.traverse(o => { o.geometry?.dispose?.(); });
    thumbCache.set(key, url);
    return url;
  } catch { return ""; }
}

/**
 * Put the Toolbox panel into `host` (the 3D view).
 *  onPick(model, clientX, clientY): insert a model (clientX/Y = where it was dropped on the view, or null = middle of the view)
 *  getSelectionParts(): the selected parts (world positions) for "Save selection"
 */
export function createToolbox(host, { onPick, getSelectionParts, canvas, onClose }) {
  const el = document.createElement("div");
  el.className = "tb-panel";
  el.hidden = true;
  host.appendChild(el);
  let cat = "Obby", search = "";
  function draw() {
    const all = cat === "Mine" ? myModels() : TOOLBOX.filter(m => m.cat === cat);
    const list = search ? [...TOOLBOX, ...myModels()].filter(m => m.n.toLowerCase().includes(search)) : all;
    el.innerHTML = `<div class="tb-head"><b>🧰 Toolbox</b><button class="tb-x" data-close title="Close">✕</button></div>
      <input class="tb-search" placeholder="Search models" value="${esc(search)}">
      <div class="tb-cats">${[...TOOLBOX_CATS, "Mine"].map(c => `<button class="${c === cat && !search ? "on" : ""}" data-cat="${c}">${c === "Mine" ? "My Models" : c}</button>`).join("")}</div>
      ${cat === "Mine" && !search ? `<button class="st-btn small tb-save" data-save>💾 Save selection as a model</button>` : ""}
      <div class="tb-grid">${list.map(m => `<div class="tb-card" data-m="${m.id}" title="Click to add, or drag it into the world"><img alt="" draggable="false" src="${thumbOf(m)}"><span>${esc(m.n)}</span>${m.cat === "Mine" ? `<button class="tb-del" data-del="${m.id}" title="Delete">✕</button>` : ""}</div>`).join("") || `<p class="muted tb-empty">${cat === "Mine" ? "Select a part or model, then press Save to keep it here for any of your games." : "Nothing found."}</p>`}</div>
      <p class="tb-tip">Click a model to add it, or drag it to the spot you want.</p>`;
    const s = el.querySelector(".tb-search");
    s.oninput = () => { search = s.value.trim().toLowerCase(); const pos = s.selectionStart; draw(); const s2 = el.querySelector(".tb-search"); s2.focus(); s2.setSelectionRange(pos, pos); };
  }
  const find = id => [...TOOLBOX, ...myModels()].find(m => m.id === id);
  el.addEventListener("click", e => {
    if (e.target.closest("[data-close]")) { el.hidden = true; onClose?.(); return; }
    const c = e.target.closest("[data-cat]"); if (c) { cat = c.dataset.cat; search = ""; draw(); return; }
    const d = e.target.closest("[data-del]");
    if (d) { if (confirm("Delete this saved model?")) { setMyModels(myModels().filter(m => m.id !== d.dataset.del)); draw(); } return; }
    if (e.target.closest("[data-save]")) {
      const parts = getSelectionParts();
      if (!parts.length) return toast("Select a part or model first.", "err");
      const name = prompt("Name your model:", "My model");
      if (name == null) return;
      saveMyModel(name, parts); draw();
    }
  });
  // drag a card into the world (or just click it)
  let dragging = null, ghost = null;
  el.addEventListener("pointerdown", e => {
    const card = e.target.closest("[data-m]");
    if (!card || e.target.closest("[data-del]") || e.button !== 0) return;
    e.preventDefault();
    dragging = { id: card.dataset.m, x: e.clientX, y: e.clientY, moved: false };
  });
  addEventListener("pointermove", e => {
    if (!dragging) return;
    if (!dragging.moved && Math.hypot(e.clientX - dragging.x, e.clientY - dragging.y) > 6) {
      dragging.moved = true;
      ghost = document.createElement("div");
      ghost.className = "tb-ghost";
      ghost.innerHTML = el.querySelector(`[data-m="${dragging.id}"]`)?.innerHTML || "";
      ghost.querySelector(".tb-del")?.remove();
      document.body.appendChild(ghost);
    }
    if (ghost) { ghost.style.left = e.clientX + "px"; ghost.style.top = e.clientY + "px"; }
  });
  addEventListener("pointerup", e => {
    if (!dragging) return;
    const m = find(dragging.id), was = dragging;
    dragging = null; ghost?.remove(); ghost = null;
    if (!m) return;
    if (!was.moved) return onPick(m, null, null);
    const r = canvas.getBoundingClientRect();
    const overPanel = el.contains(document.elementFromPoint(e.clientX, e.clientY));
    if (!overPanel && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) onPick(m, e.clientX, e.clientY);
  });
  return {
    get open() { return !el.hidden; },
    toggle(v = el.hidden) { el.hidden = !v; if (v) draw(); },
  };
}

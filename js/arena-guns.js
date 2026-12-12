// Blitz Arena weapon models, shared by the match (arena.html) and the lobby (arena-lobby.html).
// gunModel(key) builds a weapon out of boxes; weaponThumb(key) renders it once into a picture for the menus.
import * as THREE from "three";

const isDark = c => { const k = new THREE.Color(c); return k.r + k.g + k.b < 1.1; };
export function gunModel(key, gold, vm = false) {
  const g = new THREE.Group();
  const mats = {};
  const mat = c => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: gold ? (isDark(c) ? "#b8860b" : "#ffd23f") : c }));
  const bx = (w, h, d, x, y, z, c) => {
    if (vm && z > 0.15) return null;          // the stock would sit right in front of your eye in first person
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  let tip = -0.6;
  if (key === "rifle") {
    bx(0.08, 0.11, 0.5, 0, 0, -0.1, "#2f3542"); bx(0.045, 0.045, 0.32, 0, 0.02, -0.5, "#1f2329");
    bx(0.06, 0.17, 0.08, 0, -0.13, -0.08, "#4b5563"); bx(0.07, 0.11, 0.2, 0, -0.02, 0.24, "#4f7cff");
    bx(0.03, 0.045, 0.1, 0, 0.08, -0.06, "#111318"); bx(0.06, 0.13, 0.06, 0, -0.1, 0.08, "#2f3542"); tip = -0.67;
  } else if (key === "shotgun") {
    bx(0.09, 0.11, 0.42, 0, 0, -0.05, "#3f3f46"); bx(0.06, 0.06, 0.42, 0, 0.03, -0.45, "#1f2329");
    bx(0.07, 0.06, 0.2, 0, -0.04, -0.38, "#a16207"); bx(0.08, 0.12, 0.24, 0, -0.03, 0.26, "#a16207"); tip = -0.67;
  } else if (key === "sniper") {
    bx(0.08, 0.1, 0.6, 0, 0, -0.1, "#14532d"); bx(0.04, 0.04, 0.5, 0, 0.02, -0.65, "#1f2329");
    bx(0.07, 0.07, 0.28, 0, 0.11, -0.08, "#111318"); bx(0.08, 0.13, 0.24, 0, -0.03, 0.28, "#166534"); tip = -0.9;
  } else if (key === "handgun") {
    bx(0.07, 0.09, 0.28, 0, 0, -0.12, "#374151"); bx(0.06, 0.16, 0.08, 0, -0.1, 0, "#1f2937"); bx(0.02, 0.03, 0.03, 0, 0.06, -0.22, "#111318"); tip = -0.27;
  } else if (key === "uzi") {
    bx(0.08, 0.11, 0.3, 0, 0, -0.1, "#27272a"); bx(0.04, 0.04, 0.1, 0, 0.02, -0.3, "#111318");
    bx(0.05, 0.22, 0.06, 0, -0.14, -0.05, "#3f3f46"); tip = -0.35;
  } else if (key === "burst") {
    bx(0.08, 0.12, 0.46, 0, 0, -0.08, "#1e293b"); bx(0.045, 0.045, 0.34, 0, 0.02, -0.48, "#111318");
    bx(0.06, 0.18, 0.07, 0, -0.14, -0.1, "#334155"); bx(0.07, 0.12, 0.22, 0, -0.02, 0.24, "#f97316");
    bx(0.035, 0.05, 0.24, 0, 0.09, -0.08, "#f97316"); bx(0.06, 0.13, 0.06, 0, -0.1, 0.08, "#1e293b"); tip = -0.66;
  } else if (key === "revolver") {
    bx(0.06, 0.06, 0.26, 0, 0.02, -0.16, "#52525b"); bx(0.09, 0.1, 0.11, 0, 0, -0.02, "#3f3f46");
    bx(0.06, 0.17, 0.08, 0, -0.11, 0.06, "#92400e"); bx(0.02, 0.03, 0.03, 0, 0.065, -0.27, "#111318"); tip = -0.3;
  } else if (key === "bat") {
    bx(0.05, 0.05, 0.22, 0, 0, 0.06, "#3f2a14"); bx(0.075, 0.075, 0.5, 0, 0.005, -0.3, "#c08a4a"); bx(0.06, 0.06, 0.03, 0, 0, 0.18, "#3f2a14"); tip = -0.56;
  } else if (key === "fists") {
    // two taped-up fists (only used for the loadout picture; in first person your real arms are the fists)
    bx(0.13, 0.12, 0.13, -0.09, 0, 0, "#f2b27c"); bx(0.13, 0.12, 0.13, 0.09, 0.02, -0.04, "#f2b27c");
    bx(0.135, 0.04, 0.135, -0.09, -0.02, 0, "#ef4444"); bx(0.135, 0.04, 0.135, 0.09, 0, -0.04, "#ef4444"); tip = 0;
  } else if (key === "knife") {
    bx(0.05, 0.07, 0.16, 0, 0, 0.05, "#1f2937"); bx(0.015, 0.07, 0.3, 0, 0.01, -0.18, "#d4d4d8"); tip = -0.33;
  } else if (key === "grenade") {
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), mat("#4d7c0f")); g.add(s); bx(0.03, 0.05, 0.03, 0, 0.09, 0, "#a3a3a3"); tip = 0;
  } else if (key === "lmg") {
    // big body, long barrel, a box magazine hanging off the side and a bipod
    bx(0.1, 0.13, 0.56, 0, 0, -0.08, "#3f4a3c"); bx(0.05, 0.05, 0.4, 0, 0.02, -0.55, "#1f2329");
    bx(0.12, 0.14, 0.14, 0.02, -0.12, -0.12, "#65a30d"); bx(0.08, 0.12, 0.24, 0, -0.02, 0.26, "#3f4a3c");
    bx(0.02, 0.12, 0.02, -0.04, -0.07, -0.62, "#111318"); bx(0.02, 0.12, 0.02, 0.04, -0.07, -0.62, "#111318");
    bx(0.04, 0.05, 0.14, 0, 0.09, -0.04, "#111318"); tip = -0.76;
  } else if (key === "dmr") {
    bx(0.08, 0.11, 0.54, 0, 0, -0.08, "#7c5a3a"); bx(0.04, 0.04, 0.42, 0, 0.02, -0.56, "#1f2329");
    bx(0.06, 0.06, 0.22, 0, 0.11, -0.06, "#111318"); bx(0.06, 0.15, 0.07, 0, -0.12, -0.1, "#27272a");
    bx(0.08, 0.13, 0.24, 0, -0.03, 0.27, "#7c5a3a"); tip = -0.78;
  } else if (key === "crossbow") {
    bx(0.07, 0.08, 0.44, 0, 0, -0.1, "#6b4423"); bx(0.56, 0.04, 0.05, 0, 0.02, -0.3, "#27272a");
    bx(0.012, 0.012, 0.3, -0.14, 0.03, -0.18, "#e5e7eb"); bx(0.012, 0.012, 0.3, 0.14, 0.03, -0.18, "#e5e7eb");
    bx(0.02, 0.02, 0.4, 0, 0.06, -0.18, "#a3e635"); bx(0.06, 0.15, 0.07, 0, -0.1, 0.02, "#3f2a14"); tip = -0.42;
  } else if (key === "dbarrel") {
    bx(0.05, 0.05, 0.3, -0.03, 0.02, -0.25, "#1f2329"); bx(0.05, 0.05, 0.3, 0.03, 0.02, -0.25, "#1f2329");
    bx(0.12, 0.08, 0.12, 0, -0.01, -0.05, "#52525b"); bx(0.07, 0.16, 0.09, 0, -0.1, 0.04, "#92400e"); tip = -0.42;
  } else if (key === "katana") {
    bx(0.04, 0.05, 0.22, 0, 0, 0.06, "#111318"); bx(0.11, 0.025, 0.04, 0, 0, -0.06, "#facc15");
    bx(0.012, 0.055, 0.72, 0, 0.012, -0.44, "#e2e8f0"); tip = -0.8;
  } else if (key === "minigun") {
    // six barrels in a ring, a big drum body and a carry handle
    bx(0.16, 0.16, 0.36, 0, 0, -0.02, "#3f3f46"); bx(0.12, 0.05, 0.22, 0, 0.12, 0, "#18181b");
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; bx(0.03, 0.03, 0.46, Math.cos(a) * 0.055, Math.sin(a) * 0.055, -0.42, "#1f2329"); }
    bx(0.13, 0.13, 0.04, 0, 0, -0.62, "#52525b"); bx(0.12, 0.16, 0.14, 0.02, -0.15, 0.02, "#a16207"); bx(0.06, 0.15, 0.07, 0, -0.14, 0.14, "#27272a"); tip = -0.66;
  } else if (key === "energy") {
    bx(0.09, 0.12, 0.5, 0, 0, -0.08, "#e5e7eb"); bx(0.05, 0.05, 0.3, 0, 0.02, -0.46, "#334155");
    bx(0.1, 0.04, 0.34, 0, 0.08, -0.1, "#22d3ee"); bx(0.035, 0.035, 0.3, 0, 0.02, -0.46, "#67e8f9");
    bx(0.06, 0.16, 0.07, 0, -0.13, -0.06, "#334155"); bx(0.08, 0.12, 0.2, 0, -0.02, 0.24, "#e5e7eb"); tip = -0.62;
  } else if (key === "rpg") {
    // a long launch tube with a rocket poking out of the front
    bx(0.14, 0.14, 0.9, 0, 0.02, -0.12, "#4d7c0f"); bx(0.16, 0.16, 0.08, 0, 0.02, 0.32, "#365314");
    bx(0.09, 0.09, 0.16, 0, 0.02, -0.62, "#a3a3a3"); bx(0.05, 0.05, 0.08, 0, 0.02, -0.72, "#ef4444");
    bx(0.05, 0.16, 0.07, 0, -0.12, -0.04, "#27272a"); bx(0.05, 0.14, 0.06, 0, -0.11, -0.3, "#27272a"); bx(0.04, 0.06, 0.12, 0.08, 0.1, -0.1, "#111318"); tip = -0.75;
  } else if (key === "glauncher") {
    bx(0.12, 0.12, 0.34, 0, 0, -0.06, "#57534e"); bx(0.17, 0.17, 0.17, 0, 0, -0.32, "#78716c");
    bx(0.08, 0.08, 0.2, 0, 0, -0.5, "#1f2329"); bx(0.06, 0.16, 0.07, 0, -0.13, -0.02, "#27272a"); bx(0.08, 0.12, 0.22, 0, -0.02, 0.24, "#a16207"); tip = -0.6;
  } else if (key === "flamer") {
    bx(0.09, 0.11, 0.46, 0, 0, -0.06, "#52525b"); bx(0.07, 0.07, 0.2, 0, 0.01, -0.38, "#27272a"); bx(0.1, 0.1, 0.06, 0, 0.01, -0.5, "#f97316");
    bx(0.13, 0.13, 0.3, 0, -0.14, 0.06, "#dc2626"); bx(0.06, 0.15, 0.07, 0, -0.12, -0.12, "#27272a"); tip = -0.54;
  } else if (key === "epistols") {
    bx(0.075, 0.1, 0.3, 0, 0, -0.12, "#f8fafc"); bx(0.05, 0.03, 0.22, 0, 0.06, -0.12, "#a78bfa");
    bx(0.06, 0.16, 0.08, 0, -0.1, 0, "#4c1d95"); bx(0.03, 0.03, 0.06, 0, 0.01, -0.29, "#c4b5fd"); tip = -0.3;
  } else if (key === "scythe") {
    bx(0.04, 0.04, 1.0, 0, 0, -0.25, "#3f2a14"); bx(0.02, 0.36, 0.08, 0, 0.17, -0.74, "#cbd5e1"); bx(0.02, 0.06, 0.26, 0, 0.33, -0.62, "#e2e8f0"); tip = -0.75;
  } else if (key === "chainsaw") {
    bx(0.14, 0.16, 0.24, 0, 0, 0.02, "#f97316"); bx(0.03, 0.1, 0.5, 0, 0, -0.34, "#9ca3af"); bx(0.035, 0.12, 0.5, 0, 0, -0.34, "#3f3f46");
    bx(0.04, 0.04, 0.16, 0, 0.11, 0.02, "#18181b"); tip = -0.6;
  } else if (key === "axe") {
    bx(0.045, 0.045, 0.7, 0, 0, -0.15, "#5b3a1e"); bx(0.03, 0.3, 0.2, 0, 0.02, -0.5, "#94a3b8"); bx(0.025, 0.34, 0.04, 0, 0.02, -0.6, "#e2e8f0"); tip = -0.6;
  } else if (key === "flashbang") {
    bx(0.08, 0.15, 0.08, 0, 0, 0, "#d4d4d8"); bx(0.085, 0.03, 0.085, 0, 0.04, 0, "#3f3f46"); bx(0.03, 0.05, 0.03, 0, 0.1, 0, "#a3a3a3"); tip = 0;
  } else if (key === "smoke") {
    bx(0.08, 0.16, 0.08, 0, 0, 0, "#64748b"); bx(0.085, 0.03, 0.085, 0, -0.03, 0, "#e5e7eb"); bx(0.03, 0.05, 0.03, 0, 0.1, 0, "#a3a3a3"); tip = 0;
  } else if (key === "molotov") {
    bx(0.08, 0.13, 0.08, 0, 0, 0, "#16a34a"); bx(0.04, 0.08, 0.04, 0, 0.1, 0, "#15803d"); bx(0.03, 0.07, 0.03, 0, 0.17, 0, "#fde68a"); tip = 0;
  } else if (key === "medkit") {
    bx(0.2, 0.15, 0.12, 0, 0, 0, "#f8fafc"); bx(0.12, 0.035, 0.125, 0, 0, 0, "#ef4444"); bx(0.035, 0.11, 0.125, 0, 0, 0, "#ef4444"); tip = 0;
  }
  g.userData.tip = tip;
  return g;
}

// ---- weapon pictures: each gun is rendered once with three.js and kept as an image ----
const thumbs = {};
let thumbR = null;
export function weaponThumb(key) {
  if (thumbs[key]) return thumbs[key];
  try {
    if (!thumbR) { thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); thumbR.setSize(240, 140, false); thumbR.setClearColor(0x000000, 0); }
    const sc = new THREE.Scene();
    sc.add(new THREE.HemisphereLight("#ffffff", "#4b5563", 2.4));
    const sun = new THREE.DirectionalLight("#ffffff", 1.8); sun.position.set(1, 3, 2); sc.add(sun);
    const g = gunModel(key, false);
    g.rotation.y = -Math.PI / 2; g.rotation.z = ["grenade", "medkit", "flashbang", "smoke", "molotov"].includes(key) ? 0 : 0.12;   // barrel pointing right, tipped up a little
    sc.add(g);
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    const cam = new THREE.PerspectiveCamera(25, 240 / 140, 0.01, 50);
    const vt = Math.tan((25 * Math.PI) / 360), ht = vt * (240 / 140);
    const d = Math.max(sz.x / 2 / ht, sz.y / 2 / vt) * 1.25 + sz.z / 2;
    cam.position.set(c.x, c.y + d * 0.12, c.z + d); cam.lookAt(c);
    thumbR.render(sc, cam);
    thumbs[key] = thumbR.domElement.toDataURL("image/png");
    g.traverse(o => { o.geometry?.dispose(); });
  } catch (e) { thumbs[key] = ""; }
  return thumbs[key];
}


// Blockhaven Studio: build 3D games out of parts, test them, and publish them for everyone.
import * as THREE from "three";
import { db, ref, get, set, update, push, onValue, watchUser, dbProblem } from "./firebase.js";
import { PART_TYPES, cleanParts, cleanSettings, partMesh, startWorld, MAX_PARTS, CAMERA_MODES } from "./engine.js";
import { passEditor, cleanPasses } from "./pass-editor.js";
import { treeToParts, mergeParts, cleanTree } from "./studio-tree.js";
import { thumbEditor, finalThumb } from "./thumb-editor.js";
import { snapshotScene } from "./snapshot3d.js";   // 📷 thumbnails that work on every graphics chip (not black)
import { getMap } from "./maps.js";
import { PALETTE } from "./assets.js";
import { SHIFT_KEYS } from "./shiftlock.js";
import { SITE, ICON, LOGO, esc, toast } from "./ui.js";
import { projectRows, uploadButton, projectClick } from "./studio-files.js";
import { createTools } from "./studio-tools.js";
import { createToolbox, modelParts } from "./studio-toolbox.js";
import { MATERIALS, materialSwatch, registerMedia, addMedia, modelSize, MEDIA_ACCEPT } from "./media.js";
import { startLive, shareDialog } from "./studio-live.js";
import { openMeshEditor } from "./meshedit.js";
import { isMesh, meshOfAsset, startMesh, addMeshAsset, updateMeshAsset } from "./studio-mesh.js";
import { initVoice } from "./voice.js";
import { initStudioAI, aiPlayStopped, aiProjectChanged, jumpCheck } from "./studio-ai.js";

const $ = id => document.getElementById(id);
$("st-logo").innerHTML = LOGO;

// ---------- state ----------
let user = null, profile = null;
const S = { owner: null, members: {}, invited: {}, assets: {}, id: null, tree: null, picked: new Set(), title: "", desc: "", parts: [], settings: cleanSettings({}), passes: [], thumb: null, sel: -1, grp: null, dirty: false, pub: false };
// Groups: parts that came in together from the Toolbox share a "g" ("Little house#k3j2").
// Clicking one picks the whole group (S.grp) so it moves together. Alt-click picks just that part.
const groupName = g => String(g || "").split("#")[0] || "Model";
// Shift-click picks several parts (S.picked): they act like a group while they're picked.
const multi = () => S.picked.size > 1;
const selIdx = () => multi() ? [...S.picked].filter(i => S.parts[i]) : (S.grp ? S.parts.map((p, i) => (p.g === S.grp ? i : -1)).filter(i => i >= 0) : S.sel >= 0 && S.parts[S.sel] ? [S.sel] : []);
function groupBox() {
  const b = new THREE.Box3();
  for (const i of selIdx()) if (meshes[i]) b.expandByObject(meshes[i]);
  if (b.isEmpty()) return null;
  const c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3());
  return { x: c.x, y: c.y, z: c.z, w: z.x, h: z.y, d: z.z, rx: 0, ry: 0, rz: 0, group: true };
}
function pick(i, alt) { // select part i (or its whole group)
  S.sel = i; S.picked.clear();
  S.grp = !alt && S.parts[i]?.g ? S.parts[i].g : null;
  drawOutline(); drawExplorer(); drawProps();
}
let undoStack = [], redoStack = [];
const snapshot = () => JSON.stringify({ parts: S.parts, settings: S.settings });
function remember() { undoStack.push(snapshot()); if (undoStack.length > 80) undoStack.shift(); redoStack = []; S.dirty = true; status(); }
function restore(json) { const o = JSON.parse(json); S.parts = o.parts; S.settings = o.settings; S.picked.clear(); S.sel = Math.min(S.sel, S.parts.length - 1); if (S.grp && !S.parts.some(p => p.g === S.grp)) S.grp = null; rebuild(); S.dirty = true; status(); }
const status = (msg) => { $("st-status").textContent = msg || (live?.active ? "Live: changes save for everyone" : S.dirty ? "Unsaved changes" : S.id ? "Saved" : ""); };

const DEFAULT_SIZE = {
  normal: [4, 1, 4], spawn: [6, 1, 6], checkpoint: [4, 1, 4], finish: [6, 1, 6], kill: [4, 0.6, 1],
  bounce: [3, 0.5, 3], speed: [3, 0.5, 3], move: [3, 1, 3], spin: [6, 0.4, 0.5], fade: [3, 1, 3], coin: [1, 1, 0.3],
  teleport: [3, 0.5, 3], conveyor: [4, 0.5, 10], ladder: [3, 10, 0.6], sign: [3, 0.5, 3], lowgrav: [12, 12, 12],
};

// ---------- 3D view ----------
const view = $("st-view"), canvas = $("st-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 1.5));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.position.set(40, 80, 30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 300 });
scene.add(sun);
const grid = new THREE.GridHelper(200, 100, 0x4f7cff, 0x3a3d48);
grid.material.transparent = true; grid.material.opacity = 0.35;
scene.add(grid);
const lavaPlane = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.85 }));
lavaPlane.rotation.x = -Math.PI / 2; scene.add(lavaPlane);
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffd54a, depthTest: false }));
outline.renderOrder = 5; outline.visible = false; scene.add(outline);
let meshes = [];

const cam = { target: new THREE.Vector3(0, 0, 0), yaw: 0.8, pitch: 0.6, dist: 40 };
function placeCamera() {
  camera.position.set(
    cam.target.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
    cam.target.y + Math.sin(cam.pitch) * cam.dist,
    cam.target.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
  camera.lookAt(cam.target);
}

function rebuild() {
  meshes.forEach(m => scene.remove(m));
  meshes = S.parts.map((p, i) => {
    const m = partMesh(THREE, p);
    if (p.t === "spin") m.rotation.y = 0.4;
    m.userData.i = i;
    scene.add(m);
    return m;
  });
  scene.background = new THREE.Color(S.settings.sky);
  lavaPlane.visible = S.settings.lava;
  lavaPlane.position.y = S.settings.lavaY;
  if (S.sel >= S.parts.length) S.sel = -1;
  drawOutline(); drawExplorer(); drawProps();
  $("st-count").textContent = `(${S.parts.length}/${MAX_PARTS})`;
  if (!applying) { live?.push("parts"); live?.push("settings"); }
  drawPeers();
}
function refreshPart(i) { // faster than rebuild() for edits to one part
  const p = S.parts[i];
  scene.remove(meshes[i]);
  const m = partMesh(THREE, p);
  if (p.t === "spin") m.rotation.y = 0.4;
  m.userData.i = i;
  scene.add(m); meshes[i] = m;
  drawOutline();
  if (!applying) live?.push("parts");
}
// ---------- Team Create (see studio-live.js) ----------
let live = null, applying = false, peers = [], peerLines = [];
const isOwner = () => !S.owner || S.owner === user?.uid;
/** Colored outlines around what the other people editing have selected. */
function drawPeers() {
  peerLines.forEach(l => scene.remove(l)); peerLines = [];
  for (const pr of peers) {
    const p = S.parts[pr.sel];
    if (pr.sel == null || !p) continue;
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(p.w + 0.12, p.h + 0.12, p.d + 0.12)), new THREE.LineBasicMaterial({ color: pr.color, depthTest: false }));
    l.position.set(p.x, p.y, p.z); l.rotation.set((p.rx || 0) * Math.PI / 180, (p.ry || 0) * Math.PI / 180, (p.rz || 0) * Math.PI / 180, "YXZ");
    l.renderOrder = 998; scene.add(l); peerLines.push(l);
  }
}
function drawPeople() {
  const el = $("st-people"); if (!el) return;
  el.innerHTML = peers.map(p => `<span class="st-person" style="background:${p.color}" title="${esc(p.n)} is editing">${esc(p.n[0].toUpperCase())}</span>`).join("")
    + (live?.active ? `<span class="st-live">● Team Create</span>` : "");
}
function goLive() {
  live?.stop();
  live = startLive({
    owner: S.owner, id: S.id, me: user.uid, name: profile?.username || "Player",
    fields: ["parts", "settings", "title", "desc", "assets", "passes"],
    get: f => f === "parts" ? S.parts : f === "settings" ? S.settings : f === "title" ? $("st-title").value.trim() : f === "desc" ? S.desc
      : f === "assets" ? (Object.keys(S.assets).length ? S.assets : null) : S.passes,
    apply(f, v) {
      applying = true;
      try {
        if (f === "parts") { S.parts = cleanParts(v); S.picked.clear(); if (S.sel >= S.parts.length) S.sel = -1; if (S.grp && !S.parts.some(p => p.g === S.grp)) S.grp = null; rebuild(); }
        if (f === "settings") { S.settings = cleanSettings(v); rebuild(); }
        if (f === "title") $("st-title").value = v || "";
        if (f === "desc") { S.desc = v || ""; if (S.sel < 0) drawProps(); }
        if (f === "assets") { S.assets = v || {}; registerMedia(S.assets); drawUploads(); rebuild(); }
        if (f === "passes") { S.passes = cleanPasses(v); if (S.sel < 0) drawProps(); }
      } finally { applying = false; }
    },
    onPeople(list) { peers = list; drawPeople(); drawPeers(); },
    onMembers(m) { S.members = m; drawPeople(); get(ref(db, `studio/${S.owner}/${S.id}/invited`)).then(x => { S.invited = x.val() || {}; }).catch(() => {}); },
    onActive(on) { if (on) { S.dirty = false; status(); } drawPeople(); },
  });
}

function drawOutline() {
  live?.select(S.grp || multi() ? null : S.sel >= 0 ? S.sel : null);
  const p = S.parts[S.sel];
  outline.visible = !!p;
  const gb = p && (S.grp || multi()) && groupBox();
  if (gb) { outline.position.set(gb.x, gb.y, gb.z); outline.scale.set(gb.w + 0.1, gb.h + 0.1, gb.d + 0.1); outline.rotation.set(0, 0, 0); }
  else if (p) {
    outline.position.set(p.x, p.y, p.z); outline.scale.set(p.w + 0.05, p.h + 0.05, p.d + 0.05);
    outline.rotation.set((p.rx || 0) * Math.PI / 180, (p.ry || 0) * Math.PI / 180, (p.rz || 0) * Math.PI / 180, "YXZ");
  }
}

// ---------- picking & dragging ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const setRay = e => {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
};
const snapV = v => { const s = +$("st-snap").value; return Math.round(v / s) * s; };

// ---------- building tools (Select / Move / Scale / Rotate, see studio-tools.js) ----------
let before = null, groupStart = [];
const tools = createTools({
  scene, camera, canvas, host: view,
  getBox: () => { const p = S.parts[S.sel]; if (p && (S.grp || multi())) return groupBox(); return p ? { x: p.x, y: p.y, z: p.z, w: p.w, h: p.h, d: p.d, rx: p.rx || 0, ry: p.ry || 0, rz: p.rz || 0 } : null; },
  selMeshes: () => selIdx().map(i => meshes[i]).filter(Boolean),
  pickables: () => meshes,
  moveSnap: () => +$("st-snap").value,
  begin: () => { before = snapshot(); groupStart = selIdx().map(i => [i, S.parts[i].x, S.parts[i].y, S.parts[i].z]); },
  setBox: (box, start) => {
    const p = S.parts[S.sel];
    if (!p) return;
    if (box.group) { // a group: slide every part in it by the same amount
      const r = v => Math.round(v * 1000) / 1000, dx = r(box.x - start.x), dy = r(box.y - start.y), dz = r(box.z - start.z);
      for (const [i, x, y, z] of groupStart) { const q = S.parts[i]; q.x = r(x + dx); q.y = r(y + dy); q.z = r(z + dz); meshes[i].position.set(q.x, q.y, q.z); }
      drawOutline();
      return;
    }
    Object.assign(p, { x: box.x, y: box.y, z: box.z, w: box.w, h: box.h, d: box.d });
    for (const k of ["rx", "ry", "rz"]) { if (box[k]) p[k] = box[k]; else delete p[k]; }
    refreshPart(S.sel);
    syncPropsInputs();
  },
  end: changed => { if (changed) { undoStack.push(before); redoStack = []; S.dirty = true; status(); drawProps(); } },
  onToolbox: () => { toolbox.toggle(); tools.markToolbox(toolbox.open); },
});
// ---------- toolbox (ready-made models, see studio-toolbox.js) ----------
const toolbox = createToolbox(view, {
  canvas,
  onClose: () => tools.markToolbox(false),
  getSelectionParts: () => selIdx().map(i => { const q = { ...S.parts[i] }; delete q.g; return q; }),
  onPick: (model, cx, cy) => {
    const list = modelParts(model);
    if (S.parts.length + list.length > MAX_PARTS) return toast(`A game can have up to ${MAX_PARTS} parts.`, "err");
    const r = canvas.getBoundingClientRect();
    const s = tools.surfaceAt(cx ?? r.left + r.width / 2, cy ?? r.top + r.height / 2);
    const at = s ? s.point : cam.target.clone();
    if (s && s.normal.y < 0.5) at.addScaledVector(s.normal, 3); // dropped on a wall: put it in front of it
    const oy = s && s.normal.y >= 0.5 ? at.y : 0;
    remember();
    const g = list.length > 1 ? `${model.n}#${Date.now().toString(36)}` : undefined;
    for (const p of list) { const q = { ...p, x: p.x + snapV(at.x), y: Math.round((p.y + oy) * 1000) / 1000, z: p.z + snapV(at.z), c: p.c || PART_TYPES[p.t].color }; delete q.g; if (g) q.g = g; S.parts.push(q); }
    S.sel = S.parts.length - 1; S.grp = g || null;
    rebuild();
    toast(`Added ${model.n}`);
  },
});
$("st-toolbox").onclick = () => { toolbox.toggle(true); tools.markToolbox(true); };
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__st = { tools, toolbox, camera, cam, get S() { return S; }, meshes: () => meshes }; // for the automated tests

let drag = null;
canvas.addEventListener("contextmenu", e => e.preventDefault());
canvas.addEventListener("pointerdown", e => {
  canvas.setPointerCapture(e.pointerId);
  setRay(e);
  // a handle (arrow / ball / ring) of the selected part?
  if (tools.down(e)) { drag = { mode: "tool" }; return; }
  const hit = ray.intersectObjects(meshes, false)[0];
  // Shift-click a part: add it to the selection (or take it out). Dragging then moves them all.
  if (e.button === 0 && e.shiftKey && hit) {
    const i = hit.object.userData.i, p = S.parts[i];
    const these = p.g && !e.altKey ? S.parts.map((q, j) => (q.g === p.g ? j : -1)).filter(j => j >= 0) : [i];
    const set = new Set(selIdx()), had = these.every(j => set.has(j));
    for (const j of these) had ? set.delete(j) : set.add(j);
    setPicked(set, had ? null : i);
    if (!had) { tools.grabBody(e); drag = { mode: "tool" }; }
    return;
  }
  // left-click a part: select it, and dragging slides it around (onto other parts)
  if (e.button === 0 && !e.shiftKey && hit) {
    const i = hit.object.userData.i, p = S.parts[i];
    const already = e.altKey ? S.sel === i && !S.grp : (p.g ? S.grp === p.g : S.sel === i && !S.grp);
    if (!already) pick(i, e.altKey);
    tools.grabBody(e);
    drag = { mode: "tool" };
    return;
  }
  const mode = e.button === 2 ? "orbit" : e.button === 1 || e.shiftKey ? "pan" : "maybe";
  drag = { mode, x: e.clientX, y: e.clientY, moved: false };
});
canvas.addEventListener("pointermove", e => {
  if (!drag) return;
  if (drag.mode === "tool") { tools.move(e); return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  if (drag.mode === "maybe" && drag.moved) drag.mode = "orbit";
  if (drag.mode === "orbit") {
    cam.yaw -= dx * 0.006; cam.pitch = Math.max(0.05, Math.min(1.5, cam.pitch + dy * 0.005));
  } else if (drag.mode === "pan") panView(dx, dy);
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener("pointerup", () => {
  if (!drag) return;
  if (drag.mode === "tool") tools.up();
  else if (drag.mode === "maybe" && !drag.moved) { S.sel = -1; S.grp = null; S.picked.clear(); drawOutline(); drawExplorer(); drawProps(); } // clicked empty space
  drag = null;
});
// the scroll wheel (middle button): stop the browser's auto-scroll so dragging with it pans the view
canvas.addEventListener("mousedown", e => { if (e.button === 1) e.preventDefault(); });
canvas.addEventListener("auxclick", e => { if (e.button === 1) e.preventDefault(); });
// Pan along the screen itself: drag left/right moves sideways, up/down moves up and down
// (camera.matrixWorld's first two columns are the screen's right and up directions in the world)
function panView(dx, dy) {
  const k = cam.dist * 0.0018;
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  cam.target.addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
  cam.target.y = Math.max(-100, Math.min(600, cam.target.y));
}
// put the selected part's numbers into the Properties boxes (while you drag it with a tool), without redrawing
// the panel, so it stays smooth. The box you're typing in is left alone.
function syncPropsInputs() {
  const p = S.parts[S.sel]; if (!p || S.grp || multi()) return;
  for (const inp of $("st-props").querySelectorAll('input[type="number"][data-k]')) {
    if (inp === document.activeElement) continue;
    const k = inp.dataset.k, v = p[k] ?? (k === "rx" || k === "ry" || k === "rz" ? 0 : null);
    if (typeof v === "number") inp.value = Math.round(v * 1000) / 1000;
  }
}
// several parts picked (or one: then it's a normal selection)
function setPicked(set, last) {
  S.grp = null;
  if (set.size <= 1) { S.picked.clear(); const only = [...set][0]; S.sel = only ?? -1; }
  else { S.picked = set; S.sel = last != null && set.has(last) ? last : [...set][set.size - 1]; }
  drawOutline(); drawExplorer(); drawProps();
}
canvas.addEventListener("wheel", e => { e.preventDefault(); cam.dist = Math.max(4, Math.min(300, cam.dist * (e.deltaY > 0 ? 1.12 : 0.89))); }, { passive: false });

// keyboard
addEventListener("keydown", e => {
  if (!$("st-test-layer").hidden || e.target.closest("input,textarea,select")) return;
  const p = S.parts[S.sel], step = +$("st-snap").value;
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); return redo(); }
  if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); return save(); }
  if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); return duplicate(); }
  if (mod && e.key.toLowerCase() === "c") { e.preventDefault(); return copySel(); }
  if (mod && e.key.toLowerCase() === "v") { e.preventDefault(); return pasteClip(); }
  if ((e.key === "Delete" || e.key === "Backspace") && p) { e.preventDefault(); return removeSel(); }
  if (e.key === "Escape") { S.sel = -1; S.grp = null; S.picked.clear(); drawOutline(); drawExplorer(); drawProps(); return; }
  if (e.key.toLowerCase() === "f" && p) { cam.target.set(p.x, p.y, p.z); return; }
  if (p && (e.key.toLowerCase() === "q" || e.key.toLowerCase() === "e")) {
    remember();
    for (const i of selIdx()) { const q = S.parts[i]; q.y = Math.round((q.y + (e.key.toLowerCase() === "e" ? step : -step)) * 100) / 100; refreshPart(i); }
    drawProps(); return;
  }
  if (p && (S.grp || multi())) return;
  if (p && e.key.toLowerCase() === "r") { remember(); [p.w, p.d] = [p.d, p.w]; refreshPart(S.sel); drawProps(); return; }
  const pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1], a: [-1, 0], d: [1, 0], w: [0, 1], s: [0, -1] }[e.key];
  if (pan) {
    const right = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)), fwd = new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    cam.target.addScaledVector(right, pan[0] * 2).addScaledVector(fwd, pan[1] * 2);
  }
});

// ---------- editing ----------
function insert(t) {
  if (S.parts.length >= MAX_PARTS) return toast(`A game can have up to ${MAX_PARTS} parts.`, "err");
  remember();
  const [w, h, d] = DEFAULT_SIZE[t];
  const base = S.parts[S.sel];
  let x = snapV(cam.target.x), z = snapV(cam.target.z), y = h / 2;
  if (base) { x = base.x; z = base.z + snapV(base.d / 2 + d / 2 + 3); y = base.y + (base.h - h) / 2; }
  const p = { t, x, y: Math.round(y * 100) / 100, z, w, h, d, c: PART_TYPES[t].color };
  if (t === "coin") p.y = (base ? base.y + base.h / 2 : 0) + 1.5;
  if (t === "move") { p.ax = "x"; p.dist = 3; p.spd = 1; }
  if (t === "spin") { p.spd = 1.6; p.y = (base ? base.y + base.h / 2 : 0) + 0.6; if (base) p.z = base.z; }
  if (t === "bounce") p.pw = 26;
  if (t === "teleport") p.ch = 1;
  if (t === "conveyor") { p.dir = "z+"; p.spd = 8; }
  if (t === "sign") p.txt = "Welcome to my game!";
  if (t === "lowgrav") p.y = h / 2;
  S.parts.push(p);
  S.sel = S.parts.length - 1;
  rebuild();
}
/** A part showing an uploaded 3D model or picture. */
async function insertMedia(a) {
  if (S.parts.length >= MAX_PARTS) return toast(`A game can have up to ${MAX_PARTS} parts.`, "err");
  // put each new one a little to the side of the last, so they don't all land in the same spot
  const n = S.parts.filter(q => q.model || q.sprite).length;
  const x = snapV(cam.target.x + (n % 4) * 7 - 10), z = snapV(cam.target.z + Math.floor(n / 4) * 7 + 6);
  let p;
  if (a.t === "model") { const [w, h, d] = await modelSize(THREE, a.n); p = { t: "normal", model: a.n, x, y: h / 2, z, w, h, d, c: "#ffffff" }; }
  else { const k = (a.w || 1) / (a.h || 1), h = 4; p = { t: "normal", sprite: a.n, x, y: h / 2, z, w: Math.round(h * k * 10) / 10, h, d: 0.2, c: "#ffffff", nc: true }; }
  remember();
  S.parts.push(cleanParts([p])[0]);
  S.sel = S.parts.length - 1; S.grp = null;
  rebuild();
  toast(a.t === "model" ? `Added ${esc(a.n)}. Drag it, or use the Scale tool (3) to resize it.` : `Added the picture ${esc(a.n)}.`);
}
// ---------- Mesh art (made of points and faces, see meshedit.js) ----------
function makeMesh() {
  openMeshEditor({ mesh: startMesh(), name: "new mesh", onSave: m => {
    let a;
    try { a = addMeshAsset(S.assets, m); } catch (e) { return toast(esc(e.message), "err"); }
    S.dirty = true; status(); live?.push("assets");
    drawUploads();
    insertMedia(a);
  } });
}
function editMesh(id) {
  const a = S.assets[id], m = a && meshOfAsset(a);
  if (!m) return toast("That mesh couldn't be opened.", "err");
  openMeshEditor({ mesh: m, name: a.n, onSave: m2 => {
    remember();
    const k = updateMeshAsset(S.assets, id, m2);
    // parts showing this mesh grow or shrink with it, so the new shape isn't squashed into the old box
    const fit = v => Math.max(0.2, Math.min(200, Math.round(v * 100) / 100));
    for (const p of S.parts) if (p.model === a.n) { p.w = fit(p.w * k[0]); p.h = fit(p.h * k[1]); p.d = fit(p.d * k[2]); }
    S.dirty = true; status(); live?.push("assets");
    rebuild(); drawUploads(); drawProps();
    toast(`Saved ${esc(a.n)}`);
  } });
}
$("st-newmesh").onclick = makeMesh;
function drawUploads() {
  const list = Object.entries(S.assets).filter(([, a]) => a.t === "image" || a.t === "model");
  $("st-uploads").innerHTML = list.map(([id, a]) => `<div class="st-up">
      <div class="st-up-prev">${a.t === "image" ? `<img src="${a.d}" alt="">` : `<span>${isMesh(a) ? "🔷" : "🧊"}</span>`}</div>
      <div class="st-up-info"><b title="${esc(a.n)}">${esc(a.n)}</b><small>${a.t === "image" ? "Picture" : isMesh(a) ? "Mesh art" : "3D model · " + esc(a.f)}</small></div>
      <div class="st-up-btns"><button class="st-btn small" data-umedia="${id}" title="${a.t === "image" ? "Stand the picture up in the world (a 2D model)" : "Put the model in the world"}">Add</button>
      ${isMesh(a) ? `<button class="st-btn small" data-umesh="${id}" title="Change the points and faces of this mesh">Edit</button>` : ""}
      ${a.t === "image" ? `<button class="st-btn small" data-utex="${id}" title="Put this picture on the selected part">On part</button>` : ""}
      <button class="st-btn small st-danger" data-udel="${id}" title="Delete">✕</button></div></div>`).join("") || `<p class="muted st-empty">Upload pictures (textures, decals) or 3D models from Blender / Blockbench.</p>`;
}
$("st-upload").onchange = async e => {
  for (const f of e.target.files) {
    try { const a = await addMedia(S.assets, f); toast(`Uploaded ${esc(a.n)}`); S.dirty = true; status(); live?.push("assets"); }
    catch (err) { toast(esc(err.message), "err"); }
  }
  e.target.value = "";
  drawUploads();
};
$("st-uploads").onclick = e => {
  const add = e.target.closest("[data-umedia]"), tex = e.target.closest("[data-utex]"), del = e.target.closest("[data-udel]"), mesh = e.target.closest("[data-umesh]");
  if (add) insertMedia(S.assets[add.dataset.umedia]);
  if (mesh) editMesh(mesh.dataset.umesh);
  if (tex) {
    const p = S.parts[S.sel], a = S.assets[tex.dataset.utex];
    if (!p || S.grp) return toast("Select a part first, then press On part.", "err");
    remember(); p.tex = a.n; p.ts = p.ts || 4; refreshPart(S.sel); drawProps();
  }
  if (del) {
    const a = S.assets[del.dataset.udel];
    if (!confirm(`Delete ${a.n}? Parts using it go back to plain blocks.`)) return;
    remember();
    for (const p of S.parts) { if (p.tex === a.n) delete p.tex; if (p.model === a.n) delete p.model; if (p.sprite === a.n) delete p.sprite; }
    delete S.assets[del.dataset.udel]; S.dirty = true; live?.push("assets");
    rebuild(); drawUploads();
  }
};

// Duplicate (Ctrl+D) and paste (Ctrl+V) put the copy in exactly the same spot, and select it, like Roblox:
// drag it (or use the Move arrows) to move the copy away from the original.
function addCopies(list) {
  if (!list.length) return;
  if (S.parts.length + list.length > MAX_PARTS) return toast(`A game can have up to ${MAX_PARTS} parts.`, "err");
  remember();
  const regroup = new Map();   // copied groups become new groups (so the copy moves on its own)
  const start = S.parts.length;
  for (const p of list) {
    const q = { ...p }; delete q.id;
    if (q.g) { if (!regroup.has(q.g)) regroup.set(q.g, `${groupName(q.g)}#${Date.now().toString(36)}${regroup.size}`); q.g = regroup.get(q.g); }
    S.parts.push(cleanParts([q])[0] || q);
  }
  const made = new Set(list.map((_, k) => start + k));
  rebuild();
  // select what was just made: a whole group, several parts, or one part
  const gs = new Set([...made].map(i => S.parts[i].g));
  if (gs.size === 1 && [...gs][0] && S.parts.every((p, i) => p.g !== [...gs][0] || made.has(i))) { S.picked.clear(); S.sel = start; S.grp = [...gs][0]; drawOutline(); drawExplorer(); drawProps(); }
  else setPicked(made, S.parts.length - 1);
}
function duplicate() { addCopies(selIdx().map(i => S.parts[i])); }
// The clipboard is kept in this browser (localStorage), so you can copy in one game (or in Advanced mode) and paste in another.
const CLIP = "bh-studio-clip";
function copySel() {
  const idx = selIdx();
  if (!idx.length) return toast("Select something to copy first.", "err");
  try { localStorage.setItem(CLIP, JSON.stringify({ parts: idx.map(i => S.parts[i]) })); } catch { return toast("Couldn't copy (your browser's storage is full).", "err"); }
  toast(`Copied ${idx.length} part${idx.length === 1 ? "" : "s"}`);
}
function pasteClip() {
  let c = null; try { c = JSON.parse(localStorage.getItem(CLIP) || "null"); } catch {}
  if (!c?.parts?.length) return toast(c?.nodes?.length ? "That has scripts or GUIs in it: those only paste in Advanced mode." : "Copy something first (Ctrl+C).", "err");
  addCopies(cleanParts(c.parts));
}
function removeSel() {
  if (S.sel < 0) return;
  remember();
  const gone = new Set(selIdx());
  S.parts = S.parts.filter((_, i) => !gone.has(i));
  S.sel = -1; S.grp = null; S.picked.clear();
  rebuild();
}
function undo() { const s = undoStack.pop(); if (!s) return; redoStack.push(snapshot()); restore(s); }
function redo() { const s = redoStack.pop(); if (!s) return; undoStack.push(snapshot()); restore(s); }

// ---------- panels ----------
$("st-insert").innerHTML = Object.entries(PART_TYPES).map(([k, v]) =>
  `<button class="st-ins" data-ins="${k}" title="${esc(v.desc)}"><i style="background:${v.color}"></i>${v.label}</button>`).join("");
$("st-insert").onclick = e => { const b = e.target.closest("[data-ins]"); if (b) insert(b.dataset.ins); };

function drawExplorer() {
  const counts = {};
  $("st-explorer").innerHTML = S.parts.map((p, i) => {
    counts[p.t] = (counts[p.t] || 0) + 1;
    const on = multi() ? S.picked.has(i) : S.grp ? p.g === S.grp : i === S.sel;
    return `<button class="st-row ${on ? "sel" : ""}" data-pick="${i}"><i style="background:${p.c}"></i>${PART_TYPES[p.t].label} ${counts[p.t]}${p.g ? `<small class="st-grp">${esc(groupName(p.g))}</small>` : ""}</button>`;
  }).join("") || `<p class="muted st-empty">No parts yet. Insert one!</p>`;
  $("st-explorer").querySelector(".sel")?.scrollIntoView({ block: "nearest" });
}
$("st-explorer").onclick = e => {
  const b = e.target.closest("[data-pick]"); if (!b) return;
  if (e.shiftKey) { const i = +b.dataset.pick, set = new Set(selIdx()); set.has(i) ? set.delete(i) : set.add(i); return setPicked(set, i); }
  S.sel = +b.dataset.pick; S.grp = null; S.picked.clear(); const p = S.parts[S.sel];
  cam.target.set(p.x, p.y, p.z);
  drawOutline(); drawExplorer(); drawProps();
};

const field = (k, label, v, step = 0.5, min = -500, max = 500) =>
  `<label class="st-f"><span>${label}</span><input type="number" data-k="${k}" value="${v}" step="${step}" min="${min}" max="${max}"></label>`;
function drawProps() {
  const el = $("st-props"), p = S.parts[S.sel];
  if (!p) {
    el.innerHTML = `<h3>Game settings</h3>
      <label class="st-f wide"><span>Description</span><textarea id="st-desc" maxlength="400" rows="4" placeholder="What's your game about?">${esc(S.desc)}</textarea></label>
      <div class="st-f wide"><span>Sky color</span><div class="st-colors">${["#8fd2ff", "#ffd1e8", "#7cc7ff", "#1e1b4b", "#3a1730", "#bbf7d0", "#fde68a", "#0f172a"].map(c => `<button class="sw ${S.settings.sky === c ? "sel" : ""}" style="background:${c}" data-sky="${c}"></button>`).join("")}
        <label class="sw custom"><input type="color" id="st-sky" value="${S.settings.sky}"></label></div></div>
      <label class="st-f wide"><span>Lighting</span><select id="st-light">${[["day", "Daytime"], ["sunset", "Sunset"], ["night", "Night"]].map(([k, l]) => `<option value="${k}" ${S.settings.light === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="st-f wide"><span>How do players win?</span><select id="st-win"><option value="finish" ${S.settings.win === "finish" ? "selected" : ""}>Reach a Finish part</option><option value="coins" ${S.settings.win === "coins" ? "selected" : ""}>Collect every coin</option></select></label>
      <label class="st-f wide"><span>Camera</span><select id="st-cam">${Object.entries(CAMERA_MODES).map(([k, l]) => `<option value="${k}" ${S.settings.cam === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="st-check"><input type="checkbox" id="st-lava" ${S.settings.lava ? "checked" : ""}> Lava floor (touching it resets you)</label>
      <label class="st-f wide"><span>Shift lock key</span><select id="st-slkey">${Object.entries(SHIFT_KEYS).map(([k, l]) => `<option value="${k}" ${S.settings.slKey === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label class="st-check"><input type="checkbox" id="st-invis" ${S.settings.invis !== false ? "checked" : ""}> Allow invisible avatars (hidden body parts and see-through pixels from Body Paint)</label>
      ${S.settings.lava ? field("lavaY", "Lava height", S.settings.lavaY, 0.5, -50, 200).replace('data-k="lavaY"', 'id="st-lavay"') : ""}
      <h3 style="margin-top:16px">Thumbnail</h3><div id="st-thumb" class="tm"></div>
      <h3 style="margin-top:16px">Gamepasses</h3><div id="st-passes"></div>
      <button class="st-btn" style="margin-top:12px" id="st-to-adv">Switch this game to Advanced mode (Lua scripting)</button>
      <div class="st-tips"><b>Tips</b><ul>
        <li>Add a <b>Spawn</b> so players know where to start.</li>
        <li>Add a <b>Finish</b> to get a timer and a leaderboard.</li>
        <li>Players can jump about 2.5 high and 6 across.</li>
        <li>Press <b>▶ Test</b> to play your game before publishing.</li></ul></div>`;
    $("st-desc").oninput = e => { S.desc = e.target.value; S.dirty = true; status(); live?.push("desc"); };
    el.querySelectorAll("[data-sky]").forEach(b => (b.onclick = () => { remember(); S.settings.sky = b.dataset.sky; rebuild(); }));
    $("st-sky").onchange = e => { remember(); S.settings.sky = e.target.value; rebuild(); };
    $("st-lava").onchange = e => { remember(); S.settings.lava = e.target.checked; rebuild(); };
    const ly = $("st-lavay"); if (ly) ly.onchange = () => { remember(); S.settings.lavaY = +ly.value || 0; rebuild(); };
    $("st-light").onchange = e => { remember(); S.settings.light = e.target.value; };
    $("st-win").onchange = e => { remember(); S.settings.win = e.target.value; };
    $("st-cam").onchange = e => { remember(); S.settings.cam = e.target.value; S.settings.camSet = true; };
    $("st-slkey").onchange = e => { remember(); S.settings.slKey = e.target.value; S.dirty = true; status(); };
    $("st-invis").onchange = e => { remember(); S.settings.invis = e.target.checked; S.dirty = true; status(); };
    passEditor($("st-passes"), S.passes, list => { S.passes = list; S.dirty = true; status(); live?.push("passes"); });
    thumbEditor($("st-thumb"), S.thumb, { snapshot: thumbnail, onChange: st => { if (!S.thumb && st.auto && !st.base && !st.title?.text) return; if (JSON.stringify(st) !== JSON.stringify(S.thumb)) { S.thumb = st; S.dirty = true; status(); } } });
    $("st-to-adv").onclick = () => switchMode("advanced");
    return;
  }
  if (multi()) {
    const n = selIdx().length;
    el.innerHTML = `<h3>${n} parts picked</h3><p class="muted st-desc">Shift-click parts to add or remove them. Drag one of them (or use the Move arrows) to move them all. Ctrl+C copies them, Ctrl+V pastes a copy in the same spot.</p>
      <div class="st-f wide"><span>Color (all of them)</span><div class="st-colors">${PALETTE.map(c => `<button class="sw" style="background:${c}" data-mcol="${c}"></button>`).join("")}</div></div>
      <div class="st-btns">
        <button class="st-btn" data-mact="group">Group them</button>
        <button class="st-btn" data-mact="dup">Duplicate</button>
        <button class="st-btn st-danger" data-mact="del">Delete</button>
      </div>`;
    el.querySelectorAll("[data-mcol]").forEach(b => (b.onclick = () => { remember(); for (const i of selIdx()) { S.parts[i].c = b.dataset.mcol; refreshPart(i); } drawExplorer(); }));
    el.querySelector('[data-mact="group"]').onclick = () => { remember(); const g = `Group#${Date.now().toString(36)}`; for (const i of selIdx()) S.parts[i].g = g; S.picked.clear(); S.grp = g; rebuild(); };
    el.querySelector('[data-mact="dup"]').onclick = duplicate;
    el.querySelector('[data-mact="del"]').onclick = removeSel;
    return;
  }
  if (S.grp) {
    const n = selIdx().length;
    el.innerHTML = `<h3>📦 ${esc(groupName(S.grp))}</h3><p class="muted st-desc">A group of ${n} parts from the Toolbox. They move together: drag it, or use the Move arrows.</p>
      <p class="muted st-desc">Alt-click one part (or pick it in the Parts list) to change just that part.</p>
      <div class="st-btns">
        <button class="st-btn" data-gact="ungroup">Ungroup</button>
        <button class="st-btn" data-gact="dup">Duplicate</button>
        <button class="st-btn st-danger" data-gact="del">Delete</button>
      </div>`;
    el.querySelector('[data-gact="ungroup"]').onclick = () => { remember(); for (const i of selIdx()) delete S.parts[i].g; S.grp = null; rebuild(); };
    el.querySelector('[data-gact="dup"]').onclick = duplicate;
    el.querySelector('[data-gact="del"]').onclick = removeSel;
    return;
  }
  const T = PART_TYPES[p.t];
  el.innerHTML = `<h3>${T.label}</h3><p class="muted st-desc">${esc(T.desc)}</p>
    <label class="st-f wide"><span>Type</span><select data-k="t">${Object.entries(PART_TYPES).map(([k, v]) => `<option value="${k}" ${k === p.t ? "selected" : ""}>${v.label}</option>`).join("")}</select></label>
    <div class="st-grid3">${field("x", "X", p.x)}${field("y", "Y", p.y)}${field("z", "Z", p.z)}</div>
    <div class="st-grid3">${field("w", p.t === "spin" ? "Length" : "Width", p.w, 0.5, 0.2, 200)}${field("h", "Height", p.h, 0.5, 0.2, 200)}${field("d", "Depth", p.d, 0.5, 0.2, 200)}</div>
    <div class="st-grid3">${field("rx", "Turn X°", p.rx || 0, 15, -360, 360)}${field("ry", "Turn Y°", p.ry || 0, 15, -360, 360)}${field("rz", "Turn Z°", p.rz || 0, 15, -360, 360)}</div>
    <label class="st-f wide"><span>Shape</span><select data-k="shape">${[["", "Block"], ["ball", "Ball"], ["cylinder", "Cylinder"], ["wedge", "Wedge (ramp)"], ["cornerwedge", "Corner wedge"]].map(([k, l]) => `<option value="${k}" ${(p.shape || "") === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <div class="st-f wide"><span>Color</span><div class="st-colors">${PALETTE.map(c => `<button class="sw ${p.c === c ? "sel" : ""}" style="background:${c}" data-col="${c}"></button>`).join("")}
      <label class="sw custom"><input type="color" data-col-custom value="${p.c}"></label></div></div>
    ${p.t === "move" ? `<div class="st-grid3">
      <label class="st-f"><span>Axis</span><select data-k="ax">${["x", "y", "z"].map(a => `<option ${p.ax === a ? "selected" : ""}>${a}</option>`).join("")}</select></label>
      ${field("dist", "Distance", p.dist, 0.5, 0.5, 50)}${field("spd", "Speed", p.spd, 0.1, 0.1, 5)}</div>` : ""}
    ${p.t === "spin" ? field("spd", "Spin speed", p.spd, 0.1, -6, 6) : ""}
    ${p.t === "bounce" ? field("pw", "Bounce power", p.pw, 1, 8, 60) : ""}
    ${p.t === "teleport" ? field("ch", "Channel (pads with the same number link up)", p.ch, 1, 1, 9) : ""}
    ${p.t === "conveyor" ? `<div class="st-grid3"><label class="st-f"><span>Direction</span><select data-k="dir">${[["z+", "Forward"], ["z-", "Back"], ["x+", "Right"], ["x-", "Left"]].map(([k, l]) => `<option value="${k}" ${p.dir === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>${field("spd", "Speed", p.spd, 1, 1, 30)}</div>` : ""}
    ${p.t === "sign" ? `<label class="st-f wide"><span>Message</span><input type="text" data-k="txt" maxlength="120" value="${esc(p.txt || "")}"></label>` : ""}
    ${p.model ? `<label class="st-f wide"><span>3D model</span><select data-media="model">${Object.values(S.assets).filter(a => a.t === "model").map(a => `<option ${a.n === p.model ? "selected" : ""}>${esc(a.n)}</option>`).join("")}</select></label>` : ""}
    ${p.model && Object.values(S.assets).some(a => a.n === p.model && isMesh(a)) ? `<button class="st-btn st-wide" data-editmesh>✏ Edit mesh art</button>` : ""}
    ${p.sprite ? `<label class="st-f wide"><span>Picture</span><select data-media="sprite">${Object.values(S.assets).filter(a => a.t === "image").map(a => `<option ${a.n === p.sprite ? "selected" : ""}>${esc(a.n)}</option>`).join("")}</select></label>
      <label class="st-check"><input type="checkbox" data-flag="bb" ${p.bb ? "checked" : ""}> Always face the camera (like a tree in an old game)</label>` : ""}
    ${!p.model && !p.sprite ? `<div class="st-f wide"><span>Material</span><div class="st-mats">${Object.entries(MATERIALS).map(([k, m]) => `<button class="st-mat ${(p.mat || "plastic") === k ? "sel" : ""}" data-mat="${k}" title="${m.n}"><img src="${materialSwatch(k, p.c)}" alt=""><small>${m.n}</small></button>`).join("")}</div></div>
    <label class="st-f wide"><span>Texture (an uploaded picture)</span><select data-media="tex"><option value="">None</option>${Object.values(S.assets).filter(a => a.t === "image").map(a => `<option ${a.n === p.tex ? "selected" : ""}>${esc(a.n)}</option>`).join("")}</select></label>
    ${p.tex ? field("ts", "Picture size (studs)", p.ts || 4, 0.5, 0.25, 100) : ""}` : ""}
    <label class="st-check"><input type="checkbox" data-flag="neon" ${p.neon ? "checked" : ""}> Glowing (neon)</label>
    <label class="st-check"><input type="checkbox" data-flag="nc" ${p.nc ? "checked" : ""}> Decoration only (players pass through)</label>
    <label class="st-f wide"><span>See-through</span><input type="range" min="0" max="0.9" step="0.1" value="${p.tr || 0}" data-k="tr"></label>
    <div class="st-btns">
      <button class="st-btn" data-act="rot">Turn 90°</button>
      <button class="st-btn" data-act="dup">Duplicate</button>
      <button class="st-btn st-danger" data-act="del">Delete</button>
    </div>`;
  // number boxes move the part while you type (or click their arrows); one undo step per box you change
  el.querySelectorAll('input[type="number"][data-k]').forEach(inp => inp.addEventListener("input", () => {
    const v = parseFloat(inp.value); if (!Number.isFinite(v)) return;
    if (!inp._rem) { remember(); inp._rem = true; }
    p[inp.dataset.k] = v; Object.assign(p, cleanParts([p])[0]); refreshPart(S.sel);
  }));
  el.querySelectorAll("[data-k]").forEach(inp => (inp.onchange = () => {
    if (!inp._rem) remember(); inp._rem = false;
    const k = inp.dataset.k;
    if (k === "t") {
      p.t = inp.value; p.c = PART_TYPES[p.t].color;
      Object.assign(p, cleanParts([p])[0]);
    } else if (k === "ax" || k === "dir" || k === "txt") p[k] = inp.value;
    else if (k === "shape") { if (inp.value) p.shape = inp.value; else delete p.shape; }
    else p[k] = Number(inp.value) || 0;
    Object.assign(p, cleanParts([p])[0]);
    refreshPart(S.sel); drawExplorer();
    if (k === "t") drawProps();
  }));
  el.querySelectorAll("[data-col]").forEach(b => (b.onclick = () => { remember(); p.c = b.dataset.col; refreshPart(S.sel); drawProps(); drawExplorer(); }));
  el.querySelectorAll("[data-mat]").forEach(b => (b.onclick = () => { remember(); if (b.dataset.mat === "plastic") delete p.mat; else p.mat = b.dataset.mat; refreshPart(S.sel); drawProps(); }));
  el.querySelectorAll("[data-media]").forEach(sl => (sl.onchange = () => { remember(); const k = sl.dataset.media; if (sl.value) { p[k] = sl.value; if (k === "tex") p.ts = p.ts || 4; } else delete p[k]; refreshPart(S.sel); drawProps(); }));
  el.querySelector("[data-col-custom]").onchange = e => { remember(); p.c = e.target.value; refreshPart(S.sel); drawExplorer(); };
  el.querySelectorAll("[data-flag]").forEach(b => (b.onchange = () => { remember(); if (b.checked) p[b.dataset.flag] = true; else delete p[b.dataset.flag]; refreshPart(S.sel); }));
  el.querySelector('[data-act="rot"]').onclick = () => { remember(); [p.w, p.d] = [p.d, p.w]; refreshPart(S.sel); drawProps(); };
  el.querySelector('[data-act="dup"]').onclick = duplicate;
  el.querySelector('[data-act="del"]').onclick = removeSel;
  const em = el.querySelector("[data-editmesh]");
  if (em) em.onclick = () => editMesh(Object.keys(S.assets).find(id => S.assets[id].n === p.model));
}

// ---------- saving, opening, publishing ----------
function load(id, data, owner) {
  S.id = id;
  S.owner = owner || user?.uid || null;
  S.title = data.title || "";
  S.desc = data.desc || "";
  // the Advanced side of this game (scripts, GUIs, lighting...). Beginner doesn't show it, but keeps it, and
  // merges your parts back into it when you switch to Advanced or publish (see studio-tree.js)
  S.tree = data.tree ? cleanTree(data.tree) : null;
  S.parts = cleanParts(data.mode === "advanced" && S.tree ? treeToParts(S.tree) : data.parts);
  S.settings = cleanSettings(data.settings);
  S.pub = !!data.pub;
  S.passes = cleanPasses(data.passes);
  S.thumb = data.thumb && typeof data.thumb === "object" ? data.thumb : null;
  S.assets = data.assets && typeof data.assets === "object" ? data.assets : {};
  registerMedia(S.assets); drawUploads();
  S.sel = -1; S.dirty = false;
  undoStack = []; redoStack = [];
  $("st-title").value = S.title;
  const sp = S.parts.find(p => p.t === "spawn");
  cam.target.set(sp ? sp.x : 0, 0, sp ? sp.z : 0);
  rebuild(); status();
  $("st-publish").textContent = S.pub ? "Update game" : "Publish";
  if (id && user) goLive();
  aiProjectChanged();
}
async function save(quiet) {
  if (!user) return;
  if (!S.owner) S.owner = user.uid;
  const fresh = !S.id;
  if (!S.id) S.id = push(ref(db, `studio/${user.uid}`)).key;
  S.title = $("st-title").value.trim();
  try {
    // update (not set), so the collaborator list and the "published" mark stay as they are
    await update(ref(db, `studio/${S.owner}/${S.id}`), { mode: "beginner", title: S.title, desc: S.desc, parts: S.parts, settings: S.settings, passes: S.passes, thumb: S.thumb, assets: Object.keys(S.assets).length ? S.assets : null, t: Date.now() });
    if (fresh) goLive();
    S.dirty = false; status();
    if (!quiet) toast("Saved!");
  } catch (e) { dbProblem(e); toast("Couldn't save. Check your database rules (see README).", "err"); }
}
$("st-save").onclick = () => save();
// 🧊 the whole map as a Blockbench model (js/bbexport.js). Toolbox models become folders.
$("st-bb").onclick = async () => {
  const { partsToBB, downloadBB } = await import("./bbexport.js");
  const r = partsToBB(S.parts, S.title || "Untitled game");
  if (!r.count) return toast("Add some parts first.", "err");
  toast(`🧊 Saved ${esc(downloadBB(r, S.title || "game"))} · open it in Blockbench (File → Open Model)`);
};
$("st-undo").onclick = undo; $("st-redo").onclick = redo;
$("st-title").oninput = () => { S.dirty = true; status(); live?.push("title"); };
setInterval(() => { if (S.dirty && S.id) save(true); }, 30000);
addEventListener("beforeunload", e => { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });

function thumbnail() {
  return snapshotScene(renderer, scene, camera, { quality: 0.72,
    before: () => { outline.visible = false; grid.visible = false; tools.hide(); },
    after: () => { grid.visible = true; drawOutline(); } });
}

async function publish() {
  S.title = $("st-title").value.trim();
  if (!S.title) { $("st-title").focus(); return toast("Give your game a title first.", "err"); }
  if (!S.parts.some(p => p.t === "spawn")) return toast("Add a Spawn part so players know where to start.", "err");
  if (profile?.guest) return toast("Save your account (on the home page) before publishing games.", "err");
  if (!isOwner()) return toast("Only the game's owner can publish it. Your changes are already saved for them.", "err");
  await save(true);
  const thumb = await finalThumb(S.thumb, thumbnail);
  const id = S.id;
  const passes = {};
  for (const p of S.passes) passes[p.id] = { name: p.name, desc: p.desc, price: p.price, perk: p.perk, color: p.color };
  const meta = { title: S.title, desc: S.desc || "", creator: user.uid, creatorName: profile.username, t: Date.now(), hasFinish: S.parts.some(p => p.t === "finish") || S.settings.win === "coins", noInvis: S.settings.invis === false || null, thumb, passes: S.passes.length ? passes : null };
  try {
    const old = (await get(ref(db, `ugc/games/${id}`))).val();
    if (old) meta.t = old.t || meta.t, meta.updated = Date.now();
    await update(ref(db), { [`ugc/games/${id}`]: meta, [`ugc/maps/${id}`]: S.tree ? { adv: mergeParts(S.tree, S.parts), settings: S.settings, assets: Object.keys(S.assets).length ? S.assets : null } : { parts: S.parts, settings: S.settings, assets: Object.keys(S.assets).length ? S.assets : null }, [`studio/${user.uid}/${id}/pub`]: true });
    S.pub = true;
    $("st-publish").textContent = "Update game";
    showModal(`<h2 class="st-mh">${old ? "Game updated!" : "Published!"}</h2>
      <p class="muted" style="font-weight:700">${esc(S.title)} is live on ${esc(SITE.name)}. Anyone can find it on the home page.</p>
      <img src="${thumb}" alt="" style="width:100%;border-radius:12px;margin:14px 0">
      <div class="st-btns"><a class="btn btn-green" href="games/play.html?id=${encodeURIComponent(id)}">Play it</a>
      <a class="btn btn-ghost" href="index.html">Go home</a><button class="btn btn-ghost" data-close>Keep building</button>
      <button class="btn btn-ghost st-danger" data-unpub>Unpublish</button></div>`);
  } catch (e) { dbProblem(e); toast("Couldn't publish. Check your database rules (see README).", "err"); }
}
async function unpublish() {
  try {
    await update(ref(db), { [`ugc/games/${S.id}`]: null, [`ugc/maps/${S.id}`]: null, [`studio/${user.uid}/${S.id}/pub`]: null });
    S.pub = false; $("st-publish").textContent = "Publish";
    hideModal(); toast("Your game is no longer public.");
  } catch (e) { dbProblem(e); }
}
$("st-publish").onclick = publish;

// ---------- modal ----------
function showModal(html) { $("modal").className = "modal narrow"; $("modal").innerHTML = html; $("modal-back").classList.add("open"); }
function hideModal() { $("modal-back").classList.remove("open"); }
$("modal-back").addEventListener("click", async e => {
  if (e.target.id === "modal-back" || e.target.closest("[data-close]")) return hideModal();
  if (e.target.closest("[data-unpub]")) return unpublish();
  // My Games: download / delete / upload
  if (await projectClick(e, {
    uid: user?.uid, projects, currentId: S.id, mode: "beginner",
    live: () => ({ mode: "beginner", title: $("st-title").value.trim(), desc: S.desc, parts: S.parts, settings: S.settings, passes: S.passes, thumb: S.thumb }),
    open: (id, p) => { if (S.dirty && !confirm("You have unsaved changes. Open the uploaded game anyway?")) return; load(id, p); hideModal(); },
    deleted: id => { if (id === S.id) { const b = getMap("baseplate"); load(null, { parts: b.parts, settings: b.settings }); } },
    refresh: openDialog,
  })) return;
  const n = e.target.closest("[data-new]");
  if (n) {
    if (S.dirty && !confirm("You have unsaved changes. Start something new anyway?")) return;
    const m = getMap(n.dataset.new);
    load(null, { title: n.dataset.new === "baseplate" ? "" : m.title + " (copy)", parts: m.parts, settings: m.settings });
    S.dirty = true; status(); hideModal(); return;
  }
  const o = e.target.closest("[data-openp]");
  if (o && projects[o.dataset.openp]?.mode === "advanced") { location.href = `studio-advanced.html?open=${encodeURIComponent(o.dataset.openp)}`; return; }
  if (o && projects[o.dataset.openp]?.mode === "file") { location.href = `studio-file.html?open=${encodeURIComponent(o.dataset.openp)}`; return; }
  if (o) {
    if (S.dirty && !confirm("You have unsaved changes. Open another game anyway?")) return;
    load(o.dataset.openp, projects[o.dataset.openp]); hideModal();
  }
});
let projects = {};
function openDialog() {
  const list = Object.entries(projects).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
  showModal(`<h2 class="st-mh">My Games</h2>
    <p class="muted" style="font-weight:700;margin-bottom:12px">Start something new:</p>
    <div class="st-templates">
      <button class="st-tpl" data-new="baseplate"><b>Baseplate</b><span>An empty green world</span></button>
      <button class="st-tpl" data-new="candy"><b>Candy Speedway</b><span>A finished obby to remix</span></button>
      <button class="st-tpl" data-new="spiral"><b>Sky Spiral</b><span>Lava floor and a spiral climb</span></button>
      ${uploadButton}
    </div>
    ${list.length ? `<p class="muted" style="font-weight:700;margin:16px 0 8px">Or keep working on: <span style="font-weight:600">(⬇ downloads a copy, 🗑 deletes)</span></p>
    ${projectRows(list, p => `${p.mode === "file" ? "Uploaded game" : p.mode === "advanced" ? "Advanced" : (cleanParts(p.parts)).length + " parts"} · ${p.pub ? "Published" : "Not published"} · ${p.t ? new Date(p.t).toLocaleDateString() : ""}`)}` : ""}`);
}
$("st-open").onclick = () => { if (S.dirty && !live?.active) save(true); location.href = "create.html"; };
// ---------- sharing (Team Create) ----------
$("st-share").onclick = openShare;
function openShare() {
  if (!S.id) return toast("Save your game first.", "err");
  shareDialog({ showModal, owner: S.owner, id: S.id, me: user.uid, myName: profile?.username, title: () => $("st-title").value.trim(), members: () => S.members });
}

// ---------- switching between Beginner and Advanced (the same game) ----------
// Save, mark the game as Advanced (with your parts merged into its tree), and open it in the Advanced editor.
let switching = false;
async function switchMode(to) {
  if (!user || !S.id || switching || to !== "advanced") return;
  switching = true;
  try {
    S.title = $("st-title").value.trim();
    const tree = S.tree ? mergeParts(S.tree, S.parts) : partsToTreeLazy();
    await update(ref(db, `studio/${S.owner}/${S.id}`), { mode: "advanced", tree: await tree, parts: S.parts, title: S.title, desc: S.desc, settings: S.settings, passes: S.passes, thumb: S.thumb, t: Date.now() });
    S.dirty = false;
    location.href = `studio-advanced.html?open=${encodeURIComponent(S.id)}${S.owner !== user.uid ? `&owner=${encodeURIComponent(S.owner)}` : ""}`;
  } catch (e) { switching = false; dbProblem(e); toast("Couldn't switch modes. Your game is still here.", "err"); }
}
// (a game that never had an Advanced side: build one from the parts)
const partsToTreeLazy = () => import("./studio-tree.js").then(m => m.partsToTree(S.parts, S.settings));
// the Beginner / Advanced buttons at the top switch THIS game
document.querySelector('.st-mode a[href="studio-advanced.html"]').addEventListener("click", e => { if (!S.id) return; e.preventDefault(); switchMode("advanced"); });
// if a teammate switches the game to Advanced while you're both in it, follow them (so nobody edits an old copy)
let modeOff = null;
function watchMode() {
  modeOff?.();
  if (!S.id || !S.owner) return;
  modeOff = onValue(ref(db, `studio/${S.owner}/${S.id}/mode`), snap => {
    if (snap.val() !== "advanced" || switching) return;
    switching = true;
    toast("A teammate switched this game to Advanced mode. Opening it there…");
    setTimeout(() => { location.href = `studio-advanced.html?open=${encodeURIComponent(S.id)}${S.owner !== user.uid ? `&owner=${encodeURIComponent(S.owner)}` : ""}`; }, 1800);
  }, () => {});
}

// ---------- test mode ----------
let testWorld = null;
$("st-test").onclick = () => startTest();
let testLog = null;   // while the 🤖 AI helper tests: what happened
async function startTest() {
  if (!S.parts.length) return toast("Add some parts first!", "err");
  $("st-test-layer").hidden = false;
  $("st-test-info").textContent = "";
  let t0 = 0, running = false;
  try {
    testWorld = await startWorld($("st-test-world"), {
      parts: S.parts, settings: S.settings, avatar: profile?.avatar, name: profile?.username,
      hooks: {
        onStart() { running = true; t0 = performance.now(); },
        onCheckpoint(n, total) { toast(`Checkpoint ${n}/${total}`); testLog?.push(`Checkpoint ${n}/${total}`); },
        onCoin(n, total) { $("st-test-info").textContent = `Coins ${n}/${total}`; testLog?.push(`Coin ${n}/${total}`); },
        onMessage(text) { toast(esc(text)); testLog?.push(`Message pad: ${text}`); },
        onFinish() { running = false; toast(`Finished in ${((performance.now() - t0) / 1000).toFixed(2)}s!`); },
        onFrame() { if (running) $("st-test-info").textContent = `${((performance.now() - t0) / 1000).toFixed(1)}s`; },
      },
    });
  } catch (e) { console.error(e); toast("Couldn't start the test.", "err"); testLog?.push("error: the test couldn't start: " + e.message); stopTest(); }
}
function stopTest() { testWorld?.destroy(); testWorld = null; $("st-test-layer").hidden = true; aiPlayStopped(); }

// ---------- 🤖 the AI helper's adapter (see studio-ai.js) ----------
// Parts are described with their number (#0, #1...) so the AI can change or delete them.
const KIND = { spawn: "spawn", checkpoint: "checkpoint", finish: "finish", coin: "coin", kill: "kill", spin: "kill", bounce: "bounce", ladder: "ladder", teleport: "teleport", lowgrav: "zone" };
const aiAdapter = {
  mode: "beginner",
  projectId: () => S.id,
  title: () => $("st-title").value.trim(),
  testing: () => !!testWorld,
  describe() {
    const r = v => Math.round(v * 10) / 10;
    const list = S.parts.slice(0, 300).map((p, i) => {
      const extra = Object.entries(p).filter(([k]) => !["t", "x", "y", "z", "w", "h", "d", "c", "id"].includes(k)).map(([k, v]) => `${k}=${typeof v === "string" ? JSON.stringify(v).slice(0, 40) : v}`).join(" ");
      return `#${i} ${p.t} at (${r(p.x)}, ${r(p.y)}, ${r(p.z)}) size ${r(p.w)}x${r(p.h)}x${r(p.d)} ${p.c}${extra ? " " + extra : ""}`;
    });
    if (S.parts.length > 300) list.push(`…and ${S.parts.length - 300} more parts`);
    const sel = selIdx();
    return [`${S.parts.length} parts (max ${MAX_PARTS}):`, ...(list.length ? list : ["(no parts yet)"]),
      sel.length ? `Selected: ${sel.map(i => "#" + i).join(", ")}` : "", `Settings: ${JSON.stringify({ sky: S.settings.sky, light: S.settings.light, lava: S.settings.lava, lavaY: S.settings.lavaY, win: S.settings.win })}`].join("\n");
  },
  apply({ scripts, ops }) {
    const done = [], errors = [];
    if (scripts.length) errors.push("Beginner mode has no scripts. Switch to Advanced mode to add code.");
    remember();
    const del = new Set();
    for (const op of ops) {
      if (op.addParts) {
        const list = cleanParts((Array.isArray(op.addParts) ? op.addParts : [op.addParts]).map(p => ({ c: undefined, ...p })));
        const room = MAX_PARTS - S.parts.length;
        if (list.length > room) errors.push(`Only room for ${room} more parts.`);
        S.parts.push(...list.slice(0, Math.max(0, room)));
        if (list.length) done.push(`Added ${Math.min(list.length, room)} part${list.length > 1 ? "s" : ""}`);
        if (list.length < (op.addParts.length || 1)) errors.push(`${(op.addParts.length || 1) - list.length} parts had an unknown type (t) and were skipped.`);
      } else if ("setPart" in op) {
        const i = +op.setPart, p = S.parts[i];
        if (!p) { errors.push(`There's no part #${op.setPart}.`); continue; }
        const { setPart, ...rest } = op;
        const q = cleanParts([{ ...p, ...rest }])[0];
        if (q) { S.parts[i] = q; done.push(`Changed part #${i}`); } else errors.push(`Couldn't change part #${i}.`);
      } else if (op.deleteParts) {
        for (const i of [].concat(op.deleteParts)) if (S.parts[+i]) del.add(+i); else errors.push(`There's no part #${i}.`);
      } else if (op.settings && typeof op.settings === "object") {
        S.settings = cleanSettings({ ...S.settings, ...op.settings, camSet: op.settings.cam ? true : S.settings.camSet }); done.push("Changed the game settings");
      } else if (!("test" in op)) errors.push("Didn't understand " + JSON.stringify(op).slice(0, 80));
    }
    if (del.size) { S.parts = S.parts.filter((_, i) => !del.has(i)); done.push(`Deleted ${del.size} part${del.size > 1 ? "s" : ""}`); }   // (deleted last, so the numbers above still match)
    if (!done.length) { undoStack.pop(); return { done, errors }; }
    S.sel = -1; S.grp = null; S.picked.clear(); S.dirty = true;
    rebuild(); status();
    return { done, errors };
  },
  async test(seconds) {
    const reach = jumpCheck(S.parts.map((p, i) => ({ ...p, kind: KIND[p.t] || "block", label: `#${i} ${p.t}` })));
    const problems = [];
    if (!S.parts.some(p => p.t === "spawn")) problems.push("There's no spawn part.");
    if (S.settings.win !== "coins" && !S.parts.some(p => p.t === "finish")) problems.push("There's no finish, so nobody can win.");
    if (!S.parts.length) return { ran: false, problems: ["The game has no parts yet."], lines: [], reach };
    if (testWorld) stopTest();
    testLog = [];
    toast(`🤖 The AI helper is testing your game for ${seconds} seconds…`);
    await startTest();
    await new Promise(r => setTimeout(r, seconds * 1000));
    const lines = testLog; testLog = null;
    if (testWorld) stopTest();
    problems.push(...lines.filter(l => l.startsWith("error:")));
    return { ran: true, problems, lines, reach };
  },
  play: () => startTest(),
};
$("st-stop").onclick = stopTest;
addEventListener("keydown", e => { if (e.key === "Escape" && testWorld) stopTest(); });

// ---------- loop ----------
function frame() {
  requestAnimationFrame(frame);
  if (testWorld) return;
  const w = view.clientWidth, h = view.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
  }
  placeCamera();
  tools.frame();
  renderer.render(scene, camera);
}
frame();

// ---------- start ----------
let started = false;
watchUser((u, p) => {
  if (!u) { location.href = "index.html?login=1"; return; }
  user = u; profile = p;
  if (u) initVoice(u, p, null);   // 📞 calls keep going on this page too (voice.js)
  if (u && !started) initStudioAI(u, p, aiAdapter);   // 🤖 the optional AI helper (studio-ai.js)
  // 🧩 the owner (and full admins) see a link to edit Blockhaven's own games
  if (String(u.email || "").split("@")[0].toLowerCase() === "worm") $("st-codelink").hidden = false;
  else get(ref(db, `admins/${u.uid}/full`)).then(s => { if (s.val()) $("st-codelink").hidden = false; }).catch(() => {});
  if (started) return;
  started = true;
  // Studio always opens one game: the Creator Hub (create.html) is where you pick, make and manage them
  const q = new URLSearchParams(location.search), want = q.get("open"), owner = q.get("owner") || u.uid;
  if (!want || !/^[A-Za-z0-9_-]+$/.test(want) || !/^[A-Za-z0-9_-]+$/.test(owner)) { location.replace("create.html"); return; }
  get(ref(db, `studio/${owner}/${want}`)).then(snap => {
    const data = snap.val();
    $("loading").style.display = "none";
    if (!data) { toast("That game doesn't exist, or you're not one of its collaborators.", "err"); setTimeout(() => location.replace("create.html"), 1500); return; }
    if (data.mode === "file") { location.replace(`studio-file.html?open=${encodeURIComponent(want)}${owner !== u.uid ? `&owner=${encodeURIComponent(owner)}` : ""}`); return; }   // an uploaded HTML / Scratch game
    load(want, data, owner);
    // opening it here makes Beginner the up-to-date side (so Team Create and Advanced pick up these parts)
    const claim = data.mode === "advanced" ? update(ref(db, `studio/${owner}/${want}`), { mode: "beginner", parts: S.parts }) : Promise.resolve();
    claim.catch(() => {}).finally(watchMode);
    if (data.mode === "advanced") toast("Switched to Beginner mode. Scripts and GUIs are kept: switch back to Advanced to edit them.");
    if (q.get("publish") === "1" && owner === u.uid) setTimeout(publish, 600);
  }, e => { dbProblem(e); $("loading").textContent = "Couldn't open that game."; });
});

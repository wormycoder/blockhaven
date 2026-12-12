// Blockhaven Studio, Advanced mode: an explorer tree, properties, a 3D view and real Lua scripts.
import * as THREE from "three";
import { db, ref, get, set, update, push, onValue, watchUser, dbProblem } from "./firebase.js";
import { partMesh, cleanSettings, cleanParts, CAMERA_MODES, registerMedia } from "./engine.js";
import { startLive, shareDialog } from "./studio-live.js";
import { SHIFT_KEYS } from "./shiftlock.js";
import {
  uid, SERVICES, BEHAVIORS, MATERIALS, INSERTABLE, PART_CLASSES, SCRIPT_CLASSES, VALUE_CLASSES, GUI_CLASSES, CLASS_PROPS, CLASS_HELP, iconFor,
  TEMPLATES, newPart, nodeToPart, workspaceParts, findNode, cloneNode, cleanTree, hasFinishNode, partToNode,
  partsToTree, treeToParts, mergeParts,
} from "./studio-tree.js";
import { createTools } from "./studio-tools.js";
import { createToolbox, modelParts } from "./studio-toolbox.js";
import { createGuiLayer } from "./gui-render.js";
import { SOUND_NAMES } from "./sound.js";
import { EMOTES } from "./emotes.js";
import { openAssets, saveNodeFile, readInsertFile } from "./studio-assets.js";
import { runLuaGame, checkSyntax, loadLua } from "./luau.js";
import { passEditor, cleanPasses } from "./pass-editor.js";
import { thumbEditor, finalThumb } from "./thumb-editor.js";
import { snapshotScene } from "./snapshot3d.js";   // 📷 thumbnails that work on every graphics chip (not black)
import { SITE, LOGO, esc, toast } from "./ui.js";
import { projectRows, uploadButton, projectClick } from "./studio-files.js";
import { initVoice } from "./voice.js";
import { modelSize } from "./media.js";
import { openMeshEditor } from "./meshedit.js";
import { isMesh, meshOfAsset, startMesh, addMeshAsset, updateMeshAsset } from "./studio-mesh.js";
import { initStudioAI, aiOutput, aiPlayStopped, aiProjectChanged, jumpCheck } from "./studio-ai.js";

const $ = id => document.getElementById(id);
$("st-logo").innerHTML = LOGO;

// ---------------- state ----------------
let user = null, profile = null, projects = {};
const A = {
  owner: null, members: {}, id: null, title: "", desc: "", tree: TEMPLATES.baseplate.make(), settings: cleanSettings({}), passes: [], thumb: null, assets: {},
  sel: null, dirty: false, pub: false, tabs: [], active: "view", open: new Set(),
};
let undoStack = [], redoStack = [];
const snapshot = () => JSON.stringify({ tree: A.tree, settings: A.settings });
function remember() { undoStack.push(snapshot()); if (undoStack.length > 80) undoStack.shift(); redoStack = []; markDirty(); }
function markDirty() { A.dirty = true; status(); if (!applying) for (const f of LIVE_FIELDS) live?.push(f); }
// ---------------- Team Create (see studio-live.js) ----------------
const LIVE_FIELDS = ["tree", "settings", "title", "desc", "passes", "assets"];
let live = null, applying = false, peers = [], peerLines = [];
const isOwner = () => !A.owner || A.owner === user?.uid;
function drawPeers() {
  peerLines.forEach(l => scene.remove(l)); peerLines = [];
  for (const pr of peers) {
    const n = pr.sel && findNode(A.tree, pr.sel)?.node;
    if (!n || !n.p?.Size) continue;
    const sz = n.p.Size, ps = n.p.Position || [0, 0, 0], o = n.p.Orientation || [0, 0, 0];
    const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sz[0] + 0.12, sz[1] + 0.12, sz[2] + 0.12)), new THREE.LineBasicMaterial({ color: pr.color, depthTest: false }));
    l.position.set(ps[0], ps[1], ps[2]); l.rotation.set(o[0] * Math.PI / 180, o[1] * Math.PI / 180, o[2] * Math.PI / 180, "YXZ");
    l.renderOrder = 998; scene.add(l); peerLines.push(l);
  }
}
function drawPeople() {
  $("st-people").innerHTML = peers.map(p => `<span class="st-person" style="background:${p.color}" title="${esc(p.n)} is editing">${esc(p.n[0].toUpperCase())}</span>`).join("") + (live?.active ? `<span class="st-live">● Team Create</span>` : "");
}
function goLive() {
  live?.stop();
  live = startLive({
    owner: A.owner, id: A.id, me: user.uid, name: profile?.username || "Player", fields: LIVE_FIELDS,
    get: f => { if (f === "tree") { syncEditor(); return A.tree; } return f === "settings" ? A.settings : f === "title" ? $("st-title").value.trim() : f === "desc" ? A.desc : f === "passes" ? A.passes : (Object.keys(A.assets).length ? A.assets : null); },
    apply(f, v) {
      applying = true;
      try {
        if (f === "tree") { A.tree = cleanTree(v); for (const id of [...A.picks]) if (!findNode(A.tree, id)) A.picks.delete(id); if (A.sel && !findNode(A.tree, A.sel)) A.sel = null; drawWorld(); drawExplorer(); drawProps(); drawPeers(); }
        if (f === "settings") A.settings = cleanSettings(v);
        if (f === "title") $("st-title").value = v || "";
        if (f === "desc") A.desc = v || "";
        if (f === "passes") A.passes = cleanPasses(v);
        if (f === "assets") { A.assets = v || {}; registerMedia(A.assets); drawWorld(); }
      } finally { applying = false; }
    },
    onPeople(list) { peers = list; drawPeople(); drawPeers(); },
    onMembers(m) { A.members = m; drawPeople(); },
    onActive(on) { if (on) { A.dirty = false; status(); } drawPeople(); },
  });
}
const status = msg => { $("st-status").textContent = msg || (live?.active ? "Live: changes save for everyone" : A.dirty ? "Unsaved changes" : A.id ? "Saved" : ""); };
function restore(json) { const o = JSON.parse(json); A.tree = o.tree; A.settings = o.settings; A.picks.clear(); if (A.sel && !findNode(A.tree, A.sel)) A.sel = null; renderAll(); markDirty(); }
function undo() { const s = undoStack.pop(); if (!s) return; redoStack.push(snapshot()); restore(s); }
function redo() { const s = redoStack.pop(); if (!s) return; undoStack.push(snapshot()); restore(s); }
const sel = () => (A.sel ? findNode(A.tree, A.sel) : null);
// Shift-click picks several things (A.picks, when there's more than one). They move, copy and delete together.
A.picks = new Set();
const multiA = () => A.picks.size > 1;
function selNodes() {   // what's selected, leaving out anything inside something else that's selected (it comes along anyway)
  const ids = multiA() ? [...A.picks] : A.sel ? [A.sel] : [];
  const nodes = ids.map(id => findNode(A.tree, id)?.node).filter(n => n && !isService(n));
  const inside = (n, others) => others.some(o => o !== n && findNode(o, n.i));
  return nodes.filter(n => !inside(n, nodes));
}
const selParts = () => [...new Set(selNodes().flatMap(n => partsOf(n)))];
const isService = n => n.i === "root" || SERVICES.includes(n.c) || n.c === "StarterPlayerScripts" || n.c === "StarterCharacterScripts";

// ---------------- 3D viewport ----------------
const view = $("st-view"), canvas = $("st-canvas");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1500);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a6a, 1.5));
const sun = new THREE.DirectionalLight(0xfff4e0, 2.2);
sun.position.set(40, 80, 30); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 300 });
scene.add(sun);
const grid = new THREE.GridHelper(240, 120, 0x4f7cff, 0x3a3d48);
grid.material.transparent = true; grid.material.opacity = 0.3;
scene.add(grid);
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0xffd54a, depthTest: false }));
outline.renderOrder = 5; outline.visible = false; scene.add(outline);
let meshes = new Map(); // node id -> mesh
const cam = { target: new THREE.Vector3(0, 0, 0), yaw: 0.8, pitch: 0.6, dist: 45 };

function drawWorld() {
  meshes.forEach(m => scene.remove(m));
  meshes = new Map();
  for (const n of workspaceParts(A.tree)) {
    const m = partMesh(THREE, nodeToPart(n));
    m.userData.id = n.i;
    if ((n.p?.Transparency || 0) >= 1) { m.visible = true; m.material.transparent = true; m.material.opacity = 0.12; }
    scene.add(m); meshes.set(n.i, m);
  }
  const L = A.tree.k.find(s => s.c === "Lighting")?.p || {};
  const t = L.ClockTime ?? 14;
  const sky = L.SkyColor || A.settings.sky;
  scene.background = new THREE.Color((t >= 7 && t < 17.5) ? sky : (t >= 17.5 && t < 19.5) || (t >= 5.5 && t < 7) ? "#f59e6b" : "#0b1026");
  drawOutline();
  drawGuiPreview();
}
// ---------------- GUI preview: StarterGui's ScreenGuis drawn over the 3D view (like Roblox Studio) ----------------
let guiPrev = null, guiIds = new Map(), guiTimer = 0, showGui = true;
const TEXT_DEFAULT = { TextLabel: "Label", TextButton: "Button", TextBox: "TextBox" };
function drawGuiPreview() {
  clearTimeout(guiTimer);
  guiTimer = setTimeout(() => {
    if (!guiPrev) { guiPrev = createGuiLayer(view, { resolve: s => { const m = /^asset:\/\/(.+)$/i.exec(String(s || "")); return m ? Object.values(A.assets).find(a => a.n === m[1])?.d || "" : s; } }); guiPrev.root.classList.add("st-guiprev"); }
    guiPrev.clear(); guiIds = new Map();
    guiPrev.root.hidden = !showGui;
    const sg = A.tree.k.find(x => x.c === "StarterGui");
    let n = 1;
    const walk = (node, parentId) => {
      if (!GUI_CLASSES.has(node.c) || node.c === "BillboardGui") return;
      const id = n++;
      guiIds.set(node.i, id);
      const props = { Name: node.n, ...(TEXT_DEFAULT[node.c] && node.p?.Text == null ? { Text: TEXT_DEFAULT[node.c] } : {}), ...(node.p || {}) };
      guiPrev.add(id, parentId, node.c, props);
      (node.k || []).forEach(k => walk(k, id));
    };
    (sg?.k || []).forEach(k => walk(k, 0));
    guiPrev.frame();
    markGuiSel();
  }, 30);
}
function markGuiSel() {
  if (!guiPrev) return;
  guiPrev.root.querySelectorAll(".st-guisel").forEach(e => e.classList.remove("st-guisel"));
  const id = A.sel && guiIds.get(A.sel);
  if (id) guiPrev.root.querySelectorAll(".lg-o").forEach(e => { if (e.dataset.gid == id) e.classList.add("st-guisel"); });
}
function redrawNode(n) {
  const old = meshes.get(n.i);
  if (old) scene.remove(old);
  if (!PART_CLASSES.has(n.c)) return;
  const m = partMesh(THREE, nodeToPart(n));
  m.userData.id = n.i;
  scene.add(m); meshes.set(n.i, m);
  drawOutline();
}
function drawOutline() {
  const s = sel();
  const m = !multiA() && s && meshes.get(s.node.i);
  const box = !m && selBox(); // a Model or Folder: outline everything in it
  outline.visible = !!(m || box);
  if (m) {
    const p = nodeToPart(s.node);
    outline.position.set(p.x, p.y, p.z); outline.scale.set(p.w + 0.05, p.h + 0.05, p.d + 0.05);
    outline.rotation.set((p.rx * Math.PI) / 180, (p.ry * Math.PI) / 180, (p.rz * Math.PI) / 180, "YXZ");
  } else if (box) {
    outline.position.set(box.x, box.y, box.z); outline.scale.set(box.w + 0.1, box.h + 0.1, box.d + 0.1); outline.rotation.set(0, 0, 0);
  }
}
// the parts a node is made of (itself if it's a part, or every part inside a Model / Folder)
function partsOf(node) {
  if (!node) return [];
  if (PART_CLASSES.has(node.c)) return [node];
  const out = [];
  const walk = n => { for (const c of n.k || []) { if (PART_CLASSES.has(c.c)) out.push(c); walk(c); } };
  walk(node);
  return out;
}
const inWorkspace = id => { let r = findNode(A.tree, id); while (r && r.parent) { if (r.parent.c === "Workspace") return true; r = findNode(A.tree, r.parent.i); } return false; };
// the box the building tools use: one part, or a box around a whole Model (group: can move, can't scale/rotate)
function selBox() {
  const s = sel();
  if (!s || isService(s.node) || !inWorkspace(s.node.i)) return null;
  const list = multiA() ? selParts().filter(n => inWorkspace(n.i)) : partsOf(s.node);
  if (!list.length) return null;
  if (!multiA() && list.length === 1 && list[0] === s.node) { const p = nodeToPart(s.node); return { x: p.x, y: p.y, z: p.z, w: p.w, h: p.h, d: p.d, rx: p.rx, ry: p.ry, rz: p.rz }; }
  const b = new THREE.Box3();
  for (const n of list) { const m = meshes.get(n.i); if (m) b.expandByObject(m); }
  if (b.isEmpty()) return null;
  const c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3());
  return { x: c.x, y: c.y, z: c.z, w: z.x, h: z.y, d: z.z, rx: 0, ry: 0, rz: 0, group: true };
}
// clicking a part that's inside a Model picks the whole Model (like Roblox). Hold Alt to pick just the part.
function pickTarget(partId, alt) {
  if (alt) return partId;
  let r = findNode(A.tree, partId), best = partId;
  while (r && r.parent && r.parent.c !== "Workspace" && r.parent.i !== "root") {
    if (r.parent.c === "Model") best = r.parent.i;
    r = findNode(A.tree, r.parent.i);
  }
  return best;
}
function placeCamera() {
  camera.position.set(
    cam.target.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
    cam.target.y + Math.sin(cam.pitch) * cam.dist,
    cam.target.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist);
  camera.lookAt(cam.target);
}

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const setRay = e => { const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
const snapV = v => { const s = +$("st-snap").value; return Math.round(v / s) * s; };

// ---------------- building tools (Select / Move / Scale / Rotate, see studio-tools.js) ----------------
let before = null, groupStart = null;
const tools = createTools({
  scene, camera, canvas, host: view,
  getBox: selBox,
  selMeshes: () => selParts().map(n => meshes.get(n.i)).filter(Boolean),
  pickables: () => [...meshes.values()],
  moveSnap: () => +$("st-snap").value,
  begin: () => { before = snapshot(); groupStart = selParts().map(n => [n, [...(n.p.Position || [0, 0, 0])]]); },
  setBox: (box, start) => {
    const s = sel();
    if (!s) return;
    if (!box.group) {
      const n = s.node;
      n.p.Position = [box.x, box.y, box.z]; n.p.Size = [box.w, box.h, box.d]; n.p.Orientation = [box.rx || 0, box.ry || 0, box.rz || 0];
      redrawNode(n);
      // the Properties boxes follow along while you drag (the one you're typing in is left alone)
      for (const inp of $("st-props").querySelectorAll("[data-v3]")) {
        const v = n.p[inp.dataset.v3]?.[+inp.dataset.ax];
        if (inp !== document.activeElement && typeof v === "number") inp.value = Math.round(v * 1000) / 1000;
      }
      return;
    }
    // a Model: slide every part in it by the same amount
    const d = [box.x - start.x, box.y - start.y, box.z - start.z].map(v => Math.round(v * 1000) / 1000);
    for (const [n, p0] of groupStart) { n.p.Position = [p0[0] + d[0], p0[1] + d[1], p0[2] + d[2]]; meshes.get(n.i)?.position.set(...n.p.Position); }
    drawOutline();
  },
  end: changed => { if (changed) { undoStack.push(before); redoStack = []; markDirty(); drawProps(); } },
  onToolbox: () => { toolbox.toggle(); tools.markToolbox(toolbox.open); },
});
// ---------------- toolbox (ready-made models, see studio-toolbox.js) ----------------
const toolbox = createToolbox(view, {
  canvas,
  onClose: () => tools.markToolbox(false),
  getSelectionParts: () => partsOf(sel()?.node).map(n => { const p = nodeToPart(n); delete p.id; return p; }),
  onPick: (model, cx, cy) => {
    const list = modelParts(model);
    const r = canvas.getBoundingClientRect();
    const s = tools.surfaceAt(cx ?? r.left + r.width / 2, cy ?? r.top + r.height / 2);
    const at = s ? s.point : cam.target.clone();
    if (s && s.normal.y < 0.5) at.addScaledVector(s.normal, 3);
    const ox = snapV(at.x), oy = s && s.normal.y >= 0.5 ? at.y : 0, oz = snapV(at.z);
    const nodes = list.map(p => partToNode({ ...p, x: p.x + ox, y: Math.round((p.y + oy) * 1000) / 1000, z: p.z + oz }));
    const node = nodes.length === 1 ? nodes[0] : { i: uid(), c: "Model", n: model.n.replace(/[^A-Za-z0-9_ ]/g, "").replace(/ (\w)/g, (m, c) => c.toUpperCase()) || "Model", k: nodes };
    insertNode(node, A.tree.k.find(x => x.c === "Workspace").i);
    toast(`Added ${model.n}`);
  },
});

if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__st = { tools, toolbox, camera, cam, A, sel, meshes: () => meshes, select }; // for the automated tests

let drag = null;
canvas.addEventListener("contextmenu", e => e.preventDefault());
canvas.addEventListener("pointerdown", e => {
  canvas.setPointerCapture(e.pointerId);
  setRay(e);
  // a handle (arrow / ball / ring) of the selection?
  if (tools.down(e)) { drag = { mode: "tool" }; return; }
  const hit = ray.intersectObjects([...meshes.values()], false)[0];
  // Shift-click a part: add it (or its Model) to the selection, or take it out. Dragging then moves them all.
  if (e.button === 0 && e.shiftKey && hit) {
    const id = pickTarget(hit.object.userData.id, e.altKey), had = (multiA() ? A.picks : new Set([A.sel])).has(id);
    togglePick(id);
    if (!had) { tools.grabBody(e); drag = { mode: "tool" }; }
    return;
  }
  // left-click a part: select it (or its Model), and dragging slides it around onto other parts
  if (e.button === 0 && !e.shiftKey && hit) {
    const id = pickTarget(hit.object.userData.id, e.altKey);
    if (id !== A.sel) select(id);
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
  if (drag.mode === "orbit") { cam.yaw -= dx * 0.006; cam.pitch = Math.max(0.05, Math.min(1.5, cam.pitch + dy * 0.005)); }
  else if (drag.mode === "pan") panView(dx, dy);
  drag.x = e.clientX; drag.y = e.clientY;
});
canvas.addEventListener("pointerup", () => {
  if (!drag) return;
  if (drag.mode === "tool") tools.up();
  else if (drag.mode === "maybe" && !drag.moved) select(null); // clicked empty space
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
canvas.addEventListener("wheel", e => { e.preventDefault(); cam.dist = Math.max(4, Math.min(400, cam.dist * (e.deltaY > 0 ? 1.12 : 0.89))); }, { passive: false });

// ---------------- explorer ----------------
A.open.add("root");
function select(id) {
  live?.select(id || null);
  A.sel = id; A.picks.clear();
  // open the path down to the selection
  let opened = false;
  if (id) { let r = findNode(A.tree, id); while (r && r.parent) { if (!A.open.has(r.parent.i)) { A.open.add(r.parent.i); opened = true; } r = findNode(A.tree, r.parent.i); } }
  const row = id && $("explorer").querySelector(`[data-id="${id}"]`);
  if (!opened && (row || !id)) {
    // just move the highlight (redrawing would break double-clicks)
    $("explorer").querySelectorAll(".ex-row.sel").forEach(r => r.classList.remove("sel"));
    if (row) { row.classList.add("sel"); row.scrollIntoView({ block: "nearest" }); }
  } else drawExplorer();
  drawProps(); drawOutline(); markGuiSel();
}
// Shift-click: add to the selection, or take out
function togglePick(id) {
  const set = new Set(multiA() ? A.picks : A.sel ? [A.sel] : []);
  set.has(id) ? set.delete(id) : set.add(id);
  if (set.size <= 1) return select([...set][0] || null);
  A.picks = set; A.sel = set.has(id) ? id : [...set].pop();
  live?.select(A.sel);
  drawExplorer(); drawProps(); drawOutline();
}
function drawExplorer() {
  const rows = [];
  const walk = (n, depth) => {
    const kids = n.k || [];
    const open = A.open.has(n.i);
    if (n.i !== "root") {
      rows.push(`<div class="ex-row ${n.i === A.sel || A.picks.has(n.i) ? "sel" : ""}" data-id="${n.i}" draggable="${!isService(n)}" style="padding-left:${depth * 14 + 4}px">
        <span class="ex-caret ${kids.length ? "" : "none"}" data-caret="${n.i}">${kids.length ? (open ? "▾" : "▸") : ""}</span>
        <span class="ex-ic">${iconFor(n.c)}</span><span class="ex-name">${esc(n.n || n.c)}</span>
        <button class="ex-plus" data-plus="${n.i}" title="Insert into ${esc(n.n || n.c)}">+</button></div>`);
    }
    if (n.i === "root" || open) kids.forEach(c => walk(c, n.i === "root" ? 0 : depth + 1));
  };
  walk(A.tree, 0);
  $("explorer").innerHTML = rows.join("");
  $("explorer").querySelector(".sel")?.scrollIntoView({ block: "nearest" });
}
$("explorer").addEventListener("click", e => {
  const caret = e.target.closest("[data-caret]");
  if (caret && caret.textContent) { const id = caret.dataset.caret; A.open.has(id) ? A.open.delete(id) : A.open.add(id); drawExplorer(); return; }
  const plus = e.target.closest("[data-plus]");
  if (plus) { openInsertMenu(plus.dataset.plus, plus); return; }
  const row = e.target.closest("[data-id]");
  if (row) e.shiftKey ? togglePick(row.dataset.id) : select(row.dataset.id);
});
$("explorer").addEventListener("dblclick", e => {
  const row = e.target.closest("[data-id]");
  if (!row) return;
  const r = findNode(A.tree, row.dataset.id);
  if (!r) return;
  if (SCRIPT_CLASSES.has(r.node.c)) openScript(r.node.i);
  else if (PART_CLASSES.has(r.node.c)) { const p = r.node.p.Position; cam.target.set(p[0], p[1], p[2]); }
  else { A.open.add(r.node.i); drawExplorer(); }
});
// drag & drop to move things into other things
let dragId = null;
$("explorer").addEventListener("dragstart", e => { const row = e.target.closest("[data-id]"); dragId = row?.dataset.id; e.dataTransfer.effectAllowed = "move"; });
$("explorer").addEventListener("dragover", e => { const row = e.target.closest("[data-id]"); if (row && dragId) { e.preventDefault(); $("explorer").querySelectorAll(".drop").forEach(x => x.classList.remove("drop")); row.classList.add("drop"); } });
$("explorer").addEventListener("drop", e => {
  e.preventDefault();
  const row = e.target.closest("[data-id]");
  $("explorer").querySelectorAll(".drop").forEach(x => x.classList.remove("drop"));
  if (!row || !dragId) return;
  moveNode(dragId, row.dataset.id);
  dragId = null;
});
function moveNode(id, intoId) {
  if (id === intoId) return;
  const src = findNode(A.tree, id), dst = findNode(A.tree, intoId);
  if (!src || !dst || isService(src.node)) return;
  if (findNode(src.node, intoId)) return toast("You can't put something inside itself.", "err");
  if (SCRIPT_CLASSES.has(dst.node.c) && !SCRIPT_CLASSES.has(src.node.c)) { /* allowed, like the real thing */ }
  remember();
  src.parent.k.splice(src.parent.k.indexOf(src.node), 1);
  dst.node.k = dst.node.k || [];
  dst.node.k.push(src.node);
  A.open.add(dst.node.i);
  select(src.node.i);
  drawWorld();
}

// insert menu
let insertInto = null;
function openInsertMenu(intoId, anchor) {
  insertInto = intoId;
  const m = $("insert-menu");
  m.innerHTML = Object.entries(INSERTABLE).map(([grp, list]) => `<div class="im-grp"><b>${grp}</b>${list.map(c => `<button data-cls="${c}">${iconFor(c)} ${c}</button>`).join("")}</div>`).join("");
  const r = anchor.getBoundingClientRect();
  m.style.left = Math.min(innerWidth - 260, r.right + 6) + "px";
  m.style.top = Math.min(innerHeight - 420, r.top) + "px";
  m.hidden = false;
}
$("ex-add").onclick = e => {
  const s = sel();
  const target = s && !PART_CLASSES.has(s.node.c) && !SCRIPT_CLASSES.has(s.node.c) && !VALUE_CLASSES.has(s.node.c) ? s.node.i : s ? s.parent.i : A.tree.k.find(x => x.c === "Workspace").i;
  openInsertMenu(target, e.currentTarget);
};
document.addEventListener("click", e => {
  const m = $("insert-menu");
  if (m.hidden) return;
  const b = e.target.closest("[data-cls]");
  if (b) { insert(b.dataset.cls, insertInto); m.hidden = true; return; }
  if (!e.target.closest("#insert-menu,[data-plus],#ex-add")) m.hidden = true;
});
const INSERT_DEFAULTS = {
  Frame: { Size: [0, 200, 0, 100], Position: [0, 20, 0, 20] }, ScrollingFrame: { Size: [0, 250, 0, 200], Position: [0, 20, 0, 20] },
  TextLabel: { Size: [0, 200, 0, 50], Text: "Label", TextSize: 20 }, TextButton: { Size: [0, 160, 0, 50], Text: "Button", TextSize: 20 },
  TextBox: { Size: [0, 200, 0, 40], Text: "", PlaceholderText: "Type here", TextSize: 18 }, ImageLabel: { Size: [0, 100, 0, 100] }, ImageButton: { Size: [0, 100, 0, 100] },
  BillboardGui: { Size: [0, 200, 0, 50], StudsOffset: [0, 2, 0] }, UIListLayout: { Padding: [0, 6] }, UIPadding: { PaddingTop: [0, 8], PaddingBottom: [0, 8], PaddingLeft: [0, 8], PaddingRight: [0, 8] },
  Sound: { SoundId: "blockhaven://coin" }, Animation: { AnimationId: "blockhaven://wave" }, PointLight: { Range: 12 }, SpecialMesh: { MeshType: "Sphere" },
  ProximityPrompt: { ActionText: "Interact" }, Humanoid: { Health: 100, MaxHealth: 100, WalkSpeed: 16 },
};
function insert(cls, intoId) {
  const into = findNode(A.tree, intoId)?.node || A.tree.k.find(x => x.c === "Workspace");
  remember();
  let n, wrapped = null;
  if (PART_CLASSES.has(cls)) {
    const t = cam.target;
    n = newPart(cls, { Position: [snapV(t.x), 0.5, snapV(t.z)] });
    n.c = cls;
    if (cls === "SpawnLocation") Object.assign(n.p, { Size: [6, 0.5, 6], Position: [snapV(t.x), 0.25, snapV(t.z)], Behavior: "Spawn", Color: "#9ca3af" });
    if (cls === "TrussPart") Object.assign(n.p, { Size: [2, 10, 2], Position: [snapV(t.x), 5, snapV(t.z)], Behavior: "Ladder", Color: "#a16207" });
  } else if (SCRIPT_CLASSES.has(cls)) {
    n = { i: uid(), c: cls, n: cls, s: cls === "ModuleScript" ? "local module = {}\n\nreturn module\n" : 'print("Hello world!")\n' };
  } else if (VALUE_CLASSES.has(cls)) {
    const def = { IntValue: 0, NumberValue: 0, StringValue: "", BoolValue: false, ObjectValue: null, Color3Value: "#ffffff", Vector3Value: [0, 0, 0] }[cls];
    n = { i: uid(), c: cls, n: "Value", p: { Value: def } };
  } else if (cls === "Message" || cls === "Hint") n = { i: uid(), c: cls, n: cls, p: { Text: "" } };
  else {
    n = { i: uid(), c: cls, n: cls, k: [], p: { ...(INSERT_DEFAULTS[cls] || {}) } };
    if (cls === "Tool") n.k.push(newPart("Handle", { Position: [0, 1, 0], Size: [1, 0.8, 4], Anchored: false, CanCollide: false, Color: "#9ca3af", Material: "Metal" }));
    // GUI objects outside a ScreenGui don't show, so put them in one
    if (GUI_CLASSES.has(cls) && !["ScreenGui"].includes(cls) && into.c === "StarterGui") {
      wrapped = { i: uid(), c: "ScreenGui", n: "ScreenGui", k: [n] };
    }
  }
  into.k = into.k || [];
  into.k.push(wrapped || n);
  A.open.add(into.i);
  if (wrapped) A.open.add(wrapped.i);
  select(n.i);
  if (PART_CLASSES.has(cls) || cls === "Tool" || cls === "SpecialMesh") drawWorld(); else drawGuiPreview();
  if (SCRIPT_CLASSES.has(cls)) openScript(n.i);
}
function insertNode(n, intoId) {
  const into = findNode(A.tree, intoId)?.node || A.tree.k.find(x => x.c === "Workspace");
  remember();
  into.k = into.k || [];
  into.k.push(n);
  A.open.add(into.i);
  select(n.i);
  drawWorld();
}
// Save to file / Insert from file / Assets (see studio-assets.js)
$("ex-save").onclick = () => {
  const s = sel();
  if (!s || isService(s.node)) return toast("Select something in the Explorer to save it as a file.", "err");
  syncEditor();
  const f = saveNodeFile(s.node, A.assets);
  toast(`Downloaded ${esc(f)}`);
};
$("ex-file").onclick = () => {
  const inp = document.createElement("input");
  inp.type = "file"; inp.multiple = true;
  inp.accept = ".json,.lua,.luau,.txt,.rbxmx,.rbxm,image/*,audio/*";
  inp.onchange = async () => {
    const s = sel();
    const target = s && !SCRIPT_CLASSES.has(s.node.c) && !VALUE_CLASSES.has(s.node.c) && !PART_CLASSES.has(s.node.c) ? s.node.i : s ? s.parent.i : A.tree.k.find(x => x.c === "Workspace").i;
    for (const f of inp.files) {
      try {
        const r = await readInsertFile(f, A.assets);
        if (r.asset) { markDirty(); toast(`Added asset://${esc(r.asset)}. Find it in Assets.`); continue; }
        // scripts usually go in ServerScriptService unless something is selected
        insertNode(r.node, !s && SCRIPT_CLASSES.has(r.node.c) ? A.tree.k.find(x => x.c === (r.node.c === "LocalScript" ? "StarterPlayer" : "ServerScriptService")).i : target);
        if (SCRIPT_CLASSES.has(r.node.c)) openScript(r.node.i);
        toast(`Inserted ${esc(r.node.n || r.node.c)}`);
      } catch (e) { toast(esc(e.message), "err"); }
    }
  };
  inp.click();
};
// Mesh art: your own 3D models made of points and faces (see meshedit.js). Kept as model assets, shown by MeshParts.
const assetNamed = name => Object.keys(A.assets).find(id => A.assets[id].n === String(name || "").replace(/^asset:\/\//, ""));
$("ex-mesh").onclick = () => openMeshEditor({ mesh: startMesh(), name: "new mesh", onSave: async m => {
  let a;
  try { a = addMeshAsset(A.assets, m); } catch (e) { return toast(esc(e.message), "err"); }
  const [w, h, d] = await modelSize(THREE, a.n);
  const nd = partToNode({ t: "normal", model: a.n, x: Math.round(cam.target.x), y: h / 2, z: Math.round(cam.target.z), w, h, d, c: "#ffffff" }, a.n);
  nd.p.MeshId = "asset://" + a.n;
  insertNode(nd, A.tree.k.find(x => x.c === "Workspace").i);
  markDirty(); drawExplorer(); drawProps();
  toast(`Added ${esc(a.n)}: a MeshPart showing your mesh.`);
} });
function editMeshAsset(name) {
  const id = assetNamed(name), m = id && meshOfAsset(A.assets[id]);
  if (!m) return toast("That mesh couldn't be opened.", "err");
  const plain = A.assets[id].n;
  openMeshEditor({ mesh: m, name: plain, onSave: m2 => {
    remember();
    const k = updateMeshAsset(A.assets, id, m2);
    // MeshParts showing it grow or shrink with it, so the new shape isn't squashed into the old Size
    const fit = v => Math.max(0.05, Math.min(2048, Math.round(v * 100) / 100));
    const walk = n => { if (n.c === "MeshPart" && String(n.p?.MeshId || "").replace(/^asset:\/\//, "") === plain) n.p.Size = n.p.Size.map((v, i) => fit(v * k[i])); (n.k || []).forEach(walk); };
    walk(A.tree);
    markDirty(); drawWorld(); drawProps();
    toast(`Saved ${esc(plain)}`);
  } });
}
$("ex-assets").onclick = () => openAssets({ assets: A.assets, changed: () => { markDirty(); drawGuiPreview(); }, showModal, hideModal });
function removeSel() {
  const nodes = selNodes();
  if (!nodes.length) return;
  remember();
  for (const n of nodes) {
    const r = findNode(A.tree, n.i); if (!r?.parent) continue;
    r.parent.k.splice(r.parent.k.indexOf(n), 1);
    const walk = x => { A.tabs = A.tabs.filter(t => t !== x.i); (x.k || []).forEach(walk); };
    walk(n);
  }
  if (!A.tabs.includes(A.active)) A.active = "view";
  A.sel = null; A.picks.clear();
  renderAll();
}
// Duplicate (Ctrl+D) and paste (Ctrl+V) put the copy in exactly the same spot, and select it, like Roblox:
// drag it (or use the Move arrows) to move the copy away from the original.
function duplicateSel() {
  const nodes = selNodes();
  if (!nodes.length) return;
  remember();
  const made = [];
  for (const n of nodes) {
    const r = findNode(A.tree, n.i), c = cloneNode(n);
    r.parent.k.splice(r.parent.k.indexOf(n) + 1, 0, c);
    made.push(c.i);
  }
  pickAll(made);
  drawWorld();
}
function pickAll(ids) {
  if (ids.length === 1) return select(ids[0]);
  select(null); A.picks = new Set(ids); A.sel = ids[ids.length - 1];
  for (const id of ids) { let r = findNode(A.tree, id); while (r && r.parent) { A.open.add(r.parent.i); r = findNode(A.tree, r.parent.i); } }
  drawExplorer(); drawProps(); drawOutline();
}
// The clipboard is kept in this browser (localStorage), so you can copy between games and between Beginner and Advanced.
// It holds the tree nodes (everything: scripts, GUIs...) and the parts in them as Beginner parts.
const CLIP = "bh-studio-clip";
function copySel() {
  const nodes = selNodes();
  if (!nodes.length) return toast("Select something to copy first.", "err");
  syncEditor();
  const parts = nodes.flatMap(n => partsOf(n).map(p => { const q = JSON.parse(JSON.stringify(nodeToPart(p))); delete q.id; return q; }));
  try { localStorage.setItem(CLIP, JSON.stringify({ nodes, parts })); } catch { return toast("Couldn't copy (your browser's storage is full).", "err"); }
  toast(`Copied ${nodes.length === 1 ? esc(nodes[0].n || nodes[0].c) : nodes.length + " things"}`);
}
function pasteClip() {
  let c = null; try { c = JSON.parse(localStorage.getItem(CLIP) || "null"); } catch {}
  if (!c || !(c.nodes?.length || c.parts?.length)) return toast("Copy something first (Ctrl+C).", "err");
  // paste next to what's selected (into it, if it's a service, Folder or Model), or into the Workspace
  const s = sel(), ws = A.tree.k.find(x => x.c === "Workspace");
  const into = !s ? ws : isService(s.node) || s.node.c === "Folder" || s.node.c === "Model" ? s.node : s.parent || ws;
  let nodes;
  if (c.nodes?.length) nodes = c.nodes.map(n => cloneNode(n));
  else {   // copied in Beginner mode: parts (a group becomes a Model)
    const groups = new Map(); nodes = [];
    for (const p of c.parts) {
      const nd = partToNode(p);
      if (!p.g) { nodes.push(nd); continue; }
      if (!groups.has(p.g)) { const m = { i: uid(), c: "Model", n: String(p.g).split("#")[0].replace(/[^A-Za-z0-9_]/g, "") || "Model", k: [] }; groups.set(p.g, m); nodes.push(m); }
      groups.get(p.g).k.push(nd);
    }
  }
  remember();
  into.k = into.k || [];
  into.k.push(...nodes);
  A.open.add(into.i);
  drawWorld();
  pickAll(nodes.map(n => n.i));
  toast(`Pasted into ${esc(into.n || into.c)}`);
}

// ---------------- properties ----------------
const v3Field = (k, label, v, step = 0.5) => `<div class="st-f wide"><span>${label}</span><div class="st-grid3">${[0, 1, 2].map(i => `<input type="number" step="${step}" data-v3="${k}" data-ax="${i}" value="${v?.[i] ?? 0}">`).join("")}</div></div>`;
// one property editor for the Properties panel (see CLASS_PROPS in studio-tree.js)
function propField(n, [k, type, def]) {
  const v = n.p?.[k] ?? def;
  const lab = `<span>${esc(k)}</span>`;
  const nums = (count, labels, step = 1) => `<div class="st-f wide">${lab}<div class="st-grid${count}">${Array.from({ length: count }, (_, i) => `<label class="st-mini"><small>${labels[i]}</small><input type="number" step="${step}" data-gp="${k}" data-gi="${i}" data-gt="${type}" value="${(Array.isArray(v) ? v[i] : 0) ?? 0}"></label>`).join("")}</div></div>`;
  if (type === "bool") return `<label class="st-check"><input type="checkbox" data-gp="${k}" data-gt="bool" ${v ? "checked" : ""}> ${esc(k)}</label>`;
  if (type === "num") return `<label class="st-f wide">${lab}<input type="number" step="any" data-gp="${k}" data-gt="num" value="${v ?? 0}"></label>`;
  if (type === "str") return `<label class="st-f wide">${lab}<input type="text" data-gp="${k}" data-gt="str" value="${esc(v ?? "")}"></label>`;
  if (type === "text") return `<label class="st-f wide">${lab}<textarea rows="2" data-gp="${k}" data-gt="str">${esc(v ?? "")}</textarea></label>`;
  if (type === "color") return `<label class="st-f wide">${lab}<input type="color" data-gp="${k}" data-gt="str" value="${esc(v || "#ffffff")}"></label>`;
  if (type === "v3") return nums(3, ["X", "Y", "Z"], 0.5);
  if (type === "v2") return nums(2, ["X", "Y"], 0.1);
  if (type === "range") return nums(2, ["Min", "Max"], 0.1);
  if (type === "udim") return nums(2, ["Scale", "Offset"], 0.05);
  if (type === "udim2") return nums(4, ["X scale", "X px", "Y scale", "Y px"], 0.05);
  if (type === "seq") return `<div class="st-f wide">${lab}<div class="st-grid2">${[0, 1].map(i => `<input type="color" data-gp="${k}" data-gi="${i}" data-gt="seq" value="${esc((Array.isArray(v) ? v[i] : v) || "#ffffff")}">`).join("")}</div></div>`;
  if (type.startsWith("enum:")) return `<label class="st-f wide">${lab}<select data-gp="${k}" data-gt="str">${type.slice(5).split("|").map(x => `<option ${v === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>`;
  if (type.startsWith("ref:")) {
    const want = type.slice(4), opts = [];
    const walk = (x, path) => { for (const c of x.k || []) { const ok = want === "any" ? !isService(c) : want === "BasePart" ? PART_CLASSES.has(c.c) : c.c === want; if (ok && c.i !== n.i) opts.push([c.i, path + (c.n || c.c)]); walk(c, path + (c.n || c.c) + "."); } };
    walk(A.tree, "");
    return `<label class="st-f wide">${lab}<select data-gp="${k}" data-gt="ref"><option value="">(none${want === "any" || k === "Adornee" ? ": its parent" : ""})</option>${opts.map(([id, name]) => `<option value="${id}" ${v === id ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;
  }
  if (type === "sound" || type === "image" || type === "anim") {
    const choices = type === "sound" ? [...SOUND_NAMES.map(x => "blockhaven://" + x), ...Object.values(A.assets).filter(a => a.t === "sound").map(a => "asset://" + a.n)]
      : type === "anim" ? Object.keys(EMOTES).map(x => "blockhaven://" + x) : Object.values(A.assets).filter(a => a.t === "image").map(a => "asset://" + a.n);
    return `<label class="st-f wide">${lab}<input type="text" list="dl-${k}" data-gp="${k}" data-gt="str" value="${esc(v ?? "")}" placeholder="${type === "image" ? "https://… or asset://Name" : ""}"><datalist id="dl-${k}">${choices.map(c => `<option value="${esc(c)}">`).join("")}</datalist></label>
      ${type !== "anim" ? `<p class="pe-note">${type === "sound" ? "Built-in sounds, your uploaded ones (asset://Name) or an https:// .mp3 link." : "Upload pictures with the 📁 Assets button, or paste an https:// image link."}</p>` : ""}`;
  }
  return "";
}
function drawProps() {
  const el = $("st-props"), s = sel();
  if (multiA()) {
    const list = selNodes();
    el.innerHTML = `<h3>${list.length} things picked</h3><p class="muted st-desc">Shift-click (in the 3D view or the Explorer) to add or take things out. Drag one of them, or use the Move arrows, to move them all. Ctrl+C copies, Ctrl+V pastes a copy in the same spot.</p>
      <div class="st-btns"><button class="st-btn" data-mact="model">Group into a Model</button><button class="st-btn" data-mact="dup">Duplicate</button><button class="st-btn st-danger" data-mact="del">Delete</button></div>`;
    el.querySelector('[data-mact="dup"]').onclick = duplicateSel;
    el.querySelector('[data-mact="del"]').onclick = removeSel;
    el.querySelector('[data-mact="model"]').onclick = () => {
      const nodes = selNodes(), first = findNode(A.tree, nodes[0].i);
      if (!first?.parent) return;
      remember();
      const m = { i: uid(), c: "Model", n: "Model", k: [] };
      first.parent.k.splice(first.parent.k.indexOf(nodes[0]), 0, m);
      for (const n of nodes) { const r = findNode(A.tree, n.i); r.parent.k.splice(r.parent.k.indexOf(n), 1); m.k.push(n); }
      A.open.add(m.i); select(m.i); drawWorld();
    };
    return;
  }
  if (!s) {
    el.innerHTML = `<h3>Properties</h3><p class="muted st-desc">Select something in the Explorer or the 3D view.</p>
      <div class="st-tips"><b>Quick start</b><ul>
        <li>Press <b>+</b> next to <b>Workspace</b> to add Parts.</li>
        <li>Add a <b>Script</b> in <b>ServerScriptService</b> and double-click it to write Lua.</li>
        <li>Press <b>▶ Play</b> to test. <code>print()</code> shows up in Output.</li>
        <li>Name things, then find them in scripts: <code>workspace.MyPart</code></li></ul></div>`;
    return;
  }
  const n = s.node, svc = isService(n);
  let html = `<h3>${iconFor(n.c)} ${esc(n.c)}</h3>
    <label class="st-f wide"><span>Name</span><input type="text" data-name value="${esc(n.n || n.c)}" ${svc ? "disabled" : ""} maxlength="50"></label>`;
  if (PART_CLASSES.has(n.c)) {
    const p = n.p, beh = p.Behavior || "None", a = n.a || {};
    html += v3Field("Position", "Position", p.Position) + v3Field("Size", "Size", p.Size) +
      v3Field("Orientation", "Orientation (degrees: X tilt, Y turn, Z roll)", p.Orientation || [0, 0, 0], 15) +
      (n.c === "Part" ? `<label class="st-f wide"><span>Shape</span><select data-sel="Shape">${["Block", "Ball", "Cylinder", "Wedge", "CornerWedge"].map(x => `<option ${(p.Shape || "Block") === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>` : "") +
      (n.c === "MeshPart" ? `<label class="st-f wide"><span>MeshId (your 3D model)</span><select data-sel="MeshId"><option value="">(none: shows a block)</option>${Object.values(A.assets).filter(a => a.t === "model").map(a => `<option value="asset://${esc(a.n)}" ${p.MeshId === "asset://" + a.n ? "selected" : ""}>${esc(a.n)} (${a.f})</option>`).join("")}</select></label>
        ${isMesh(A.assets[assetNamed(p.MeshId)]) ? `<button class="st-btn st-wide" data-editmesh>✏ Edit mesh art</button>` : ""}
        <p class="pe-note">Upload a .glb / .gltf (Blender, Blockbench), .obj or .bbmodel (Blockbench) with the 📁 Assets button, or make your own with 🔷 Mesh art, then pick it here. The model stretches to fill the part's Size.</p>` : "") +
      `<label class="st-f wide"><span>TextureID (a picture on every side)</span><select data-sel="TextureID"><option value="">(none)</option>${Object.values(A.assets).filter(a => a.t === "image").map(a => `<option value="asset://${esc(a.n)}" ${p.TextureID === "asset://" + a.n ? "selected" : ""}>${esc(a.n)}</option>`).join("")}</select></label>` +
      `
      <div class="st-f wide"><span>Color</span><div class="st-colors">${["#a3a8b3", "#ffffff", "#2f3542", "#ef4444", "#f97316", "#facc15", "#22c55e", "#14b8a6", "#38bdf8", "#4f7cff", "#a855f7", "#ec4899", "#8d5524"].map(c => `<button class="sw ${p.Color === c ? "sel" : ""}" style="background:${c}" data-col="${c}"></button>`).join("")}
        <label class="sw custom"><input type="color" data-colc value="${p.Color || "#a3a8b3"}"></label></div></div>
      <label class="st-f wide"><span>Material</span><select data-sel="Material">${MATERIALS.map(m => `<option ${p.Material === m ? "selected" : ""}>${m}</option>`).join("")}</select></label>
      <label class="st-f wide"><span>Transparency</span><input type="range" min="0" max="1" step="0.1" data-num="Transparency" value="${p.Transparency || 0}"></label>
      <label class="st-check"><input type="checkbox" data-bool="Anchored" ${p.Anchored !== false ? "checked" : ""}> Anchored (stays still)</label>
      <label class="st-check"><input type="checkbox" data-bool="CanCollide" ${p.CanCollide !== false ? "checked" : ""}> CanCollide (solid)</label>
      <label class="st-check"><input type="checkbox" data-bool="CanTouch" ${p.CanTouch !== false ? "checked" : ""}> CanTouch (fires Touched)</label>
      <label class="st-f wide"><span>Behavior (works without code)</span><select data-sel="Behavior">${BEHAVIORS.map(b => `<option ${beh === b ? "selected" : ""}>${b}</option>`).join("")}</select></label>
      ${beh === "Bounce" ? `<label class="st-f wide"><span>BouncePower</span><input type="number" data-attr="BouncePower" value="${a.BouncePower ?? 26}"></label>` : ""}
      ${beh === "Moving" ? `<div class="st-grid3"><label class="st-f"><span>Axis</span><select data-attr="Axis">${["x", "y", "z"].map(x => `<option ${a.Axis === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
        <label class="st-f"><span>Distance</span><input type="number" data-attr="Distance" value="${a.Distance ?? 4}"></label><label class="st-f"><span>Speed</span><input type="number" step="0.1" data-attr="Speed" value="${a.Speed ?? 1}"></label></div>` : ""}
      ${beh === "Spinning" || beh === "Conveyor" ? `<label class="st-f wide"><span>Speed</span><input type="number" step="0.1" data-attr="Speed" value="${a.Speed ?? (beh === "Conveyor" ? 8 : 1.6)}"></label>` : ""}
      ${beh === "Conveyor" ? `<label class="st-f wide"><span>Direction</span><select data-attr="Direction">${["z+", "z-", "x+", "x-"].map(x => `<option ${a.Direction === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>` : ""}
      ${beh === "Teleporter" ? `<label class="st-f wide"><span>Channel</span><input type="number" min="1" max="9" data-attr="Channel" value="${a.Channel ?? 1}"></label>` : ""}
      ${beh === "MessagePad" ? `<label class="st-f wide"><span>Text</span><input type="text" data-attr="Text" value="${esc(a.Text ?? "Hello!")}"></label>` : ""}`;
  } else if (SCRIPT_CLASSES.has(n.c)) {
    html += `<p class="muted st-desc">${n.c === "ModuleScript" ? "Load it from other scripts with require()." : "Runs when the game starts if it's in Workspace, ServerScriptService or StarterPlayerScripts."}</p>
      ${n.c !== "ModuleScript" ? `<label class="st-check"><input type="checkbox" data-bool="Disabled" ${n.p?.Disabled ? "checked" : ""}> Disabled</label>` : ""}
      <button class="st-btn st-test" data-edit="${n.i}">Edit script</button>`;
  } else if (VALUE_CLASSES.has(n.c)) {
    const v = n.p?.Value;
    if (n.c === "BoolValue") html += `<label class="st-check"><input type="checkbox" data-val="bool" ${v ? "checked" : ""}> Value</label>`;
    else if (n.c === "StringValue") html += `<label class="st-f wide"><span>Value</span><input type="text" data-val="str" value="${esc(v ?? "")}"></label>`;
    else if (n.c === "Color3Value") html += `<label class="st-f wide"><span>Value</span><input type="color" data-val="str" value="${v || "#ffffff"}"></label>`;
    else if (n.c === "Vector3Value") html += v3Field("Value", "Value", v);
    else if (n.c === "ObjectValue") html += `<p class="muted st-desc">Set its Value from a script.</p>`;
    else html += `<label class="st-f wide"><span>Value</span><input type="number" data-val="num" value="${v ?? 0}"></label>`;
  } else if (CLASS_PROPS[n.c]) {
    if (CLASS_HELP[n.c]) html += `<p class="muted st-desc">${esc(CLASS_HELP[n.c])}</p>`;
    html += CLASS_PROPS[n.c].map(f => propField(n, f)).join("");
  } else if (CLASS_HELP[n.c]) {
    html += `<p class="muted st-desc">${esc(CLASS_HELP[n.c])}</p>`;
  } else if (n.c === "Message" || n.c === "Hint") {
    html += `<label class="st-f wide"><span>Text</span><input type="text" data-text value="${esc(n.p?.Text || "")}"></label><p class="muted st-desc">${n.c === "Hint" ? "Shows at the top of the screen" : "Shows in the middle of the screen"} while it's in the Workspace.</p>`;
  } else if (n.c === "Workspace") {
    html += `<label class="st-f wide"><span>Gravity (196.2 is normal)</span><input type="number" step="10" data-svc="Gravity" value="${n.p?.Gravity ?? 196.2}"></label>`;
  } else if (n.c === "Lighting") {
    html += `<label class="st-f wide"><span>ClockTime (0-24, ${Math.floor(n.p?.ClockTime ?? 14)}:00)</span><input type="range" min="0" max="24" step="0.5" data-svc="ClockTime" value="${n.p?.ClockTime ?? 14}"></label>
      <label class="st-f wide"><span>Sky color</span><input type="color" data-skycol value="${n.p?.SkyColor || A.settings.sky}"></label>`;
  } else {
    html += `<p class="muted st-desc">${{ Players: "Players who join appear here while the game runs.", ReplicatedStorage: "Keep things here that scripts copy into the game (they don't run or show up on their own).", ServerScriptService: "Put Scripts here. They run when the game starts.", ServerStorage: "Storage for things scripts use later.", StarterGui: "Saved for later updates.", StarterPlayer: "Scripts in StarterPlayerScripts run for each player.", Model: "Groups parts together.", Folder: "Organises things." }[n.c] || ""}</p>`;
  }
  if (!svc) html += `<div class="st-btns"><button class="st-btn" data-act="dup">Duplicate</button><button class="st-btn st-danger" data-act="del">Delete</button></div>`;
  el.innerHTML = html;

  const P = () => (n.p = n.p || {});
  const after = (redraw = true) => { if (redraw && PART_CLASSES.has(n.c)) redrawNode(n); markDirty(); };
  el.querySelector("[data-name]")?.addEventListener("change", e => { remember(); n.n = e.target.value.trim() || n.c; drawExplorer(); renderTabs(); if (GUI_CLASSES.has(n.c)) drawGuiPreview(); });
  // Position / Size / Orientation boxes move the part while you type (or click their arrows); one undo step per box
  el.querySelectorAll("[data-v3]").forEach(inp => inp.addEventListener("input", () => {
    const x = parseFloat(inp.value); if (!Number.isFinite(x)) return;
    if (!inp._rem) { remember(); inp._rem = true; }
    const k = inp.dataset.v3, v = [...(P()[k] || [0, 0, 0])]; v[+inp.dataset.ax] = k === "Size" ? Math.max(0.05, x) : x;
    P()[k] = v; if (PART_CLASSES.has(n.c)) redrawNode(n); drawOutline(); markDirty();
  }));
  el.querySelectorAll("[data-v3]").forEach(inp => (inp.onchange = () => {
    if (!inp._rem) remember(); inp._rem = false; const k = inp.dataset.v3; const v = [...(P()[k] || [0, 0, 0])]; v[+inp.dataset.ax] = Number(inp.value) || 0;
    if (k === "Size") v[+inp.dataset.ax] = Math.max(0.05, v[+inp.dataset.ax]);
    P()[k] = v; after();
  }));
  // the generic property editors
  el.querySelectorAll("[data-gp]").forEach(inp => (inp.onchange = () => {
    remember();
    const k = inp.dataset.gp, t = inp.dataset.gt, spec = (CLASS_PROPS[n.c] || []).find(f => f[0] === k);
    if (t === "bool") P()[k] = inp.checked;
    else if (t === "num") P()[k] = Number(inp.value) || 0;
    else if (t === "ref") { if (inp.value) P()[k] = inp.value; else delete P()[k]; }
    else if (inp.dataset.gi != null) {
      const cur = Array.isArray(P()[k]) ? [...P()[k]] : Array.isArray(spec?.[2]) ? [...spec[2]] : [];
      cur[+inp.dataset.gi] = t === "seq" ? inp.value : Number(inp.value) || 0;
      P()[k] = cur;
    } else P()[k] = inp.value;
    markDirty();
    if (GUI_CLASSES.has(n.c)) drawGuiPreview();
    if (n.c === "SpecialMesh") drawWorld();
  }));
  el.querySelector('[data-num="Transparency"]')?.addEventListener("change", e => { remember(); P().Transparency = Number(e.target.value); after(); });
  el.querySelectorAll("[data-col]").forEach(b => (b.onclick = () => { remember(); P().Color = b.dataset.col; after(); drawProps(); }));
  el.querySelector("[data-colc]")?.addEventListener("change", e => { remember(); P().Color = e.target.value; after(); });
  const em = el.querySelector("[data-editmesh]");
  if (em) em.onclick = () => editMeshAsset(P().MeshId);
  el.querySelectorAll("[data-sel]").forEach(s2 => (s2.onchange = () => { remember(); P()[s2.dataset.sel] = s2.value; after(); if (s2.dataset.sel === "Behavior" || s2.dataset.sel === "MeshId") drawProps(); }));
  el.querySelectorAll("[data-bool]").forEach(b => (b.onchange = () => { remember(); P()[b.dataset.bool] = b.checked; after(); }));
  el.querySelectorAll("[data-attr]").forEach(inp => (inp.onchange = () => {
    remember(); n.a = n.a || {};
    n.a[inp.dataset.attr] = inp.type === "number" ? Number(inp.value) : inp.value; after();
  }));
  el.querySelectorAll("[data-val]").forEach(inp => (inp.onchange = () => {
    remember();
    P().Value = inp.dataset.val === "bool" ? inp.checked : inp.dataset.val === "num" ? (n.c === "IntValue" ? Math.round(Number(inp.value) || 0) : Number(inp.value) || 0) : inp.value;
    markDirty();
  }));
  el.querySelector("[data-text]")?.addEventListener("change", e => { remember(); P().Text = e.target.value; markDirty(); });
  el.querySelectorAll("[data-svc]").forEach(inp => (inp.onchange = () => { remember(); P()[inp.dataset.svc] = Number(inp.value); drawWorld(); markDirty(); drawProps(); }));
  el.querySelector("[data-skycol]")?.addEventListener("change", e => { remember(); P().SkyColor = e.target.value; drawWorld(); });
  el.querySelector("[data-edit]")?.addEventListener("click", () => openScript(n.i));
  el.querySelector('[data-act="dup"]')?.addEventListener("click", duplicateSel);
  el.querySelector('[data-act="del"]')?.addEventListener("click", removeSel);
}

// ---------------- script editor (CodeMirror) ----------------
const CM = "https://cdn.jsdelivr.net/npm/codemirror@5.65.16/";
let cmReady = null;
function loadCodeMirror() {
  if (cmReady) return cmReady;
  const css = href => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l); };
  const js = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  css(CM + "lib/codemirror.css"); css(CM + "theme/material-darker.css");
  cmReady = js(CM + "lib/codemirror.js")
    .then(() => Promise.all([js(CM + "mode/lua/lua.js"), js(CM + "addon/edit/matchbrackets.js"), js(CM + "addon/edit/closebrackets.js")]))
    .then(() => window.CodeMirror).catch(() => null);
  return cmReady;
}
let editor = null, editorFor = null, plainArea = null;
function openScript(id) {
  if (!A.tabs.includes(id)) A.tabs.push(id);
  A.active = id;
  renderTabs(); showActive();
}
function renderTabs() {
  A.tabs = A.tabs.filter(id => findNode(A.tree, id));
  $("adv-tabs").innerHTML = `<button class="adv-tab ${A.active === "view" ? "on" : ""}" data-tab="view">🌍 World</button>` +
    A.tabs.map(id => { const n = findNode(A.tree, id).node; return `<button class="adv-tab ${A.active === id ? "on" : ""}" data-tab="${id}">${iconFor(n.c)} ${esc(n.n)}<span class="adv-x" data-close="${id}">×</span></button>`; }).join("");
}
$("adv-tabs").addEventListener("click", e => {
  const x = e.target.closest("[data-close]");
  if (x) { e.stopPropagation(); syncEditor(); A.tabs = A.tabs.filter(t => t !== x.dataset.close); if (A.active === x.dataset.close) A.active = A.tabs[A.tabs.length - 1] || "view"; renderTabs(); showActive(); return; }
  const t = e.target.closest("[data-tab]");
  if (t) { syncEditor(); A.active = t.dataset.tab; renderTabs(); showActive(); }
});
function syncEditor() {
  if (!editorFor) return;
  const r = findNode(A.tree, editorFor);
  if (!r) return;
  const val = editor ? editor.getValue() : plainArea ? plainArea.value : null;
  if (val != null && val !== r.node.s) { r.node.s = val; markDirty(); }
  checkSyntax(r.node.s || "", r.node.n).then(err => { if (err) log("error", err); });
}
async function showActive() {
  const host = $("code-host");
  if (A.active === "view") { host.hidden = true; $("st-view").hidden = false; editorFor = null; return; }
  const r = findNode(A.tree, A.active);
  if (!r) { A.active = "view"; return showActive(); }
  $("st-view").hidden = true; host.hidden = false;
  editorFor = r.node.i;
  const CodeMirror = await loadCodeMirror();
  if (editorFor !== r.node.i) return;
  if (CodeMirror) {
    if (!editor) {
      host.innerHTML = "";
      editor = CodeMirror(host, { mode: "lua", theme: "material-darker", lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: true, matchBrackets: true, autoCloseBrackets: true, lineWrapping: false });
      editor.setSize("100%", "100%");
      editor.on("change", () => { const n = findNode(A.tree, editorFor)?.node; if (n && n.s !== editor.getValue()) { n.s = editor.getValue(); markDirty(); } });
      editor.setOption("extraKeys", { "Ctrl-S": () => save(), "Cmd-S": () => save() });
    }
    editor.setValue(r.node.s || "");
    editor.clearHistory();
    setTimeout(() => { editor.refresh(); editor.focus(); }, 0);
  } else {
    host.innerHTML = `<textarea class="code-plain" spellcheck="false"></textarea>`;
    plainArea = host.querySelector("textarea");
    plainArea.value = r.node.s || "";
    plainArea.oninput = () => { r.node.s = plainArea.value; markDirty(); };
  }
}

// ---------------- output ----------------
let outCount = 0;
function log(kind, text, el = $("output-body")) {
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const line = document.createElement("div");
  line.className = "out-line " + kind;
  line.textContent = `${time}  ${text}`;
  el.appendChild(line);
  while (el.children.length > 400) el.firstChild.remove();
  el.scrollTop = el.scrollHeight;
  if (el.id === "output-body") { outCount++; $("out-count").textContent = `(${outCount})`; recentOut.push(`${kind}: ${text}`); if (recentOut.length > 30) recentOut.shift(); testCapture?.push(`${kind}: ${text}`); aiOutput(kind, text); }
}
const recentOut = [];      // the last Output lines (the 🤖 AI helper sees them)
let testCapture = null;    // while the AI helper runs a test: every Output line
$("out-clear").onclick = () => { $("output-body").innerHTML = ""; outCount = 0; $("out-count").textContent = ""; };
$("out-toggle").onclick = () => { $("output").classList.toggle("collapsed"); $("out-toggle").textContent = $("output").classList.contains("collapsed") ? "Show" : "Hide"; };

// ---------------- keyboard ----------------
addEventListener("keydown", e => {
  if (!$("st-test-layer").hidden || e.target.closest("input,textarea,select,.CodeMirror")) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (mod && k === "z") { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if (mod && k === "y") { e.preventDefault(); return redo(); }
  if (mod && k === "s") { e.preventDefault(); return save(); }
  if (mod && k === "d") { e.preventDefault(); return duplicateSel(); }
  if (mod && k === "c") { e.preventDefault(); return copySel(); }
  if (mod && k === "v") { e.preventDefault(); return pasteClip(); }
  if (e.key === "Escape" && (A.sel || multiA())) { select(null); return; }
  if (multiA() && (k === "q" || k === "e")) {   // several picked: Q / E move them all down / up
    const step = +$("st-snap").value; remember();
    for (const n of selParts()) { const p = n.p; p.Position = [p.Position[0], Math.round((p.Position[1] + (k === "e" ? step : -step)) * 100) / 100, p.Position[2]]; redrawNode(n); }
    drawOutline(); return;
  }
  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); return removeSel(); }
  if (e.key === "F2") { $("st-props").querySelector("[data-name]")?.focus(); return; }
  const s = sel();
  if (s && !multiA() && PART_CLASSES.has(s.node.c)) {
    const p = s.node.p, step = +$("st-snap").value;
    if (k === "q" || k === "e") { remember(); p.Position = [p.Position[0], Math.round((p.Position[1] + (k === "e" ? step : -step)) * 100) / 100, p.Position[2]]; redrawNode(s.node); drawProps(); return; }
    if (k === "r") { remember(); p.Size = [p.Size[2], p.Size[1], p.Size[0]]; redrawNode(s.node); drawProps(); return; }
    if (k === "f") { cam.target.set(...p.Position); return; }
  }
  const pan = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, 1], arrowdown: [0, -1], a: [-1, 0], d: [1, 0], w: [0, 1], s: [0, -1] }[k];
  if (pan && A.active === "view") {
    const right = new THREE.Vector3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)), fwd = new THREE.Vector3(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
    cam.target.addScaledVector(right, pan[0] * 2).addScaledVector(fwd, pan[1] * 2);
  }
});

// ---------------- play test ----------------
let game = null, lastStats = null;
$("st-test").onclick = () => startTest();
async function startTest() {
  syncEditor();
  $("st-test-layer").hidden = false;
  $("test-output").innerHTML = "";
  ["g-hint", "g-message", "g-stats"].forEach(id => ($(id).hidden = true));
  log("info", "▶ Starting game…");
  try {
    game = await runLuaGame($("st-test-world"), {
      tree: { ...A.tree, sky: A.settings.sky }, settings: A.settings, assets: A.assets, avatar: profile?.avatar, name: profile?.username || "Player", uid: user?.uid,
      speedMul: () => 1, doubleJump: () => false,
      hooks: {
        onOutput: (kind, text) => { log(kind, text); log(kind, text, $("test-output")); },
        onStats: list => { lastStats = list; showStats(list); },
        onMessage: (kind, text) => showMessage(kind, text),
        ownsPass: () => false,
        promptPass: (id, done) => { toast("Gamepass purchases work in the published game.", ""); done(false); },
        onFinish: () => toast("You finished!"),
      },
    });
  } catch (e) { console.error(e); log("error", "Couldn't start: " + e.message); toast("Couldn't start the game.", "err"); stopTest(); }
}
function stopTest() { game?.stop(); game = null; $("st-test-layer").hidden = true; log("info", "■ Stopped"); aiPlayStopped(); }
$("st-stop").onclick = stopTest;
addEventListener("keydown", e => { if (e.key === "Escape" && game && !document.pointerLockElement) stopTest(); });
function showStats(list) {
  const el = $("g-stats");
  el.hidden = !list.length;
  el.innerHTML = `<table><tr><th>${esc(profile?.username || "Player")}</th></tr>${list.map(s => `<tr><td>${esc(s.n)}</td><td><b>${esc(s.v)}</b></td></tr>`).join("")}</table>`;
}
function showMessage(kind, text) { const el = $(kind === "hint" ? "g-hint" : "g-message"); el.hidden = !text; el.textContent = text; }

// ---------------- save / open / publish ----------------
function load(id, data, owner) {
  A.owner = owner || user?.uid || null;
  A.id = id; A.title = data.title || ""; A.desc = data.desc || "";
  A.tree = cleanTree(data.tree || TEMPLATES.baseplate.make());
  A.settings = cleanSettings(data.settings); A.passes = cleanPasses(data.passes);
  A.thumb = data.thumb && typeof data.thumb === "object" ? data.thumb : null;
  A.assets = data.assets && typeof data.assets === "object" ? data.assets : {};
  registerMedia(A.assets);
  A.pub = !!data.pub; A.sel = null; A.tabs = []; A.active = "view"; A.dirty = false;
  A.open = new Set(["root", ...A.tree.k.filter(s => ["Workspace", "ServerScriptService"].includes(s.c)).map(s => s.i)]);
  undoStack = []; redoStack = [];
  $("st-title").value = A.title;
  const sp = workspaceParts(A.tree).find(n => n.c === "SpawnLocation" || n.p?.Behavior === "Spawn");
  if (sp) cam.target.set(sp.p.Position[0], 0, sp.p.Position[2]);
  $("st-publish").textContent = A.pub ? "Update game" : "Publish";
  renderAll(); status();
  if (id && user) goLive();
  aiProjectChanged();
}
function renderAll() { drawWorld(); drawExplorer(); drawProps(); renderTabs(); showActive(); }
async function save(quiet) {
  if (!user) return;
  syncEditor();
  if (!A.owner) A.owner = user.uid;
  const fresh = !A.id;
  if (!A.id) A.id = push(ref(db, `studio/${user.uid}`)).key;
  A.title = $("st-title").value.trim();
  try {
    await update(ref(db, `studio/${A.owner}/${A.id}`), { mode: "advanced", title: A.title, desc: A.desc, tree: A.tree, settings: A.settings, passes: A.passes, thumb: A.thumb, assets: Object.keys(A.assets).length ? A.assets : null, t: Date.now() });
    if (fresh) goLive();
    A.dirty = false; status();
    if (!quiet) toast("Saved!");
  } catch (e) { dbProblem(e); toast("Couldn't save. Check your database rules (see README).", "err"); }
}
$("st-save").onclick = () => save();
// 🧊 the Workspace as a Blockbench model (js/bbexport.js). Each Model / Folder becomes a folder in Blockbench.
$("st-bb").onclick = async () => {
  const { partsToBB, downloadBB } = await import("./bbexport.js");
  const ws = A.tree.k.find(s => s.c === "Workspace"), parts = [];
  const walk = (n, grp) => { for (const c of n.k || []) { const g = PART_CLASSES.has(c.c) ? grp : c.n ? `${c.n}#${c.i}` : grp; if (PART_CLASSES.has(c.c)) parts.push({ ...nodeToPart(c), n: c.n, g: grp }); walk(c, g); } };
  if (ws) walk(ws, null);
  const r = partsToBB(parts, A.title || "Untitled game");
  if (!r.count) return toast("Add some parts first.", "err");
  toast(`🧊 Saved ${esc(downloadBB(r, A.title || "game"))} · open it in Blockbench (File → Open Model)`);
};
$("st-undo").onclick = undo; $("st-redo").onclick = redo;
$("st-title").oninput = markDirty;
setInterval(() => { if (A.dirty && A.id) save(true); }, 30000);
addEventListener("beforeunload", e => { if (A.dirty) { e.preventDefault(); e.returnValue = ""; } });

function snapshotView() {
  return snapshotScene(renderer, scene, camera, { quality: 0.8,
    before: () => { outline.visible = false; grid.visible = false; tools.hide(); placeCamera(); },
    after: () => { grid.visible = true; drawOutline(); } });
}

async function publish() {
  A.title = $("st-title").value.trim();
  if (!A.title) { $("st-title").focus(); return toast("Give your game a title first.", "err"); }
  if (profile?.guest) return toast("Save your account (on the home page) before publishing games.", "err");
  if (!isOwner()) return toast("Only the game's owner can publish it. Your changes are already saved for them.", "err");
  // check every script compiles
  let bad = 0;
  const walk = async n => { if (SCRIPT_CLASSES.has(n.c)) { const err = await checkSyntax(n.s || "", n.n); if (err) { bad++; log("error", err); } } for (const c of n.k || []) await walk(c); };
  await walk(A.tree);
  if (bad) return toast(`Fix the ${bad} script error${bad === 1 ? "" : "s"} in Output first.`, "err");
  await save(true);
  const thumb = await finalThumb(A.thumb, snapshotView);
  const passes = {};
  for (const p of A.passes) passes[p.id] = { name: p.name, desc: p.desc, price: p.price, perk: p.perk, color: p.color };
  const meta = { title: A.title, desc: A.desc || "", creator: user.uid, creatorName: profile.username, t: Date.now(), hasFinish: hasFinishNode(A.tree), noInvis: A.settings.invis === false || null, thumb, passes: A.passes.length ? passes : null, adv: true };
  try {
    const old = (await get(ref(db, `ugc/games/${A.id}`))).val();
    if (old) { meta.t = old.t || meta.t; meta.updated = Date.now(); }
    await update(ref(db), { [`ugc/games/${A.id}`]: meta, [`ugc/maps/${A.id}`]: { adv: A.tree, settings: A.settings, assets: Object.keys(A.assets).length ? A.assets : null }, [`studio/${user.uid}/${A.id}/pub`]: true });
    A.pub = true; $("st-publish").textContent = "Update game";
    showModal(`<h2 class="st-mh">${old ? "Game updated!" : "Published!"}</h2>
      <p class="muted" style="font-weight:700">${esc(A.title)} is live on ${esc(SITE.name)}.</p>
      <img src="${thumb}" alt="" style="width:100%;border-radius:12px;margin:14px 0">
      <div class="st-btns"><a class="btn btn-green" href="games/play.html?id=${encodeURIComponent(A.id)}">Play it</a>
      <a class="btn btn-ghost" href="index.html">Go home</a><button class="btn btn-ghost" data-close>Keep building</button>
      <button class="btn btn-ghost st-danger" data-unpub>Unpublish</button></div>`);
  } catch (e) { dbProblem(e); toast("Couldn't publish. Check your database rules (see README).", "err"); }
}
$("st-publish").onclick = publish;
async function unpublish() {
  try {
    await update(ref(db), { [`ugc/games/${A.id}`]: null, [`ugc/maps/${A.id}`]: null, [`studio/${user.uid}/${A.id}/pub`]: null });
    A.pub = false; $("st-publish").textContent = "Publish"; hideModal(); toast("Your game is no longer public.");
  } catch (e) { dbProblem(e); }
}

// ---------------- modals ----------------
function showModal(html, wide) { $("modal").className = "modal" + (wide ? "" : " narrow"); $("modal").innerHTML = html; $("modal-back").classList.add("open"); }
function hideModal() { $("modal-back").classList.remove("open"); }
$("modal-back").addEventListener("click", async e => {
  if (e.target.id === "modal-back" || e.target.closest("[data-close]")) return hideModal();
  if (e.target.closest("[data-unpub]")) return unpublish();
  // My Games: download / delete / upload
  if (await projectClick(e, {
    uid: user?.uid, projects, currentId: A.id, mode: "advanced",
    live: () => { syncEditor(); return { mode: "advanced", title: $("st-title").value.trim(), desc: A.desc, tree: A.tree, settings: A.settings, passes: A.passes, thumb: A.thumb, assets: A.assets }; },
    open: (id, p) => { if (A.dirty && !confirm("You have unsaved changes. Open the uploaded game anyway?")) return; load(id, p); hideModal(); },
    deleted: id => { if (id === A.id) load(null, { tree: TEMPLATES.baseplate.make() }); },
    refresh: openDialog,
  })) return;
  const t = e.target.closest("[data-tpl]");
  if (t) {
    if (A.dirty && !confirm("You have unsaved changes. Start something new anyway?")) return;
    load(null, { tree: TEMPLATES[t.dataset.tpl].make(), title: t.dataset.tpl === "baseplate" ? "" : TEMPLATES[t.dataset.tpl].label });
    A.dirty = true; status(); hideModal(); return;
  }
  const o = e.target.closest("[data-openp]");
  if (o) {
    const p = projects[o.dataset.openp];
    if (p?.mode !== "advanced") { location.href = `${p?.mode === "file" ? "studio-file.html" : "studio.html"}?open=${encodeURIComponent(o.dataset.openp)}`; return; }
    if (A.dirty && !confirm("You have unsaved changes. Open another game anyway?")) return;
    load(o.dataset.openp, p); hideModal();
  }
});
function openDialog() {
  const list = Object.entries(projects).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
  showModal(`<h2 class="st-mh">My Games</h2>
    <p class="muted" style="font-weight:700;margin-bottom:12px">Start a new Advanced game:</p>
    <div class="st-templates">${Object.entries(TEMPLATES).map(([k, t]) => `<button class="st-tpl" data-tpl="${k}"><b>${t.label}</b><span>${t.desc}</span></button>`).join("")}${uploadButton}</div>
    ${list.length ? `<p class="muted" style="font-weight:700;margin:16px 0 8px">Or keep working on: <span style="font-weight:600">(⬇ downloads a copy, 🗑 deletes)</span></p>
    ${projectRows(list, p => `${p.mode === "file" ? "Uploaded game" : p.mode === "advanced" ? "Advanced" : "Beginner"} · ${p.pub ? "Published" : "Not published"} · ${p.t ? new Date(p.t).toLocaleDateString() : ""}`)}` : ""}`);
}
$("st-open").onclick = () => { if (A.dirty && !live?.active) save(true); location.href = "create.html"; };
$("st-share").onclick = () => { if (!A.id) return toast("Save your game first.", "err"); shareDialog({ showModal, owner: A.owner, id: A.id, me: user.uid, myName: profile?.username, title: () => $("st-title").value.trim(), members: () => A.members }); };
$("st-settings").onclick = () => {
  showModal(`<h2 class="st-mh">Game Settings</h2>
    <label class="st-f wide"><span>Description</span><textarea id="gs-desc" rows="3" maxlength="400">${esc(A.desc)}</textarea></label>
    <label class="st-f wide"><span>Camera</span><select id="gs-cam">${Object.entries(CAMERA_MODES).map(([k, l]) => `<option value="${k}" ${A.settings.cam === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <p class="pe-note">Scripts can also switch it: <code>game.StarterPlayer.CameraMode = Enum.CameraMode.LockFirstPerson</code></p>
    <label class="st-f wide"><span>Shift lock key</span><select id="gs-slkey">${Object.entries(SHIFT_KEYS).map(([k, l]) => `<option value="${k}" ${A.settings.slKey === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
    <p class="pe-note">Players pick tap or hold in their own Settings. Scripts can turn it off: <code>game.StarterPlayer.EnableMouseLockOption = false</code></p>
    <label class="st-check"><input type="checkbox" id="gs-invis" ${A.settings.invis !== false ? "checked" : ""}> Allow invisible avatars (hidden body parts and see-through pixels from Body Paint)</label>
    <h3 style="margin-top:14px">Thumbnail</h3><div id="gs-thumb" class="tm"></div>
    <h3 style="margin-top:14px">Gamepasses</h3>
    <p class="pe-note">Check them in scripts with <code>MarketplaceService:UserOwnsGamePassAsync(player.UserId, "ID")</code> and sell them with <code>MarketplaceService:PromptGamePassPurchase(player, "ID")</code>.</p>
    <div id="gs-passes"></div>
    <div class="st-btns"><button class="btn btn-primary" data-close>Done</button></div>`);
  $("gs-desc").oninput = e => { A.desc = e.target.value; markDirty(); };
  $("gs-cam").onchange = e => { A.settings.cam = e.target.value; A.settings.camSet = true; markDirty(); };
  $("gs-slkey").onchange = e => { A.settings.slKey = e.target.value; markDirty(); };
  $("gs-invis").onchange = e => { A.settings.invis = e.target.checked; markDirty(); };
  passEditor($("gs-passes"), A.passes, list => { A.passes = list; markDirty(); }, { showIds: true });
  thumbEditor($("gs-thumb"), A.thumb, { snapshot: snapshotView, onChange: st => { if (!A.thumb && st.auto && !st.base && !st.title?.text) return; if (JSON.stringify(st) !== JSON.stringify(A.thumb)) { A.thumb = st; markDirty(); } } });
};

// ---------------- loop ----------------
function frame() {
  requestAnimationFrame(frame);
  if (game || $("st-view").hidden) return;
  const w = view.clientWidth, h = view.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  placeCamera();
  tools.frame();
  renderer.render(scene, camera);
}
frame();
loadLua().catch(() => log("warning", "The Lua engine couldn't load. Check your internet connection."));
log("info", "Welcome to Advanced mode! print() and errors from your scripts show up here.");

// ---------------- switching between Advanced and Beginner (the same game) ----------------
// Save, mark the game as Beginner (with its Workspace parts as Beginner parts), and open the Beginner editor.
// The tree stays saved, so scripts and GUIs are still there when you come back.
let switching = false;
async function switchMode(to) {
  if (!user || !A.id || switching || to !== "beginner") return;
  switching = true;
  try {
    syncEditor();
    A.title = $("st-title").value.trim();
    await update(ref(db, `studio/${A.owner}/${A.id}`), { mode: "beginner", tree: A.tree, parts: treeToParts(A.tree), title: A.title, desc: A.desc, settings: A.settings, passes: A.passes, thumb: A.thumb, t: Date.now() });
    A.dirty = false;
    location.href = `studio.html?open=${encodeURIComponent(A.id)}${A.owner !== user.uid ? `&owner=${encodeURIComponent(A.owner)}` : ""}`;
  } catch (e) { switching = false; dbProblem(e); toast("Couldn't switch modes. Your game is still here.", "err"); }
}
document.querySelector('.st-mode a[href="studio.html"]').addEventListener("click", e => { if (!A.id) return; e.preventDefault(); switchMode("beginner"); });
let modeOff = null;
function watchMode() {
  modeOff?.();
  if (!A.id || !A.owner) return;
  modeOff = onValue(ref(db, `studio/${A.owner}/${A.id}/mode`), snap => {
    if (snap.val() !== "beginner" || switching) return;
    switching = true;
    toast("A teammate switched this game to Beginner mode. Opening it there…");
    setTimeout(() => { location.href = `studio.html?open=${encodeURIComponent(A.id)}${A.owner !== user.uid ? `&owner=${encodeURIComponent(A.owner)}` : ""}`; }, 1800);
  }, () => {});
}

// ---------------- 🤖 the AI helper's adapter (see studio-ai.js) ----------------
// How the helper reads this game, changes it and tests it. Paths are Explorer names joined with "/": "Workspace/Lobby/Door".
const r1 = v => Math.round(v * 10) / 10;
function nodeByPath(path) {
  const bits = String(path || "").split("/").map(x => x.trim()).filter(Boolean);
  if (bits[0]?.toLowerCase() === "game") bits.shift();
  let n = A.tree;
  for (let i = 0; i < bits.length; i++) {
    let b = bits[i];
    if (i === 0 && b.toLowerCase() === "workspace") b = "Workspace";
    let next = (n.k || []).find(c => c.n === b) || (n.k || []).find(c => c.n?.toLowerCase() === b.toLowerCase());
    // "StarterPlayerScripts/X" without "StarterPlayer/" in front
    if (!next && i === 0 && /^Starter(Player|Character)Scripts$/i.test(b)) next = A.tree.k.find(c => c.c === "StarterPlayer")?.k?.find(c => c.c.toLowerCase() === b.toLowerCase());
    if (!next) return null;
    n = next;
  }
  return n;
}
const pathOf = id => { const out = []; let r = findNode(A.tree, id); while (r && r.node.i !== "root") { out.unshift(r.node.n); r = r.parent ? findNode(A.tree, r.parent.i) : null; } return out.join("/"); };
function describeTree() {
  const lines = [], scripts = [];
  let count = 0;
  const walk = (n, depth, path) => {
    for (const c of n.k || []) {
      const p = path ? `${path}/${c.n}` : c.n;
      if (++count <= 260) {
        let extra = "";
        if (PART_CLASSES.has(c.c)) { const q = c.p || {}; extra = ` pos=${(q.Position || []).map(r1)} size=${(q.Size || []).map(r1)} ${q.Color || ""}${q.Behavior && q.Behavior !== "None" ? " " + q.Behavior : ""}${q.Anchored === false ? " unanchored" : ""}${q.Transparency ? " see-through" : ""}`; }
        else if (SCRIPT_CLASSES.has(c.c)) { extra = ` (${(c.s || "").split("\n").length} lines)`; scripts.push({ p, c }); }
        else if (c.p && Object.keys(c.p).length) extra = " " + JSON.stringify(c.p).slice(0, 90);
        lines.push(`${"  ".repeat(depth)}${c.n} [${c.c}]${extra}`);
      }
      walk(c, depth + 1, p);
    }
  };
  walk(A.tree, 0, "");
  if (count > 260) lines.push(`…and ${count - 260} more objects`);
  // the script that's open first, then the rest, up to about 14,000 characters
  scripts.sort((a, b) => (b.c.i === A.active) - (a.c.i === A.active));
  let room = 14000;
  const src = scripts.map(({ p, c }) => { const t = (c.s || "").slice(0, Math.max(0, room)); room -= t.length; return room > -1 && t ? `--- ${c.c} ${p}${c.i === A.active ? " (open in the editor)" : ""} ---\n${t}` : `--- ${c.c} ${p} (too long to show) ---`; });
  const s = sel();
  return [`Explorer tree:`, ...lines, ``, `Scripts:`, ...(src.length ? src : ["(none yet)"]),
    s ? `\nSelected in the Explorer: ${pathOf(s.node.i)} [${s.node.c}]` : "",
    `Game settings: ${JSON.stringify({ sky: A.settings.sky, cam: A.settings.cam })}`,
    recentOut.length ? `\nRecent Output:\n${recentOut.slice(-15).join("\n")}` : ""].join("\n");
}
// a node from the AI: fresh ids, sensible defaults for parts, children cleaned too
function fromAI(n) {
  if (!n || typeof n !== "object" || typeof n.c !== "string") throw new Error("a new object needs a class (\"c\")");
  const o = { i: uid(), c: n.c, n: String(n.n || n.c).slice(0, 60) };
  if (PART_CLASSES.has(n.c)) { o.p = { ...newPart(o.n).p, ...(n.p || {}) }; if (n.c === "SpawnLocation" && !n.p?.Behavior) o.p.Behavior = "Spawn"; if (n.c === "TrussPart" && !n.p?.Behavior) o.p.Behavior = "Ladder"; }
  else if (n.p) o.p = { ...n.p };
  if (n.a) o.a = { ...n.a };
  if (typeof n.s === "string") o.s = n.s;
  else if (SCRIPT_CLASSES.has(n.c)) o.s = "";
  const kids = Array.isArray(n.k) ? n.k : [];
  if (kids.length || !SCRIPT_CLASSES.has(n.c)) o.k = kids.map(fromAI);
  return o;
}
const aiAdapter = {
  mode: "advanced",
  projectId: () => A.id,
  title: () => $("st-title").value.trim(),
  describe: () => { syncEditor(); return describeTree(); },
  testing: () => !!game,
  apply({ scripts, ops }) {
    syncEditor();
    remember();   // one Undo step for everything
    const done = [], errors = [];
    let opened = null, world = false;
    for (const sc of scripts) {
      const bits = sc.path.split("/").filter(Boolean), name = bits.pop(), parent = nodeByPath(bits.join("/"));
      if (!name || !parent) { errors.push(`Couldn't find "${bits.join("/")}" for the script ${name || ""}`); continue; }
      let node = (parent.k || []).find(c => c.n === name && SCRIPT_CLASSES.has(c.c));
      if (node) { node.s = sc.source; if (node.c !== sc.cls) node.c = sc.cls; done.push(`Updated ${node.c} ${sc.path}`); }
      else { node = { i: uid(), c: sc.cls, n: name, s: sc.source }; (parent.k = parent.k || []).push(node); A.open.add(parent.i); done.push(`Added ${sc.cls} ${sc.path}`); }
      opened = opened || node.i;
      if (!A.tabs.includes(node.i)) A.tabs.push(node.i);
    }
    for (const op of ops) {
      try {
        if (op.add) {
          const into = nodeByPath(op.to || "Workspace");
          if (!into) throw new Error(`Couldn't find "${op.to}"`);
          const n = fromAI(op.add);
          (into.k = into.k || []).push(n); A.open.add(into.i);
          done.push(`Added ${n.c} "${n.n}" to ${op.to || "Workspace"}`); world = true;
          if (SCRIPT_CLASSES.has(n.c)) opened = opened || n.i;
        } else if (op.set) {
          const n = nodeByPath(op.set);
          if (!n || n.i === "root") throw new Error(`Couldn't find "${op.set}"`);
          if (op.p && typeof op.p === "object") n.p = { ...(n.p || {}), ...op.p };
          if (op.a && typeof op.a === "object") n.a = { ...(n.a || {}), ...op.a };
          if (typeof op.s === "string" && SCRIPT_CLASSES.has(n.c)) n.s = op.s;
          if (op.n && !isService(n)) n.n = String(op.n).slice(0, 60);
          done.push(`Changed ${op.set}`); world = true;
        } else if (op.delete) {
          const n = nodeByPath(op.delete);
          if (!n || isService(n)) throw new Error(`Couldn't delete "${op.delete}"`);
          const r = findNode(A.tree, n.i);
          r.parent.k = r.parent.k.filter(c => c !== n);
          if (A.sel === n.i) A.sel = null;
          done.push(`Deleted ${op.delete}`); world = true;
        } else if (op.settings && typeof op.settings === "object") {
          A.settings = cleanSettings({ ...A.settings, ...op.settings, camSet: op.settings.cam ? true : A.settings.camSet });
          done.push("Changed the game settings"); world = true;
        } else if (!("test" in op)) throw new Error("Didn't understand " + JSON.stringify(op).slice(0, 80));
      } catch (e) { errors.push(e.message); }
    }
    if (!done.length) { undoStack.pop(); return { done, errors }; }
    markDirty();
    if (opened) A.active = opened;
    renderAll();
    return { done, errors };
  },
  async test(seconds) {
    syncEditor();
    const problems = [];
    const walk = (n, path) => { for (const c of n.k || []) { const p = path ? `${path}/${c.n}` : c.n; if (SCRIPT_CLASSES.has(c.c)) problems.push(checkSyntax(c.s || "", p)); walk(c, p); } };
    walk(A.tree, "");
    const syntax = (await Promise.all(problems)).filter(Boolean);
    const reach = jumpCheck(workspaceParts(A.tree).map(n => { const q = nodeToPart(n); return { ...q, kind: { spawn: "spawn", checkpoint: "checkpoint", finish: "finish", coin: "coin", kill: "kill", bounce: "bounce", ladder: "ladder", teleport: "teleport", lowgrav: "zone", spin: "kill" }[q.t] || "block", label: `${n.n} (${pathOf(n.i)})` }; }));
    if (syntax.length) return { ran: false, problems: syntax.map(e => "Syntax error: " + e), lines: [], reach };
    if (game) stopTest();
    testCapture = []; lastStats = null;
    toast(`🤖 The AI helper is testing your game for ${seconds} seconds…`);
    await startTest();
    await new Promise(r => setTimeout(r, seconds * 1000));
    const lines = testCapture; testCapture = null;
    if (game) stopTest();
    return { ran: true, problems: lines.filter(l => l.startsWith("error:")), lines, stats: lastStats?.length ? lastStats.map(s => `${s.n}=${s.v}`).join(", ") : "", reach };
  },
  play: () => startTest(),
};

// ---------------- start ----------------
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
  const q = new URLSearchParams(location.search), want = q.get("open"), owner = q.get("owner") || u.uid;
  if (!want || !/^[A-Za-z0-9_-]+$/.test(want) || !/^[A-Za-z0-9_-]+$/.test(owner)) { location.replace("create.html"); return; }
  get(ref(db, `studio/${owner}/${want}`)).then(snap => {
    const data = snap.val();
    $("loading").style.display = "none";
    if (!data) { toast("That game doesn't exist, or you're not one of its collaborators.", "err"); setTimeout(() => location.replace("create.html"), 1500); return; }
    if (data.mode === "file") { location.replace(`studio-file.html?open=${encodeURIComponent(want)}${owner !== u.uid ? `&owner=${encodeURIComponent(owner)}` : ""}`); return; }   // an uploaded HTML / Scratch game
    // a game last edited in Beginner: merge its parts into the tree (or build a tree if it never had one)
    const wasBeginner = data.mode !== "advanced";
    if (wasBeginner) {
      const parts = cleanParts(data.parts);
      data.tree = data.tree ? mergeParts(cleanTree(data.tree), parts) : partsToTree(parts, data.settings);
    }
    load(want, data, owner);
    // opening it here makes Advanced the up-to-date side (so Team Create and Beginner pick up this tree)
    const claim = wasBeginner ? update(ref(db, `studio/${owner}/${want}`), { mode: "advanced", tree: A.tree }) : Promise.resolve();
    claim.catch(() => {}).finally(watchMode);
    if (wasBeginner) toast("Switched to Advanced mode. Your parts are in the Workspace.");
    if (q.get("publish") === "1" && owner === u.uid) setTimeout(publish, 900);
  }, e => { dbProblem(e); $("loading").textContent = "Couldn't open that game."; });
  load(null, { tree: TEMPLATES.baseplate.make() });
});

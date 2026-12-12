// Roblox Studio-style building tools, shared by both Studios:
//   Select (1)  click parts, drag them around
//   Move   (2)  drag the colored arrows to slide along X (red), Y (green) or Z (blue)
//   Scale  (3)  drag the balls on each face to make that side bigger or smaller (the other side stays put)
//   Rotate (4)  drag the rings to turn the part
// In every tool you can also grab the selected part itself and drag it: it slides over the ground and
// sits on top of (or against the side of) whatever part is under your mouse, like in Roblox Studio.
//
// The Studio tells the tools about the selection with a "box": { x, y, z, w, h, d, rx, ry, rz, group }
// (group = several parts, e.g. a Model: those can be moved but not scaled or rotated).
import * as THREE from "three";

const COLORS = [0xff4d4d, 0x3ddc84, 0x4d8dff]; // X, Y, Z
const HOVER = 0xffd54a;
const AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const D2R = Math.PI / 180;

/**
 * opts: { scene, camera, canvas, host (element for the toolbar),
 *         getBox() -> box or null, selMeshes() -> meshes of the selection, pickables() -> all part meshes,
 *         begin(), setBox(box, startBox), end(changed), moveSnap() -> studs, onTool(name) }
 */
export function createTools(opts) {
  const { scene, camera, canvas } = opts;
  let tool = "move", rotSnap = 15;
  try { tool = localStorage.getItem("bh_studio_tool") || "move"; rotSnap = +(localStorage.getItem("bh_studio_rotsnap") ?? 15); } catch {}

  // ---------------- toolbar ----------------
  const bar = document.createElement("div");
  bar.className = "tl-bar";
  bar.innerHTML = `
    <button data-tool="select" title="Select (1)"><b>🖱</b>Select</button>
    <button data-tool="move" title="Move (2): drag the arrows"><b>✥</b>Move</button>
    <button data-tool="scale" title="Scale (3): drag the balls"><b>⤢</b>Scale</button>
    <button data-tool="rotate" title="Rotate (4): drag the rings"><b>⟳</b>Rotate</button>
    <span class="tl-sep"></span>
    <label title="How many degrees each step of Rotate turns">Turn <select data-rot>${[0, 5, 15, 45, 90].map(v => `<option value="${v}" ${v === rotSnap ? "selected" : ""}>${v ? v + "°" : "free"}</option>`).join("")}</select></label>
    <span class="tl-sep"></span>
    <button data-toolbox title="Ready-made models (T)" class="tl-tb"><b>🧰</b>Toolbox</button>`;
  opts.host.appendChild(bar);
  bar.addEventListener("click", e => {
    const b = e.target.closest("[data-tool]");
    if (b) setTool(b.dataset.tool);
    if (e.target.closest("[data-toolbox]")) opts.onToolbox?.();
  });
  bar.querySelector("[data-rot]").onchange = e => { rotSnap = +e.target.value; try { localStorage.setItem("bh_studio_rotsnap", rotSnap); } catch {} };
  function setTool(t) {
    tool = t;
    bar.querySelectorAll("[data-tool]").forEach(b => b.classList.toggle("on", b.dataset.tool === t));
    try { localStorage.setItem("bh_studio_tool", t); } catch {}
    opts.onTool?.(t);
  }
  setTool(tool);
  const markToolbox = on => bar.querySelector("[data-toolbox]").classList.toggle("on", !!on);

  // ---------------- the handles ----------------
  const gizmo = new THREE.Group();
  gizmo.renderOrder = 20;
  scene.add(gizmo);
  const mat = c => new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const handles = []; // { mesh (visible), hit (invisible, bigger, for clicking), kind, axis, sign, color }
  const addHandle = (mesh, hit, kind, axis, sign) => {
    mesh.renderOrder = 20; mesh.add(hit);
    hit.userData.h = handles.length;
    handles.push({ mesh, hit, kind, axis, sign, color: COLORS[axis] });
    gizmo.add(mesh);
  };
  // move: an arrow (shaft + cone) on both sides of each axis
  const coneG = new THREE.ConeGeometry(0.32, 0.9, 18), shaftG = new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8);
  coneG.translate(0, 1.55, 0); shaftG.translate(0, 0.6, 0);
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const g = new THREE.Group();
    const cone = new THREE.Mesh(coneG, mat(COLORS[a])), shaft = new THREE.Mesh(shaftG, cone.material);
    cone.renderOrder = shaft.renderOrder = 20;
    g.add(cone, shaft);
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 2.2, 8).translate(0, 1.1, 0), hitMat);
    g.material = cone.material; // so hover can recolor it
    addHandle(g, hit, "move", a, s);
  }
  // scale: a ball on each face
  const ballG = new THREE.SphereGeometry(0.36, 18, 12);
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) addHandle(new THREE.Mesh(ballG, mat(COLORS[a])), new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), hitMat), "scale", a, s);
  // rotate: a ring around each axis (rebuilt when its size changes)
  for (let a = 0; a < 3; a++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 64), mat(COLORS[a]));
    addHandle(ring, new THREE.Mesh(new THREE.TorusGeometry(1, 0.25, 6, 48), hitMat), "rotate", a, 1);
  }
  let ringKey = "";

  // ---------------- math helpers ----------------
  const rotMatrix = box => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((box.rx || 0) * D2R, (box.ry || 0) * D2R, (box.rz || 0) * D2R, "YXZ"));
  // half the size of the box along each WORLD axis (a turned part sticks out further)
  function worldHalf(box) {
    const e = rotMatrix(box).elements, h = [box.w / 2, box.h / 2, box.d / 2];
    return [0, 1, 2].map(i => Math.abs(e[i]) * h[0] + Math.abs(e[4 + i]) * h[1] + Math.abs(e[8 + i]) * h[2]);
  }
  // the part's own axes, in world space
  const localAxes = box => { const m = rotMatrix(box); return [0, 1, 2].map(i => new THREE.Vector3().setFromMatrixColumn(m, i)); };
  // the axis each ring turns around (Orientation is applied Y, then X, then Z)
  function ringAxes(box) {
    const ry = new THREE.Matrix4().makeRotationY((box.ry || 0) * D2R), rx = new THREE.Matrix4().makeRotationX((box.rx || 0) * D2R);
    return [new THREE.Vector3(1, 0, 0).applyMatrix4(ry), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1).applyMatrix4(rx).applyMatrix4(ry)];
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function setRay(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray;
  }
  // where along the line P0 + s*u the mouse ray passes closest
  function axisParam(r, P0, u) {
    const w0 = P0.clone().sub(r.origin), b = u.dot(r.direction), d = u.dot(w0), e = r.direction.dot(w0);
    const den = 1 - b * b;
    if (den < 1e-4) return null;
    return (b * e - d) / den;
  }
  const snapTo = (v, s) => (s > 0 ? Math.round(v / s) * s : Math.round(v * 100) / 100);
  const clean = v => Math.round(v * 1000) / 1000;

  // ---------------- place the handles every frame ----------------
  function frame() {
    const box = opts.getBox();
    const show = !!box && tool !== "select" && !(box.group && tool !== "move");
    gizmo.visible = show;
    if (!show) return;
    const c = new THREE.Vector3(box.x, box.y, box.z);
    const k = Math.max(0.15, camera.position.distanceTo(c) * 0.035); // handles stay the same size on screen
    const half = worldHalf(box);
    for (const h of handles) h.mesh.visible = h.kind === tool;
    if (tool === "move") for (const h of handles) if (h.kind === "move") {
      const dir = AX[h.axis].clone().multiplyScalar(h.sign);
      h.mesh.position.copy(c).addScaledVector(dir, half[h.axis] + 0.2 * k);
      h.mesh.quaternion.setFromUnitVectors(AX[1], dir);
      h.mesh.scale.setScalar(k);
    }
    if (tool === "scale") {
      const ax = localAxes(box), hl = [box.w / 2, box.h / 2, box.d / 2];
      for (const h of handles) if (h.kind === "scale") { h.mesh.position.copy(c).addScaledVector(ax[h.axis], h.sign * (hl[h.axis] + 0.55 * k)); h.mesh.scale.setScalar(k); }
    }
    if (tool === "rotate") {
      const R = Math.hypot(box.w, box.h, box.d) / 2 + 0.8 * k, key = R.toFixed(2) + "|" + k.toFixed(2);
      if (key !== ringKey) {
        ringKey = key;
        for (const h of handles) if (h.kind === "rotate") {
          h.mesh.geometry.dispose(); h.mesh.geometry = new THREE.TorusGeometry(R, 0.07 * k, 8, 72);
          h.hit.geometry.dispose(); h.hit.geometry = new THREE.TorusGeometry(R, 0.35 * k, 6, 48);
        }
      }
      const axes = ringAxes(box);
      for (const h of handles) if (h.kind === "rotate") { h.mesh.position.copy(c); h.mesh.quaternion.setFromUnitVectors(AX[2], axes[h.axis]); }
    }
  }

  function handleAt(cx, cy) {
    if (!gizmo.visible) return null;
    setRay(cx, cy);
    const hits = ray.intersectObjects(handles.filter(h => h.mesh.visible).map(h => h.hit), false);
    return hits.length ? handles[hits[0].object.userData.h] : null;
  }
  let hovered = null;
  const paint = (h, c) => { const m = h.mesh.material || h.mesh.children[0]?.material; if (m) m.color.setHex(c); };
  canvas.addEventListener("pointermove", e => {
    if (drag || e.buttons) return;
    const h = handleAt(e.clientX, e.clientY);
    if (h === hovered) return;
    if (hovered) paint(hovered, hovered.color);
    hovered = h;
    if (h) paint(h, HOVER);
    canvas.style.cursor = h ? "grab" : "";
  });

  // ---------------- dragging ----------------
  let drag = null;
  /** Pointer went down on the view: grab a handle if there's one there. Returns true if the tools took it. */
  function down(e) {
    if (e.button !== 0 || e.shiftKey) return false;
    const h = handleAt(e.clientX, e.clientY);
    if (!h) return false;
    const box = { ...opts.getBox() };
    const c = new THREE.Vector3(box.x, box.y, box.z);
    drag = { h, start: box, c, changed: false };
    const r = setRay(e.clientX, e.clientY);
    if (h.kind === "move") { drag.u = AX[h.axis].clone(); drag.s0 = axisParam(r, c, drag.u); }
    if (h.kind === "scale") { drag.u = localAxes(box)[h.axis].multiplyScalar(h.sign); drag.s0 = axisParam(r, c, drag.u); }
    if (h.kind === "rotate") {
      const n = ringAxes(box)[h.axis];
      drag.n = n; drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, c);
      drag.b1 = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(n).normalize() : new THREE.Vector3(1, 0, 0).cross(n).normalize();
      drag.b2 = n.clone().cross(drag.b1);
      drag.a0 = angleOn(r);
    }
    if ((h.kind !== "rotate" && drag.s0 == null) || (h.kind === "rotate" && drag.a0 == null)) { drag = null; return false; }
    opts.begin();
    canvas.style.cursor = "grabbing";
    return true;
  }
  function angleOn(r) {
    const p = new THREE.Vector3();
    if (!r.intersectPlane(drag.plane, p)) return null;
    const v = p.sub(drag.c);
    return Math.atan2(v.dot(drag.b2), v.dot(drag.b1));
  }
  /** Start dragging the selected part itself (it slides over surfaces). */
  function grabBody(e) {
    if (!opts.getBox()) return false;
    const box = { ...opts.getBox() };
    setRay(e.clientX, e.clientY);
    const hit = ray.intersectObjects(opts.selMeshes(), false)[0];
    const at = hit ? hit.point : new THREE.Vector3(box.x, box.y, box.z);
    drag = { body: true, start: box, off: new THREE.Vector3(box.x - at.x, box.y - at.y, box.z - at.z), x: e.clientX, y: e.clientY, active: false, changed: false };
    return true;
  }
  /** Where a thing would land under the mouse: { point, normal } on a part or the ground (y = 0). */
  function surfaceAt(cx, cy, skip = []) {
    setRay(cx, cy);
    const skipSet = new Set(skip);
    const hit = ray.intersectObjects(opts.pickables().filter(m => !skipSet.has(m)), false)[0];
    let best = null;
    if (hit && hit.face) best = { point: hit.point.clone(), normal: hit.face.normal.clone().transformDirection(hit.object.matrixWorld), dist: hit.distance };
    const g = new THREE.Vector3();
    if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), g)) {
      const dist = g.distanceTo(ray.ray.origin);
      if (!best || dist < best.dist) best = { point: g, normal: new THREE.Vector3(0, 1, 0), dist };
    }
    return best;
  }
  function move(e) {
    if (!drag) return false;
    const r = setRay(e.clientX, e.clientY), S = drag.start, step = opts.moveSnap();
    let box = null;
    if (drag.body) {
      if (!drag.active) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return true; drag.active = true; opts.begin(); }
      const s = surfaceAt(e.clientX, e.clientY, opts.selMeshes());
      if (!s) return true;
      // sit against the face under the mouse (pick the main direction it points)
      const n = s.normal, a = [0, 1, 2].reduce((m, i) => (Math.abs(n.getComponent(i)) > Math.abs(n.getComponent(m)) ? i : m), 0);
      const sign = Math.sign(n.getComponent(a)) || 1, half = worldHalf(S);
      const p = [s.point.x + drag.off.x, s.point.y + drag.off.y, s.point.z + drag.off.z];
      for (let i = 0; i < 3; i++) p[i] = i === a ? s.point.getComponent(i) + sign * half[i] : snapTo(p[i], step);
      if (a !== 1) p[1] = Math.max(p[1], half[1]); // don't sink under the ground when sliding along a wall
      box = { ...S, x: clean(p[0]), y: clean(p[1]), z: clean(p[2]) };
    } else if (drag.h.kind === "move") {
      const s = axisParam(r, drag.c, drag.u);
      if (s == null) return true;
      const ds = snapTo(s - drag.s0, step);
      box = { ...S, x: clean(S.x + drag.u.x * ds), y: clean(S.y + drag.u.y * ds), z: clean(S.z + drag.u.z * ds) };
    } else if (drag.h.kind === "scale") {
      const s = axisParam(r, drag.c, drag.u);
      if (s == null) return true;
      const key = ["w", "h", "d"][drag.h.axis], min = Math.max(0.1, step || 0.1);
      const size = Math.max(min, clean(S[key] + snapTo(s - drag.s0, step)));
      const grow = size - S[key];
      box = { ...S, [key]: size, x: clean(S.x + drag.u.x * grow / 2), y: clean(S.y + drag.u.y * grow / 2), z: clean(S.z + drag.u.z * grow / 2) };
    } else if (drag.h.kind === "rotate") {
      const a = angleOn(r);
      if (a == null) return true;
      let deg = (a - drag.a0) / D2R;
      deg = ((deg + 540) % 360) - 180;
      deg = rotSnap ? Math.round(deg / rotSnap) * rotSnap : Math.round(deg);
      const key = ["rx", "ry", "rz"][drag.h.axis];
      let v = (S[key] || 0) + deg;
      v = ((v + 540) % 360) - 180; if (v === -180) v = 180;
      box = { ...S, [key]: clean(v) };
    }
    if (box) {
      const same = ["x", "y", "z", "w", "h", "d", "rx", "ry", "rz"].every(k => (box[k] || 0) === (S[k] || 0));
      if (!same) drag.changed = true;
      opts.setBox(box, S);
    }
    return true;
  }
  /** Pointer released. Returns { took, changed } — took = the tools were dragging something. */
  function up() {
    if (!drag) return { took: false, changed: false };
    const d = drag;
    drag = null;
    canvas.style.cursor = "";
    if (d.body && !d.active) return { took: true, changed: false, click: true };
    opts.end(d.changed);
    return { took: true, changed: d.changed };
  }

  // number keys pick a tool (like Ctrl+1..4 in Roblox Studio, but browsers keep Ctrl+number for tabs)
  addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input,textarea,select,.CodeMirror")) return;
    const t = { 1: "select", 2: "move", 3: "scale", 4: "rotate" }[e.key];
    if (t && canvas.offsetParent) setTool(t);
    if ((e.key === "t" || e.key === "T") && canvas.offsetParent) opts.onToolbox?.();
  });

  return {
    get tool() { return tool; },
    get dragging() { return !!drag; },
    setTool, frame, down, grabBody, move, up, surfaceAt, markToolbox,
    hide() { gizmo.visible = false; },
    // where each visible handle is on screen (used by the automated tests)
    handlePoints() {
      const r = canvas.getBoundingClientRect();
      return handles.filter(h => gizmo.visible && h.mesh.visible).map(h => {
        const p = h.kind === "move" ? h.mesh.localToWorld(new THREE.Vector3(0, 1.4, 0)) : h.kind === "rotate" ? h.mesh.localToWorld(new THREE.Vector3(h.mesh.geometry.parameters.radius, 0, 0)) : h.mesh.getWorldPosition(new THREE.Vector3());
        p.project(camera);
        return { kind: h.kind, axis: h.axis, sign: h.sign, x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
      });
    }, // e.g. while taking a thumbnail picture (frame() shows them again)
  };
}

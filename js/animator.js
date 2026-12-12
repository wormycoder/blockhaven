// 🎬 Animation Editor (animator.html): make emotes and animation packs, then publish them to the Marketplace.
//
// How it works:
//  - Your avatar stands in a little 3D scene. Pick a body part (click it, or use the buttons on the right)
//    and turn it with the sliders: forward/back, twist, and out to the side.
//  - Turning something at the red line (the playhead) makes a KEYFRAME there: a saved pose at that moment.
//    The diamonds on the timeline are keyframes. Drag them to move them in time.
//  - Press Play: the avatar blends smoothly from one keyframe to the next (see samplePose in customanim.js).
//  - An emote is one animation. An animation pack is three: how you stand (Idle), walk (Walk) and jump (Jump).
//  - 🔁 Loops: "Plays once", "Everything" (the whole animation repeats) or "A part": it plays from the start once,
//    then repeats just the green section on the timeline forever. Pick keyframes and press "Loop picked keyframes",
//    or drag the green handles. (The section is saved as ls / le on the clip; customanim.js plays it.)
//  - Save draft keeps it in this browser. Publish puts it in the Marketplace (10 Bricks, like other items),
//    where anyone can get it, and it plays in every 3D game — other players see it too.
import * as THREE from "three";
import { db, ref, get, update, push, watchUser } from "./firebase.js";
import { buildAvatar, syncHead } from "./avatar3d.js";
import { fixA, DEFAULT_AVATAR } from "./avatar.js";
import { EMOTES } from "./emotes.js";
import { JOINTS, JOINT_NAMES, cleanAnim, cleanClip, samplePose, applyPose, restPose, clipFromEmote, registerAnim, EASES, loopsPart } from "./customanim.js";
import { SITE, esc, toast } from "./ui.js";
import { initVoice } from "./voice.js";

const PUBLISH_FEE = 10;   // same as other Marketplace items (market.js)
const $ = id => document.getElementById(id);
const CLIP_NAMES = { main: "Emote", idle: "Idle", walk: "Walk", air: "Jump" };
// what each slider means, per joint (x, y, z turns of that joint, in degrees)
const AXES = {
  torso: [["Lean", "forward + / back −"], ["Turn", "left / right"], ["Tilt", "side to side"]],
  head: [["Nod", "down + / up −"], ["Turn", "left / right"], ["Tilt", "side to side"]],
  arm: [["Swing", "forward − / back +"], ["Twist", "around the arm"], ["Out", "away from the body"]],
  leg: [["Swing", "forward − / back +"], ["Twist", "around the leg"], ["Out", "away from the body"]],
};
// moving a part (in avatar units: the whole avatar is about 2.35 tall). Any part can go anywhere, even off the body.
const MOVES = [["Move side", "left − / right +"], ["Move up", "down − / up +"], ["Move forward", "back − / front +"]];
// snapping: keyframes land on "snap points" (so many per second), turns snap to so many degrees, moves to so many units
const SNAP = Object.assign({ on: true, per: 10, deg: 0, move: 0 }, (() => { try { return JSON.parse(localStorage.getItem("bh-anim-snap") || "{}"); } catch { return {}; } })());
const saveSnap = () => { try { localStorage.setItem("bh-anim-snap", JSON.stringify(SNAP)); } catch { /* storage blocked */ } };
const snapT = t => (SNAP.on && SNAP.per > 0 ? Math.round(t * SNAP.per) / SNAP.per : t);
const snapV = (v, n) => { const st = n >= 3 ? SNAP.move : SNAP.deg; return st > 0 ? Math.round(v / st) * st : v; };
let user = null, profile = null;

// ---------------------------------------------------------------- the animation being edited
let A = null;   // { id (draft id), pub (Marketplace item id if published), name, kind, clips: { main } | { idle, walk, air } }
let cur = "main", sel = "armR", selKey = -1, time = 0, playing = false;
// picking several keyframes: click = just that one, Shift+click = everything between it and the last one you clicked,
// Ctrl (or ⌘) + click = add / remove just that one. Picked keyframes move, change and delete together.
let picked = new Set(), anchor = null;
const pickedKeys = () => clip().keys.filter(k => picked.has(k));
const newDraftId = () => "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const key = (t, p, e) => ({ t: Math.round(t * 100) / 100, p: JSON.parse(JSON.stringify(p)), ...(e ? { e } : {}) });
function starter(kind) {
  if (kind === "pack") {
    const P = (o = {}) => ({ ...restPose(), ...o });
    return {
      idle: { len: 2, loop: true, keys: [key(0, P({ armL: [0, 0, -6], armR: [0, 0, 6] })), key(1, P({ armL: [-6, 0, -10], armR: [-6, 0, 10], head: [4, 0, 0] }))] },
      walk: { len: 0.6, loop: true, keys: [key(0, P({ legL: [-35, 0, 0], legR: [35, 0, 0], armL: [35, 0, 0], armR: [-35, 0, 0] })), key(0.3, P({ legL: [35, 0, 0], legR: [-35, 0, 0], armL: [-35, 0, 0], armR: [35, 0, 0] }))] },
      air: { len: 1, loop: true, keys: [key(0, P({ armL: [-150, 0, 0], armR: [-150, 0, 0], legL: [-20, 0, 0], legR: [15, 0, 0] }))] },
    };
  }
  return { main: { len: 2, loop: false, keys: [key(0, restPose()), key(0.6, { ...restPose(), armR: [-160, 0, 0] }), key(1.2, { ...restPose(), armR: [-160, 0, -25] }), key(2, restPose())] } };
}
function fresh(kind = "emote") { A = { id: newDraftId(), pub: null, name: "", kind, clips: starter(kind) }; cur = kind === "pack" ? "idle" : "main"; time = 0; selKey = -1; picked.clear(); refreshAll(); }
const clip = () => A.clips[cur];

// ---------------------------------------------------------------- 3D view
const view = $("an-view");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });   // see-through, so the page's gradient shows behind
renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
view.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(3, 8, 5); scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(4, 40), new THREE.MeshLambertMaterial({ color: 0x3a3f52 }));
floor.rotation.x = -Math.PI / 2; scene.add(floor);
const grid = new THREE.GridHelper(8, 16, 0x5b6275, 0x464c5e); grid.position.y = 0.002; scene.add(grid);
let model = null;
const box = new THREE.BoxHelper(undefined, 0xfacc15); box.visible = false; scene.add(box);
function setModel(av) {
  if (model) scene.remove(model);
  model = buildAvatar(THREE, fixA(av || DEFAULT_AVATAR));
  scene.add(model);
  highlight();
}
// orbit camera: drag to turn, scroll to zoom
const orbit = { yaw: 0.5, pitch: 0.2, dist: 7.5 };
function placeCamera() {
  const { yaw, pitch, dist } = orbit;
  camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, 1.6 + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
  camera.lookAt(0, 1.5, 0);
}
let drag = null;
renderer.domElement.addEventListener("pointerdown", e => { drag = { x: e.clientX, y: e.clientY, moved: false }; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener("pointermove", e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  orbit.yaw -= dx * 0.008; orbit.pitch = Math.max(-0.4, Math.min(1.3, orbit.pitch + dy * 0.006));
  drag.x = e.clientX; drag.y = e.clientY;
});
renderer.domElement.addEventListener("pointerup", e => { if (drag && !drag.moved) pick(e); drag = null; });
renderer.domElement.addEventListener("wheel", e => { e.preventDefault(); orbit.dist = Math.max(3, Math.min(16, orbit.dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
// clicking a body part picks that joint
const PART_JOINT = { head: "head", torso: "torso", rarm: "armL", larm: "armR", rleg: "legL", lleg: "legR" };
function pick(e) {
  if (!model) return;
  const r = renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  const meshes = model.userData.meshes || {};
  const hit = rc.intersectObjects(Object.values(meshes), true)[0];
  if (!hit) return;
  for (const [part, m] of Object.entries(meshes)) {
    let o = hit.object; while (o && o !== m) o = o.parent;
    if (o === m && PART_JOINT[part]) { sel = PART_JOINT[part]; highlight(); drawSide(); return; }
  }
}
function highlight() {
  if (!model) return;
  const part = Object.keys(PART_JOINT).find(k => PART_JOINT[k] === sel);
  const m = model.userData.meshes?.[part];
  box.visible = !!m; if (m) box.setFromObject(m);
}
function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
}
addEventListener("resize", resize);

// ---------------------------------------------------------------- playing + drawing
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (playing && A) {
    time += dt * (clip().speed || 1);   // (the clip's own speed, the same one games use)
    const c = clip();
    if (loopsPart(c) && time >= c.le) time = c.ls + ((time - c.ls) % (c.le - c.ls));   // 🔁 back to the start of the loop section
    else if (time > c.len) { if (c.loop || cur !== "main") time %= c.len; else { time = c.len; playing = false; drawControls(); } }
    drawTime();
  }
  if (model && A) {
    // the walk preview walks on the spot; the jump preview bobs up and down
    model.position.y = cur === "air" ? 0.35 + Math.sin(now / 300) * 0.15 : 0;
    applyPose(model, samplePose(clip(), time));
    syncHead(model);
    if (box.visible) highlight();
  }
  placeCamera();
  renderer.render(scene, camera);
}

// ---------------------------------------------------------------- editing
const keyAt = t => clip().keys.findIndex(k => Math.abs(k.t - t) < 0.015);
/** The keyframe to edit: the one under the playhead, or a new one made from the pose you see there now. */
function editKey() {
  const c = clip();
  let i = keyAt(time);
  if (i === -1) {
    c.keys.push(key(time, samplePose(c, time)));
    c.keys.sort((a, b) => a.t - b.t);
    i = keyAt(time);
  }
  selKey = i;
  return c.keys[i];
}
// the keyframe the panel shows when several are picked: the one under the playhead if it's picked, else the first picked
function refKey() {
  const ks = pickedKeys(), here = clip().keys[keyAt(time)];
  return ks.includes(here) ? here : ks[0];
}
function setAxis(n, v) {
  if (playing) { playing = false; drawControls(); }   // (editing while it plays would make keyframes wherever the playhead happens to be)
  for (const k of [...picked]) if (!clip().keys.includes(k)) picked.delete(k);   // (forget keyframes that don't exist any more)
  v = snapV(v, n);
  const get = kk => (kk.p[sel] || [])[n] || 0;
  const put = (kk, x) => {
    const arr = (kk.p[sel] || [0, 0, 0]).slice();
    while (arr.length < (n >= 3 ? 6 : 3)) arr.push(0);   // (a joint gets its 3 move numbers the first time you move it)
    arr[n] = Math.round(x * 1000) / 1000;
    kk.p[sel] = arr;   // (a fresh array, so keyframes never share one)
  };
  if (picked.size > 1) {
    // several picked: they ALL change by the same amount (each keeps its own pose, the whole motion shifts),
    // wherever the playhead is
    const ref = refKey(), d = v - get(ref);
    for (const kk of pickedKeys()) put(kk, get(kk) + d);
  } else put(editKey(), v);
  drawTrack();
}
function addKey() { editKey(); drawTrack(); toast("Keyframe added"); }
function delKey() {
  const c = clip();
  if (picked.size > 1) {   // delete every picked keyframe (but always keep at least one)
    const left = c.keys.filter(k => !picked.has(k));
    if (!left.length) return toast("An animation needs at least one keyframe. Leave one unpicked.", "err");
    const n = c.keys.length - left.length; c.keys = left; selKey = -1; picked.clear(); drawTrack(); drawSide();
    return toast(`Deleted ${n} keyframes`);
  }
  const i = selKey >= 0 ? selKey : keyAt(time);
  if (i < 0) return toast("Pick a keyframe first (click a diamond).", "err");
  if (c.keys.length <= 1) return toast("An animation needs at least one keyframe.", "err");
  c.keys.splice(i, 1); selKey = -1; picked.clear(); drawTrack(); drawSide();
}
// copy / paste picked keyframes (Ctrl+C / Ctrl+V): they're pasted starting at the playhead, keeping their spacing
let copiedKeys = null;
function copyKeys() {
  const ks = picked.size ? pickedKeys() : keyAt(time) >= 0 ? [clip().keys[keyAt(time)]] : [];
  if (!ks.length) return toast("Pick some keyframes first.", "err");
  const t0 = ks[0].t; copiedKeys = ks.map(k => ({ ...JSON.parse(JSON.stringify(k)), t: k.t - t0 }));
  toast(`Copied ${ks.length} keyframe${ks.length > 1 ? "s" : ""}`);
}
function pasteKeys() {
  if (!copiedKeys) return toast("Copy some keyframes first (Ctrl+C).", "err");
  const c = clip(), made = [];
  for (const ck of copiedKeys) {
    const t = Math.round((time + ck.t) * 100) / 100;
    if (t > c.len + 1e-6) break;
    c.keys = c.keys.filter(k => Math.abs(k.t - t) >= 0.015);   // (replaces a keyframe that's already there)
    const nk = { ...JSON.parse(JSON.stringify(ck)), t }; c.keys.push(nk); made.push(nk);
  }
  c.keys.sort((a, b) => a.t - b.t); picked = new Set(made); anchor = made[0] || null; selKey = c.keys.indexOf(made[0]);
  drawTrack(); drawSide(); toast(`Pasted ${made.length} keyframe${made.length === 1 ? "" : "s"}`);
}
const mirrorOf = { armL: "armR", armR: "armL", legL: "legR", legR: "legL" };
// the keyframes a button changes: every picked one, or the one under the playhead
const editKeys = () => (picked.size > 1 ? pickedKeys() : [editKey()]);
function mirror() {
  if (!mirrorOf[sel]) return toast("Pick an arm or a leg to mirror.", "err");
  for (const k of editKeys()) {
    const [x = 0, y = 0, z = 0, mx = 0, my = 0, mz = 0] = k.p[sel] || [];
    k.p[mirrorOf[sel]] = mx || my || mz ? [x, -y, -z, -mx, my, mz] : [x, -y, -z];   // same swing, opposite twist and side (and moved to the other side)
  }
  toast(`Copied to the ${JOINT_NAMES[mirrorOf[sel]].toLowerCase()}`); drawSide(); drawTrack();
}
function resetJoint() { for (const k of editKeys()) k.p[sel] = [0, 0, 0]; drawSide(); drawTrack(); }
function resetMove() { for (const k of editKeys()) k.p[sel] = (k.p[sel] || [0, 0, 0]).slice(0, 3); drawSide(); drawTrack(); }
let copied = null;

// ---------------------------------------------------------------- the panels
function drawSide() {
  const many = picked.size > 1, pose = many ? refKey().p : samplePose(clip(), time), v = pose[sel] || [0, 0, 0];
  const ax = AXES[sel === "head" || sel === "torso" ? sel : sel.startsWith("arm") ? "arm" : "leg"];
  const k = keyAt(time);
  $("an-side").innerHTML = `
    <h3>Body part</h3>
    <div class="an-joints">${JOINTS.map(j => `<button class="${j === sel ? "on" : ""} ${j === "head" || j === "torso" ? "head" : ""}" data-j="${j}">${j === "torso" ? "🧍 " : ""}${esc(JOINT_NAMES[j])}</button>`).join("")}</div>
    <h3>Turn it ${many ? `<span style="color:#facc15">· ${picked.size} keyframes picked: they all change together</span>` : k >= 0 ? `<span style="color:#facc15">· keyframe at ${clip().keys[k].t.toFixed(2)} s</span>` : `<span>· a keyframe is made at ${time.toFixed(2)} s</span>`}</h3>
    ${ax.map(([l, d], n) => `<div class="an-rot"><span>${l}<small>${d}</small></span>
      <input type="range" min="-180" max="180" step="1" value="${Math.max(-180, Math.min(180, Math.round(v[n])))}" data-ax="${n}">
      <input type="number" step="any" value="${Math.round(v[n] * 10) / 10}" data-axn="${n}" title="Any number of degrees"></div>`).join("")}
    <h3>Move it ${sel === "torso" ? "(the whole avatar)" : "(even off the body)"}</h3>
    ${MOVES.map(([l, d], i) => { const n = i + 3, val = v[n] || 0; return `<div class="an-rot"><span>${l}<small>${d}</small></span>
      <input type="range" min="-3" max="3" step="0.01" value="${Math.max(-3, Math.min(3, val))}" data-ax="${n}">
      <input type="number" step="any" value="${Math.round(val * 100) / 100}" data-axn="${n}" title="Any distance (the avatar is 2.35 tall)"></div>`; }).join("")}
    <div class="an-row"><button class="btn btn-sm" data-a="resetmove">Put it back on the body</button></div>
    <h3>Interpolation ${k >= 0 ? "" : `<span>· pick a keyframe</span>`}</h3>
    <div class="an-row"><select id="an-ease" ${k >= 0 ? "" : "disabled"}>${Object.entries(EASES).map(([id, e]) => `<option value="${id}" ${(k >= 0 && (clip().keys[k].e || "smooth") === id) ? "selected" : ""}>${e.n}</option>`).join("")}</select>
      <button class="btn btn-sm" data-a="easeall" ${k >= 0 ? "" : "disabled"}>Use on every keyframe</button></div>
    <p class="an-note">How this keyframe moves into the next one. Smooth starts and ends slowly, Linear keeps the same speed, Constant holds the pose then snaps, Overshoot / Bounce / Elastic go a bit too far and settle.</p>
    <div class="an-row"><button class="btn btn-sm" data-a="reset">Reset part</button><button class="btn btn-sm" data-a="mirror">Mirror to other side</button></div>
    <div class="an-row"><button class="btn btn-sm" data-a="copy">Copy pose</button><button class="btn btn-sm" data-a="paste" ${copied ? "" : "disabled"}>Paste pose</button><button class="btn btn-sm" data-a="rest">Stand straight</button></div>
    <h3>Start from</h3>
    <div class="an-row"><select id="an-from">${Object.keys(EMOTES).filter(n => !EMOTES[n].custom).map(n => `<option value="${n}">${esc(n)}</option>`).join("")}</select><button class="btn btn-sm" data-a="from">Use this ${A.kind === "pack" ? `for ${CLIP_NAMES[cur]}` : "emote"}</button></div>
    <p class="an-note">Copies a built-in emote into keyframes so you can change it.</p>
    <h3>How it works</h3>
    <p class="an-note">Move the red line on the timeline, then turn body parts: that saves a <b>keyframe</b> (a pose at that moment). Add a few, press Play, and your avatar moves smoothly between them. ${A.kind === "pack" ? "An animation pack has three parts: <b>Idle</b> (standing still), <b>Walk</b> (one step cycle, it repeats) and <b>Jump</b> (in the air)." : "Turn on <b>Loop</b> for emotes that keep going, like a dance."}</p>`;
  const side = $("an-side");
  side.querySelectorAll("[data-j]").forEach(b => (b.onclick = () => { sel = b.dataset.j; highlight(); drawSide(); }));
  const shown = () => (picked.size > 1 ? refKey() : clip().keys[keyAt(time)]);
  side.querySelectorAll("[data-ax]").forEach(r => (r.oninput = () => { setAxis(+r.dataset.ax, +r.value); const n = +r.dataset.ax, v2 = shown()?.p[sel]?.[n] ?? +r.value; side.querySelector(`[data-axn="${n}"]`).value = Math.round(v2 * 100) / 100; }));
  side.querySelectorAll("[data-axn]").forEach(n => (n.oninput = () => { const x = parseFloat(n.value); if (!Number.isFinite(x)) return; setAxis(+n.dataset.axn, x); const lim = +n.dataset.axn >= 3 ? 3 : 180; side.querySelector(`[data-ax="${n.dataset.axn}"]`).value = Math.max(-lim, Math.min(lim, x)); }));
  side.querySelector('[data-a="reset"]').onclick = resetJoint;
  side.querySelector('[data-a="resetmove"]').onclick = resetMove;
  const easeSel = side.querySelector("#an-ease");
  easeSel.onchange = () => { const one = clip().keys[keyAt(time)], list = picked.size > 1 ? pickedKeys() : one ? [one] : []; for (const kk of list) { if (easeSel.value === "smooth") delete kk.e; else kk.e = easeSel.value; } drawTrack(); if (list.length > 1) toast(`${list.length} keyframes are ${EASES[easeSel.value].n} now`); };
  side.querySelector('[data-a="easeall"]').onclick = () => { for (const kk of clip().keys) { if (easeSel.value === "smooth") delete kk.e; else kk.e = easeSel.value; } drawTrack(); toast(`Every keyframe is ${EASES[easeSel.value].n} now`); };
  side.querySelector('[data-a="mirror"]').onclick = mirror;
  side.querySelector('[data-a="copy"]').onclick = () => { copied = JSON.parse(JSON.stringify(samplePose(clip(), time))); toast("Pose copied"); drawSide(); };
  side.querySelector('[data-a="paste"]').onclick = () => { if (!copied) return; for (const k of editKeys()) k.p = JSON.parse(JSON.stringify(copied)); drawSide(); drawTrack(); };
  side.querySelector('[data-a="rest"]').onclick = () => { for (const k of editKeys()) k.p = restPose(); drawSide(); drawTrack(); };
  side.querySelector('[data-a="from"]').onclick = () => {
    const c = clipFromEmote($("an-from").value, buildAvatar(THREE, fixA(DEFAULT_AVATAR)));
    if (!c) return;
    A.clips[cur] = cur === "main" ? c : { ...c, loop: true };
    time = 0; selKey = -1; picked.clear(); refreshAll(); toast(`Started from “${esc($("an-from").value)}”`);
  };
}
function drawControls() {
  const c = clip();
  $("an-play").textContent = playing ? "⏸ Pause" : "▶ Play";
  $("an-len").value = c.len;
  // 🔁 loops: once / everything / a part (the parts of a pack always repeat, so they can't be "once")
  $("an-loop").value = loopsPart(c) ? "part" : c.loop || cur !== "main" ? "all" : "once";
  $("an-loop").querySelector('[value="once"]').disabled = cur !== "main";
  $("an-lp").hidden = !loopsPart(c);
  if (loopsPart(c)) { if (document.activeElement !== $("an-ls")) $("an-ls").value = c.ls; if (document.activeElement !== $("an-le")) $("an-le").value = c.le; }
  if (document.activeElement !== $("an-speed")) $("an-speed").value = c.speed || 1;
  $("an-clips").hidden = A.kind !== "pack";
  $("an-clips").innerHTML = ["idle", "walk", "air"].map(k => `<button class="${k === cur ? "on" : ""}" data-clip="${k}">${CLIP_NAMES[k]}</button>`).join("");
  $("an-clips").querySelectorAll("[data-clip]").forEach(b => (b.onclick = () => { cur = b.dataset.clip; time = 0; selKey = -1; picked.clear(); refreshAll(); }));
  $("an-kind").querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.kind === A.kind));
  $("an-name").value = A.name;
}
// the timeline always shows 1 second past the end of the animation, so there's room to drag the end handle out.
// While you drag it, the timeline keeps its scale (viewLen) and only grows when you push past the right edge.
let viewLen = 0;
const span = () => viewLen || clip().len + 1;
const pct = t => (t / span()) * 100;
function drawTime() {
  $("an-time").textContent = `${time.toFixed(2)} / ${clip().len.toFixed(2)} s`;
  $("an-headline").style.left = pct(time) + "%";
}
function drawTrack() {
  const c = clip(), tr = $("an-track");
  tr.querySelectorAll(".an-key").forEach(k => k.remove());
  // a tick every 0.25 s (every 1 s for long ones), with the seconds written on the whole ones
  const step = c.len > 8 ? 1 : c.len > 3 ? 0.5 : 0.25;
  let ticks = "";
  for (let t = 0; t <= span() + 1e-6; t += step) ticks += `<i style="left:${pct(t)}%"></i>${Math.abs(t - Math.round(t)) < 1e-6 ? `<b style="left:${pct(t)}%">${Math.round(t)}s</b>` : ""}`;
  if (SNAP.on && SNAP.per > 0 && span() * SNAP.per <= 400) for (let i = 0; i <= span() * SNAP.per + 1e-6; i++) ticks += `<s style="left:${pct(i / SNAP.per)}%"></s>`;   // (the snap points)
  ticks += `<span class="an-after" style="left:${pct(c.len)}%"></span>`;
  $("an-ticks").innerHTML = ticks;
  c.keys.forEach((k, i) => {
    const d = document.createElement("div");
    d.className = "an-key" + (i === selKey || picked.has(k) ? " on" : "") + (picked.has(k) && picked.size > 1 ? " multi" : "") + (k.e ? " e-" + k.e : "");
    d.style.left = pct(k.t) + "%"; d.dataset.i = i; d.title = `${k.t.toFixed(2)} s · ${EASES[k.e || "smooth"].n} (drag to move)`;
    tr.appendChild(d);
  });
  // the end handle: drag it to make the animation longer or shorter
  let end = tr.querySelector(".an-end");
  if (!end) { end = document.createElement("div"); end.className = "an-end"; end.title = "Drag to change the length"; tr.appendChild(end); }
  end.style.left = pct(c.len) + "%";
  // 🔁 the loop section: a green band with a handle at each end
  tr.querySelectorAll(".an-loopband,.an-lh").forEach(x => x.remove());
  if (loopsPart(c)) {
    const band = document.createElement("div"); band.className = "an-loopband";
    band.style.left = pct(c.ls) + "%"; band.style.width = (pct(c.le) - pct(c.ls)) + "%"; band.innerHTML = "<b>🔁 repeats forever</b>";
    tr.appendChild(band);
    for (const w of ["ls", "le"]) { const h = document.createElement("div"); h.className = "an-lh"; h.dataset.lh = w; h.style.left = pct(c[w]) + "%"; h.title = w === "ls" ? "Drag: where the loop starts" : "Drag: where the loop ends (then it goes back to the start)"; tr.appendChild(h); }
  }
  drawTime();
}
/** Set the loop section of the clip being edited (kept inside the animation, at least 0.05 s long). */
function setLoop(ls, le, quiet) {
  const c = clip();
  ls = Math.max(0, Math.min(c.len - 0.05, Math.round(ls * 100) / 100));
  le = Math.max(ls + 0.05, Math.min(c.len, Math.round(le * 100) / 100));
  c.ls = ls; c.le = le; c.loop = false;
  drawControls(); drawTrack();
  if (!quiet) toast(`🔁 Plays from the start once, then repeats ${ls.toFixed(2)}–${le.toFixed(2)} s forever`);
}
/** Loop the picked keyframes: from the first one, to the last one plus one more step (the same gap as between them),
 *  so it blends back into the first one with the same rhythm. Just one picked: it loops from there to the end. */
function loopPicked() {
  const c = clip(), ks = picked.size ? pickedKeys() : keyAt(time) >= 0 ? [c.keys[keyAt(time)]] : [];
  if (!ks.length) return toast("Pick keyframes on the timeline first: click one, then Shift+click another (or Ctrl+click each one).", "err");
  const a = ks[0].t, b = ks[ks.length - 1].t, step = ks.length > 1 ? (b - a) / (ks.length - 1) : c.len - a;
  if (b + step > c.len + 1e-6) { c.len = Math.min(30, Math.round((b + step) * 100) / 100); $("an-len").value = c.len; }   // (make room for the blend back)
  setLoop(a, ks.length > 1 ? b + step : c.len);
}
function refreshAll() { drawControls(); drawTrack(); drawSide(); }

// timeline: click / drag to move the playhead, drag a diamond to move that keyframe
{
  const tr = $("an-track");
  let mode = null, ki = -1;
  const raw = e => { const r = tr.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * span(); };
  // magnet: within 8 pixels of a keyframe (or the end), you land exactly on it, even if it isn't on a snap point
  const magnet = (t, skip) => {
    const tol = (8 / tr.getBoundingClientRect().width) * span();
    let best = null, bd = tol;
    for (const k of clip().keys) { if (skip?.has(k)) continue; const d = Math.abs(k.t - t); if (d <= bd) { bd = d; best = k.t; } }
    if (Math.abs(clip().len - t) <= bd) best = clip().len;
    return best;
  };
  const tAt = (e, skip) => { const r = raw(e), m = magnet(r, skip); return Math.max(0, Math.min(clip().len, m ?? snapT(r))); };
  // holding the end handle at (or past) the right edge: the timeline slowly grows to the right, and so does the animation
  let edgeTimer = 0, lastEndEvent = null;
  function startEdgeGrow() {
    clearInterval(edgeTimer);
    edgeTimer = setInterval(() => {
      if (mode !== "end" || !lastEndEvent) return clearInterval(edgeTimer);
      const r = tr.getBoundingClientRect(), frac = (lastEndEvent.clientX - r.left) / r.width;
      if (frac < 0.97 || viewLen >= 31) return;
      viewLen = Math.min(31, viewLen + 0.1);   // (0.1 s more room every 50 ms ≈ 2 seconds per second of holding)
      const c = clip(), lastKey = c.keys[c.keys.length - 1]?.t || 0;
      c.len = Math.round(Math.max(0.2, lastKey, Math.min(30, snapT(Math.min(frac, 1) * viewLen))) * 100) / 100;
      $("an-len").value = c.len; drawTrack();
    }, 50);
  }
  let drag = null;   // dragging keyframes: { key, from, starts: Map(key → its time when the drag started), moved, plain }
  tr.addEventListener("pointerdown", e => {
    tr.setPointerCapture(e.pointerId);
    playing = false; drawControls();
    const k = e.target.closest(".an-key"), lh = e.target.closest(".an-lh");
    if (lh) { mode = "loop:" + lh.dataset.lh; return; }
    if (e.target.closest(".an-end")) { mode = "end"; viewLen = span(); lastEndEvent = e; drawTrack(); startEdgeGrow(); return; }   // (keep the scale still while you drag)
    if (k) {
      const keys = clip().keys, key = keys[+k.dataset.i];
      let plain = false;
      if (e.shiftKey && anchor && keys.includes(anchor)) {   // Shift: everything from the last one you clicked to this one
        const a = Math.min(anchor.t, key.t) - 1e-9, b = Math.max(anchor.t, key.t) + 1e-9;
        picked = new Set(keys.filter(x => x.t >= a && x.t <= b));
      } else if (e.ctrlKey || e.metaKey) {   // Ctrl / ⌘: add or remove just this one
        if (picked.has(key)) picked.delete(key); else picked.add(key);
        if (!picked.size && selKey >= 0) picked.add(key);
        anchor = key;
      } else {
        plain = picked.has(key) && picked.size > 1;   // (clicking one of several picked keeps them all, so you can drag them together)
        if (!plain) picked = new Set([key]);
        anchor = key;
      }
      mode = "key"; ki = keys.indexOf(key); selKey = ki; time = key.t;
      drag = { key, from: key.t, starts: new Map(pickedKeys().map(x => [x, x.t])), moved: false, plain };
      if (!drag.starts.has(key)) drag.starts.set(key, key.t);
    } else {
      mode = "scrub"; time = tAt(e); selKey = keyAt(time);
      if (!e.shiftKey && !e.ctrlKey && !e.metaKey) { picked.clear(); if (selKey >= 0) { picked.add(clip().keys[selKey]); anchor = clip().keys[selKey]; } }
    }
    drawTrack(); drawSide();
  });
  tr.addEventListener("pointermove", e => {
    if (!mode) return;
    if (mode === "scrub") { time = tAt(e); selKey = keyAt(time); drawTime(); drawSide(); return; }
    if (mode.startsWith("loop:")) { const c = clip(), t = tAt(e); if (mode === "loop:ls") setLoop(Math.min(t, c.le - 0.05), c.le, true); else setLoop(c.ls, Math.max(t, c.ls + 0.05), true); return; }
    if (mode === "end") {
      // the end can't go before the last keyframe (keyframes keep their times; use the Length box to stretch them instead)
      const c = clip(), lastKey = c.keys[c.keys.length - 1]?.t || 0;
      // (you can put the end exactly on the last keyframe)
      const want = Math.min(30, magnet(raw(e)) ?? snapT(raw(e)));
      c.len = Math.round(Math.max(0.2, lastKey, loopsPart(c) ? c.le : 0, want) * 100) / 100;   // (and not before the end of the loop section)
      lastEndEvent = e;
      time = Math.min(time, c.len); $("an-len").value = c.len; drawTrack(); return;
    }
    // move every picked keyframe by the same amount (they keep their spacing)
    const c = clip(), moving = drag.starts, r2 = raw(e), m = magnet(r2, new Set(moving.keys()));
    let d = Math.round(((m ?? snapT(r2)) - drag.from) * 100) / 100;
    const ts = [...moving.values()], lo = Math.min(...ts), hi = Math.max(...ts);
    d = Math.max(-lo, Math.min(c.len - hi, d));   // (keep them all inside the animation)
    const clash = c.keys.some(k => !moving.has(k) && [...moving.values()].some(t0 => Math.abs(k.t - (t0 + d)) < 0.015));
    if (clash) return;   // don't stack two keyframes
    for (const [k, t0] of moving) k.t = Math.round((t0 + d) * 100) / 100;
    if (d) drag.moved = true;
    time = drag.key.t; drawTrack();
  });
  tr.addEventListener("pointerup", () => {
    if (mode?.startsWith("loop:")) { const c = clip(); toast(`🔁 Repeats ${c.ls.toFixed(2)}–${c.le.toFixed(2)} s`); }
    if (mode === "end") { clearInterval(edgeTimer); viewLen = 0; drawTrack(); drawSide(); toast(`Length: ${clip().len.toFixed(2)} s`); }
    if (mode === "key") {
      const c = clip(), k = drag.key;
      if (drag.plain && !drag.moved) { picked = new Set([k]); anchor = k; }   // (a plain click without dragging: just that one)
      c.keys.sort((a, b) => a.t - b.t); selKey = c.keys.indexOf(k); drawTrack(); drawSide();
    }
    mode = null;
  });
}
// snapping controls (bottom bar)
function drawSnap() {
  $("an-snap").checked = SNAP.on; $("an-snapn").value = SNAP.per; $("an-snapn").disabled = !SNAP.on;
  $("an-snapdeg").value = SNAP.deg; $("an-snapmove").value = SNAP.move;
}
$("an-snap").onchange = () => { SNAP.on = $("an-snap").checked; saveSnap(); drawSnap(); drawTrack(); };
$("an-snapn").oninput = () => { const n = Math.round(+$("an-snapn").value); if (n >= 1 && n <= 120) { SNAP.per = n; saveSnap(); drawTrack(); } };
document.querySelectorAll("[data-snapstep]").forEach(b => (b.onclick = () => { SNAP.per = Math.max(1, Math.min(120, SNAP.per + +b.dataset.snapstep)); SNAP.on = true; saveSnap(); drawSnap(); drawTrack(); }));
$("an-snapdeg").onchange = () => { SNAP.deg = +$("an-snapdeg").value; saveSnap(); };
$("an-snapmove").onchange = () => { SNAP.move = +$("an-snapmove").value; saveSnap(); };
drawSnap();
$("an-play").onclick = () => { playing = !playing; if (playing && time >= clip().len - 1e-3) time = 0; drawControls(); };
$("an-addkey").onclick = addKey;
$("an-delkey").onclick = delKey;
$("an-len").onchange = () => {
  const c = clip(), n = Math.max(0.2, Math.min(30, +$("an-len").value || c.len)), f = n / c.len;
  // stretch the keyframes along with it, so the animation just gets faster or slower
  for (const k of c.keys) k.t = Math.round(k.t * f * 100) / 100;
  if (loopsPart(c)) { c.ls = Math.round(c.ls * f * 100) / 100; c.le = Math.min(n, Math.round(c.le * f * 100) / 100); }
  c.len = n; time = Math.min(time * f, n); drawTrack(); drawSide();
};
$("an-loop").onchange = () => {
  const c = clip(), v = $("an-loop").value;
  if (v === "part") {
    // start with the picked keyframes if there are some, otherwise the second half of the animation
    if (picked.size || keyAt(time) >= 0) return loopPicked();
    return setLoop(c.keys[1]?.t ?? c.len / 2, c.len);
  }
  delete c.ls; delete c.le; c.loop = v === "all" || cur !== "main";
  drawControls(); drawTrack();
};
$("an-lpick").onclick = loopPicked;
$("an-ls").onchange = () => { const c = clip(), v = parseFloat($("an-ls").value); if (Number.isFinite(v)) setLoop(v, c.le); else drawControls(); };
$("an-le").onchange = () => { const c = clip(), v = parseFloat($("an-le").value); if (Number.isFinite(v)) setLoop(c.ls, v); else drawControls(); };
// speed: type any number (0.37, 1.5, 3...). It's saved with the animation and used in games too.
$("an-speed").oninput = () => {
  const v = parseFloat($("an-speed").value);
  if (!(v >= 0.01 && v <= 20)) return;   // (wait until it's a real number; "0." while typing is fine)
  if (v === 1) delete clip().speed; else clip().speed = Math.round(v * 1000) / 1000;
  drawTime();
};
$("an-speed").onchange = () => { const c = clip(); $("an-speed").value = c.speed || 1; toast(`Speed ${c.speed || 1}× (plays in ${(c.len / (c.speed || 1)).toFixed(2)} s)`); };
$("an-name").oninput = () => { A.name = $("an-name").value; };
$("an-kind").querySelectorAll("button").forEach(b => (b.onclick = () => {
  if (b.dataset.kind === A.kind) return;
  if (A.pub) return toast("This one is already published as " + (A.kind === "pack" ? "an animation pack" : "an emote") + ". Press New to make the other kind.", "err");
  A.kind = b.dataset.kind; A.clips = starter(A.kind); cur = A.kind === "pack" ? "idle" : "main"; time = 0; selKey = -1; picked.clear(); refreshAll();
}));
// keyboard: Space = play/pause, K = keyframe, Delete = delete keyframe
addEventListener("keydown", e => {
  if (/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || "")) return;
  if (e.code === "Space") { e.preventDefault(); $("an-play").click(); }
  if (e.code === "KeyK") addKey();
  if (e.code === "Delete" || e.code === "Backspace") delKey();
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyC") { e.preventDefault(); copyKeys(); }
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyV") { e.preventDefault(); pasteKeys(); }
  if ((e.ctrlKey || e.metaKey) && e.code === "KeyA") { e.preventDefault(); picked = new Set(clip().keys); anchor = clip().keys[0]; drawTrack(); toast(`Picked all ${picked.size} keyframes`); }
  if (e.code === "Escape") { picked.clear(); drawTrack(); }
});

// ---------------------------------------------------------------- saving, opening, publishing
const data = () => (A.kind === "pack" ? { k: "pack", idle: A.clips.idle, walk: A.clips.walk, air: A.clips.air } : { k: "emote", clip: A.clips.main });
const drafts = () => { try { return JSON.parse(localStorage.getItem("bh-anims") || "{}"); } catch { return {}; } };
function saveDraft(quiet) {
  const all = drafts();
  all[A.id] = { name: A.name, kind: A.kind, pub: A.pub, data: data(), t: Date.now() };
  try { localStorage.setItem("bh-anims", JSON.stringify(all)); } catch { /* storage full or blocked */ }
  if (!quiet) toast("Draft saved on this computer");
}
function load(id, d) {
  const a = cleanAnim(d.data || d.anim);
  A = { id, pub: d.pub || null, name: d.name || "", kind: a.k, clips: a.k === "pack" ? { idle: a.idle, walk: a.walk, air: a.air } : { main: a.clip } };
  cur = a.k === "pack" ? "idle" : "main"; time = 0; selKey = -1; picked.clear(); playing = false;
  refreshAll();
}
function modal(html) {
  const m = document.createElement("div");
  m.className = "an-modal"; m.innerHTML = `<div>${html}</div>`;
  m.onclick = e => { if (e.target === m || e.target.closest("[data-close]")) m.remove(); };
  document.body.appendChild(m);
  return m;
}
async function openDialog() {
  const d = drafts();
  let mine = [];
  if (user) {
    try {
      const all = (await get(ref(db, "market/items"))).val() || {};
      mine = Object.entries(all).filter(([, it]) => it.creator === user.uid && !it.deleted && (it.type === "anim" || it.type === "emote") && it.anim);
    } catch { /* offline */ }
  }
  const m = modal(`<h2>Open an animation</h2>
    <h3 style="margin:4px 0 0">Published by you</h3>
    <div class="an-list">${mine.map(([id, it]) => `<button data-pub="${esc(id)}"><span>${esc(it.name)}</span><small>${it.type === "anim" ? "Animation pack" : "Emote"} · ${it.sales || 0} sold</small></button>`).join("") || `<p class="an-note">Nothing published yet.</p>`}</div>
    <h3 style="margin:4px 0 0">Drafts on this computer</h3>
    <div class="an-list">${Object.entries(d).sort((a, b) => b[1].t - a[1].t).map(([id, x]) => `<button data-draft="${esc(id)}"><span>${esc(x.name || "Untitled")}</span><small>${x.kind === "pack" ? "Animation pack" : "Emote"} · ${new Date(x.t).toLocaleDateString()}</small></button>`).join("") || `<p class="an-note">No drafts yet.</p>`}</div>
    <button class="btn" data-close>Close</button>`);
  m.querySelectorAll("[data-draft]").forEach(b => (b.onclick = () => { load(b.dataset.draft, d[b.dataset.draft]); m.remove(); }));
  m.querySelectorAll("[data-pub]").forEach(b => (b.onclick = () => { const [id, it] = mine.find(x => x[0] === b.dataset.pub); load(newDraftId(), { name: it.name, pub: id, anim: it.anim }); m.remove(); }));
}
async function publishDialog() {
  if (!user || user.isAnonymous && !profile?.username) return toast("Log in to publish.", "err");
  if (!A.name.trim()) { $("an-name").focus(); return toast("Give your animation a name first.", "err"); }
  if (A.pub) {
    // already in the Marketplace: just save the new keyframes onto it (free)
    try { await update(ref(db, `market/items/${A.pub}`), { anim: cleanAnim(data()) }); saveDraft(true); toast(`Saved changes to “${esc(A.name)}” in the Marketplace`); }
    catch (e) { toast("Couldn't save: " + esc(e.message || "") + " (did you paste the latest database.rules.json?)", "err"); }
    return;
  }
  const m = modal(`<h2>Publish “${esc(A.name)}”</h2>
    <p class="an-note">It goes in the Marketplace as ${A.kind === "pack" ? "an <b>animation pack</b> (changes how people stand, walk and jump in every 3D game)" : "an <b>emote</b> (people play it from the emote menu in games)"}. You get it for free, and you keep ${Math.round((1 - SITE.marketCut) * 100)}% of every sale.</p>
    <label class="an-row" style="font-weight:800">Price <input type="number" id="an-price" min="0" step="1" value="${A.kind === "pack" ? 100 : 50}" style="width:120px"> ${esc(SITE.currency)}</label>
    <div class="an-row"><button class="btn btn-green" id="an-go">Publish for ${PUBLISH_FEE} ${esc(SITE.currency)}</button><button class="btn" data-close>Cancel</button></div>`);
  m.querySelector("#an-go").onclick = async () => {
    const price = Math.floor(+m.querySelector("#an-price").value);
    if (!(price >= 0)) return toast("Price must be 0 or more.", "err");
    try {
      const bricks = (await get(ref(db, `users/${user.uid}/bricks`))).val() || 0;
      if (bricks < PUBLISH_FEE) return toast(`Publishing costs ${PUBLISH_FEE} ${SITE.currency}. Play a game to earn some!`, "err");
      const id = push(ref(db, "market/items")).key;
      await update(ref(db), {
        [`market/items/${id}`]: { name: A.name.trim().slice(0, 40), type: A.kind === "pack" ? "anim" : "emote", price, creator: user.uid, creatorName: profile.username, t: Date.now(), sales: 0, anim: cleanAnim(data()) },
        [`inventory/${user.uid}/${id}`]: { t: Date.now(), own: true },
        [`users/${user.uid}/bricks`]: bricks - PUBLISH_FEE,
      });
      A.pub = id; saveDraft(true); m.remove();
      registerAnim("m:" + id, data(), { n: A.name });
      const done = modal(`<h2>🎉 Published!</h2><p class="an-note">“${esc(A.name)}” is in the Marketplace now.${A.kind === "pack" ? " Open it there and press <b>Use this animation</b> to wear it." : " Press <b>.</b> in any 3D game to play it from your emote menu."}</p>
        <div class="an-row"><a class="btn btn-primary" href="index.html#market">Go to the Marketplace</a><button class="btn" data-close>Keep editing</button></div>`);
      void done;
    } catch (e) { toast("Couldn't publish: " + esc(e.message || "") + " (did you paste the latest database.rules.json?)", "err"); }
  };
}
$("an-new").onclick = () => { if (confirmLeave()) fresh(A.kind); };
$("an-open").onclick = openDialog;
$("an-save").onclick = () => saveDraft();
$("an-pub").onclick = publishDialog;
const confirmLeave = () => true;
setInterval(() => { if (A && (A.name || A.pub)) saveDraft(true); }, 20000);   // autosave

// ---------------------------------------------------------------- start
fresh("emote");
setModel(DEFAULT_AVATAR);
resize();
requestAnimationFrame(frame);
let editDone = false;
watchUser((u, p) => {
  user = u; profile = p;
  if (u) initVoice(u, p, null);   // 📞 calls keep going on this page too (voice.js)
  if (p?.avatar) setModel(p.avatar);
  // "Edit in the Animation Editor" from the Marketplace: animator.html?edit={itemId}
  const editId = new URLSearchParams(location.search).get("edit");
  if (u && editId && !editDone) {
    editDone = true;
    get(ref(db, `market/items/${editId}`)).then(s => {
      const it = s.val();
      if (!it || !it.anim) return toast("Couldn't find that animation.", "err");
      if (it.creator !== u.uid) return toast("You can only edit animations you made.", "err");
      load(newDraftId(), { name: it.name, pub: editId, anim: it.anim });
      toast(`Editing “${esc(it.name)}”. Press Publish to save your changes to the Marketplace.`);
    }).catch(() => {});
  }
});
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__an = { get A() { return A; }, get time() { return time; }, set time(v) { time = v; }, get selKey() { return selKey; }, get sel() { return sel; }, samplePose, clip, get model() { return model; } };

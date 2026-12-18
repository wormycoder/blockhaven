// Builds a 3D blocky avatar (with hat, face, shirt and body paint) using three.js.
// Pass in the THREE module so this file works anywhere three.js is loaded.
import { ANIM_PACKS, DEFAULT_ANIM, mixPose, addPose } from "./animpacks.js";
import { fixA } from "./avatar.js";
import { artCanvas, hatBoxes, shirtPanel, SIDES } from "./assets.js";
import { decodeMesh, meshObject, HAT_LIMIT } from "./meshart.js";
import { usesSides, hiddenParts, sideCanvas, drawSide, defaultFace, texPending } from "./bodypaint.js";

const HEAD = 0.6, HEAD_TOP = 2.35;

const texCache = new WeakMap();
function tex(THREE, canvas, pixelated) {
  // one texture per picture: lots of avatars wear the same things
  const hit = texCache.get(canvas);
  if (hit && hit.THREE === THREE && hit.pixelated === pixelated) return hit.t;
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (pixelated) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; }
  else t.anisotropy = 4;
  texCache.set(canvas, { THREE, pixelated, t });
  return t;
}

function sleeveCanvas(armColor, sleeveColor, frac) {
  const c = document.createElement("canvas"); c.width = 8; c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = armColor; x.fillRect(0, 0, 8, 64);
  x.fillStyle = sleeveColor; x.fillRect(0, 0, 8, Math.round(64 * frac));
  return c;
}

/** Where each body part goes: pivot point (shoulder / hip / centre) and box size, in avatar units. */
export const BODY = {
  rleg: { pivot: [-0.23, 0.9], size: [0.44, 0.9, 0.45], limb: true },
  lleg: { pivot: [0.23, 0.9], size: [0.44, 0.9, 0.45], limb: true },
  torso: { pivot: [0, 1.325], size: [0.95, 0.85, 0.5] },
  rarm: { pivot: [-0.69, 1.72], size: [0.42, 0.85, 0.45], limb: true },
  larm: { pivot: [0.69, 1.72], size: [0.42, 0.85, 0.45], limb: true },
  head: { pivot: [0, HEAD_TOP - HEAD / 2], size: [HEAD, HEAD, HEAD] },
};

/**
 * Returns a THREE.Group with feet at y = 0, facing +z. userData has limbs for animation.
 * opts (used by the body paint editor): sides = always use per-side pictures, editor = { draw(part, side) -> drawSide options },
 * showHidden = keep hidden parts in the scene.
 */
export function buildAvatar(THREE, a, opts = {}) {
  a = fixA(a);
  const g = new THREE.Group();
  const lam = c => new THREE.MeshLambertMaterial({ color: new THREE.Color(c) });
  const sides = opts.sides || opts.editor || usesSides(a);
  const hide = opts.showHidden ? {} : hiddenParts(a);
  const shirt = a.shirt;
  const torsoColor = shirt?.base || a.torso;
  const sleeve = shirt ? (shirt.sleeves === "long" ? 1 : shirt.sleeves === "short" ? 0.42 : 0) : 0;

  let material;
  if (sides) {
    // six pictures per part (one per side), made by bodypaint.js
    const smooth = (part, side) => a.skin?.art?.style === "tex" || (part === "head" && side === "f" && a.face?.art.style === "vector") ||
      (part === "torso" && ((side === "f" && shirt?.art?.style === "vector") || (side === "b" && shirt?.back?.style === "vector")));
    material = part => SIDES.map(side => {
      if (opts.editor) {
        const canvas = drawSide(document.createElement("canvas"), a, part, side, opts.editor.draw(part, side));
        const t = new THREE.CanvasTexture(canvas);
        t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
        return new THREE.MeshLambertMaterial({ map: t, transparent: true, side: THREE.DoubleSide, userData: { canvas, side } });
      }
      return new THREE.MeshLambertMaterial({ map: tex(THREE, sideCanvas(a, part, side), !smooth(part, side)), alphaTest: 0.5, side: THREE.DoubleSide });
    });
  } else {
    const legMat = lam(a.legs);
    // torso: shirt base color all round, art on the front (and back if it has one)
    let torsoMat;
    if (shirt) {
      const plain = lam(torsoColor);
      const front = new THREE.MeshLambertMaterial({ map: tex(THREE, shirtPanel(shirt, "front", a.torso), shirt.art?.style === "pixel") });
      const back = shirt.back ? new THREE.MeshLambertMaterial({ map: tex(THREE, shirtPanel(shirt, "back", a.torso), shirt.back.style === "pixel") }) : plain;
      torsoMat = [plain, plain, plain, plain, front, back];
    } else torsoMat = lam(a.torso);
    // arms: sleeves are painted onto the top part of each arm
    let armMat;
    if (sleeve > 0) {
      const side = new THREE.MeshLambertMaterial({ map: tex(THREE, sleeveCanvas(a.arms, torsoColor, sleeve), true) });
      armMat = [side, side, lam(torsoColor), lam(sleeve >= 1 ? torsoColor : a.arms), side, side];
    } else armMat = lam(a.arms);
    const mats = { rleg: legMat, lleg: legMat, torso: torsoMat, rarm: armMat, larm: armMat, head: lam(a.head) };
    material = part => mats[part];
  }

  // rig: holds the whole body, so the "Whole body" joint in the Animation Editor can turn and move everything at once
  const rig = new THREE.Group(); g.add(rig);
  const meshes = {}, pivots = {};
  for (const [part, b] of Object.entries(BODY)) {
    const [w, h, d] = b.size;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(part));
    m.castShadow = true;
    m.userData.part = part;
    m.visible = !hide[part];
    m.userData.hidden = !!hide[part];
    meshes[part] = m;
    if (b.limb) {
      // arms and legs swing from the shoulder / hip, so the box hangs below its pivot
      const pivot = new THREE.Group();
      pivot.position.set(b.pivot[0], b.pivot[1], 0);
      m.position.y = -h / 2;
      pivot.add(m); rig.add(pivot);
      pivot.userData.base = pivot.position.clone();   // (where it sits normally: animations can move it away from here)
      pivots[part] = pivot;
    } else {
      m.position.set(b.pivot[0], b.pivot[1], 0);
      m.userData.base = m.position.clone();
      rig.add(m);
    }
  }

  // The face and the hat ride on a holder that copies the head's turn and tilt every frame (syncHead),
  // so emotes that move the head (bow, headbang, nod...) take the hair and face along instead of leaving them floating.
  const headPivot = new THREE.Group();
  headPivot.position.copy(meshes.head.position);
  rig.add(headPivot);
  let faceMesh = null;
  if (!sides) {
    const faceArt = a.face?.art;
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(faceArt ? HEAD : 0.5, faceArt ? HEAD : 0.5),
      new THREE.MeshLambertMaterial({ map: tex(THREE, faceArt ? artCanvas(faceArt, "face") : defaultFace(), faceArt ? faceArt.style === "pixel" : false), transparent: true, alphaTest: 0.05 }),
    );
    face.position.set(0, 0, HEAD / 2 + 0.002);
    headPivot.add(face); faceMesh = face;
  }

  let hat = null;
  if (a.hat) { hat = buildHat(THREE, a.hat.art); hat.position.sub(headPivot.position); headPivot.add(hat); }
  // Studio body paint: its pictures decode after the first draw, so paint the sides again when they're ready
  const waiting = sides && !opts.editor ? texPending(a) : null;
  if (waiting) waiting.then(() => { for (const part of Object.keys(meshes)) meshes[part].material = material(part); });
  g.userData = { legL: pivots.rleg, legR: pivots.lleg, armL: pivots.rarm, armR: pivots.larm, head: meshes.head, meshes, hat, face: faceMesh, headPivot, rig, anim: a.anim || null };
  // 3D gear (backpacks, shoulder pets, uploaded Blockbench / OBJ models...), see gear.js
  if (a.gear?.length && !opts.noGear && !opts.editor) import("./gear.js").then(m => m.attachGear(THREE, g, a.gear)).catch(() => {});
  return g;
}

// ---------- posing joints (used by player-made animations) ----------
// A joint value is [turnX, turnY, turnZ] in degrees, plus (optionally) [moveX, moveY, moveZ] in avatar units.
// "torso" is the whole body: it turns around the hips and moves everything.
const D2R = Math.PI / 180, HIP = 1.0;
const _hip = [0, HIP, 0];   // (vectors are made with .clone() from the model's own, so this file doesn't need to import three.js)
export function poseJoint(u, j, v, k = 1) {
  if (!v) return;
  const rx = (v[0] || 0) * D2R, ry = (v[1] || 0) * D2R, rz = (v[2] || 0) * D2R, mx = v[3] || 0, my = v[4] || 0, mz = v[5] || 0;
  if (j === "torso") {
    const r = u.rig; if (!r) return;
    r.rotation.order = "YXZ";
    r.rotation.x += (rx - r.rotation.x) * k; r.rotation.y += (ry - r.rotation.y) * k; r.rotation.z += (rz - r.rotation.z) * k;
    // turn around the hips instead of the feet: put the hip point back where it was, then add the move
    const hip = r.position.clone().set(..._hip), turned = hip.clone().applyEuler(r.rotation);
    const tx = hip.x - turned.x + mx, ty = hip.y - turned.y + my, tz = hip.z - turned.z + mz;
    r.position.x += (tx - r.position.x) * k; r.position.y += (ty - r.position.y) * k; r.position.z += (tz - r.position.z) * k;
    return;
  }
  const l = u[j]; if (!l) return;
  l.rotation.order = "XYZ";
  l.rotation.x += (rx - l.rotation.x) * k; l.rotation.y += (ry - l.rotation.y) * k; l.rotation.z += (rz - l.rotation.z) * k;
  const b = l.userData.base;
  if (b) { l.position.x += (b.x + mx - l.position.x) * k; l.position.y += (b.y + my - l.position.y) * k; l.position.z += (b.z + mz - l.position.z) * k; }
}
/** Slide everything an animation moved (body turn, parts moved off the body) back to normal. */
export function relaxPose(u, k = 1) {
  const r = u.rig;
  if (r && (r.position.lengthSq() || r.rotation.x || r.rotation.y || r.rotation.z)) {
    r.rotation.x -= r.rotation.x * k; r.rotation.y -= r.rotation.y * k; r.rotation.z -= r.rotation.z * k; r.position.multiplyScalar(1 - k);
    if (r.position.lengthSq() < 1e-8) r.position.set(0, 0, 0);
  }
  for (const l of [u.head, u.armL, u.armR, u.legL, u.legR]) { const b = l?.userData.base; if (b && !l.position.equals(b)) l.position.lerp(b, k); }
}

/** Keep the face + hat holder lined up with the head (call after anything turns or moves the head). */
export function syncHead(model) {
  const u = model.userData;
  if (!u?.headPivot || !u.head) return;
  u.headPivot.position.copy(u.head.position);
  u.headPivot.rotation.copy(u.head.rotation);
}

/** Hat as one instanced mesh, positioned on top of the head. free = an accessory (keep the blocks where the head would be). */
export function buildHat(THREE, art, free = false) {
  if (art.style === "mesh") {
    // a Mesh hat: its faces, in head units, so scale by the head size and lift to the top of the head
    const m = decodeMesh(art, HAT_LIMIT);
    const g = new THREE.Group();
    if (m) { const o = meshObject(THREE, m); o.scale.setScalar(HEAD); o.position.y = HEAD_TOP; g.add(o); }
    return g;
  }
  const boxes = hatBoxes(art, free);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), Math.max(1, boxes.length));
  const m = new THREE.Matrix4(), col = new THREE.Color();
  const q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  boxes.forEach((b, i) => {
    // grow each block a hair so neighbours overlap: no cracks between blocks
    p.set(b.x * HEAD, HEAD_TOP + b.y * HEAD, b.z * HEAD);
    sc.set(b.sx * HEAD * 1.002, b.sy * HEAD * 1.002, b.sz * HEAD * 1.002);
    m.compose(p, q, sc);
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, col.set(b.color));
  });
  mesh.count = boxes.length;
  mesh.castShadow = true;
  return mesh;
}

/**
 * Walk / jump animation. If the avatar wears an animation pack (avatar.anim, see animpacks.js)
 * the pack decides the poses, otherwise it's the classic swing.
 */
export function animateAvatar(g, t, moving, grounded, dt) {
  const { legL, legR, armL, armR } = g.userData;
  const k = 1 - Math.exp(-dt * 15);
  const pack = ANIM_PACKS[g.userData.anim];
  // a player-made pack ("m:{itemId}", made in the Animation Editor): load it the first time it's seen
  if (!pack && typeof g.userData.anim === "string" && g.userData.anim.startsWith("m:") && g.userData.animLoading !== g.userData.anim) {
    g.userData.animLoading = g.userData.anim;
    import("./customanim.js").then(m => m.ensureAnim(g.userData.anim)).catch(() => {});
  }
  if (pack?.custom) {
    // custom packs give a full pose: how far every joint (head, arms, legs) is turned on all three axes, in degrees
    const P = !grounded ? pack.air(t) : moving ? pack.walk(t * 11) : pack.idle(t);
    g.userData._animated = true; g.userData._packTorso = P.torso || [0, 0, 0];
    for (const j of ["torso", "head", "armL", "armR", "legL", "legR"]) poseJoint(g.userData, j, P[j] || (j === "torso" ? [0, 0, 0] : [0, 0, 0]), k);
    syncHead(g);
    return;
  }
  // ---- built-in packs (and the normal animation): 5 poses blended together ----
  const A = pack || DEFAULT_ANIM, u = g.userData;
  const st = u._an ||= { ph: 0, w: 0, air: 0, up: 0, land: 0, airT: 0, lastT: t, lastY: g.position.y, vy: 0, was: true };
  const ease = r => 1 - Math.exp(-dt * r);
  // the step timer follows the time the game passes in (so games that speed up t, like faster zombies, step faster)
  let dT = t - st.lastT; if (!(dT > 0 && dT < 0.5)) dT = dt; st.lastT = t;
  // going up or coming down? (worked out from how the model moved, so every game gets it for free)
  const y = g.position.y, vy = dt > 0 ? (y - st.lastY) / dt : 0; st.lastY = y;
  if (Math.abs(vy) < 200) st.vy += (vy - st.vy) * Math.min(1, dt * 12);
  // Only a real jump or fall counts as "in the air". Walking off a small ledge or down stairs leaves the ground for
  // a moment too, but that should keep the walk: so going up fast = a jump straight away, and going down only counts
  // once you've been falling for a bit or dropped more than a step.
  if (grounded) { st.airT = 0; st.groundY = y; st.vy = 0; } else st.airT += dt;   // (on the ground: stepping up a ledge isn't "going up")
  const inAir = !grounded && (st.vy > 2 || st.airT > 0.25 || (st.groundY ?? y) - y > 1.1);
  const walking = moving && (grounded || !inAir);
  if (walking) st.ph += dT * (A.cadence || 11);
  st.w += ((walking ? 1 : 0) - st.w) * ease(9);                       // 0 = standing, 1 = walking
  st.air += ((inAir ? 1 : 0) - st.air) * ease(inAir ? 10 : 16);       // 0 = on the ground, 1 = in the air
  st.up += ((st.vy > 0.5 ? 1 : 0) - st.up) * ease(8);                  // in the air: 1 = jumping up, 0 = falling
  if (grounded && !st.was && st.air > 0.5) st.land = 1;               // just landed after a real jump or fall
  st.was = grounded;
  st.land = Math.max(0, st.land - dt * 3.5);
  let P = st.w < 0.01 ? A.idle(t) : st.w > 0.99 ? A.walk(st.ph) : mixPose(A.idle(t), A.walk(st.ph), st.w);
  if (st.air > 0.01) P = mixPose(P, mixPose(A.fall(t), A.jump(t), st.up), st.air);
  if (st.land > 0) P = addPose(P, (A.land || DEFAULT_ANIM.land)(st.land * st.land));
  const b = [...(P.b || [])]; for (let i = b.length; i < 6; i++) b[i] = 0;
  const legX = l => (l?.[0] || 0) - b[0] * (1 - st.air);   // legs turned back against the body's lean, so they stay under you
  // straight legs swung out lift the hips off the ground: lower the body so the feet stay planted
  const plant = A.plant ?? 1;
  if (plant && st.air < 0.99) {
    const a = Math.max(Math.abs(legX(P.rL)), Math.abs(legX(P.lL))) * Math.PI / 180;
    b[4] -= Math.min(0.24, 0.9 * (1 - Math.cos(a))) * plant * (1 - st.air);
  }
  const kk = ease(24);
  u._animated = true; u._packTorso = b;   // (emotes made in the Animation Editor add their whole-body move to this)
  const limb = (o, v, leg) => { if (!o) return; const sd = o.userData.base?.x >= 0 ? 1 : -1, x = leg ? legX(v) : (v?.[0] || 0); poseJoint(u, o === u.armL ? "armL" : o === u.armR ? "armR" : o === u.legL ? "legL" : "legR", [x, sd * (v?.[2] || 0), sd * (v?.[1] || 0)], kk); };
  poseJoint(u, "torso", b, kk);
  poseJoint(u, "head", [P.h?.[0] || 0, P.h?.[1] || 0, P.h?.[2] || 0], kk);
  limb(u.armL, P.rA); limb(u.armR, P.lA);   // (armL is the character's right arm)
  limb(u.legL, P.rL, true); limb(u.legR, P.lL, true);
  syncHead(g);
}

// first-person camera and arm pose (the camera sits a little behind and above your shoulders, like a shooter's view model)
export const FP_VIEW = { eyeY: 2.35, eyeZ: -1.4, pitch: -0.32, fov: 55, armX: -1.45, armY: 0.6 };

/** Poses a model for first person: head and hat hidden, arms held out in front like in a shooter. */
export function poseFirstPerson(model, on) {
  const u = model.userData;
  u.head.visible = !on && !u.head.userData.hidden;
  if (u.hat) u.hat.visible = !on;
  if (u.face) u.face.visible = !on; // the face
  // like Roblox, first person only shows your arms
  for (const part of ["torso", "rleg", "lleg"]) u.meshes[part].visible = !on && !u.meshes[part].userData.hidden;
  // gear near your eyes would block the view in first person
  for (const w of u.gearObjs || []) if (["head", "face", "body", "neck", "shoulderL", "shoulderR"].includes(w.userData.slot)) w.visible = !on;
  for (const [arm, dir] of [[u.armL, 1], [u.armR, -1]]) {
    arm.rotation.order = "YXZ";
    arm.rotation.set(on ? FP_VIEW.armX : 0, on ? FP_VIEW.armY * dir : 0, 0);
  }
}

/**
 * A small 3D preview of an avatar inside an element. Returns { set(avatar), destroy() }.
 * opts.focus: "body" or "head". opts.fp: show a button to switch to first person (what you see in first-person games).
 * opts.animate(model, t, dt): pose the model every frame (animation packs and emotes in the Marketplace).
 */
export async function preview3D(el, avatar, opts = {}) {
  const THREE = await import("three");
  const canvas = document.createElement("canvas");
  canvas.className = "p3d-canvas";
  el.innerHTML = "";
  el.appendChild(canvas);
  let fp = false;
  if (opts.fp) {
    const b = document.createElement("button");
    b.className = "p3d-view"; b.type = "button"; b.textContent = "First person";
    b.onclick = () => { fp = !fp; b.textContent = fp ? "Third person" : "First person"; b.classList.toggle("on", fp); if (model) poseFirstPerson(model, fp); look = { yaw: 0, pitch: FP_VIEW.pitch }; };
    el.appendChild(b);
  }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(3, 5, 4); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
  let model = null, yaw = 0.5, dragging = false, lastX = 0, lastY = 0, alive = true, idle = 0, look = { yaw: 0, pitch: FP_VIEW.pitch }, t = 0;
  const set = av => {
    if (model) scene.remove(model);
    model = buildAvatar(THREE, av);
    if (fp) poseFirstPerson(model, true);
    scene.add(model);
  };
  set(avatar);
  canvas.addEventListener("pointerdown", e => { dragging = true; lastX = e.clientX; lastY = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (!dragging) return;
    const dx = e.clientX - lastX, dy = e.clientY - lastY;
    if (fp) { look.yaw = Math.max(-1.2, Math.min(1.2, look.yaw - dx * 0.006)); look.pitch = Math.max(-1.3, Math.min(0.6, look.pitch - dy * 0.006)); }
    else yaw += dx * 0.012;
    lastX = e.clientX; lastY = e.clientY; idle = 0;
  });
  canvas.addEventListener("pointerup", () => { dragging = false; });
  const focus = opts.focus || "body"; // "body" or "head"
  const loop = () => {
    if (!alive) return;
    requestAnimationFrame(loop);
    const w = el.clientWidth || 200, h = el.clientHeight || 240;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    t += 1 / 60;
    if (opts.animate && model && !fp) opts.animate(model, t, 1 / 60); // e.g. the Marketplace showing an animation pack
    if (fp) {
      // looking forward over your arms (body and head are hidden, like first person in Roblox)
      if (camera.fov !== FP_VIEW.fov) { camera.fov = FP_VIEW.fov; camera.updateProjectionMatrix(); }
      const bob = Math.sin(t * 2) * 0.012;
      model.userData.armL.position.y = model.userData.armR.position.y = 1.72 + bob;
      const { eyeY, eyeZ } = FP_VIEW;
      camera.position.set(0, eyeY, eyeZ);
      camera.lookAt(Math.sin(look.yaw) * Math.cos(look.pitch), eyeY + Math.sin(look.pitch), eyeZ + Math.cos(look.yaw) * Math.cos(look.pitch));
    } else {
      if (camera.fov !== 32) { camera.fov = 32; camera.updateProjectionMatrix(); }
      if (!dragging) { idle += 1 / 60; if (idle > 1.5) yaw += 0.008; }
      const ty = focus === "head" ? 2.25 : 1.35, dist = focus === "head" ? 3.2 : 6.2;
      camera.position.set(Math.sin(yaw) * dist, ty + 0.5, Math.cos(yaw) * dist);
      camera.lookAt(0, ty, 0);
    }
    renderer.render(scene, camera);
  };
  loop();
  return { set, destroy() { alive = false; renderer.dispose(); el.innerHTML = ""; } };
}

/** A floating name tag. */
// Who gets a second line under their name (owner.js sets this so the owner's tag says "👑 Blockhaven owner").
let subFor = () => "";
export const setNameTagSub = fn => { subFor = typeof fn === "function" ? fn : () => ""; };
export const nameTagSub = id => { try { return subFor(id) || ""; } catch { return ""; } };
/** A name tag's second line is either text (grey) or { t: text, c: color } (a custom tag from the owner). */
export const subParts = sub => sub && typeof sub === "object" ? { t: String(sub.t || ""), c: sub.c || "#cbd5e1" } : { t: String(sub || ""), c: "#cbd5e1" };
export function nameTag(THREE, text, color = "#ffffff", width = 2.6, sub = "") {
  // sub = a small second line under the name: grey text (the owner's "👑 Blockhaven owner", see owner.js), or
  // { t, c } for a custom tag in its own color
  const sp = subParts(sub); sub = sp.t;
  const c = document.createElement("canvas"); c.width = 256; c.height = sub ? 96 : 64;
  const x = c.getContext("2d");
  x.font = "900 30px Nunito, Arial, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.lineWidth = 6; x.strokeStyle = "rgba(0,0,0,.65)"; x.strokeText(text, 128, 32);
  x.fillStyle = color; x.fillText(text, 128, 32);
  if (sub) {
    x.font = "800 19px Nunito, Arial, sans-serif"; x.lineWidth = 4;
    x.strokeText(sub, 128, 70); x.fillStyle = sp.c; x.fillText(sub, 128, 70);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.renderOrder = 10;
  s.scale.set(width, width * c.height / 256, 1);
  if (sub) s.center.set(0.5, 64 / 96);   // (the name stays where it always was; the extra line hangs below it)
  return s;
}

/** A white speech bubble for chat (wraps long messages onto a few lines). */
export function chatBubble(THREE, text) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 192;
  const x = c.getContext("2d");
  x.font = "800 34px Nunito, Arial, sans-serif";
  // wrap into up to 3 lines
  const words = String(text).split(/\s+/), lines = [];
  let line = "";
  for (const w of words) {
    const tryLine = line ? line + " " + w : w;
    if (x.measureText(tryLine).width > 450 && line) { lines.push(line); line = w; } else line = tryLine;
  }
  if (line) lines.push(line);
  if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].slice(0, 26) + "…"; }
  const w = Math.min(490, Math.max(...lines.map(l => x.measureText(l).width)) + 40), h = lines.length * 42 + 26;
  const left = 256 - w / 2, top = 170 - h;
  x.fillStyle = "rgba(255,255,255,.95)";
  x.beginPath(); x.roundRect(left, top, w, h, 22); x.fill();
  x.beginPath(); x.moveTo(240, 169); x.lineTo(272, 169); x.lineTo(256, 190); x.fill();
  x.fillStyle = "#1b1d22"; x.textAlign = "center"; x.textBaseline = "middle";
  lines.forEach((l, i) => x.fillText(l, 256, top + 13 + 21 + i * 42));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.renderOrder = 11;
  s.scale.set(4.2, 4.2 * 192 / 512, 1);
  return s;
}

/** How tall an avatar is, including its hat (in avatar units). */
export function avatarTop(a) {
  a = fixA(a);
  if (!a.hat) return 2.35;
  return 2.35 + (a.hat.art.style === "voxel" || a.hat.art.style === "mesh" ? 1.0 : 0.75) * 0.6;
}

/**
 * Keeps one 3D avatar per id. Call get() for every entity each frame, then sweep() to remove
 * anyone who wasn't drawn. Models only rebuild when the avatar's look changes.
 */
export function avatarPool(THREE, scene, scale, tagWidth = 1.6) {
  const map = new Map(), keys = new WeakMap();
  const keyOf = a => { if (!a || typeof a !== "object") return "x"; if (!keys.has(a)) keys.set(a, JSON.stringify(a)); return keys.get(a); };
  let frame = 0;
  return {
    get(id, av, name, color = "#ffffff") {
      let e = map.get(id);
      const key = keyOf(av);
      if (!e || e.key !== key) {
        if (e) scene.remove(e.group);
        const group = new THREE.Group(), body = buildAvatar(THREE, av);
        body.scale.setScalar(scale);
        group.add(body);
        scene.add(group);
        e = { group, body, key, tagKey: null, yaw: 0, prev: null };
        map.set(id, e);
      }
      const sub = nameTagSub(id), subK = JSON.stringify(sub);
      if (name != null && e.tagKey !== name + color + subK) {   // (also redrawn when their tag changes)
        if (e.tag) e.group.remove(e.tag);
        e.tag = nameTag(THREE, name, color, tagWidth, sub);
        e.tag.position.y = avatarTop(av) * scale + tagWidth * 0.18;
        e.group.add(e.tag);
        e.tagKey = name + color + subK;
      }
      e.frame = frame;
      return e;
    },
    sweep() {
      for (const [id, e] of map) if (e.frame !== frame) { scene.remove(e.group); map.delete(id); }
      frame++;
    },
  };
}

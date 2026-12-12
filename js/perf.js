// Graphics settings and the tricks that keep the 3D games fast.
//
// What's in here (each part is explained where it's written):
//  1. Settings (Settings -> Graphics): Shadows, Far shadows, Detail (LOD), View distance, Mipmaps, Skip off-screen work.
//     They're saved on this computer (localStorage) and every open game picks up changes right away.
//  2. attachPerf(): plugs the settings into a game's renderer / scene / camera / sun:
//       - near shadows cover the first half of the shadow range, sharp and updated every frame;
//       - far shadows (a second, cheaper shadow map) cover the second half and are only redrawn every few frames.
//         The two lights each give half the sunlight, so nothing gets lit twice and a spot can't get "double" shadow;
//       - Detail (LOD): small things far away stop being drawn (big things stay), and so do their shadows;
//       - Skip off-screen work: things behind you stop drawing into the shadow map (the camera already skips them);
//       - View distance: nothing past it is drawn (fog hides the edge);
//       - Mipmaps: smaller copies of each texture (full size down to 1/8) for things far away: less shimmer, faster.
//  3. createBatcher(): glues parts that never move into a few big meshes (one draw call each instead of hundreds).
//  4. mergeStatic(): the same trick for decoration a game builds itself.
//  5. createForest(): trees that are real 3D near you and flat billboards (all in one draw call) far away.

const isCB = /\bCrOS\b/.test(navigator.userAgent);

// ---------------------------------------------------------------- 1. settings
const KEY = "bh-gfx2";
export const GFX_OPTIONS = {
  shadows: [["high", "High"], ["low", "Low"], ["off", "Off"]],
  far: [["high", "High"], ["low", "Low"], ["off", "Off"]],
  lod: [["high", "High"], ["medium", "Medium"], ["low", "Low"]],
  view: [[900, "Far"], [500, "Medium"], [260, "Short"]],
};
const DEFAULTS = { shadows: isCB ? "low" : "high", far: isCB ? "off" : "low", lod: isCB ? "low" : "medium", view: isCB ? 500 : 900, mip: true, cull: true, tex: true };
let gfx = { ...DEFAULTS };
try { Object.assign(gfx, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { /* storage blocked */ }
const pick = (k, v) => (GFX_OPTIONS[k].some(([o]) => String(o) === String(v)) ? (k === "view" ? +v : v) : DEFAULTS[k]);
for (const k of Object.keys(GFX_OPTIONS)) gfx[k] = pick(k, gfx[k]);
gfx.mip = gfx.mip !== false; gfx.cull = gfx.cull !== false; gfx.tex = gfx.tex !== false;
const listeners = new Set();
export const getGfx = () => gfx;
export function setGfx(patch) {
  gfx = { ...gfx, ...patch };
  for (const k of Object.keys(GFX_OPTIONS)) gfx[k] = pick(k, gfx[k]);
  try { localStorage.setItem(KEY, JSON.stringify(gfx)); } catch { /* storage blocked */ }
  listeners.forEach(f => f(gfx));
}
export const onGfx = fn => { listeners.add(fn); return () => listeners.delete(fn); };

// how each choice turns into numbers
// range = how far from you shadows reach. Near shadows cover range/2, far shadows the rest.
const SHADOW = { high: { size: 2048, range: 120, soft: !isCB }, low: { size: 1024, range: 72, soft: false } };
const FAR = { high: { size: 2048, every: 3 }, low: { size: 1024, every: 10 } };
// Detail: an object is drawn while (distance - its size) < max(min, size * k)
const LOD = { high: { k: 95, min: 110, trees: 150 }, medium: { k: 55, min: 65, trees: 85 }, low: { k: 34, min: 50, trees: 55 } };

/** The new rows for a Settings panel (gfx.js puts them under Graphics). */
export function perfSettingsHTML() {
  const sel = (k, title, small) => `<label class="sl-row gs-col"><span><b>${title}</b><small>${small}</small></span>
    <select class="gs-select" data-perf="${k}">${GFX_OPTIONS[k].map(([v, l]) => `<option value="${v}" ${String(v) === String(gfx[k]) ? "selected" : ""}>${l}</option>`).join("")}</select></label>`;
  return sel("shadows", "Shadows", "Shadows near you. Low = smaller and cheaper, Off = fastest.")
    + sel("far", "Far shadows", "Shadows further away (the second half of the shadow range). They're redrawn less often, so they cost little.")
    + sel("lod", "Detail", "How far away small things are still drawn. Low hides small far things and swaps far trees for flat pictures.")
    + sel("view", "View distance", "Nothing further than this is drawn.")
    + `<label class="sl-row"><input type="checkbox" data-perf="mip" ${gfx.mip ? "checked" : ""}><span><b>Mipmaps</b><small>Smaller copies of textures for far things (full size down to 1/8). Less flicker and usually faster.</small></span></label>
    <label class="sl-row"><input type="checkbox" data-perf="tex" ${gfx.tex ? "checked" : ""}><span><b>Textures</b><small>Off = plain colours instead of patterns like bricks, wood and grass. Faces, signs and pictures stay. Only changes the look, never how the game plays.</small></span></label>
    <label class="sl-row"><input type="checkbox" data-perf="cull" ${gfx.cull ? "checked" : ""}><span><b>Skip what you can't see</b><small>Things outside your view aren't drawn and don't draw shadows. Only drawing is skipped: they still exist, move and work as normal.</small></span></label>`;
}
export function wirePerfSettings(el) {
  el.querySelectorAll("[data-perf]").forEach(inp => inp.addEventListener("change", () => {
    const k = inp.dataset.perf;
    setGfx({ [k]: inp.type === "checkbox" ? inp.checked : inp.value });
  }));
}

// ---------------------------------------------------------------- 2. attachPerf
const HIDDEN_LAYER = 30;          // things too far away go on this layer, which the camera doesn't draw
const texOrig = new WeakMap();   // material -> its texture, while Textures is off

/**
 * opts: THREE, renderer, scene, camera, sun (DirectionalLight), focus() -> {x,y,z} (usually the player),
 *       moveSun (default true: the shadows follow focus(); false = leave the game's sun where it is),
 *       lodScale (default 1; bigger keeps small far things visible longer)
 * Returns { update(), forest(trees), dispose() }. Call update() once a frame, before rendering.
 */
export function attachPerf(o) {
  const { THREE, renderer, scene, camera, sun } = o;
  const focus = o.focus || (() => camera.position);
  const moveSun = o.moveSun !== false && !!sun;
  const lodScale = o.lodScale || 1;      // >1 = keep small things longer (a shooter needs to see far)
  const baseFar = camera.far;            // the game's own view distance is the most we'll ever draw
  const gl = renderer.getContext();
  const webgl2 = renderer.capabilities.isWebGL2;
  const dir = new THREE.Vector3(25, 50, 18);
  if (sun) { const d = sun.position.clone().sub(sun.target.position); if (d.lengthSq() > 0.01) dir.copy(d); }
  dir.normalize();
  if (sun && !sun.target.parent) scene.add(sun.target);

  // the sun's brightness is shared between the near and far shadow lights (so it's never lit twice).
  // Games keep setting sun.intensity as before; we just hand out the right share of it.
  let want = sun ? sun.intensity : 0, share = 1;
  if (sun) Object.defineProperty(sun, "intensity", { get: () => want * share, set: v => { want = v; }, configurable: true });
  const far = new THREE.DirectionalLight(0xffffff, 0);
  far.castShadow = true;
  far.shadow.autoUpdate = false;   // we say when to redraw it
  far.visible = false;
  if (sun) scene.add(far, far.target);

  let frame = 0, farEvery = 10, lastType = renderer.shadowMap.type;
  const frust = new THREE.Frustum(), pv = new THREE.Matrix4(), sph = new THREE.Sphere(), tmp = new THREE.Vector3();

  function setShadowBox(light, half, size, depth) {
    const cam = light.shadow.camera;
    Object.assign(cam, { left: -half, right: half, top: half, bottom: -half, near: 1, far: depth });
    cam.updateProjectionMatrix();
    if (light.shadow.mapSize.x !== size) { light.shadow.mapSize.set(size, size); light.shadow.map?.dispose(); light.shadow.map = null; }
  }
  function apply() {
    const S = SHADOW[gfx.shadows];
    if (sun) {
      sun.castShadow = !!S;
      if (S && !moveSun && sun.shadow.mapSize.x !== S.size) { sun.shadow.mapSize.set(S.size, S.size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
      if (S) {
        if (moveSun) setShadowBox(sun, S.range / 2, S.size, 400);
        sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
        const type = S.soft ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
        if (type !== lastType) {
          renderer.shadowMap.type = type; lastType = type;
          scene.traverse(m => { if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => (x.needsUpdate = true)); });
        }
      }
      const F = S && moveSun && FAR[gfx.far];   // far shadows only where the shadows follow you
      far.visible = !!F;
      share = F ? 0.5 : 1;
      if (F) { setShadowBox(far, S.range, F.size, 500); far.shadow.bias = -0.0012; far.shadow.normalBias = 0.05; farEvery = F.every; far.shadow.needsUpdate = true; }
    }
    // view distance: the camera stops drawing there; fog fades things out before it
    camera.far = Math.min(baseFar, gfx.view); camera.updateProjectionMatrix();
    trees.forEach(t => t.setDist(LOD[gfx.lod].trees));
    mipPass(true);
    lodAll = true;
  }
  const off = onGfx(apply);

  // ---- mipmaps: every texture gets smaller copies (down to 1/8 size) when the setting is on
  const mipDone = new WeakMap();
  const keepMax = function () { if (webgl2) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3); }; // full, 1/2, 1/4, 1/8
  function mipTex(t) {
    if (!t || !t.isTexture || t.isRenderTargetTexture || t.isDataTexture || t.isCompressedTexture || t.isVideoTexture) return;
    const mode = gfx.mip ? 1 : 0;
    if (mipDone.get(t) === mode) return;
    const firstTime = !mipDone.has(t);
    mipDone.set(t, mode);
    const crisp = t.magFilter === THREE.NearestFilter;
    if (firstTime) t.userData.minFilter0 = t.minFilter;
    if (mode) {
      t.generateMipmaps = true;
      t.minFilter = crisp ? THREE.NearestMipmapLinearFilter : THREE.LinearMipmapLinearFilter;
      if (t.onUpdate !== keepMax) { const prev = t.onUpdate; t.onUpdate = prev ? function (x) { prev.call(this, x); keepMax(); } : keepMax; }
    } else {
      t.generateMipmaps = false;
      t.minFilter = crisp ? THREE.NearestFilter : THREE.LinearFilter;
    }
    t.needsUpdate = true;
  }
  // ---- Textures off: surface patterns are taken off (kept in texOrig to put back). Faces, signs, decals,
  // see-through pictures and billboards keep theirs. Only the look changes; nothing in the game reads these.
  const surface = x => (x.isMeshLambertMaterial || x.isMeshStandardMaterial || x.isMeshPhongMaterial || x.isMeshBasicMaterial) && !x.transparent && !(x.alphaTest > 0) && !x.userData?.keepMap;   // (keepMap: a picture someone drew, like Build a Boat pixel art)
  function texMat(x) {
    if (!gfx.tex) { if (x.map && surface(x)) { texOrig.set(x, x.map); x.map = null; x.needsUpdate = true; } }
    else if (texOrig.has(x)) { x.map = texOrig.get(x); texOrig.delete(x); x.needsUpdate = true; }
  }
  function mipPass() {
    // avatars (anything built by buildAvatar: their group has userData.legL) keep their clothes and faces
    // when Textures is off; only map surfaces lose their patterns
    const walk = (o, inAvatar) => {
      const av = inAvatar || !!o.userData?.legL;
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : null;
      if (mats) for (const x of mats) { if (!av) texMat(x); else if (texOrig.has(x)) { x.map = texOrig.get(x); texOrig.delete(x); x.needsUpdate = true; } mipTex(x.map); mipTex(x.emissiveMap); }
      for (const c of o.children) walk(c, av);
    };
    walk(scene, false);
  }

  // ---- Detail (LOD) + skip off-screen shadows, done for a slice of the scene each frame
  let lodAll = true, cursor = 0;
  function radiusOf(c) {
    const u = c.userData;
    if (u._r != null && (c.isMesh || performance.now() - u._rT < 8000)) return u._r;
    let r = 1;
    const ctr = new THREE.Vector3();
    if (c.isMesh || c.isPoints) {
      const g = c.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      r = g.boundingSphere.radius * Math.max(c.scale.x, c.scale.y, c.scale.z);
      ctr.copy(g.boundingSphere.center);
      u._local = true;
    } else {
      const b = new THREE.Box3().setFromObject(c);
      if (b.isEmpty()) r = 1;
      else { const s = b.getBoundingSphere(new THREE.Sphere()); r = s.radius; c.updateMatrixWorld(); ctr.copy(c.worldToLocal(s.center)); }
      u._local = true;   // remembered relative to the group, so it still works after the group moves
    }
    u._r = r; u._rT = performance.now(); u._c = ctr;
    return r;
  }
  function setLayer(c, hide) {
    if (!!c.userData._hid === hide) return;
    c.userData._hid = hide;
    c.traverse(x => { if (hide) x.layers.set(HIDDEN_LAYER); else x.layers.set(0); });
  }
  function setCasting(c, cast) {
    if (!!c.userData._noCast === !cast) return;
    c.userData._noCast = !cast;
    c.traverse(x => {
      if (!x.isMesh) return;
      if (!cast) { if (x.castShadow) { x.userData._cs = true; x.castShadow = false; } }
      else if (x.userData._cs) { x.castShadow = true; x.userData._cs = false; }
    });
  }
  function lodStep() {
    const L = LOD[gfx.lod], kids = scene.children, n = kids.length;
    if (!n) return;
    camera.updateMatrixWorld();
    pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frust.setFromProjectionMatrix(pv);
    const cam = camera.position, S = SHADOW[gfx.shadows];
    const reach = !S ? 0 : !moveSun ? Infinity : S.range * (far.visible ? 1 : 0.5);
    const count = lodAll ? n : Math.max(40, Math.ceil(n / 5));
    lodAll = false;
    for (let k = 0; k < count; k++) {
      const c = kids[(cursor + k) % n];
      if (c.isLight || c.isCamera || c.isLOD || c.userData.noLod || c.userData.legL || c.userData.forest) continue;
      if (!c.isMesh && !c.isGroup && !c.isSprite && !c.isPoints && !c.isObject3D) continue;
      const r = radiusOf(c);
      const u = c.userData;
      tmp.copy(u._c);
      if (u._local) tmp.applyMatrix4(c.matrixWorld);
      const d = tmp.distanceTo(cam) - r;
      const size = u.lodSize ?? r;   // merged batches say how big their pieces are
      const hide = d > Math.min(gfx.view, Math.max(L.min, size * L.k) * lodScale);
      setLayer(c, hide);
      // shadows: nothing to cast if it's hidden, out of shadow range, or (with Skip off-screen work) nowhere near the screen
      let cast = !hide && tmp.distanceTo(focusV) - r < reach;
      if (cast && gfx.cull) { sph.center.copy(tmp); sph.radius = r + 10 + Math.min(30, r); cast = frust.intersectsSphere(sph); }
      setCasting(c, cast);
    }
    cursor = (cursor + count) % Math.max(1, n);
  }

  // ---- forests
  const trees = [];
  const focusV = new THREE.Vector3();
  function update() {
    frame++;
    const f = focus();
    focusV.set(f.x, f.y, f.z);
    if (moveSun) {
      const S = SHADOW[gfx.shadows];
      if (S) {
        // snap to the shadow map's pixel grid so shadow edges don't crawl when you walk
        const px = S.range / S.size;
        const tx = Math.round(f.x / px) * px, tz = Math.round(f.z / px) * px;
        sun.target.position.set(tx, f.y, tz);
        sun.position.set(tx + dir.x * 160, f.y + dir.y * 160, tz + dir.z * 160);
        if (far.visible) {
          far.color.copy(sun.color); far.intensity = want * (1 - share);
          if (frame % farEvery === 0) {
            const g = (S.range * 2) / far.shadow.mapSize.x * 4;
            const fx = Math.round(f.x / g) * g, fz = Math.round(f.z / g) * g;
            far.target.position.set(fx, f.y, fz);
            far.position.set(fx + dir.x * 220, f.y + dir.y * 220, fz + dir.z * 220);
            far.target.updateMatrixWorld(); far.updateMatrixWorld();
            far.shadow.needsUpdate = true;
          }
        }
      }
    } else if (far.visible) { far.visible = false; share = 1; }
    // fog shouldn't reach past the view distance
    const fog = scene.fog;
    if (fog?.isFog && fog.far > gfx.view) { fog.far = gfx.view; fog.near = Math.min(fog.near, gfx.view * 0.55); }
    lodStep();
    for (const t of trees) t.update(camera.position);
    if (frame % 90 === 0) mipPass();
  }
  apply();
  return {
    update,
    /** Trees: list of { x, y, z, s (size), v (0..2 kind) }. Near ones are 3D, far ones are billboards. */
    forest(list) { const fr = createForest(THREE, scene, list); fr.setDist(LOD[gfx.lod].trees); trees.push(fr); return fr; },
    get far() { return far; },
    dispose() { off(); trees.forEach(t => t.dispose()); scene.remove(far, far.target); },
  };
}

// ---------------------------------------------------------------- 3. part batching (engine parts that never move)
// Every part is normally its own mesh = its own draw call; 500 parts = 500 draw calls (+ shadows).
// Parts that haven't changed for 2 seconds and can't move are copied into one big mesh per
// (look, area, size) group, and their own meshes are taken out of the scene (so three.js doesn't even
// walk past them every frame). If anything touches a part again (moving it, recolouring it, removing it...),
// it's put back and drawn on its own.
const NO_BATCH = new Set(["move", "spin", "coin", "fade", "checkpoint", "finish", "lowgrav", "conveyor", "ladder"]);
const CELL = 64;
export function createBatcher(THREE, scene) {
  const batches = new Map();       // key -> { key, members:Set, mesh, dirty }
  const pending = new Map();       // part -> time it last changed
  const where = new Map();         // part -> batch
  const strikes = new WeakMap();   // parts that keep changing stop being batched
  let enabled = true;
  const ok = o => {
    const m = o.mesh;
    return enabled && m && m.isMesh && !NO_BATCH.has(o.t) && !o.loose && !o.weld && !o.mv && !o.model && !o.sprite &&
      !(o.extras && o.extras.size) && !o.hidden && m.visible && m.parent === scene && m.children.length === 0 &&
      m.scale.x === 1 && m.scale.y === 1 && m.scale.z === 1 && !m.material.transparent && !Array.isArray(m.material) && (strikes.get(o) || 0) < 3;
  };
  function keyOf(o) {
    const m = o.mesh, mat = m.material, map = mat.map;
    const r = (m.geometry.boundingSphere || (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere)).radius;
    const cls = r < 1.5 ? 0 : r < 5 ? 1 : 2;
    const cx = Math.floor(o.x / CELL), cz = Math.floor(o.z / CELL);
    return [mat.type, mat.color?.getHexString(), mat.emissive?.getHexString() || "", map ? map.source.uuid + map.magFilter : "-", mat.metalness ?? "", mat.roughness ?? "",
      m.castShadow ? 1 : 0, m.geometry.index ? "i" : "n", cls, cx, cz].join("|");
  }
  function build(b) {
    b.dirty = false;
    if (b.mesh) { scene.remove(b.mesh); b.mesh.geometry.dispose(); }
    b.mesh = null;
    if (!b.members.size) { b.material?.map?.dispose(); b.material?.dispose(); batches.delete(b.key); return; }
    let verts = 0, maxR = 0;
    const list = [...b.members];
    for (const o of list) { const g = o.mesh.geometry; verts += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = new Float32Array(verts * 2);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let w = 0;
    for (const o of list) {
      const m = o.mesh, g = m.geometry;
      m.updateMatrixWorld();
      nm.getNormalMatrix(m.matrixWorld);
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index;
      const map = m.material.map, rx = map ? map.repeat.x : 1, ry = map ? map.repeat.y : 1, ox = map ? map.offset.x : 0, oy = map ? map.offset.y : 0;
      if (!g.boundingSphere) g.computeBoundingSphere();
      maxR = Math.max(maxR, g.boundingSphere.radius);
      const n = I ? I.count : P.count;
      for (let k = 0; k < n; k++) {
        const i = I ? I.getX(k) : k;
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pos[w * 3] = v.x; pos[w * 3 + 1] = v.y; pos[w * 3 + 2] = v.z;
        if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[w * 3] = v.x; nor[w * 3 + 1] = v.y; nor[w * 3 + 2] = v.z; }
        if (U) { uv[w * 2] = U.getX(i) * rx + ox; uv[w * 2 + 1] = U.getY(i) * ry + oy; }
        w++;
      }
      m.visible = false;
      if (m.parent === scene) { scene.remove(m); m.userData.batchedOut = true; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    if (!b.material) {
      const src = list[0].mesh.material, srcMap = texOrig.get(src) || src.map;
      b.material = src.clone();
      if (srcMap) { b.material.map = srcMap.clone(); b.material.map.repeat.set(1, 1); b.material.map.offset.set(0, 0); b.material.map.wrapS = b.material.map.wrapT = THREE.RepeatWrapping; b.material.map.needsUpdate = true; }
    }
    const mesh = new THREE.Mesh(geo, b.material);
    mesh.castShadow = list[0].mesh.castShadow; mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.userData.lodSize = maxR;
    mesh.userData.batch = true;
    b.mesh = mesh;
    scene.add(mesh);
  }
  function takeOut(o) {
    const b = where.get(o);
    if (!b) return;
    where.delete(o);
    b.members.delete(o);
    b.dirty = true;
    if (o.mesh) {
      o.mesh.visible = !o.hidden;
      if (o.mesh.userData.batchedOut) { o.mesh.userData.batchedOut = false; if (!o.mesh.parent) scene.add(o.mesh); }
    }
  }
  return {
    /** a part was added or changed: draw it on its own for now */
    touch(o, changed = true) {
      if (where.has(o)) { takeOut(o); if (changed) strikes.set(o, (strikes.get(o) || 0) + 1); }
      pending.set(o, performance.now());
    },
    remove(o) { takeOut(o); pending.delete(o); },
    /** call every frame: merges parts that have settled and rebuilds changed groups (a little at a time) */
    step() {
      const now = performance.now();
      let added = 0;
      for (const [o, t] of pending) {
        if (now - t < 2000) continue;
        pending.delete(o);
        if (!ok(o)) continue;
        const key = keyOf(o);
        let b = batches.get(key);
        if (!b) { b = { key, members: new Set(), mesh: null, dirty: true, material: null }; batches.set(key, b); }
        b.members.add(o); where.set(o, b); b.dirty = true;
        if (++added > 400) break;
      }
      let rebuilt = 0;
      for (const b of batches.values()) if (b.dirty && rebuilt++ < 6) build(b);
    },
    setEnabled(on) {
      enabled = on;
      if (!on) for (const o of [...where.keys()]) { takeOut(o); }
      for (const b of batches.values()) if (b.dirty) build(b);
    },
    get stats() { return { batches: batches.size, parts: where.size, waiting: pending.size }; },
  };
}

// ---------------------------------------------------------------- 4. merge a game's own static decoration
/** Glues every mesh inside `group` that shares a material into one mesh (keeps the group's own transform).
 *  skip(mesh) = true keeps that mesh separate (things that move or change). */
export function mergeStatic(THREE, group, skip = () => false) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const byMat = new Map();
  group.traverse(m => {
    if (!m.isMesh || m.isInstancedMesh || Array.isArray(m.material) || skip(m) || m.children.length) return;
    // only meshes whose parents are plain (non-moving) groups up to `group`
    const key = m.material.uuid + "|" + (m.castShadow ? 1 : 0);
    if (!byMat.has(key)) byMat.set(key, []);
    byMat.get(key).push(m);
  });
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(), rel = new THREE.Matrix4();
  for (const list of byMat.values()) {
    if (list.length < 2) continue;
    let verts = 0;
    for (const m of list) verts += m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count;
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = new Float32Array(verts * 2);
    let w = 0;
    for (const m of list) {
      rel.multiplyMatrices(inv, m.matrixWorld);
      nm.getNormalMatrix(rel);
      const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index;
      const n = I ? I.count : P.count;
      for (let k = 0; k < n; k++) {
        const i = I ? I.getX(k) : k;
        v.fromBufferAttribute(P, i).applyMatrix4(rel); pos[w * 3] = v.x; pos[w * 3 + 1] = v.y; pos[w * 3 + 2] = v.z;
        if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[w * 3] = v.x; nor[w * 3 + 1] = v.y; nor[w * 3 + 2] = v.z; }
        if (U) { uv[w * 2] = U.getX(i); uv[w * 2 + 1] = U.getY(i); }
        w++;
      }
      m.parent.remove(m);
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, list[0].material);
    mesh.castShadow = list[0].castShadow; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

// ---------------------------------------------------------------- 5. forests (3D near, billboards far)
const treeTex = new Map();
function treePicture(THREE, v) {
  if (treeTex.has(v)) return treeTex.get(v);
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  const LEAF = [["#15803d", "#22c55e", "#4ade80"], ["#166534", "#16a34a", "#65a30d"], ["#14532d", "#15803d", "#22c55e"]][v];
  x.fillStyle = "#6b4423"; x.fillRect(57, 78, 14, 50);
  const blob = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); for (let k = 0; k < 7; k++) { const a = (k / 7) * Math.PI * 2; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85); } x.fill(); };
  if (v === 2) { // pine
    for (let k = 0; k < 3; k++) { x.fillStyle = LEAF[k]; x.beginPath(); x.moveTo(64, 8 + k * 22); x.lineTo(24 + k * 2, 70 + k * 14); x.lineTo(104 - k * 2, 70 + k * 14); x.fill(); }
  } else { blob(64, 70, 40, LEAF[0]); blob(52, 52, 30, LEAF[1]); blob(76, 40, 24, LEAF[2]); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  treeTex.set(v, t);
  return t;
}
export function createForest(THREE, scene, list) {
  // near: real low-poly trees, all drawn with 2 instanced meshes (trunks + leaves) per kind
  const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 4, 6); trunkGeo.translate(0, 2, 0);
  const leafGeos = [0, 1, 2].map(v => {
    if (v === 2) { const g = new THREE.ConeGeometry(2.6, 7, 7); g.translate(0, 7, 0); return g; }
    const g = new THREE.IcosahedronGeometry(v ? 2.4 : 2.9, 0); g.translate(0, 6, 0); return g;
  });
  const trunkMat = new THREE.MeshLambertMaterial({ color: "#6b4423", flatShading: true });
  const leafMats = ["#22c55e", "#16a34a", "#15803d"].map(c => new THREE.MeshLambertMaterial({ color: c, flatShading: true }));
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, list.length);
  const leaves = leafGeos.map((g, v) => new THREE.InstancedMesh(g, leafMats[v], Math.max(1, list.filter(t => (t.v || 0) === v).length)));
  for (const m of [trunks, ...leaves]) { m.castShadow = true; m.receiveShadow = true; m.count = 0; m.userData.forest = true; m.frustumCulled = false; scene.add(m); }
  // far: flat pictures, one Points object per kind (= 1 draw call for all far trees of that kind)
  const far = [0, 1, 2].map(v => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(Math.max(1, list.length) * 3), 3));
    geo.setDrawRange(0, 0);
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: treePicture(THREE, v), size: 11, sizeAttenuation: true, alphaTest: 0.5, transparent: false }));
    pts.frustumCulled = false; pts.userData.forest = true;
    scene.add(pts);
    return pts;
  });
  let dist = 85, last = null;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  return {
    setDist(d) { dist = d; last = null; },
    update(cam) {
      // only redo the split when you've moved a bit
      if (last && Math.abs(cam.x - last.x) + Math.abs(cam.z - last.z) < 4) return;
      last = { x: cam.x, z: cam.z };
      let nt = 0;
      const nl = [0, 0, 0], nf = [0, 0, 0];
      for (const t of list) {
        const v = t.v || 0, s = t.s || 1;
        const d = Math.hypot(t.x - cam.x, t.z - cam.z);
        if (d < dist) {
          q.setFromAxisAngle(up, (t.x * 7.31 + t.z * 3.17) % 6.28);
          m4.compose(p3.set(t.x, t.y || 0, t.z), q, s3.set(s, s, s));
          trunks.setMatrixAt(nt++, m4); leaves[v].setMatrixAt(nl[v]++, m4);
        } else {
          far[v].geometry.attributes.position.setXYZ(nf[v]++, t.x, (t.y || 0) + 5.4 * s, t.z);
        }
      }
      trunks.count = nt; trunks.instanceMatrix.needsUpdate = true; trunks.computeBoundingSphere();
      leaves.forEach((m, v) => { m.count = nl[v]; m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); });
      far.forEach((p, v) => { p.geometry.setDrawRange(0, nf[v]); p.geometry.attributes.position.needsUpdate = true; p.geometry.computeBoundingSphere(); });
      // so the camera can skip whole groups of trees that are behind you
      for (const m of [trunks, ...leaves, ...far]) m.frustumCulled = !!getGfx().cull;
    },
    dispose() { for (const m of [trunks, ...leaves, ...far]) { scene.remove(m); m.geometry.dispose(); } },
  };
}

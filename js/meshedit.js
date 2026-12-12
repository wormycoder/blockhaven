// The Mesh editor: make 3D art out of points (vertices) and faces, like a mini Blender.
// Used two ways:
//   meshEditor(el, opts)      -> built into a page (the Marketplace "Mesh" hat style)
//   openMeshEditor(opts)      -> a full-screen window (Studio's "Mesh art" models)
//
// How it works:
//   - The mesh is plain data (see meshart.js): a list of points and a list of faces that join them.
//   - Every time something changes, the 3D view is rebuilt from that data (it's fast: a few thousand points).
//   - Clicking: in Points mode we look for the point nearest the mouse on screen; in Faces mode three.js
//     "raycasts" a line from the camera through the mouse and tells us which triangle it hit.
//   - Dragging selected points: Move slides them across the screen (on an invisible flat sheet facing you),
//     Scale grows/shrinks them around their middle, Rotate turns them. X / Y / Z locks it to one direction.
//   - Mirror: points on the other side (same spot but x flipped) copy every move, so both sides match.
import { encodeMesh, decodeMesh, meshGeometry, faceNormal, meshBounds, SHAPES3D, SHAPE3D_LABEL, HAT_LIMIT, MODEL_LIMIT, HAT_BOUNDS, MODEL_BOUNDS } from "./meshart.js";
import { history } from "./editors.js";
import { palette, closeColorWheel } from "./colorwheel.js";

const TOOLS = [["move", "Move", "G"], ["scale", "Scale", "S"], ["rotate", "Rotate", "R"], ["paint", "Paint", "P"]];
const VIEWS = { front: [0, 0.12], back: [Math.PI, 0.12], left: [Math.PI / 2, 0.12], right: [-Math.PI / 2, 0.12], top: [0, 1.45] };
const SEL = "#ffa726", PT = "#e6e9f2";

const clone = m => ({ V: m.V.map(p => p.slice()), F: m.F.map(f => ({ v: f.v.slice(), c: f.c })), pal: m.pal.slice(), smooth: !!m.smooth });
const empty = () => ({ V: [], F: [], pal: [], smooth: false });

/**
 * opts: { art (saved mesh art) or mesh (editing mesh), hat: true for a hat (shows your avatar),
 *         avatar, overlay (true inside the full-screen window), onChange(mesh or null) }
 * Returns { destroy(), getMesh() }.
 */
export async function meshEditor(el, opts = {}) {
  const hat = !!opts.hat, limit = opts.limit || (hat ? HAT_LIMIT : MODEL_LIMIT), B = hat ? HAT_BOUNDS : MODEL_BOUNDS;
  const STEP = hat ? 1 / 32 : 0.25;        // snap size
  const SIZE = hat ? 0.5 : 2;              // how big new shapes start
  el.innerHTML = `<div class="me ${opts.overlay ? "me-big" : ""}">
    <div class="me-view"><canvas class="me-canvas"></canvas>
      <div class="me-views">${Object.keys(VIEWS).map(v => `<button data-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}<button data-view="frame" title="Zoom to fit (F)">Fit</button></div>
      <div class="me-count"></div><div class="me-box" hidden></div>
      <div class="me-hint">Click to pick · Shift-click adds · Drag empty space to box-pick · Right-drag spins · Middle-drag pans · Scroll zooms</div></div>
    <div class="me-side">
      <div class="me-row"><span>Pick</span><button class="tab" data-mode="v" title="Pick points (1)">Points</button><button class="tab" data-mode="f" title="Pick faces (2)">Faces</button><button class="tab" data-act="all" title="Pick all / none (A)">All</button></div>
      <div class="me-row"><span>Tool</span>${TOOLS.map(([k, l, key]) => `<button class="tab" data-tool="${k}" title="${l} (${key})">${l}</button>`).join("")}</div>
      <div class="me-row"><span>Only</span>${["x", "y", "z"].map(a => `<button class="tab me-ax me-${a}" data-lock="${a}" title="Only move along ${a.toUpperCase()} (${a.toUpperCase()})">${a.toUpperCase()}</button>`).join("")}
        <button class="tab" data-opt="mirror" title="Both sides copy each other (M)">Mirror</button><button class="tab" data-opt="snap" title="Snap to a grid (N)">Snap</button></div>
      <div class="me-row"><span>Do</span><button class="tab" data-act="extrude" title="Pull the picked faces out into new geometry (E)">Extrude</button><button class="tab" data-act="dup" title="Copy the picked faces in the same spot (Ctrl+D)">Copy</button>
        <button class="tab" data-act="sub" title="Cut faces into 4 smaller ones, for more detail">Cut up</button><button class="tab" data-act="relax" title="Round off the picked points (or everything)">Soften</button>
        <button class="tab" data-act="merge" title="Join the picked points into one (J)">Join</button><button class="tab" data-act="flip" title="Turn the picked faces inside out">Flip</button>
        <button class="tab" data-act="fill" title="Paint the picked faces with the color">Paint picked</button><button class="tab me-danger" data-act="del" title="Delete (Del)">Delete</button></div>
      <div class="me-row"><span>Add</span>${Object.entries(SHAPE3D_LABEL).map(([k, l]) => `<button class="tab" data-add="${k}">${l}</button>`).join("")}</div>
      <div class="me-row"><span>Look</span><button class="tab" data-opt="smooth" title="Smooth shading: round instead of sharp edges">Smooth</button><button class="tab" data-opt="xray" title="See and pick through the model">X-ray</button><button class="tab" data-opt="wire" title="Show the edges">Edges</button></div>
      <div class="me-row"><span></span><button class="tab" data-act="undo" title="Undo (Ctrl+Z)">Undo</button><button class="tab" data-act="redo" title="Redo (Ctrl+Y)">Redo</button><button class="tab" data-act="clear">Clear</button></div>
      <div class="ed-note" hidden></div>
      <div class="ed-pal"></div>
      <p class="ed-hint">Keys: 1 points · 2 faces · G move · S scale · R rotate · P paint · X Y Z lock · E extrude · J join · M mirror · N snap · A all · Del delete · Ctrl+D copy · Ctrl+Z undo</p>
    </div></div>`;
  const $ = s => el.querySelector(s);
  const THREE = await import("three");
  const canvas = $(".me-canvas"), boxEl = $(".me-box");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1c1e26);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.7); sun.position.set(3, 6, 4); scene.add(sun);
  const back = new THREE.DirectionalLight(0xaab4ff, 0.5); back.position.set(-4, 2, -5); scene.add(back);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.02, 400);
  const root = new THREE.Group(); scene.add(root);    // the mesh lives in here (its 0,0,0 = the mesh's 0,0,0)

  // ----- what's around the mesh -----
  if (hat) {
    // your avatar at "head = 1 unit" scale, so the hat sits on the head (like the 3D Blocks editor)
    try {
      const { buildAvatar } = await import("./avatar3d.js");
      const body = buildAvatar(THREE, { ...(opts.avatar || {}), hat: undefined });
      body.scale.setScalar(1 / 0.6);
      scene.add(body);
    } catch (e) { console.warn(e); }
    root.position.set(0, 2.35 / 0.6, 0);
  } else {
    const grid = new THREE.GridHelper(24, 24, 0x59627a, 0x2f3442); scene.add(grid);
    const axes = new THREE.Group();
    [[0xef4444, [1, 0, 0]], [0x22c55e, [0, 1, 0]], [0x3b82f6, [0, 0, 1]]].forEach(([c, d]) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(...d).multiplyScalar(1.5)]);
      axes.add(new THREE.Line(g, new THREE.LineBasicMaterial({ color: c })));
    });
    scene.add(axes);
  }
  const bsize = [B.x1 - B.x0, B.y1 - B.y0, B.z1 - B.z0];
  const bounds = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...bsize)), new THREE.LineBasicMaterial({ color: 0x4f7cff, transparent: true, opacity: hat ? 0.35 : 0.12 }));
  bounds.position.set((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, (B.z0 + B.z1) / 2);
  root.add(bounds);

  // ----- the mesh -----
  let M = opts.mesh ? clone(opts.mesh) : decodeMesh(opts.art, limit) || empty();
  let mode = "v", tool = "move", lock = null, mirror = true, snap = false, xray = false, wire = true;
  let sel = new Set(), color = M.pal[0] || "#facc15";
  const solidMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const solid = new THREE.Mesh(new THREE.BufferGeometry(), solidMat);
  const edges = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x0b0d12, transparent: true, opacity: 0.55 }));
  const points = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ size: 7, sizeAttenuation: false, vertexColors: true }));
  const picked = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: SEL, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  root.add(solid, edges, picked, points);

  const note = text => { const n = $(".ed-note"); n.textContent = text; n.hidden = false; clearTimeout(n._t); n._t = setTimeout(() => (n.hidden = true), 3500); };
  const selVerts = () => {
    if (mode === "v") return new Set(sel);
    const s = new Set(); for (const fi of sel) for (const i of M.F[fi]?.v || []) s.add(i); return s;
  };
  const selFaces = () => {
    if (mode === "f") return new Set(sel);
    const s = new Set(); M.F.forEach((f, i) => { if (f.v.every(v => sel.has(v))) s.add(i); }); return s;
  };

  function rebuild() {
    for (const o of [solid, edges, points, picked]) o.geometry.dispose();
    solid.geometry = M.F.length ? meshGeometry(THREE, M) : new THREE.BufferGeometry();
    // every edge once
    const seen = new Set(), ep = [];
    for (const f of M.F) for (let k = 0; k < f.v.length; k++) {
      const a = f.v[k], b = f.v[(k + 1) % f.v.length], key = a < b ? a + "," + b : b + "," + a;
      if (seen.has(key)) continue; seen.add(key);
      ep.push(...M.V[a], ...M.V[b]);
    }
    edges.geometry = new THREE.BufferGeometry(); edges.geometry.setAttribute("position", new THREE.Float32BufferAttribute(ep, 3));
    edges.visible = wire || mode === "v";
    const pp = [], pc = [], cs = new THREE.Color(SEL), cn = new THREE.Color(PT);
    if (mode === "v") M.V.forEach((p, i) => { pp.push(...p); const c = sel.has(i) ? cs : cn; pc.push(c.r, c.g, c.b); });
    points.geometry = new THREE.BufferGeometry();
    points.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pp, 3));
    points.geometry.setAttribute("color", new THREE.Float32BufferAttribute(pc, 3));
    points.material.depthTest = !xray;
    const fs = mode === "f" ? [...sel].filter(i => M.F[i]) : [];
    picked.geometry = fs.length ? meshGeometry(THREE, { V: M.V, F: fs.map(i => ({ v: M.F[i].v, c: 0 })), pal: ["#ffffff"] }) : new THREE.BufferGeometry();
    picked.material.depthTest = !xray;
    solidMat.transparent = xray; solidMat.opacity = xray ? 0.55 : 1; solidMat.depthWrite = !xray;
    $(".me-count").textContent = `${M.V.length} / ${limit.v} points · ${M.F.length} / ${limit.f} faces`;
    $(".me-count").classList.toggle("full", M.V.length > limit.v * 0.9 || M.F.length > limit.f * 0.9);
  }

  // colors: faces store a number into M.pal
  function compact() {
    const used = [...new Set(M.F.map(f => f.c))].sort((a, b) => a - b), map = new Map(used.map((c, i) => [c, i]));
    M.pal = used.map(c => M.pal[c]);
    for (const f of M.F) f.c = map.get(f.c);
  }
  function colorIdx(hex) {
    let i = M.pal.indexOf(hex);
    if (i >= 0) return i;
    if (M.pal.length >= 36) compact();
    if (M.pal.length >= 36) { note("You can use up to 36 colors. Paint with a color you already used."); return -1; }
    M.pal.push(hex);
    return M.pal.length - 1;
  }
  const emit = () => { compact(); pal.used(M.pal); opts.onChange?.(M.F.length ? clone(M) : null); };
  const hist = history(() => JSON.stringify(M), s => { M = JSON.parse(s); sel.clear(); rebuild(); });
  const pal = palette($(".ed-pal"), { color, onPick: c => { color = c; if (tool !== "paint" && mode === "f" && sel.size) note("Press Paint picked to color the picked faces, or use the Paint tool."); } });
  pal.used(M.pal);

  const clampP = p => { p[0] = Math.min(B.x1, Math.max(B.x0, p[0])); p[1] = Math.min(B.y1, Math.max(B.y0, p[1])); p[2] = Math.min(B.z1, Math.max(B.z0, p[2])); return p; };
  const fits = (dv, df) => {
    if (M.V.length + dv <= limit.v && M.F.length + df <= limit.f) return true;
    note(`That would go over the limit (${limit.v} points, ${limit.f} faces). Delete or Join some first.`);
    return false;
  };
  // the point on the other side of the mirror (x flipped), if there is one
  function partners() {
    const key = p => `${Math.round(p[0] * 500)}|${Math.round(p[1] * 500)}|${Math.round(p[2] * 500)}`;
    const at = new Map(M.V.map((p, i) => [key(p), i]));
    return i => { const p = M.V[i], j = at.get(key([-p[0], p[1], p[2]])); return j === undefined || j === i ? -1 : j; };
  }
  function removeOrphans() {
    const used = new Set(); for (const f of M.F) for (const i of f.v) used.add(i);
    const map = new Map(); const V = [];
    M.V.forEach((p, i) => { if (used.has(i)) { map.set(i, V.length); V.push(p); } });
    M.V = V;
    for (const f of M.F) f.v = f.v.map(i => map.get(i));
    return map;
  }
  const centroid = ids => { const c = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) c[k] += M.V[i][k] / ids.length; return c; };

  // ---------- actions ----------
  function addShape(name) {
    const ci = colorIdx(color); if (ci < 0) return;
    const piece = SHAPES3D[name](ci);
    if (!fits(piece.V.length, piece.F.length)) return;
    hist.save();
    const o = M.V.length;
    // new shapes go where you're looking (in Studio) or on top of the head (hats)
    const at = hat ? [0, 0.25, 0] : [snapV(target.x), Math.max(SIZE / 2, snapV(target.y)), snapV(target.z)];
    for (const p of piece.V) M.V.push(clampP([at[0] + p[0] * SIZE, at[1] + p[1] * SIZE, at[2] + p[2] * SIZE]));
    const f0 = M.F.length;
    for (const f of piece.F) M.F.push({ v: f.v.map(i => i + o), c: f.c });
    sel = new Set();
    if (mode === "v") for (let i = o; i < M.V.length; i++) sel.add(i); else for (let i = f0; i < M.F.length; i++) sel.add(i);
    rebuild(); emit();
  }
  const snapV = v => Math.round(v / STEP) * STEP;
  function extrude() {
    const fs = [...selFaces()];
    if (!fs.length) return note("Pick some faces first (Faces mode, or pick every corner of a face).");
    const dir = new Set();
    for (const fi of fs) { const v = M.F[fi].v; v.forEach((a, k) => dir.add(a + "," + v[(k + 1) % v.length])); }
    // an edge is on the outline if the face next to it isn't picked (its reverse isn't in the list)
    const outline = [];
    for (const fi of fs) { const v = M.F[fi].v; v.forEach((a, k) => { const b = v[(k + 1) % v.length]; if (!dir.has(b + "," + a)) outline.push([a, b, M.F[fi].c]); }); }
    const verts = new Set(fs.flatMap(fi => M.F[fi].v));
    if (!fits(verts.size, outline.length)) return;
    hist.save();
    const n = [0, 0, 0];
    for (const fi of fs) { const fnm = faceNormal(M, M.F[fi]); for (let k = 0; k < 3; k++) n[k] += fnm[k]; }
    const len = Math.hypot(...n) || 1, d = hat ? 0.1 : 0.5;
    const nu = new Map();
    for (const i of verts) { M.V.push(clampP(M.V[i].map((x, k) => x + (n[k] / len) * d))); nu.set(i, M.V.length - 1); }
    // walls join the old outline to the new one
    for (const [a, b, c] of outline) M.F.push({ v: [a, b, nu.get(b), nu.get(a)], c });
    for (const fi of fs) M.F[fi].v = M.F[fi].v.map(i => nu.get(i));
    setMode("f", new Set(fs));
    emit();
    note("Extruded. Drag the picked faces to pull them further.");
  }
  function duplicate() {
    const fs = [...selFaces()];
    if (!fs.length) return note("Pick some faces (or whole shapes) to copy.");
    const verts = [...new Set(fs.flatMap(fi => M.F[fi].v))];
    if (!fits(verts.length, fs.length)) return;
    hist.save();
    const nu = new Map(verts.map(i => { M.V.push(M.V[i].slice()); return [i, M.V.length - 1]; }));
    const f0 = M.F.length;
    for (const fi of fs) M.F.push({ v: M.F[fi].v.map(i => nu.get(i)), c: M.F[fi].c });
    // the copy stays in the same spot and is picked, ready to drag
    if (mode === "f") sel = new Set(fs.map((_, k) => f0 + k)); else sel = new Set(nu.values());
    rebuild(); emit();
    note("Copied in the same spot. Drag it to move the copy.");
  }
  function subdivide() {
    let fs = [...selFaces()];
    const whole = !fs.length;   // nothing picked: cut up the whole model (and leave nothing picked)
    if (whole) fs = M.F.map((_, i) => i);
    if (!fs.length) return;
    if (!fits(fs.length * 3, fs.length * 3)) return;
    hist.save();
    const mids = new Map();
    const mid = (a, b) => {
      const k = a < b ? a + "," + b : b + "," + a;
      if (!mids.has(k)) { M.V.push(M.V[a].map((x, i) => (x + M.V[b][i]) / 2)); mids.set(k, M.V.length - 1); }
      return mids.get(k);
    };
    const made = [];
    for (const fi of fs) {
      const f = M.F[fi], c = f.c;
      if (f.v.length === 4) {
        const [a, b, cc, d] = f.v, ab = mid(a, b), bc = mid(b, cc), cd = mid(cc, d), da = mid(d, a);
        M.V.push(centroid(f.v)); const ce = M.V.length - 1;
        M.F[fi] = { v: [a, ab, ce, da], c };
        made.push(fi, M.F.push({ v: [ab, b, bc, ce], c }) - 1, M.F.push({ v: [ce, bc, cc, cd], c }) - 1, M.F.push({ v: [da, ce, cd, d], c }) - 1);
      } else {
        const [a, b, cc] = f.v, ab = mid(a, b), bc = mid(b, cc), ca = mid(cc, a);
        M.F[fi] = { v: [a, ab, ca], c };
        made.push(fi, M.F.push({ v: [ab, b, bc], c }) - 1, M.F.push({ v: [ca, bc, cc], c }) - 1, M.F.push({ v: [ab, bc, ca], c }) - 1);
      }
    }
    if (whole) sel = new Set(); else if (mode === "f") sel = new Set(made); else sel = new Set(made.flatMap(fi => M.F[fi].v));
    rebuild(); emit();
  }
  function relax() {
    const vs = sel.size ? [...selVerts()] : M.V.map((_, i) => i);
    if (!vs.length) return;
    hist.save();
    const nb = M.V.map(() => new Set());
    for (const f of M.F) f.v.forEach((a, k) => { const b = f.v[(k + 1) % f.v.length]; nb[a].add(b); nb[b].add(a); });
    const old = M.V.map(p => p.slice());
    for (const i of vs) {
      if (!nb[i].size) continue;
      const avg = [0, 0, 0]; for (const j of nb[i]) for (let k = 0; k < 3; k++) avg[k] += old[j][k] / nb[i].size;
      const keepX = mirror && Math.abs(old[i][0]) < 1e-3;
      M.V[i] = clampP(old[i].map((x, k) => x + (avg[k] - x) * 0.5));
      if (keepX) M.V[i][0] = 0;
    }
    rebuild(); emit();
  }
  function merge() {
    const vs = [...selVerts()];
    if (vs.length < 2) return note("Pick 2 or more points to join them.");
    hist.save();
    const keep = vs[0], c = centroid(vs), gone = new Set(vs.slice(1));
    M.V[keep] = c;
    M.F = M.F.map(f => {
      let v = f.v.map(i => (gone.has(i) ? keep : i));
      v = v.filter((x, k) => x !== v[(k + v.length - 1) % v.length]);   // drop repeats next to each other
      if (new Set(v).size < 3) return null;
      if (v.length === 4 && new Set(v).size === 3) v = [...new Set(v)];
      return { v, c: f.c };
    }).filter(Boolean);
    const map = removeOrphans();
    setMode("v", map.has(keep) ? new Set([map.get(keep)]) : new Set());
    emit();
  }
  function flip() {
    const fs = [...selFaces()];
    if (!fs.length) return note("Pick the faces to flip.");
    hist.save();
    for (const fi of fs) M.F[fi].v.reverse();
    rebuild(); emit();
  }
  function del() {
    if (!sel.size) return;
    hist.save();
    if (mode === "f") M.F = M.F.filter((_, i) => !sel.has(i));
    else M.F = M.F.filter(f => !f.v.some(i => sel.has(i)));
    removeOrphans();
    sel.clear(); rebuild(); emit();
  }
  function fillPicked() {
    const fs = [...selFaces()];
    if (!fs.length) return note("Pick some faces to paint.");
    const ci = colorIdx(color); if (ci < 0) return;
    hist.save();
    for (const fi of fs) M.F[fi].c = ci;
    rebuild(); emit();
  }
  function selectAll() {
    const n = mode === "v" ? M.V.length : M.F.length;
    sel = sel.size === n ? new Set() : new Set(Array.from({ length: n }, (_, i) => i));
    rebuild();
  }
  function setMode(m, s) {
    // switching keeps what you picked: faces -> their points, points -> faces with every corner picked
    if (s) sel = s; else if (m !== mode) sel = m === "v" ? selVerts() : selFaces();
    mode = m; rebuild(); ui();
  }

  // ---------- camera ----------
  const target = new THREE.Vector3(0, hat ? 2.35 / 0.6 + 0.25 : 1, 0);
  let yaw = 0.6, pitch = 0.35, dist = hat ? 4.2 : 9, goal = null;
  function frame() {
    if (!M.V.length) return;
    const { lo, hi } = meshBounds(M);
    target.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2).add(root.position);
    dist = Math.max(hat ? 2 : 3, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 1.8);
  }
  if (!hat && M.V.length) frame();
  const placeCamera = () => {
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target); camera.updateMatrixWorld();
  };

  // ---------- picking ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), tmp = new THREE.Vector3();
  const rect = () => canvas.getBoundingClientRect();
  const aim = e => { const r = rect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); };
  const screen = p => { const r = rect(); tmp.set(p[0], p[1], p[2]).add(root.position).project(camera); return [((tmp.x + 1) / 2) * r.width, ((1 - tmp.y) / 2) * r.height, tmp.z]; };
  const hitFace = e => { aim(e); const h = ray.intersectObject(solid, false)[0]; return h ? { fi: solid.geometry.userData.faceOf[h.faceIndex], d: h.distance } : null; };
  function hitPoint(e) {
    const r = rect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const near = [];
    M.V.forEach((p, i) => { const [x, y, z] = screen(p); if (z < 1) { const d = Math.hypot(x - mx, y - my); if (d < 12) near.push([d, i]); } });
    near.sort((a, b) => a[0] - b[0]);
    // points on top of each other (like where two shapes touch): prefer one that's already picked, so you can drag it
    if (near.length > 1) { const best = near[0][0]; near.sort((a, b) => (a[0] <= best + 3 && sel.has(a[1]) ? -1 : 0) - (b[0] <= best + 3 && sel.has(b[1]) ? -1 : 0) || a[0] - b[0]); }
    if (xray || !near.length) return near[0]?.[1] ?? -1;
    // skip points hidden behind the model
    const f = hitFace(e);
    for (const [, i] of near.slice(0, 6)) {
      const w = tmp.set(...M.V[i]).add(root.position);
      if (!f || camera.position.distanceTo(w) <= f.d + (hat ? 0.03 : 0.15)) return i;
    }
    return -1;
  }
  // which faces face the camera (for box-picking without X-ray)
  function facing() {
    return M.F.map(f => {
      const n = faceNormal(M, f), c = centroid(f.v);
      const to = tmp.copy(camera.position).sub(root.position).sub(new THREE.Vector3(...c));
      return n[0] * to.x + n[1] * to.y + n[2] * to.z > 0;
    });
  }
  function boxPick(x0, y0, x1, y1, add) {
    const inside = p => { const [x, y, z] = screen(p); return z < 1 && x >= x0 && x <= x1 && y >= y0 && y <= y1; };
    const front = xray ? null : facing();
    const s = add ? new Set(sel) : new Set();
    if (mode === "v") {
      const seen = xray ? null : new Set();
      if (seen) M.F.forEach((f, i) => { if (front[i]) f.v.forEach(v => seen.add(v)); });
      M.V.forEach((p, i) => { if ((!seen || seen.has(i)) && inside(p)) s.add(i); });
    } else M.F.forEach((f, i) => { if ((!front || front[i]) && f.v.every(v => inside(M.V[v]))) s.add(i); });
    sel = s; rebuild();
  }

  // ---------- dragging ----------
  let drag = null;   // { kind: "orbit" | "pan" | "box" | "edit" | "paint", ... }
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("mousedown", e => { if (e.button === 1) e.preventDefault(); });
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId); goal = null;
    const base = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
    if (e.button === 2 || (e.button === 0 && e.altKey)) return void (drag = { ...base, kind: "orbit" });
    if (e.button === 1) return void (drag = { ...base, kind: "pan" });
    if (e.button !== 0) return;
    if (tool === "paint") {
      const ci = colorIdx(color); if (ci < 0) return;
      hist.save(); drag = { ...base, kind: "paint", ci, part: partners() }; paintAt(e); return;
    }
    const hit = mode === "v" ? hitPoint(e) : (hitFace(e)?.fi ?? -1);
    if (hit < 0) return void (drag = { ...base, kind: e.pointerType === "touch" ? "orbit" : "box", add: e.shiftKey });
    if (e.shiftKey) { sel.has(hit) ? sel.delete(hit) : sel.add(hit); rebuild(); return void (drag = { ...base, kind: "none" }); }
    if (!sel.has(hit)) { sel = new Set([hit]); rebuild(); }
    drag = { ...base, kind: "edit" };
  });
  canvas.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 3) drag.moved = true;
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.kind === "orbit") { yaw -= dx * 0.01; pitch = Math.max(-1.45, Math.min(1.45, pitch + dy * 0.008)); }
    else if (drag.kind === "pan") {
      const k = dist * 0.0016, m = camera.matrixWorld.elements;
      target.addScaledVector(new THREE.Vector3(m[0], m[1], m[2]), -dx * k).addScaledVector(new THREE.Vector3(m[4], m[5], m[6]), dy * k);
    } else if (drag.kind === "box" && drag.moved) {
      const r = rect(), x0 = Math.min(drag.sx, e.clientX) - r.left, y0 = Math.min(drag.sy, e.clientY) - r.top;
      Object.assign(boxEl.style, { left: x0 + "px", top: y0 + "px", width: Math.abs(e.clientX - drag.sx) + "px", height: Math.abs(e.clientY - drag.sy) + "px" });
      boxEl.hidden = false;
    } else if (drag.kind === "paint") paintAt(e);
    else if (drag.kind === "edit" && drag.moved) editMove(e);
  });
  const end = e => {
    if (!drag) return;
    const d = drag; drag = null; boxEl.hidden = true;
    if (d.kind === "box") {
      if (d.moved) { const r = rect(); boxPick(Math.min(d.sx, e.clientX) - r.left, Math.min(d.sy, e.clientY) - r.top, Math.max(d.sx, e.clientX) - r.left, Math.max(d.sy, e.clientY) - r.top, d.add); }
      else if (!d.add) { sel.clear(); rebuild(); }
    }
    if (d.kind === "paint") emit();
    if (d.kind === "edit" && d.edit) emit();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("wheel", e => { e.preventDefault(); dist = Math.max(hat ? 1.2 : 1.5, Math.min(hat ? 12 : 80, dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });

  function paintAt(e) {
    const h = hitFace(e);
    if (!h) return;
    const f = M.F[h.fi];
    if (f.c === drag.ci && !mirror) return;
    f.c = drag.ci;
    if (mirror) {
      // paint the face on the other side too (the one whose corners are this face's corners, mirrored)
      const ps = f.v.map(drag.part);
      if (ps.every(p => p >= 0)) { const want = new Set(ps); const o = M.F.find(g => g.v.length === ps.length && g.v.every(v => want.has(v))); if (o) o.c = drag.ci; }
    }
    rebuild();
  }

  const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  function editMove(e) {
    const d = drag;
    if (!d.edit) {
      // first movement: remember where everything started
      hist.save();
      const vs = [...selVerts()], part = mirror ? partners() : () => -1;
      const pv = new THREE.Vector3(...centroid(vs)).add(root.position);
      const n = camera.getWorldDirection(new THREE.Vector3());
      d.edit = {
        vs, orig: new Map(vs.map(i => [i, M.V[i].slice()])), mir: new Map(vs.map(i => [i, part(i)]).filter(([, j]) => j >= 0 && !vs.includes(j))),
        pivot: pv, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, pv), view: n,
        start: null, x0: d.sx, y0: d.sy,
      };
      aim({ clientX: d.sx, clientY: d.sy });
      d.edit.start = ray.ray.intersectPlane(d.edit.plane, new THREE.Vector3());
    }
    const E = d.edit, total = e.clientX - E.x0, totalY = e.clientY - E.y0;
    const pivotL = E.pivot.clone().sub(root.position);
    let fn;
    if (tool === "move") {
      aim(e);
      const now = ray.ray.intersectPlane(E.plane, new THREE.Vector3());
      if (!now || !E.start) return;
      let delta = now.sub(E.start);
      if (lock) {
        // only along one axis: how far the mouse moved along that axis, as it looks on screen
        const a = AX[lock], s0 = screen([0, 0, 0]), s1 = screen([a.x, a.y, a.z]);
        let ax = s1[0] - s0[0], ay = s1[1] - s0[1];
        const l2 = ax * ax + ay * ay;
        let amt = l2 > 4 ? (total * ax + totalY * ay) / l2 : delta.dot(a);
        if (l2 <= 4) amt = delta.dot(a);   // looking straight down the axis: use the plane instead
        delta = a.clone().multiplyScalar(amt);
      }
      if (snap) delta.set(snapV(delta.x), snapV(delta.y), snapV(delta.z));
      fn = p => [p[0] + delta.x, p[1] + delta.y, p[2] + delta.z];
    } else if (tool === "scale") {
      let k = Math.exp((total - totalY) / 160);
      if (snap) k = Math.max(0.1, Math.round(k * 10) / 10);
      const s = lock ? [lock === "x" ? k : 1, lock === "y" ? k : 1, lock === "z" ? k : 1] : [k, k, k];
      fn = p => [pivotL.x + (p[0] - pivotL.x) * s[0], pivotL.y + (p[1] - pivotL.y) * s[1], pivotL.z + (p[2] - pivotL.z) * s[2]];
    } else {
      let ang = total * 0.012;
      if (snap) ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);   // 15 degree steps
      const q = new THREE.Quaternion().setFromAxisAngle(lock ? AX[lock] : E.view.clone().negate(), ang);
      fn = p => { const v = new THREE.Vector3(p[0] - pivotL.x, p[1] - pivotL.y, p[2] - pivotL.z).applyQuaternion(q); return [v.x + pivotL.x, v.y + pivotL.y, v.z + pivotL.z]; };
    }
    for (const i of E.vs) {
      const o = E.orig.get(i), p = clampP(fn(o));
      if (mirror && Math.abs(o[0]) < 1e-3) p[0] = 0;     // points on the middle line stay on it
      M.V[i] = p;
    }
    for (const [i, j] of E.mir) M.V[j] = [-M.V[i][0], M.V[i][1], M.V[i][2]];
    rebuild();
  }

  // ---------- buttons & keys ----------
  function ui() {
    el.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
    el.querySelectorAll("[data-tool]").forEach(b => b.classList.toggle("active", b.dataset.tool === tool));
    el.querySelectorAll("[data-lock]").forEach(b => b.classList.toggle("active", b.dataset.lock === lock));
    const opt = { mirror, snap, smooth: M.smooth, xray, wire };
    el.querySelectorAll("[data-opt]").forEach(b => b.classList.toggle("active", !!opt[b.dataset.opt]));
    canvas.style.cursor = tool === "paint" ? "cell" : "default";
  }
  const setTool = t => { tool = t; ui(); };
  const toggleLock = a => { lock = lock === a ? null : a; ui(); };
  const toggle = k => {
    if (k === "mirror") mirror = !mirror;
    if (k === "snap") snap = !snap;
    if (k === "xray") xray = !xray;
    if (k === "wire") wire = !wire;
    if (k === "smooth") { hist.save(); M.smooth = !M.smooth; emit(); }
    rebuild(); ui();
  };
  const doUndo = () => { if (hist.undo()) emit(); }, doRedo = () => { if (hist.redo()) emit(); };
  const ACT = {
    all: selectAll, extrude, dup: duplicate, sub: subdivide, relax, merge, flip, del, fill: fillPicked, undo: doUndo, redo: doRedo,
    clear: () => { if (!M.F.length || !confirm("Delete the whole mesh?")) return; hist.save(); M = empty(); sel.clear(); rebuild(); emit(); },
  };
  el.querySelectorAll("[data-mode]").forEach(b => (b.onclick = () => setMode(b.dataset.mode)));
  el.querySelectorAll("[data-tool]").forEach(b => (b.onclick = () => setTool(b.dataset.tool)));
  el.querySelectorAll("[data-lock]").forEach(b => (b.onclick = () => toggleLock(b.dataset.lock)));
  el.querySelectorAll("[data-opt]").forEach(b => (b.onclick = () => toggle(b.dataset.opt)));
  el.querySelectorAll("[data-act]").forEach(b => (b.onclick = () => ACT[b.dataset.act]()));
  el.querySelectorAll("[data-add]").forEach(b => (b.onclick = () => addShape(b.dataset.add)));
  el.querySelectorAll("[data-view]").forEach(b => (b.onclick = () => { if (b.dataset.view === "frame") frame(); else goal = VIEWS[b.dataset.view]; }));

  const KEYS = {
    1: () => setMode("v"), 2: () => setMode("f"), g: () => setTool("move"), s: () => setTool("scale"), r: () => setTool("rotate"), p: () => setTool("paint"),
    x: () => toggleLock("x"), y: () => toggleLock("y"), z: () => toggleLock("z"), e: extrude, j: merge, m: () => toggle("mirror"), n: () => toggle("snap"),
    a: selectAll, f: frame, delete: del, backspace: del, escape: () => { sel.clear(); rebuild(); },
    "ctrl+d": duplicate, "ctrl+z": doUndo, "ctrl+y": doRedo, "ctrl+shift+z": doRedo, "ctrl+a": selectAll,
  };
  // listen first (capture), so Studio's own shortcuts (Delete, Ctrl+Z...) don't also fire while you're in here
  const onKey = e => {
    if (!el.isConnected) return removeEventListener("keydown", onKey, true);
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (!opts.overlay && !el.contains(document.activeElement) && document.activeElement !== document.body) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = (ctrl ? "ctrl+" : "") + (ctrl && e.shiftKey ? "shift+" : "") + e.key.toLowerCase();
    const f = KEYS[k];
    if (opts.overlay) e.stopPropagation();
    if (f) { e.preventDefault(); f(e); }
  };
  addEventListener("keydown", onKey, true);

  rebuild(); ui();
  if (!M.F.length) note(hat ? "Start with a shape: press one of the Add buttons. It appears on your head." : "Start with a shape: press one of the Add buttons.");

  let alive = true;
  const loop = () => {
    if (!alive) return;
    requestAnimationFrame(loop);
    if (goal) {
      let d = goal[0] - yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      yaw += d * 0.2; pitch += (goal[1] - pitch) * 0.2;
      if (Math.abs(d) < 0.002 && Math.abs(goal[1] - pitch) < 0.002) goal = null;
    }
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    placeCamera();
    renderer.render(scene, camera);
  };
  loop();
  return (el.__me = {
    getMesh: () => (M.F.length ? (compact(), clone(M)) : null),
    destroy() { alive = false; removeEventListener("keydown", onKey, true); closeColorWheel(); renderer.dispose(); },
    // for testing
    _debug: { get M() { return M; }, get sel() { return sel; }, get mode() { return mode; }, setSel: s => { sel = new Set(s); rebuild(); }, setMode, ACT, addShape, setTool, toggleLock, toggle, camera, canvas, root, rebuild },
  });
}

/**
 * Studio's full-screen Mesh editor. onSave(mesh) gets the finished mesh (editing format).
 * Returns a Promise of the editor (for tests).
 */
export function openMeshEditor({ mesh, name = "Mesh", onSave, limit, note = "Your changes are saved into this game when you press Save." }) {
  const wrap = document.createElement("div");
  wrap.className = "me-overlay";
  wrap.innerHTML = `<div class="me-top"><b>Mesh art: ${String(name).replace(/[&<>"]/g, "")}</b><span class="muted">${note}</span>
    <button class="st-btn" data-me="cancel">Cancel</button><button class="st-btn st-pub" data-me="save">Save mesh</button></div><div class="me-host"></div>`;
  document.body.appendChild(wrap);
  let changed = false;
  const p = meshEditor(wrap.querySelector(".me-host"), { mesh, limit, overlay: true, onChange: () => (changed = true) });
  const close = ed => { ed?.destroy(); wrap.remove(); };
  p.then(ed => {
    wrap.querySelector('[data-me="cancel"]').onclick = () => { if (changed && !confirm("Close without saving your mesh changes?")) return; close(ed); };
    wrap.querySelector('[data-me="save"]').onclick = () => {
      const m = ed.getMesh();
      if (!m) return alert("The mesh is empty. Add a shape first (or press Cancel).");
      close(ed); onSave?.(m);
    };
  }).catch(e => { console.error(e); wrap.querySelector(".me-host").textContent = "3D needs WebGL, which this browser doesn't support."; });
  return p;
}

// Body Paint editor: a 3D model of your avatar that you spin around and paint on.
// How it works:
//   - Every side of every body part is a small pixel grid (see PAINT_PARTS in assets.js).
//   - Each grid is drawn into its own canvas, and that canvas is the texture on that side of the box.
//   - When you click, a "raycast" shoots a line from the camera through the mouse. three.js tells us which
//     box it hit, which side (materialIndex) and where on that side (uv: 0-1 across, 0-1 up).
//     uv times the grid size = the pixel you clicked. We change it and draw just that pixel into the canvas.
// Why it's fast (v3.27):
//   - It only draws a new frame when something changed (the camera moved, you painted...). Before, it drew
//     60 frames a second even when you weren't doing anything.
//   - Mouse moves are saved and handled once per frame, not once per event (a mouse can send 2-4 per frame).
//   - Painting a pixel draws only that pixel into its side's canvas, and each changed canvas is sent to the
//     graphics card once per frame. (Sides with clothes or the face on top are redrawn whole, once per frame.)
//   - The brush outline is a little 3D square floating on the body, so moving the mouse doesn't redraw anything.
import { PAINT_PARTS, SIDES, SIDE_LABEL, MAX_COLORS, PAINT_RES, DEFAULT_RES, partRes, sideSize as baseSize, resampleCells, packColors } from "./assets.js";
import { drawSide, paintCells, invisFill, scaleOf, MIRROR_PART, MIRROR_SIDE, PARTS, PART_COLOR } from "./bodypaint.js";
import { palette, closeColorWheel } from "./colorwheel.js";
import { history } from "./editors.js";

const TOOLS = [["paint", "Paint", "B"], ["erase", "Erase", "E"], ["invis", "Invisible", "X"], ["fill", "Fill", "G"], ["part", "Fill part", "F"], ["swap", "Swap color", "R"], ["pick", "Eyedropper", "I"], ["spin", "Spin", "S"]];
const SIZES = [1, 2, 3, 5];
const VIEWS = { front: [0, 0.15], back: [Math.PI, 0.15], left: [Math.PI / 2, 0.15], right: [-Math.PI / 2, 0.15], top: [0.001, 1.3], under: [0.001, -1.1] };
const FOCUS = { head: 2.05, torso: 1.35, rarm: 1.3, larm: 1.3, rleg: 0.5, lleg: 0.5 };
const BRUSHY = new Set(["paint", "erase", "invis"]);

export async function paintEditor(el, art, avatar, onChange) {
  el.innerHTML = `<div class="pt-wrap"><canvas class="pt-canvas"></canvas>
      <div class="vx-views">${Object.keys(VIEWS).map(v => `<button data-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}</div>
      <div class="pt-where"></div>
      <div class="vx-hint">Drag on the body to paint · Shift-click draws a line · Drag the background (or right-drag) to spin · Middle-drag moves · Scroll zooms</div></div>
    <div class="px-tools">${TOOLS.map(([k, l, key]) => `<button class="tab" data-pt="${k}" title="${l} (${key})">${l}</button>`).join("")}</div>
    <div class="px-tools">
      <span class="pt-label">Brush</span>${SIZES.map(n => `<button class="tab" data-size="${n}" title="Brush size ${n} ([ and ] change it)">${n}</button>`).join("")}
      <button class="tab" data-pa="mirror" title="Mirror: paint both sides of the body at once (M)">Mirror</button>
      <button class="tab" data-pa="grid" title="Show lines between the pixels (H)">Grid</button>
      <button class="tab" data-pa="undo" title="Undo (Ctrl+Z)">Undo</button><button class="tab" data-pa="redo" title="Redo (Ctrl+Y)">Redo</button>
      <label class="pt-check"><input type="checkbox" data-pa="clothes" checked> Show face, shirt &amp; hat</label>
    </div>
    <div class="px-tools pt-res">
      <span class="pt-label">Pixel detail for</span>
      <select class="mk-select pt-res-part" data-res-part aria-label="Which body part">
        <option value="all">Whole body</option>${Object.entries(PAINT_PARTS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join("")}</select>
      <span class="pt-res-end">Chunky</span><input type="range" min="0" max="${PAINT_RES.length - 1}" step="1" data-res aria-label="Pixel detail"><span class="pt-res-end">Fine</span>
      <span class="pt-res-now"></span>
      <button class="tab" data-pa="resetres" title="Back to normal detail">Reset to default</button>
    </div>
    <div class="pt-parts"></div>
    <div class="ed-note" hidden></div>
    <div class="ed-pal"></div>
    <p class="ed-hint">The eye buttons make a whole body part invisible, and the checkered swatch / Invisible tool makes single pixels see-through.
      Some games (like Blitz Arena) turn invisibility off, and there you show your normal colors instead.
      Swap color changes every pixel of the color you click into your color. Alt-click picks up a color with any tool.
      Pixel detail changes how big the pixels are, for the whole body or one part (click a part's name to pick it). Lower squashes your paint; Ctrl+Z brings it back.
      Keys: B paint · E erase · X invisible · G fill · F fill part · R swap · I eyedropper · M mirror · H grid · [ ] brush size · 1-6 views · Ctrl+Z undo</p>`;
  const THREE = await import("three");
  const { buildAvatar } = await import("./avatar3d.js");

  // ---- the paint itself: data[part][side] = list of colors ----
  const base = { ...avatar };
  delete base.skin;
  let data = {}, hide = { ...(art?.hide || {}) }, resTarget = "all";
  // every body part has its own pixel detail
  let res = Object.fromEntries(PARTS.map(p => [p, partRes(art, p)]));
  const sideSize = (part, side) => baseSize(part, side, res[part]); // sizes at that part's detail
  const withSkin = art ? { ...base, skin: { id: "x", art } } : base;
  for (const part of PARTS) {
    data[part] = {};
    for (const side of SIDES) {
      const [w, h] = sideSize(part, side);
      data[part][side] = (art && paintCells(withSkin, part, side)) || new Array(w * h).fill(".");
    }
  }
  const allCells = () => PARTS.flatMap(p => SIDES.flatMap(s => data[p][s]));
  const toArt = () => {
    const p = {}, all = [];
    // pack every side with one shared palette
    for (const part of PARTS) for (const side of SIDES) all.push(...data[part][side]);
    const { pal, chars } = packColors(all);
    let at = 0, any = false;
    for (const part of PARTS) for (const side of SIDES) {
      const n = data[part][side].length, s = chars.slice(at, at + n);
      at += n;
      if (/[^.]/.test(s)) { (p[part] = p[part] || {})[side] = s; any = true; }
    }
    const h = {};
    for (const part of PARTS) if (hide[part]) { h[part] = 1; any = true; }
    if (!any) return null;
    const out = { style: "paint", pal, p };
    const pr = {};
    for (const part of PARTS) if (res[part] !== DEFAULT_RES) pr[part] = res[part];
    if (Object.keys(pr).length) out.pr = pr;
    if (Object.keys(h).length) out.hide = h;
    return out;
  };

  // ---- 3D scene ----
  const canvas = el.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1c1e26);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.7));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(3, 6, 4); scene.add(sun);
  const back = new THREE.DirectionalLight(0xffffff, 0.7); back.position.set(-3, 2, -4); scene.add(back);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100);
  let dirty = true;                    // draw a new frame?
  const need = () => { dirty = true; };

  let color = "#ef4444", tool = "paint", size = 1, mirror = false, showClothes = true, grid = false;
  let model = null, meshes = {};
  const look = () => (showClothes ? base : { head: base.head, torso: base.torso, arms: base.arms, legs: base.legs });
  const drawOpts = (part, side) => ({ cells: data[part][side], res: res[part], noClothes: !showClothes, editor: true });
  const rebuild = () => {
    if (model) scene.remove(model);
    model = buildAvatar(THREE, look(), { editor: { draw: (p, s) => drawOpts(p, s) }, showHidden: true });
    meshes = model.userData.meshes;
    scene.add(model);
    model.updateMatrixWorld(true);
    maps.clear();
    ghostHidden(); drawGrid(); need();
  };
  // hidden parts stay in the editor but turn see-through so you can still paint them or switch them back on
  const ghostHidden = () => {
    for (const part of PARTS) for (const m of meshes[part].material) { m.opacity = hide[part] ? 0.22 : 1; m.depthWrite = !hide[part]; }
    need();
  };

  // ---- drawing into the side pictures (batched: at most once per side per frame) ----
  const full = new Set(), cellsTo = new Map();   // sides to redraw whole / just some pixels
  const sideKey = (part, side) => part + ":" + side;
  // sides with something drawn over the paint (shirt, sleeves, the face) have to be redrawn whole
  const layered = (part, side) => (part === "head" && side === "f") || (showClothes && base.shirt && (part === "torso" || ((part === "rarm" || part === "larm") && base.shirt.sleeves && base.shirt.sleeves !== "none")));
  const redraw = (part, side) => { full.add(sideKey(part, side)); need(); };
  const touch = (part, side, i) => {
    const k = sideKey(part, side);
    if (layered(part, side)) full.add(k);
    else (cellsTo.get(k) || cellsTo.set(k, new Set()).get(k)).add(i);
    need();
  };
  function flush() {
    for (const k of full) {
      const [part, side] = k.split(":"), m = meshes[part].material[SIDES.indexOf(side)];
      drawSide(m.userData.canvas, look(), part, side, drawOpts(part, side));
      m.map.needsUpdate = true;
      cellsTo.delete(k);
    }
    for (const [k, set] of cellsTo) {
      const [part, side] = k.split(":"), m = meshes[part].material[SIDES.indexOf(side)];
      const x = m.userData.canvas.getContext("2d"), [w, h] = sideSize(part, side), s = scaleOf(part, res[part]), cells = data[part][side];
      for (const i of set) {
        const cx = (i % w) * s, cy = Math.floor(i / w) * s, c = cells[i];
        x.clearRect(cx, cy, s, s);
        x.fillStyle = c === "." ? look()[PART_COLOR[part]] : c === "~" ? invisFill(x) : c;
        x.fillRect(cx, cy, s, s);
      }
      m.map.needsUpdate = true;
    }
    full.clear(); cellsTo.clear();
  }
  const redrawAll = () => { for (const part of PARTS) for (const side of SIDES) redraw(part, side); ghostHidden(); };
  const maps = new Map();

  // ---- picking a pixel with the mouse ----
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const pixelAt = e => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(Object.values(meshes), false)[0];
    if (!hit) return null;
    const part = hit.object.userData.part, side = SIDES[hit.face.materialIndex], [w, h] = sideSize(part, side);
    const x = Math.min(w - 1, Math.floor(hit.uv.x * w)), y = Math.min(h - 1, Math.floor((1 - hit.uv.y) * h));
    return { part, side, x, y };
  };
  // where a pixel lands on the other side of the body (the other part may have a different detail)
  const mirrorOf = q => {
    const mp = MIRROR_PART[q.part], ms = MIRROR_SIDE[q.side], [w, h] = sideSize(q.part, q.side), [mw, mh] = sideSize(mp, ms);
    return { part: mp, side: ms, x: Math.floor(((w - 1 - q.x + 0.5) * mw) / w), y: Math.floor(((q.y + 0.5) * mh) / h) };
  };
  // the pixels a brush covers, plus their mirror images on the other side of the body
  const brushBox = p => { const [w, h] = sideSize(p.part, p.side), o = Math.floor((size - 1) / 2); return { x0: Math.max(0, p.x - o), y0: Math.max(0, p.y - o), x1: Math.min(w, p.x - o + size), y1: Math.min(h, p.y - o + size) }; };
  const brush = p => {
    const out = [], b = brushBox(p);
    for (let y = b.y0; y < b.y1; y++) for (let x = b.x0; x < b.x1; x++) out.push({ part: p.part, side: p.side, x, y });
    if (mirror) for (const q of [...out]) out.push(mirrorOf(q));
    return out;
  };
  const value = () => (tool === "erase" ? "." : tool === "invis" ? "~" : color);
  const setCell = (part, side, i, v) => { if (data[part][side][i] !== v) { data[part][side][i] = v; touch(part, side, i); return true; } return false; };
  const apply = p => {
    if (tool === "fill") {
      const targets = [p];
      if (mirror) targets.push(mirrorOf(p));
      for (const t of targets) {
        const cells = data[t.part][t.side], [w, h] = sideSize(t.part, t.side), from = cells[t.y * w + t.x], to = color;
        if (from === to) continue;
        const stack = [t.y * w + t.x];
        while (stack.length) {
          const i = stack.pop();
          if (cells[i] !== from) continue;
          cells[i] = to;
          const c = i % w, r = Math.floor(i / w);
          if (c > 0) stack.push(i - 1); if (c < w - 1) stack.push(i + 1);
          if (r > 0) stack.push(i - w); if (r < h - 1) stack.push(i + w);
        }
        redraw(t.part, t.side);
      }
      return;
    }
    if (tool === "part") {
      for (const part of new Set([p.part, mirror ? MIRROR_PART[p.part] : p.part])) for (const side of SIDES) { data[part][side].fill(color); redraw(part, side); }
      return;
    }
    if (tool === "swap") {
      // every pixel of the clicked color, all over the body, becomes your color
      const [w] = sideSize(p.part, p.side), from = data[p.part][p.side][p.y * w + p.x];
      if (from === color) return;
      for (const part of PARTS) for (const side of SIDES) {
        const cells = data[part][side];
        let any = false;
        for (let i = 0; i < cells.length; i++) if (cells[i] === from) { cells[i] = color; any = true; }
        if (any) redraw(part, side);
      }
      return;
    }
    const v = value();
    for (const q of brush(p)) { const [w] = sideSize(q.part, q.side); setCell(q.part, q.side, q.y * w + q.x, v); }
  };
  // a straight line of brush dabs from a to b (on the same side)
  const line = (a, b) => {
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    for (let s = 1; s <= steps; s++) apply({ ...b, x: Math.round(a.x + ((b.x - a.x) * s) / steps), y: Math.round(a.y + ((b.y - a.y) * s) / steps) });
    if (!steps) apply(b);
  };
  const hist = history(() => JSON.stringify({ data, hide, res }), s => {
    const old = JSON.stringify(res);
    ({ data, hide, res } = JSON.parse(s));
    if (JSON.stringify(res) !== old) { rebuild(); showRes(); }
  });
  // changing the detail resizes every side's pixel grid (and rebuilds the model, because the pictures change size)
  // (it changes the picked part, or every part when "Whole body" is picked)
  const targets = () => (resTarget === "all" ? PARTS : [resTarget]);
  const setRes = r => {
    const parts = targets().filter(part => res[part] !== r);
    if (!parts.length) return;
    hist.save();
    for (const part of parts) {
      for (const side of SIDES) {
        const [w1, h1] = sideSize(part, side), [w2, h2] = baseSize(part, side, r);
        data[part][side] = resampleCells(data[part][side], w1, h1, w2, h2);
      }
      res[part] = r;
    }
    setCursor(null);
    rebuild(); showRes(); emit();
  };
  const showRes = () => {
    const list = targets().map(p => res[p]), same = list.every(r => r === list[0]);
    el.querySelector("[data-res-part]").value = resTarget;
    el.querySelector("[data-res]").value = PAINT_RES.indexOf(same ? list[0] : DEFAULT_RES);
    let label;
    if (!same) label = "mixed";
    else if (resTarget === "all" || resTarget === "head") { const [hw] = sideSize("head", "f"); label = `head = ${hw} x ${hw}`; }
    else { const [w, h] = sideSize(resTarget, "f"); label = `front = ${w} x ${h}`; }
    el.querySelector(".pt-res-now").textContent = label;
    el.querySelector('[data-pa="resetres"]').disabled = list.every(r => r === DEFAULT_RES);
  };
  // after a stroke: tell the page (2D preview, saving...). Not during the stroke, that would be slow.
  const emit = () => { pal.used(allCells()); drawParts(); onChange(toArt()); };
  const showWhere = p => { el.querySelector(".pt-where").textContent = p ? `${PAINT_PARTS[p.part].label} · ${SIDE_LABEL[p.side]}` : ""; };

  // ---- the brush cursor: squares floating just off the body ----
  // For each side of each box, work out how a spot on its picture (u, v) maps to a 3D point on the box.
  // A box side is flat, so this is "corner + u * across + v * up" (we read it off one of its two triangles).
  function sideMap(part, side) {
    const k = sideKey(part, side);
    if (maps.has(k)) return maps.get(k);
    const mesh = meshes[part], g = mesh.geometry, mi = SIDES.indexOf(side), grp = g.groups[mi], idx = g.index.array;
    const P = i => new THREE.Vector3().fromBufferAttribute(g.attributes.position, i), U = i => new THREE.Vector2().fromBufferAttribute(g.attributes.uv, i);
    const [a, b, c] = [idx[grp.start], idx[grp.start + 1], idx[grp.start + 2]];
    const pa = P(a), ua = U(a), e1 = P(b).sub(pa), e2 = P(c).sub(pa), d1 = U(b).sub(ua), d2 = U(c).sub(ua);
    const det = d1.x * d2.y - d2.x * d1.y;
    const du = e1.clone().multiplyScalar(d2.y).addScaledVector(e2, -d1.y).divideScalar(det);
    const dv = e2.clone().multiplyScalar(d1.x).addScaledVector(e1, -d2.x).divideScalar(det);
    const n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, a).multiplyScalar(0.006);
    const m = { pa, ua, du, dv, n, mesh };
    maps.set(k, m);
    return m;
  }
  // the pixel grid: thin 3D lines on every side (sharp at any zoom, unlike lines drawn into the pictures)
  const gridObj = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22 }));
  scene.add(gridObj);
  function drawGrid() {
    gridObj.geometry.dispose();
    const pts = [];
    if (grid) for (const part of PARTS) for (const side of SIDES) {
      const m = sideMap(part, side), [w, h] = sideSize(part, side);
      const at = (u, v) => m.pa.clone().addScaledVector(m.du, u - m.ua.x).addScaledVector(m.dv, v - m.ua.y).addScaledVector(m.n, 0.5).applyMatrix4(m.mesh.matrixWorld);
      for (let i = 1; i < w; i++) { const a = at(i / w, 0), b = at(i / w, 1); pts.push(a.x, a.y, a.z, b.x, b.y, b.z); }
      for (let j = 1; j < h; j++) { const a = at(0, j / h), b = at(1, j / h); pts.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    }
    gridObj.geometry = new THREE.BufferGeometry();
    gridObj.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    need();
  }
  const cursorFill = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthTest: false, side: THREE.DoubleSide }));
  const cursorLine = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false }));
  cursorFill.renderOrder = cursorLine.renderOrder = 10;
  scene.add(cursorFill, cursorLine);
  let cursor = null;
  function setCursor(p) {
    const same = cursor && p && cursor.part === p.part && cursor.side === p.side && cursor.x === p.x && cursor.y === p.y;
    if (same || (!cursor && !p)) return;
    cursor = p;
    showWhere(p);
    const fp = [], lp = [];
    if (p && tool !== "spin" && tool !== "part") {
      const boxes = [];
      if (BRUSHY.has(tool)) { boxes.push({ ...brushBox(p), part: p.part, side: p.side }); if (mirror) { const q = mirrorOf(p); boxes.push({ ...brushBox(q), part: q.part, side: q.side }); } }
      else boxes.push({ x0: p.x, y0: p.y, x1: p.x + 1, y1: p.y + 1, part: p.part, side: p.side });
      for (const b of boxes) {
        const m = sideMap(b.part, b.side), [w, h] = sideSize(b.part, b.side);
        const at = (x, y) => m.pa.clone().addScaledVector(m.du, x / w - m.ua.x).addScaledVector(m.dv, 1 - y / h - m.ua.y).add(m.n).applyMatrix4(m.mesh.matrixWorld);
        const c = [at(b.x0, b.y0), at(b.x1, b.y0), at(b.x1, b.y1), at(b.x0, b.y1)];
        for (const i of [0, 1, 2, 0, 2, 3]) fp.push(c[i].x, c[i].y, c[i].z);
        for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) lp.push(c[i].x, c[i].y, c[i].z, c[j].x, c[j].y, c[j].z);
      }
    }
    cursorFill.geometry.dispose(); cursorLine.geometry.dispose();
    cursorFill.geometry = new THREE.BufferGeometry(); cursorFill.geometry.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3));
    cursorLine.geometry = new THREE.BufferGeometry(); cursorLine.geometry.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
    cursorFill.material.color.set(tool === "erase" ? look()[PART_COLOR[p?.part || "torso"]] : tool === "invis" ? "#ff50dc" : color[0] === "#" ? color : "#ffffff");
    cursorFill.material.opacity = tool === "pick" || tool === "fill" || tool === "swap" ? 0.15 : 0.45;
    need();
  }

  // ---- mouse / touch ----
  // moves are remembered and handled once per frame (in the loop below)
  let yaw = 0.35, pitch = 0.15, dist = 5.4, goal = null, stroke = null, drag = null, alive = true, lastDab = null, moveEv = null;
  const target = new THREE.Vector3(0, 1.3, 0);
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("mousedown", e => { if (e.button === 1) e.preventDefault(); });
  const tooManyColors = () => color[0] === "#" && !allCells().includes(color) && new Set(allCells().filter(c => c[0] === "#")).size >= MAX_COLORS;
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    goal = null; focusTy = null;
    if (e.button === 1) { drag = { kind: "pan", x: e.clientX, y: e.clientY }; return; }
    const p = e.button === 0 && tool !== "spin" ? pixelAt(e) : null;
    if (!p) { drag = { kind: "spin", x: e.clientX, y: e.clientY }; return; }
    // Alt-click (or the Eyedropper) picks up a color
    if (tool === "pick" || e.altKey) {
      const [w] = sideSize(p.part, p.side), c = data[p.part][p.side][p.y * w + p.x];
      if (c[0] === "#") { color = c; if (tool === "pick") tool = "paint"; ui(); }
      return;
    }
    if ((tool === "paint" || tool === "fill" || tool === "part" || tool === "swap") && tooManyColors()) {
      const n = el.querySelector(".ed-note");
      n.textContent = `Body paint can use up to ${MAX_COLORS} different colors. Pick one you already used.`; n.hidden = false;
      clearTimeout(n._t); n._t = setTimeout(() => (n.hidden = true), 3500);
      return;
    }
    hist.save();
    stroke = { last: p };
    // Shift-click: a straight line from the last place you painted (on the same side)
    if (e.shiftKey && BRUSHY.has(tool) && lastDab && lastDab.part === p.part && lastDab.side === p.side) line(lastDab, p);
    else apply(p);
    lastDab = p;
  });
  canvas.addEventListener("pointermove", e => { moveEv = e; });
  function handleMove(e) {
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      if (drag.kind === "spin") { yaw -= dx * 0.01; pitch = Math.max(-1.2, Math.min(1.35, pitch + dy * 0.008)); }
      else {
        const k = dist * 0.0018, m = camera.matrixWorld.elements;
        target.addScaledVector(new THREE.Vector3(m[0], m[1], m[2]), -dx * k).addScaledVector(new THREE.Vector3(m[4], m[5], m[6]), dy * k);
        target.y = Math.max(-0.5, Math.min(3, target.y));
      }
      need();
      return;
    }
    const p = pixelAt(e);
    if (stroke) {
      if (!p || !BRUSHY.has(tool)) return;
      const l = stroke.last;
      if (p.part === l.part && p.side === l.side && p.x === l.x && p.y === l.y) return;
      // fill in the gap if the mouse jumped more than one pixel on the same side
      if (l.part === p.part && l.side === p.side) line(l, p); else apply(p);
      stroke.last = lastDab = p;
    }
    setCursor(p);
  }
  const up = e => {
    if (moveEv) { handleMove(moveEv); moveEv = null; }
    if (stroke) { stroke = null; flush(); emit(); }
    drag = null;
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => { if (!stroke) { moveEv = null; setCursor(null); } });
  canvas.addEventListener("wheel", e => { e.preventDefault(); dist = Math.max(1.4, Math.min(9, dist * (e.deltaY > 0 ? 1.1 : 0.9))); need(); }, { passive: false });

  // ---- buttons ----
  const pal = palette(el.querySelector(".ed-pal"), { color, invisible: true, onPick: c => {
    if (c === "~") tool = "invis";
    else { color = c; if (tool === "erase" || tool === "invis" || tool === "pick" || tool === "spin") tool = "paint"; }
    ui();
  } });
  const ui = () => {
    el.querySelectorAll("[data-pt]").forEach(b => b.classList.toggle("active", b.dataset.pt === tool));
    el.querySelectorAll("[data-size]").forEach(b => b.classList.toggle("active", +b.dataset.size === size));
    el.querySelector('[data-pa="mirror"]').classList.toggle("active", mirror);
    el.querySelector('[data-pa="grid"]').classList.toggle("active", grid);
    pal.set(tool === "invis" ? "~" : color);
    canvas.style.cursor = tool === "spin" ? "grab" : "crosshair";
    const c = cursor; cursor = null; setCursor(c);   // the cursor's size / color follow the tool
  };
  const drawParts = () => {
    const box = el.querySelector(".pt-parts");
    box.innerHTML = PARTS.map(part => {
      const painted = SIDES.some(s => data[part][s].some(c => c !== "."));
      return `<div class="pt-part ${hide[part] ? "off" : ""}">
        <button class="pt-eye" data-hide="${part}" title="${hide[part] ? "Show" : "Hide (make invisible)"}">${hide[part] ? EYE_OFF : EYE}</button>
        <button class="pt-name" data-focus="${part}" title="Zoom to it">${PAINT_PARTS[part].label}</button>
        ${painted ? `<button class="pt-clear" data-clear="${part}" title="Remove the paint on this part">×</button>` : ""}</div>`;
    }).join("");
    box.querySelectorAll("[data-hide]").forEach(b => (b.onclick = () => { hist.save(); const p = b.dataset.hide; if (hide[p]) delete hide[p]; else hide[p] = 1; ghostHidden(); emit(); }));
    box.querySelectorAll("[data-clear]").forEach(b => (b.onclick = () => { hist.save(); const p = b.dataset.clear; for (const s of SIDES) { data[p][s].fill("."); redraw(p, s); } emit(); }));
    box.querySelectorAll("[data-focus]").forEach(b => (b.onclick = () => {
      focusTy = FOCUS[b.dataset.focus]; zoomTo = b.dataset.focus === "torso" ? 3.6 : 2.6;
      resTarget = b.dataset.focus; showRes(); // and pick it for "Pixel detail for"
    }));
  };
  let focusTy = null, zoomTo = null;
  const setTool = t => { tool = t; ui(); };
  const doUndo = () => { if (hist.undo()) { redrawAll(); emit(); } }, doRedo = () => { if (hist.redo()) { redrawAll(); emit(); } };
  const toggleMirror = () => { mirror = !mirror; ui(); };
  const toggleGrid = () => { grid = !grid; drawGrid(); ui(); };
  const setSize = n => { size = n; ui(); };
  const stepSize = d => setSize(SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(size) + d))]);
  const view = v => { goal = VIEWS[v]; need(); };
  el.querySelectorAll("[data-pt]").forEach(b => (b.onclick = () => setTool(b.dataset.pt)));
  el.querySelectorAll("[data-size]").forEach(b => (b.onclick = () => setSize(+b.dataset.size)));
  el.querySelectorAll("[data-view]").forEach(b => (b.onclick = () => view(b.dataset.view)));
  el.querySelector('[data-pa="mirror"]').onclick = toggleMirror;
  el.querySelector('[data-pa="grid"]').onclick = toggleGrid;
  el.querySelector('[data-pa="undo"]').onclick = doUndo;
  el.querySelector('[data-pa="redo"]').onclick = doRedo;
  el.querySelector("[data-res]").oninput = e => setRes(PAINT_RES[+e.target.value]);
  el.querySelector('[data-pa="resetres"]').onclick = () => setRes(DEFAULT_RES);
  el.querySelector("[data-res-part]").onchange = e => { resTarget = e.target.value; showRes(); };
  el.querySelector('[data-pa="clothes"]').onchange = e => { showClothes = e.target.checked; rebuild(); };
  const KEYS = {
    b: () => setTool("paint"), e: () => setTool("erase"), x: () => setTool("invis"), g: () => setTool("fill"), f: () => setTool("part"),
    r: () => setTool("swap"), i: () => setTool("pick"), s: () => setTool("spin"), m: toggleMirror, h: toggleGrid, "[": () => stepSize(-1), "]": () => stepSize(1),
    1: () => view("front"), 2: () => view("right"), 3: () => view("back"), 4: () => view("left"), 5: () => view("top"), 6: () => view("under"),
    "ctrl+z": doUndo, "ctrl+y": doRedo, "ctrl+shift+z": doRedo,
  };
  const onKey = e => {
    if (!el.isConnected) return document.removeEventListener("keydown", onKey);
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    const ctrl = e.ctrlKey || e.metaKey, k = (ctrl ? "ctrl+" : "") + (ctrl && e.shiftKey ? "shift+" : "") + e.key.toLowerCase();
    const f = KEYS[k];
    if (f) { e.preventDefault(); f(e); }
  };
  document.addEventListener("keydown", onKey);
  rebuild();
  ui(); drawParts(); showRes(); pal.used(allCells());

  const loop = () => {
    if (!alive) return;
    requestAnimationFrame(loop);
    if (moveEv) { const e = moveEv; moveEv = null; handleMove(e); }
    if (goal) {
      let dy = goal[0] - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      yaw += dy * 0.2; pitch += (goal[1] - pitch) * 0.2;
      if (Math.abs(dy) < 0.002 && Math.abs(goal[1] - pitch) < 0.002) goal = null;
      dirty = true;
    }
    if (focusTy != null) { target.x += -target.x * 0.2; target.z += -target.z * 0.2; target.y += (focusTy - target.y) * 0.2; dist += (zoomTo - dist) * 0.2; if (Math.abs(focusTy - target.y) < 0.003) focusTy = null; dirty = true; }
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; }
    if (full.size || cellsTo.size) flush();
    if (!dirty) return;   // nothing changed: don't draw (this is what makes it light when you're not doing anything)
    dirty = false;
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
  };
  loop();
  return { destroy() { alive = false; document.removeEventListener("keydown", onKey); closeColorWheel(); renderer.dispose(); } };
}

const EYE = `<svg viewBox="0 0 24 24" class="ic"><path fill="currentColor" d="M12 5C6.5 5 2.7 9.6 1.5 12c1.2 2.4 5 7 10.5 7s9.3-4.6 10.5-7C21.3 9.6 17.5 5 12 5zm0 11a4 4 0 110-8 4 4 0 010 8z"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 24 24" class="ic"><path fill="currentColor" d="M3.3 2 2 3.3l3.2 3.2C3.4 7.9 2.1 9.9 1.5 12c1.2 2.4 5 7 10.5 7 1.9 0 3.6-.5 5-1.3l3.7 3.7 1.3-1.3L3.3 2zM12 16a4 4 0 01-3.6-5.7l5.3 5.3c-.5.3-1.1.4-1.7.4zm0-11c-1.3 0-2.5.2-3.6.6l2.1 2.1c.5-.1 1-.2 1.5-.2a4 4 0 014 4c0 .5-.1 1-.2 1.5l3.1 3.1c1.6-1.3 2.8-2.9 3.6-4.1C21.3 9.6 17.5 5 12 5z"/></svg>`;

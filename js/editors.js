// The item editors used by the Marketplace "Create" window: pixel, vector and 3D blocks.
// (Body paint has its own editor in paint3d.js.)
// Each takes an element, starting art and an onChange(art) callback, and returns { destroy() }.
// Inside, art is kept as plain lists of colors ("#rrggbb", "." empty, "~" invisible) so any color works;
// it's packed into the saved format (a palette + one char per pixel) every time it changes.
import { ITEM_TYPES, SHAPES, SHAPE_LABEL, MAX_SHAPES, MAX_COLORS, VX, VY, VZ, inHead, voxIndex, shapeSVG, pxColor, artGrid, gridToArt, packColors } from "./assets.js";
import { palette, closeColorWheel } from "./colorwheel.js";

/** Keyboard shortcuts that only work while the editor is on screen (and you're not typing in a box). */
export function shortcuts(el, map) {
  const on = e => {
    if (!el.isConnected) return document.removeEventListener("keydown", on);
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = (ctrl ? "ctrl+" : "") + (ctrl && e.shiftKey ? "shift+" : "") + e.key.toLowerCase();
    const f = map[k] || map[e.key];
    if (f) { e.preventDefault(); f(e); }
  };
  document.addEventListener("keydown", on);
  return () => document.removeEventListener("keydown", on);
}

/** Undo / redo for anything that can be saved as a string. */
export function history(get, set) {
  const undo = [], redo = [];
  return {
    save() { undo.push(get()); if (undo.length > 60) undo.shift(); redo.length = 0; },
    undo() { if (!undo.length) return false; redo.push(get()); set(undo.pop()); return true; },
    redo() { if (!redo.length) return false; undo.push(get()); set(redo.pop()); return true; },
  };
}

const distinct = list => new Set(list.filter(c => c && c[0] === "#"));
const tooMany = (list, c) => c[0] === "#" && !list.includes(c) && distinct(list).size >= MAX_COLORS;
function note(el, text) {
  const n = el.querySelector(".ed-note");
  if (!n) return;
  n.textContent = text; n.hidden = false;
  clearTimeout(n._t); n._t = setTimeout(() => (n.hidden = true), 3500);
}
const LIMIT_MSG = `You can use up to ${MAX_COLORS} different colors in one item. Pick a color you already used, or erase one.`;

// ---------------- pixel ----------------
const PX_TOOLS = [["pen", "Pen", "B"], ["line", "Line", "L"], ["rect", "Box", "R"], ["frect", "Filled box", "F"], ["fill", "Fill", "G"], ["erase", "Eraser", "E"], ["pick", "Eyedropper", "I"]];

export function pixelEditor(el, art, type, onChange) {
  const T = ITEM_TYPES[type], [w, h] = T.pixel;
  let cells = artGrid(art, type).cells;
  let color = "#ef4444", tool = "pen", mirror = false, drag = null, hover = -1, preview = null;
  const hist = history(() => cells.join("|"), s => { cells = s.split("|"); });
  el.innerHTML = `
    <div class="px-wrap"><canvas class="px-canvas ${type}"></canvas></div>
    <div class="px-tools">
      ${PX_TOOLS.map(([k, l, key]) => `<button class="tab" data-tool="${k}" title="${l} (${key})">${l}</button>`).join("")}
    </div>
    <div class="px-tools">
      <button class="tab" data-act="mirror" title="Mirror: draw on both sides at once (M)">Mirror</button>
      <button class="tab" data-act="undo" title="Undo (Ctrl+Z)">Undo</button>
      <button class="tab" data-act="redo" title="Redo (Ctrl+Y)">Redo</button>
      <button class="tab" data-act="clear">Clear</button>
    </div>
    <div class="ed-note" hidden></div>
    <div class="ed-pal"></div>
    <p class="ed-hint">${T.cut ? "The checkered swatch is <b>invisible</b>: those pixels become see-through holes. " : ""}Keys: B pen · L line · R box · G fill · E eraser · I eyedropper · M mirror · Ctrl+Z undo</p>`;
  const cv = el.querySelector("canvas"), ctx = cv.getContext("2d");
  const cell = Math.max(10, Math.floor(312 / Math.max(w, h * 1.4)));
  cv.width = w * cell; cv.height = h * cell;
  const pal = palette(el.querySelector(".ed-pal"), { color, invisible: !!T.cut, onPick: c => { color = c; if (tool === "erase" || tool === "pick") tool = "pen"; ui(); } });

  const fillCell = (i, c) => {
    const x = (i % w) * cell, y = Math.floor(i / w) * cell;
    if (c === "." || c === "~") {
      ctx.fillStyle = ((i % w) + Math.floor(i / w)) % 2 ? "#2a2d35" : "#32353f";
      ctx.fillRect(x, y, cell, cell);
      if (c === "~") {
        ctx.fillStyle = "rgba(255,80,220,.35)"; ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(x, y, cell / 2, cell / 2); ctx.fillRect(x + cell / 2, y + cell / 2, cell / 2, cell / 2);
      }
    } else { ctx.fillStyle = c; ctx.fillRect(x, y, cell, cell); }
  };
  const draw = () => {
    for (let i = 0; i < w * h; i++) fillCell(i, cells[i]);
    if (preview) for (const i of preview) fillCell(i, tool === "erase" ? "." : color);
    ctx.strokeStyle = "rgba(255,255,255,.07)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < w; c++) { ctx.moveTo(c * cell + 0.5, 0); ctx.lineTo(c * cell + 0.5, cv.height); }
    for (let r = 1; r < h; r++) { ctx.moveTo(0, r * cell + 0.5); ctx.lineTo(cv.width, r * cell + 0.5); }
    ctx.stroke();
    if (mirror) { ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.beginPath(); ctx.moveTo(cv.width / 2, 0); ctx.lineTo(cv.width / 2, cv.height); ctx.stroke(); }
    if (hover >= 0 && !drag) {
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
      ctx.strokeRect((hover % w) * cell + 1, Math.floor(hover / w) * cell + 1, cell - 2, cell - 2);
    }
  };
  const emit = () => { draw(); pal.used(cells); onChange(gridToArt({ w, h, cells }, "pixel", type)); };
  const ui = () => {
    el.querySelectorAll("[data-tool]").forEach(b => b.classList.toggle("active", b.dataset.tool === tool));
    el.querySelector('[data-act="mirror"]').classList.toggle("active", mirror);
    pal.set(color);
  };
  const cellAt = e => {
    const r = cv.getBoundingClientRect();
    const c = Math.floor(((e.clientX - r.left) / r.width) * w), rr = Math.floor(((e.clientY - r.top) / r.height) * h);
    return c >= 0 && rr >= 0 && c < w && rr < h ? rr * w + c : -1;
  };
  const withMirror = list => {
    if (!mirror) return list;
    const out = new Set(list);
    for (const i of list) out.add(Math.floor(i / w) * w + (w - 1 - (i % w)));
    return [...out];
  };
  const val = () => (tool === "erase" ? "." : color);
  const set = list => { for (const i of withMirror(list)) cells[i] = val(); };
  // straight line between two cells (Bresenham's algorithm: step along, one cell at a time)
  const line = (a, b) => {
    let x0 = a % w, y0 = Math.floor(a / w);
    const x1 = b % w, y1 = Math.floor(b / w), dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    const out = [];
    for (;;) {
      out.push(y0 * w + x0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
    return out;
  };
  const rect = (a, b, filled) => {
    const xa = Math.min(a % w, b % w), xb = Math.max(a % w, b % w), ya = Math.min(Math.floor(a / w), Math.floor(b / w)), yb = Math.max(Math.floor(a / w), Math.floor(b / w));
    const out = [];
    for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (filled || x === xa || x === xb || y === ya || y === yb) out.push(y * w + x);
    return out;
  };
  const fill = start => {
    const from = cells[start], to = val();
    if (from === to) return;
    const stack = [start];
    while (stack.length) {
      const i = stack.pop();
      if (cells[i] !== from) continue;
      cells[i] = to;
      const c = i % w, r = Math.floor(i / w);
      if (c > 0) stack.push(i - 1); if (c < w - 1) stack.push(i + 1);
      if (r > 0) stack.push(i - w); if (r < h - 1) stack.push(i + w);
    }
  };
  cv.addEventListener("pointerdown", e => {
    const i = cellAt(e); if (i < 0) return;
    cv.setPointerCapture(e.pointerId);
    if (tool === "pick" || e.altKey) {
      if (cells[i] !== ".") { color = cells[i]; tool = "pen"; ui(); }
      return;
    }
    if (tool !== "erase" && tooMany(cells, color)) return note(el, LIMIT_MSG);
    hist.save();
    if (tool === "fill") { fill(i); if (mirror) fill(Math.floor(i / w) * w + (w - 1 - (i % w))); emit(); return; }
    drag = { start: i, last: i };
    if (tool === "pen" || tool === "erase") { set([i]); emit(); }
    else { preview = withMirror(tool === "line" ? [i] : rect(i, i, true)); draw(); }
  });
  cv.addEventListener("pointermove", e => {
    const i = cellAt(e);
    if (!drag) { if (i !== hover) { hover = i; draw(); } return; }
    if (i < 0 || i === drag.last) return;
    if (tool === "pen" || tool === "erase") { set(line(drag.last, i)); emit(); }
    else { preview = withMirror(tool === "line" ? line(drag.start, i) : rect(drag.start, i, tool === "frect")); draw(); }
    drag.last = i;
  });
  const up = () => {
    if (drag && preview) { set(preview); preview = null; emit(); }
    drag = null;
  };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", () => { if (!drag) { hover = -1; draw(); } });
  const setTool = t => { tool = t; ui(); };
  const doUndo = () => { if (hist.undo()) emit(); }, doRedo = () => { if (hist.redo()) emit(); };
  const toggleMirror = () => { mirror = !mirror; ui(); draw(); };
  el.querySelectorAll("[data-tool]").forEach(b => (b.onclick = () => setTool(b.dataset.tool)));
  el.querySelector('[data-act="mirror"]').onclick = toggleMirror;
  el.querySelector('[data-act="undo"]').onclick = doUndo;
  el.querySelector('[data-act="redo"]').onclick = doRedo;
  el.querySelector('[data-act="clear"]').onclick = () => { hist.save(); cells.fill("."); emit(); };
  const off = shortcuts(el, {
    b: () => setTool("pen"), l: () => setTool("line"), r: () => setTool("rect"), f: () => setTool("frect"), g: () => setTool("fill"),
    e: () => setTool("erase"), i: () => setTool("pick"), m: toggleMirror,
    "ctrl+z": doUndo, "ctrl+y": doRedo, "ctrl+shift+z": doRedo,
  });
  ui(); draw(); pal.used(cells);
  return { destroy() { off(); closeColorWheel(); } };
}

// ---------------- vector ----------------
const shapeIcon = t => `<svg viewBox="0 0 24 24" class="shape-ic">${shapeSVG({ t, x: 12, y: 12.5, w: 18, h: 18, r: 0, c: "currentColor", rd: 18 })}</svg>`;

export function vectorEditor(el, art, type, onChange) {
  const T = ITEM_TYPES[type], [W, H] = T.box;
  let shapes = (art?.shapes || []).map(s => ({ ...s }));
  let sel = shapes.length ? shapes.length - 1 : -1;
  let color = "#facc15", drag = null, guides = [];
  const hist = history(() => JSON.stringify(shapes), s => { shapes = JSON.parse(s); sel = Math.min(sel, shapes.length - 1); });
  el.innerHTML = `
    <div class="vec-add">
      <span class="muted">Add:</span>
      ${SHAPES.map(t => `<button class="tab" data-add="${t}" title="${SHAPE_LABEL[t]}">${shapeIcon(t)}</button>`).join("")}
    </div>
    <div class="vec-wrap"><svg class="vec-svg ${type}" viewBox="0 0 ${W} ${H}"></svg></div>
    <div class="vec-props"></div>
    <div class="vec-layers"></div>
    <p class="ed-hint">Drag to move (it snaps to the middle and to other shapes, hold Alt to stop it). Blue dot = resize (Shift keeps the shape), green dot = rotate.
      Keys: Delete · Ctrl+D duplicate · arrows nudge · [ ] layer order · Ctrl+Z undo</p>`;
  const svg = el.querySelector(".vec-svg"), props = el.querySelector(".vec-props"), layers = el.querySelector(".vec-layers");
  const emit = () => onChange(shapes.length ? { style: "vector", shapes: shapes.map(s => ({ ...s })) } : null);
  const hr = Math.max(3, W / 45);
  const draw = () => {
    let out = `<defs>
      <pattern id="vchk" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#32353f"/><rect width="5" height="5" fill="#2a2d35"/><rect x="5" y="5" width="5" height="5" fill="#2a2d35"/></pattern>
      <pattern id="vcut" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#ff50dc" fill-opacity=".5"/><rect width="3" height="3" fill="#fff" fill-opacity=".6"/><rect x="3" y="3" width="3" height="3" fill="#fff" fill-opacity=".6"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="url(#vchk)"/>`;
    if (type === "hat") out += `<rect x="25" y="75" width="100" height="25" fill="rgba(255,255,255,.07)"/><text x="75" y="92" text-anchor="middle" font-size="7" fill="rgba(255,255,255,.35)" font-family="sans-serif">top of head</text>`;
    shapes.forEach((s, i) => { out += shapeSVG(s, `data-i="${i}" class="vshape"`, s.cut ? "url(#vcut)" : null); });
    for (const g of guides) out += g.x != null
      ? `<line x1="${g.x}" x2="${g.x}" y1="0" y2="${H}" stroke="#ff50dc" stroke-width=".6" pointer-events="none"/>`
      : `<line y1="${g.y}" y2="${g.y}" x1="0" x2="${W}" stroke="#ff50dc" stroke-width=".6" pointer-events="none"/>`;
    if (sel >= 0 && shapes[sel]) {
      const s = shapes[sel], top = -s.h / 2 - W / 14;
      out += `<g transform="translate(${s.x} ${s.y}) rotate(${s.r})">
        <rect x="${-s.w / 2}" y="${-s.h / 2}" width="${s.w}" height="${s.h}" fill="none" stroke="#fff" stroke-width=".8" stroke-dasharray="3 2" pointer-events="none"/>
        <line x1="0" y1="${-s.h / 2}" x2="0" y2="${top}" stroke="#fff" stroke-width=".7" pointer-events="none"/>
        <circle cx="0" cy="${top}" r="${hr}" fill="#22c55e" stroke="#fff" stroke-width="1" data-handle="rot" class="vrot"/>
        <circle cx="${s.w / 2}" cy="${s.h / 2}" r="${hr}" fill="#4f7cff" stroke="#fff" stroke-width="1" data-handle="size" class="vhandle"/></g>`;
    }
    svg.innerHTML = out;
  };
  const drawLayers = () => {
    layers.innerHTML = shapes.length ? `<span class="muted">Layers (top first)</span>${shapes.map((s, i) => i).reverse().map(i => {
      const s = shapes[i];
      return `<button class="vlayer ${i === sel ? "sel" : ""}" data-layer="${i}"><i style="color:${s.cut ? "#ff50dc" : s.c}">${shapeIcon(s.t)}</i>${SHAPE_LABEL[s.t]}${s.cut ? " (invisible)" : ""}</button>`;
    }).join("")}` : "";
    layers.querySelectorAll("[data-layer]").forEach(b => (b.onclick = () => { sel = +b.dataset.layer; refresh(); }));
  };
  const act = a => {
    const s = shapes[sel];
    if (a === "undo") { if (hist.undo()) refresh(true); return; }
    if (a === "redo") { if (hist.redo()) refresh(true); return; }
    if (!s) return;
    hist.save();
    if (a === "del") { shapes.splice(sel, 1); sel = -1; }
    if (a === "front" && sel < shapes.length - 1) { [shapes[sel], shapes[sel + 1]] = [shapes[sel + 1], shapes[sel]]; sel++; }
    if (a === "back" && sel > 0) { [shapes[sel], shapes[sel - 1]] = [shapes[sel - 1], shapes[sel]]; sel--; }
    if (a === "flip") s.r = -s.r, s.x = W - s.x;
    if (a === "cut") { if (s.cut) delete s.cut; else s.cut = 1; }
    if ((a === "dup" || a === "mirror") && shapes.length < MAX_SHAPES) {
      const c = { ...s };
      if (a === "dup") { c.x += 6; c.y += 6; } else { c.x = W - s.x; c.r = -s.r; }
      shapes.push(c); sel = shapes.length - 1;
    }
    refresh(true);
  };
  const drawProps = () => {
    const s = shapes[sel];
    props.innerHTML = `${s ? `<div class="vec-row">
        <label>Rotate <input type="range" min="-180" max="180" value="${s.r}" data-vr></label>
        <label>See-through <input type="range" min="10" max="100" value="${Math.round((s.o ?? 1) * 100)}" data-vo></label>
        ${s.t === "rect" ? `<label>Round <input type="range" min="0" max="50" value="${s.rd || 0}" data-vrd></label>` : ""}
      </div>` : `<p class="mk-note">Add a shape with the buttons above, then drag it to move. Pick a color first and new shapes use it.</p>`}
      <div class="ed-note" hidden></div>
      <div class="ed-pal"></div>
      <div class="px-tools">
        ${s ? `<button class="tab" data-v="front" title="Bring forward (])">Forward</button><button class="tab" data-v="back" title="Send back ([)">Back</button>
        <button class="tab" data-v="dup" title="Duplicate (Ctrl+D)">Duplicate</button><button class="tab" data-v="mirror">Mirror copy</button><button class="tab" data-v="flip">Flip</button>
        ${T.cut ? `<button class="tab ${s.cut ? "active" : ""}" data-v="cut" title="Invisible shapes cut a see-through hole">Invisible</button>` : ""}
        <button class="tab" data-v="del" title="Delete">Delete</button>` : ""}
        <button class="tab" data-v="undo" title="Undo (Ctrl+Z)">Undo</button><button class="tab" data-v="redo" title="Redo (Ctrl+Y)">Redo</button>
      </div>`;
    palette(props.querySelector(".ed-pal"), {
      color: s ? s.c : color,
      onPick: c => {
        color = c;
        const cur = shapes[sel];
        if (cur) {
          const others = shapes.filter(x => x !== cur).map(x => x.c);
          if (tooMany(others, c)) return note(props, LIMIT_MSG);
          hist.save(); cur.c = c; delete cur.cut; draw(); drawLayers(); emit();
          props.querySelector('[data-v="cut"]')?.classList.remove("active");
        }
      },
    }).used(shapes.map(x => x.c));
    const slider = (sel_, fn) => { const r = props.querySelector(sel_); if (r) { r.onpointerdown = () => hist.save(); r.oninput = () => { fn(+r.value); draw(); emit(); }; } };
    slider("[data-vr]", v => (shapes[sel].r = v));
    slider("[data-vrd]", v => (shapes[sel].rd = v));
    slider("[data-vo]", v => { if (v >= 100) delete shapes[sel].o; else shapes[sel].o = v / 100; });
    props.querySelectorAll("[data-v]").forEach(b => (b.onclick = () => act(b.dataset.v)));
  };
  const refresh = changed => { draw(); drawProps(); drawLayers(); if (changed) emit(); };
  const toSvg = e => {
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  };
  svg.addEventListener("pointerdown", e => {
    const p = toSvg(e), hd = e.target.dataset?.handle;
    if (hd && sel >= 0) { hist.save(); const s = shapes[sel]; drag = { mode: hd, ratio: s.w / s.h }; }
    else if (e.target.dataset?.i != null) {
      sel = +e.target.dataset.i; const s = shapes[sel];
      hist.save(); drag = { mode: "move", dx: p.x - s.x, dy: p.y - s.y };
      drawProps(); drawLayers();
    } else { sel = -1; drawProps(); drawLayers(); }
    if (drag) svg.setPointerCapture(e.pointerId);
    draw();
  });
  svg.addEventListener("pointermove", e => {
    if (!drag || sel < 0) return;
    const p = toSvg(e), s = shapes[sel];
    const r1 = v => Math.round(v * 10) / 10;
    guides = [];
    if (drag.mode === "move") {
      let nx = p.x - drag.dx, ny = p.y - drag.dy;
      if (!e.altKey) {
        // snap the centre to the middle of the canvas or to another shape's centre
        const snap = W / 60;
        const xs = [W / 2, ...shapes.filter(o => o !== s).map(o => o.x)], ys = [H / 2, ...shapes.filter(o => o !== s).map(o => o.y)];
        const bx = xs.find(x => Math.abs(x - nx) < snap), by = ys.find(y => Math.abs(y - ny) < snap);
        if (bx != null) { nx = bx; guides.push({ x: bx }); }
        if (by != null) { ny = by; guides.push({ y: by }); }
      }
      s.x = r1(nx); s.y = r1(ny);
    } else if (drag.mode === "size") {
      // turn the pointer into the shape's own (rotated) coordinates
      const a = (-s.r * Math.PI) / 180, lx = (p.x - s.x) * Math.cos(a) - (p.y - s.y) * Math.sin(a), ly = (p.x - s.x) * Math.sin(a) + (p.y - s.y) * Math.cos(a);
      let nw = Math.max(2, Math.abs(lx) * 2), nh = Math.max(2, Math.abs(ly) * 2);
      if (e.shiftKey) { const k = Math.max(nw / drag.ratio, nh); nh = k; nw = k * drag.ratio; }
      s.w = r1(nw); s.h = r1(nh);
    } else if (drag.mode === "rot") {
      let deg = (Math.atan2(p.y - s.y, p.x - s.x) * 180) / Math.PI + 90;
      if (deg > 180) deg -= 360;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15;
      s.r = Math.round(deg);
      const rr = props.querySelector("[data-vr]"); if (rr) rr.value = s.r;
    }
    draw(); emit();
  });
  const up = () => { if (drag) { drag = null; guides = []; draw(); } };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
  el.querySelectorAll("[data-add]").forEach(b => (b.onclick = () => {
    if (shapes.length >= MAX_SHAPES) return note(props, `That's the most shapes one item can have (${MAX_SHAPES}).`);
    if (tooMany(shapes.map(x => x.c), color)) return note(props, LIMIT_MSG);
    hist.save();
    const size = Math.min(W, H) * 0.35;
    shapes.push({ t: b.dataset.add, x: W / 2, y: H / 2, w: size, h: size, r: 0, c: color, ...(b.dataset.add === "rect" ? { rd: 0 } : {}) });
    sel = shapes.length - 1;
    refresh(true);
  }));
  const nudge = (dx, dy) => e => { const s = shapes[sel]; if (!s) return; hist.save(); const k = e.shiftKey ? 5 : 1; s.x += dx * k; s.y += dy * k; draw(); emit(); };
  const off = shortcuts(el, {
    Delete: () => act("del"), Backspace: () => act("del"), "ctrl+d": () => act("dup"), "]": () => act("front"), "[": () => act("back"),
    "ctrl+z": () => act("undo"), "ctrl+y": () => act("redo"), "ctrl+shift+z": () => act("redo"),
    Escape: () => { sel = -1; refresh(); },
    ArrowLeft: nudge(-1, 0), ArrowRight: nudge(1, 0), ArrowUp: nudge(0, -1), ArrowDown: nudge(0, 1),
  });
  refresh();
  return { destroy() { off(); closeColorWheel(); } };
}

// ---------------- 3D blocks (voxel) ----------------
const VX_TOOLS = [["build", "Build", "B"], ["erase", "Erase", "E"], ["paint", "Paint", "P"], ["fill", "Fill", "G"], ["pick", "Eyedropper", "I"]];
const VIEWS = { front: [0, 0.12], back: [Math.PI, 0.12], left: [Math.PI / 2, 0.12], right: [-Math.PI / 2, 0.12], top: [0.001, 1.35] };

// opts.free: an accessory (worn anywhere, not on the head): no avatar, a floor grid to build on, and blocks can go
// anywhere in the 12 x 12 x 12 space (a hat keeps the middle-bottom free for the head)
export async function voxelEditor(el, art, avatar, onChange, opts = {}) {
  const free = !!opts.free;
  el.innerHTML = `<div class="vx-wrap"><canvas class="vx-canvas"></canvas>
      <div class="vx-views">${Object.keys(VIEWS).map(v => `<button data-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}</div>
      <div class="vx-hint">${free ? "Click the grid to place the first block · " : ""}Click to place · Right-click to erase · Drag to spin · Scroll to zoom</div></div>
    <div class="px-tools">
      ${VX_TOOLS.map(([k, l, key]) => `<button class="tab" data-vt="${k}" title="${l} (${key})">${l}</button>`).join("")}
    </div>
    <div class="px-tools">
      <button class="tab" data-va="mirror" title="Mirror (M)">Mirror</button><button class="tab" data-va="undo" title="Undo (Ctrl+Z)">Undo</button>
      <button class="tab" data-va="redo" title="Redo (Ctrl+Y)">Redo</button><button class="tab" data-va="clear">Clear</button>
    </div>
    <div class="ed-note" hidden></div>
    <div class="ed-pal"></div>
    <p class="ed-hint">Keys: B build · E erase · P paint · G fill · I eyedropper · M mirror · 1-5 views · Ctrl+Z undo</p>`;
  const THREE = await import("three");
  const { buildAvatar } = await import("./avatar3d.js");
  const canvas = el.querySelector("canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1c1e26);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8); sun.position.set(3, 6, 4); scene.add(sun);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 100);

  // the body is drawn at "head = 1 unit" scale so one block = 1/8 of the head
  const body = buildAvatar(THREE, { ...avatar, hat: undefined });
  body.scale.setScalar(1 / 0.6);
  scene.add(body);
  const headTop = 2.35 / 0.6, S = 1 / 8;
  const origin = new THREE.Vector3(-0.75, headTop - 0.5, -0.75);
  const bounds = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(VX * S, VY * S, VZ * S)), new THREE.LineBasicMaterial({ color: 0x4f7cff, transparent: true, opacity: 0.35 }));
  bounds.position.set(0, origin.y + (VY * S) / 2, 0);
  scene.add(bounds);
  const headMesh = body.userData.head;
  // free: hide the avatar and build on an (invisible) floor with a grid drawn on it
  let pickBase = headMesh;
  if (free) {
    body.visible = false;
    pickBase = new THREE.Mesh(new THREE.PlaneGeometry(VX * S, VZ * S), new THREE.MeshBasicMaterial({ visible: false }));
    pickBase.rotation.x = -Math.PI / 2; pickBase.position.set(0, origin.y, 0); scene.add(pickBase);
    const grid = new THREE.GridHelper(VX * S, VX, 0x4f7cff, 0x334155); grid.position.y = origin.y + 0.001; scene.add(grid);
  }

  const src = art?.vox || ".".repeat(VX * VY * VZ);
  let vox = Array.from(src, ch => (art ? pxColor(art, ch) || "." : "."));
  const geo = new THREE.BoxGeometry(S, S, S), mats = {}, meshes = new Map();
  const mat = c => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c }));
  const cellPos = (x, y, z) => new THREE.Vector3(origin.x + (x + 0.5) * S, origin.y + (y + 0.5) * S, origin.z + (z + 0.5) * S);
  const sync = i => {
    const old = meshes.get(i);
    if (old) { scene.remove(old); meshes.delete(i); }
    if (vox[i] === ".") return;
    const x = i % VX, z = Math.floor(i / VX) % VZ, y = Math.floor(i / (VX * VZ));
    const m = new THREE.Mesh(geo, mat(vox[i]));
    m.position.copy(cellPos(x, y, z));
    m.userData.cell = [x, y, z];
    scene.add(m); meshes.set(i, m);
  };
  const syncAll = () => { for (let i = 0; i < vox.length; i++) if ((vox[i] !== ".") !== meshes.has(i) || (meshes.has(i) && meshes.get(i).material !== mat(vox[i]))) sync(i); };
  syncAll();
  const ghost = new THREE.Mesh(new THREE.BoxGeometry(S * 1.04, S * 1.04, S * 1.04), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthTest: false }));
  ghost.visible = false; scene.add(ghost);

  let color = "#facc15", tool = "build", mirror = true;
  const hist = history(() => vox.join("|"), s => { vox = s.split("|"); syncAll(); });
  const pal = palette(el.querySelector(".ed-pal"), { color, onPick: c => { color = c; if (tool === "erase" || tool === "pick") tool = "build"; ui(); } });
  const emit = () => {
    pal.used(vox);
    const { pal: p, chars } = packColors(vox);
    onChange(p.length ? { style: "voxel", pal: p, vox: chars } : null);
  };
  const ui = () => {
    el.querySelectorAll("[data-vt]").forEach(b => b.classList.toggle("active", b.dataset.vt === tool));
    el.querySelector('[data-va="mirror"]').classList.toggle("active", mirror);
    pal.set(color);
  };

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const target = e => {
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const hits = ray.intersectObjects([...meshes.values(), pickBase], false);
    if (!hits.length) return null;
    const h = hits[0];
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).round();
    if (h.object !== pickBase) {
      const [x, y, z] = h.object.userData.cell;
      return { hit: [x, y, z], place: [x + n.x, y + n.y, z + n.z] };
    }
    const p = h.point.clone().addScaledVector(n, S / 2).sub(origin).divideScalar(S);
    return { hit: null, place: [Math.floor(p.x), Math.floor(p.y), Math.floor(p.z)] };
  };
  const ok = ([x, y, z]) => x >= 0 && y >= 0 && z >= 0 && x < VX && y < VY && z < VZ && (free || !inHead(x, y, z));
  const setCell = ([x, y, z], v) => {
    const cells = [[x, y, z]];
    if (mirror) cells.push([VX - 1 - x, y, z]);
    for (const c of cells) if (ok(c)) { const i = voxIndex(...c); if (vox[i] !== v) { vox[i] = v; sync(i); } }
  };
  // fill: repaint every block touching this one that has the same color
  const fill = start => {
    const from = vox[voxIndex(...start)];
    if (from === color) return;
    const stack = [start], seen = new Set();
    while (stack.length) {
      const [x, y, z] = stack.pop(), i = voxIndex(x, y, z);
      if (seen.has(i) || !ok([x, y, z]) || vox[i] !== from) continue;
      seen.add(i);
      setCell([x, y, z], color);
      stack.push([x + 1, y, z], [x - 1, y, z], [x, y + 1, z], [x, y - 1, z], [x, y, z + 1], [x, y, z - 1]);
    }
  };
  const act = (t, erase) => {
    if (!t) return;
    const useTool = erase ? "erase" : tool;
    if (useTool === "pick") { if (t.hit) { color = vox[voxIndex(...t.hit)]; tool = "build"; ui(); } return; }
    if (useTool !== "erase" && tooMany(vox, color)) return note(el, LIMIT_MSG);
    hist.save();
    if (useTool === "build" && ok(t.place)) setCell(t.place, color);
    else if (useTool === "erase" && t.hit) setCell(t.hit, ".");
    else if (useTool === "paint" && t.hit) setCell(t.hit, color);
    else if (useTool === "fill" && t.hit) fill(t.hit);
    emit();
  };

  let yaw = 0.6, pitch = 0.35, dist = 4.2, down = null, alive = true, goal = null;
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("pointerdown", e => { down = { x: e.clientX, y: e.clientY, moved: false, button: e.button }; goal = null; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (down) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) down.moved = true;
      if (down.moved) {
        yaw -= dx * 0.01; pitch = Math.max(-0.4, Math.min(1.4, pitch + dy * 0.008));
        down.x = e.clientX; down.y = e.clientY;
      }
      ghost.visible = false;
      return;
    }
    const t = target(e);
    const c = t && (tool === "build" ? t.place : t.hit);
    ghost.visible = !!c && ok(c);
    if (ghost.visible) ghost.position.copy(cellPos(...c));
  });
  canvas.addEventListener("pointerup", e => { if (down && !down.moved) act(target(e), down.button === 2); down = null; });
  canvas.addEventListener("pointerleave", () => { ghost.visible = false; });
  canvas.addEventListener("wheel", e => { e.preventDefault(); dist = Math.max(2.2, Math.min(9, dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
  const setTool = t => { tool = t; ui(); };
  const doUndo = () => { if (hist.undo()) emit(); }, doRedo = () => { if (hist.redo()) emit(); };
  const toggleMirror = () => { mirror = !mirror; ui(); };
  const view = v => { goal = VIEWS[v]; };
  el.querySelectorAll("[data-vt]").forEach(b => (b.onclick = () => setTool(b.dataset.vt)));
  el.querySelectorAll("[data-view]").forEach(b => (b.onclick = () => view(b.dataset.view)));
  el.querySelector('[data-va="mirror"]').onclick = toggleMirror;
  el.querySelector('[data-va="undo"]').onclick = doUndo;
  el.querySelector('[data-va="redo"]').onclick = doRedo;
  el.querySelector('[data-va="clear"]').onclick = () => { hist.save(); vox.fill("."); syncAll(); emit(); };
  const off = shortcuts(el, {
    b: () => setTool("build"), e: () => setTool("erase"), p: () => setTool("paint"), g: () => setTool("fill"), i: () => setTool("pick"), m: toggleMirror,
    1: () => view("front"), 2: () => view("right"), 3: () => view("back"), 4: () => view("left"), 5: () => view("top"),
    "ctrl+z": doUndo, "ctrl+y": doRedo, "ctrl+shift+z": doRedo,
  });
  ui(); pal.used(vox);

  const loop = () => {
    if (!alive) return;
    requestAnimationFrame(loop);
    if (goal) {
      // glide to the picked view, the short way round
      let dy = goal[0] - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      yaw += dy * 0.2; pitch += (goal[1] - pitch) * 0.2;
      if (Math.abs(dy) < 0.002 && Math.abs(goal[1] - pitch) < 0.002) goal = null;
    }
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio())) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    const ty = headTop + 0.1;
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, ty + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(0, ty, 0);
    renderer.render(scene, camera);
  };
  loop();
  return { destroy() { alive = false; off(); closeColorWheel(); renderer.dispose(); } };
}

// 🧊 Export to Blockbench: turns Blockhaven 3D stuff into a .bbmodel file that Blockbench opens
// (File → Open Model). Works for Studio games, the world of any 3D game, avatars and gear.
//
// How a .bbmodel file works (it's JSON):
//  - "elements": the shapes. A "cube" has from / to corners, an origin (the point it turns around) and a rotation.
//    A "mesh" is any shape, made of vertices (points) and faces (triangles or squares between them).
//  - "outliner": the tree on the left in Blockbench: groups (folders) holding the elements.
//  - "textures": pictures. Blockbench colours shapes with textures, so we make one small "palette" picture with a
//    square of every colour used, and point each face at its colour's square.
// Sizes: Blockbench counts in pixels (16 = one Minecraft block). SCALE pixels = 1 Blockhaven stud.
import * as THREE from "three";

const SCALE = 4;          // 1 stud = 4 Blockbench pixels (so a 4-stud block is one Minecraft block)
const CELL = 4, COLS = 16; // each colour is a 4×4 square in the palette picture, 16 squares per row
const MAX_TRIS = 80000;   // a giant mesh would make the file too big for Blockbench to open smoothly
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => ((Math.random() * 16) | (c === "x" ? 0 : 8)).toString(16)));
const r4 = n => Math.round(n * 1e4) / 1e4;
const R2D = 180 / Math.PI;

/** Collects the elements, groups and colours while we go, then builds the file. */
function makeModel(name, scale = SCALE) {
  const elements = [], colors = new Map(), outliner = [];
  const colorIndex = (hex, alpha = 1) => {
    const key = `${hex}|${Math.round(alpha * 100)}`;
    if (!colors.has(key)) colors.set(key, { hex, alpha, i: colors.size });
    return colors.get(key).i;
  };
  // the square of the palette picture for colour i, as [u1, v1, u2, v2] (1 pixel in from the edges)
  const cellUV = i => { const x = (i % COLS) * CELL, y = Math.floor(i / COLS) * CELL; return [x + 1, y + 1, x + CELL - 1, y + CELL - 1]; };
  let tris = 0;
  const M = {
    scale, elements, outliner,
    get full() { return tris > MAX_TRIS; },
    group(gname, parent = null) {
      const g = { name: String(gname || "Group").slice(0, 60), origin: [0, 0, 0], color: outliner.length % 8, uuid: uuid(), export: true, isOpen: false, locked: false, visibility: true, autouv: 0, children: [] };
      (parent ? parent.children : outliner).push(g);
      return g;
    },
    /** A box: centre and size in studs, turned by the quaternion q. */
    cube(ename, center, size, q, hex, alpha, parent) {
      const c = center.clone().multiplyScalar(scale), s = size.clone().multiplyScalar(scale);
      const e = new THREE.Euler().setFromQuaternion(q || new THREE.Quaternion(), "ZYX");
      const uv = cellUV(colorIndex(hex, alpha));
      const face = { uv, texture: 0 };
      const el = {
        name: String(ename || "Part").slice(0, 60), box_uv: false, rescale: false, locked: false, render_order: "default", allow_mirror_modeling: true,
        from: [r4(c.x - s.x / 2), r4(c.y - s.y / 2), r4(c.z - s.z / 2)], to: [r4(c.x + s.x / 2), r4(c.y + s.y / 2), r4(c.z + s.z / 2)],
        autouv: 0, color: elements.length % 8, origin: [r4(c.x), r4(c.y), r4(c.z)], rotation: [r4(e.x * R2D), r4(e.y * R2D), r4(e.z * R2D)],
        faces: { north: { ...face }, east: { ...face }, south: { ...face }, west: { ...face }, up: { ...face }, down: { ...face } },
        type: "cube", uuid: uuid(),
      };
      elements.push(el); (parent ? parent.children : outliner).push(el.uuid);
      tris += 12;
      return el;
    },
    /** Any shape: a three.js geometry placed by the matrix m (studs). */
    mesh(ename, geometry, m, hex, alpha, parent) {
      const g = geometry.index ? geometry.toNonIndexed() : geometry;
      const pos = g.getAttribute("position");
      if (!pos || tris + pos.count / 3 > MAX_TRIS) { tris = MAX_TRIS + 1; return null; }
      const ci = colorIndex(hex, alpha), [u1, v1, u2, v2] = cellUV(ci), mid = [(u1 + u2) / 2, (v1 + v2) / 2];
      const vertices = {}, faces = {}, keyOf = new Map(), v = new THREE.Vector3();
      let vn = 0, fn = 0;
      // the same point is shared by all the triangles that touch it (smaller file, and Blockbench can edit it nicely)
      const vert = i => {
        v.fromBufferAttribute(pos, i).applyMatrix4(m).multiplyScalar(scale);
        const k = `${r4(v.x)},${r4(v.y)},${r4(v.z)}`;
        if (!keyOf.has(k)) { const id = "v" + (vn++).toString(36); keyOf.set(k, id); vertices[id] = [r4(v.x), r4(v.y), r4(v.z)]; }
        return keyOf.get(k);
      };
      for (let i = 0; i + 2 < pos.count; i += 3) {
        const a = vert(i), b = vert(i + 1), c = vert(i + 2);
        if (a === b || b === c || a === c) continue;   // (squashed triangles)
        faces["f" + (fn++).toString(36)] = { uv: { [a]: mid, [b]: mid, [c]: mid }, vertices: [a, b, c], texture: 0 };
      }
      if (!fn) return null;
      const el = { name: String(ename || "Mesh").slice(0, 60), color: elements.length % 8, origin: [0, 0, 0], rotation: [0, 0, 0], export: true, visibility: true, locked: false,
        render_order: "default", allow_mirror_modeling: true, vertices, faces, type: "mesh", uuid: uuid() };
      elements.push(el); (parent ? parent.children : outliner).push(el.uuid);
      tris += fn;
      return el;
    },
    /** The finished .bbmodel (as JSON text). */
    build() {
      const n = Math.max(1, colors.size), w = COLS * CELL, h = Math.ceil(n / COLS) * CELL;
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      const x = cv.getContext("2d");
      for (const c of colors.values()) {
        const col = new THREE.Color(c.hex);
        x.fillStyle = `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},${c.alpha})`;
        x.fillRect((c.i % COLS) * CELL, Math.floor(c.i / COLS) * CELL, CELL, CELL);
      }
      return JSON.stringify({
        meta: { format_version: "4.5", model_format: "free", box_uv: false },
        name: String(name || "Blockhaven").slice(0, 60), model_identifier: "", visible_box: [1, 1, 0], variable_placeholders: "", variable_placeholder_buttons: [],
        timeline_setups: [], unhandled_root_fields: {}, resolution: { width: w, height: h },
        elements, outliner,
        textures: [{ path: "", name: "palette.png", folder: "", namespace: "", id: "0", width: w, height: h, uv_width: w, uv_height: h, particle: false,
          layers_enabled: false, sync_to_project: "", render_mode: "default", render_sides: "auto", frame_time: 1, frame_order_type: "loop", frame_order: "",
          frame_interpolate: false, visible: true, internal: true, saved: false, uuid: uuid(), relative_path: "", source: cv.toDataURL("image/png") }],
      });
    },
  };
  return M;
}

const D2R = Math.PI / 180;
// the parts' rotation: turned around Y, then X, then Z (like the engine)
const partQuat = p => new THREE.Quaternion().setFromEuler(new THREE.Euler((p.rx || 0) * D2R, (p.ry || 0) * D2R, (p.rz || 0) * D2R, "YXZ"));
const hexOf = c => { try { return "#" + new THREE.Color(c || "#a3a3a3").getHexString(); } catch { return "#a3a3a3"; } };
const alphaOf = p => 1 - Math.min(0.9, p.t === "lowgrav" ? Math.max(p.tr || 0, 0.8) : p.water ? Math.max(p.tr || 0, 0.4) : p.glass ? Math.max(p.tr || 0, 0.45) : p.tr || 0);
// rounder shapes with fewer sides than in the game (so the file stays small)
function shapeGeo(p) {
  if (p.shape === "ball") return new THREE.SphereGeometry(Math.min(p.w, p.h, p.d) / 2, 12, 8);
  if (p.shape === "cylinder") { const r = Math.min(p.h, p.d) / 2, g = new THREE.CylinderGeometry(r, r, p.w, 12); g.rotateZ(Math.PI / 2); return g; }
  if (p.t === "coin") { const g = new THREE.CylinderGeometry(Math.min(p.w, p.h) / 2, Math.min(p.w, p.h) / 2, Math.max(0.12, p.d * 0.25), 12); g.rotateX(Math.PI / 2); return g; }
  if (p.shape === "wedge" || p.shape === "cornerwedge") {
    const x = p.w / 2, y = p.h / 2, z = p.d / 2;
    const A = [-x, -y, -z], B = [x, -y, -z], C = [x, -y, z], Dd = [-x, -y, z], E = [-x, y, z], F = [x, y, z];
    const tris = [[A, B, C], [A, C, Dd], [Dd, C, F], [Dd, F, E], [A, E, F], [A, F, B], [A, Dd, E], [B, F, C]];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(tris.flat(2), 3));
    return g;
  }
  return null;   // a plain block: exported as a cube
}

/**
 * Parts (Studio games, or the engine's world.parts) → .bbmodel text.
 * Parts with the same group name "g" (Toolbox models) go in the same folder in Blockbench.
 */
export function partsToBB(parts, name = "Blockhaven game", opts = {}) {
  const M = makeModel(name, opts.scale || SCALE);
  const groups = new Map(), root = M.group(name);
  const typeName = p => (p.n || p.name || (p.t && p.t !== "normal" ? p.t[0].toUpperCase() + p.t.slice(1) : p.shape ? p.shape[0].toUpperCase() + p.shape.slice(1) : "Part"));
  for (const p of parts) {
    if (!p || !(p.w > 0 && p.h > 0 && p.d > 0)) continue;
    if (M.full) break;
    const gname = p.g ? String(p.g).split("#")[0] || "Model" : null;
    let parent = root;
    if (gname) { if (!groups.has(p.g)) groups.set(p.g, M.group(gname, root)); parent = groups.get(p.g); }
    const hex = hexOf(p.c), a = alphaOf(p), q = partQuat(p), geo = shapeGeo(p);
    if (geo) M.mesh(typeName(p), geo, new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), q, new THREE.Vector3(1, 1, 1)), hex, a, parent);
    else M.cube(typeName(p), new THREE.Vector3(p.x, p.y, p.z), new THREE.Vector3(p.w, p.h, p.d), q, hex, a, parent);
  }
  return { text: M.build(), count: M.elements.length, cut: M.full };
}

/**
 * Anything drawn with three.js (an avatar, a whole scene) → .bbmodel text.
 * Boxes become cubes (easy to edit in Blockbench), everything else becomes a mesh. Folders follow the objects' names.
 */
export function objectToBB(object, name = "Blockhaven model", opts = {}) {
  const M = makeModel(name, opts.scale || SCALE);
  object.updateMatrixWorld(true);
  const inv = opts.local ? new THREE.Matrix4().copy(object.matrixWorld).invert() : new THREE.Matrix4();
  const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3(), mat = new THREE.Matrix4();
  const visible = o => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
  // unnamed parts that something points at by name (an avatar's userData.head, userData.armL...) get that name
  const names = new Map();
  object.traverse(o => { for (const [k, v] of Object.entries(o.userData || {})) if (v?.isObject3D && !names.has(v)) names.set(v, k); });
  const nameOf = o => o.name || names.get(o) || "";
  const walk = (o, parent) => {
    if (M.full) return;
    let here = parent;
    // named groups (like an avatar's "head", "armL") become folders
    if (o !== object && o.children.length && nameOf(o) && !o.isMesh) here = M.group(nameOf(o), parent);
    if ((o.isMesh || o.isInstancedMesh) && o.geometry && visible(o) && !o.isSprite) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const m0 = mats[0] || {}, hex = m0.color ? "#" + m0.color.getHexString() : "#a3a3a3", a = m0.transparent ? Math.max(0.1, m0.opacity ?? 1) : 1;
      // (not invisible things, not the sky dome, and not see-through pictures stuck on things like an avatar's face:
      //  Blockbench would show them as solid grey boxes)
      if (!(m0.transparent && (m0.opacity ?? 1) < 0.05) && m0.side !== THREE.BackSide && !(m0.map && m0.transparent)) {
        const count = o.isInstancedMesh ? Math.min(o.count, 2000) : 1;
        for (let k = 0; k < count && !M.full; k++) {
          mat.copy(o.matrixWorld);
          if (o.isInstancedMesh) { const im = new THREE.Matrix4(); o.getMatrixAt(k, im); mat.multiply(im); }
          mat.premultiply(inv);
          const gp = o.geometry.parameters, isBox = o.geometry.type === "BoxGeometry";
          mat.decompose(pos, quat, scl);
          const nm = nameOf(o) || (isBox ? "Cube" : "Mesh");
          if (isBox && gp && scl.x > 0 && scl.y > 0 && scl.z > 0) {
            // a box: the centre of its geometry (it may be moved off the object's middle) and its size
            o.geometry.computeBoundingBox();
            const c = o.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(mat);
            M.cube(nm, c, new THREE.Vector3(gp.width * scl.x, gp.height * scl.y, gp.depth * scl.z), quat, hex, a, here);
          } else M.mesh(nm, o.geometry, mat, hex, a, here);
        }
      }
    }
    for (const c of o.children) walk(c, here);
  };
  walk(object, M.group(name));
  return { text: M.build(), count: M.elements.length, cut: M.full };
}

/** Saves the .bbmodel to the computer. */
export function downloadBB(result, name) {
  const file = (String(name || "blockhaven").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "blockhaven") + ".bbmodel";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([result.text], { type: "application/json" }));
  a.download = file;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return file;
}

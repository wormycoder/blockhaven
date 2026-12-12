// Materials, textures, 3D models and 2D sprites for Studio games.
//
// - Materials (part.mat): built-in surfaces like Wood, Brick or Metal. They're drawn on a canvas in the browser
//   (no image files), in light greys, and the part's color tints them.
// - Uploaded media live with the game in "assets": { id: { n: name, t: "image" | "model" | "sound", d: data, f: format } }
//     t "image": d is a picture (data URL). Use it as a part's texture (part.tex = name) or as a sprite (part.sprite = name).
//     t "model": d is a 3D model. f = "glb" (Blender / Blockbench glTF binary, data URL), "gltf" (glTF text),
//                "obj" (Wavefront OBJ text) or "bbmodel" (a Blockbench project file, JSON text). Used by part.model = name.
// - registerMedia(assets) must be called with the game's assets before its parts are drawn.
// The engine (partMesh in engine.js) calls into here, so materials and models look the same in Studio and in games.

// ---------------- materials ----------------
export const MATERIALS = {
  plastic: { n: "Plastic" }, smooth: { n: "Smooth Plastic" }, wood: { n: "Wood" }, planks: { n: "Wood Planks" },
  brick: { n: "Brick" }, cobble: { n: "Cobblestone" }, concrete: { n: "Concrete" }, slate: { n: "Slate" },
  grass: { n: "Grass" }, sand: { n: "Sand" }, metal: { n: "Metal", metal: 0.65, rough: 0.35 }, plate: { n: "Diamond Plate", metal: 0.6, rough: 0.4 },
  marble: { n: "Marble", rough: 0.25 }, ice: { n: "Ice", rough: 0.08 }, fabric: { n: "Fabric" }, foil: { n: "Foil", metal: 0.9, rough: 0.25 },
};
// Roblox material names (used by Advanced Studio's Material property) -> ours
export const ROBLOX_MATERIAL = {
  Plastic: "plastic", SmoothPlastic: "smooth", Wood: "wood", WoodPlanks: "planks", Brick: "brick", Cobblestone: "cobble",
  Concrete: "concrete", Slate: "slate", Grass: "grass", Sand: "sand", Metal: "metal", DiamondPlate: "plate",
  Marble: "marble", Ice: "ice", Fabric: "fabric", Foil: "foil",
};

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Draws a material's pattern (light greys, so the part color shows through). Same picture on every computer. */
export function drawMaterial(kind, size = 256) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const x = c.getContext("2d"), S = size, r = rng(kind.length * 977 + kind.charCodeAt(0));
  const fill = (col) => { x.fillStyle = col; x.fillRect(0, 0, S, S); };
  const speck = (n, a, sz = 2, dark = true) => { for (let i = 0; i < n; i++) { x.fillStyle = `rgba(${dark ? "0,0,0" : "255,255,255"},${a * (0.4 + r() * 0.6)})`; x.fillRect(r() * S, r() * S, sz * (0.5 + r()), sz * (0.5 + r())); } };
  switch (kind) {
    case "smooth": fill("#fff"); break;
    case "wood": {
      fill("#f2f2f2");
      for (let i = 0; i < 46; i++) { const y0 = r() * S; x.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.12})`; x.lineWidth = 1 + r() * 3; x.beginPath(); x.moveTo(0, y0); for (let px = 0; px <= S; px += 16) x.lineTo(px, y0 + Math.sin(px / 40 + i) * 4); x.stroke(); }
      for (let i = 0; i < 3; i++) { const kx = r() * S, ky = r() * S; x.strokeStyle = "rgba(0,0,0,.18)"; x.lineWidth = 2; x.beginPath(); x.ellipse(kx, ky, 14, 6, 0, 0, 7); x.stroke(); }
      break;
    }
    case "planks": {
      fill("#f0f0f0");
      const rows = 4;
      for (let row = 0; row < rows; row++) {
        const y0 = (row * S) / rows, off = (row % 2) * S / 2;
        x.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.07})`; x.fillRect(0, y0, S, S / rows);
        for (let i = 0; i < 10; i++) { x.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`; x.lineWidth = 1; const yy = y0 + r() * S / rows; x.beginPath(); x.moveTo(0, yy); x.lineTo(S, yy + (r() - 0.5) * 4); x.stroke(); }
        x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(0, y0, S, 3); x.fillRect((off + S * 0.75) % S, y0, 3, S / rows); x.fillRect(off % S, y0, 3, S / rows);
      }
      break;
    }
    case "brick": {
      fill("#d8d8d8");
      const bh = S / 8, bw = S / 4;
      for (let row = 0; row < 8; row++) for (let col = -1; col < 5; col++) {
        const bx = col * bw + (row % 2 ? bw / 2 : 0), by = row * bh;
        x.fillStyle = `rgb(${235 + r() * 20},${235 + r() * 20},${235 + r() * 20})`; x.fillRect(bx + 3, by + 3, bw - 6, bh - 6);
        x.fillStyle = "rgba(0,0,0,.06)"; x.fillRect(bx + 3, by + bh - 8, bw - 6, 5);
      }
      speck(500, 0.12);
      break;
    }
    case "cobble": {
      fill("#9a9a9a");
      for (let i = 0; i < 42; i++) {
        const cx = r() * S, cy = r() * S, rr = 14 + r() * 18, g = 200 + r() * 55;
        for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
          x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.ellipse(cx + ox, cy + oy, rr, rr * (0.7 + r() * 0.3), r() * 3, 0, 7); x.fill();
          x.strokeStyle = "rgba(0,0,0,.25)"; x.lineWidth = 2; x.stroke();
        }
      }
      break;
    }
    case "concrete": fill("#ececec"); speck(2600, 0.1, 2); speck(800, 0.25, 1, false); break;
    case "slate": {
      fill("#cfcfcf");
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.08})`; x.beginPath(); const y0 = r() * S; x.moveTo(0, y0); x.lineTo(S, y0 + (r() - 0.5) * 40); x.lineTo(S, y0 + 10 + r() * 20); x.lineTo(0, y0 + 14); x.fill(); }
      speck(900, 0.1);
      break;
    }
    case "grass": {
      fill("#e4e4e4");
      for (let i = 0; i < 2400; i++) { const gx = r() * S, gy = r() * S, l = 4 + r() * 8; x.strokeStyle = r() < 0.5 ? `rgba(0,0,0,${0.08 + r() * 0.12})` : `rgba(255,255,255,${0.2 + r() * 0.3})`; x.lineWidth = 1.2; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + (r() - 0.5) * 4, gy - l); x.stroke(); }
      break;
    }
    case "sand": fill("#f4f4f4"); speck(4000, 0.09, 1.6); speck(1200, 0.4, 1.2, false); for (let i = 0; i < 6; i++) { x.strokeStyle = "rgba(0,0,0,.05)"; x.lineWidth = 6; x.beginPath(); const y0 = r() * S; x.moveTo(0, y0); x.bezierCurveTo(S / 3, y0 - 20, S * 2 / 3, y0 + 20, S, y0); x.stroke(); } break;
    case "metal": case "foil": {
      fill(kind === "foil" ? "#f7f7f7" : "#e8e8e8");
      for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${0.05 + r() * 0.08})`; x.fillRect(0, r() * S, S, 1 + r() * 2); }
      if (kind === "foil") for (let i = 0; i < 60; i++) { x.strokeStyle = "rgba(0,0,0,.12)"; x.beginPath(); x.moveTo(r() * S, r() * S); x.lineTo(r() * S, r() * S); x.stroke(); }
      break;
    }
    case "plate": {
      fill("#dcdcdc");
      for (let gy = 0; gy < S; gy += 32) for (let gx = 0; gx < S; gx += 32) {
        const ox = (gy / 32) % 2 ? 16 : 0;
        x.save(); x.translate(gx + ox + 8, gy + 16); x.rotate(Math.PI / 4);
        x.fillStyle = "rgba(255,255,255,.75)"; x.fillRect(-9, -2.5, 18, 5); x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(-9, 2.5, 18, 2); x.restore();
      }
      break;
    }
    case "marble": {
      fill("#f8f8f8");
      for (let i = 0; i < 9; i++) { x.strokeStyle = `rgba(0,0,0,${0.06 + r() * 0.12})`; x.lineWidth = 1 + r() * 3; x.beginPath(); let px = r() * S, py = 0; x.moveTo(px, py); while (py < S) { px += (r() - 0.5) * 40; py += 10 + r() * 20; x.lineTo(px, py); } x.stroke(); }
      break;
    }
    case "ice": {
      fill("#ffffff");
      const g = x.createLinearGradient(0, 0, S, S); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(200,230,255,.35)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 14; i++) { x.strokeStyle = "rgba(120,160,200,.35)"; x.lineWidth = 1; x.beginPath(); let px = r() * S, py = r() * S; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (r() - 0.5) * 60; py += (r() - 0.5) * 60; x.lineTo(px, py); } x.stroke(); }
      break;
    }
    case "fabric": {
      fill("#eeeeee");
      for (let i = 0; i < S; i += 4) { x.fillStyle = "rgba(0,0,0,.07)"; x.fillRect(i, 0, 2, S); x.fillStyle = "rgba(255,255,255,.25)"; x.fillRect(0, i, S, 2); }
      speck(500, 0.05);
      break;
    }
    default: { // plastic: the classic studs-free block look (light edges)
      fill("#fff");
      x.fillStyle = "rgba(0,0,0,.08)"; x.fillRect(0, S - 12, S, 12); x.fillRect(S - 12, 0, 12, S);
      x.fillStyle = "rgba(255,255,255,.6)"; x.fillRect(0, 0, S, 8); x.fillRect(0, 0, 8, S);
    }
  }
  return c;
}
const matCache = {};
/** A repeating three.js texture for a material (shared, so clone it before changing repeat). */
export function materialTexture(THREE, kind) {
  if (!MATERIALS[kind]) kind = "plastic";
  if (matCache[kind]) return matCache[kind];
  const t = new THREE.CanvasTexture(drawMaterial(kind));
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return (matCache[kind] = t);
}
let swatchCache = {};
/** A small picture of a material (for menus). */
export function materialSwatch(kind, color = "#a3a8b3") {
  const k = kind + color;
  if (swatchCache[k]) return swatchCache[k];
  const c = document.createElement("canvas"); c.width = c.height = 48;
  const x = c.getContext("2d");
  x.fillStyle = color; x.fillRect(0, 0, 48, 48);
  x.globalCompositeOperation = "multiply"; x.drawImage(drawMaterial(kind, 96), 0, 0, 48, 48);
  return (swatchCache[k] = c.toDataURL());
}

// ---------------- the media registry ----------------
const byName = new Map();
/** Makes a game's uploaded pictures and models available to the parts that use them (by name). */
export function registerMedia(assets) {
  for (const a of Object.values(assets || {})) if (a && typeof a.n === "string" && typeof a.d === "string") {
    const old = byName.get(a.n);
    if (old && old.d !== a.d) { texCache.delete(a.n); modelCache.delete(a.n); }
    byName.set(a.n, a);
  }
}
export const mediaByName = n => byName.get(String(n || "").replace(/^asset:\/\//, "")) || null;

const texCache = new Map();
/** A three.js texture for an uploaded picture (empty until the picture has loaded). */
export function imageTexture(THREE, name) {
  const a = mediaByName(name);
  if (!a || a.t !== "image") return null;
  if (texCache.has(a.n)) return texCache.get(a.n);
  const t = new THREE.Texture();
  const img = new Image();
  img.onload = () => { t.image = img; t.needsUpdate = true; };
  img.src = a.d;
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if ((a.w || 64) <= 64) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; }   // keep small pixel art crisp
  texCache.set(a.n, t);
  return t;
}

// ---------------- 3D models ----------------
const modelCache = new Map();   // name -> Promise<Object3D> (the original; parts get clones)
const dataToBuffer = d => { const b = atob(d.split(",")[1] || ""); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };

async function parseModel(THREE, a) {
  if (a.f === "bbmodel") return buildBBModel(THREE, JSON.parse(a.d));
  if (a.f === "mesh") {
    // Mesh art made in Studio's Mesh editor (see meshart.js / meshedit.js)
    const { decodeMesh, meshObject } = await import("./meshart.js");
    const m = decodeMesh(JSON.parse(a.d));
    if (!m) throw new Error("broken mesh art");
    const g = new THREE.Group(); g.add(meshObject(THREE, m));
    return g;
  }
  if (a.f === "obj") {
    const { OBJLoader } = await import("three/addons/loaders/OBJLoader.js");
    const g = new OBJLoader().parse(a.d);
    g.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshLambertMaterial({ color: "#c8ccd6" }); o.userData.tint = true; } });
    return g;
  }
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const src = a.f === "glb" ? dataToBuffer(a.d) : a.d;
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(src, "", res, rej));
  return gltf.scene;
}
/** The model for an asset name (a fresh copy every call). Resolves to null if it can't be loaded. */
export async function loadModel(THREE, name) {
  const a = mediaByName(name);
  if (!a || a.t !== "model") return null;
  if (!modelCache.has(a.n)) modelCache.set(a.n, parseModel(THREE, a).catch(e => { console.warn("Couldn't load model", a.n, e); return null; }));
  const m = await modelCache.get(a.n);
  return m ? m.clone(true) : null;
}

/**
 * Blockbench project (.bbmodel) -> three.js group. Every cube becomes a box with its own texture corners,
 * 16 Blockbench units = 1 stud. (Blockbench can also export glTF, which works too.)
 */
function buildBBModel(THREE, bb) {
  const group = new THREE.Group();
  const W = bb.resolution?.width || 16, H = bb.resolution?.height || 16;
  const mats = (bb.textures || []).map(tx => {
    const t = new THREE.Texture(); const img = new Image();
    img.onload = () => { t.image = img; t.needsUpdate = true; };
    img.src = tx.source || "";
    t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  });
  const blank = new THREE.MeshLambertMaterial({ color: "#c8ccd6" }), none = new THREE.MeshBasicMaterial({ visible: false });
  // three.js box faces: +x, -x, +y, -y, +z, -z  ->  Blockbench faces: east, west, up, down, south, north
  const FACE = ["east", "west", "up", "down", "south", "north"];
  for (const el of bb.elements || []) {
    if (el.type && el.type !== "cube") continue;
    const inf = el.inflate || 0;
    const from = el.from.map(v => v - inf), to = el.to.map(v => v + inf);
    const size = [0, 1, 2].map(i => Math.max(0.001, to[i] - from[i]));
    const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const uv = geo.attributes.uv, materials = [];
    FACE.forEach((fname, fi) => {
      const f = el.faces?.[fname];
      geo.groups[fi].materialIndex = fi;
      if (!f || f.texture === null || f.texture === undefined) { materials.push(f ? blank : none); return; }
      materials.push(mats[f.texture] || blank);
      const [u1, v1, u2, v2] = f.uv || [0, 0, W, H];
      let corners = [[u1 / W, 1 - v1 / H], [u2 / W, 1 - v1 / H], [u1 / W, 1 - v2 / H], [u2 / W, 1 - v2 / H]];
      const rot = ((f.rotation || 0) / 90) % 4;
      for (let k = 0; k < rot; k++) corners = [corners[2], corners[0], corners[3], corners[1]];
      for (let k = 0; k < 4; k++) uv.setXY(fi * 4 + k, corners[k][0], corners[k][1]);
    });
    uv.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, materials);
    // turn the cube around its pivot ("origin")
    const origin = el.origin || el.rotation?.origin || [0, 0, 0];
    const pivot = new THREE.Group();
    pivot.position.set(origin[0], origin[1], origin[2]);
    if (Array.isArray(el.rotation)) pivot.rotation.set(el.rotation[0] * Math.PI / 180, el.rotation[1] * Math.PI / 180, el.rotation[2] * Math.PI / 180, "ZYX");
    else if (el.rotation?.angle) { const ax = { x: "x", y: "y", z: "z" }[el.rotation.axis] || "y"; pivot.rotation[ax] = el.rotation.angle * Math.PI / 180; }
    mesh.position.set((from[0] + to[0]) / 2 - origin[0], (from[1] + to[1]) / 2 - origin[1], (from[2] + to[2]) / 2 - origin[2]);
    pivot.add(mesh); group.add(pivot);
  }
  group.scale.setScalar(1 / 16);
  const wrap = new THREE.Group(); wrap.add(group);
  return wrap;
}

/**
 * Builds the mesh for a part that shows a model: an invisible box (so clicks and the Studio tools still work)
 * with the model stretched to fill it, like a Roblox MeshPart.
 */
export function modelPartMesh(THREE, p) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, p.d), new THREE.MeshBasicMaterial({ color: "#7c8cff", wireframe: true, transparent: true, opacity: 0.5 }));
  loadModel(THREE, p.model).then(m => {
    if (!m) return;
    const b = new THREE.Box3().setFromObject(m), sz = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
    const holder = new THREE.Group();
    m.position.sub(c);
    holder.add(m);
    holder.scale.set(p.w / Math.max(sz.x, 0.001), p.h / Math.max(sz.y, 0.001), p.d / Math.max(sz.z, 0.001));
    m.traverse(o => {
      const tint = o.userData?.tint;  // OBJ models have no colors of their own, so they take the part's color
      o.userData = box.userData;      // clicks on the model select the part
      if (o.isMesh) { o.castShadow = o.receiveShadow = true; if (tint) { o.material = o.material.clone(); o.material.color.set(p.c); } }
    });
    box.material.visible = false;
    box.add(holder);
  });
  box.castShadow = false;
  return box;
}
/** A flat picture standing in the world (a 2D model / decal). p.bb = always face the camera. */
export function spritePartMesh(THREE, p) {
  const tex = imageTexture(THREE, p.sprite);
  if (p.bb) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.05, color: "#ffffff" }));
    s.scale.set(p.w, p.h, 1);
    // a (hidden) box so Studio can still click and move it
    const box = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, Math.max(0.05, p.d)), new THREE.MeshBasicMaterial({ visible: false }));
    box.add(s);
    return box;
  }
  const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), mat);
  const box = new THREE.Mesh(new THREE.BoxGeometry(p.w, p.h, Math.max(0.05, p.d)), new THREE.MeshBasicMaterial({ visible: false }));
  box.add(plane);
  return box;
}

// ---------------- uploading ----------------
export const MAX_MODEL = 3 * 1024 * 1024;   // one model file
export const MODEL_EXT = ["glb", "gltf", "obj", "bbmodel"];
export const IMAGE_MAX = 512;
const readAs = (file, kind) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("Couldn't read that file.")); kind === "text" ? r.readAsText(file) : r.readAsDataURL(file); });
export const cleanAssetName = s => String(s || "asset").replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_").slice(0, 40) || "asset";

/** Picture file -> a WebP/PNG data URL no bigger than IMAGE_MAX (keeps pixel art sharp). */
export async function readImage(file) {
  const url = await readAs(file, "data");
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That picture couldn't be opened.")); i.src = url; });
  const k = Math.min(1, IMAGE_MAX / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = k < 1 && img.width > 64;
  x.drawImage(img, 0, 0, c.width, c.height);
  let out = c.toDataURL("image/webp", 0.88);
  if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/png");
  return { t: "image", d: out, w: c.width, h: c.height };
}
/** A 3D model file (.glb, .gltf, .obj, .bbmodel) -> asset data. Throws a friendly message if it can't be used. */
export async function readModel(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (!MODEL_EXT.includes(ext)) throw new Error(`${file.name}: 3D models can be .glb, .gltf, .obj or .bbmodel files.`);
  if (file.size > MAX_MODEL) throw new Error(`${file.name} is too big (models can be up to 3 MB). Try lowering the detail, or export as .glb.`);
  if (ext === "glb") return { t: "model", f: "glb", d: await readAs(file, "data") };
  const text = await readAs(file, "text");
  if (ext === "gltf") {
    let j; try { j = JSON.parse(text); } catch { throw new Error(`${file.name} isn't a valid glTF file.`); }
    if ((j.buffers || []).some(b => b.uri && !b.uri.startsWith("data:"))) throw new Error(`${file.name} uses a separate .bin file. In Blender, export as "glTF Binary (.glb)" instead.`);
    return { t: "model", f: "gltf", d: text };
  }
  if (ext === "bbmodel") {
    let j; try { j = JSON.parse(text); } catch { throw new Error(`${file.name} isn't a valid Blockbench file.`); }
    if (!Array.isArray(j.elements) || !j.elements.length) throw new Error(`${file.name} has no cubes in it.`);
    // keep only what we draw (cubes + textures), so the file stays small
    const slim = { resolution: j.resolution, elements: j.elements.filter(e => !e.type || e.type === "cube").map(e => ({ from: e.from, to: e.to, origin: e.origin, rotation: e.rotation, inflate: e.inflate, faces: e.faces })), textures: (j.textures || []).map(t => ({ source: t.source })) };
    return { t: "model", f: "bbmodel", d: JSON.stringify(slim) };
  }
  return { t: "model", f: "obj", d: text };
}
/** Any supported file -> asset (pictures and models). */
export async function readMediaFile(file) {
  if (file.type.startsWith("image/")) return readImage(file);
  return readModel(file);
}
export const MEDIA_ACCEPT = "image/*,.glb,.gltf,.obj,.bbmodel";
/** Adds a file to a game's assets with a unique name. Returns the new asset { id, n, ... }. */
export async function addMedia(assets, file, maxTotal = 9 * 1024 * 1024) {
  const a = await readMediaFile(file);
  const used = Object.values(assets || {}).reduce((n, x) => n + (x?.d?.length || 0), 0);
  if (used + a.d.length > maxTotal) throw new Error("This game's uploads are full (about 9 MB). Delete some first.");
  let name = cleanAssetName(file.name), n = 2;
  const taken = new Set(Object.values(assets).map(x => x.n));
  while (taken.has(name)) name = cleanAssetName(file.name) + "_" + n++;
  const id = Math.random().toString(36).slice(2, 10);
  assets[id] = { n: name, ...a };
  registerMedia({ [id]: assets[id] });
  return { id, ...assets[id] };
}
/** The natural size (in studs) of a model, so a new model part starts at a sensible size. */
export async function modelSize(THREE, name) {
  const m = await loadModel(THREE, name);
  if (!m) return [4, 4, 4];
  const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
  let k = 1; const big = Math.max(s.x, s.y, s.z);
  if (big < 2) k = 4 / Math.max(big, 0.001); else if (big > 60) k = 30 / big;
  return [s.x, s.y, s.z].map(v => Math.max(0.2, Math.round(v * k * 100) / 100));
}

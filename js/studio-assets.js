// Advanced Studio files:
//  - Assets: pictures and sounds you upload into a game. Scripts and properties use them as "asset://Name".
//  - Save to file: download one object (a model, a GUI, a script...) so you can reuse it in another game.
//  - Insert from file: add an object file, a .lua script, a picture/sound, or a Roblox .rbxmx model.
// Assets are kept with the game as data URLs (the file's bytes written as text), so they need no other hosting.
import { uid } from "./studio-tree.js";
import { esc, toast } from "./ui.js";
import { readModel, registerMedia, MODEL_EXT } from "./media.js";

export const MAX_IMAGE = 512;               // pictures are shrunk to fit in 512 x 512
export const MAX_SOUND = 1.5 * 1024 * 1024; // sounds up to 1.5 MB
export const MAX_TOTAL = 9 * 1024 * 1024;   // all assets in one game

const cleanName = s => String(s || "asset").replace(/\.[^.]+$/, "").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "_").slice(0, 40) || "asset";
export const assetBytes = assets => Object.values(assets || {}).reduce((n, a) => n + (a?.d?.length || 0), 0);

function readAs(file, kind) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result); r.onerror = () => rej(new Error("Couldn't read that file."));
    kind === "text" ? r.readAsText(file) : r.readAsDataURL(file);
  });
}
/** Picture file -> smaller WebP (or PNG) data URL. */
async function shrinkImage(file) {
  const url = await readAs(file, "data");
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That picture couldn't be opened.")); i.src = url; });
  const k = Math.min(1, MAX_IMAGE / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext("2d");
  x.imageSmoothingEnabled = k < 1 && img.width > 64; // keep pixel art sharp
  x.drawImage(img, 0, 0, c.width, c.height);
  let out = c.toDataURL("image/webp", 0.85);
  if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/png");
  return { d: out, w: c.width, h: c.height };
}
/** Adds a picture or sound file to assets. Returns the asset's name. */
export async function addAssetFile(assets, file) {
  const isImg = file.type.startsWith("image/"), isSnd = file.type.startsWith("audio/");
  const isModel = MODEL_EXT.includes(file.name.split(".").pop().toLowerCase());
  if (!isImg && !isSnd && !isModel) throw new Error(`${file.name} isn't a picture, a sound or a 3D model (.glb, .gltf, .obj, .bbmodel).`);
  let a;
  if (isModel) a = await readModel(file);
  else if (isImg) { const r = await shrinkImage(file); a = { t: "image", d: r.d, w: r.w, h: r.h }; }
  else {
    if (file.size > MAX_SOUND) throw new Error(`${file.name} is too big (sounds can be up to 1.5 MB). Try a shorter clip or a smaller .mp3.`);
    a = { t: "sound", d: await readAs(file, "data") };
  }
  if (assetBytes(assets) + a.d.length > MAX_TOTAL) throw new Error("This game's assets are full (about 9 MB). Delete some first.");
  let name = cleanName(file.name), n = 2;
  const taken = new Set(Object.values(assets).map(x => x.n));
  while (taken.has(name)) name = cleanName(file.name) + "_" + n++;
  const id = uid();
  assets[id] = { n: name, ...a };
  registerMedia({ [id]: assets[id] });
  return name;
}

/** The Assets window. ctx = { assets, changed(), showModal(html), hideModal() } */
export function openAssets(ctx) {
  const draw = () => {
    const list = Object.entries(ctx.assets).sort((a, b) => a[1].n.localeCompare(b[1].n));
    const used = assetBytes(ctx.assets);
    ctx.showModal(`<h2 class="st-mh">Assets</h2>
      <p class="pe-note">Upload pictures, sounds and 3D models (.glb / .gltf from Blender or Blockbench, .obj, or a Blockbench .bbmodel). Put a model in a <b>MeshPart</b> (its MeshId), or a picture on any part (its TextureID).<br>Upload pictures and sounds to use in this game. Use them by name, for example
      <code>image.Image = "asset://Logo"</code>, <code>sound.SoundId = "asset://Music"</code> or a Decal's Texture. Pictures are shrunk to ${MAX_IMAGE}px.</p>
      <label class="btn btn-primary as-up">⬆ Upload pictures, sounds or 3D models<input type="file" accept="image/*,audio/*,.glb,.gltf,.obj,.bbmodel" multiple hidden></label>
      <div class="as-list">${list.length ? list.map(([id, a]) => `<div class="as-row">
        <div class="as-prev">${a.t === "image" ? `<img src="${a.d}" alt="">` : a.t === "model" ? (a.f === "mesh" ? "🔷" : "🧊") : "🔊"}</div>
        <div class="as-info"><b>${esc(a.n)}</b><code>asset://${esc(a.n)}</code>${a.t === "sound" ? `<audio controls src="${a.d}"></audio>` : a.t === "model" ? `<span class="muted">${a.f === "mesh" ? "Mesh art (🔷 Mesh art to make one; edit it from its MeshPart)" : "3D model · " + esc(a.f)} · ${(a.d.length / 1024).toFixed(0)} KB</span>` : `<span class="muted">${a.w}×${a.h}</span>`}</div>
        <div class="as-btns"><button class="st-btn small" data-copy="${esc(a.n)}">Copy name</button><button class="st-btn small" data-ren="${id}">Rename</button><button class="st-btn small st-danger" data-del="${id}">Delete</button></div>
      </div>`).join("") : `<p class="muted" style="font-weight:700">No assets yet.</p>`}</div>
      <p class="muted" style="font-size:13px;font-weight:600">${(used / 1024 / 1024).toFixed(2)} MB of ${MAX_TOTAL / 1024 / 1024} MB used</p>
      <div class="st-btns"><button class="btn btn-ghost" data-close>Done</button></div>`, true);
    const m = document.getElementById("modal");
    m.querySelector(".as-up input").onchange = async e => {
      for (const f of e.target.files) {
        try { const name = await addAssetFile(ctx.assets, f); toast(`Added asset://${esc(name)}`); ctx.changed(); }
        catch (err) { toast(esc(err.message), "err"); }
      }
      draw();
    };
    m.querySelectorAll("[data-copy]").forEach(b => (b.onclick = () => { navigator.clipboard?.writeText("asset://" + b.dataset.copy); toast("Copied!"); }));
    m.querySelectorAll("[data-del]").forEach(b => (b.onclick = () => { if (!confirm("Delete this asset? Things using it will go blank.")) return; delete ctx.assets[b.dataset.del]; ctx.changed(); draw(); }));
    m.querySelectorAll("[data-ren]").forEach(b => (b.onclick = () => {
      const a = ctx.assets[b.dataset.ren];
      const nn = cleanName(prompt("New name (letters, numbers, _ and -):", a.n) || "");
      if (!nn || nn === a.n) return;
      if (Object.values(ctx.assets).some(x => x.n === nn)) return toast("Another asset already has that name.", "err");
      a.n = nn; ctx.changed(); draw();
    }));
  };
  draw();
}

// ---------------- one object to / from a file ----------------
const SUFFIX = { Script: ".server.lua", LocalScript: ".client.lua", ModuleScript: ".lua" };
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
/** Download a node: scripts as .lua files, everything else as name.bhmodel.json (with the assets it uses). */
export function saveNodeFile(node, assets) {
  const base = cleanName(node.n || node.c);
  if (SUFFIX[node.c] && !(node.k || []).length) {
    download(base + SUFFIX[node.c], node.s || "", "text/plain");
    return base + SUFFIX[node.c];
  }
  const text = JSON.stringify(node);
  const usedAssets = {};
  for (const [id, a] of Object.entries(assets || {})) if (text.includes("asset://" + a.n)) usedAssets[id] = a;
  download(base + ".bhmodel.json", JSON.stringify({ blockhaven: "model", v: 1, node, assets: usedAssets }, null, 1), "application/json");
  return base + ".bhmodel.json";
}
// fresh ids for an inserted copy (and links between its parts updated to match)
function reId(node) {
  const map = {};
  const walk = n => { const id = uid(); if (n.i) map[n.i] = id; n.i = id; (n.k || []).forEach(walk); };
  walk(node);
  const fix = n => { for (const [k, v] of Object.entries(n.p || {})) if (typeof v === "string" && map[v]) n.p[k] = map[v]; (n.k || []).forEach(fix); };
  fix(node);
  return node;
}
/**
 * Read a file the player picked and turn it into a node to insert. Returns { node } or { asset } (or throws).
 * Works with: .bhmodel.json (from Save to file), .lua / .luau / .txt scripts, pictures, sounds and Roblox .rbxmx models.
 */
export async function readInsertFile(file, assets) {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("image/") || file.type.startsWith("audio/")) return { asset: await addAssetFile(assets, file) };
  if (file.size > 12 * 1024 * 1024) throw new Error("That file is too big.");
  if (/\.(lua|luau|txt)$/.test(name)) {
    const src = await readAs(file, "text");
    const cls = /\.client\.(lua|luau)$/.test(name) ? "LocalScript" : /\.(module)\.(lua|luau)$/.test(name) ? "ModuleScript" : /\.server\.(lua|luau)$/.test(name) ? "Script" : "Script";
    return { node: { i: uid(), c: cls, n: cleanName(file.name.replace(/\.(client|server|module)\.(lua|luau)$/i, "")), s: src } };
  }
  if (name.endsWith(".rbxm")) throw new Error("Binary .rbxm files can't be read here. In Roblox Studio, right-click the object → Save to File → choose the .rbxmx type.");
  if (name.endsWith(".rbxmx") || name.endsWith(".rbxlx")) {
    const node = rbxmxToNode(await readAs(file, "text"));
    if (!node) throw new Error("No objects were found in that Roblox file.");
    return { node: reId(node) };
  }
  let f;
  try { f = JSON.parse(await readAs(file, "text")); } catch { throw new Error("That file isn't a Blockhaven object, a script or a picture."); }
  if (!f || f.blockhaven !== "model" || !f.node || typeof f.node !== "object") throw new Error("That file isn't a Blockhaven object file.");
  // bring its assets along (renamed if a different one already has the name)
  let text = JSON.stringify(f.node);
  for (const a of Object.values(f.assets || {})) {
    if (!a || typeof a.d !== "string" || !a.n) continue;
    const same = Object.values(assets).find(x => x.n === a.n);
    if (same && same.d === a.d) continue;
    let n2 = a.n, k = 2;
    while (Object.values(assets).some(x => x.n === n2)) n2 = a.n + "_" + k++;
    if (assetBytes(assets) + a.d.length > MAX_TOTAL) { toast("Some pictures/sounds didn't fit in this game's assets.", "err"); break; }
    assets[uid()] = { ...a, n: n2 };
    if (n2 !== a.n) text = text.split("asset://" + a.n).join("asset://" + n2);
  }
  return { node: reId(JSON.parse(text)) };
}

// ---------------- Roblox .rbxmx (XML) models ----------------
// Roblox Studio can save any object as an .rbxmx file (right-click → Save to File). This reads the common
// property types (numbers, text, Vector3, CFrame, colours, UDim2, scripts' Source) of the classes Blockhaven knows.
const MATERIAL = { 256: "Plastic", 272: "SmoothPlastic", 288: "Neon", 512: "Wood", 528: "Wood", 784: "Concrete", 1040: "Metal", 1056: "Metal", 1088: "Metal", 1280: "Grass", 1568: "Glass", 1584: "Glass" };
const SHAPE = { 0: "Ball", 1: "Block", 2: "Cylinder", 3: "Wedge", 4: "CornerWedge" };
const RENAME = { size: "Size", Color3uint8: "Color", BrickColor: null, Locked: null, formFactorRaw: null, Velocity: null, RotVelocity: null, AttributesSerialize: null, Tags: null, SourceAssetId: null, UniqueId: null, HistoryId: null, LinkedSource: null, ScriptGuid: null };
const ENUM_PROPS = {
  TextXAlignment: ["Left", "Right", "Center"], TextYAlignment: ["Top", "Center", "Bottom"], ScaleType: ["Stretch", "Slice", "Tile", "Fit", "Crop"],
  FillDirection: ["Horizontal", "Vertical"], HorizontalAlignment: ["Center", "Left", "Right"], VerticalAlignment: ["Center", "Top", "Bottom"], SortOrder: ["Name", "Custom", "LayoutOrder"],
  AutomaticSize: ["None", "X", "Y", "XY"], ApplyStrokeMode: ["Contextual", "Border"], Face: ["Right", "Top", "Back", "Left", "Bottom", "Front"], EmissionDirection: ["Right", "Top", "Back", "Left", "Bottom", "Front"],
  MeshType: ["Head", "Torso", "Wedge", "Sphere", "Cylinder", "FileMesh", "Brick"], ScrollingDirection: [null, "X", "Y", null, "XY"],
};
const FONT_ENUM = ["Legacy", "Arial", "ArialBold", "SourceSans", "SourceSansBold", "SourceSansLight", "SourceSansItalic", "Bodoni", "Garamond", "Cartoon", "Code", "Highway", "SciFi", "Arcade", "Fantasy", "Antique",
  "SourceSansSemibold", "Gotham", "GothamMedium", "GothamBold", "GothamBlack", "AmaticSC", "Bangers", "Creepster", "DenkOne", "Fondamento", "FredokaOne", "GrenzeGotisch", "IndieFlower", "JosefinSans",
  "Jura", "Kalam", "LuckiestGuy", "Merriweather", "Michroma", "Nunito", "Oswald", "PatrickHand", "PermanentMarker", "Roboto", "RobotoCondensed", "RobotoMono", "Sarpanch", "SpecialElite", "TitilliumWeb", "Ubuntu"];
const D2R = Math.PI / 180;
// rotation matrix (row by row) -> Orientation in degrees (turned around Y, then X, then Z)
function orientation(m) {
  const x = Math.asin(Math.max(-1, Math.min(1, -m[5])));
  const y = Math.atan2(m[2], m[8]), z = Math.atan2(m[3], m[4]);
  const r = v => Math.round((v / D2R) * 1000) / 1000 || 0;
  return [r(x), r(y), r(z)];
}
const hex2 = n => n.toString(16).padStart(2, "0");
export function rbxmxToNode(xml) {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw new Error("That Roblox file couldn't be read.");
  const kids = [...doc.documentElement.children].filter(e => e.tagName === "Item");
  const num = (el, tag) => parseFloat(el.getElementsByTagName(tag)[0]?.textContent || "0") || 0;
  const conv = it => {
    const cls = it.getAttribute("class");
    const node = { i: uid(), c: cls, n: cls, p: {}, k: [] };
    const props = [...(it.querySelector(":scope > Properties")?.children || [])];
    for (const el of props) {
      let key = el.getAttribute("name");
      if (key in RENAME) { key = RENAME[key]; if (!key) continue; }
      const tag = el.tagName;
      const text = el.textContent;
      if (key === "Name") { node.n = text.slice(0, 50); continue; }
      if (tag === "ProtectedString" && key === "Source") { node.s = text; continue; }
      if (tag === "bool") node.p[key] = text.trim() === "true";
      else if (["float", "double", "int", "int64"].includes(tag)) node.p[key] = parseFloat(text) || 0;
      else if (tag === "string" || tag === "Content") node.p[key] = (el.querySelector("url")?.textContent ?? text).trim();
      else if (tag === "Vector3") node.p[key] = ["X", "Y", "Z"].map(t => num(el, t));
      else if (tag === "Vector2") node.p[key] = ["X", "Y"].map(t => num(el, t));
      else if (tag === "UDim2") node.p[key] = ["XS", "XO", "YS", "YO"].map(t => num(el, t));
      else if (tag === "UDim") node.p[key] = ["S", "O"].map(t => num(el, t));
      else if (tag === "Color3") node.p[key] = "#" + ["R", "G", "B"].map(t => hex2(Math.round(Math.max(0, Math.min(1, num(el, t))) * 255))).join("");
      else if (tag === "Color3uint8") { const v = parseInt(text) >>> 0; node.p[key] = "#" + hex2((v >> 16) & 255) + hex2((v >> 8) & 255) + hex2(v & 255); }
      else if (tag === "CoordinateFrame" && (key === "CFrame" || key === "CoordinateFrame")) {
        const m = ["R00", "R01", "R02", "R10", "R11", "R12", "R20", "R21", "R22"].map(t => num(el, t));
        node.p.Position = ["X", "Y", "Z"].map(t => num(el, t));
        node.p.Orientation = orientation(m);
      } else if (tag === "token") {
        const v = parseInt(text) || 0;
        if (key === "Material") node.p.Material = MATERIAL[v] || "Plastic";
        else if (key === "shape" || key === "Shape") node.p.Shape = SHAPE[v] || "Block";
        else if (key === "Font") node.p.Font = FONT_ENUM[v] || "SourceSans";
        else if (ENUM_PROPS[key]?.[v]) node.p[key] = ENUM_PROPS[key][v];
      } else if (tag === "Font" && key === "FontFace") {
        const fam = el.querySelector("Family url")?.textContent || "";
        const m = fam.match(/families\/(\w+)\.json/);
        const weight = parseInt(el.querySelector("Weight")?.textContent || "400");
        if (m) node.p.Font = FONT_ENUM.includes(m[1] + (weight >= 700 ? "Bold" : "")) ? m[1] + (weight >= 700 ? "Bold" : "") : FONT_ENUM.includes(m[1]) ? m[1] : "SourceSans";
      }
    }
    if (node.p.Shape === "Block") delete node.p.Shape;
    // parts in Blockhaven need these
    if (["Part", "WedgePart", "CornerWedgePart", "MeshPart", "TrussPart", "SpawnLocation", "Seat", "VehicleSeat", "UnionOperation"].includes(cls)) {
      if (cls === "UnionOperation" || cls === "VehicleSeat") node.c = cls === "VehicleSeat" ? "Seat" : "Part";
      node.p.Behavior = cls === "SpawnLocation" ? "Spawn" : "None";
      if (node.p.Anchored == null) node.p.Anchored = false;
    }
    if (!Object.keys(node.p).length) delete node.p;
    node.k = [...it.querySelectorAll(":scope > Item")].map(conv);
    return node;
  };
  const nodes = kids.map(conv);
  if (!nodes.length) return null;
  if (nodes.length === 1) return nodes[0];
  return { i: uid(), c: "Model", n: "Imported", k: nodes };
}

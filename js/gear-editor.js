// 🧊 Uploading your own 3D models (Blockbench .bbmodel or .obj) to wear on your avatar.
// Opened from the Avatar page → 3D Gear → My uploads. See gear.js for how models are read and worn.
//
// How it works:
//  1. Pick your file(s). A .bbmodel has its textures inside it. For an .obj you can also pick its .mtl file
//     (colors) and texture pictures at the same time.
//  2. The file is turned into Blockhaven's small model format (parseBBModel / parseOBJ in gear.js).
//  3. Choose where it goes (slot), then size, move and turn it while watching the 3D preview.
//  4. Save: it's stored in the database at gear/{your uid}/{id}, so everyone sees it on you in games.
// Or make one right here with points and faces (the Mesh editor, meshedit.js): no Blockbench needed.
// meshToGear turns the mesh into the same small format (one colored mesh per color) and keeps the mesh
// itself in data.mesh, so you can open it in the Mesh editor again later.
import { db, ref, set, push } from "./firebase.js";
import { preview3D } from "./avatar3d.js";
import { fixA } from "./avatar.js";
import { SLOTS, parseBBModel, parseOBJ, defaultPlace, setTempGear, forgetGear } from "./gear.js";
import { esc, toast } from "./ui.js";
import { encodeMesh, decodeMesh, triangles, meshBounds, SHAPES3D } from "./meshart.js";
import { openMeshEditor } from "./meshedit.js";

export const GEAR_MESH_LIMIT = { v: 2500, f: 5000 };   // keeps the saved model well under the 1 MB limit
const r3 = v => Math.round(v * 1000) / 1000;
/** Mesh (points + faces) -> our gear model format. */
export function meshToGear(m) {
  const groups = new Map();   // color -> { p, i, at }
  for (const [a, b, c, fi] of triangles(m)) {
    const col = m.pal[m.F[fi].c] || "#b8c0cc";
    if (!groups.has(col)) groups.set(col, { p: [], i: [], at: new Map() });
    const g = groups.get(col);
    for (const vi of [a, b, c]) {
      // smooth: corners are shared, so the lighting blends across faces. Flat: every triangle gets its own corners.
      if (m.smooth && g.at.has(vi)) { g.i.push(g.at.get(vi)); continue; }
      const n = g.p.length / 3; g.p.push(...m.V[vi].map(r3)); g.i.push(n);
      if (m.smooth) g.at.set(vi, n);
    }
  }
  const root = { n: "", o: [0, 0, 0], r: [0, 0, 0], c: [], ch: [], m: [...groups].map(([col, g]) => ({ p: g.p, uv: null, i: g.i, col, t: -1 })) };
  const { lo, hi } = meshBounds(m);
  return { v: 1, k: "mesh", tex: [], tw: [], root, box: [...lo, ...hi].map(r3), mesh: encodeMesh(m) };
}
// a new piece of gear starts as a simple colored cube
const startGear = () => { const c = SHAPES3D.cube(0); return { V: c.V.map(p => p.map(x => x * 2)), F: c.F, pal: ["#4f7cff"], smooth: false }; };

const MAX_CHARS = 1000000;   // (same limit as database.rules.json)
const readText = f => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsText(f); });
const readURL = f => new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = bad; r.readAsDataURL(f); });

/**
 * Open the uploader. avatar: the look to preview on. existing: { id, name, slot, place, data } to edit a saved upload.
 * onSaved(key) is called with "u:{uid}/{id}" after saving.
 */
export function openGearUploader(user, avatar, existing, onSaved, opts = {}) {
  const m = document.createElement("div");
  m.className = "ge-modal";
  m.innerHTML = `<div class="ge-box">
    <div class="ge-head"><h2>${existing ? "Edit your model" : opts.make ? "Make 3D gear" : "Upload a 3D model"}</h2><button class="ge-x" data-close>✕</button></div>
    <div class="ge-body">
      <div class="ge-view" id="ge-view"><div class="ge-empty">Pick a Blockbench (.bbmodel) or .obj file to see it here</div></div>
      <div class="ge-side">
        <label class="ge-file ${existing ? "hidden" : ""}"><input type="file" id="ge-file" multiple accept=".bbmodel,.obj,.mtl,.png,.jpg,.jpeg,.webp"><b>📂 Choose file(s)</b><small>.bbmodel, or .obj (+ .mtl + pictures)</small></label>
        <button class="ge-file ge-make ${existing && existing.data?.k !== "mesh" ? "hidden" : ""}" id="ge-make" type="button"><b>🔷 ${existing ? "Change its shape" : "Make one with points"}</b><small>Build it here out of points and faces. No other app needed.</small></button>
        <p class="ge-stats" id="ge-stats">${existing ? "Change where it sits, then save." : ""}</p>
        <label class="ge-f">Name <input id="ge-name" maxlength="40" placeholder="My cool backpack" value="${esc(existing?.name || "")}"></label>
        <label class="ge-f">Where it goes <select id="ge-slot">${Object.entries(SLOTS).map(([k, v]) => `<option value="${k}" ${(existing?.slot || "back") === k ? "selected" : ""}>${esc(v.n)}</option>`).join("")}</select></label>
        <p class="ge-tip" id="ge-tip"></p>
        <div class="ge-sl"><span>Size</span><input type="range" id="ge-s" min="-5" max="3" step="0.01"><input type="number" id="ge-sn" step="any"></div>
        ${["x", "y", "z"].map((a, i) => `<div class="ge-sl"><span>${["Move side", "Move up", "Move forward"][i]}</span><input type="range" id="ge-${a}" min="-2.5" max="2.5" step="0.01"><input type="number" id="ge-${a}n" step="any"></div>`).join("")}
        ${["rx", "ry", "rz"].map((a, i) => `<div class="ge-sl"><span>${["Tip forward", "Turn around", "Tilt"][i]}</span><input type="range" id="ge-${a}" min="-180" max="180" step="1"><input type="number" id="ge-${a}n" step="any"></div>`).join("")}
        <div class="ge-row"><button class="btn btn-ghost btn-sm" id="ge-reset">Reset placement</button><button class="btn btn-ghost btn-sm" id="ge-turn">Turn 180°</button></div>
        <div class="ge-row"><button class="btn btn-green" id="ge-save" ${existing ? "" : "disabled"}>Save</button><button class="btn btn-ghost" data-close>Cancel</button></div>
      </div>
    </div></div>`;
  document.body.appendChild(m);
  const $ = id => m.querySelector("#" + id);
  let data = existing?.data || null, place = existing?.place ? { ...existing.place } : null, view = null;
  const KEY = "t:edit";
  const TIPS = {
    body: "Whole avatar: your normal body is hidden. In Blockbench, name your groups <b>head</b>, <b>body</b>, <b>left_arm</b>, <b>right_arm</b>, <b>left_leg</b>, <b>right_leg</b> so they move with animations.",
    back: "Back: things like backpacks, wings and capes.", feet: "Feet: one copy goes on each foot.",
    chest: "Chest: sits on the front of your chest, like a badge, a logo or an armor plate.",
    torso: "Torso: your normal torso is hidden and this goes in its place. Your head, arms and legs stay, and it moves with you.",
  };
  const slot = () => $("ge-slot").value;
  function refresh() {
    $("ge-tip").innerHTML = TIPS[slot()] || "";
    if (!data) return;
    const p = place;
    $("ge-s").value = Math.log2(p.s); $("ge-sn").value = +p.s.toFixed(4);
    for (const a of ["x", "y", "z", "rx", "ry", "rz"]) { $("ge-" + a).value = p[a]; $("ge-" + a + "n").value = +(+p[a]).toFixed(2); }
    setTempGear(KEY, { slot: slot(), place: p, data });
    const av = fixA(avatar);
    av.gear = [...(av.gear || []).filter(k => !k.startsWith("t:") && k !== (existing ? `u:${user.uid}/${existing.id}` : "")), KEY];
    if (!view) { $("ge-view").innerHTML = ""; view = preview3D($("ge-view"), av); }
    else view.then(v => v.set(av));
  }
  m.addEventListener("input", e => {
    if (!place) return;
    const id = e.target.id.replace(/^ge-/, "");
    if (id === "s") place.s = 2 ** +e.target.value;
    else if (id === "sn") { const v = +e.target.value; if (v > 0) place.s = v; else return; }
    else if (["x", "y", "z", "rx", "ry", "rz"].includes(id)) place[id] = +e.target.value;
    else if (/^(x|y|z|rx|ry|rz)n$/.test(id)) { const v = parseFloat(e.target.value); if (!Number.isFinite(v)) return; place[id.slice(0, -1)] = v; }
    else return;
    refresh();
  });
  $("ge-slot").onchange = () => { if (data) place = defaultPlace(data, slot()); refresh(); };
  $("ge-reset").onclick = () => { if (data) { place = defaultPlace(data, slot()); refresh(); } };
  $("ge-turn").onclick = () => { if (place) { place.ry = ((place.ry + 360) % 360) - 180; refresh(); } };
  // make (or reshape) the model in the Mesh editor
  $("ge-make").onclick = () => {
    const start = (data?.k === "mesh" && decodeMesh(data.mesh, GEAR_MESH_LIMIT)) || startGear();
    openMeshEditor({ mesh: start, name: $("ge-name").value || "3D gear", limit: GEAR_MESH_LIMIT, note: "Press Save mesh, then pick where it goes and how big it is.", onSave: mesh => {
      const fresh = !data || data.k !== "mesh";
      data = meshToGear(mesh);
      if (fresh || !place) place = defaultPlace(data, slot());
      const size = JSON.stringify(data).length;
      if (size > MAX_CHARS) { $("ge-stats").textContent = `❌ That's too big to save (${Math.round(size / 1000)} KB). Delete or Join some points.`; $("ge-save").disabled = true; return; }
      $("ge-stats").textContent = `✅ ${mesh.V.length} points, ${mesh.F.length} faces · ${Math.round(size / 1000)} KB`;
      if (!$("ge-name").value) $("ge-name").value = "My gear";
      $("ge-save").disabled = false;
      refresh();
    } });
  };
  $("ge-file").onchange = async () => {
    const files = [...$("ge-file").files];
    try {
      const bb = files.find(f => /\.bbmodel$/i.test(f.name)), obj = files.find(f => /\.obj$/i.test(f.name));
      if (!bb && !obj) throw new Error("Pick a .bbmodel or .obj file.");
      $("ge-stats").textContent = "Reading…";
      let res;
      if (bb) res = await parseBBModel(await readText(bb));
      else {
        const mtl = files.find(f => /\.mtl$/i.test(f.name)), imgs = {};
        for (const f of files.filter(f => /\.(png|jpe?g|webp)$/i.test(f.name))) imgs[f.name.toLowerCase()] = await readURL(f);
        res = await parseOBJ(await readText(obj), mtl ? await readText(mtl) : "", imgs);
      }
      data = res.data; place = defaultPlace(data, slot());
      const size = JSON.stringify(data).length;
      if (size > MAX_CHARS) throw new Error(`That model is too big to save (${Math.round(size / 1000)} KB, the most is ${MAX_CHARS / 1000} KB). Try smaller textures or fewer parts.`);
      $("ge-stats").textContent = `✅ ${res.stats} · ${Math.round(size / 1000)} KB`;
      if (!$("ge-name").value) $("ge-name").value = (bb || obj).name.replace(/\.\w+$/, "").slice(0, 40);
      $("ge-save").disabled = false;
      refresh();
    } catch (err) { $("ge-stats").textContent = "❌ " + (err.message || "Couldn't read that file."); }
  };
  const close = () => { view?.then(v => v.destroy()); m.remove(); };
  m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-close]")) close(); });
  $("ge-save").onclick = async () => {
    if (!data) return;
    const name = $("ge-name").value.trim().slice(0, 40) || "My model";
    const id = existing?.id || push(ref(db, `gear/${user.uid}`)).key;
    $("ge-save").disabled = true;
    try {
      await set(ref(db, `gear/${user.uid}/${id}`), { name, slot: slot(), place, data: JSON.stringify(data), k: data.k || "", t: Date.now() });
      forgetGear(`u:${user.uid}/${id}`);
      toast(`Saved “${esc(name)}”!`);
      close(); onSaved?.(`u:${user.uid}/${id}`);
    } catch (err) { $("ge-save").disabled = false; toast("Couldn't save: " + esc(err.message || "") + " (did you paste the latest database.rules.json?)", "err"); }
  };
  refresh();
  if (opts.make) $("ge-make").click();
}

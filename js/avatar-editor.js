// The Avatar editor page (index.html#avatar), laid out like Roblox's:
// a big 3D preview on the left, categories along the top, and tiles to tap on the right.
//   Characters  ready-made looks (one tap) and color themes
//   Clothing    shirts and body paint you own
//   Accessories hats and faces you own
//   Body        skin tone, body colors, and switching body parts on / off
//   3D Gear     backpacks, shoulder pets, hiking gear... and 3D models you upload (Blockbench / .obj), see gear.js
//   Animations  your animation packs
//   Outfits     looks you saved (users/{uid}/outfits) and avatar bundles you own
import { db, ref, set, remove, onValue, push } from "./firebase.js";
import { fixA, randomAvatar, ITEM_TYPES, PALETTE, DEFAULT_AVATAR, avatarSVG } from "./avatar.js";
import { M, ownedOfType, previewSVG, saveAvatar, equipData, wearBlocked } from "./market.js";
import { CHARACTERS } from "./characters.js";   // ✨ whole ready-made looks (made by tools/make_chars.py)
import { preview3D, animateAvatar } from "./avatar3d.js";
import { ANIM_PACKS, ownsAnim } from "./animpacks.js";
import { openColorWheel } from "./colorwheel.js";
import { ICON, esc, toast } from "./ui.js";
import { GEAR, KITS, SLOTS, MAX_GEAR, loadGear } from "./gear.js";
import { openGearUploader } from "./gear-editor.js";

let C = null;
export function initAvatarPage(ctx) { C = ctx; }

const CATS = [
  ["characters", "Characters", [["full", "Characters"], ["presets", "Color looks"], ["themes", "Color themes"]]],
  ["clothing", "Clothing", [["shirt", "Shirts"], ["skin", "Body Paint"]]],
  ["accessories", "Accessories", [["hat", "Hats"], ["face", "Faces"]]],
  ["body", "Body", [["tone", "Skin Tone"], ["colors", "Body Colors"], ["parts", "Body Parts"]]],
  ["gear", "3D Gear", [["gearkits", "Kits"], ["accs", "Accessories"], ["gearback", "Back"], ["gearshoulder", "Shoulders"], ["gearhead", "Head & face"], ["gearbody", "Neck & waist"], ["gearhands", "Hands & feet"], ["mygear", "My uploads"]]],
  ["anims", "Animations", [["packs", "Animation Packs"]]],
  ["outfits", "Outfits", [["mine", "My Outfits"], ["bundle", "Avatar Bundles"]]],
];
const SKIN_TONES = ["#ffe0c4", "#ffcf9e", "#f6c28b", "#f2b27c", "#e0a370", "#c68642", "#a86b3c", "#8d5524", "#6b4226", "#5a3825", "#3d2817", "#ffd6e7", "#c7d2fe", "#bbf7d0", "#e5e7eb", "#9ca3af"];
// one-tap looks: colors, plus switched-off parts for the silly ones
const PRESETS = [
  { n: "Classic", a: { head: "#ffcf9e", arms: "#ffcf9e", torso: "#4f7cff", legs: "#2f3542" } },
  { n: "Noob", a: { head: "#facc15", arms: "#facc15", torso: "#38bdf8", legs: "#22c55e" } },
  { n: "Ninja", a: { head: "#1f2937", arms: "#1f2937", torso: "#111827", legs: "#111827" } },
  { n: "Robot", a: { head: "#cbd5e1", arms: "#94a3b8", torso: "#64748b", legs: "#475569" } },
  { n: "Pirate", a: { head: "#f2b27c", arms: "#f2b27c", torso: "#7c2d12", legs: "#1f2937" } },
  { n: "Astronaut", a: { head: "#f8fafc", arms: "#e2e8f0", torso: "#f8fafc", legs: "#cbd5e1" } },
  { n: "Royal", a: { head: "#ffcf9e", arms: "#7c3aed", torso: "#6d28d9", legs: "#facc15" } },
  { n: "Zombie", a: { head: "#65a30d", arms: "#65a30d", torso: "#57534e", legs: "#1e3a8a" } },
  { n: "Lava", a: { head: "#ffb703", arms: "#f97316", torso: "#dc2626", legs: "#7f1d1d" } },
  { n: "Ice", a: { head: "#e0f2fe", arms: "#bae6fd", torso: "#38bdf8", legs: "#0369a1" } },
  { n: "Headless", a: { head: "#ffcf9e", arms: "#ffcf9e", torso: "#111827", legs: "#111827", hide: { head: true } } },
  { n: "Just a Head", a: { head: "#ffcf9e", arms: "#ffcf9e", torso: "#4f7cff", legs: "#2f3542", hide: { torso: true, rarm: true, larm: true, rleg: true, lleg: true } } },
  { n: "Floating Arms", a: { head: "#ffcf9e", arms: "#ffcf9e", torso: "#ec4899", legs: "#2f3542", hide: { torso: true, rleg: true, lleg: true } } },
  { n: "No Legs", a: { head: "#ffcf9e", arms: "#ffcf9e", torso: "#14b8a6", legs: "#2f3542", hide: { rleg: true, lleg: true } } },
];
// color themes keep your skin and change your clothes' colors
const THEMES = [
  ["Ocean", "#0ea5e9", "#1e3a8a"], ["Sunset", "#f97316", "#7c2d12"], ["Forest", "#16a34a", "#3f2a14"], ["Candy", "#f472b6", "#a855f7"],
  ["Midnight", "#312e81", "#0f172a"], ["Fire", "#ef4444", "#111827"], ["Mono", "#f8fafc", "#111827"], ["Lime", "#a3e635", "#14532d"],
  ["Gold", "#facc15", "#78350f"], ["Bubblegum", "#fbcfe8", "#60a5fa"], ["Cyber", "#22d3ee", "#1f2937"], ["Royal", "#7c3aed", "#facc15"],
];
const PARTS = [["head", "Head"], ["torso", "Torso"], ["larm", "Left Arm"], ["rarm", "Right Arm"], ["lleg", "Left Leg"], ["rleg", "Right Leg"]];

// which built-in gear shows under each 3D Gear tab
const GEAR_TABS = { gearback: ["back"], gearshoulder: ["shoulderR", "shoulderL"], gearhead: ["head", "face"], gearbody: ["neck", "waist"], gearhands: ["handR", "handL", "feet"] };
const A = { gearOff: null, myGear: {}, draft: null, cat: "characters", sub: "full", view: null, colorPart: "torso", outfits: {}, outOff: null, d2: false, saved: "" };

function startDraft() {
  const d = fixA(C.state.profile?.avatar);
  for (const k of Object.keys(ITEM_TYPES)) if (d[k] && wearBlocked(d[k].id)) delete d[k];
  A.draft = d; A.saved = JSON.stringify(d);
}
export function leaveAvatarPage() {
  A.view?.then(v => v?.destroy()); A.view = null;
  A.outOff?.(); A.outOff = null;
  A.gearOff?.(); A.gearOff = null;
  A.draft = null;
}
const changed = () => JSON.stringify(fixA(A.draft)) !== A.saved;
function update() {
  A.view?.then(v => v?.set(fixA(A.draft)));
  if (A.d2) document.getElementById("ae-2d").innerHTML = avatarSVG(A.draft, "full");
  const b = document.getElementById("ae-save");
  if (b) { b.disabled = !changed(); b.textContent = changed() ? "Save" : "Saved"; }
}

export function renderAvatarPage(main) {
  const S = C.state;
  if (!S.user) return C.openAuth("login");
  // keep the 3D preview alive across re-renders: only build the page once per visit
  if (A.draft && document.getElementById("ae-page")) { drawPicker(); return; }
  startDraft();
  if (!A.gearOff) A.gearOff = onValue(ref(db, `gear/${S.user.uid}`), s => { A.myGear = s.val() || {}; if (A.sub === "mygear") drawPicker(); }, () => {});
  if (!A.outOff) A.outOff = onValue(ref(db, `users/${S.user.uid}/outfits`), s => { A.outfits = s.val() || {}; if (A.cat === "outfits") drawPicker(); }, () => {});
  main.innerHTML = `<div class="ae" id="ae-page">
    <div class="ae-left">
      <div class="ae-stage"><div id="ae-3d" class="ae-3d"></div><div id="ae-2d" class="ae-2d" hidden></div>
        <div class="ae-stage-btns"><button class="ae-pill" data-ae="2d">2D</button><button class="ae-pill" data-ae="random" title="Random colors">🎲</button><button class="ae-pill" data-ae="reset" title="Undo all changes">↺</button><button class="ae-pill" data-ae="bb" title="Download this avatar as a Blockbench model">🧊</button></div></div>
      <button class="btn btn-green btn-block ae-save" id="ae-save" data-ae="save" disabled>Saved</button>
      <p class="ae-note">Drag the avatar to turn it. Body parts you switch off only disappear in games that allow invisible avatars.</p>
    </div>
    <div class="ae-right"><div class="ae-cats" id="ae-cats"></div><div class="ae-subs" id="ae-subs"></div><div id="ae-pick"></div></div>
  </div>`;
  A.view = preview3D(document.getElementById("ae-3d"), fixA(A.draft), {
    animate: (m, t, dt) => { m.userData.anim = A.draft?.anim; animateAvatar(m, t, false, true, dt); },
  });
  drawPicker();
  document.getElementById("ae-page").addEventListener("click", onClick);
}

// is this character what you're wearing right now?
const wearing = c => { const d = A.draft; return !!d && ["head", "arms", "torso", "legs"].every(k => d[k] === c.a[k]) && (d.hat?.id || "") === (c.a.hat?.id || "") && (d.shirt?.id || "") === (c.a.shirt?.id || ""); };
function tile(attrs, inner, label, sel, extra = "") {
  return `<button class="ae-tile ${sel ? "sel" : ""} ${extra}" ${attrs}>${inner}<span>${esc(label)}</span>${sel ? `<i class="ae-check">✓</i>` : ""}</button>`;
}
function drawPicker() {
  const d = A.draft, cat = CATS.find(c => c[0] === A.cat);
  if (!cat[2].some(s => s[0] === A.sub)) A.sub = cat[2][0][0];
  document.getElementById("ae-cats").innerHTML = CATS.map(([k, l]) => `<button class="${k === A.cat ? "on" : ""}" data-aecat="${k}">${l}</button>`).join("");
  document.getElementById("ae-subs").innerHTML = cat[2].map(([k, l]) => `<button class="${k === A.sub ? "on" : ""}" data-aesub="${k}">${l}</button>`).join("");
  let html = "";
  const sub = A.sub;
  if (sub === "full") {
    const group = (kind, title) => `<p class="ae-head">${title}</p><div class="ae-grid">${CHARACTERS.map((c, i) => c.kind !== kind ? "" : tile(`data-char="${i}" title="${esc(c.why)}"`, avatarSVG(fixA(c.a), "full"), c.n, wearing(c))).join("")}</div>`;
    html = group("cool", "✨ Cool") + group("funny", "😂 Funny") + `<p class="ae-note">A character changes your whole look: colors, hat, face, shirt and 3D gear. Save your old look under Outfits first if you want to keep it.</p>`;
  }
  if (sub === "presets") html = `<div class="ae-grid">${PRESETS.map((p, i) => tile(`data-preset="${i}"`, avatarSVG({ ...fixA(p.a), hide: p.a.hide }, "full"), p.n, false)).join("")}</div>
    <p class="ae-note">Ready-made looks change your body colors (your hats, faces and shirts stay on).</p>`;
  if (sub === "themes") html = `<div class="ae-grid">${THEMES.map(([n, top, bot], i) => tile(`data-theme="${i}"`, avatarSVG({ ...fixA(d), torso: top, legs: bot }, "full"), n, d.torso === top && d.legs === bot)).join("")}</div>`;
  if (ITEM_TYPES[sub]) {
    const owned = ownedOfType(sub);
    html = `<div class="ae-grid">${tile(`data-item=""`, `<span class="ae-none">${ICON.close}</span>`, "None", !d[sub])}
      ${owned.map(it => { const blocked = wearBlocked(it.id); return tile(`data-item="${esc(it.id)}" title="${blocked ? "Exact copy of someone else's item" : esc(it.name)}"`, previewSVG(it, d), blocked ? "Copy!" : it.name, d[sub]?.id === it.id, blocked ? "blocked" : ""); }).join("")}
      <a class="ae-tile shop" href="#market">${ICON.store}<span>Get more</span></a></div>
      ${owned.length ? "" : `<p class="ae-note">You don't own any ${ITEM_TYPES[sub].plural.toLowerCase()} yet. Get free and paid ones in the Marketplace, or make your own there.</p>`}`;
  }
  if (sub === "tone") html = `<div class="ae-swatches">${SKIN_TONES.map(c => `<button class="ae-sw ${d.head === c && d.arms === c ? "sel" : ""}" style="background:${c}" data-tone="${c}" aria-label="${c}"></button>`).join("")}
      <button class="ae-sw ae-wheel" data-tonewheel title="Any color"></button></div><p class="ae-note">Skin tone colors your head and arms. Use Body Colors to color each part on its own.</p>`;
  if (sub === "colors") html = `<div class="ae-partpick">${[["head", "Head"], ["torso", "Torso"], ["arms", "Arms"], ["legs", "Legs"]].map(([k, l]) => `<button class="${A.colorPart === k ? "on" : ""}" data-cpart="${k}"><i style="background:${d[k]}"></i>${l}</button>`).join("")}</div>
      <div class="ae-swatches">${[...new Set([...PALETTE, "#111111", "#ffffff", "#fda4af", "#93c5fd", "#86efac", "#fde68a", "#c4b5fd"])].map(c => `<button class="ae-sw ${d[A.colorPart] === c ? "sel" : ""}" style="background:${c}" data-bcolor="${c}" aria-label="${c}"></button>`).join("")}
      <button class="ae-sw ae-wheel" data-bwheel title="Any color"></button></div>
      <div class="editor-actions" style="margin-top:10px"><button class="btn btn-ghost btn-sm" data-ae="matcharms">Match arms to head</button></div>`;
  if (sub === "parts") {
    const hide = d.hide || {};
    html = `<div class="ae-parts">${PARTS.map(([k, l]) => `<label class="ae-part ${hide[k] ? "" : "on"}"><input type="checkbox" data-part="${k}" ${hide[k] ? "" : "checked"}><span class="ae-part-pic">${partPic(k)}</span><b>${l}</b><small>${hide[k] ? "Hidden" : "Showing"}</small></label>`).join("")}</div>
      <p class="ae-note">Untick a part to make it invisible. Some games (like Blitz Arena) turn invisibility off, so there your whole body shows.</p>
      <div class="editor-actions"><button class="btn btn-ghost btn-sm" data-ae="showall">Show every part</button></div>`;
  }
  if (sub === "packs") html = `<div class="ae-grid">${tile(`data-anim=""`, `<span class="ae-emoji">🚶</span>`, "Default", !d.anim)}
      ${ownedOfType("anim").map(it => tile(`data-anim="m:${esc(it.id)}"`, `<span class="ae-emoji">🎬</span>`, it.name, d.anim === "m:" + it.id)).join("")}
      ${Object.entries(ANIM_PACKS).filter(([, p]) => !p.custom).map(([k, p]) => ownsAnim(C.state.profile, k) ? tile(`data-anim="${k}"`, `<span class="ae-emoji">${p.e}</span>`, p.n, d.anim === k) : `<a class="ae-tile locked" href="#market" title="Get it in the Marketplace"><span class="ae-emoji">${p.e}</span><span>${esc(p.n)}</span><i class="ae-lock">🔒</i></a>`).join("")}</div>
      <p class="ae-note">Locked packs are in the Marketplace → Animations. 🎬 = made by a player (make your own in the <a href="animator.html">Animation Editor</a>).</p>`;
  if (GEAR_TABS[sub] || sub === "gearkits" || sub === "mygear" || sub === "accs") {
    const worn = d.gear || [], n = worn.length;
    const head = `<p class="ae-note">Wearing ${n}/${MAX_GEAR} pieces of 3D gear. ${n ? `<button class="btn btn-ghost btn-sm" data-ae="geroff">Take it all off</button>` : ""}</p>`;
    if (sub === "accs") {   // 🧊 3D Accessories from the Marketplace (worn as gear "m:{id}", on the spot their creator picked)
      const owned = ownedOfType("acc");
      html = head + `<div class="ae-grid">${owned.map(it => tile(`data-gear="m:${esc(it.id)}" title="${esc(SLOTS[it.slot]?.n || "")}"`, previewSVG(it), it.name, worn.includes("m:" + it.id))).join("")}
        <a class="ae-tile shop" href="#market">${ICON.store}<span>Get more</span></a></div>
        <p class="ae-note">${owned.length ? "Tap to put one on or take it off. Each goes where its creator made it go: back, shoulder, chest, hands, feet…" : "You don't have any 3D Accessories yet. Find them in the Marketplace → 3D Accessories, or make your own there (Create → Accessory)."}</p>`;
    } else if (sub === "gearkits") html = head + `<div class="ae-grid">${KITS.map((k, i) => tile(`data-kit="${i}"`, `<span class="ae-emoji">${k.e}</span>`, k.n, k.gear.every(g => worn.includes("b:" + g)))).join("")}</div>
      <p class="ae-note">A kit puts on a few pieces at once. Gear shows in every 3D game and moves with your avatar.</p>`;
    else if (sub === "mygear") {
      const mine = Object.entries(A.myGear).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
      html = head + `<div class="ae-grid"><button class="ae-tile new" data-ae="upload"><span class="ae-none">${ICON.plus}</span><span>Upload a model</span></button><button class="ae-tile new" data-ae="makegear"><span class="ae-emoji">🔷</span><span>Make one with points</span></button>
        ${mine.map(([id, g]) => { const key = `u:${C.state.user.uid}/${id}`; return `<div class="ae-tile-wrap">${tile(`data-gear="${esc(key)}" title="${esc(SLOTS[g.slot]?.n || "")}"`, `<span class="ae-emoji">${g.slot === "body" ? "🧍" : g.k === "mesh" ? "🔷" : "🧊"}</span>`, g.name || "Model", worn.includes(key))}<button class="ae-x" data-delgear="${esc(id)}" title="Delete">✕</button><button class="ae-x ae-ed" data-editgear="${esc(id)}" title="Change size and spot">✏️</button></div>`; }).join("")}</div>
        <p class="ae-note">Upload a model you made in <b>Blockbench</b> (File → Save Model, a .bbmodel file) or any <b>.obj</b> (pick its .mtl and pictures too for colors). Wear it on your back, shoulder, head, hands or feet, or as a <b>whole new avatar</b>.
          No app? Press <b>Make one with points</b> and build it right here, like a mini Blender.</p>`;
    } else html = head + `<div class="ae-grid">${Object.entries(GEAR).filter(([, g]) => GEAR_TABS[sub].includes(g.slot)).map(([id, g]) => tile(`data-gear="b:${id}" title="${esc(SLOTS[g.slot].n)}"`, `<span class="ae-emoji">${g.e}</span>`, g.n, worn.includes("b:" + id))).join("")}</div>
      <p class="ae-note">Tap to put it on or take it off. Drag the avatar to see the back.</p>`;
  }
  if (sub === "mine") {
    const list = Object.entries(A.outfits).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
    html = `<div class="ae-grid"><button class="ae-tile new" data-ae="newoutfit"><span class="ae-none">${ICON.plus}</span><span>Save this look</span></button>
      ${list.map(([id, o]) => `<div class="ae-tile-wrap">${tile(`data-outfit="${esc(id)}"`, avatarSVG(o.look, "full"), o.name || "Outfit", false)}<button class="ae-x" data-deloutfit="${esc(id)}" title="Delete">✕</button></div>`).join("")}</div>
      <p class="ae-note">Save looks you like, then switch between them with one tap.</p>`;
  }
  if (sub === "bundle") {
    const owned = ownedOfType("bundle");
    html = `<div class="ae-grid">${owned.map(it => tile(`data-item="${esc(it.id)}"`, previewSVG(it), it.name, false)).join("")}<a class="ae-tile shop" href="#market">${ICON.store}<span>Get more</span></a></div>
      ${owned.length ? "" : `<p class="ae-note">Avatar bundles are whole looks other players made. Find them in the Marketplace → Avatars.</p>`}`;
  }
  document.getElementById("ae-pick").innerHTML = html;
  update();
}
function partPic(k) {
  const box = { head: [9, 1, 8, 7], torso: [6, 9, 14, 9], larm: [21, 9, 4, 9], rarm: [1, 9, 4, 9], lleg: [13, 19, 6, 9], rleg: [7, 19, 6, 9] };
  return `<svg viewBox="0 0 26 29">${Object.entries(box).map(([p, [x, y, w, h]]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="${p === k ? "#4f7cff" : "#4b5060"}"/>`).join("")}</svg>`;
}

async function onClick(e) {
  const t = e.target.closest("[data-char],[data-gear],[data-kit],[data-delgear],[data-editgear],[data-aecat],[data-aesub],[data-preset],[data-theme],[data-item],[data-tone],[data-tonewheel],[data-cpart],[data-bcolor],[data-bwheel],[data-part],[data-anim],[data-outfit],[data-deloutfit],[data-ae]");
  if (!t) return;
  const d = A.draft, x = t.dataset;
  if (x.aecat) { A.cat = x.aecat; A.sub = CATS.find(c => c[0] === A.cat)[2][0][0]; return drawPicker(); }
  if (x.aesub) { A.sub = x.aesub; return drawPicker(); }
  if (x.gear) {
    const g = (d.gear || []).filter(k => !k.startsWith("t:"));
    if (g.includes(x.gear)) d.gear = g.filter(k => k !== x.gear);
    else {
      if (g.length >= MAX_GEAR) return toast(`You can wear up to ${MAX_GEAR} pieces of gear.`, "err");
      // only one whole-avatar model at a time
      const rec = x.gear.startsWith("u:") ? A.myGear[x.gear.split("/")[1]] : null;
      d.gear = rec?.slot === "body" ? [...g.filter(k => !(k.startsWith("u:") && A.myGear[k.split("/")[1]]?.slot === "body")), x.gear] : [...g, x.gear];
    }
    if (!d.gear.length) delete d.gear;
    return drawPicker();
  }
  if (x.kit) { const k = KITS[+x.kit], have = (d.gear || []).filter(g => !g.startsWith("b:")); d.gear = [...have, ...k.gear.map(g => "b:" + g)].slice(0, MAX_GEAR); return drawPicker(); }
  if (x.delgear) {
    if (!confirm("Delete this model? Anyone wearing it will stop seeing it.")) return;
    const key = `u:${C.state.user.uid}/${x.delgear}`;
    if (d.gear) { d.gear = d.gear.filter(k => k !== key); if (!d.gear.length) delete d.gear; }
    remove(ref(db, `gear/${C.state.user.uid}/${x.delgear}`)).catch(() => toast("Couldn't delete it.", "err"));
    return drawPicker();
  }
  if (x.editgear) {
    const rec = await loadGear(`u:${C.state.user.uid}/${x.editgear}`);
    if (!rec) return toast("Couldn't load that model.", "err");
    return openGearUploader(C.state.user, d, { id: x.editgear, ...rec }, () => update());
  }
  if (x.char !== undefined) {
    // put on a whole character: body colors, hat, face, shirt and gear (anything it doesn't have comes off)
    const c = CHARACTERS[+x.char]?.a;
    if (!c) return;
    for (const k of ["head", "arms", "torso", "legs"]) d[k] = c[k];
    for (const k of ["hat", "face", "shirt"]) { if (c[k]) d[k] = JSON.parse(JSON.stringify(c[k])); else delete d[k]; }
    if (c.gear) d.gear = [...c.gear]; else delete d.gear;
    delete d.hide;
    return drawPicker();
  }
  if (x.preset) { const p = PRESETS[+x.preset].a; Object.assign(d, { head: p.head, arms: p.arms, torso: p.torso, legs: p.legs }); if (p.hide) d.hide = { ...p.hide }; else delete d.hide; return drawPicker(); }
  if (x.theme) { const [, top, bot] = THEMES[+x.theme]; d.torso = top; d.legs = bot; return drawPicker(); }
  if (x.item !== undefined) {
    const id = x.item, it = M.items[id];
    if (A.sub !== "bundle" && !id) { delete d[A.sub]; return drawPicker(); }
    if (id && wearBlocked(id)) return toast("That's an exact copy of someone else's item. Edit it or delete it in the Marketplace first.", "err");
    if (it?.type === "bundle") {
      const look = fixA(it.look);
      for (const k of ["head", "torso", "arms", "legs"]) d[k] = look[k];
      for (const k of Object.keys(ITEM_TYPES)) { if (look[k] && M.inv[look[k].id] && !wearBlocked(look[k].id)) d[k] = look[k]; else delete d[k]; }
    } else if (it) { const eq = equipData({ ...it, id }); if (eq) d[it.type] = eq; }
    return drawPicker();
  }
  if (x.tone) { d.head = d.arms = x.tone; return drawPicker(); }
  if (x.tonewheel !== undefined) return openColorWheel(t, d.head, c => { d.head = d.arms = c; update(); }, () => drawPicker());
  if (x.cpart) { A.colorPart = x.cpart; return drawPicker(); }
  if (x.bcolor) { d[A.colorPart] = x.bcolor; return drawPicker(); }
  if (x.bwheel !== undefined) return openColorWheel(t, d[A.colorPart], c => { d[A.colorPart] = c; update(); }, () => drawPicker());
  if (x.part) { const h = { ...(d.hide || {}) }; if (t.checked) delete h[x.part]; else h[x.part] = true; if (Object.keys(h).length) d.hide = h; else delete d.hide; return drawPicker(); }
  if (x.anim !== undefined) { if (x.anim) d.anim = x.anim; else delete d.anim; return drawPicker(); }
  if (x.outfit) {
    const look = fixA(A.outfits[x.outfit]?.look);
    for (const k of ["head", "torso", "arms", "legs"]) d[k] = look[k];
    for (const k of Object.keys(ITEM_TYPES)) { if (look[k] && M.inv[look[k].id] && !wearBlocked(look[k].id)) d[k] = look[k]; else delete d[k]; }
    if (look.hide) d.hide = look.hide; else delete d.hide;
    if (look.gear) d.gear = look.gear; else delete d.gear;
    if (look.anim && (ownsAnim(C.state.profile, look.anim) || (look.anim.startsWith("m:") && M.inv[look.anim.slice(2)]))) d.anim = look.anim; else delete d.anim;
    return drawPicker();
  }
  if (x.deloutfit) { if (confirm("Delete this outfit?")) remove(ref(db, `users/${C.state.user.uid}/outfits/${x.deloutfit}`)).catch(() => toast("Couldn't delete it.", "err")); return; }
  switch (x.ae) {
    case "geroff": delete d.gear; return drawPicker();
    case "upload": case "makegear": return openGearUploader(C.state.user, d, null, key => { const g = (d.gear || []).filter(k => !k.startsWith("t:")); if (!g.includes(key) && g.length < MAX_GEAR) d.gear = [...g, key]; drawPicker(); }, { make: x.ae === "makegear" });
    case "save": if (d.gear) { d.gear = d.gear.filter(k => !k.startsWith("t:")); if (!d.gear.length) delete d.gear; } await saveAvatar(fixA(d)); A.saved = JSON.stringify(fixA(d)); toast("Avatar saved!"); update(); return;
    case "random": Object.assign(d, randomAvatar()); return drawPicker();
    case "bb": {
      // 🧊 this avatar (with its 3D gear) as a Blockbench model: every body part becomes a folder
      const [THREE, { buildAvatar }, { objectToBB, downloadBB }] = await Promise.all([import("three"), import("./avatar3d.js"), import("./bbexport.js")]);
      const model = buildAvatar(THREE, fixA(d));
      await new Promise(r => setTimeout(r, 900));   // (uploaded gear loads a moment later)
      const name = `${C.state.profile?.username || "my"}-avatar`;
      const res = objectToBB(model, name, { scale: 6, local: true });
      return toast(`🧊 Saved ${esc(downloadBB(res, name))} · open it in Blockbench (File → Open Model)`);
    }
    case "reset": A.draft = fixA(JSON.parse(A.saved)); return drawPicker();
    case "matcharms": d.arms = d.head; return drawPicker();
    case "showall": delete d.hide; return drawPicker();
    case "2d": A.d2 = !A.d2; document.getElementById("ae-2d").hidden = !A.d2; document.getElementById("ae-3d").hidden = A.d2; t.textContent = A.d2 ? "3D" : "2D"; update(); return;
    case "newoutfit": {
      if (Object.keys(A.outfits).length >= 30) return toast("You can save up to 30 outfits.", "err");
      const name = (prompt("Name this outfit:", "Outfit " + (Object.keys(A.outfits).length + 1)) || "").trim().slice(0, 30);
      if (!name) return;
      try { await set(push(ref(db, `users/${C.state.user.uid}/outfits`)), { name, look: fixA(d), t: Date.now() }); toast("Outfit saved!"); }
      catch { toast("Couldn't save the outfit.", "err"); }
    }
  }
}
// leaving with unsaved changes
addEventListener("hashchange", () => { if (A.draft && location.hash !== "#avatar" && changed()) toast("Your avatar changes weren't saved."); });
export { DEFAULT_AVATAR };

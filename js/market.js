// Marketplace: players create hats, faces, shirts and whole avatar looks, and buy them with Bricks.
import { db, ref, get, update, push, onValue } from "./firebase.js";
import { avatarSVG, fixA, ITEM_TYPES, PALETTE } from "./avatar.js";
import { cleanArt, cleanEquip, STYLE_LABEL, convertArt, itemPrint, artSVG } from "./assets.js";
import { SLOTS, ACC_SLOTS, ACC_SZ, MAX_GEAR, cleanGear, setTempGear } from "./gear.js";   // 🧊 accessories are worn as 3D gear
import { pixelEditor, vectorEditor, voxelEditor } from "./editors.js";
import { encodeMesh } from "./meshart.js";
import { paintEditor } from "./paint3d.js";
import { openStudio, newSession, sessionFromArt } from "./skin-studio.js";
import { preview3D, animateAvatar } from "./avatar3d.js";
import { ANIM_PACKS, SHOP_EMOTES, FREE_EMOTES, FREE_EMOTE_INFO, SHOP_GAME, animPassId, emotePassId, ownsAnim, ownsEmote } from "./animpacks.js";
import { poseEmote, clearEmote, EMOTES } from "./emotes.js";
import { buyPass } from "./economy.js";
import { registerAnim } from "./customanim.js";   // player-made emotes and animation packs (animator.html)
import { saleEntries, splitSale, watchEarnings, discountOf, salePrice, getSplit } from "./economy.js";
import { SITE, ICON, esc, fmtNum, toast } from "./ui.js";
import { openColorWheel } from "./colorwheel.js";

export const PUBLISH_FEE = 10;     // Bricks it costs to publish an item (stops spam)
// No price cap: any whole number of Bricks works. (MAX_SAFE_INTEGER is just the biggest whole number JavaScript can store exactly.)
export const MAX_PRICE = Number.MAX_SAFE_INTEGER;
const MANNEQUIN = { head: "#d6d9e0", torso: "#a3a8b3", arms: "#d6d9e0", legs: "#6b7080" };
const TYPE_LABEL = { hat: "Hat", face: "Face", shirt: "Shirt", skin: "Body Paint", acc: "3D Accessory", bundle: "Avatar", anim: "Animation pack", emote: "Emote" };
// 🧊 an accessory (3D Blocks / 3D Mesh, worn on any body part) is worn as gear "m:{id}", not as avatar[type]
const ACC = t => t === "acc";
const accKey = id => "m:" + id;
const wearingAcc = (av, id) => (av.gear || []).includes(accKey(id));
/** The 2D picture of an accessory (its blocks / mesh from the front). */
const accPic = art => `<svg viewBox="0 0 150 150" class="av-svg acc-pic" aria-hidden="true">${art ? artSVG(art, "acc", 10, 10, 130, 130) : ""}</svg>`;
const ANIM_TYPE = t => t === "anim" || t === "emote";   // made in the Animation Editor
const FULL_BODY = t => t === "shirt" || t === "skin";

let H = null; // hooks from home.js: { state, showModal, closeModal, openAuth, refresh, dbProblem }
export const M = { items: {}, inv: {}, tab: "all", sort: "new", tryOn: true, q: "", filterOpen: false,
  f: { price: "any", min: "", max: "", creator: "all", unowned: false } };   // filters (the Filter button)

export function initMarket(hooks) {
  H = hooks;
  onValue(ref(db, "market/items"), s => { M.items = s.val() || {}; copyIndex = null; H.refresh(); takeBackRemoved(); if (H.state.modal?.type === "create") refreshPreview(); endOldSales(); }, H.dbProblem);
  document.addEventListener("click", onClick);
  // clicking anywhere else closes the Filter box
  document.addEventListener("click", e => { if (M.filterOpen && !e.target.closest(".mk-filter-wrap")) { M.filterOpen = false; H.refresh(); } });
  document.addEventListener("submit", e => {
    const f = e.target.closest("[data-price-form]");
    if (!f) return;
    e.preventDefault();
    changePrice(f.dataset.priceForm, f.price.value);
  });
  document.addEventListener("submit", e => {
    const f = e.target.closest("[data-disc-form]");
    if (!f) return;
    e.preventDefault();
    setDiscount(f.dataset.discForm, f.pct.value, f.len.value);
  });
  document.addEventListener("input", e => {
    const f = e.target.closest("[data-disc-form]");
    if (f) f.querySelector(".mk-disc-math").innerHTML = discMath(M.items[f.dataset.discForm], Number(f.pct.value));
  });
  document.addEventListener("change", e => {
    if (e.target.id === "mk-sort") { M.sort = e.target.value; H.refresh(); }
  });
}

let invUnsub = null;
export function watchInventory(user, profile) {
  invUnsub?.();
  M.inv = {};
  watchEarnings(user, profile);
  if (!user) return;
  invUnsub = onValue(ref(db, `inventory/${user.uid}`), s => { M.inv = s.val() || {}; H.refresh(); takeBackRemoved(); }, H.dbProblem);
}

// ---------- helpers ----------
const list = () => Object.entries(M.items).map(([id, it]) => ({ id, ...it }));
export const ownedOfType = type => list().filter(it => it.type === type && M.inv[it.id] && !(it.deleted && it.creator === H.state.user?.uid));
const plainPrice = p => (p > 0 ? `${ICON.brick}<b>${fmtNum(p)}</b>` : `<b class="free">Free</b>`);
/** Price shown on cards and items: on discount, the old price is crossed out. */
const priceTag = it => {
  const d = discountOf(it);
  if (!d) return plainPrice(it.price || 0);
  return `<s class="mk-was">${fmtNum(it.price || 0)}</s>${plainPrice(salePrice(it))}<span class="mk-pct">-${d}%</span>`;
};
/** Can this account put items on discount? */
const isDiscounter = () => !!H.state.user && !H.state.user.isAnonymous && SITE.discounters.includes(String(String(H.state.user.email || "").split("@")[0] || H.state.profile?.handle || "").toLowerCase());
const timeLeft = end => {
  const ms = end - Date.now(), h = Math.floor(ms / 3600000);
  return h >= 48 ? `${Math.floor(h / 24)} days` : h >= 1 ? `${h} hour${h === 1 ? "" : "s"}` : `${Math.max(1, Math.ceil(ms / 60000))} min`;
};
/** What goes onto an avatar when this item is worn. */
export const equipData = it => cleanEquip({ ...it, id: it.id }, it.type);

export function previewSVG(it, base) {
  if (it.type === "bundle") return avatarSVG(it.look, "full");
  if (ANIM_TYPE(it.type)) return `<span class="mk-emoji">${it.type === "anim" ? "🏃" : "💃"}</span>`;   // (the 3D preview plays it when you open the item)
  if (ACC(it.type)) return accPic(cleanArt(it.art, "acc"));
  const eq = equipData(it);
  const a = { ...fixA(base || MANNEQUIN), ...(eq ? { [it.type]: eq } : {}) };
  return avatarSVG(a, FULL_BODY(it.type) ? "full" : "head");
}

// ---------- copy checking ----------
// Every item gets a fingerprint of how it looks (itemPrint in assets.js). If two people's items have the
// same fingerprint, the newer one is an exact copy: it can't be sold, and its creator can't wear it
// until they edit it into something of their own (or delete it).
const printCache = new Map(); // id -> { src, print }
function printOfItem(id, it) {
  if (!it || it.type === "bundle" || ANIM_TYPE(it.type)) return null;   // (animations have no art to compare)
  const src = JSON.stringify([it.type, it.art, it.back, it.base, it.sleeves, it.px]);
  const c = printCache.get(id);
  if (c && c.src === src) return c.print;
  const print = itemPrint(it, it.type);
  printCache.set(id, { src, print });
  return print;
}
let copyIndex = null; // fingerprint -> items with it, oldest first
function prints() {
  if (copyIndex) return copyIndex;
  copyIndex = new Map();
  for (const [id, it] of Object.entries(M.items)) {
    const p = printOfItem(id, it);
    if (!p) continue;
    if (!copyIndex.has(p)) copyIndex.set(p, []);
    copyIndex.get(p).push({ id, creator: it.creator, t: it.t || 0 });
  }
  for (const l of copyIndex.values()) l.sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1));
  return copyIndex;
}
/** If this item is an exact copy of an older item made by someone else, returns that older item. */
export function copyOf(id) {
  const it = M.items[id], p = printOfItem(id, it);
  if (!p) return null;
  const l = prints().get(p);
  const me = l.findIndex(e => e.id === id);
  const first = l.slice(0, me).find(e => e.creator !== it.creator);
  return first ? { id: first.id, ...M.items[first.id] } : null;
}
/** Is unpublished art an exact copy of something someone else made? */
function draftCopy(eq, type, ignoreId) {
  if (!eq) return null;
  const p = itemPrint(eq, type), me = H.state.user?.uid;
  const hit = p && (prints().get(p) || []).find(e => e.creator !== me && e.id !== ignoreId);
  return hit ? { id: hit.id, ...M.items[hit.id] } : null;
}
/** Creators can't wear exact copies they made. */
export const wearBlocked = id => { const it = M.items[id]; return !!it && it.creator === H.state.user?.uid && !!copyOf(id); };
const styleOf = it => (it.type === "bundle" ? "" : (cleanArt(it.art, it.type)?.style || (it.px ? "pixel" : "")));

function card(it) {
  const st = styleOf(it);
  return `<button class="mk-card" data-item="${esc(it.id)}">
    <div class="mk-thumb ${it.type}">${previewSVG(it)}${copyOf(it.id) ? `<span class="mk-copy">Copy</span>` : M.inv[it.id] ? `<span class="mk-owned">Owned</span>` : ""}${it.offsale ? `<span class="mk-off">Off sale</span>` : ""}${st ? `<span class="mk-style">${STYLE_LABEL[st]}</span>` : ""}${discountOf(it) ? `<span class="mk-dealb">-${discountOf(it)}%</span>` : ""}</div>
    <div class="card-title">${esc(it.name)}</div>
    <div class="mk-by">${TYPE_LABEL[it.type] || ""} · by ${esc(it.creatorName)}</div>
    <div class="mk-price">${priceTag(it)}</div></button>`;
}

// ---------- page ----------
// Laid out like Roblox's Marketplace: categories on the left, search + Filter + Sort on top, and item cards.
const CATEGORIES = [
  ["all", "All", "🛍️"], ["deals", "On sale", "🏷️"],
  ["Clothing"], ["shirt", "Shirts", "👕"], ["skin", "Body Paint", "🎨"],
  ["Accessories"], ["hat", "Hats", "🎩"], ["face", "Faces", "🙂"], ["acc", "3D Accessories", "🧊"],
  ["Characters"], ["bundle", "Avatars", "🧍"], ["anim", "Animations", "🏃"], ["emote", "Emotes", "💃"],
  ["Mine"], ["owned", "Inventory", "🎒"], ["mine", "My Creations", "🛠️"],
];
const priceOk = p => {
  const f = M.f;
  if (f.price === "free") return p === 0;
  if (f.price === "paid") return p > 0;
  if (f.price === "range") { const lo = f.min === "" ? 0 : +f.min, hi = f.max === "" ? Infinity : +f.max; return p >= lo && p <= hi; }
  return true;
};
const filterCount = () => (M.f.price !== "any" ? 1 : 0) + (M.f.creator !== "all" ? 1 : 0) + (M.f.unowned ? 1 : 0);
function filterChips() {
  const f = M.f, out = [];
  if (f.price === "free") out.push(["price", "Free"]);
  if (f.price === "paid") out.push(["price", "Paid"]);
  if (f.price === "range") out.push(["price", `${f.min === "" ? 0 : fmtNum(+f.min)} – ${f.max === "" ? "any" : fmtNum(+f.max)} ${SITE.currency}`]);
  if (f.creator === "official") out.push(["creator", `By ${SITE.name}`]);
  if (f.creator === "players") out.push(["creator", "By players"]);
  if (f.unowned) out.push(["unowned", "Not owned yet"]);
  return out.length ? `<div class="mk-chips">${out.map(([k, l]) => `<button class="mk-chip" data-mk-unfilter="${k}">${esc(l)} ✕</button>`).join("")}<button class="mk-chip clear" data-mk-unfilter="all">Clear all</button></div>` : "";
}
function filterPanel() {
  const f = M.f;
  return `<div class="mk-filter" id="mk-filter">
    <h4>Price</h4>
    ${[["any", "Any price"], ["free", "Free only"], ["paid", "Paid only"], ["range", "Price range"]].map(([k, l]) => `<label class="mk-radio"><input type="radio" name="mkprice" value="${k}" ${f.price === k ? "checked" : ""}> ${l}</label>`).join("")}
    <div class="mk-range ${f.price === "range" ? "" : "off"}">${ICON.brick}<input type="number" min="0" placeholder="Min" id="mk-min" value="${esc(f.min)}"><span>to</span><input type="number" min="0" placeholder="Max" id="mk-max" value="${esc(f.max)}"></div>
    <h4>Creator</h4>
    ${[["all", "Anyone"], ["official", SITE.name], ["players", "Players"]].map(([k, l]) => `<label class="mk-radio"><input type="radio" name="mkcreator" value="${k}" ${f.creator === k ? "checked" : ""}> ${esc(l)}</label>`).join("")}
    <h4>Show</h4>
    <label class="mk-radio"><input type="checkbox" id="mk-unowned" ${f.unowned ? "checked" : ""}> Only items I don't own</label>
    <div class="mk-filter-btns"><button class="btn btn-ghost btn-sm" data-mk-unfilter="all">Reset</button><button class="btn btn-primary btn-sm" data-mk="applyfilter">Apply</button></div>
  </div>`;
}
export function renderMarket(main, search = "") {
  endOldSales();
  // don't redraw under someone who's typing in the filter box
  if (M.filterOpen && document.getElementById("mk-filter")?.contains(document.activeElement)) return;
  const me = H.state.user?.uid;
  search = (M.q || search || "").toLowerCase();
  // deleted items only stay visible to people who bought them
  let items = list().filter(it => it.deleted ? (M.inv[it.id] && it.creator !== me) : (!it.offsale || it.creator === me || M.inv[it.id]));
  if (M.tab === "mine") items = items.filter(it => it.creator === me);
  else if (M.tab === "owned") items = items.filter(it => M.inv[it.id]);
  else if (M.tab === "deals") items = items.filter(it => discountOf(it) > 0);
  else if (M.tab !== "all") items = items.filter(it => it.type === M.tab);
  if (M.tab !== "mine" && M.tab !== "owned") items = items.filter(it => !it.offsale);
  // exact copies of someone else's item only show up for the person who made them (so they can fix them)
  items = items.filter(it => it.creator === me || M.inv[it.id] || !copyOf(it.id));
  if (search) items = items.filter(it => (it.name + " " + it.creatorName).toLowerCase().includes(search));
  // filters
  items = items.filter(it => priceOk(salePrice(it)) && M.f.creator !== "official" && (!M.f.unowned || !M.inv[it.id]));
  const sorts = {
    new: (a, b) => (b.t || 0) - (a.t || 0),
    best: (a, b) => (b.sales || 0) - (a.sales || 0) || (b.t || 0) - (a.t || 0),
    low: (a, b) => salePrice(a) - salePrice(b),
    high: (a, b) => salePrice(b) - salePrice(a),
  };
  items.sort(sorts[M.sort] || sorts.new);
  const keep = getSplit().creator;   // (the owner sets it: 💰 Payouts)
  // Animations and Emotes are made by Blockhaven (animpacks.js), not by players
  let official = officialList(M.tab, search).filter(o => priceOk(offInfo(o.kind, o.id).price || 0) && M.f.creator !== "players" && (!M.f.unowned || !offOwned(o.kind, o.id)));
  if (M.sort === "low") official.sort((a, b) => (offInfo(a.kind, a.id).price || 0) - (offInfo(b.kind, b.id).price || 0));
  if (M.sort === "high") official.sort((a, b) => (offInfo(b.kind, b.id).price || 0) - (offInfo(a.kind, a.id).price || 0));
  const total = official.length + items.length;
  const catName = (CATEGORIES.find(c => c[0] === M.tab) || [])[1] || "All";
  const keepFocus = document.activeElement?.id === "mk-q";
  main.innerHTML = `<div class="mk2">
    <aside class="mk-side">
      <h1 class="mk-title">Marketplace</h1>
      <nav>${CATEGORIES.map(c => c.length === 1 ? `<h5>${c[0]}</h5>` : `<button class="${M.tab === c[0] ? "on" : ""}" data-mk-tab="${c[0]}"><span>${c[2]}</span>${c[1]}</button>`).join("")}</nav>
      <button class="btn btn-green btn-block" data-mk="create" style="margin-top:14px">${ICON.plus} Create an item</button>
      <a class="btn btn-block" href="animator.html" style="margin-top:8px">🎬 Make an animation or emote</a>
      <p class="mk-keep">Creators keep ${keep}% of every sale.</p>
    </aside>
    <section class="mk-body">
      <div class="mk-top">
        <label class="mk-search">${ICON.search}<input id="mk-q" placeholder="Search the Marketplace" value="${esc(M.q)}" autocomplete="off"></label>
        <div class="mk-filter-wrap"><button class="mk-fbtn ${filterCount() ? "on" : ""}" data-mk="filter">⚙ Filter${filterCount() ? ` <b>${filterCount()}</b>` : ""}</button>${M.filterOpen ? filterPanel() : ""}</div>
        <select id="mk-sort" class="mk-select">
          ${[["new", "Newest"], ["best", "Best selling"], ["low", "Price: low to high"], ["high", "Price: high to low"]].map(([k, l]) => `<option value="${k}" ${M.sort === k ? "selected" : ""}>${l}</option>`).join("")}
        </select>
      </div>
      ${filterChips()}
      <div class="mk-count">${esc(catName)} · ${fmtNum(total)} item${total === 1 ? "" : "s"}${search ? ` matching “${esc(search)}”` : ""}
        ${M.tab === "deals" && isDiscounter() && list().some(it => discountOf(it) > 0) ? `<button class="btn btn-ghost btn-sm" data-mk-endall style="margin-left:8px">End every sale</button>` : ""}</div>
      ${M.tab === "anim" ? `<p class="mk-note" style="margin-bottom:12px">Animation packs change how your avatar stands, walks and jumps in every 3D game. Make your own in the <a href="animator.html"><b>Animation Editor</b></a>.</p>` : ""}
      ${M.tab === "emote" ? `<p class="mk-note" style="margin-bottom:12px">In a 3D game press <b>.</b> (or the 😀 button) to open your emotes, or type <b>/e dance</b> in chat.</p>` : ""}
      ${total ? `<div class="mk-grid">${official.map(officialCard).join("")}${items.map(card).join("")}</div>`
        : `<div class="empty">${filterCount() || search ? "Nothing matches. Try different filters." : M.tab === "mine" ? "You haven't made anything yet. Hit <b>Create an item</b> to make your first one!" : M.tab === "owned" ? "You don't own anything yet." : M.tab === "deals" ? "Nothing is on sale right now." : "Nothing here yet. Be the first to make something!"}</div>`}
    </section></div>`;
  const q = document.getElementById("mk-q");
  q.oninput = () => { M.q = q.value; clearTimeout(qTimer); qTimer = setTimeout(() => H.refresh(), 200); };
  if (keepFocus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  const fl = document.getElementById("mk-filter");
  if (fl) fl.addEventListener("change", e => { if (e.target.name === "mkprice") fl.querySelector(".mk-range").classList.toggle("off", e.target.value !== "range"); });
}
let qTimer = 0;
function applyFilter() {
  const fl = document.getElementById("mk-filter"); if (!fl) return;
  const v = n => fl.querySelector(`input[name="${n}"]:checked`)?.value;
  const num = id => { const x = fl.querySelector(id).value.trim(); return x === "" || !(+x >= 0) ? "" : String(Math.floor(+x)); };
  M.f = { price: v("mkprice") || "any", min: num("#mk-min"), max: num("#mk-max"), creator: v("mkcreator") || "all", unowned: fl.querySelector("#mk-unowned").checked };
  if (M.f.price === "range" && M.f.min === "" && M.f.max === "") M.f.price = "any";
  if (M.f.price === "range" && M.f.min !== "" && M.f.max !== "" && +M.f.min > +M.f.max) [M.f.min, M.f.max] = [M.f.max, M.f.min];
  M.filterOpen = false; H.refresh();
}

// ---------- Animations and Emotes (made by Blockhaven, see animpacks.js) ----------
// They're bought like a gamepass of the "_shop" game, so the Bricks go to the site owners.
const offKey = (kind, id) => `${kind}:${id}`;
const offInfo = (kind, id) => (kind === "anim" ? ANIM_PACKS[id] : SHOP_EMOTES[id] || FREE_EMOTE_INFO[id]);
const offOwned = (kind, id) => (kind === "anim" ? ownsAnim(H.state.profile, id) : ownsEmote(H.state.profile, id));
function officialList(tab, search) {
  const out = [];
  if (["all", "anim", "owned"].includes(tab)) for (const id of Object.keys(ANIM_PACKS)) out.push({ kind: "anim", id });
  if (["all", "emote", "owned"].includes(tab)) {
    if (tab === "emote") for (const id of FREE_EMOTES) out.push({ kind: "emote", id });
    for (const id of Object.keys(SHOP_EMOTES)) out.push({ kind: "emote", id });
  }
  return out.filter(o => (tab !== "owned" || offOwned(o.kind, o.id)) && (!search || offInfo(o.kind, o.id).n.toLowerCase().includes(search)));
}
function officialCard({ kind, id }) {
  const it = offInfo(kind, id), owned = offOwned(kind, id), using = kind === "anim" && H.state.profile?.avatar?.anim === id;
  const price = it.price ? plainPrice(it.price) : `<b class="free">Free</b>`;
  return `<button class="mk-card" data-mk-off="${offKey(kind, id)}">
    <div class="mk-thumb mk-official"><span class="mk-emoji">${it.e}</span>${using ? `<span class="mk-owned">Using</span>` : owned ? `<span class="mk-owned">Owned</span>` : ""}<span class="mk-style">${kind === "anim" ? "Animation" : "Emote"}</span></div>
    <div class="card-title">${esc(it.n)}</div>
    <div class="mk-by">${kind === "anim" ? "Animation pack" : "Emote"} · by <b>Blockhaven</b></div>
    <div class="mk-price">${price}</div></button>`;
}
let offView = null;
function openOfficial(key) {
  const [kind, id] = key.split(":");
  const it = offInfo(kind, id);
  if (!it) return;
  H.closeModal();
  H.state.modal = { type: "official", key, onClose: () => { offView?.then(v => v?.destroy()); offView = null; } };
  drawOfficial();
}
function drawOfficial() {
  offView?.then(v => v?.destroy()); offView = null;
  const [kind, id] = H.state.modal.key.split(":");
  const it = offInfo(kind, id), S = H.state, owned = offOwned(kind, id);
  const using = kind === "anim" && S.profile?.avatar?.anim === id;
  let action;
  if (!S.user) action = `<button class="play-btn" data-mk="login">Log in to buy</button>`;
  else if (kind === "anim" && owned) action = using ? `<button class="play-btn mk-gray" data-mk-anim="">Stop using</button>` : `<button class="play-btn" data-mk-anim="${id}">Use this animation</button>`;
  else if (owned) action = `<button class="play-btn mk-gray" disabled>You own this emote</button>`;
  else action = `<button class="play-btn mk-buy" data-mk-offbuy="${kind}:${id}">Buy for ${ICON.brick} ${fmtNum(it.price)}</button>`;
  H.showModal(`<div class="game-detail">
    <div class="mk-big" id="off-view"></div>
    <div>
      <h2>${it.e} ${esc(it.n)}</h2>
      <div class="by">${kind === "anim" ? "Animation pack" : "Emote"} · by <b>Blockhaven</b></div>
      <div class="mk-bigprice">${it.price ? plainPrice(it.price) : `<b class="free">Free</b>`}</div>
      ${action}
      ${kind === "anim" ? `<p class="desc">${esc(it.d)}</p><p class="mk-note">Your avatar uses it in every 3D game, and everyone else sees it too.</p>`
        : `<p class="mk-note">In a 3D game press <b>.</b> or the 😀 button for your emotes, or type <b>/e ${id}</b> in chat.</p>`}
    </div></div>`);
  const look = fixA(S.profile?.avatar);
  // the preview plays the animation: for packs it loops standing → walking → jumping
  offView = preview3D(document.getElementById("off-view"), look, {
    animate: kind === "anim"
      ? (m, t, dt) => { m.userData.anim = id; const ph = t % 7; animateAvatar(m, t, ph >= 2 && ph < 5.5, ph < 5.5 || ph > 6.6, dt); m.position.y = ph >= 5.5 && ph <= 6.6 ? Math.sin((ph - 5.5) / 1.1 * Math.PI) * 1.2 : 0; }
      : (m, t) => { const e = EMOTES[id]; if (!e) return; const len = e.len + (e.loop ? 0 : 0.6), et = t % (e.loop ? e.len * 2 : len); if (!e.loop && et < 1 / 30) clearEmote(m); poseEmote(m, id, e.loop ? et % e.len : Math.min(et, e.len)); },
  });
}
async function buyOfficial(key) {
  const S = H.state;
  if (!S.user) return H.openAuth("login", "Log in to buy items.");
  const [kind, id] = key.split(":"), it = offInfo(kind, id);
  if (!it?.price || offOwned(kind, id)) return;
  try {
    await buyPass(S.user, S.profile, { id: SHOP_GAME, title: "Marketplace" }, { id: kind === "anim" ? animPassId(id) : emotePassId(id), name: it.n, price: it.price });
  } catch (e) { return toast(e.message || "Purchase failed.", "err"); }
  // show the new "owned" state once the profile updates
  setTimeout(() => { if (H.state.modal?.type === "official") drawOfficial(); }, 400);
}
async function useAnim(id) {
  const av = fixA(H.state.profile?.avatar);
  if (id) av.anim = id; else delete av.anim;
  await saveAvatar(av);
  toast(id ? `Using the ${esc(ANIM_PACKS[id]?.n || M.items[id.slice(2)]?.name || "new")} animation` : "Back to the normal animation");
  setTimeout(() => { if (H.state.modal?.type === "official") drawOfficial(); else if (H.state.modal?.type === "item") drawItem(); }, 400);
}

// ---------- item details ----------
let view3d = null, show3d = false;
function stop3D() { view3d?.then(v => v?.destroy()); view3d = null; }
export function openItem(id) {
  if (!M.items[id]) return;
  confirmDel = null;
  H.closeModal();
  H.state.modal = { type: "item", id, onClose: stop3D };
  show3d = false;
  drawItem();
}
export function updateItemModal() {
  if (document.activeElement?.closest?.(".mk-price-edit, .mk-disc")) return;
  if (H.state.modal?.type === "item" && !show3d) drawItem();
}
function itemLook(it) {
  const S = H.state;
  if (it.type === "bundle") return fixA(it.look);
  const base = M.tryOn && S.user ? fixA(S.profile?.avatar) : MANNEQUIN;
  if (ACC(it.type)) return { ...base, gear: [...(base.gear || []).filter(k => k !== accKey(it.id)).slice(0, MAX_GEAR - 1), accKey(it.id)] };   // (worn as gear)
  const eq = equipData(it);
  return { ...base, ...(eq ? { [it.type]: eq } : {}) };
}
function drawItem() {
  stop3D();
  const id = H.state.modal.id, it = { id, ...M.items[id] };
  if (!M.items[id]) return H.closeModal();
  const S = H.state, me = S.user?.uid, owned = !!M.inv[id], mine = it.creator === me;
  const myAv = fixA(S.profile?.avatar);
  const wearing = ACC(it.type) ? wearingAcc(myAv, id) : it.type !== "bundle" && myAv[it.type]?.id === id;
  const included = it.type === "bundle" ? Object.keys(it.items || {}).filter(k => M.items[k]).map(k => M.items[k].name) : [];
  const st = styleOf(it);
  const orig = copyOf(id);
  let action;
  if (orig && mine) action = `<div class="mk-copy-box"><b>This is an exact copy</b> of “${esc(orig.name)}” by ${esc(orig.creatorName)}, which was made first.
      You can't wear it and nobody can buy it until you change it into your own design, or delete it.
      <div class="mk-owner-btns"><button class="btn btn-primary btn-sm" data-mk-edit="${esc(id)}">${ICON.create} Edit it</button><button class="btn btn-sm mk-del ${confirmDel === id ? "armed" : ""}" data-mk-del="${esc(id)}">${confirmDel === id ? "Click again to delete" : "Delete it"}</button></div></div>`;
  else if (orig && !owned) action = `<button class="play-btn mk-gray" disabled>Copy of “${esc(orig.name)}”</button>`;
  else if (!S.user) action = `<button class="play-btn" data-mk="login">Log in to buy</button>`;
  else if (owned && ANIM_TYPE(it.type)) {
    action = it.type === "emote" ? `<button class="play-btn mk-gray" disabled>You own this emote</button>`
      : myAv.anim === "m:" + id ? `<button class="play-btn mk-gray" data-mk-anim="">Stop using</button>` : `<button class="play-btn" data-mk-anim="m:${esc(id)}">Use this animation</button>`;
  } else if (owned) {
    action = it.type === "bundle"
      ? `<button class="play-btn" data-mk-wear="${esc(id)}">Wear this look</button>`
      : wearing ? `<button class="play-btn mk-gray" data-mk-unwear="${ACC(it.type) ? "acc:" + esc(id) : it.type}">Take off</button>`
        : `<button class="play-btn" data-mk-wear="${esc(id)}">Wear</button>`;
  } else if (it.deleted) action = `<button class="play-btn mk-gray" disabled>${it.removed ? "Removed from the Marketplace" : "Removed by creator"}</button>`;
  else if (it.offsale) action = `<button class="play-btn mk-gray" disabled>Off sale</button>`;
  else action = `<button class="play-btn mk-buy" data-mk-buy="${esc(id)}">${salePrice(it) > 0 ? `Buy for ${ICON.brick} ${fmtNum(salePrice(it))}` : "Get for free"}</button>`;
  const disc = discountOf(it);
  H.showModal(`<div class="game-detail">
    <div class="mk-big ${it.type}" id="item-view">${ACC(it.type) ? accPic(cleanArt(it.art, "acc")) : avatarSVG(itemLook(it), "full")}
      <div class="mk-viewbar">
        ${it.type !== "bundle" && S.user ? `<label class="mk-try"><input type="checkbox" data-mk="tryon" ${M.tryOn ? "checked" : ""}> Try it on</label>` : "<span></span>"}
        <button class="tab" data-mk="view3d">View in 3D</button>
      </div></div>
    <div>
      <h2>${esc(it.name)}</h2>
      <div class="by">${TYPE_LABEL[it.type]}${st ? " · " + STYLE_LABEL[st] : ""} · by <b>${esc(it.creatorName)}</b></div>
      ${ACC(it.type) ? `<div class="mk-acc-note">🧊 Goes on: <b>${esc(SLOTS[ACC_SLOTS.includes(it.slot) ? it.slot : "back"].n)}</b>. It shows in every 3D game, and you can wear up to ${MAX_GEAR} pieces of 3D gear at once. Press <b>View in 3D</b> to see it on you.</div>` : ""}
      <div class="mk-bigprice">${priceTag(it)}</div>
      ${disc ? `<p class="mk-sale-note">${disc}% off${it.discEnd ? ` · ends in ${timeLeft(it.discEnd)}` : ""}</p>` : ""}
      ${action}
      ${owned ? `<p class="mk-note">${ICON.avatar} You own this${mine ? " (you made it)" : ""}.</p>` : ""}
      ${it.type === "anim" ? `<p class="mk-note">Changes how you stand, walk and jump in every 3D game, and everyone else sees it too.</p>` : it.type === "emote" ? `<p class="mk-note">In a 3D game press <b>.</b> or the 😀 button to open your emotes.</p>` : ""}
      ${included.length ? `<p class="desc">Includes: ${included.map(esc).join(", ")}</p>` : ""}
      <div class="stats-grid" style="grid-template-columns:repeat(3,1fr)">
        <div class="stat"><b>${fmtNum(it.sales || 0)}</b><span>Sold</span></div>
        <div class="stat"><b>${TYPE_LABEL[it.type]}</b><span>Type</span></div>
        <div class="stat"><b>${it.t ? new Date(it.t).toLocaleDateString() : "--"}</b><span>Created</span></div>
      </div>
      ${isDiscounter() && !it.deleted && (it.price || 0) > 0 ? discountForm(id, it, disc) : ""}
      ${isDiscounter() && !it.deleted ? `<div class="mk-owner-btns"><button class="btn btn-sm mk-del ${adminRmArm === id ? "armed" : ""}" data-mk-adminrm="${esc(id)}">${adminRmArm === id ? "Click again: remove it and refund owners" : "Admin: remove from Marketplace"}</button></div>
        ${adminRmArm === id ? `<p class="mk-note">${(it.sales || 0) > 0 ? `${fmtNum(it.sales)} ${it.sales === 1 ? "person owns" : "people own"} this. It's taken away from them and each gets back what they paid.` : "Nobody owns this, so it just disappears."}</p>` : ""}` : ""}
      ${mine && !it.deleted ? `<form class="mk-price-edit" data-price-form="${esc(id)}">
        <label for="mk-new-price">Price</label>
        <span class="mk-price-input">${ICON.brick}<input id="mk-new-price" name="price" type="number" min="0" step="1" value="${it.price || 0}" required></span>
        <button class="btn btn-primary btn-sm" type="submit">Save price</button>
      </form>` : ""}
      ${mine && !orig ? `<div class="mk-owner-btns">
        ${ANIM_TYPE(it.type) && !it.deleted ? `<a class="btn btn-ghost btn-sm" href="animator.html?edit=${esc(id)}">${ICON.create} Edit in the Animation Editor</a>`
          : it.type !== "bundle" && !it.deleted ? `<button class="btn btn-ghost btn-sm" data-mk-edit="${esc(id)}">${ICON.create} Edit</button>` : ""}
        <button class="btn btn-ghost btn-sm" data-mk-sale="${esc(id)}">${it.offsale ? "Put back on sale" : "Take off sale"}</button>
        <button class="btn btn-sm mk-del ${confirmDel === id ? "armed" : ""}" data-mk-del="${esc(id)}">${confirmDel === id ? "Click again to delete" : "Delete"}</button></div>
        ${confirmDel === id ? `<p class="mk-note">${(it.sales || 0) > 0 ? `${fmtNum(it.sales)} ${it.sales === 1 ? "person owns" : "people own"} this. It leaves the Marketplace for good, but they keep it.` : "Nobody has bought this yet, so it will be removed completely."}</p>` : ""}` : ""}
    </div></div>
    ${recommended(it)}`);
  if (ANIM_TYPE(it.type) && it.anim) playAnimPreview(id, it, myAv);
}
/** Player-made animations: the big preview is a 3D avatar playing it (packs loop standing → walking → jumping). */
function playAnimPreview(id, it, look) {
  const name = "m:" + id, box = document.getElementById("item-view");
  if (!box) return;
  registerAnim(name, it.anim, { n: it.name });
  box.innerHTML = "";
  const em = it.type === "emote";
  view3d = preview3D(box, look, {
    animate: !em
      ? (m, t, dt) => { m.userData.anim = name; const ph = t % 7; animateAvatar(m, t, ph >= 2 && ph < 5.5, ph < 5.5 || ph > 6.6, dt); m.position.y = ph >= 5.5 && ph <= 6.6 ? Math.sin((ph - 5.5) / 1.1 * Math.PI) * 1.2 : 0; }
      : (m, t) => { const e = EMOTES[name]; if (!e) return; const len = e.len + (e.loop ? 0 : 0.6), et = t % (e.loop ? e.len * 2 : len); if (!e.loop && et < 1 / 30) clearEmote(m); poseEmote(m, name, e.loop ? et % e.len : Math.min(et, e.len)); },
  });
}
/** "More like this": other items of the same type (same creator first). */
function recommended(it) {
  const me = H.state.user?.uid;
  const more = list().filter(x => x.id !== it.id && x.type === it.type && !x.offsale && !x.deleted && (x.creator === me || !copyOf(x.id)))
    .sort((a, b) => (b.creator === it.creator) - (a.creator === it.creator) || (b.sales || 0) - (a.sales || 0)).slice(0, 6);
  return more.length ? `<h3 class="mk-rec-h">Recommended</h3><div class="mk-grid mk-rec">${more.map(card).join("")}</div>` : "";
}
function toggle3D() {
  const it = { id: H.state.modal.id, ...M.items[H.state.modal.id] };
  const box = document.getElementById("item-view");
  show3d = !show3d;
  if (!show3d) return drawItem();
  const holder = document.createElement("div");
  holder.className = "p3d";
  box.querySelector(".av-svg").replaceWith(holder);
  box.querySelector('[data-mk="view3d"]').textContent = "View in 2D";
  view3d = preview3D(holder, itemLook(it), { focus: it.type === "hat" || it.type === "face" ? "head" : "body", fp: true });
}

async function buy(id) {
  const S = H.state;
  if (!S.user) return H.openAuth("login", "Log in to buy items.");
  const it = M.items[id];
  if (!it || it.offsale || it.deleted) return;
  if (M.inv[id]) return toast("You already own this.");
  if (copyOf(id)) return toast("This is a copy of another creator's item, so it can't be bought.", "err");
  const uid = S.user.uid, price = salePrice(it); // what you saw on the button
  try {
    // read the item fresh, so a price or discount change since you opened it is caught
    const [bSnap, iSnap] = await Promise.all([get(ref(db, `users/${uid}/bricks`)), get(ref(db, `market/items/${id}`))]);
    const bricks = bSnap.val() || 0, fresh = iSnap.val();
    if (!fresh) return toast("That item is gone.", "err");
    const now = salePrice(fresh);
    if (now !== price) return toast(`The price just changed to ${fmtNum(now)}. Check it and buy again.`, "err");
    if (bricks < price) return toast(`You need ${fmtNum(price - bricks)} more ${SITE.currency}. Play games to earn more!`, "err");
    const t = Date.now();
    const upd = {
      [`users/${uid}/bricks`]: bricks - price,
      [`inventory/${uid}/${id}`]: { t, price },
      [`market/items/${id}/sales`]: (fresh.sales || 0) + 1,
      ...saleEntries(fresh, id, uid, S.profile.username),
    };
    if (it.type === "bundle") {
      for (const sub of Object.keys(it.items || {})) if (!M.inv[sub] && M.items[sub]) upd[`inventory/${uid}/${sub}`] = { t, via: id };
    }
    await update(ref(db), upd);
    toast(`You got ${esc(it.name)}!`);
  } catch (e) {
    H.dbProblem(e);
    toast("Purchase failed. Please try again.", "err");
  }
}

export async function wear(id) {
  const S = H.state, it = M.items[id];
  if (!S.user || !it || !M.inv[id]) return;
  if (wearBlocked(id)) return toast("That's an exact copy of someone else's item. Edit it or delete it first.", "err");
  let av = fixA(S.profile.avatar);
  if (it.type === "bundle") {
    const look = fixA(it.look);
    av = { head: look.head, torso: look.torso, arms: look.arms, legs: look.legs };
    for (const k of Object.keys(ITEM_TYPES)) if (look[k] && M.inv[look[k].id] && !wearBlocked(look[k].id)) av[k] = look[k];
  } else if (ACC(it.type)) {
    // 🧊 an accessory: add it to your 3D gear (up to MAX_GEAR pieces)
    const g = cleanGear(av.gear).filter(k => k !== accKey(id) && !k.startsWith("t:"));
    if (g.length >= MAX_GEAR) return toast(`You're already wearing ${MAX_GEAR} pieces of 3D gear. Take one off in Avatar → 3D Gear first.`, "err");
    av.gear = [...g, accKey(id)];
  } else {
    const eq = equipData({ ...it, id });
    if (eq) av[it.type] = eq;
  }
  await saveAvatar(av);
  toast(it.type === "bundle" ? "Look applied!" : `Wearing ${esc(it.name)}`);
}
async function unwear(type) {
  const av = fixA(H.state.profile.avatar);
  if (type.startsWith("acc:")) { av.gear = (av.gear || []).filter(k => k !== accKey(type.slice(4))); if (!av.gear.length) delete av.gear; }   // (an accessory)
  else delete av[type];
  await saveAvatar(av);
}
export async function saveAvatar(av) {
  const uid = H.state.user.uid;
  av = fixA(av);
  try {
    await update(ref(db), { [`users/${uid}/avatar`]: av });
    update(ref(db, `online/${uid}`), { avatar: av }).catch(() => {});
  } catch (e) { H.dbProblem(e); toast("Couldn't save avatar.", "err"); }
}

async function changePrice(id, value) {
  const it = M.items[id];
  if (!it || it.creator !== H.state.user?.uid || it.deleted) return;
  const price = Math.floor(Number(value));
  if (!(price >= 0 && price <= MAX_PRICE)) return toast("Price must be 0 or more.", "err");
  if (price === (it.price || 0)) return toast("That's already the price.");
  try {
    await update(ref(db, `market/items/${id}`), { price });
    toast(`${esc(it.name)} now costs ${price > 0 ? fmtNum(price) + " " + SITE.currency : "nothing (free)"}.`);
    document.activeElement?.blur?.();
    drawItem();
  } catch (e) { H.dbProblem(e); toast("Couldn't change the price.", "err"); }
}

let confirmDel = null;
async function deleteItem(id) {
  if (confirmDel !== id) { confirmDel = id; return drawItem(); }
  confirmDel = null;
  const it = M.items[id];
  if (!it || it.creator !== H.state.user?.uid) return;
  try {
    const sales = (await get(ref(db, `market/items/${id}/sales`))).val() || 0;
    if (sales > 0) await update(ref(db, `market/items/${id}`), { deleted: true, offsale: true });
    else await update(ref(db), { [`market/items/${id}`]: null });
    H.closeModal();
    toast(`Deleted ${esc(it.name)}.`);
    const av = fixA(H.state.profile.avatar);
    if (av[it.type]?.id === id) { delete av[it.type]; saveAvatar(av); }
  } catch (e) { H.dbProblem(e); toast("Couldn't delete it.", "err"); }
}

// ---------- admin removal ----------
// An admin can remove any item from the Marketplace for good. Everyone who owns it loses it and gets back what they paid.
// (Each player's own browser does their part the next time they're online, because only you can change your own inventory and Bricks.)
let adminRmArm = null;
async function adminRemove(id) {
  if (!isDiscounter()) return;
  if (adminRmArm !== id) { adminRmArm = id; return drawItem(); }
  adminRmArm = null;
  const it = M.items[id];
  if (!it) return;
  try {
    await update(ref(db, `market/items/${id}`), { removed: true, deleted: true, offsale: true });
    H.closeModal();
    toast(`Removed ${esc(it.name)}. Owners will be refunded.`);
  } catch (e) { H.dbProblem(e); toast("Couldn't remove it. The new database rules may not be live yet.", "err"); }
}
const refunding = new Set();
async function takeBackRemoved() {
  const S = H.state, uid = S.user?.uid;
  if (!uid || S.user.isAnonymous) return;
  const gone = Object.entries(M.inv).filter(([id, e]) => !refunding.has(id) && (M.items[id]?.removed || (e && e.via && M.items[e.via]?.removed)));
  if (!gone.length) return;
  gone.forEach(([id]) => refunding.add(id));
  try {
    const up = {};
    let refund = 0;
    const names = [];
    for (const [id, e] of gone) {
      up[`inventory/${uid}/${id}`] = null;
      if (!e.via) refund += Math.max(0, Number(e.price) || 0);   // (items that came free inside a bundle are refunded with the bundle)
      names.push(M.items[id]?.name || M.items[e.via]?.name || "an item");
    }
    if (refund > 0) {
      const bricks = (await get(ref(db, `users/${uid}/bricks`))).val() || 0;
      up[`users/${uid}/bricks`] = bricks + refund;
    }
    await update(ref(db), up);
    // take them off your avatar too
    const av = fixA(S.profile?.avatar);
    let changed = false;
    for (const [id] of gone) {
      for (const k of Object.keys(ITEM_TYPES)) if (av[k]?.id === id) { delete av[k]; changed = true; }
      if ((av.gear || []).includes(accKey(id))) { av.gear = av.gear.filter(g => g !== accKey(id)); changed = true; }
    }
    if (changed) saveAvatar(av);
    toast(`🛒 ${names.map(esc).join(", ")} ${names.length === 1 ? "was" : "were"} removed from the Marketplace.${refund > 0 ? ` You got ${fmtNum(refund)} ${SITE.currency} back.` : ""}`, "ok");
  } catch (e) { H.dbProblem(e); gone.forEach(([id]) => refunding.delete(id)); }
}

// ---------- discounts (owner accounts only) ----------
// Update 3.0 ended every sale. The first time an owner account loads the Marketplace after it, their browser takes
// the discounts off (only owners are allowed to change discounts), and remembers that it's done.
let endingSales = false;
async function endOldSales() {
  if (endingSales || !isDiscounter()) return;
  try { if (localStorage.getItem("bh-sales-ended-3.0")) return; } catch { return; }
  const up = {};
  for (const it of list()) if (it.disc || it.discEnd) { up[`market/items/${it.id}/disc`] = null; up[`market/items/${it.id}/discEnd`] = null; }
  endingSales = true;
  try { if (Object.keys(up).length) await update(ref(db), up); localStorage.setItem("bh-sales-ended-3.0", "1"); if (Object.keys(up).length) toast(`🏷️ Ended ${Object.keys(up).length / 2} sales (update 3.0).`); }
  catch { endingSales = false; }
}
// "End every sale": takes the discount off every item in one write
document.addEventListener("click", async e => {
  if (!e.target.closest("[data-mk-endall]") || !isDiscounter()) return;
  const up = {};
  for (const it of list()) if (it.disc || it.discEnd) { up[`market/items/${it.id}/disc`] = null; up[`market/items/${it.id}/discEnd`] = null; }
  try { await update(ref(db), up); toast(`Ended ${Object.keys(up).length / 2} sale${Object.keys(up).length === 2 ? "" : "s"}.`); }
  catch (err) { H.dbProblem(err); toast("Couldn't end the sales. Re-paste database.rules.json into Firebase.", "err"); }
});
const DISC_LENGTHS = [["0", "Until I remove it"], ["3600000", "1 hour"], ["86400000", "1 day"], ["259200000", "3 days"], ["604800000", "1 week"]];
function discMath(it, pct) {
  if (!it) return "";
  pct = Math.min(100, Math.max(1, Math.round(pct) || 0));
  const price = it.price || 0, pays = Math.round((price * (100 - pct)) / 100), gets = splitSale(price).creator;
  return `Buyers pay ${ICON.brick}<b>${fmtNum(pays)}</b> instead of ${fmtNum(price)}. ${esc(it.creatorName)} still gets ${ICON.brick}<b>${fmtNum(gets)}</b> per sale.`;
}
function discountForm(id, it, disc) {
  return `<form class="mk-disc" data-disc-form="${esc(id)}">
    <div class="mk-disc-row"><label>Discount</label>
      <span class="mk-price-input"><input name="pct" type="number" min="1" max="100" step="1" value="${disc || 25}" required>%</span>
      <select class="mk-select" name="len">${disc && it.discEnd ? `<option value="keep">Keep end (${timeLeft(it.discEnd)} left)</option>` : ""}${DISC_LENGTHS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>
      <button class="btn btn-primary btn-sm" type="submit">${disc ? "Update" : "Put on sale"}</button>
      ${disc ? `<button class="btn btn-ghost btn-sm" type="button" data-mk-undisc="${esc(id)}">End sale</button>` : ""}</div>
    <p class="mk-disc-math">${discMath(it, disc || 25)}</p></form>`;
}
async function setDiscount(id, pct, len) {
  if (!isDiscounter()) return;
  pct = Math.round(Number(pct));
  if (!(pct >= 1 && pct <= 100)) return toast("Pick a discount from 1% to 100%.", "err");
  const ms = Number(len) || 0;
  try {
    await update(ref(db, `market/items/${id}`), len === "keep" ? { disc: pct } : { disc: pct, discEnd: ms ? Date.now() + ms : null });
    document.activeElement?.blur?.();
    toast(`${esc(M.items[id]?.name || "Item")} is ${pct}% off!`);
    drawItem();
  } catch (e) { H.dbProblem(e); toast("Couldn't set the discount. Re-paste database.rules.json into Firebase.", "err"); }
}
async function endDiscount(id) {
  try { await update(ref(db, `market/items/${id}`), { disc: null, discEnd: null }); toast("Sale ended."); drawItem(); }
  catch (e) { H.dbProblem(e); toast("Couldn't end the sale.", "err"); }
}

async function toggleSale(id) {
  const it = M.items[id];
  try { await update(ref(db, `market/items/${id}`), { offsale: !it.offsale }); }
  catch (e) { H.dbProblem(e); }
}

// ---------- create ----------
// Drafts are kept per type + style, so switching tabs never loses work.
// Switching style (pixel -> vector -> 3D blocks) carries your latest drawing over: every edit gets a
// number from a counter, and when you open a style whose draft is older than another style's,
// the newer drawing is converted into this style (see convertArt in assets.js).
const C = { type: "hat", style: { hat: "pixel", face: "pixel", shirt: "pixel", skin: "tex", acc: "voxel" }, side: "front", art: {}, ver: {}, shirt: { base: "#ffffff", sleeves: "short" }, acc: { slot: "back", sz: 1 }, editing: null };
let editor = null, prev3d = null, raf = 0, verN = 0;
// 🎨 The Studio keeps its layers here while the Create window is open, so you can close it, look at the result and go back in.
const STU = { key: "", ver: -1, session: null, auto: true, studio: null };
addEventListener("bh:texready", () => { if (H.state.modal?.type === "create") refreshPreview(); });
const draftKey = (t, st, side = "") => `${t}:${st}${side ? ":" + side : ""}`;
const sidesOf = t => (t === "shirt" ? ["front", "back"] : [""]);

function cleanupCreate() {
  STU.studio?.close(); STU.studio = null;
  editor?.then?.(e => e?.destroy()); editor = null;
  prev3d?.then(p => p?.destroy()); prev3d = null;
}

export function openCreate(editId) {
  const S = H.state;
  if (!S.user) return H.openAuth("login", "Log in to create items.");
  H.closeModal();
  if (editId) loadForEdit(editId);
  else C.editing = null;
  H.state.modal = { type: "create", onClose: () => { cleanupCreate(); STU.session = null; STU.key = ""; STU.auto = true; } };
  drawCreate();
}

/** Puts a published item's art into the drafts so it can be changed. */
function loadForEdit(id) {
  const it = M.items[id];
  if (!it || it.creator !== H.state.user.uid || it.type === "bundle") return;
  const t = it.type, eq = equipData({ ...it, id });
  C.type = t; C.editing = id;
  C.style[t] = (eq?.art || eq?.back)?.style || C.style[t];
  for (const side of sidesOf(t)) {
    const k = draftKey(t, C.style[t], side);
    C.art[k] = (side === "back" ? eq?.back : eq?.art) || null;
    C.ver[k] = ++verN;
  }
  if (t === "shirt") { C.shirt.base = eq?.base || "#ffffff"; C.shirt.sleeves = eq?.sleeves || "none"; C.side = "front"; }
  if (ACC(t)) C.acc = { slot: ACC_SLOTS.includes(it.slot) ? it.slot : "back", sz: Number(it.sz) >= ACC_SZ[0] && Number(it.sz) <= ACC_SZ[1] ? Number(it.sz) : 1 };
}

/** If another style has a newer drawing than this one, convert it into this style. */
function syncStyle(t, st) {
  for (const side of sidesOf(t)) {
    const key = draftKey(t, st, side);
    let best = null;
    for (const other of ITEM_TYPES[t].styles) {
      const k = draftKey(t, other, side);
      if (other !== st && (C.ver[k] || 0) > (C.ver[key] || 0) && (!best || C.ver[k] > C.ver[best])) best = k;
    }
    if (!best) continue;
    C.art[key] = convertArt(C.art[best], t, st);
    C.ver[key] = C.ver[best];
  }
}

function bundleLook() {
  const uid = H.state.user.uid;
  const av = fixA(H.state.profile.avatar);
  const look = { head: av.head, torso: av.torso, arms: av.arms, legs: av.legs }, items = {}, skipped = [];
  for (const k of Object.keys(ITEM_TYPES)) {
    if (!av[k]) continue;
    const src = M.items[av[k].id];
    if (src && src.creator === uid && !copyOf(av[k].id)) { look[k] = av[k]; items[av[k].id] = true; }
    else skipped.push(src ? src.name : TYPE_LABEL[k]);
  }
  return { look, items, skipped };
}

/** The item as it would be worn, built from the current drafts (of the open type, or another one). */
function draftEquip(t = C.type) {
  const st = C.style[t];
  if (t === "shirt") {
    return cleanEquip({ id: "draft", art: C.art[draftKey(t, st, "front")], back: C.art[draftKey(t, st, "back")], base: C.shirt.base, sleeves: C.shirt.sleeves }, "shirt");
  }
  return cleanEquip({ id: "draft", art: C.art[draftKey(t, st)] }, t);
}
/** Has the player drawn anything (not yet published) for this item type? */
const hasDraft = t => sidesOf(t).some(side => C.art[draftKey(t, C.style[t], side)]);
/**
 * Your avatar wearing everything you're working on: the item that's open, plus whatever you've drawn
 * in the other tabs (so a face you drew shows up while you make Body Paint, and the other way round).
 */
function draftLook() {
  const look = { ...fixA(H.state.profile.avatar) };
  for (const t of Object.keys(ITEM_TYPES)) {
    if (t !== C.type && !hasDraft(t)) continue; // nothing drawn there: keep what you're wearing
    if (ACC(t)) {   // 🧊 the accessory you're making: worn as temporary gear "t:accdraft", on its spot, at its size
      const eq = draftEquip(t);
      look.gear = (look.gear || []).filter(k => k !== "t:accdraft").slice(0, MAX_GEAR - 1);
      if (eq?.art) { setTempGear("t:accdraft", { acc: { art: eq.art, slot: C.acc.slot, sz: C.acc.sz } }); look.gear.push("t:accdraft"); }
      continue;
    }
    const eq = draftEquip(t);
    delete look[t];
    if (eq) look[t] = eq;
  }
  return look;
}
function refreshPreview() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    if (H.state.modal?.type !== "create" || !ITEM_TYPES[C.type]) return;
    const p2 = document.getElementById("cr-2d");
    if (p2) p2.innerHTML = ACC(C.type) ? accPic(draftEquip()?.art) : avatarSVG(draftLook(), FULL_BODY(C.type) ? "full" : "head");
    prev3d?.then(p => p?.set(draftLook()));
    // an exact copy of someone else's item can't be published
    const box = document.getElementById("cr-copy"), btn = document.querySelector("#create-form button[type=submit]");
    const cp = draftCopy(draftEquip(), C.type, C.editing);
    if (box) {
      box.hidden = !cp;
      if (cp) box.innerHTML = `<b>This is an exact copy</b> of “${esc(cp.name)}” by ${esc(cp.creatorName)}. Change something to make it your own,
        or <button class="link-btn" data-cr-clear>delete this drawing</button>.`;
    }
    if (btn) btn.disabled = !!cp;
  });
}

function drawCreate() {
  cleanupCreate();
  const S = H.state, t = C.type, isItem = !!ITEM_TYPES[t];
  const st = isItem ? C.style[t] : null;
  const editing = C.editing && M.items[C.editing] ? M.items[C.editing] : null;
  if (!editing) C.editing = null;
  if (isItem) syncStyle(t, st);
  const typeTabs = [...Object.entries(ITEM_TYPES).map(([k, v]) => [k, v.label]), ["bundle", "Avatar"]];
  const bundle = !isItem ? bundleLook() : null;
  const { creator } = splitSale(100);
  const styles = isItem ? ITEM_TYPES[t].styles : [];
  H.showModal(`<h2 style="font-size:24px;font-weight:900;margin-bottom:4px">${editing ? `Edit “${esc(editing.name)}”` : "Create"}</h2>
    <p class="muted" style="font-weight:700;margin-bottom:14px">${editing ? "Change the design, then save. People who already own it keep the old look until they put it on again."
      : t === "skin" ? "Paint right onto your avatar in 3D: any side of any body part, even pants. Spin it around to reach every side."
      : isItem ? "Make your item, check it in 2D and 3D, then put it on sale. Switch between Pixel, Vector and 3D and your drawing comes with you."
      : "Sell your current avatar look. Buyers get your colors plus any items in it that you made."}</p>
    ${editing ? "" : `<div class="tabs">${typeTabs.map(([k, l]) => `<button class="tab ${t === k ? "active" : ""}" data-ct="${k}">${l}</button>`).join("")}</div>`}
    ${styles.length > 1 ? `<div class="tabs style-tabs">${styles.map(s => `<button class="tab ${st === s ? "active" : ""}" data-cs="${s}">${STYLE_LABEL[s]}</button>`).join("")}</div>` : ""}
    ${t === "shirt" ? `<div class="shirt-opts">
        <div class="tabs" style="margin:0">${["front", "back"].map(s => `<button class="tab ${C.side === s ? "active" : ""}" data-side="${s}">${s === "front" ? "Front" : "Back"}</button>`).join("")}</div>
        <label>Sleeves <select class="mk-select" data-sleeves>${[["none", "None"], ["short", "Short"], ["long", "Long"]].map(([k, l]) => `<option value="${k}" ${C.shirt.sleeves === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <div class="base-row"><span>Shirt color</span>${PALETTE.map(c => `<button class="sw ${C.shirt.base === c ? "sel" : ""}" style="background:${c}" data-base="${c}"></button>`).join("")}
          <button class="sw sw-wheel" data-base-wheel title="Any color"></button></div>
      </div>` : ""}
    ${ACC(t) ? `<div class="shirt-opts acc-opts">
        <label>Where it goes <select class="mk-select" data-acc-slot>${ACC_SLOTS.map(k => `<option value="${k}" ${C.acc.slot === k ? "selected" : ""}>${esc(SLOTS[k].n)}</option>`).join("")}</select></label>
        <label>Size <input type="range" data-acc-sz min="${ACC_SZ[0]}" max="${ACC_SZ[1]}" step="0.05" value="${C.acc.sz}"><b data-acc-szn>${C.acc.sz}×</b></label>
        <span class="mk-note" style="margin:0">Build it any way you like: it's centered on the spot you pick, and the 3D preview shows it on you.</span>
      </div>` : ""}
    <div class="mk-create ${t === "skin" ? "wide" : ""}">
      <div id="cr-editor">${!isItem ? `<div class="mk-big bundle">${avatarSVG(bundle.look, "full")}</div>
           ${bundle.skipped.length ? `<p class="mk-note">Not included (made by someone else, or a copy): ${bundle.skipped.map(esc).join(", ")}</p>` : ""}
           <p class="mk-note">Change your look with the Avatar editor first, then come back here.</p>` : `<div class="loading" style="min-height:200px"><div class="spinner"></div></div>`}</div>
      <div>
        ${isItem ? `<div class="cr-previews">
          <div class="cr-prev"><span>2D games</span><div id="cr-2d"></div></div>
          ${(st !== "voxel" && st !== "mesh" && st !== "paint" && st !== "tex") || ACC(t) ? `<div class="cr-prev"><span>${ACC(t) ? "On you in 3D games (drag to spin)" : "3D games (drag to spin)"}</span><div id="cr-3d" class="p3d"></div></div>` : ""}
        </div>
        <div class="mk-copy-box" id="cr-copy" hidden></div>` : ""}
        <form id="create-form">
          ${editing ? "" : `<label class="field"><span>Name</span><input name="name" maxlength="40" required placeholder="${isItem ? "e.g. Lava Crown" : "e.g. Sunset Explorer"}"></label>
          <label class="field"><span>Price (${SITE.currency})</span><input name="price" type="number" min="0" step="1" value="${isItem ? 25 : 75}" required></label>`}
          <div class="err" id="create-err"></div>
          <button class="btn btn-green btn-block" type="submit">${editing ? "Save changes" : `Publish for ${ICON.brick} ${PUBLISH_FEE}`}</button>
          ${editing ? `<button class="btn btn-ghost btn-block" type="button" data-cr-cancel style="margin-top:8px">Stop editing</button>`
            : `<p class="small-print">You have ${fmtNum(S.profile.bricks || 0)} ${SITE.currency}. Publishing costs ${PUBLISH_FEE}. You keep ${creator}% of every sale.</p>`}
        </form>
      </div>
    </div>`);
  const m = document.getElementById("modal");
  m.querySelectorAll("[data-ct]").forEach(b => (b.onclick = () => { C.type = b.dataset.ct; drawCreate(); }));
  m.querySelectorAll("[data-cs]").forEach(b => (b.onclick = () => { C.style[t] = b.dataset.cs; drawCreate(); }));
  m.querySelectorAll("[data-side]").forEach(b => (b.onclick = () => { C.side = b.dataset.side; drawCreate(); }));
  m.querySelectorAll("[data-base]").forEach(b => (b.onclick = () => {
    C.shirt.base = b.dataset.base;
    m.querySelectorAll("[data-base]").forEach(x => x.classList.toggle("sel", x === b));
    refreshPreview();
  }));
  const bw = m.querySelector("[data-base-wheel]");
  if (bw) bw.onclick = () => openColorWheel(bw, C.shirt.base, c => {
    C.shirt.base = c;
    m.querySelectorAll("[data-base]").forEach(x => x.classList.remove("sel"));
    refreshPreview();
  });
  const accSlot = m.querySelector("[data-acc-slot]"), accSz = m.querySelector("[data-acc-sz]");
  if (accSlot) accSlot.onchange = () => { C.acc.slot = accSlot.value; refreshPreview(); };
  if (accSz) accSz.oninput = () => { C.acc.sz = Math.round(+accSz.value * 100) / 100; m.querySelector("[data-acc-szn]").textContent = C.acc.sz + "×"; refreshPreview(); };
  const sl = m.querySelector("[data-sleeves]");
  if (sl) sl.onchange = () => { C.shirt.sleeves = sl.value; refreshPreview(); };
  m.querySelector("[data-cr-cancel]")?.addEventListener("click", () => { const id = C.editing; C.editing = null; openItem(id); });
  m.querySelector("#cr-copy")?.addEventListener("click", e => {
    if (!e.target.closest("[data-cr-clear]")) return;
    // throw the drawing away in every style, so nothing converts it back
    for (const k of Object.keys(C.art)) if (k.startsWith(t + ":")) { C.art[k] = null; C.ver[k] = ++verN; }
    drawCreate();
  });

  if (isItem) {
    const key = draftKey(t, st, t === "shirt" ? C.side : "");
    const host = m.querySelector("#cr-editor");
    host.innerHTML = "";
    const onChange = art => { C.art[key] = art; C.ver[key] = ++verN; refreshPreview(); };
    const no3D = e => { console.error(e); host.textContent = "3D needs WebGL, which this browser doesn't support."; };
    const myAv = draftLook(); // the 3D editors show everything you've drawn in the other tabs too
    if (st === "pixel") editor = Promise.resolve(pixelEditor(host, C.art[key], t, onChange));
    else if (st === "vector") editor = Promise.resolve(vectorEditor(host, C.art[key], t, onChange));
    else if (st === "paint") editor = paintEditor(host, C.art[key], myAv, onChange).catch(no3D);
    else if (st === "tex") editor = Promise.resolve(studioLauncher(host, key, myAv));
    else if (st === "mesh") editor = import("./meshedit.js").then(me => me.meshEditor(host, { art: C.art[key], hat: true, avatar: myAv, onChange: m => onChange(m ? encodeMesh(m) : null) })).catch(no3D);
    else editor = voxelEditor(host, C.art[key], myAv, onChange, { free: ACC(t) }).catch(no3D);   // (an accessory: no head in the middle)
    const p3 = m.querySelector("#cr-3d");
    if (p3) prev3d = preview3D(p3, draftLook(), { focus: FULL_BODY(t) || ACC(t) ? "body" : "head", fp: true }).catch(() => null);
    refreshPreview();
  }

  m.querySelector("#create-form").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    const err = m.querySelector("#create-err");
    btn.disabled = true; err.textContent = "";
    try {
      if (editing) {
        const id = C.editing;
        await saveEdit(id);
        C.editing = null;
        return openItem(id);
      }
      await publish(f.name.value.trim(), Math.floor(Number(f.price.value)), bundle);
      H.closeModal();
      M.tab = "mine";
      if (location.hash !== "#market") location.hash = "market"; else H.refresh();
    } catch (ex) { err.textContent = ex.message || "Couldn't publish."; btn.disabled = false; }
  });
}

/** The small box in the Create window for the Studio: a picture of what you made and a big button that opens the full-screen editor. */
function studioLauncher(host, key, look) {
  host.innerHTML = `<div class="mk-studio" style="text-align:center;padding:26px 14px;border:2px dashed #4f7cff66;border-radius:14px;background:#4f7cff12">
      <div style="font-size:46px;line-height:1">🎨</div>
      <h3 style="margin:8px 0 4px;font-size:20px;font-weight:900">The Studio</h3>
      <p class="muted" style="font-weight:700;margin:0 0 14px">Upload any picture, then move, resize and turn it on any body part. Draw, add shapes and text, and use as many layers as you like.</p>
      <button type="button" class="btn btn-green" id="stu-open" style="font-size:17px;padding:12px 26px">${C.art[key] ? "Keep editing" : "Open the Studio"}</button>
      <p class="mk-note" id="stu-note" style="margin:12px 0 0">${C.art[key] ? "Your design is saved here. It shows on your avatar on the right." : "Nothing made yet."}</p>
    </div>`;
  const open = async () => {
    if (STU.studio) return;
    if (!STU.session || STU.key !== key || STU.ver !== (C.ver[key] || 0)) {
      STU.session = await sessionFromArt(C.art[key]); STU.key = key; STU.ver = C.ver[key] || 0;
    }
    STU.auto = false;
    STU.studio = openStudio({
      session: STU.session, look,
      onCancel: () => { STU.studio = null; },
      onDone: art => {
        STU.studio = null;
        C.art[key] = art; C.ver[key] = ++verN; STU.ver = C.ver[key];
        const b = document.getElementById("stu-open"), n = document.getElementById("stu-note");
        if (b) b.textContent = art ? "Keep editing" : "Open the Studio";
        if (n) n.textContent = art ? "Saved. It shows on your avatar on the right." : "Nothing made yet.";
        refreshPreview();
      },
    });
  };
  host.querySelector("#stu-open").onclick = open;
  if (STU.auto && !C.art[key] && !C.editing) { STU.auto = false; setTimeout(() => { if (H.state.modal?.type === "create" && document.getElementById("stu-open")) open(); }, 150); }
  return { destroy() {} };
}

function checkDraft(t) {
  const eq = draftEquip();
  if (!eq || (t !== "shirt" && !eq.art)) throw new Error(C.style[t] === "voxel" ? "Place some blocks first!" : C.style[t] === "mesh" ? "Add a shape first!" : t === "skin" ? "Paint something first!" : "Draw something first!");
  const cp = draftCopy(eq, t, C.editing);
  if (cp) throw new Error(`That's an exact copy of “${cp.name}” by ${cp.creatorName}. Change it to make it your own.`);
  return eq;
}

async function publish(name, price, bundle) {
  const S = H.state, uid = S.user.uid, t = C.type;
  if (!name || name.length > 40) throw new Error("Give it a name (up to 40 characters).");
  if (!(price >= 0 && price <= MAX_PRICE)) throw new Error("Price must be 0 or more.");
  const item = { name, type: t, price, creator: uid, creatorName: S.profile.username, t: Date.now(), sales: 0 };
  if (ITEM_TYPES[t]) {
    const eq = checkDraft(t);
    if (eq.art) item.art = eq.art;
    if (t === "shirt") { if (eq.back) item.back = eq.back; item.base = eq.base || C.shirt.base; item.sleeves = eq.sleeves; }
    if (ACC(t)) { item.slot = C.acc.slot; item.sz = C.acc.sz; }   // 🧊 where it goes and how big
  } else {
    item.look = bundle.look;
    if (Object.keys(bundle.items).length) item.items = bundle.items;
  }
  const bricks = (await get(ref(db, `users/${uid}/bricks`))).val() || 0;
  if (bricks < PUBLISH_FEE) throw new Error(`Publishing costs ${PUBLISH_FEE} ${SITE.currency}. Play a game to earn some!`);
  const id = push(ref(db, "market/items")).key;
  try {
    await update(ref(db), {
      [`market/items/${id}`]: item,
      [`inventory/${uid}/${id}`]: { t: Date.now(), own: true },
      [`users/${uid}/bricks`]: bricks - PUBLISH_FEE,
    });
  } catch (e) { H.dbProblem(e); throw new Error("Couldn't publish. Check your database rules (see README)."); }
  if (ITEM_TYPES[t]) for (const k of Object.keys(C.art)) if (k.startsWith(t + ":")) { delete C.art[k]; delete C.ver[k]; }
  toast(`Published ${esc(name)}!`);
}

/** Saves new art onto an item you already published (free). */
async function saveEdit(id) {
  const it = M.items[id], t = C.type, uid = H.state.user.uid;
  if (!it || it.creator !== uid || it.deleted) throw new Error("You can't edit that item.");
  const eq = checkDraft(t);
  const upd = { art: eq.art || null };
  if (t === "shirt") Object.assign(upd, { back: eq.back || null, base: eq.base || C.shirt.base, sleeves: eq.sleeves });
  if (ACC(t)) Object.assign(upd, { slot: C.acc.slot, sz: C.acc.sz });
  try { await update(ref(db, `market/items/${id}`), upd); }
  catch (e) { H.dbProblem(e); throw new Error("Couldn't save. Check your database rules (see README)."); }
  // if you're wearing it, put the new version on
  const av = fixA(H.state.profile.avatar);
  if (av[t]?.id === id) { av[t] = equipData({ ...it, ...upd, id }); await saveAvatar(av); }
  if (ACC(t)) { const { forgetGear } = await import("./gear.js"); forgetGear(accKey(id)); }   // (load the new look next time it's drawn)
  for (const k of Object.keys(C.art)) if (k.startsWith(t + ":")) { delete C.art[k]; delete C.ver[k]; }
  toast(`Saved ${esc(it.name)}!`);
}

// ---------- clicks ----------
function onClick(e) {
  const tEl = e.target.closest("[data-item],[data-mk-unfilter],[data-mk],[data-mk-tab],[data-mk-buy],[data-mk-wear],[data-mk-unwear],[data-mk-sale],[data-mk-del],[data-mk-adminrm],[data-mk-edit],[data-mk-undisc],[data-mk-off],[data-mk-offbuy],[data-mk-anim]");
  if (!tEl) return;
  const d = tEl.dataset;
  if (d.mkOff) return openOfficial(d.mkOff);
  if (d.mkOffbuy) return buyOfficial(d.mkOffbuy);
  if (d.mkAnim != null) return useAnim(d.mkAnim);
  if (d.item) return openItem(d.item);
  if (d.mkTab) { M.tab = d.mkTab; M.filterOpen = false; return H.refresh(); }
  if (d.mkUnfilter) {
    if (d.mkUnfilter === "all") M.f = { price: "any", min: "", max: "", creator: "all", unowned: false };
    else if (d.mkUnfilter === "price") M.f = { ...M.f, price: "any", min: "", max: "" };
    else if (d.mkUnfilter === "creator") M.f = { ...M.f, creator: "all" };
    else M.f = { ...M.f, unowned: false };
    M.filterOpen = false; return H.refresh();
  }
  if (d.mk === "filter") { M.filterOpen = !M.filterOpen; return H.refresh(); }
  if (d.mk === "applyfilter") return applyFilter();
  if (d.mkBuy) return buy(d.mkBuy);
  if (d.mkWear) return wear(d.mkWear);
  if (d.mkUnwear) return unwear(d.mkUnwear);
  if (d.mkSale) return toggleSale(d.mkSale);
  if (d.mkDel) return deleteItem(d.mkDel);
  if (d.mkAdminrm) return adminRemove(d.mkAdminrm);
  if (d.mkEdit) return openCreate(d.mkEdit);
  if (d.mkUndisc) return endDiscount(d.mkUndisc);
  if (d.mk === "create") return openCreate();
  if (d.mk === "view3d") return toggle3D();
  if (d.mk === "login") return H.openAuth("login", "Log in to buy items.");
  if (d.mk === "tryon") { M.tryOn = tEl.checked; return drawItem(); }
}

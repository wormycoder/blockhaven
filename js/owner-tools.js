// 👑 Owner-only tabs in the admin panel (admin.js draws the panel; these fill three of its tabs), plus the bar you
// see while spectating.
//
//  🟢 Online     everyone online right now and what they're playing. 🎥 Spectate opens their game in a new tab in
//                "ghost mode" (?ghost={uid}, see firebase.js): you're invisible, nothing saves, and the camera follows
//                them. ✉️ messages them (even if you're not friends: dms.js). 📜 opens their chat log.
//  📜 Chat logs  find a player, then read what they've said in game chat (chatLog/{uid}, kept for the owner because
//                game chat itself is cleaned up after an hour) and their DMs with anyone (dms/{a_b}).
//  📢 Announce   a message at the top of everyone's screen, on the home page and in games (announce.js).
//  💡 Suggestions what players sent with the suggestion box on the home page (suggest.js); only you can read them
//  (🧾 Orders: Ko-fi shop orders, for every admin and mod, not just you. See the Orders part below.)
//  🏷️ Tags       give anyone a tag next to their name, with your own words and color (tags/{uid}, owner.js shows it)
//  💰 Payouts    who gets the Bricks when someone buys something: the creator's % and the % for each person you add
//                (saved in config/split; economy.js does the paying).
//
// The database rules only let the owner account read chat logs and other people's DMs, and write announcements, so
// these tabs can't be used by anyone else even from the browser console.
import { db, ref, get, set, update, remove, onValue, query, limitToLast, serverTimestamp, GHOST } from "./firebase.js";
import { esc, toast } from "./ui.js";
import { GAMES } from "./catalog.js";
import { isOwnerUid, devTag, staffTag, staffLabel, isCoOwnerUid, getTags, onTags, customTag, customTagHtml, okColor, TAG_MAX } from "./owner.js";
import { openDM } from "./dms.js";
import { PRODUCTS } from "./kofi-claim.js";
import { getSplit, onSplit, NAME_RE } from "./economy.js";

const ROOT = new URL("../", import.meta.url);   // the site's main folder (the panel runs on the home page and in games/)
const gameOf = id => GAMES.find(g => g.id === id);
// 🎥 Games where spectating works: they show other players' positions to the admin tools (game.players in admin.js)
// and use the shared camera hook. The others (Build a Boat, Tycoon, Pets, Brainrot, and the small 2D / single-player games)
// don't pass their players on yet, so a spectator there would just wait forever.
const SPECTATE_OK = new Set(["lava", "coins", "donate", "zombies", "arena-lobby", "arena", "play", "obby", "jet", "colorfloor"]);
export const canSpectate = id => { const g = gameOf(id); return SPECTATE_OK.has(g ? String(g.url).split("?")[0].split("/").pop().replace(".html", "") : "play"); };
const titleOf = id => gameOf(id)?.title || (id ? "a player-made game" : "");
// a chat room name ("lava", "tycoon-s3", "obby__ps_abc123") → the game it belongs to
const roomGame = r => { const base = String(r || "").split("__ps_")[0]; return GAMES.filter(g => base === g.id || base.startsWith(g.id)).sort((a, b) => b.id.length - a.id.length)[0]; };
const when = t => { const d = new Date(+t || 0); return `${d.toLocaleDateString([], { month: "short", day: "numeric" })} ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`; };
/** The address that spectates someone in a game. */
export function spectateUrl(uid, gameId, ps) {
  const g = gameOf(gameId);
  const u = new URL(g ? g.url : `games/play.html?id=${encodeURIComponent(gameId)}`, ROOT);
  u.searchParams.set("ghost", uid);
  if (ps) u.searchParams.set("ps", ps);
  return u.href;
}

export const OWNER_CATS = [["online", "🟢", "Online"], ["logs", "📜", "Chat logs"], ["announce", "📢", "Announce"], ["suggest", "💡", "Suggestions"], ["tags", "🏷️", "Tags"], ["split", "💰", "Payouts"]];

// ------------------------------------------------------------ 🟢 Online
let online = {}, onlineOff = null, onlineFilter = "";
function watchOnline(redraw) {
  if (onlineOff) return;
  onlineOff = onValue(ref(db, "online"), s => { online = s.val() || {}; redraw(); }, () => {});
}
function onlineTab() {
  const list = Object.entries(online).filter(([, o]) => o && typeof o === "object")
    .map(([uid, o]) => ({ uid, name: String(o.name || "Player"), game: o.game || null, ps: o.ps || null }))
    .filter(x => !onlineFilter || x.name.toLowerCase().includes(onlineFilter) || titleOf(x.game).toLowerCase().includes(onlineFilter))
    .sort((a, b) => !!b.game - !!a.game || a.name.localeCompare(b.name));
  return `<div class="adm-row"><input class="adm-in" data-ot="filter" placeholder="Filter by name or game…" value="${esc(onlineFilter)}"></div>
    <p class="adm-note">${Object.keys(online).length} online. 🎥 Spectate opens their game in a new tab where nobody can see you and nothing you do is saved.</p>
    ${list.map(x => `<div class="ot-row"><div class="ot-who"><b>${esc(x.name)}${staffTag(x.uid)}</b><small>${x.game ? `Playing ${esc(titleOf(x.game))}${x.ps ? " · 🔒 private server" : ""}` : "On the website"}</small></div>
      ${x.game && !isOwnerUid(x.uid) ? (canSpectate(x.game) ? `<a class="btn btn-sm" href="${esc(spectateUrl(x.uid, x.game, x.ps))}" target="_blank" rel="noopener">🎥 Spectate</a>` : `<small class="quiet" title="Spectating isn't built into this game yet">no spectating here</small>`) : ""}
      ${isOwnerUid(x.uid) ? "" : `<button class="btn btn-sm" data-ot-dm="${esc(x.uid)}" data-name="${esc(x.name)}" title="Message">✉️</button><button class="btn btn-sm" data-ot-log="${esc(x.uid)}" data-name="${esc(x.name)}" title="Chat log">📜</button>`}</div>`).join("")
      || `<p class="adm-note">Nobody${onlineFilter ? " matches that" : " is online"} right now.</p>`}`;
}

// ------------------------------------------------------------ 📜 Chat logs
let logWho = null, logData = null, logConv = null, logHits = null, logSearch = "";
async function loadLog(uid, name, redraw) {
  logWho = { uid, name }; logData = null; logConv = null; logHits = null; redraw();
  const [chat, friends, inbox] = await Promise.all([
    get(query(ref(db, `chatLog/${uid}`), limitToLast(300))).then(s => { const a = []; s.forEach(c => { a.push(c.val()); }); return a; }).catch(e => (console.warn(e), null)),
    get(ref(db, `friends/${uid}`)).then(s => s.val() || {}).catch(() => ({})),
    get(ref(db, `dmInbox/${uid}`)).then(s => s.val() || {}).catch(() => ({})),
  ]);
  // their DM conversations: with each friend, and anyone who messaged them
  const partners = new Map();
  for (const [p, f] of Object.entries(friends)) partners.set(p, f?.name || "Friend");
  for (const [p, x] of Object.entries(inbox)) if (!partners.has(p)) partners.set(p, x?.n || "Player");
  const convs = (await Promise.all([...partners].map(async ([p, n]) => {
    const id = [uid, p].sort().join("_");
    try {
      const s = await get(query(ref(db, `dms/${id}`), limitToLast(1)));
      let last = null; s.forEach(c => { last = c.val(); });
      return last ? { id, p, n, last } : null;
    } catch { return { id, p, n, last: null, err: true }; }
  }))).filter(Boolean).sort((a, b) => (+b.last?.t || 0) - (+a.last?.t || 0));
  if (logWho?.uid !== uid) return;
  logData = { chat, convs, denied: chat === null };
  redraw();
}
async function openConv(c, redraw) {
  logConv = { ...c, msgs: null }; redraw();
  try {
    const s = await get(query(ref(db, `dms/${c.id}`), limitToLast(300)));
    const msgs = []; s.forEach(x => { msgs.push(x.val()); });
    if (logConv?.id === c.id) { logConv.msgs = msgs; redraw(); }
  } catch { if (logConv?.id === c.id) { logConv.msgs = []; logConv.err = true; redraw(); } }
}
function logsTab() {
  let h = `<form class="adm-row" data-ot="logsearch"><input class="adm-in" name="q" placeholder="Find a player (username or name)…" value="${esc(logSearch)}"><button class="btn btn-sm btn-primary">Find</button></form>`;
  if (logHits) h += logHits.length ? logHits.map(x => `<button class="ot-hit" data-ot-log="${esc(x.uid)}" data-name="${esc(x.name)}">${esc(x.name)}${staffTag(x.uid)} <small>${esc(x.why)}</small></button>`).join("") : `<p class="adm-note">Nobody found.</p>`;
  if (!logWho) return h + `<p class="adm-note">Pick someone to read what they've said in game chat and in DMs. Game chat is saved here from now on (older messages were cleaned up after an hour).</p>`;
  const w = logWho;
  h += `<div class="ot-who-head"><b>${esc(w.name)}${staffTag(w.uid)}</b><span><button class="btn btn-sm" data-ot-dm="${esc(w.uid)}" data-name="${esc(w.name)}">✉️ Message</button>${online[w.uid]?.game ? `<a class="btn btn-sm" href="${esc(spectateUrl(w.uid, online[w.uid].game, online[w.uid].ps))}" target="_blank" rel="noopener">🎥 Spectate</a>` : ""}</span></div>`;
  if (!logData) return h + `<p class="adm-note">Loading…</p>`;
  if (logConv) {
    const names = { [w.uid]: w.name, [logConv.p]: logConv.n };
    return h + `<div class="adm-row"><button class="btn btn-sm" data-ot="back">‹ Back</button><b style="flex:1">DMs: ${esc(w.name)} ↔ ${esc(logConv.n)}</b></div>
      <div class="ot-log">${logConv.msgs == null ? `<p class="adm-note">Loading…</p>` : logConv.err ? `<p class="adm-note">Couldn't read these messages. Re-paste database.rules.json in Firebase.</p>`
        : logConv.msgs.map(m => `<div class="ot-line ${m.u === w.uid ? "them" : ""}"><small>${when(m.t)}</small><b>${esc(names[m.u] || "?")}${staffTag(m.u)}:</b> ${esc(m.m)}</div>`).join("") || `<p class="adm-note">No messages.</p>`}</div>`;
  }
  const d = logData;
  h += `<div class="adm-sec">💬 DMs (${d.convs.length})</div>`;
  h += d.convs.map((c, i) => `<button class="ot-conv" data-ot-conv="${i}"><b>${esc(c.n)}${staffTag(c.p)}</b><small>${c.err ? "Couldn't read (re-paste the rules)" : `${esc(String(c.last?.m || "").slice(0, 70))} · ${when(c.last?.t)}`}</small></button>`).join("") || `<p class="adm-note">No DMs.</p>`;
  h += `<div class="adm-sec">🎮 Game chat (last ${d.chat?.length || 0})</div>`;
  if (d.denied) h += `<p class="adm-note">Couldn't read the chat log. Re-paste database.rules.json in Firebase.</p>`;
  else h += `<div class="ot-log">${[...(d.chat || [])].reverse().map(m => `<div class="ot-line"><small>${when(m.t)} · ${esc(roomGame(m.r)?.title || m.r || "?")}</small>${esc(m.m)}</div>`).join("") || `<p class="adm-note">Nothing yet. Messages they send in game chat from now on show up here.</p>`}</div>`;
  return h;
}

// ------------------------------------------------------------ 📢 Announce
let current = null, annOff = null;
function announceTab() {
  const live = current && current.m && (!current.until || current.until > Date.now());
  return `<p class="adm-note">Shows at the top of everyone's screen, on the home page and in every game. People can close it.</p>
    ${live ? `<div class="ot-ann"><b>Showing now</b><p>${esc(current.m)}</p><small>until ${when(current.until)}</small><button class="btn btn-sm" data-ot="unannounce">Take it down</button></div>` : ""}
    <textarea class="adm-in ot-ta" data-ot="annText" maxlength="300" rows="4" placeholder="What do you want everyone to know? (e.g. New game out: Build a Boat 2!)"></textarea>
    <div class="adm-row"><select class="adm-in" data-ot="annFor" style="flex:1"><option value="3600000">Show for 1 hour</option><option value="86400000" selected>Show for 1 day</option><option value="259200000">Show for 3 days</option><option value="604800000">Show for 1 week</option></select>
      <button class="btn btn-sm btn-primary" data-ot="announce">📢 Announce</button></div>`;
}

// ------------------------------------------------------------ 💡 Suggestions
let sugs = null, sugOff = null;
// 🧾 Ko-fi orders (admins and mods see these too: staffOrders* below)
let orders = null, orderAlerts = null;
const NEW_AT = Date.now(), alerted = new Set();
/** Every admin and mod: watch orders/ so a pop-up shows when someone buys, and 👑 shows how many are waiting. */
export function startOrderAlerts(onChange) {
  if (orderAlerts) return;
  orderAlerts = onValue(ref(db, "orders"), s => {
    const first = orders === null;
    orders = s.val() || {};
    const waiting = Object.entries(orders).filter(([, o]) => o.s !== "done");
    for (const [id, o] of waiting) {
      if (alerted.has(id)) continue;
      alerted.add(id);
      if (!first && (+o.t || 0) > NEW_AT - 5000) toast(`🧾 New Ko-fi order from ${esc(o.n || "someone")}! Open 👑 → Orders`);
    }
    if (first && waiting.length) toast(`🧾 ${waiting.length} Ko-fi order${waiting.length === 1 ? "" : "s"} waiting. Open 👑 → Orders`);
    onChange(waiting.length);
  }, () => { orders = {}; onChange(0); });
}
export function ordersTab() {
  const list = Object.entries(orders || {}).sort((a, b) => (b[1].t || 0) - (a[1].t || 0)).slice(0, 60);
  const wait = list.filter(([, o]) => o.s !== "done").length;
  return `<p class="quiet">Someone bought from the Ko-fi shop. Find their Blockhaven username (it's usually in their message), type it in and press Give pass. The first person to do it finishes the order for everyone.</p>
    ${wait ? `<p class="quiet"><b>${wait}</b> waiting.</p>` : ""}
    ${list.length ? list.map(([id, o]) => `<div class="ot-sug"><div class="ot-sug-top"><b>${esc(o.n || "Someone")}</b><small>${esc(o.a || "")} ${esc(o.cur || "")} · ${esc(sugWhen(o.t || 0))} · ${o.s === "done" ? `✅ ${esc(o.un || "given")}${o.by ? ` (by ${esc(o.by)})` : ""}` : "⏳ waiting"}</small></div>
      <p>${esc(o.m || "(no message)")}</p>
      <small>${o.pr && PRODUCTS[o.pr] ? `<b>${esc(PRODUCTS[o.pr].label)}</b> ` : ""}${esc((o.it || []).map(i => `${i.c || "product"}${i.v ? ` (${i.v})` : ""}${i.q > 1 ? ` ×${i.q}` : ""}`).join(", "))} → pass: ${esc((o.p || []).join(", "))}${/^https:\/\/ko-fi\.com\//.test(o.url || "") ? ` · <a class="link" href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">Open on Ko-fi</a>` : ""}</small>
      ${o.s === "done" ? "" : `<form class="adm-row" data-ot="giveform" data-id="${esc(id)}"><input class="adm-in" name="u" value="${esc(o.hint || "")}" placeholder="Blockhaven username" autocomplete="off"><button class="btn btn-sm btn-primary">Give pass</button></form>`}</div>`).join("")
      : `<p class="quiet">No Ko-fi orders yet.</p>`}`;
}
export function wireOrders(p, myName) {
  p.querySelectorAll('[data-ot="giveform"]').forEach(f => (f.onsubmit = async e => {
    e.preventDefault();
    const name = f.u.value.trim().toLowerCase(), id = f.dataset.id, o = orders?.[id];
    if (!o || o.s === "done") return;
    if (!NAME_RE.test(name)) return toast(`"${esc(name || "(empty)")}" isn't a username (3-20 letters, numbers or _).`, "err");
    try {
      const uid = (await get(ref(db, `usernames/${name}`))).val();
      if (!uid) return toast(`No account called ${esc(name)}. Check the spelling.`, "err");
      const t = Date.now(), prod = PRODUCTS[o.pr], by = String(myName?.() || "").slice(0, 20);
      if (prod?.bricks) {
        // 🧱 20,000 Bricks: ONE save adds the Bricks, records the pass and finishes the order. The rules only allow
        // the +amount because brickGrant/{uid} names an order that is "new" before the save and "done" after it.
        const have = (await get(ref(db, `users/${uid}/bricks`))).val() || 0;
        await update(ref(db), { [`users/${uid}/bricks`]: have + prod.bricks, [`brickGrant/${uid}`]: id, [`passes/${uid}/${o.pr}`]: t,
          [`orders/${id}/u`]: uid, [`orders/${id}/un`]: name, [`orders/${id}/by`]: by, [`orders/${id}/s`]: "done" });
        return toast(`🧱 ${esc(name)} got ${prod.bricks.toLocaleString()} Bricks`);
      }
      for (const pass of (o.p?.length ? o.p : ["supporter"])) {
        await set(ref(db, `passes/${uid}/${pass}`), t);
        if (pass === "supporter" && !(await get(ref(db, `tags/${uid}`))).exists()) await set(ref(db, `tags/${uid}`), { t: "💙 Supporter", c: "#60a5fa", n: name.slice(0, 40) });
      }
      await set(ref(db, `orders/${id}/u`), uid); await set(ref(db, `orders/${id}/un`), name); await set(ref(db, `orders/${id}/by`), by); await set(ref(db, `orders/${id}/s`), "done");
      toast(`💙 ${esc(name)} got their pass`);
    } catch (err) { toast(/permission/i.test(err?.message || "") ? "Not allowed: the database rules need updating." : esc(err?.message || "Couldn't give the pass"), "err"); }
  }));
}
const sugWhen = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : new Date(t).toLocaleDateString(); };
function suggestTab() {
  if (!sugs) return `<p class="adm-note">Loading…</p>`;
  const list = Object.entries(sugs).filter(([, v]) => v && typeof v.m === "string").sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
  return `<p class="adm-note">Ideas players sent with the 💡 Suggestion box on the home page. Only you can see these. Press ✓ Done to clear one.</p>
    ${list.length ? list.map(([id, v]) => `<div class="ot-sug"><div class="ot-sug-top"><b>${esc(v.n || "Player")}</b><small>${esc(sugWhen(v.t || 0))}</small>
        <button class="btn btn-sm" data-ot-sugdm="${esc(v.by || "")}" data-name="${esc(v.n || "Player")}">💬 Reply</button><button class="btn btn-sm" data-ot-sugdone="${esc(id)}">✓ Done</button></div>
        <p>${esc(v.m)}</p></div>`).join("") : `<p class="adm-note">No suggestions yet.</p>`}
    ${list.length > 1 ? `<div class="adm-row"><button class="btn btn-sm adm-danger" data-ot="sugclear">Clear all ${list.length}</button></div>` : ""}`;
}
function wireSuggest(p, redraw) {
  p.querySelectorAll("[data-ot-sugdone]").forEach(b => (b.onclick = () => remove(ref(db, `suggestions/${b.dataset.otSugdone}`)).catch(() => toast("Couldn't delete it (re-paste database.rules.json?)", "err"))));
  p.querySelectorAll("[data-ot-sugdm]").forEach(b => (b.onclick = () => { if (b.dataset.otSugdm) openDM(b.dataset.otSugdm, b.dataset.name); }));
  const all = p.querySelector('[data-ot="sugclear"]');
  if (all) all.onclick = () => { if (confirm("Delete every suggestion?")) remove(ref(db, "suggestions")).catch(() => toast("Couldn't delete them.", "err")); };
}

// ------------------------------------------------------------ 🏷️ Tags
// Find a player, type their tag, pick a color, save. tagPick = who you're editing; tagDraft = the tag you're making.
let tagQ = "", tagHits = null, tagPick = null, tagDraft = { t: "", c: "#facc15" }, tagsOff = null;
const SWATCHES = ["#facc15", "#f97316", "#ef4444", "#ec4899", "#a855f7", "#3b82f6", "#06b6d4", "#22c55e", "#ffffff", "#94a3b8"];
function pickTag(uid, name) {
  const cur = customTag(uid);
  tagPick = { uid, name };
  tagDraft = cur ? { t: cur.t, c: cur.c } : { t: "", c: tagDraft.c || "#facc15" };
}
const tagPreview = () => `<b>${esc(tagPick?.name || "Player")}</b>${tagDraft.t.trim() ? customTagHtml({ t: tagDraft.t.trim(), c: okColor(tagDraft.c) ? tagDraft.c : "#cbd5e1" }) : `<small> (type a tag)</small>`}`;
function tagsTab() {
  let h = `<p class="adm-note">Give someone a tag that shows next to their name everywhere: chat, DMs, friends, their profile and over their head in games. You pick the words and the color.</p>
    <form class="adm-row" data-ot="tagsearch"><input class="adm-in" name="q" placeholder="Find a player by name…" value="${esc(tagQ)}" autocomplete="off"><button class="btn btn-sm">Search</button></form>`;
  if (tagHits && !tagPick) h += tagHits.length ? tagHits.map(x => `<button class="ot-hit" data-ot-tagpick="${esc(x.uid)}" data-name="${esc(x.name)}">${esc(x.name)}${staffTag(x.uid)}</button>`).join("") : `<p class="adm-note">Nobody found.</p>`;
  if (tagPick) h += `<div class="ot-tagedit">
      <div class="ot-tagprev" data-ot="tagPrev">${tagPreview()}</div>
      <div class="adm-row"><input class="adm-in" data-ot="tagText" maxlength="${TAG_MAX}" placeholder="Their tag, like admin, VIP or best builder" value="${esc(tagDraft.t)}">
        <input type="color" data-ot="tagColor" value="${okColor(tagDraft.c) ? tagDraft.c : "#facc15"}" title="Pick any color"></div>
      <div class="ot-swatches">${SWATCHES.map(c => `<button class="ot-sw" data-ot-sw="${c}" style="background:${c}" title="${c}"></button>`).join("")}</div>
      <div class="adm-row"><button class="btn btn-sm" data-ot="tagCancel">Cancel</button>${customTag(tagPick.uid) ? `<button class="btn btn-sm adm-danger" data-ot="tagDel">Remove tag</button>` : ""}<button class="btn btn-sm btn-primary" data-ot="tagSave">🏷️ Save tag</button></div>
    </div>`;
  const list = Object.entries(getTags()).filter(([u]) => customTag(u)).sort((a, b) => String(a[1].n || "").localeCompare(String(b[1].n || "")));
  h += `<h4 class="ot-h">Tags you've given (${list.length})</h4>` + (list.length ? list.map(([u, v]) => `<div class="ot-row"><div class="ot-who"><b>${esc(v.n || "Player")}${customTagHtml(customTag(u))}</b></div>
      <button class="btn btn-sm" data-ot-tagpick="${esc(u)}" data-name="${esc(v.n || "Player")}">Edit</button></div>`).join("") : `<p class="adm-note">None yet.</p>`);
  return h;
}
function wireTags(p, redraw, searchUsers) {
  const form = p.querySelector('[data-ot="tagsearch"]');
  if (!form) return;
  form.onsubmit = async e => { e.preventDefault(); tagQ = form.q.value.trim(); if (!tagQ) return; tagPick = null; tagHits = await searchUsers(tagQ); if (tagHits.length === 1) pickTag(tagHits[0].uid, tagHits[0].name); redraw(); };
  p.querySelectorAll("[data-ot-tagpick]").forEach(b => (b.onclick = () => { pickTag(b.dataset.otTagpick, b.dataset.name); redraw(); }));
  if (!tagPick) return;
  const prev = () => { const el = p.querySelector('[data-ot="tagPrev"]'); if (el) el.innerHTML = tagPreview(); };   // (no redraw while typing, so the box keeps its cursor)
  const txt = p.querySelector('[data-ot="tagText"]'), col = p.querySelector('[data-ot="tagColor"]');
  txt.oninput = () => { tagDraft.t = txt.value.slice(0, TAG_MAX); prev(); };
  col.oninput = () => { tagDraft.c = col.value; prev(); };
  p.querySelectorAll("[data-ot-sw]").forEach(b => (b.onclick = () => { tagDraft.c = b.dataset.otSw; col.value = tagDraft.c; prev(); }));
  p.querySelector('[data-ot="tagCancel"]').onclick = () => { tagPick = null; redraw(); };
  const err = e => toast(/permission/i.test(e?.message || "") ? "Not allowed: re-paste database.rules.json in Firebase." : esc(e?.message || "Couldn't save"), "err");
  p.querySelector('[data-ot="tagSave"]').onclick = async () => {
    const t = tagDraft.t.trim().slice(0, TAG_MAX);
    if (!t) return toast("Type the tag first.", "err");
    if (!okColor(tagDraft.c)) return toast("Pick a color.", "err");
    try { await set(ref(db, `tags/${tagPick.uid}`), { t, c: tagDraft.c.toLowerCase(), n: String(tagPick.name).slice(0, 40) }); toast(`🏷️ ${esc(tagPick.name)} is now "${esc(t)}"`); tagPick = null; redraw(); }
    catch (e) { err(e); }
  };
  const del = p.querySelector('[data-ot="tagDel"]');
  if (del) del.onclick = async () => { try { await remove(ref(db, `tags/${tagPick.uid}`)); toast(`Removed ${esc(tagPick.name)}'s tag`); tagPick = null; redraw(); } catch (e) { err(e); } };
}

// ------------------------------------------------------------ 💰 Money split
// draft = what you're editing ({ creator, rows: [[name, %], ...], promo }); it only goes live when you press Save.
let draft = null, splitOff = null;
const fromSplit = sp => ({ creator: sp.creator, rows: Object.entries(sp.to), promo: !!sp.promo });
const pctOf = v => Math.round((+v || 0) * 100) / 100;
const total = d => pctOf(d.creator + d.rows.reduce((a, [, n]) => a + (+n || 0), 0));
/** "A 100 Brick sale: creator 70 · worm 15 · ilvoeeli 15" */
function example(d) {
  const ppl = d.rows.filter(([n, v]) => n && +v > 0), sum = ppl.reduce((a, [, v]) => a + +v, 0) || 1;
  const sale = `creator ${d.creator}` + ppl.map(([n, v]) => ` · ${n} ${pctOf(v)}`).join("");
  const shop = ppl.map(([n, v]) => `${n} ${pctOf((v * 100) / sum)}`).join(" · ") || "nobody";
  return `<b>A 100 Brick Marketplace item, gamepass or in-game buy:</b> ${esc(sale)}<br><b>100 Bricks in the site shop${d.promo ? " or for a promotion" : ""}:</b> ${esc(shop)}`;
}
function splitTab() {
  const d = draft || (draft = fromSplit(getSplit())), t = total(d), ok = Math.abs(t - 100) < 0.01;
  return `<p class="adm-note">When someone buys something, this decides who gets the Bricks. The numbers are % of the price and must add up to 100.</p>
    <div class="ot-split">
      <div class="ot-srow ot-screator"><span><b>🎨 Creator</b><small>whoever made the item, gamepass or game (worm for the built-in games)</small></span>
        <input type="number" min="0" max="100" step="1" data-ot="sCreator" value="${d.creator}"><i>%</i></div>
      ${d.rows.map(([n, v], i) => `<div class="ot-srow"><input data-ot="sName" data-i="${i}" placeholder="username" maxlength="20" value="${esc(n)}">
        <input type="number" min="0" max="100" step="0.5" data-ot="sPct" data-i="${i}" value="${v}"><i>%</i><button class="btn btn-sm" data-ot="sDel" data-i="${i}" title="Remove">✕</button></div>`).join("")}
      <button class="btn btn-sm" data-ot="sAdd">+ Add person</button>
      <p class="ot-stotal ${ok ? "ok" : "bad"}" data-ot="sTotal">Total: ${t}%${ok ? " ✓" : " (must be 100%)"}</p>
      <label class="ot-scheck"><input type="checkbox" data-ot="sPromo" ${d.promo ? "checked" : ""}> <span>📣 Promotions pay these people too<small>Off = the Bricks paid to promote a game just disappear.</small></span></label>
      <p class="adm-note" data-ot="sEx">${example(d)}</p>
      <p class="adm-note">Things with no creator (the site shop, promotions) are shared out between the people above, in the same proportions. Use the name each person signed up with. They get their Bricks the next time they're on the site.</p>
      <div class="adm-row"><button class="btn btn-sm" data-ot="sReset">Undo changes</button><button class="btn btn-sm btn-primary" data-ot="sSave">💾 Save</button></div>
    </div>`;
}
function wireSplit(p, redraw) {
  if (!p.querySelector(".ot-split")) return;
  const live = () => {   // (typing doesn't redraw the panel, so the box you're typing in keeps its cursor)
    const t = total(draft), ok = Math.abs(t - 100) < 0.01, el = p.querySelector('[data-ot="sTotal"]');
    el.textContent = `Total: ${t}%${ok ? " ✓" : " (must be 100%)"}`; el.className = `ot-stotal ${ok ? "ok" : "bad"}`;
    p.querySelector('[data-ot="sEx"]').innerHTML = example(draft);
  };
  p.querySelector('[data-ot="sCreator"]').oninput = e => { draft.creator = Math.max(0, Math.min(100, Math.round(+e.target.value || 0))); live(); };
  p.querySelectorAll('[data-ot="sName"]').forEach(inp => (inp.oninput = () => { draft.rows[+inp.dataset.i][0] = inp.value.trim().toLowerCase(); live(); }));
  p.querySelectorAll('[data-ot="sPct"]').forEach(inp => (inp.oninput = () => { draft.rows[+inp.dataset.i][1] = pctOf(Math.max(0, Math.min(100, +inp.value || 0))); live(); }));
  p.querySelectorAll('[data-ot="sDel"]').forEach(b => (b.onclick = () => { draft.rows.splice(+b.dataset.i, 1); redraw(); }));
  p.querySelector('[data-ot="sAdd"]').onclick = () => { draft.rows.push(["", 0]); redraw(); };
  p.querySelector('[data-ot="sPromo"]').onchange = e => { draft.promo = e.target.checked; live(); };
  p.querySelector('[data-ot="sReset"]').onclick = () => { draft = fromSplit(getSplit()); redraw(); };
  p.querySelector('[data-ot="sSave"]').onclick = async () => {
    const rows = draft.rows.filter(([n, v]) => n || +v > 0), to = {};
    for (const [n, v] of rows) {
      if (!NAME_RE.test(n)) return toast(`"${esc(n || "(empty)")}" isn't a username (3-20 letters, numbers or _).`, "err");
      if (!(+v > 0)) return toast(`Give ${esc(n)} more than 0%, or remove them.`, "err");
      if (to[n]) return toast(`${esc(n)} is in the list twice.`, "err");
      to[n] = pctOf(v);
    }
    if (!Object.keys(to).length) return toast("Add at least one person (they get the site shop Bricks).", "err");
    if (Math.abs(total(draft) - 100) >= 0.01) return toast(`The numbers add up to ${total(draft)}%. They need to make 100%.`, "err");
    // make sure everyone in the list is a real account (otherwise their Bricks would wait forever)
    const missing = [];
    for (const n of Object.keys(to)) if (!(await get(ref(db, `usernames/${n}`))).exists()) missing.push(n);
    if (missing.length) return toast(`No account called ${esc(missing.join(", "))}. Check the spelling (use the name they signed up with).`, "err");
    try { await set(ref(db, "config/split"), { creator: draft.creator, to, promo: !!draft.promo, t: Date.now() }); toast("💰 Saved. New purchases use this split."); draft = null; }
    catch (e) { toast(/permission/i.test(e?.message || "") ? "Not allowed: re-paste database.rules.json in Firebase." : esc(e?.message || "Couldn't save"), "err"); }
  };
}

// ------------------------------------------------------------ hooking into admin.js
/** The body of an owner tab (or null if it isn't one). */
export function ownerTab(tab, redraw) {
  if (tab === "online") { watchOnline(redraw); return onlineTab(); }
  if (tab === "logs") { watchOnline(() => {}); return logsTab(); }
  if (tab === "announce") { if (!annOff) annOff = onValue(ref(db, "announce"), s => { current = s.val(); redraw(); }, () => {}); return announceTab(); }
  if (tab === "suggest") { if (!sugOff) sugOff = onValue(ref(db, "suggestions"), s => { sugs = s.val() || {}; redraw(); }, () => { sugs = {}; redraw(); }); return suggestTab(); }
  if (tab === "tags") { if (!tagsOff) tagsOff = onTags(() => redraw()); return tagsTab(); }
  if (tab === "split") { if (!splitOff) splitOff = onSplit(() => { if (!draft) redraw(); }); return splitTab(); }
  return null;
}
/** Buttons in the owner tabs. go(tab) switches tab; search = admin.js's searchUsers. */
export function wireOwner(p, { redraw, go, myName, searchUsers }) {
  const filter = p.querySelector('[data-ot="filter"]');
  if (filter) filter.oninput = () => { onlineFilter = filter.value.trim().toLowerCase(); const pos = filter.selectionStart; redraw(); const f = document.querySelector('#adm [data-ot="filter"]'); f?.focus(); f?.setSelectionRange(pos, pos); };
  p.querySelectorAll("[data-ot-dm]").forEach(b => (b.onclick = () => openDM(b.dataset.otDm, b.dataset.name)));
  p.querySelectorAll("[data-ot-log]").forEach(b => (b.onclick = () => { go("logs"); loadLog(b.dataset.otLog, b.dataset.name, redraw); }));
  const form = p.querySelector('[data-ot="logsearch"]');
  if (form) form.onsubmit = async e => {
    e.preventDefault();
    logSearch = form.q.value.trim();
    if (!logSearch) return;
    logHits = await searchUsers(logSearch);
    if (logHits.length === 1) return loadLog(logHits[0].uid, logHits[0].name, redraw);
    redraw();
  };
  p.querySelectorAll("[data-ot-conv]").forEach(b => (b.onclick = () => openConv(logData.convs[+b.dataset.otConv], redraw)));
  const back = p.querySelector('[data-ot="back"]');
  if (back) back.onclick = () => { logConv = null; redraw(); };
  const ann = p.querySelector('[data-ot="announce"]');
  if (ann) ann.onclick = async () => {
    const m = p.querySelector('[data-ot="annText"]').value.trim().slice(0, 300), ms = +p.querySelector('[data-ot="annFor"]').value;
    if (!m) return toast("Write the announcement first.", "err");
    try { await set(ref(db, "announce"), { id: Date.now(), m, t: Date.now(), until: Date.now() + ms, n: myName() }); toast("📢 Announced to everyone"); }
    catch (e) { toast(/permission/i.test(e?.message || "") ? "Not allowed: re-paste database.rules.json in Firebase." : esc(e?.message || "Couldn't announce"), "err"); }
  };
  wireSplit(p, redraw);
  wireTags(p, redraw, searchUsers);
  wireSuggest(p, redraw);
  const un = p.querySelector('[data-ot="unannounce"]');
  if (un) un.onclick = () => remove(ref(db, "announce")).then(() => toast("Taken down")).catch(() => toast("Couldn't take it down", "err"));
}

// ------------------------------------------------------------ 👻 the bar while spectating
/** players() = who's in this game right now ([{ uid, name }]); spec(uid) points the camera; specNow() = who it follows. */
export function initGhostBar({ players, spec, specNow, supported = () => true }) {
  if (!GHOST) return;
  let target = GHOST, name = "them", where = null;
  spec(target);
  const bar = document.createElement("div");
  bar.id = "ghost-bar";
  document.body.appendChild(bar);
  const st = document.createElement("style");
  st.textContent = `#ghost-bar { position: fixed; bottom: 14px; left: 50%; transform: translateX(-50%); z-index: 9650; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; justify-content: center;
      padding: 7px 10px; border-radius: 12px; background: rgba(15,23,42,.88); color: #e2e8f0; border: 1px solid #334155; font: 700 13px Nunito, system-ui, sans-serif; max-width: calc(100vw - 20px); }
    #ghost-bar select { background: #0f172a; color: #e2e8f0; border: 1px solid #334155; border-radius: 8px; padding: 3px 6px; font: inherit; }
    #ghost-bar small { color: #94a3b8; } #ghost-bar .gh-warn { color: #fbbf24; }
    #ghost-bar .btn { padding: 4px 10px; font-size: 12px; min-height: 0; white-space: nowrap; }
    /* 🙈 the game's own menus (start screens, "Go!" boxes...) are for players: hide them so they don't block the view */
    body.ghost-clean .overlay:not(.store-overlay), body.ghost-clean .loading-overlay, body.ghost-clean .modal-back, body.ghost-clean .tut-wrap { display: none !important; }`;
  document.body.classList.add("ghost-clean");
  document.head.appendChild(st);
  onValue(ref(db, `online/${GHOST}`), s => { const o = s.val(); if (o?.name) name = o.name; where = o ? o.game || "" : null; draw(); }, () => {});
  const here = new URLSearchParams(location.search).get("id") || location.pathname.split("/").pop().replace(".html", "");
  function draw() {
    const list = players().filter(x => x.uid && !x.bot);
    const t = list.find(x => x.uid === specNow());
    const moved = where !== null && where && !location.pathname.includes(where) && where !== here;
    bar.innerHTML = `<span>👻 Spectating <b>${esc(t?.name || name)}</b></span>
      <small>${t ? "Nobody can see you, and nothing here saves." : where === null ? `<span class="gh-warn">${esc(name)} went offline.</span>` : moved ? `<span class="gh-warn">${esc(name)} is in ${esc(titleOf(where))} now.</span>` : !supported() ? `<span class="gh-warn">This game doesn't show other players to spectators yet, so there's nothing to follow here.</span>` : `<span class="gh-warn">Waiting for ${esc(name)} to show up in this server…</span>`}</small>
      ${moved ? `<a class="btn btn-sm btn-primary" href="${esc(spectateUrl(GHOST, where, null))}">Follow them</a>` : ""}
      ${list.length > 1 ? `<select title="Watch someone else here">${list.map(x => `<option value="${esc(x.uid)}" ${x.uid === specNow() ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : ""}
      <button class="btn btn-sm" data-gh="clean" title="Show or hide the game's own menus (start screens and such)">${document.body.classList.contains("ghost-clean") ? "🙈 Menus hidden" : "👀 Menus shown"}</button>
      <a class="btn btn-sm" href="${esc(new URL("index.html", ROOT).href)}">Stop</a>`;
    bar.querySelector('[data-gh="clean"]').onclick = () => { document.body.classList.toggle("ghost-clean"); draw(); };
    const sel = bar.querySelector("select");
    if (sel) sel.onchange = () => { spec(sel.value); draw(); };
  }
  setInterval(() => { if (!bar.querySelector("select:focus")) draw(); }, 1500);
  draw();
}

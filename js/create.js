// Creator Hub (create.html): all your experiences, the ones people invited you to build, and templates.
// Click Edit to open one in Studio, or ⋯ to manage it (name, description, publishing, collaborators, files).
import { db, ref, get, set, update, remove, push, onValue, watchUser, dbProblem, auth } from "./firebase.js";
import { getMap } from "./maps.js";
import { TEMPLATES } from "./studio-tree.js";
import { cleanSettings } from "./engine.js";
import { downloadProject, uploadGameFile, editorUrl } from "./studio-files.js";
import { KIND_LABEL } from "./filegame.js";
import { acceptInvite, declineInvite, leaveCollab, shareDialog } from "./studio-live.js";
import { avatarSVG } from "./avatar.js";
import { gameArt } from "./art.js";
import { SITE, ICON, LOGO, esc, fmtNum, toast, svgImg } from "./ui.js";
import { GAMES } from "./catalog.js";
import { initVoice } from "./voice.js";
// 🧩 the owner (and full admins) can also edit the code of Blockhaven's own games (studio-code.html)
let builtinOK = false, edited = {};

const PUBLISHER_WORKER_URL = "PASTE_BLOCKHAVEN_WORKER_URL_HERE";
async function unpublishHosted(p, id) {
  if (p?.kind !== "html" || !p?.hostedUrl) return;
  if (!PUBLISHER_WORKER_URL.startsWith("https://")) throw new Error("Set PUBLISHER_WORKER_URL in js/create.js first.");
  const token = await auth.currentUser?.getIdToken();
  const r = await fetch(PUBLISHER_WORKER_URL.replace(/\/$/, "") + "/unpublish", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token }, body: JSON.stringify({ id }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.ok) throw new Error(data.error || "Could not remove the hosted game.");
  return data;
}
const $ = id => document.getElementById(id);
$("logo").innerHTML = LOGO;
let user = null, profile = null, tab = "mine";
let mine = {}, invites = {}, joined = {}, sharedData = {}, thumbs = {};

const editUrl = (p, id, owner) => editorUrl(p, id, owner && owner !== user.uid ? owner : null);
const modeLabel = p => (p.mode === "file" ? KIND_LABEL[p.kind] || "Uploaded" : p.mode === "advanced" ? "Advanced" : "Beginner");
const when = t => (t ? new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "");
function thumbFor(id, p) {
  const t = thumbs[id];
  if (t) return `<img src="${t}" alt="">`;
  return gameArt("studio", { title: p.title || "Untitled", seed: id, w: 480, h: 270 });
}

// ---------------- the page ----------------
function render() {
  document.querySelectorAll(".hub-side [data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === tab));
  const n = Object.keys(invites).length;
  $("inv-badge").hidden = !n; $("inv-badge").textContent = n;
  const main = $("main");
  if (tab === "mine") {
    const list = Object.entries(mine).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
    main.innerHTML = `<div class="hub-head"><h1>My Experiences</h1>
        <button class="btn btn-ghost" data-act="upload" title="A Blockhaven game file, an HTML game (.html or .zip) or a Scratch project (.sb3)">⬆ Upload a game</button>
        <button class="btn btn-green" data-act="new">${ICON.plus} Create Experience</button></div>
      <div class="hub-grid">
        <div class="xp new" data-act="new">${ICON.plus}<span>New experience</span></div>
        ${list.map(([id, p]) => card(id, p)).join("")}
      </div>
      ${list.length ? "" : `<p class="muted" style="font-weight:700;margin-top:14px">Start from a template or a blank Baseplate. You can build with friends using 👥 Share in Studio.</p>`}
      ${builtinOK ? `<h2 class="hub-sec" style="margin-top:22px">🧩 Blockhaven's games <small class="muted" style="font-size:13px">edit their code (only you can see this)</small></h2>
        <div class="hub-grid">${GAMES.filter(g => /^games\/[\w-]+\.html$/.test(g.url || "") && !g.ugc).map(g => { const key = g.url.slice(6, -5); return `<div class="xp"><div class="xp-thumb">${g.svg ? svgImg(g.svg, g.title) : gameArt("studio", { title: g.title, seed: key, w: 480, h: 270 })}${edited[key] ? `<span class="xp-tag pub">Edited</span>` : ""}<span class="xp-mode">Code</span></div>
          <div class="xp-body"><b>${esc(g.title)}</b><small>${esc(g.url)}</small><div class="xp-btns"><a class="btn btn-primary" href="studio-code.html?game=${encodeURIComponent(key)}">Edit code</a><a class="btn btn-ghost" href="${esc(g.url)}" target="_blank" title="Play">▶</a></div></div></div>`; }).join("")}</div>` : ""}`;
  } else if (tab === "shared") {
    const inv = Object.entries(invites), list = Object.entries(joined).sort((a, b) => (b[1].t || 0) - (a[1].t || 0));
    main.innerHTML = `<div class="hub-head"><h1>Shared with me</h1></div>
      ${inv.length ? `<h2 class="hub-sec">Invites</h2>${inv.map(([k, v]) => `<div class="invite-row"><span style="font-size:26px">📨</span><div>${esc(v.fromName || "Someone")} invited you to build <b>${esc(v.title || "a game")}</b><small>${when(v.t)}</small></div>
        <button class="btn btn-green btn-sm" data-accept="${esc(k)}">Accept</button><button class="btn btn-ghost btn-sm" data-decline="${esc(k)}">Decline</button></div>`).join("")}` : ""}
      <h2 class="hub-sec">Experiences you can edit</h2>
      ${list.length ? `<div class="hub-grid">${list.map(([k, v]) => sharedCard(k, v)).join("")}</div>` : `<div class="hub-empty">When someone invites you to their game with 👥 Share in Studio, it shows up here.</div>`}`;
  } else {
    main.innerHTML = `<div class="hub-head"><h1>Templates</h1></div>
      <p class="muted" style="font-weight:700;margin:-8px 0 16px">Start from one of these. You get your own copy to change however you like.</p>
      <h2 class="hub-sec">Beginner <small class="muted" style="font-size:13px">build with blocks, no code</small></h2>
      <div class="hub-grid">${BEGINNER_TPL.map(t => tplCard("beginner", t)).join("")}</div>
      <h2 class="hub-sec">Advanced <small class="muted" style="font-size:13px">Lua scripting, like Roblox Studio</small></h2>
      <div class="hub-grid">${Object.entries(TEMPLATES).map(([k, t]) => tplCard("advanced", { k, n: t.label, d: t.desc })).join("")}</div>`;
  }
}
function card(id, p) {
  const members = Object.keys(p.members || {}).length;
  return `<div class="xp"><div class="xp-thumb">${thumbFor(id, p)}<span class="xp-tag ${p.pub ? "pub" : ""}">${p.pub ? "Public" : "Private"}</span><span class="xp-mode">${modeLabel(p)}</span></div>
    <div class="xp-body"><b>${esc(p.title || "Untitled game")}</b><small>Edited ${when(p.t)}${members ? ` · 👥 ${members}` : ""}</small>
      <div class="xp-btns"><a class="btn btn-primary" href="${editUrl(p, id)}">Edit</a><button class="btn btn-ghost more" data-manage="${esc(id)}" title="Manage">⋯</button></div></div></div>`;
}
function sharedCard(k, v) {
  const p = sharedData[k];
  if (p === null) return `<div class="xp"><div class="xp-thumb">${gameArt("studio", { title: v.title || "Gone", seed: k, w: 480, h: 270 })}</div><div class="xp-body"><b>${esc(v.title || "A game")}</b><small>The owner removed you or deleted it.</small><div class="xp-btns"><button class="btn btn-ghost" data-leave="${esc(k)}">Remove</button></div></div></div>`;
  return `<div class="xp"><div class="xp-thumb">${p ? thumbFor(v.pid, p) : ""}<span class="xp-tag">👥 Collaborator</span>${p ? `<span class="xp-mode">${modeLabel(p)}</span>` : ""}</div>
    <div class="xp-body"><b>${esc(p?.title || v.title || "A game")}</b><small>By ${esc(v.ownerName || "someone")}${p?.t ? " · edited " + when(p.t) : ""}</small>
      <div class="xp-btns">${p ? `<a class="btn btn-primary" href="${editUrl(p, v.pid, v.owner)}">Edit</a>` : `<button class="btn btn-ghost" disabled>Loading…</button>`}<button class="btn btn-ghost more" data-leave="${esc(k)}" title="Leave">✕</button></div></div></div>`;
}
const BEGINNER_TPL = [
  { k: "baseplate", n: "Baseplate", d: "An empty green world" },
  { k: "candy", n: "Candy Speedway", d: "A finished obby to remix" },
  { k: "spiral", n: "Sky Spiral", d: "Lava floor and a spiral climb" },
];
function tplCard(mode, t) {
  return `<div class="xp"><div class="xp-thumb">${gameArt("template", { title: t.n, seed: t.k + mode, w: 480, h: 270 })}<span class="xp-mode">${mode === "advanced" ? "Advanced" : "Beginner"}</span></div>
    <div class="xp-body"><b>${esc(t.n)}</b><small>${esc(t.d)}</small><div class="xp-btns"><button class="btn btn-green" data-tpl="${mode}:${t.k}">Use template</button></div></div></div>`;
}

// ---------------- making a new one ----------------
function projectFrom(mode, tpl, title) {
  if (mode === "advanced") return { mode, title, desc: "", tree: TEMPLATES[tpl].make(), settings: cleanSettings({}), passes: [], t: Date.now() };
  const m = getMap(tpl);
  return { mode: "beginner", title, desc: "", parts: m.parts, settings: m.settings, passes: [], t: Date.now() };
}
async function create(mode, tpl, title) {
  const id = push(ref(db, `studio/${user.uid}`)).key, p = projectFrom(mode, tpl, title);
  try { await set(ref(db, `studio/${user.uid}/${id}`), JSON.parse(JSON.stringify(p))); location.href = editUrl(p, id); }
  catch (e) { dbProblem(e); toast("Couldn't create it. Check your database rules (see README).", "err"); }
}
function newDialog(mode = "beginner", tpl = "baseplate") {
  const tpls = mode === "advanced" ? Object.entries(TEMPLATES).map(([k, t]) => ({ k, n: t.label, d: t.desc })) : BEGINNER_TPL;
  if (!tpls.some(t => t.k === tpl)) tpl = tpls[0].k;
  showModal(`<h2 class="st-mh">Create Experience</h2>
    <label class="field"><span>Name</span><input id="nx-name" maxlength="50" placeholder="My awesome game" value="${esc($("nx-name")?.value || "")}"></label>
    <div class="mode-pick">
      <button class="${mode === "beginner" ? "on" : ""}" data-mode="beginner"><b>🧱 Beginner</b><small>Drag blocks around, ready-made obby parts. No code.</small></button>
      <button class="${mode === "advanced" ? "on" : ""}" data-mode="advanced"><b>💻 Advanced</b><small>Explorer, Properties and Lua scripts, like Roblox Studio.</small></button>
    </div>
    <button class="btn btn-ghost ng-up" data-upfile><span class="ng-up-ic">📦</span><span>Or upload a game you made somewhere else: <b>.html</b>, <b>.zip</b> or Scratch <b>.sb3</b></span></button>
    <p class="muted" style="font-weight:800;margin:6px 0">Start from</p>
    <div class="tpl-pick">${tpls.map(t => `<button class="${t.k === tpl ? "on" : ""}" data-pick="${t.k}"><b>${esc(t.n)}</b><small>${esc(t.d)}</small></button>`).join("")}</div>
    <div class="st-btns"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-green" id="nx-go">Create and open Studio</button></div>`);
  const m = $("modal");
  m.querySelectorAll("[data-mode]").forEach(b => (b.onclick = () => newDialog(b.dataset.mode, tpl)));
  m.querySelectorAll("[data-pick]").forEach(b => (b.onclick = () => newDialog(mode, b.dataset.pick)));
  $("nx-go").onclick = () => { $("nx-go").disabled = true; create(mode, tpl, $("nx-name").value.trim()); };
  m.querySelector("[data-upfile]").onclick = () => { hideModal(); upload(); };
  setTimeout(() => $("nx-name")?.focus(), 20);
}

// ---------------- managing one ----------------
let mgSec = "overview";
async function manage(id, sec = mgSec) {
  mgSec = sec;
  const p = mine[id];
  if (!p) return;
  const secs = [["overview", "Overview"], ["publish", "Publishing"], ["team", "Collaborators"], ["files", "Files"], ["stats", "Stats"]];
  let pane = "";
  if (sec === "overview") pane = `<h3>Overview</h3>
      <div class="mg-thumb">${thumbFor(id, p)}</div>
      <label class="field" style="margin-top:12px"><span>Name</span><input id="mg-title" maxlength="50" value="${esc(p.title || "")}"></label>
      <label class="field"><span>Description</span><textarea id="mg-desc" rows="4" maxlength="400" style="width:100%;background:var(--panel2);border:1px solid var(--line);border-radius:10px;color:var(--text);font:inherit;font-weight:700;padding:10px">${esc(p.desc || "")}</textarea></label>
      <div class="mg-row"><button class="btn btn-primary" id="mg-save">Save</button><a class="btn btn-green" href="${editUrl(p, id)}">Edit in Studio</a>${p.pub ? `<a class="btn btn-ghost" href="index.html#game/${encodeURIComponent(id)}">View game page</a>` : ""}</div>
      <p class="muted" style="font-weight:700;margin-top:10px;font-size:13px">${p.pub ? "The name and description on the game page change the next time you press Update in Studio." : ""} Change the thumbnail in Studio (Game settings → Thumbnail).</p>`;
  if (sec === "publish") pane = `<h3>Publishing</h3>
      <p style="font-weight:800">${p.pub ? "✅ This experience is <b>public</b>: anyone can find and play it." : "🔒 This experience is <b>private</b>: only you and your collaborators can see it."}</p>
      <div class="mg-row">${p.pub ? `<a class="btn btn-green" href="${editUrl(p, id)}&publish=1">Update the public version</a><button class="btn btn-ghost st-danger" id="mg-unpub">Make private (unpublish)</button>`
        : `<a class="btn btn-green" href="${editUrl(p, id)}&publish=1">Publish</a>`}</div>
      <p class="muted" style="font-weight:700;margin-top:10px;font-size:13px">Publishing opens Studio for a moment, because it takes a picture of your game for the thumbnail.</p>`;
  if (sec === "team") {
    const mem = Object.entries(p.members || {}), inv = Object.entries(p.invited || {});
    pane = `<h3>Collaborators</h3><p class="muted" style="font-weight:700">People you invite can open this in their Creator Hub and build with you live (Team Create). Only you can publish.</p>
      <div class="st-members" style="margin:10px 0">${mem.map(([u, m]) => `<div class="st-member"><b>${esc(m.n || "Player")}</b><span class="muted">can edit</span></div>`).join("") || `<p class="muted" style="font-weight:700">No collaborators yet.</p>`}
      ${inv.map(([u, m]) => `<div class="st-member"><b>${esc(m.n || "Player")}</b><span class="muted">invited (waiting)</span></div>`).join("")}</div>
      <button class="btn btn-primary" id="mg-share">👥 Invite or remove people</button>`;
  }
  if (sec === "files") pane = `<h3>Files</h3>
      <div class="mg-row"><button class="btn btn-ghost" id="mg-dl">⬇ Download a copy (${p.mode === "file" ? (p.kind === "sb3" ? ".sb3" : ".html") : ".blockhaven.json"})</button><button class="btn btn-ghost" id="mg-dup">⧉ Duplicate</button></div>
      <h3 style="margin-top:22px;color:#f87171">Danger zone</h3>
      <button class="btn btn-ghost st-danger" id="mg-del">🗑 Delete this experience</button>`;
  if (sec === "stats") {
    const st = (await get(ref(db, `stats/${id}`)).catch(() => null))?.val() || {};
    const votes = Object.values(st.votes || {}), up = votes.filter(Boolean).length;
    pane = `<h3>Stats</h3>${p.pub ? `<div class="mg-stats"><div>${fmtNum(st.visits || 0)}<small>Visits</small></div><div>${votes.length ? Math.round(up * 100 / votes.length) + "%" : "--"}<small>Likes</small></div><div>${fmtNum(Object.keys(st.favs || {}).length)}<small>Favorites</small></div></div>` : `<p class="muted" style="font-weight:700">Publish it to start counting visits, likes and favorites.</p>`}`;
  }
  showModal(`<h2 class="st-mh">${esc(p.title || "Untitled game")}</h2><div class="mg"><div class="mg-nav">${secs.map(([k, l]) => `<button class="${k === sec ? "on" : ""}" data-sec="${k}">${l}</button>`).join("")}</div><div class="mg-pane">${pane}</div></div>`, true);
  const m = $("modal");
  m.querySelectorAll("[data-sec]").forEach(b => (b.onclick = () => manage(id, b.dataset.sec)));
  if ($("mg-save")) $("mg-save").onclick = async () => { try { await update(ref(db, `studio/${user.uid}/${id}`), { title: $("mg-title").value.trim(), desc: $("mg-desc").value.trim() }); toast("Saved!"); } catch (e) { dbProblem(e); } };
  if ($("mg-unpub")) $("mg-unpub").onclick = async () => {
    if (!confirm("Make it private? It leaves the home page until you publish it again.")) return;
    try { const hosted = await unpublishHosted(p, id); if (hosted?.draftUrl) await update(ref(db, `studio/${user.uid}/${id}`), { hostedUrl: hosted.draftUrl }); await update(ref(db), { [`ugc/games/${id}`]: null, [`ugc/maps/${id}`]: null, [`studio/${user.uid}/${id}/pub`]: null }); toast("It's private now."); } catch (e) { dbProblem(e); toast(e.message || "Couldn't unpublish the game.", "err"); }
  };
  if ($("mg-share")) $("mg-share").onclick = () => shareDialog({ showModal: h => showModal(h), owner: user.uid, id, me: user.uid, myName: profile?.username, title: () => p.title || "" });
  if ($("mg-dl")) $("mg-dl").onclick = () => downloadProject(p);
  if ($("mg-dup")) $("mg-dup").onclick = async () => {
    const nid = push(ref(db, `studio/${user.uid}`)).key;
    const copy = JSON.parse(JSON.stringify({ ...p, title: (p.title || "Untitled") + " (copy)", t: Date.now() }));
    delete copy.pub; delete copy.members; delete copy.invited;
    try { await set(ref(db, `studio/${user.uid}/${nid}`), copy); toast("Duplicated!"); hideModal(); } catch (e) { dbProblem(e); }
  };
  if ($("mg-del")) $("mg-del").onclick = async () => {
    if (!confirm(`Delete "${p.title || "Untitled game"}"?\n\n${p.pub ? "It also leaves the home page. " : ""}This can't be undone. Tip: download a copy first.`)) return;
    try {
      if (p.pub) { await unpublishHosted(p, id); await update(ref(db), { [`ugc/games/${id}`]: null, [`ugc/maps/${id}`]: null }).catch(() => {}); }
      await remove(ref(db, `studio/${user.uid}/${id}`));
      hideModal(); toast("Deleted.");
    } catch (e) { dbProblem(e); toast("Couldn't delete it.", "err"); }
  };
}

// ---------------- modal ----------------
function showModal(html, wide) { $("modal").className = "modal" + (wide ? "" : " narrow"); $("modal").innerHTML = `<button class="modal-x" data-close aria-label="Close">${ICON.close}</button>` + html; $("modal-back").classList.add("open"); }
function hideModal() { $("modal-back").classList.remove("open"); }
$("modal-back").addEventListener("mousedown", e => { if (e.target.id === "modal-back") hideModal(); });
$("modal-back").addEventListener("click", e => { if (e.target.closest("[data-close]")) hideModal(); });
addEventListener("keydown", e => { if (e.key === "Escape") hideModal(); });

// ---------------- clicks ----------------
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-tab],[data-act],[data-manage],[data-tpl],[data-accept],[data-decline],[data-leave]");
  if (!t || t.closest("#modal")) return;
  const d = t.dataset;
  if (d.tab) { tab = d.tab; render(); return; }
  if (d.manage) return manage(d.manage, "overview");
  if (d.tpl) { const [mode, k] = d.tpl.split(":"); return newDialog(mode, k); }
  if (d.accept) {
    t.disabled = true;
    try { await acceptInvite(user.uid, profile?.username || "Player", d.accept, invites[d.accept]); toast("Joined! Press Edit to start building together."); }
    catch (err) { console.error(err); toast("Couldn't join. The owner may have cancelled the invite.", "err"); t.disabled = false; }
    return;
  }
  if (d.decline) { await declineInvite(user.uid, d.decline); return; }
  if (d.leave) { const v = joined[d.leave]; if (!confirm("Leave this game? You won't be able to edit it.")) return; await leaveCollab(user.uid, v.owner, v.pid); return; }
  if (d.act === "new") return newDialog();
  if (d.act === "upload") upload();
});
async function upload() {
  try { const r = await uploadGameFile(user.uid); if (r) { toast(`Uploaded ${esc(r.project.title)}`); location.href = editUrl(r.project, r.id); } }
  catch (err) { toast(esc(err.message || "Couldn't upload that file."), "err"); }
}

// ---------------- data ----------------
async function loadThumbs(ids) {
  for (const id of ids) {
    if (thumbs[id] !== undefined) continue;
    thumbs[id] = "";
    get(ref(db, `ugc/games/${id}/thumb`)).then(s => { const v = s.val(); if (typeof v === "string" && v.startsWith("data:image/")) { thumbs[id] = v; render(); } }).catch(() => {});
  }
}
watchUser((u, p) => {
  if (!u) { location.href = "index.html?login=1"; return; }
  const first = !user;
  user = u; profile = p;
  if (u) initVoice(u, p, null);   // 📞 calls keep going on this page too (voice.js)
  $("me").innerHTML = `<span>${esc(p?.username || "")}</span><div class="h">${avatarSVG(p?.avatar, "head")}</div>`;
  if (!first) return;
  onValue(ref(db, `studio/${u.uid}`), s => {
    mine = s.val() || {};
    loadThumbs(Object.entries(mine).filter(([, x]) => x.pub).map(([id]) => id));
    render();
  }, e => { dbProblem(e); $("main").innerHTML = `<div class="hub-empty">Couldn't load your experiences. Check your database rules (see README).</div>`; });
  onValue(ref(db, `collabInvites/${u.uid}`), s => { invites = s.val() || {}; render(); }, () => {});
  onValue(ref(db, `collabOf/${u.uid}`), s => {
    joined = s.val() || {};
    for (const [k, v] of Object.entries(joined)) if (!(k in sharedData)) {
      sharedData[k] = undefined;
      get(ref(db, `studio/${v.owner}/${v.pid}`)).then(x => { sharedData[k] = x.val() ? { ...x.val(), tree: null, parts: null, assets: null } : null; if (x.val()?.pub) loadThumbs([v.pid]); render(); })
        .catch(() => { sharedData[k] = null; render(); });
    }
    render();
  }, () => {});
  // the owner and full admins get the "Blockhaven's games" section
  const isOwner = String(u.email || "").split("@")[0].toLowerCase() === "worm";
  (isOwner ? Promise.resolve(true) : get(ref(db, `admins/${u.uid}/full`)).then(s => !!s.val()).catch(() => false)).then(ok => {
    builtinOK = ok;
    if (ok) onValue(ref(db, "gameCode/_index"), s => { edited = s.val() || {}; render(); }, () => {});
    render();
  });
  const want = new URLSearchParams(location.search).get("tab");
  if (["mine", "shared", "templates"].includes(want)) tab = want;
});

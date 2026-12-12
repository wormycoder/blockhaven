// The game page (index.html#game/{id}), laid out like a Roblox experience page:
// big picture, title, creator, the green Play button, favorites and votes, then About / Store / Servers tabs.
// Servers has private servers: make your own, choose if friends can join, share a link, or join a friend's.
import { db, ref, get, set, update, remove, push, onValue, query, orderByChild, limitToFirst, limitToLast, dbProblem } from "./firebase.js";
import { gameById, allGames } from "./catalog.js";
import { F, isFriend, lookup } from "./friends.js";
import { avatarSVG } from "./avatar.js";
import { withServer } from "./servers.js";
import { SITE, ICON, esc, fmtNum, toast } from "./ui.js";

let C = null;                  // hooks from home.js
const P = { id: null, tab: "about", lb: [], lbOff: null, servers: {}, psOff: null, favs: 0, players: {} };

export function initGamePage(ctx) { C = ctx; }
/** Stop listening when you leave a game page. */
export function leaveGamePage() { P.lbOff?.(); P.psOff?.(); P.lbOff = P.psOff = null; P.id = null; }

function watch(id) {
  if (P.id === id) return;
  leaveGamePage();
  P.id = id; P.tab = "about"; P.lb = []; P.servers = {};
  const g = gameById(id);
  if (!g) return;
  const q = query(ref(db, `scores/${g.scoreBoard || g.id}`), orderByChild("score"), g.lowerIsBetter ? limitToFirst(10) : limitToLast(10));
  P.lbOff = onValue(q, s => {
    const rows = []; s.forEach(c => { rows.push({ uid: c.key, ...c.val() }); });
    rows.sort((a, b) => g.lowerIsBetter ? a.score - b.score : b.score - a.score);
    P.lb = rows; C.refresh();
  }, () => {});
  P.psOff = onValue(ref(db, `privateServers/${id}`), s => { P.servers = s.val() || {}; C.refresh(); }, () => {});
}

const when = t => (t ? new Date(typeof t === "string" ? t : +t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "--");
const playUrl = g => (g.url.startsWith("games/") || g.url.startsWith("http") ? g.url : g.url);

export function renderGamePage(main, id) {
  const g = gameById(id), S = C.state;
  if (!g) { main.innerHTML = `<div class="empty">That game doesn't exist (any more). <a class="link" href="#home">Back home</a></div>`; return; }
  watch(id);
  const m = C.metrics(g), st = S.stats[g.id] || {}, mv = S.user ? st.votes?.[S.user.uid] : undefined;
  const favs = Object.keys(st.favs || {}).length, myFav = !!(S.user && st.favs?.[S.user.uid]);
  const pct = m.up + m.down ? (m.up * 100) / (m.up + m.down) : 50;
  const tabs = [["about", "About"], ["store", "Store"], ["servers", "Servers"]];
  main.innerHTML = `<div class="gp">
    <div class="gp-top">
      <div class="gp-media">${g.wide || g.thumb}</div>
      <div class="gp-info">
        <h1>${esc(g.title)}</h1>
        <div class="gp-by">By <b>${esc(g.creator)}</b>${!g.ugc ? ` <span class="gp-check" title="An official ${esc(SITE.name)} game">✔</span>` : ""}</div>
        <div class="gp-tags"><span>${esc(g.genre)}</span><span>All Ages</span>${g.invis === false ? `<span title="Hidden body parts show normally here">No invisible avatars</span>` : ""}</div>
        <button class="gp-play" data-play="${esc(g.id)}" aria-label="Play">${ICON.play}</button>
        <div class="gp-acts">
          <button class="gp-act ${myFav ? "on" : ""}" data-fav="${esc(g.id)}"><span>${myFav ? "★" : "☆"}</span><b>${fmtNum(favs)}</b><small>Favorite</small></button>
          <div class="gp-votes">
            <button class="gp-vote ${mv === true ? "on" : ""}" data-vote="1">${ICON.up}<b>${fmtNum(m.up)}</b></button>
            <div class="gp-vbar" title="${m.rating == null ? "No votes yet" : m.rating + "% liked"}"><i style="width:${pct}%"></i></div>
            <button class="gp-vote ${mv === false ? "on" : ""}" data-vote="0">${ICON.down}<b>${fmtNum(m.down)}</b></button>
          </div>
          <button class="gp-act" data-gpshare="${esc(g.id)}"><span>🔗</span><b>Share</b><small>Copy link</small></button>
        </div>
      </div>
    </div>
    <div class="gp-tabs">${tabs.map(([k, l]) => `<button class="${P.tab === k ? "on" : ""}" data-gptab="${k}">${l}</button>`).join("")}</div>
    <div class="gp-pane">${P.tab === "store" ? storeTab(g) : P.tab === "servers" ? serversTab(g, m) : aboutTab(g, m, favs)}</div>
  </div>`;
}

function aboutTab(g, m, favs) {
  const S = C.state;
  const stats = [
    ["Active", fmtNum(m.playing)], ["Favorites", fmtNum(favs)], ["Visits", fmtNum(m.visits)],
    ["Created", when(g.added)], ["Updated", when(g.updated || g.added)], ["Server Size", g.maxPlayers || (g.id === "garden" ? 6 : g.id === "tycoon" ? 4 : 20)], ["Genre", esc(g.genre)],
  ];
  const rec = allGames().filter(x => x.id !== g.id).sort((a, b) => (a.genre === g.genre ? -1 : 0) - (b.genre === g.genre ? -1 : 0) || C.metrics(b).playing - C.metrics(a).playing).slice(0, 8);
  const hasLb = !(g.ugc && !g.hasFinish);
  return `<h2 class="gp-h">Description</h2><p class="gp-desc">${esc(g.desc)}</p>
    <div class="gp-stats">${stats.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join("")}</div>
    ${hasLb ? `<h2 class="gp-h">${ICON.trophy} Leaderboard <small class="muted">${esc(g.scoreLabel || "")}</small></h2>
      <ol class="lb gp-lb">${P.lb.length ? P.lb.map((r, i) => `<li class="${r.uid === S.user?.uid ? "me" : ""}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="sc">${g.fmt(r.score)}</span></li>`).join("") : `<li class="empty-row">No scores yet. Be the first!</li>`}</ol>` : ""}
    ${g.ugc && g.creatorUid === S.user?.uid ? `<a class="btn btn-ghost btn-sm" style="margin-top:14px" href="create.html">${ICON.create} Manage in the Creator Hub</a>` : ""}
    ${g.ugc && C.isOwnerAccount() ? `<div class="owner-tools">Owner tools: <button class="btn btn-sm mk-del" data-act="hidegame" data-gid="${esc(g.id)}">Hide this game from ${esc(SITE.name)}</button></div>` : ""}
    <h2 class="gp-h">Recommended</h2><div class="row gp-rec">${rec.map(x => C.card(x)).join("")}</div>`;
}

function storeTab(g) {
  if (!g.passes?.length) return `<div class="empty">This experience doesn't sell any passes.</div>`;
  return `<h2 class="gp-h">Passes</h2><div class="gp-store">${g.passes.map(p => {
    const own = C.ownsPass(g.id, p.id);
    return `<div class="gp-pass"><div class="gp-pass-ic" style="background:${p.color}">${p.icon}</div><b>${esc(p.name)}</b><small>${esc(p.desc)}</small>
      ${own ? `<span class="pass-owned">Owned</span>` : `<button class="btn btn-green btn-sm" data-pass="${g.id}/${p.id}">${ICON.brick} ${fmtNum(p.price)}</button>`}</div>`;
  }).join("")}</div>`;
}

function serversTab(g, m) {
  const S = C.state, me = S.user?.uid;
  const list = Object.entries(P.servers).map(([id, s]) => ({ id, ...s }));
  const mine = list.filter(s => s.owner === me);
  const friends = list.filter(s => s.owner !== me && s.friends && isFriend(s.owner));
  // who's in which server right now (from online presence)
  const inGame = Object.entries(S.online).filter(([, o]) => o.game === g.id);
  const countIn = ps => inGame.filter(([, o]) => (o.ps || null) === ps).length;
  const heads = ps => inGame.filter(([u, o]) => (o.ps || null) === ps && (isFriend(u) || u === me)).slice(0, 6).map(([u, o]) => `<span class="gp-head" title="${esc(o.name)}">${avatarSVG(o.avatar, "head")}</span>`).join("");
  const row = (s, own) => `<div class="gp-server"><div class="gp-sv-info"><b>${esc(s.name || "Private server")}</b>
      <small>${own ? `Yours · ${s.friends ? "friends can join" : "only you"}${s.link !== false ? " · anyone with the link" : ""}` : `${esc(s.ownerName || "A friend")}'s server`} · ${countIn(s.id)} playing</small></div>
      <div class="gp-heads">${heads(s.id)}</div>
      <a class="btn btn-green btn-sm" href="${esc(withServer(g.url, s.id))}" data-psjoin>Join</a>
      ${own ? `<button class="btn btn-ghost btn-sm" data-psedit="${esc(s.id)}">⚙</button>` : ""}</div>`;
  return `<div class="gp-ps-head"><div><h2 class="gp-h" style="margin:0">Private Servers</h2><p class="muted">Play with just your friends. Your server keeps its own players, chat and progress room.</p></div>
      <button class="btn btn-primary" data-pscreate="${esc(g.id)}">${ICON.plus} Create Private Server</button></div>
    ${mine.length ? `<h3 class="gp-sub">Your servers</h3>${mine.map(s => row(s, true)).join("")}` : ""}
    ${friends.length ? `<h3 class="gp-sub">Friends' servers</h3>${friends.map(s => row(s, false)).join("")}` : ""}
    ${!mine.length && !friends.length ? `<div class="empty" style="margin-top:8px">No private servers yet. Make one, then invite friends with the link.</div>` : ""}
    <h2 class="gp-h">Servers</h2>
    <div class="gp-server"><div class="gp-sv-info"><b>Public server</b><small>${countIn(null) || m.playing} playing</small></div><div class="gp-heads">${heads(null)}</div><button class="btn btn-green btn-sm" data-play="${esc(g.id)}">Join</button></div>`;
}

// ---------------- private server windows ----------------
function serverDialog(gid, sid) {
  const S = C.state, s = sid ? P.servers[sid] : { name: `${S.profile?.username || "My"}'s server`, friends: true, link: true };
  if (!s) return;
  C.showModal(`<h2 style="font-size:22px;font-weight:900;margin-bottom:4px">${sid ? "Private server settings" : "Create a Private Server"}</h2>
    <p class="muted" style="font-weight:700;margin-bottom:14px">${esc(gameById(gid)?.title || "")} · free</p>
    <label class="field"><span>Server name</span><input id="ps-name" maxlength="30" value="${esc(s.name || "")}"></label>
    <label class="ps-toggle"><input type="checkbox" id="ps-friends" ${s.friends ? "checked" : ""}><span><b>Friends can join</b><small>Your friends see it on this page and can hop in any time.</small></span></label>
    <label class="ps-toggle"><input type="checkbox" id="ps-link" ${s.link !== false ? "checked" : ""}><span><b>Anyone with the link can join</b><small>Turn this off to keep it to you${s.friends ? " and your friends" : ""}.</small></span></label>
    ${sid ? `<div class="ps-link"><input readonly value="${esc(location.origin + location.pathname.replace(/index\.html$/, "") + withServer(gameById(gid).url, sid))}"><button class="btn btn-ghost btn-sm" data-pscopy>Copy link</button></div>` : ""}
    <div class="editor-actions" style="margin-top:16px">${sid ? `<button class="btn btn-sm mk-del" data-psdel="${esc(gid)}/${esc(sid)}">Delete server</button>` : ""}
      <button class="btn btn-primary" style="margin-left:auto" data-pssave="${esc(gid)}/${esc(sid || "")}">${sid ? "Save" : "Create"}</button></div>`, true);
}
async function saveServer(gid, sid) {
  const S = C.state;
  const data = { owner: S.user.uid, ownerName: S.profile?.username || "Player", name: (document.getElementById("ps-name").value.trim() || "Private server").slice(0, 30),
    friends: document.getElementById("ps-friends").checked, link: document.getElementById("ps-link").checked, t: Date.now() };
  try {
    if (!sid) {
      const mine = Object.values(P.servers).filter(s => s.owner === S.user.uid).length;
      if (mine >= 3) return toast("You can have up to 3 private servers per game.", "err");
      sid = push(ref(db, `privateServers/${gid}`)).key;
    }
    await set(ref(db, `privateServers/${gid}/${sid}`), data);
    C.closeModal(); toast(`🔒 ${esc(data.name)} is ready! Press Join to play in it.`);
  } catch (e) { dbProblem(e); toast("Couldn't save the server. Check your database rules (see README).", "err"); }
}

/** Clicks that belong to the game page. Returns true if it handled one. */
export async function gamePageClick(t) {
  const d = t.dataset, S = C.state;
  if (d.gptab) { P.tab = d.gptab; C.refresh(); return true; }
  if (d.fav) {
    if (!S.user) { C.openAuth("login", "Log in to favorite games."); return true; }
    const r = ref(db, `stats/${d.fav}/favs/${S.user.uid}`);
    try { if (S.stats[d.fav]?.favs?.[S.user.uid]) await remove(r); else { await set(r, true); toast("★ Added to your favorites"); } } catch (e) { dbProblem(e); }
    return true;
  }
  if (d.gpshare) {
    const url = location.origin + location.pathname + "#game/" + encodeURIComponent(d.gpshare);
    try { await navigator.clipboard.writeText(url); toast("Link copied!"); } catch { prompt("Copy this link:", url); }
    return true;
  }
  if (d.pscreate) { if (!S.user) { C.openAuth("login"); return true; } if (S.user.isAnonymous || S.profile?.guest) { toast("Save your account first to make private servers.", "err"); return true; } serverDialog(d.pscreate); return true; }
  if (d.psedit) { serverDialog(P.id, d.psedit); return true; }
  if (d.pssave !== undefined) { const [gid, sid] = d.pssave.split("/"); await saveServer(gid, sid || null); return true; }
  if (d.psdel) {
    const [gid, sid] = d.psdel.split("/");
    if (!confirm("Delete this private server? Its link stops working.")) return true;
    try { await remove(ref(db, `privateServers/${gid}/${sid}`)); C.closeModal(); toast("Server deleted."); } catch (e) { dbProblem(e); }
    return true;
  }
  if (d.pscopy !== undefined) { const inp = t.parentElement.querySelector("input"); try { await navigator.clipboard.writeText(inp.value); toast("Link copied! Send it to your friends."); } catch { inp.select(); } return true; }
  return false;
}

import {
  db, ref, get, set, remove, update, increment, onValue, query, orderByChild, limitToFirst, limitToLast,
  watchUser, startPresence, signUp, logIn, playAsGuest, upgradeGuest, logOut, friendlyError, dbProblem,
  setDisplayName, changeUsername, changePassword, nextNameChange,
} from "./firebase.js";
import { allGames, gameById, setUserGames, setHostedGames } from "./catalog.js";
import { F, watchFriends, isFriend, requestCount, lookup, searchPeople, sentTo, sendRequest, accept, decline, unfriend } from "./friends.js";
import { avatarSVG, PALETTE, fixA, randomAvatar, ITEM_TYPES } from "./avatar.js";
import { initMarket, watchInventory, renderMarket, updateItemModal, ownedOfType, previewSVG, saveAvatar, equipData, wearBlocked, M } from "./market.js";
import { openColorWheel } from "./colorwheel.js";
import { buyPass, ownsPass } from "./economy.js";
import { SITE, ICON, LOGO, esc, fmtNum, toast } from "./ui.js";
import { OFFLINE, setOffline } from "./offline-flag.js";
import { pullForOffline } from "./offline-sync.js";   // 🔄 copies your account to this device when you go offline   // 🔌 offline mode: no Firebase at all (offline-flag.js)
import { initGamePage, renderGamePage, leaveGamePage, gamePageClick } from "./gamepage.js";
import { renderAvatarPage, leaveAvatarPage, initAvatarPage } from "./avatar-editor.js";
import { initAdmin, can, canBanUid, banUser, unbanUser, banOf, BAN_TIMES } from "./admin.js";
import { initDMs, openDM } from "./dms.js";
import { initAnnouncements } from "./announce.js";             // 📢 the owner's announcements
import { loadOwner, isOwnerUid, devTag, isOwnerAccount as isWorm, staffTag, staffLabel, isCoOwnerUid, customTag } from "./owner.js";   // 🛠 the owner's small "dev" tag
import { spectateUrl } from "./owner-tools.js";
import { openPromote, minBid } from "./promote.js";   // 📣 pay Bricks to put your game in the big spot at the top
import { openBuddySettings } from "./rl-buddy.js";   // 🤖 the learning buddy
import { initUpdates, openChangelog, VERSION, UPDATES } from "./updates.js";
import { openClaim } from "./kofi-claim.js";   // 🧾 "I bought something" → alerts staff
import { ensureRichest, richestHTML, activeEvent, eventBanner, claimEventGift, setSnow, shouldWelcome, welcomeHTML, claimWelcome, markWelcomeSeen } from "./engage.js";   // 💰 richest list, ❄️ events, 👋 welcome (engage.js)
import { withServer } from "./servers.js";
import { applyBackground, openBackgroundPicker } from "./background.js";   // 🎨 custom home background (background.js)
applyBackground();
import { openSuggest } from "./suggest.js";   // 💡 the suggestion box (only the owner reads it)

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);

const state = {
  ready: false, user: null, profile: null,
  stats: {}, playing: {}, online: {},
  view: (location.hash.slice(1) || "home"), search: "", chartTab: "popular",
  modal: null, lb: [], lbUnsub: null,
};

// ---------- static chrome ----------
document.title = SITE.name;
document.querySelectorAll(".site-name").forEach(e => (e.textContent = SITE.name));
$("#logo-mark").innerHTML = LOGO;
$("#hamburger").innerHTML = ICON.menu;
$("#search-ic").innerHTML = ICON.search;

// ---------- live public data ----------
onValue(ref(db, "stats"), s => { state.stats = s.val() || {}; refresh(); }, dbProblem);
onValue(ref(db, "playing"), s => { state.playing = s.val() || {}; refresh(); }, dbProblem);
onValue(ref(db, "online"), s => { state.online = s.val() || {}; refresh(); }, dbProblem);
onValue(ref(db, "ugc/games"), s => { setUserGames(s.val()); refresh(); }, dbProblem);
// Public manifest mirrored by the Neocities Publisher Worker. Firebase remains the live source for player-made metadata.
fetch("games/catalog.json", { cache: "no-store" }).then(r => r.ok ? r.json() : []).then(list => { setHostedGames(list); refresh(); }).catch(() => {});
onValue(ref(db, "promo"), s => { state.promo = s.val(); refresh(); }, () => {});   // the promoted game (promote.js)

initMarket({ state, showModal, closeModal, openAuth, refresh, dbProblem });
initGamePage({ state, metrics: g => metrics(g), card: g => card(g), refresh: () => refresh(), openAuth: (...a) => openAuth(...a), showModal: (...a) => showModal(...a), closeModal: () => closeModal(), isOwnerAccount: () => isOwnerAccount(), ownsPass: (gid, pid) => ownsPass(state.profile, gid, pid) });
initAvatarPage({ state, refresh: () => refresh(), openAuth: (...a) => openAuth(...a), showModal: (...a) => showModal(...a), closeModal: () => closeModal() });

const loginNameOf = u => String(u?.email || "").split("@")[0];   // (the name your account was made with: part of its hidden email)
document.documentElement.classList.toggle("offline", OFFLINE);   // (css/style.css hides the pages that need other players)
let firstAuth = true;
watchUser((user, profile) => {
  const justLoggedIn = !state.user && user;
  if ((state.user?.uid || null) !== (user?.uid || null) || (user && state.profile?.username !== profile?.username)) {
    watchInventory(user, profile);
    watchFriends(user, profile, () => { renderSidebar(); refresh(); updatePersonModal(); });
  }
  state.user = user;
  state.profile = profile;
  state.ready = true;
  document.body.classList.toggle("logged-out", !user);
  if (user && profile) {
    startPresence(user, profile);
    if (!OFFLINE) {   // (offline mode: no admin panel, messages or announcements: they all need other people and the internet)
      initAdmin(user, profile, null);   // 👑 admin panel (floating button) + ban screen
      initDMs(user, profile, null);     // ✉️ messages with friends (floating button, bottom right)
      initAnnouncements(false);
      loadOwner().then(() => { if (state.modal?.type === "person") updatePersonModal(); });
    }
    initUpdates(user, profile, true); // 📰 "What's new" pop-up + "reload for the update" banner (updates.js)
    const next = params.get("next");
    if (justLoggedIn && next && /^games\/[a-z0-9_-]+(\.html)?(\?((map|id|ps)=[A-Za-z0-9_-]+&?)*)?$/i.test(next)) {
      location.href = next;
      return;
    }
    if (justLoggedIn && state.modal?.type === "auth" && state.modal.mode !== "upgrade") closeModal();
  }
  if (!user && firstAuth && params.get("login")) openAuth("login", "Log in to play that game.");
  firstAuth = false;
  renderTop();
  renderSidebar();
  render();
  updateGameModal();
  if (user && profile && justLoggedIn !== undefined && !welcomed && shouldWelcome(user, profile)) {   // 👋 first minute: three games to try (+ a starter pack)
    welcomed = true;
    setTimeout(() => { if (!state.modal) { state.modal = { type: "welcome" }; showModal(welcomeHTML(state.profile, gameById)); } }, 900);
  }
});
let welcomed = false;

// ---------- helpers ----------
function metrics(g) {
  const st = state.stats[g.id] || {};
  let up = 0, down = 0;
  for (const v of Object.values(st.votes || {})) v ? up++ : down++;
  return {
    visits: st.visits || 0, up, down,
    rating: up + down ? Math.round((up * 100) / (up + down)) : null,
    playing: Object.keys(state.playing[g.id] || {}).length,
  };
}
const myVote = id => state.user ? state.stats[id]?.votes?.[state.user.uid] : undefined;
const filtered = () => !state.search ? allGames() : allGames().filter(g =>
  (g.title + " " + g.genre + " " + g.creator).toLowerCase().includes(state.search));

// a game tile. It only shows numbers that mean something: the rating once people have voted, and
// how many are playing when anyone is. Otherwise it shows the kind of game.
function card(g, rank) {
  const m = metrics(g);
  const meta = [
    m.playing ? `<span class="live"><i></i>${fmtNum(m.playing)} playing</span>` : "",
    m.rating != null ? `<span>${ICON.up}${m.rating}%</span>` : "",
  ].filter(Boolean).join("") || `<span>${esc(g.genre || "")}</span>`;
  return `<button class="card" data-game="${g.id}">
    <div class="thumb">${g.thumb}${rank ? `<span class="rank-badge">#${rank}</span>` : ""}</div>
    <div class="card-title">${esc(g.title)}</div>
    <div class="card-meta">${meta}</div>
  </button>`;
}
const createCard = () => `<a class="card create-card" href="create.html">
  <div class="thumb">${ICON.plus}<span>Create a game</span></div>
  <div class="card-title">Your game here</div><div class="card-meta"><span>Open Studio</span></div></a>`;

const byPopular = (a, b) => metrics(b).playing - metrics(a).playing || metrics(b).visits - metrics(a).visits;
const byRating = (a, b) => (metrics(b).rating ?? -1) - (metrics(a).rating ?? -1) || metrics(b).up - metrics(a).up;
const byVisits = (a, b) => metrics(b).visits - metrics(a).visits;

let raf = 0;
function refresh() {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; render(); updateGameModal(); updateItemModal(); });
}

// ---------- top bar / sidebar ----------
function renderTop() {
  const tr = $("#top-right");
  if (!state.user) {
    tr.innerHTML = `<button class="btn btn-ghost btn-sm" data-act="login">Log In</button>
      <button class="btn btn-primary btn-sm" data-act="signup">Sign Up</button>`;
    $("#me-menu").classList.remove("open");
    return;
  }
  const p = state.profile;
  tr.innerHTML = `${OFFLINE ? `<span class="bricks-pill" title="Offline mode: nothing connects to the internet and your progress stays on this device" style="background:#2a3350;color:#cfe0ff">🔌 Offline</span>` : ""}<span class="bricks-pill" title="${SITE.currency}">${ICON.brick}<b>${fmtNum(p.bricks || 0)}</b></span>
    <button class="me-btn" data-act="menu" aria-label="Account menu">${avatarSVG(p.avatar, "head")}</button>`;
  $("#me-menu").innerHTML = `<div class="menu-head">${esc(p.username)}<small>${OFFLINE ? "Offline on this device" : p.guest ? "Guest account" : "@" + esc(p.handle || p.username)}</small></div>
    <button data-act="avatar">${ICON.avatar} Edit Avatar</button>
    ${OFFLINE ? "" : `<button data-act="account">${ICON.gear} Account settings</button>
    <button data-act="ai"><span style="width:20px;text-align:center">🤖</span> Learning buddy</button>`}
    <button data-act="news">${ICON.chart} What's new <small style="margin-left:auto;opacity:.7">v${esc(VERSION)}</small></button>
    ${p.guest && !OFFLINE ? `<button data-act="upgrade">${ICON.user} Save account</button>` : ""}
    ${OFFLINE ? `<button data-act="online">${ICON.logout} Go online</button>` : `<button data-act="offline"><span style="width:20px;text-align:center">🔌</span> Go offline</button>
    <button data-act="logout">${ICON.logout} Log Out</button>`}`;
}

function renderSidebar() {
  if (!state.user) { $("#sidebar").innerHTML = ""; return; }
  const p = state.profile, v = state.view;
  const link = (hash, icon, label) => `<a class="side-link ${v === hash ? "active" : ""}" href="#${hash}">${icon}${label}</a>`;
  $("#sidebar").innerHTML = `
    <div class="side-user"><div class="h">${avatarSVG(p.avatar, "head")}</div><span>${esc(p.username)}</span></div>
    ${link("home", ICON.home, "Home")}
    ${OFFLINE ? "" : `${link("charts", ICON.chart, "Charts")}
    <a class="side-link ${v === "friends" ? "active" : ""}" href="#friends">${ICON.friends}Friends${requestCount() ? `<span class="badge">${requestCount()}</span>` : ""}</a>`}
    ${link("avatar", ICON.avatar, "Avatar")}
    <div class="side-sep"></div>
    ${OFFLINE ? "" : link("market", ICON.store, "Marketplace")}
    <a class="side-link" href="create.html">${ICON.create}Create</a>
    <div class="side-sep"></div>
    ${OFFLINE ? `<button class="side-link" data-act="online">${ICON.logout}Go online</button>` : `<button class="side-link" data-act="logout">${ICON.logout}Log Out</button>`}
    <div class="side-foot">A fan-made game hub</div>`;
}

// ---------- views ----------
function render() {
  const main = $("#main");
  if (!state.ready) return;
  window.__bhReady = true;   // (tells rescue.js the page started fine)
  if (!state.user) { renderLanding(); return; }
  $("#landing").innerHTML = "";
  if (OFFLINE && /^(market|friends|charts)$/.test(state.view)) { location.hash = "home"; return; }   // 🔌 these need other players
  if (state.view === "market") return renderMarket(main, state.search);
  if (state.search) return renderSearch(main);
  if (state.view.startsWith("game/")) return renderGamePage(main, decodeURIComponent(state.view.slice(5)));
  if (state.view === "avatar") return renderAvatarPage(main);
  if (state.view === "charts") return renderCharts(main);
  if (state.view === "friends") return renderFriends(main);
  renderHome(main);
}

function renderLanding() {
  const L = $("#landing");
  if (!L.querySelector(".hero")) {
    const floaties = [
      ["#4f7cff", 90, 12, 14, -12], ["#ff6a3d", 60, 78, 18, 20], ["#22c55e", 70, 8, 72, 8],
      ["#facc15", 46, 86, 64, -18], ["#a855f7", 110, 60, 4, 30], ["#38bdf8", 54, 40, 84, 14],
    ].map(([c, s, x, y, r], i) => `<div class="floaty" style="background:${c};width:${s}px;height:${s}px;left:${x}%;top:${y}%;--r:${r}deg;animation-delay:-${i * 1.4}s"></div>`).join("");
    L.innerHTML = `<section class="hero">${floaties}
      <div class="hero-inner">
        <div>
          <div class="big-logo">${LOGO}<span>${esc(SITE.name)}</span></div>
          <h1>Play together.<br><em>Build anything.</em></h1>
          <p class="lead">Jump into games made by the community, customize your avatar, and climb the leaderboards with your friends.</p>
          <div class="hero-stats" id="hero-stats"></div>
        </div>
        <div class="auth-card">
          <h2>Sign up and start playing</h2>
          <p class="sub">Free, no email needed.</p>
          <form id="landing-form">
            <label class="field"><span>Username</span><input name="u" maxlength="20" autocomplete="username" required></label>
            <label class="field"><span>Password</span><input name="p" type="password" autocomplete="new-password" minlength="6" required></label>
            <div class="err" id="landing-err"></div>
            <button class="btn btn-green btn-block" type="submit">Sign Up</button>
          </form>
          <div class="or">or</div>
          <button class="btn btn-ghost btn-block" data-act="guest">Play as Guest</button>
          <button class="btn btn-ghost btn-block" data-act="offline" title="No account and no Firebase connection. Your progress stays on this device.">🔌 Play offline</button>
          <p class="small-print" style="margin-top:6px">Offline: no account, no online features. Your progress stays on this device.</p>
          <p class="small-print">Already have an account? <a href="#" class="link" data-act="login">Log in</a></p>
        </div>
      </div></section>
      <div class="landing-games"><div class="section-head"><h2>Popular right now</h2></div><div class="row" id="landing-row"></div></div>`;
    $("#landing-form").addEventListener("submit", async e => {
      e.preventDefault();
      const f = e.target, btn = f.querySelector("button");
      btn.disabled = true; $("#landing-err").textContent = "";
      try { await signUp(f.u.value, f.p.value); }
      catch (err) { $("#landing-err").textContent = friendlyError(err); }
      btn.disabled = false;
    });
  }
  const online = Object.keys(state.online).length;
  const playing = allGames().reduce((n, g) => n + metrics(g).playing, 0);
  const visits = allGames().reduce((n, g) => n + metrics(g).visits, 0);
  $("#hero-stats").innerHTML = `<div><b>${fmtNum(online)}</b><span>online now</span></div>
    <div><b>${fmtNum(playing)}</b><span>in games</span></div><div><b>${fmtNum(visits)}</b><span>total visits</span></div>`;
  $("#landing-row").innerHTML = [...filtered()].sort(byPopular).map(g => card(g)).join("") || `<div class="empty">No games match your search.</div>`;
}

function sectionHead(title, link, count) {
  return `<div class="section-head"><h2>${title}${count != null ? ` <span class="count">(${count})</span>` : ""}</h2>${link ? `<a href="#${link}">See all</a>` : ""}</div>`;
}

function onlineOthers() {
  return Object.entries(state.online).filter(([uid]) => uid !== state.user.uid)
    .sort((a, b) => (b[1].game ? 1 : 0) - (a[1].game ? 1 : 0));
}

// someone's status from the online list
function statusOf(uid) {
  const o = state.online[uid];
  if (!o) return { online: false, text: "Offline" };
  const g = o.game && gameById(o.game);
  return { online: true, game: g, ps: g && o.ps ? o.ps : null, text: g ? g.title : "Online", avatar: o.avatar, name: o.name };
}
function headButton(uid, name, avatar) {
  const st = statusOf(uid);
  return `<button class="friend" data-person="${esc(uid)}" title="${esc(name)}">
    <div class="fhead"><div class="circle">${avatarSVG(st.avatar || avatar, "head")}</div>${st.online ? `<i class="dot ${st.game ? "ingame" : ""}"></i>` : ""}</div>
    <div class="fname">${esc(name)}</div>${staffLabel(uid) ? `<div class="fstatus">${staffLabel(uid)}</div>` : `<div class="fstatus ${st.game ? "ingame" : ""}">${esc(st.text)}</div>`}</button>`;
}
function friendList() {
  return Object.entries(F.friends).map(([uid, f]) => ({ uid, name: F.cache[uid]?.name || f.name, avatar: F.cache[uid]?.avatar, st: statusOf(uid) }))
    .sort((a, b) => (b.st.game ? 2 : b.st.online ? 1 : 0) - (a.st.game ? 2 : a.st.online ? 1 : 0) || a.name.localeCompare(b.name));
}
function loadFriendAvatars() { // fetch looks for offline friends once
  for (const uid of Object.keys(F.friends)) if (!F.cache[uid] && !state.online[uid]) lookup(uid).then(r => r && refresh());
}

const shortDate = d => new Date(d + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
// the big picture at the top: a promoted game if someone paid for the spot (promote.js), otherwise the game from the
// newest update that has a "feature" (see js/updates.js)
function featured() {
  const pr = state.promo, pg = pr && gameById(pr.game);
  const u = pg ? null : UPDATES.find(x => x.feature && gameById(x.feature.game));
  const g = pg || (u ? gameById(u.feature.game) : allGames().filter(x => !x.ugc).sort(byPopular)[0]);
  if (!g) return "";
  const m = metrics(g);
  return `<section class="feature">
    <button class="feature-pic" data-game="${g.id}" aria-label="${esc(g.title)}">${g.wide}</button>
    <div class="feature-copy">
      ${pg ? `<p class="feature-when">📣 Promoted by ${esc(pr.name || g.creator || "a player")}</p>` : u ? `<p class="feature-when">Updated ${esc(shortDate(u.date))}</p>` : ""}
      <h1>${esc(g.title)}</h1>
      <p>${esc(pg ? g.desc || "" : u ? u.feature.line : g.desc || "")}</p>
      <div class="feature-btns">
        <button class="btn btn-play" data-play="${g.id}">${ICON.play} Play</button>
        <button class="btn btn-ghost" data-game="${g.id}">See details</button>
        ${m.playing ? `<span class="live"><i></i>${fmtNum(m.playing)} playing now</span>` : ""}
      </div>
      <button class="feature-promo" data-act="promote">📣 Put your game here · ${minBid(pr, !!pg).toLocaleString("en-US")} ${SITE.currency}</button>
    </div>
  </section>`;
}
function renderHome(main) {
  const p = state.profile;
  const recent = Object.entries(p.recent || {}).sort((a, b) => b[1] - a[1]).map(([id]) => gameById(id)).filter(Boolean).slice(0, 12);
  const friends = friendList();
  loadFriendAvatars();
  const others = onlineOthers().filter(([uid]) => !isFriend(uid));
  // Popular: every game (built-in and made by players), the most played first, then the rest.
  // (byPopular: playing right now, then total visits. Games nobody has played yet end up at the end.)
  const popular = [...allGames()].sort(byPopular);
  const ev = activeEvent();
  setSnow(!!ev && ev.theme === "winter");
  ensureRichest(state, uid => isOwnerUid(uid) || isCoOwnerUid(uid) || !!customTag(uid), () => refresh());
  // 👥 friends who are in a game right now, with a one-tap Join (it takes you to their private server if they're in one)
  const inGame = friends.filter(f => f.st.game);
  const playingNow = inGame.length ? `<section class="shelf-wrap">${sectionHead("Friends playing now")}<div class="fplay">${inGame.slice(0, 8).map(f => `<div class="fp-card"><button class="fp-who" data-person="${esc(f.uid)}"><span class="circle">${avatarSVG(f.st.avatar || f.avatar, "head")}</span><span><b>${esc(f.name)}</b><small>${esc(f.st.game.title)}${f.st.ps ? " · 🔒 private server" : ""}</small></span></button><button class="btn btn-green btn-sm" data-join="${esc(f.st.game.id)}"${f.st.ps ? ` data-ps="${esc(f.st.ps)}"` : ""}>Join</button></div>`).join("")}</div></section>` : "";
  const shelf = (title, games, extra = "", cls = "") => `<section class="shelf-wrap">${sectionHead(title)}<div class="shelf ${cls}">${games.map(g => card(g)).join("")}${extra}</div></section>`;
  main.innerHTML = `
    ${p.guest ? `<p class="guest-bar">You're playing as a guest, so your progress isn't saved yet. <a href="#" data-act="upgrade">Save your account</a> and get 100 ${SITE.currency}.</p>` : ""}
    <div class="bg-row"><button class="btn btn-ghost btn-sm" data-act="bgcustom">🎨 Background</button></div>
    ${eventBanner(ev, p)}
    ${featured()}
    ${playingNow}
    ${OFFLINE ? "" : `<section class="shelf-wrap">
      ${sectionHead("Friends", friends.length ? "friends" : null, friends.length || null)}
      ${friends.length ? `<div class="friends">${friends.slice(0, 30).map(f => headButton(f.uid, f.name, f.avatar)).join("")}</div>`
        : `<p class="quiet">Add friends to see what they're playing and join them.${requestCount() ? ` You have ${requestCount()} friend request${requestCount() === 1 ? "" : "s"}.` : ""} <a class="link" href="#friends">${requestCount() ? "See requests" : "Find people"}</a></p>`}
    </section>`}
    ${others.length ? `<section class="shelf-wrap">${sectionHead("Online now", "friends", others.length)}<div class="friends">${others.slice(0, 20).map(([uid, o]) => headButton(uid, o.name, o.avatar)).join("")}</div></section>` : ""}
    ${ev ? shelf(`${ev.emoji} ${ev.name} picks`, ev.games.map(gameById).filter(Boolean), "", "one-row") : ""}
    ${recent.length ? shelf("Continue playing", recent, "", "one-row") : ""}
    ${shelf("Popular", popular, createCard(), "all-games")}
    ${richestHTML(state.rich, state.user.uid)}
    ${updateLog()}
    <section class="shelf-wrap suggest-box">
      <div class="section-head"><h2>💡 Suggestion box</h2></div>
      <div class="suggest-card"><p>Got an idea for Blockhaven? A new game, a block, a fix? Send it to the owner. Every suggestion gets read.</p>
        <button class="btn btn-primary" data-act="suggest">Send a suggestion</button></div>
    </section>
    <section class="shelf-wrap suggest-box">
      <div class="section-head"><h2>💙 Support Blockhaven</h2></div>
      <div class="suggest-card"><p>Blockhaven is free and made by one person. If you're having fun, a small tip on Ko-fi helps keep the updates coming. You can also buy Bricks: pick a pack on Ko-fi, then press "I bought something" here so the team can add them. Thank you!</p>
        <a class="btn btn-primary" href="https://ko-fi.com/s/5391a0c732" target="_blank" rel="noopener noreferrer">Buy Bricks</a>
        <button class="btn" data-act="claim">I bought something</button>
        <a class="btn" href="https://ko-fi.com/blockhavendonations" target="_blank" rel="noopener noreferrer">Just tip</a></div>
    </section>`;
}
// What's new: one line per update (the full notes open with "Full update log")
function updateLog() {
  return `<section class="shelf-wrap news">
    <div class="section-head"><h2>What's new</h2><a href="#" data-act="news">Full update log</a></div>
    <ol class="news-list">${UPDATES.slice(0, 5).map(u => `<li><button data-act="news"><time>${esc(shortDate(u.date))}</time><span>${esc(u.title)}</span></button></li>`).join("")}</ol>
  </section>`;
}

function renderCharts(main) {
  const tabs = [["popular", "Most Popular", byPopular], ["rated", "Top Rated", byRating], ["visits", "Most Visited", byVisits]];
  const cur = tabs.find(t => t[0] === state.chartTab) || tabs[0];
  main.innerHTML = `<h1 class="page-title">Charts</h1>
    <div class="tabs">${tabs.map(([k, l]) => `<button class="tab ${k === cur[0] ? "active" : ""}" data-tab="${k}">${l}</button>`).join("")}</div>
    <div class="row">${[...allGames()].sort(cur[2]).map((g, i) => card(g, i + 1)).join("")}</div>`;
}

function renderFriends(main) {
  const tab = state.friendTab || "friends";
  const friends = friendList();
  loadFriendAvatars();
  const reqs = Object.entries(F.requests);
  const others = onlineOthers().filter(([uid]) => !isFriend(uid));
  const personRow = (uid, name, avatar, buttons, sub) => `<div class="person"><button class="h" data-person="${esc(uid)}">${avatarSVG(avatar, "head")}</button>
    <div class="info"><b>${esc(name)}${staffTag(uid)}</b><small class="${sub.cls || ""}">${esc(sub.text)}</small></div>${buttons}</div>`;
  let body = "";
  if (tab === "friends") {
    body = friends.length ? `<div class="people">${friends.map(f => personRow(f.uid, f.name, f.st.avatar || f.avatar,
      (f.st.game ? `<button class="btn btn-green btn-sm" data-join="${esc(f.st.game.id)}">Join</button>` : "") +
      `<button class="btn btn-ghost btn-sm" data-person="${esc(f.uid)}">•••</button>`,
      { text: f.st.game ? "Playing " + f.st.game.title : f.st.text, cls: f.st.game ? "ingame" : f.st.online ? "online" : "" })).join("")}</div>`
      : `<div class="empty">You haven't added any friends yet. Use <b>Find People</b> to send requests.</div>`;
  } else if (tab === "requests") {
    body = reqs.length ? `<div class="people">${reqs.map(([uid, r]) => personRow(uid, r.name, statusOf(uid).avatar || F.cache[uid]?.avatar,
      `<button class="btn btn-green btn-sm" data-accept="${esc(uid)}">Accept</button><button class="btn btn-ghost btn-sm" data-decline="${esc(uid)}">Decline</button>`,
      { text: "Wants to be your friend" })).join("")}</div>` : `<div class="empty">No friend requests right now.</div>`;
    reqs.forEach(([uid]) => { if (!F.cache[uid] && !state.online[uid]) lookup(uid).then(r => r && refresh()); });
  } else {
    body = `<div class="find-form"><input id="find-q" placeholder="Search players by name" autocomplete="off" maxlength="20" value="${esc(state.findQuery || "")}"></div>
      <p class="muted find-note" id="find-note"></p>
      <div class="people" id="find-result"></div>
      <div id="find-more"></div>`;
  }
  main.innerHTML = `<h1 class="page-title">Friends</h1>
    <div class="tabs">
      <button class="tab ${tab === "friends" ? "active" : ""}" data-ftab="friends">Friends (${friends.length})</button>
      <button class="tab ${tab === "requests" ? "active" : ""}" data-ftab="requests">Requests${reqs.length ? ` <span class="badge">${reqs.length}</span>` : ""}</button>
      <button class="tab ${tab === "find" ? "active" : ""}" data-ftab="find">Find People</button>
    </div>${body}`;
  if (tab === "find") {
    const input = $("#find-q");
    input.oninput = () => { clearTimeout(state.findTimer); state.findTimer = setTimeout(() => { state.findQuery = input.value; state.findLimit = 40; runFind(); }, 250); };
    if (!state.findDone) runFind(); else showFind();
    if (document.activeElement !== input && state.findQuery) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }
}

// live player search: works for anyone with an account, online or not
async function runFind() {
  const q = state.findQuery || "", limit = state.findLimit || 40, token = (state.findToken = (state.findToken || 0) + 1);
  const note = $("#find-note");
  if (note) note.textContent = "Searching…";
  const people = await searchPeople(q, limit);
  if (token !== state.findToken) return;
  // also include online guests whose names match (guests can't be searched otherwise)
  for (const [uid, o] of Object.entries(state.online)) {
    if (uid === state.user.uid || people.some(p => p.uid === uid)) continue;
    if (!q || String(o.name).toLowerCase().includes(q.toLowerCase())) people.push({ uid, name: o.name, avatar: o.avatar });
  }
  const sent = await Promise.all(people.map(p => (isFriend(p.uid) || F.requests[p.uid] ? false : sentTo(p.uid))));
  if (token !== state.findToken) return;
  state.findDone = { people, sent, q, limit };
  showFind();
}
function showFind() {
  const res = $("#find-result");
  if (!res || !state.findDone) return;
  const { people, sent, q, limit } = state.findDone;
  $("#find-note").textContent = people.length ? (q ? `${people.length} player${people.length === 1 ? "" : "s"} matching “${q}”` : "Everyone on " + SITE.name + ", A to Z") : q ? `No players found for “${q}”.` : "No players yet.";
  res.innerHTML = people.map((p, i) => {
    const st = statusOf(p.uid);
    const btn = isFriend(p.uid) ? `<span class="pass-owned">Friends</span>`
      : F.requests[p.uid] ? `<button class="btn btn-green btn-sm" data-accept="${esc(p.uid)}">Accept</button>`
      : sent[i] ? `<button class="btn btn-ghost btn-sm" disabled>Requested</button>`
      : `<button class="btn btn-primary btn-sm" data-addfriend="${esc(p.uid)}" data-name="${esc(p.name)}">Add Friend</button>`;
    return `<div class="person"><button class="h" data-person="${esc(p.uid)}">${avatarSVG(st.avatar || p.avatar, "head")}</button>
      <div class="info"><b>${esc(p.name)}${staffTag(p.uid)}</b><small class="${st.game ? "ingame" : st.online ? "online" : ""}">${esc(st.game ? "Playing " + st.game.title : st.text)}</small></div>${btn}</div>`;
  }).join("");
  $("#find-more").innerHTML = people.length >= limit ? `<button class="btn btn-ghost" id="find-more-btn" style="margin-top:12px">Show more</button>` : "";
  const more = $("#find-more-btn");
  if (more) more.onclick = () => { state.findLimit = limit + 40; runFind(); };
}

// ---------- someone's profile popup ----------
async function openPerson(uid) {
  closeModal();
  state.modal = { type: "person", uid };
  showModal(`<div class="loading" style="min-height:200px"><div class="spinner"></div></div>`, true);
  const info = await lookup(uid);
  if (state.modal?.uid !== uid) return;
  state.modal.info = info || { uid, name: statusOf(uid).name || "Player", avatar: statusOf(uid).avatar };
  state.modal.sent = uid !== state.user?.uid && !isFriend(uid) ? await sentTo(uid) : false;
  // 👑 admins with the Ban permission can ban (or unban) people right from their profile
  if (can("ban")) state.modal.ban = await banOf(uid).catch(() => null);
  updatePersonModal();
}
function updatePersonModal() {
  if (state.modal?.type !== "person" || !state.modal.info) return;
  const { uid, info, sent } = state.modal, st = statusOf(uid), me = uid === state.user?.uid;
  let btns = "";
  if (me) btns = `<button class="btn btn-ghost" data-act="avatar">Edit Avatar</button>`;
  else if (isFriend(uid)) btns = `<button class="btn btn-ghost" data-unfriend="${esc(uid)}">Unfriend</button>`;
  else if (F.requests[uid]) btns = `<button class="btn btn-green" data-accept="${esc(uid)}">Accept request</button><button class="btn btn-ghost" data-decline="${esc(uid)}">Decline</button>`;
  else if (sent) btns = `<button class="btn btn-ghost" disabled>Request sent</button>`;
  else btns = `<button class="btn btn-primary" data-addfriend="${esc(uid)}" data-name="${esc(info.name)}">Add Friend</button>`;
  $("#modal").innerHTML = `<button class="modal-x" data-act="close" aria-label="Close">${ICON.close}</button>
    <div class="profile-pop">
      <div class="av-preview">${avatarSVG(st.avatar || info.avatar, "full")}</div>
      <h2>${esc(info.name)}</h2>
      ${customTag(uid) ? `<p class="pdev" style="color:${customTag(uid).c}">${esc(customTag(uid).t)}</p>` : isOwnerUid(uid) ? `<p class="pdev">👑 Made Blockhaven</p>` : isCoOwnerUid(uid) ? `<p class="pdev">🤝 Blockhaven co-owner</p>` : ""}
      <p class="pstatus ${st.game ? "ingame" : st.online ? "online" : ""}">${st.game ? "Playing " + esc(st.game.title) : esc(st.text)}${isFriend(uid) ? " · Friend" : ""}</p>
      <div class="pbtns">${st.game && !me ? `<button class="btn btn-green" data-join="${esc(st.game.id)}">Join game</button>` : ""}${btns}</div>
      ${!me && isWorm(state.user) ? `<div class="pbtns powner"><button class="btn btn-ghost" data-pdm>✉️ Message</button>${st.game ? `<a class="btn btn-ghost" href="${esc(spectateUrl(uid, st.game.id, null))}" target="_blank" rel="noopener">🎥 Spectate</a>` : ""}</div>` : ""}
      ${!me && canBanUid(uid) ? `<div class="pban">${state.modal.ban
        ? `<p>⛔ Banned ${state.modal.ban.until > 9e14 ? "forever" : "until " + esc(new Date(state.modal.ban.until).toLocaleString())}${state.modal.ban.reason ? " · " + esc(state.modal.ban.reason) : ""}</p><button class="btn btn-ghost" data-pban="unban">Unban</button>`
        : `<b>👑 Ban ${esc(info.name)}</b><div class="pban-row"><select id="pban-dur">${BAN_TIMES.map(([v, l]) => `<option value="${v}" ${v === "86400000" ? "selected" : ""}>${l}</option>`).join("")}</select>
           <input id="pban-why" maxlength="120" placeholder="Reason (optional)"><button class="btn btn-red" data-pban="ban">Ban</button></div>`}</div>` : ""}
    </div>`;
  const dmB = $("#modal").querySelector("[data-pdm]");
  if (dmB) dmB.onclick = () => { closeModal(); openDM(uid, info.name); };   // (the owner can message anyone: dms.js)
  $("#modal").querySelectorAll("[data-pban]").forEach(b => (b.onclick = async () => {
    b.disabled = true;
    try {
      if (b.dataset.pban === "ban") {
        const d = $("#pban-dur").value;
        state.modal.ban = await banUser(uid, info.name, d === "forever" ? null : +d, $("#pban-why").value);
        toast(`⛔ Banned ${esc(info.name)}. They get kicked out of any game they're in.`);
      } else { await unbanUser(uid); state.modal.ban = null; toast(`Unbanned ${esc(info.name)}`); }
    } catch (e) { toast(esc(/permission/i.test(e?.message || "") ? "Not allowed (the database rules said no)." : e?.message || "That didn't work"), "err"); }
    updatePersonModal();
  }));
}

function renderSearch(main) {
  const list = filtered();
  main.innerHTML = `<h1 class="page-title">Results for “${esc(state.search)}”</h1>
    ${list.length ? `<div class="row">${list.map(g => card(g)).join("")}</div>` : `<div class="empty">No games found. Try a different search.</div>`}`;
}

// ---------- modals ----------
function showModal(html, narrow = false) {
  const m = $("#modal");
  m.className = "modal" + (narrow ? " narrow" : "");
  m.innerHTML = `<button class="modal-x" data-act="close" aria-label="Close">${ICON.close}</button>` + html;
  $("#modal-back").classList.add("open");
}
function closeModal() {
  try { state.modal?.onClose?.(); } catch (e) { console.warn(e); }
  $("#modal-back").classList.remove("open");
  if (state.lbUnsub) { state.lbUnsub(); state.lbUnsub = null; }
  state.modal = null;
}

function openGame(id) {
  const g = gameById(id);
  if (!g) return;
  closeModal();
  state.modal = { type: "game", id };
  state.lb = [];
  showModal(`<div class="game-detail">
    <div><div class="thumb">${g.thumb}</div>
      <div class="lb-wrap" ${g.ugc && !g.hasFinish ? "hidden" : ""}><h3>${ICON.trophy} Leaderboard · ${esc(g.scoreLabel)}</h3><ol class="lb" id="gm-lb"><li class="empty-row">Loading…</li></ol></div></div>
    <div>
      <h2>${esc(g.title)}</h2>
      <div class="by">By <b>${esc(g.creator)}</b> · ${esc(g.genre)}</div>
      <button class="play-btn" data-play="${g.id}">${ICON.play} Play</button>
      ${g.invis === false ? `<p class="mk-note">${ICON.avatar} Invisible avatars are turned off in this game: hidden body parts and see-through pixels show normally.</p>` : ""}
      <div class="votes" id="gm-votes"></div>
      <p class="desc">${esc(g.desc)}</p>
      <div class="stats-grid" id="gm-stats"></div>
      ${g.passes?.length ? `<div class="lb-wrap"><h3>${ICON.store} Gamepasses</h3><div class="passes" id="gm-passes"></div></div>` : ""}
      ${g.ugc && g.creatorUid === state.user?.uid ? `<a class="btn btn-ghost btn-sm" style="margin-top:14px" href="${g.kind ? "studio-file.html" : "studio.html"}?open=${encodeURIComponent(g.id)}">${ICON.create} Edit in Studio</a>` : ""}
      ${g.ugc && isOwnerAccount() ? `<div class="owner-tools">Owner tools: <button class="btn btn-sm mk-del" data-act="hidegame">Hide this game from ${esc(SITE.name)}</button></div>` : ""}
    </div></div>`);
  const q = query(ref(db, `scores/${g.scoreBoard || g.id}`), orderByChild("score"), g.lowerIsBetter ? limitToFirst(10) : limitToLast(10));
  state.lbUnsub = onValue(q, s => {
    const rows = [];
    s.forEach(c => { rows.push({ uid: c.key, ...c.val() }); });
    rows.sort((a, b) => g.lowerIsBetter ? a.score - b.score : b.score - a.score);
    state.lb = rows;
    updateGameModal();
  }, e => { dbProblem(e); const el = $("#gm-lb"); if (el) el.innerHTML = `<li class="empty-row">Leaderboard unavailable</li>`; });
  updateGameModal();
}

function updateGameModal() {
  if (state.modal?.type !== "game") return;
  const g = gameById(state.modal.id), m = metrics(g), mv = myVote(g.id);
  const pct = m.up + m.down ? (m.up * 100) / (m.up + m.down) : 50;
  $("#gm-votes").innerHTML = `
    <button class="vote up ${mv === true ? "on" : ""}" data-vote="1">${ICON.up}${fmtNum(m.up)}</button>
    <div class="vote-bar" title="${m.rating == null ? "No votes yet" : m.rating + "% liked"}"><i style="width:${pct}%"></i></div>
    <button class="vote down ${mv === false ? "on" : ""}" data-vote="0">${ICON.down}${fmtNum(m.down)}</button>`;
  $("#gm-stats").innerHTML = [
    [fmtNum(m.playing), "Playing"], [fmtNum(m.visits), "Visits"],
    [m.rating == null ? "--" : m.rating + "%", "Rating"], [esc(g.genre), "Genre"],
  ].map(([b, s]) => `<div class="stat"><b>${b}</b><span>${s}</span></div>`).join("");
  const pe = $("#gm-passes");
  if (pe) pe.innerHTML = g.passes.map(p => passRow(g, p)).join("");
  $("#gm-lb").innerHTML = state.lb.length ? state.lb.map((r, i) =>
    `<li class="${r.uid === state.user?.uid ? "me" : ""}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="sc">${g.fmt(r.score)}</span></li>`).join("")
    : `<li class="empty-row">No scores yet. Be the first!</li>`;
}

function isOwnerAccount() {
  return !!state.user && !state.user.isAnonymous && SITE.owners.includes(String(String(state.user.email || "").split("@")[0] || state.profile?.handle || "").toLowerCase());
}

function passRow(g, p) {
  const own = ownsPass(state.profile, g.id, p.id);
  return `<div class="pass"><div class="pass-ic" style="background:${p.color}">${p.icon}</div>
    <div class="pass-info"><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></div>
    ${own ? `<span class="pass-owned">Owned</span>` : `<button class="btn btn-sm pass-buy" data-pass="${g.id}/${p.id}">${ICON.brick} ${fmtNum(p.price)}</button>`}</div>`;
}

function openAuth(mode = "login", note = "") {
  closeModal();
  state.modal = { type: "auth", mode };
  const titles = { login: "Log in", signup: "Create an account", upgrade: "Save your account" };
  const subs = {
    login: note || `Welcome back to ${SITE.name}.`,
    signup: "Free, no email needed.",
    upgrade: `Pick a username and password. You keep everything you've earned, plus 100 ${SITE.currency}.`,
  };
  showModal(`<h2 style="font-size:24px;font-weight:900;margin-bottom:4px">${titles[mode]}</h2>
    <p class="muted" style="font-weight:700;margin-bottom:18px">${esc(subs[mode])}</p>
    <form id="auth-form">
      <label class="field"><span>Username</span><input name="u" maxlength="20" autocomplete="username" required></label>
      <label class="field"><span>Password</span><input name="p" type="password" minlength="6" autocomplete="${mode === "login" ? "current-password" : "new-password"}" required></label>
      <div class="err" id="auth-err"></div>
      <button class="btn ${mode === "login" ? "btn-primary" : "btn-green"} btn-block" type="submit">${mode === "login" ? "Log In" : mode === "signup" ? "Sign Up" : "Save Account"}</button>
    </form>
    ${mode !== "upgrade" ? `<div class="or">or</div><button class="btn btn-ghost btn-block" data-act="guest">Play as Guest</button>
    <button class="btn btn-ghost btn-block" data-act="offline" title="No account and no Firebase connection. Your progress stays on this device.">🔌 Play offline</button>
    <p class="small-print">${mode === "login" ? `New here? <a href="#" class="link" data-act="signup">Create an account</a>` : `Have an account? <a href="#" class="link" data-act="login">Log in</a>`}</p>` : ""}
    <p class="small-print">Your username is how you log in (if you changed it, use your new one), so write down your password. It can't be reset.</p>`, true);
  setTimeout(() => $("#auth-form input")?.focus(), 30);
  $("#auth-form").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button");
    btn.disabled = true; $("#auth-err").textContent = "";
    try {
      if (mode === "login") await logIn(f.u.value, f.p.value);
      else if (mode === "signup") await signUp(f.u.value, f.p.value);
      else { await upgradeGuest(f.u.value, f.p.value); toast(`${ICON.brick} Account saved! +100 ${SITE.currency}`, "gold"); closeModal(); }
    } catch (err) { $("#auth-err").textContent = friendlyError(err); btn.disabled = false; }
  });
}

// ⚙️ Account settings: display name (any time), username (once a week), password (any time, needs your current one).
function openAccount() {
  if (!state.user) return openAuth("login");
  closeModal();
  state.modal = { type: "account" };
  const p = state.profile, guest = state.user.isAnonymous || p.guest;
  const sec = (title, sub, body) => `<div class="acct-sec"><h3>${title}</h3><p class="muted">${sub}</p>${body}<div class="err" data-err></div></div>`;
  showModal(`<h2 style="font-size:24px;font-weight:900;margin-bottom:14px">${ICON.gear} Account settings</h2>
    ${sec("Display name", "What everyone sees, in games, chat and leaderboards. Change it whenever you like. Leave it empty to show your username.",
      `<form data-form="display" class="acct-row"><input name="v" maxlength="20" placeholder="${esc(p.handle || p.username)}" value="${esc(p.displayName || "")}"><button class="btn btn-primary" type="submit">Save</button></form>`)}
    ${guest ? `<div class="acct-sec"><h3>Username & password</h3><p class="muted">You're a guest. <a href="#" class="link" data-act="upgrade">Save your account</a> to pick a username and password.</p></div>` : `
    ${sec("Username", `Your @name, and what you log in with. You can change it <b>once a week</b>. <span data-next></span>`,
      `<form data-form="username" class="acct-row"><span class="at">@</span><input name="v" maxlength="20" value="${esc(p.handle || "")}" autocomplete="off"><button class="btn btn-primary" type="submit">Change</button></form>`)}
    ${sec("Password", "You'll need your current password. There's no way to reset it, so remember the new one!",
      `<form data-form="password"><input name="cur" type="password" placeholder="Current password" autocomplete="current-password" required>
       <input name="nw" type="password" placeholder="New password (6+ characters)" minlength="6" autocomplete="new-password" required>
       <input name="nw2" type="password" placeholder="New password again" minlength="6" autocomplete="new-password" required>
       <button class="btn btn-primary" type="submit">Change password</button></form>`)}`}`, true);
  const box = $("#modal");
  if (!guest) nextNameChange().then(ms => {
    const el = box.querySelector("[data-next]"); if (!el) return;
    el.innerHTML = ms > 0 ? `Next change: <b>${new Date(Date.now() + ms).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}</b>.` : `<b>You can change it now.</b>`;
  }).catch(() => {});
  box.querySelectorAll("[data-form]").forEach(f => f.addEventListener("submit", async e => {
    e.preventDefault();
    const btn = f.querySelector("button"), err = f.closest(".acct-sec").querySelector("[data-err]");
    btn.disabled = true; err.textContent = "";
    try {
      if (f.dataset.form === "display") { await setDisplayName(f.v.value); toast(f.v.value.trim() ? `Display name saved: ${esc(f.v.value.trim())}` : "Display name removed"); }
      if (f.dataset.form === "username") { await changeUsername(f.v.value); toast(`Your username is now @${esc(f.v.value.trim())}. Log in with it from now on!`); closeModal(); return; }
      if (f.dataset.form === "password") {
        if (f.nw.value !== f.nw2.value) throw new Error("The two new passwords don't match.");
        await changePassword(f.cur.value, f.nw.value);
        f.reset(); toast("Password changed!");
      }
    } catch (ex) {
      const c = String(ex?.code || "");
      err.textContent = /wrong-password|invalid-credential/.test(c) ? "Your current password is wrong." : /too-many-requests/.test(c) ? "Too many tries. Wait a bit and try again." : ex?.code ? friendlyError(ex) : ex.message;
    }
    btn.disabled = false;
  }));
}

function openAvatar() {
  if (!state.user) return openAuth("login");
  closeModal();
  const draft = fixA(state.profile.avatar);
  // exact copies of someone else's items can't be worn by the person who copied them
  for (const k of Object.keys(ITEM_TYPES)) if (draft[k] && wearBlocked(draft[k].id)) delete draft[k];
  let part = "torso";
  state.modal = { type: "avatar" };
  const parts = [["head", "Head"], ["torso", "Torso"], ["arms", "Arms"], ["legs", "Legs"],
    ...Object.entries(ITEM_TYPES).filter(([, v]) => !v.gear).map(([k, v]) => [k, v.plural]), ["bundle", "Outfits"]];   // (accessories: in the Avatar editor's 3D Gear)
  const draw = () => {
    let picker;
    if (ITEM_TYPES[part] || part === "bundle") {
      const owned = ownedOfType(part);
      const tiles = owned.map(it => {
        const sel = part !== "bundle" && draft[part]?.id === it.id, blocked = wearBlocked(it.id);
        return `<button class="inv-tile ${sel ? "sel" : ""} ${blocked ? "blocked" : ""}" data-inv="${esc(it.id)}" title="${blocked ? "Exact copy of someone else's item: edit or delete it in the Marketplace" : esc(it.name)}">${previewSVG(it)}<span>${blocked ? "Copy!" : esc(it.name)}</span></button>`;
      }).join("");
      picker = `<div class="inv-grid">
        ${part !== "bundle" ? `<button class="inv-tile none ${!draft[part] ? "sel" : ""}" data-inv="">${ICON.close}<span>None</span></button>` : ""}
        ${tiles}
        <button class="inv-tile shop" data-act="tomarket">${ICON.store}<span>Get more</span></button></div>
        ${!owned.length ? `<p class="mk-note">You don't own any ${part === "bundle" ? "outfits" : ITEM_TYPES[part].plural.toLowerCase()} yet. Find some in the Marketplace, or make your own!</p>` : ""}`;
    } else {
      const custom = !PALETTE.includes(draft[part]);
      picker = `<div class="swatches">${PALETTE.map(c => `<button class="sw ${draft[part] === c ? "sel" : ""}" style="background:${c}" data-color="${c}" aria-label="${c}"></button>`).join("")}
        <button class="sw sw-wheel ${custom ? "sel" : ""}" data-av-wheel title="Color wheel: any color" ${custom ? `style="box-shadow:inset 0 0 0 7px ${draft[part]}"` : ""}></button></div>
        <p class="mk-note">Want to paint pants, patterns or invisible bits? Make a <b>Body Paint</b> in the Marketplace.</p>`;
    }
    showModal(`<h2 style="font-size:24px;font-weight:900;margin-bottom:16px">Avatar</h2>
      <div class="avatar-editor">
        <div class="av-preview">${avatarSVG(draft, "full")}</div>
        <div>
          <div class="part-tabs">${parts.map(([k, l]) => `<button class="tab ${k === part ? "active" : ""}" data-part="${k}">${l}</button>`).join("")}</div>
          ${picker}
          <div class="editor-actions">
            <button class="btn btn-ghost" data-av="random">Random colors</button>
            <button class="btn btn-ghost" data-av="skin">Match arms to head</button>
            <button class="btn btn-primary" data-av="save" style="margin-left:auto">Save</button>
          </div>
        </div>
      </div>`);
    const m = $("#modal");
    m.querySelectorAll("[data-part]").forEach(b => (b.onclick = () => { part = b.dataset.part; draw(); }));
    m.querySelectorAll("[data-color]").forEach(b => (b.onclick = () => { draft[part] = b.dataset.color; draw(); }));
    const wheel = m.querySelector("[data-av-wheel]");
    if (wheel) wheel.onclick = () => openColorWheel(wheel, draft[part], c => {
      draft[part] = c;
      m.querySelector(".av-preview").innerHTML = avatarSVG(draft, "full");
      wheel.style.boxShadow = `inset 0 0 0 7px ${c}`;
    }, () => { if (state.modal?.type === "avatar") draw(); });
    m.querySelectorAll("[data-inv]").forEach(b => (b.onclick = () => {
      const id = b.dataset.inv, it = M.items[id];
      if (id && wearBlocked(id)) return toast("That's an exact copy of someone else's item. Edit it or delete it in the Marketplace first.", "err");
      if (!id) delete draft[part];
      else if (it?.type === "bundle") {
        const look = fixA(it.look);
        for (const k of ["head", "torso", "arms", "legs"]) draft[k] = look[k];
        for (const k of Object.keys(ITEM_TYPES)) { if (look[k] && M.inv[look[k].id] && !wearBlocked(look[k].id)) draft[k] = look[k]; else delete draft[k]; }
      } else if (it) { const eq = equipData(it); if (eq) draft[part] = eq; }
      draw();
    }));
    m.querySelector('[data-av="random"]').onclick = () => { Object.assign(draft, randomAvatar()); draw(); };
    m.querySelector('[data-av="skin"]').onclick = () => { draft.arms = draft.head; draw(); };
    m.querySelector('[data-av="save"]').onclick = async () => {
      await saveAvatar(draft);
      toast("Avatar saved!");
      closeModal();
    };
  };
  draw();
}

async function vote(up) {
  if (!state.user) return openAuth("login", "Log in to vote.");
  const id = state.view.startsWith("game/") ? decodeURIComponent(state.view.slice(5)) : state.modal?.id;
  if (!id) return;
  const r = ref(db, `stats/${id}/votes/${state.user.uid}`);
  try { if (myVote(id) === up) await remove(r); else await set(r, up); }
  catch (e) { dbProblem(e); }
}

// ---------- events ----------
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-act],[data-game],[data-play],[data-nav],[data-soon],[data-tab],[data-vote],[data-pass],[data-person],[data-join],[data-evclaim],[data-wlclaim],[data-wlskip],[data-wl],[data-ftab],[data-addfriend],[data-accept],[data-decline],[data-unfriend],[data-gptab],[data-fav],[data-gpshare],[data-pscreate],[data-psedit],[data-pssave],[data-psdel],[data-pscopy]");
  if (!t) {
    if (!e.target.closest("#me-menu")) $("#me-menu").classList.remove("open");
    return;
  }
  if (t.tagName === "A" && t.dataset.act) e.preventDefault();
  if (!t.closest("#me-menu") && t.dataset.act !== "menu") $("#me-menu").classList.remove("open");
  const d = t.dataset;

  if (d.wl) { markWelcomeSeen(state.user); closeModal(); }   // (a button inside the welcome pop-up: close it, then do what it says)
  if (d.act === "bgcustom") return openBackgroundPicker({ showModal });
  if (d.game) { location.hash = "game/" + encodeURIComponent(d.game); return; }
  if (await gamePageClick(t)) return;
  if (d.play) {
    if (!state.user) return openAuth("login", "Log in to play.");
    if (OFFLINE && gameById(d.play)?.online) return toast(`${esc(gameById(d.play).title)} needs other players, so it's switched off in offline mode.`, "err");
    location.href = gameById(d.play).url;
    return;
  }
  if (d.vote) return vote(d.vote === "1");
  if (d.person) return openPerson(d.person);
  if (d.join) { const g = gameById(d.join); if (g) location.href = d.ps ? withServer(g.url, d.ps) : g.url; return; }
  if (d.evclaim) { t.disabled = true; await claimEventGift(state.user, state.profile, activeEvent()); refresh(); return; }
  if (d.wlclaim) { t.disabled = true; await claimWelcome(state.user, state.profile); markWelcomeSeen(state.user); closeModal(); return; }
  if (d.wlskip) { markWelcomeSeen(state.user); closeModal(); return; }
  if (d.ftab) { state.friendTab = d.ftab; state.findDone = null; return render(); }
  if (d.addfriend) {
    t.disabled = true; await sendRequest(d.addfriend, d.name);
    if (state.modal?.type === "person") { state.modal.sent = true; updatePersonModal(); }
    if (state.findDone) { const i = state.findDone.people.findIndex(p => p.uid === d.addfriend); if (i >= 0) state.findDone.sent[i] = true; }
    t.textContent = "Requested"; return;
  }
  if (d.accept) { await accept(d.accept); return; }
  if (d.decline) { await decline(d.decline); return; }
  if (d.unfriend) { await unfriend(d.unfriend); closeModal(); return; }
  if (d.pass) {
    if (!state.user) return openAuth("login", "Log in to buy gamepasses.");
    const [gid, pid] = d.pass.split("/"), g = gameById(gid), p = g?.passes?.find(x => x.id === pid);
    if (!p) return;
    t.disabled = true;
    try { await buyPass(state.user, state.profile, g, p); } catch (err) { toast(esc(err.message), "err"); }
    t.disabled = false;
    return;
  }
  if (d.nav) { location.hash = d.nav; return; }
  if (d.soon) return toast(`${esc(d.soon)} is coming soon!`);
  if (d.tab) { state.chartTab = d.tab; return render(); }

  switch (d.act) {
    case "close": return closeModal();
    case "hidegame": {
      if (!confirm("Hide this game from everyone? (You can undo it in the Firebase console.)")) return;
      try { await update(ref(db, `ugc/games/${d.gid || state.modal.id}`), { hidden: true }); closeModal(); toast("Game hidden."); location.hash = "home"; } catch (err) { dbProblem(err); }
      return;
    }
    case "tomarket": closeModal(); location.hash = "market"; return;
    case "login": return openAuth("login");
    case "signup": return openAuth("signup");
    case "upgrade": return openAuth("upgrade");
    case "account": $("#me-menu").classList.remove("open"); return openAccount();
    case "ai": $("#me-menu").classList.remove("open"); return openBuddySettings(state.user?.uid);
    case "promote": return openPromote({ state, showModal, closeModal, openAuth, gameById, myGames: () => allGames().filter(g => g.ugc && g.creatorUid === state.user?.uid) });
    case "news": e?.preventDefault?.(); $("#me-menu")?.classList.remove("open"); return openChangelog(UPDATES, "Update log");
    case "claim": return openClaim(state, showModal, closeModal);
    case "suggest": return openSuggest(state, showModal, closeModal);
    case "avatar": $("#me-menu").classList.remove("open"); closeModal(); location.hash = "avatar"; return;
    case "menu": return $("#me-menu").classList.toggle("open");
    case "offline": {
      if (state.user && !OFFLINE) {   // signed in: copy your Bricks, saves, avatar and projects to this device first (sent back when you sign in again)
        t.disabled = true; toast("Copying your progress to this device…");
        try { await pullForOffline({ db, ref, get }, state.user, loginNameOf(state.user)); }
        catch (err) { console.warn(err); t.disabled = false; return toast("Couldn't copy your progress. Check your connection and try again.", "err"); }
      }
      return setOffline(true);
    }
    case "online": return setOffline(false);
    case "guest":
      t.disabled = true;
      try { await playAsGuest(); closeModal(); }
      catch (err) { toast(esc(friendlyError(err)), "err"); }
      t.disabled = false;
      return;
    case "logout":
      $("#me-menu").classList.remove("open");
      await logOut();
      location.hash = "home";
      return;
  }
});

$("#modal-back").addEventListener("mousedown", e => { if (e.target.id === "modal-back") closeModal(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") { closeModal(); $("#me-menu").classList.remove("open"); } });
$("#hamburger").addEventListener("click", () => document.body.classList.toggle("side-open"));
$("#search").addEventListener("input", e => { state.search = e.target.value.trim().toLowerCase(); render(); });
window.addEventListener("hashchange", () => {
  closeModal();
  if (!location.hash.startsWith("#game/")) leaveGamePage();
  if (location.hash !== "#avatar") leaveAvatarPage();
  state.view = location.hash.slice(1) || "home";
  state.search = ""; $("#search").value = "";
  document.body.classList.remove("side-open");
  renderSidebar(); render(); window.scrollTo(0, 0);
});

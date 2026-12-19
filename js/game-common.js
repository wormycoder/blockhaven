// Shared code for every game page: top bar, login check, presence, visits,
// leaderboards and rewards. A game calls startGame("id", ready => { ... }).
import "./typing-guard.js";   // ⌨️ typing in a text box never triggers game keys (see that file)
import {
  db, ref, get, set, update, onValue, runTransaction, query, orderByChild, limitToFirst, limitToLast,
  watchUser, startPresence, addBricks, dbProblem, GHOST,
} from "./firebase.js";
import { OFFLINE } from "./offline-flag.js";
import { GAMES } from "./catalog.js";
import { SITE, ICON, esc, fmtNum, toast } from "./ui.js";
import { buyPass, ownsPass, watchEarnings, spendBricks as econSpend } from "./economy.js";
import { allowInvisible } from "./assets.js";
import { mountInGame, updateProfile } from "./ingame.js";
import { PS, canJoinServer } from "./servers.js";
import { initAdmin, registerHacks, handleControl } from "./admin.js";
import { initDMs } from "./dms.js";
import { initVoice } from "./voice.js";
import { addSettingsSection, setMenuInfo, closeMenu } from "./game-settings.js";
import { initUpdates } from "./updates.js";
import { maybeTutorial, showTutorial, tutorialFor } from "./tutorial.js";
import { initAnnouncements } from "./announce.js";   // 📢 the owner's announcements
import { loadOwner } from "./owner.js";               // 🛠 the owner's small "dev" tag
import { mountHealthBar } from "./healthbar.js";
import { initBuddy } from "./rl-buddy.js";   // 🤖 the learning buddy (rl-buddy.js)
export { setHealth, damage, heal } from "./healthbar.js";

export { toast, ICON, esc, fmtNum, SITE };
export const G = { game: null, user: null, profile: null };

export function startGame(gameOrId, onReady) {
  window.__bhReady = true;   // (the game's code loaded fine; tells rescue.js not to offer a fix)
  const game = (G.game = typeof gameOrId === "string" ? GAMES.find(g => g.id === gameOrId) : gameOrId);
  const gameId = game.id;
  if (OFFLINE && game.online) {   // 🔌 a game that needs other players: nothing to do in offline mode
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:#0e1118;color:#e8ecf5;font-family:system-ui,sans-serif;text-align:center;padding:24px";
    box.innerHTML = `<div><div style="font-size:54px">🔌</div><h1 style="margin:8px 0">${esc(game.title)} needs the internet</h1><p style="opacity:.8;max-width:420px">It's a game for several players, so it's switched off in offline mode.</p><a href="../index.html" style="display:inline-block;margin-top:14px;background:#4f7cff;color:#fff;font-weight:800;padding:12px 22px;border-radius:12px;text-decoration:none">Back to Blockhaven</a></div>`;
    (document.body || document.documentElement).appendChild(box);
    throw new Error(`${game.title} is switched off in offline mode`);   // (stops the rest of the page's script, so nothing of the game starts)
  }
  // games can say no to invisible avatars (catalog entry invis: false), like Blitz Arena
  allowInvisible(game.invis !== false);
  document.title = `${game.title} | ${SITE.name}`;
  const bar = document.getElementById("gamebar");
  bar.className = "gamebar";
  bar.innerHTML = `<button class="gb-menu" id="gb-menu" type="button" aria-label="Menu" title="Menu: people, settings and leaving"><svg viewBox="0 0 24 24" class="ic"><path fill="currentColor" d="M4 6h16v2.4H4zM4 10.8h16v2.4H4zM4 15.6h16V18H4z"/></svg></button>
    <div class="gb-title">${esc(game.title)}${PS ? ` <span class="gb-ps" title="You're in a private server">🔒 Private server</span>` : ""}</div>
    <div class="gb-right">${game.passes?.length ? `<button class="gb-store" id="gb-store">${ICON.store}<span>Store</span></button>` : ""}<span class="gb-players" title="Players in this game">${ICON.user}<b id="gb-count">1</b></span>
    <span class="bricks-pill" title="${SITE.currency}">${ICON.brick}<b id="gb-bricks">0</b></span></div>`;
  // ❤️ the default health bar (healthbar.js), in games where you play a character. Not in the casino, Draw Me,
  // the idle / tycoon menus, Blitz Arena matches (they have their own) or uploaded HTML / Scratch games.
  const NO_HEALTH = new Set(["casino", "draw", "orbit", "shred", "tax", "beat", "night", "spin", "boat"]);   // (boat has its own health bar)
  if (!game.kind && !NO_HEALTH.has(game.id) && !(game.id === "arena" && !/arena-lobby/.test(location.pathname))) mountHealthBar(bar);

  let started = false;
  watchUser((user, profile) => {
    if (!user) {
      const page = (location.pathname.split("/").pop() || "") + location.search;
      location.href = `../index.html?login=1&next=${encodeURIComponent("games/" + page)}`;
      return;
    }
    if (!profile && started) return; // a profile update that hasn't arrived yet
    G.profile = profile;
    updateProfile(profile);
    document.getElementById("gb-bricks").textContent = fmtNum(profile.bricks || 0);
    passListeners.forEach(cb => { try { cb(); } catch (e) { console.error(e); } });
    if (storeOpen) drawStore();
    if (started) return;
    started = true;
    G.user = user;
    if (PS) {
      // a private server: check this player is allowed in before anything starts
      canJoinServer(gameId, user.uid).then(r => {
        if (!r.ok) {
          const box = document.createElement("div");
          box.className = "loading-overlay"; box.style.cssText = "position:fixed;z-index:999;display:grid;place-items:center;text-align:center;padding:20px";
          box.innerHTML = `<div><h2 style="margin-bottom:8px">🔒 Can't join</h2><p style="font-weight:700;margin-bottom:16px">${esc(r.why)}</p><a class="btn btn-primary" href="../index.html#game/${encodeURIComponent(gameId)}">Back to the game page</a></div>`;
          document.body.appendChild(box);
          return;
        }
        begin(user, profile);
        setTimeout(() => update(ref(db, `online/${user.uid}`), { ps: PS }).catch(() => {}), 1500);   // so friends can see you're in a private server
      });
      return;
    }
    begin(user, profile);
  });
  function begin(user, profile) {
    window.__bhUid = user.uid;
    setMenuInfo({ gameId, title: game.title, desc: game.desc || "" });   // (what the Menu's People and Help tabs show)
    mountInGame(user, profile, gameId); // chat + emotes (ingame.js)
    if (!OFFLINE) initAdmin(user, profile, "#gamebar .gb-right");   // 👑 admin panel + ban screen (admin.js)   (offline mode has no admins, messages or announcements)
    registerHacks({ gameId: game.id, saveIO: { apply: data => applyAdminSave(data, null) } });   // (🧬 Game data in the admin panel)
    listenAdminCmds();   // 🎯 an admin bringing / freezing / kicking you, or changing your stuff in this game
    if (!OFFLINE) {
      initDMs(user, profile, "#gamebar .gb-right");     // ✉️ messages with friends, with pop-ups mid-game (dms.js)
      initAnnouncements(true);
      loadOwner();
    }
    // 🤖 the learning buddy (rl-buddy.js): shows up by itself in games built on the shared 3D engine
    if (!game.kind && !GHOST) initBuddy(user, profile, "#gamebar .gb-right", { id: gameId, title: game.title });
    initVoice(user, profile, "#gamebar .gb-right");   // 🎙️ voice chat with the people in your server, and friends' calls (voice.js)
    initUpdates(user, profile, false);                // 📰 a small "update out, reload" banner if Blockhaven updates mid-game
    if (SAVE_GAMES_CHECK && !GHOST) claimSession(user.uid, gameId);   // (👻 spectating isn't really playing)
    startPresence(user, profile, gameId);
    watchEarnings(user, profile);
    runTransaction(ref(db, `stats/${gameId}/visits`), v => (v || 0) + 1).catch(dbProblem);
    update(ref(db, `users/${user.uid}/recent`), { [gameId]: Date.now() }).catch(() => {});
    onValue(ref(db, `playing/${gameId}`), s => {
      document.getElementById("gb-count").textContent = Math.max(1, s.size);
    }, () => {});
    try { onReady(G); } catch (e) { console.error(e); }
    // 📘 a walkthrough the first time you play this game (tutorial.js), and a button to see it again
    const ugc = /play\.html$/.test(location.pathname) && !game.kind;   // (uploaded HTML / Scratch games have their own controls: no walkthrough)
    if (!GHOST) maybeTutorial(gameId, profile, { isUgc: ugc });
    if (tutorialFor(gameId, ugc)) setMenuInfo({ tutorial: () => { closeMenu(); showTutorial(gameId, tutorialFor(gameId, ugc)); } });   // (the Menu's Help tab has a button for it)
    // opened from Studio's "🧊 Blockbench" button: export the world once it's built
    if (new URLSearchParams(location.search).get("bbexport") === "1") setTimeout(exportToBlockbench, 6000);
    if (/"three"/.test(document.querySelector('script[type="importmap"]')?.textContent || "")) addSettingsSection("bbexport", 90, "🧊 Blockbench", el => {   // (3D games only)
      el.innerHTML = `<p style="margin:0 0 6px;font-size:12px;opacity:.8">Save this game's 3D world as a model you can open and edit in Blockbench.</p><button class="btn btn-sm" type="button">🧊 Export to Blockbench</button>`;
      el.querySelector("button").onclick = exportToBlockbench;
    });
  }
  document.getElementById("gb-store")?.addEventListener("click", openStore);
}

// ---------- gamepasses ----------
const passListeners = [];
/** True if the player owns this game's pass. */
export const hasPass = id => !!(G.game && G.profile) && ownsPass(G.profile, G.game.id, id);
/** Runs cb now and whenever the player's passes (or profile) change. */
export function onPasses(cb) { passListeners.push(cb); if (G.profile) cb(); }

let storeOpen = false, storeEl = null;
function openStore() {
  storeOpen = true;
  if (!storeEl) {
    storeEl = document.createElement("div");
    storeEl.className = "overlay store-overlay";
    storeEl.addEventListener("click", async e => {
      if (e.target === storeEl || e.target.closest("[data-close]")) { storeOpen = false; storeEl.hidden = true; return; }
      const b = e.target.closest("[data-buy]");
      if (!b) return;
      const p = G.game.passes.find(x => x.id === b.dataset.buy);
      b.disabled = true;
      try { await buyPass(G.user, G.profile, G.game, p); } catch (err) { toast(esc(err.message), "err"); b.disabled = false; }
    });
    (document.querySelector(".gstage") || document.body).appendChild(storeEl);
  }
  storeEl.hidden = false;
  drawStore();
}
function drawStore() {
  if (!storeEl || !G.game) return;
  storeEl.innerHTML = `<div class="box store-box"><button class="modal-x" data-close aria-label="Close">${ICON.close}</button>
    <h2>Store</h2><p>Passes work right away and last forever.</p>
    <div class="passes">${G.game.passes.map(p => `<div class="pass"><div class="pass-ic" style="background:${p.color}">${p.icon}</div>
      <div class="pass-info"><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></div>
      ${hasPass(p.id) ? `<span class="pass-owned">Owned</span>` : `<button class="btn btn-sm pass-buy" data-buy="${p.id}">${ICON.brick} ${fmtNum(p.price)}</button>`}</div>`).join("")}</div>
    <p class="small-print">You have ${fmtNum(G.profile?.bricks || 0)} ${SITE.currency}.</p></div>`;
}

/** Saves a score if it beats the player's best. Returns { better, prev }. */
export async function submitScore(score) {
  if (!G.user) return { better: false, prev: null };
  const r = ref(db, `scores/${G.game.scoreBoard || G.game.id}/${G.user.uid}`);
  try {
    const prev = (await get(r)).val();
    const better = !prev || (G.game.lowerIsBetter ? score < prev.score : score > prev.score);
    if (better) await set(r, { name: G.profile.username, score, t: Date.now() });
    dispatchEvent(new CustomEvent("bh:event", { detail: { type: "score", score, better } }));
    return { better, prev: prev ? prev.score : null };
  } catch (e) {
    dbProblem(e);
    return { better: false, prev: null };
  }
}

/**
 * 🎮 Admin commands for this game: an admin changed your stuff (cash, pets...) from their admin panel.
 * Commands wait in adminCmds/{your uid} until your game is open; each one is done once, then deleted.
 * handler({ op, m, v, by }) does the change.
 */
export function onAdminCmd(handler) {
  gameCmdHandler = handler;
  for (const c of waitingCmds.splice(0)) runGameCmd(c);   // (ones that arrived before the game was ready)
}
let gameCmdHandler = null, listening = false;
const waitingCmds = [];
function runGameCmd(c) { try { gameCmdHandler(c); } catch (e) { console.warn("admin command failed", e); } }
async function listenAdminCmds() {
  if (listening || !G.user) return; listening = true;
  const { onChildAdded, remove } = await import("./firebase.js");
  onChildAdded(ref(db, `adminCmds/${G.user.uid}`), s => {
    const c = s.val();
    if (!c || c.g !== G.game?.id) return;   // (a command for another game waits for that game)
    remove(s.ref).catch(() => {});
    if (c.op === "~save") { try { applyAdminSave(JSON.parse(c.v), String(c.by || "An admin").slice(0, 30)); } catch (e) { console.warn("bad save from admin", e); } return; }
    if (String(c.op).startsWith("_")) return handleControl(c);   // bring / freeze / launch / kick / message (admin.js)
    if (gameCmdHandler) runGameCmd(c); else waitingCmds.push(c);
  });
}

// ---------- 🧊 Export to Blockbench ----------
/** Saves this game's 3D world as a Blockbench model. Engine games export their parts; other 3D games
 *  (like Blitz Arena) export whatever three.js draws next. 2D games have nothing to export. */
export async function exportToBlockbench() {
  let bb;
  try { bb = await import("./bbexport.js"); } catch { toast("This game isn't 3D, so there's nothing to export.", "err"); return; }
  const name = G.game?.title || document.title.split("|")[0].trim() || "Blockhaven";
  let res = null;
  const w = window.__bhWorld;
  if (w?.parts?.length) res = bb.partsToBB(w.parts.filter(p => p && !p.gone), name);
  else {
    // watch what three.js draws for half a second (every scene says "about to be drawn" with onBeforeRender),
    // and export the biggest scene: the world, not the gun in your hands
    const THREE = await import("three");
    const P = THREE.Scene.prototype, orig = P.onBeforeRender, seen = new Set();
    P.onBeforeRender = function (...a) { seen.add(this); return orig.apply(this, a); };
    await new Promise(r => setTimeout(r, 600));
    P.onBeforeRender = orig;
    let scene = null, most = -1;
    for (const sc of seen) { let n = 0; sc.traverse(() => n++); if (n > most) { most = n; scene = sc; } }
    if (!scene) { toast("This game isn't 3D, so there's nothing to export.", "err"); return; }
    res = bb.objectToBB(scene, name);
  }
  if (!res?.count) { toast("Nothing to export here yet.", "err"); return; }
  const file = bb.downloadBB(res, name);
  toast(`🧊 Saved ${esc(file)} (${res.count} shapes${res.cut ? ", the rest were too many" : ""}). Open it in Blockbench with File → Open Model.`, "gold");
}

/** Spend Bricks inside this game (split between the creator and the site as set in 💰 Payouts). Resolves to the new balance. */
export async function spendBricks(n, what) {
  const left = await econSpend(G.user, G.profile, G.game, n, what);
  const el = document.getElementById("gb-bricks"); if (el) el.textContent = fmtNum(left);
  return left;
}
export function reward(n, why = "") {
  n = Math.floor(n);
  if (!G.user || n <= 0) return;
  addBricks(G.user.uid, n).catch(dbProblem);
  toast(`${ICON.brick} +${n} ${SITE.currency}${why ? " · " + esc(why) : ""}`, "gold");
  dispatchEvent(new CustomEvent("bh:event", { detail: { type: "reward", n } }));
}

/** Live top-10 leaderboard rendered into el. */
export function mountLeaderboard(el, title) {
  const g = G.game;
  const q = query(ref(db, `scores/${g.scoreBoard || g.id}`), orderByChild("score"), g.lowerIsBetter ? limitToFirst(10) : limitToLast(10));
  const head = `<h3>${ICON.trophy} ${esc(title || g.scoreLabel)}</h3>`;
  el.innerHTML = head + `<ol class="lb"><li class="empty-row">Loading…</li></ol>`;
  onValue(q, s => {
    const rows = [];
    s.forEach(c => { rows.push({ uid: c.key, ...c.val() }); });
    rows.sort((a, b) => g.lowerIsBetter ? a.score - b.score : b.score - a.score);
    el.innerHTML = head + `<ol class="lb">${rows.map((r, i) =>
      `<li class="${r.uid === G.user?.uid ? "me" : ""}"><span class="rk">${i + 1}</span><span class="nm">${esc(r.name)}</span><span class="sc">${g.fmt(r.score)}</span></li>`).join("")
      || `<li class="empty-row">No scores yet. Be the first!</li>`}</ol>`;
  }, () => { el.innerHTML = head + `<p class="muted">Leaderboard unavailable</p>`; });
}

// ---------- one copy of a game at a time ----------
// If the same game is open in two tabs (or on a phone and a computer), both keep auto-saving and the
// older one can overwrite the newer save. That's how someone could rebirth and then "keep" their money:
// the other tab saved its old cash over the rebirth. Now each open game writes a random id to
// users/{uid}/sessions/{gameId}; when another copy opens, this one stops saving and says so.
const SAVE_GAMES_CHECK = true;
// 🧬 an admin changed this game's save (yours from your own admin panel, or someone sent you one): stop the game
// saving from memory (it would write the old values back), save the new data, and reload so the game loads it.
let adminLock = false;
function applyAdminSave(data, by) {
  if (!G.user || !G.game || !data || typeof data !== "object") return;
  adminLock = true;
  let clean;
  try { clean = JSON.parse(JSON.stringify(data, (k, v) => (typeof v === "number" && !Number.isFinite(v) ? (v > 0 ? 1e300 : 0) : v))); } catch { adminLock = false; return; }
  set(ref(db, `users/${G.user.uid}/saves/${G.game.id}`), clean)
    .then(() => { toast(by ? `👑 ${esc(by)} changed your game data. Reloading…` : "🧬 Saved. Reloading…", "gold"); setTimeout(() => location.reload(), 1500); })
    .catch(e => { adminLock = false; dbProblem(e); toast("Couldn't save the new game data.", "err"); });
}
const SID = Math.random().toString(36).slice(2, 10);
let saveLocked = false;
function claimSession(uid, gameId) {
  const r = ref(db, `users/${uid}/sessions/${gameId}`);
  set(r, SID).catch(() => {});
  onValue(r, s => { const v = s.val(); if (v && v !== SID && !saveLocked) lockSaves(); }, () => {});
}
function lockSaves() {
  saveLocked = true;
  const box = document.createElement("div");
  box.className = "loading-overlay";
  box.style.cssText = "position:fixed;inset:0;z-index:999;display:grid;place-items:center;text-align:center;padding:20px;background:rgba(5,6,10,.86)";
  box.innerHTML = `<div style="max-width:440px"><h2 style="margin-bottom:8px">⏸️ Open somewhere else</h2><p style="font-weight:700;margin-bottom:16px">You opened this game in another tab or on another device. This copy is paused and won't save, so your progress doesn't get mixed up.</p><button class="btn btn-primary" id="gb-playhere">Play here instead</button></div>`;
  document.body.appendChild(box);
  box.querySelector("#gb-playhere").onclick = () => location.reload();
}

/** Time spent in a background tab. Browsers stop drawing frames when you switch tabs, which froze every
 *  game that earns money in its frame loop. fn(seconds) is called with the time the frames weren't running
 *  (a bit at a time while you're away, and the rest when you come back), so idle games keep earning. */
export function onBackgroundTime(fn, { max = 12 * 3600 } = {}) {
  let lastFrame = performance.now(), credited = Date.now();
  const credit = () => {
    const now = Date.now(), secs = (now - credited) / 1000;
    credited = now;
    if (secs > 0.25) { try { fn(Math.min(max, secs)); } catch (e) { console.error(e); } }
  };
  const tick = () => {
    const n = performance.now();
    if (n - lastFrame > 1500) credit(); else credited = Date.now();
    lastFrame = n;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  // background tabs still run timers (slowly, about once a minute), so earnings keep landing in the save
  setInterval(() => { if (performance.now() - lastFrame > 1500) credit(); }, 1000);
  document.addEventListener("visibilitychange", () => { if (document.hidden) credited = Date.now(); else credit(); });
}

/** Save/load per-game progress under users/{uid}/saves/{gameId}. */
export async function loadSave() {
  try { return (await get(ref(db, `users/${G.user.uid}/saves/${G.game.id}`))).val(); }
  catch (e) { dbProblem(e); return null; }
}
export function writeSave(data) {
  if (!G.user || saveLocked || adminLock) return Promise.resolve();
  // Firebase refuses the whole save if anything in it is undefined, NaN or Infinity (huge late-game numbers
  // can become Infinity), so clean those out first. Before, one bad number silently stopped all saving.
  let clean;
  try { clean = JSON.parse(JSON.stringify(data, (k, v) => (typeof v === "number" && !Number.isFinite(v) ? (v > 0 ? 1e300 : 0) : v))); }
  catch (e) { console.error(e); return Promise.resolve(); }
  try {
    return set(ref(db, `users/${G.user.uid}/saves/${G.game.id}`), clean).catch(e => { dbProblem(e); toast("Couldn't save your progress. Check your internet.", "err"); });
  } catch (e) { console.error(e); toast("Couldn't save your progress.", "err"); return Promise.resolve(); }
}

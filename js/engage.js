// 🎉 Things that make Blockhaven nicer to come back to (all on the home page):
//   1. a "Richest players" list (top 10 by Bricks)
//   2. seasonal events (a banner, falling snow, a free gift, and a few picked games)
//   3. a welcome for new players (3 games to try first, plus a small starter pack of Bricks)
// Friends playing now / invite a friend live in home.js and game-settings.js.
import { db, ref, get, update, increment, serverTimestamp, query, orderByChild, limitToLast } from "./firebase.js";
import { fixA, avatarSVG } from "./avatar.js";
import { SITE, esc, fmtNum, toast } from "./ui.js";
import { OFFLINE } from "./offline-flag.js";

// ============================================================ 1. richest players
let richAt = 0, richBusy = false;
/** Loads the top 10 players by Bricks (at most once a minute) into state.rich, then calls again(). */
export function ensureRichest(state, hidden, again) {
  if (OFFLINE) return;   // (offline mode: there are no other players)
  if (richBusy || Date.now() - richAt < 60000) return;
  richBusy = true;
  get(query(ref(db, "users"), orderByChild("bricks"), limitToLast(40))).then(snap => {
    const list = [];
    snap.forEach(c => { const v = c.val() || {}; if (!v.guest && +v.bricks > 0 && !hidden(c.key)) list.push({ uid: c.key, name: v.displayName || v.username || "Player", avatar: fixA(v.avatar), bricks: +v.bricks }); });
    state.rich = list.sort((a, b) => b.bricks - a.bricks).slice(0, 10);
    richAt = Date.now();
  }).catch(() => { state.rich = state.rich || []; richAt = Date.now() - 30000; }).finally(() => { richBusy = false; again(); });
}
export function richestHTML(rich, meUid) {
  if (!rich || !rich.length) return "";
  const medal = i => (i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : String(i + 1));
  return `<section class="shelf-wrap"><div class="section-head"><h2>💰 Richest players</h2></div>
    <ol class="rich">${rich.map((p, i) => `<li class="${p.uid === meUid ? "me" : ""}"><button data-person="${esc(p.uid)}">
      <span class="rk">${medal(i)}</span><span class="rav">${avatarSVG(p.avatar, "head")}</span><span class="rn">${esc(p.name)}</span><span class="rb">${fmtNum(p.bricks)} <small>${esc(SITE.currency)}</small></span></button></li>`).join("")}</ol></section>`;
}

// ============================================================ 2. seasonal events
// To add an event: copy one of these. Dates are local (start inclusive, end exclusive). games = ids picked for the event shelf.
export const EVENTS = [
  { id: "winter2026", name: "Winter Brick Fest", emoji: "❄️", start: "2026-12-17", end: "2027-01-06", theme: "winter", gift: 200,
    blurb: "Snow is falling on Blockhaven! Grab your free winter gift and try the picked games below.", games: ["boat", "goober", "arena", "obby"] },
];
export function activeEvent(now = Date.now()) {
  if (OFFLINE) return null;   // (offline mode: no events, no free gifts)
  return EVENTS.find(e => now >= new Date(e.start + "T00:00").getTime() && now < new Date(e.end + "T00:00").getTime()) || null;
}
const dayWord = ms => { const d = Math.ceil(ms / 864e5); return d <= 1 ? "ends today" : `${d} days left`; };
export function eventBanner(ev, profile) {
  if (!ev) return "";
  const left = dayWord(new Date(ev.end + "T00:00").getTime() - Date.now());
  const got = profile?.ev && profile.ev[ev.id];
  const btn = got ? `<span class="ev-got">🎁 Gift claimed</span>`
    : profile?.guest ? `<button class="btn btn-primary" data-act="upgrade">Save your account to claim ${ev.gift} ${esc(SITE.currency)}</button>`
    : `<button class="btn btn-primary" data-evclaim="${esc(ev.id)}">🎁 Claim ${ev.gift} ${esc(SITE.currency)}</button>`;
  return `<section class="ev-banner ${esc(ev.theme)}"><div class="ev-ic">${ev.emoji}</div><div class="ev-copy"><h2>${esc(ev.name)} <small>${left}</small></h2><p>${esc(ev.blurb)}</p></div><div class="ev-btn">${btn}</div></section>`;
}
export async function claimEventGift(user, profile, ev) {
  if (!user || !ev || profile?.guest) return false;
  if (profile?.ev && profile.ev[ev.id]) { toast("You already claimed this gift."); return false; }
  try {
    // the "already claimed" mark lives in claims/{uid}/{event}: the rules only let it be written once and never erased,
    // and it's written in the same update as the Bricks, so a second claim is refused as a whole. (The old mark in
    // users/{uid}/ev still counts for gifts claimed before this.)
    const [old, done] = await Promise.all([get(ref(db, `users/${user.uid}/ev/${ev.id}`)), get(ref(db, `claims/${user.uid}/${ev.id}`))]);
    if (old.val() || done.exists()) { toast("You already claimed this gift."); return false; }
    await update(ref(db), { [`users/${user.uid}/bricks`]: increment(ev.gift), [`users/${user.uid}/ev/${ev.id}`]: Date.now(), [`claims/${user.uid}/${ev.id}`]: serverTimestamp() });
    profile.ev = { ...(profile.ev || {}), [ev.id]: Date.now() };
    toast(`🎁 +${ev.gift} ${esc(SITE.currency)}! Happy ${esc(ev.name)}!`);
    return true;
  } catch (e) { toast("Couldn't claim it right now. Try again.", "err"); return false; }
}
// falling snow (a light canvas behind the page; off if the player prefers less motion)
let snowOn = false;
export function setSnow(on) {
  if (on === snowOn) return;
  snowOn = on;
  document.getElementById("snow")?.remove();
  if (!on || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas"); c.id = "snow"; document.body.appendChild(c);
  const g = c.getContext("2d"); let W = 0, H = 0, flakes = [];
  const size = () => { W = c.width = innerWidth; H = c.height = innerHeight; flakes = Array.from({ length: Math.min(120, Math.round(W / 14)) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.6, v: .4 + Math.random() * 1.1, p: Math.random() * 6 })); };
  size(); addEventListener("resize", size);
  let t = 0;
  (function tick() {
    if (!snowOn || !c.isConnected) return;
    t += .01; g.clearRect(0, 0, W, H); g.fillStyle = "rgba(255,255,255,.85)";
    for (const f of flakes) { f.y += f.v; f.x += Math.sin(t * 2 + f.p) * .4; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; } g.beginPath(); g.arc(f.x, f.y, f.r, 0, 6.3); g.fill(); }
    requestAnimationFrame(tick);
  })();
}

// ============================================================ 3. welcome (first minute)
export const WELCOME_GIFT = 150;
export const WELCOME_GAMES = ["boat", "goober", "arena"];
const seenKey = uid => `bh.welcome.${uid}`;
export function shouldWelcome(user, profile) {
  if (!user || !profile || profile.welcomed) return false;
  if (Date.now() - (+profile.joined || 0) > 7 * 864e5) return false;   // only for new accounts
  try { if (sessionStorage.getItem(seenKey(user.uid))) return false; } catch { /* private mode: show it */ }   // ("Maybe later" only hides it for this visit, so the starter pack is never lost)
  return true;
}
export function welcomeHTML(profile, gameById, g2card) {
  const games = WELCOME_GAMES.map(gameById).filter(Boolean);
  return `<div class="welcome"><h2>👋 Welcome to Blockhaven!</h2>
    <p>Here are three good games to start with. Tap one to play, and you can always come back here.</p>
    <div class="wl-games">${games.map(g => `<button class="wl-game" data-play="${esc(g.id)}" data-wl="1"><span class="wl-pic">${g.wide || g.thumb || ""}</span><b>${esc(g.title)}</b><small>${esc(g.genre || "")}</small></button>`).join("")}</div>
    ${profile.guest ? `<p class="wl-gift">Save your account to get a starter pack of ${WELCOME_GIFT} ${esc(SITE.currency)}.</p>` : `<button class="btn btn-primary wl-claim" data-wlclaim="1">🎁 Claim ${WELCOME_GIFT} starter ${esc(SITE.currency)}</button>`}
    <div class="wl-row"><button class="btn btn-ghost" data-nav="avatar" data-wl="1">🎨 Make my avatar</button><button class="btn btn-ghost" data-wlskip="1">Maybe later</button></div></div>`;
}
export async function claimWelcome(user, profile) {
  if (!user || profile.guest || profile.welcomed) return false;
  try {
    const [old, done] = await Promise.all([get(ref(db, `users/${user.uid}/welcomed`)), get(ref(db, `claims/${user.uid}/welcome`))]);
    const have = !!(old.val() || done.exists());
    if (!have) await update(ref(db), { [`users/${user.uid}/bricks`]: increment(WELCOME_GIFT), [`users/${user.uid}/welcomed`]: Date.now(), [`claims/${user.uid}/welcome`]: serverTimestamp() });
    profile.welcomed = Date.now();
    if (!have) toast(`🎁 +${WELCOME_GIFT} ${esc(SITE.currency)}! Have fun!`);
    return !have;
  } catch { toast("Couldn't claim it right now. Try again.", "err"); return false; }
}
export const markWelcomeSeen = user => { try { sessionStorage.setItem(seenKey(user.uid), "1"); } catch { /* ignore */ } };

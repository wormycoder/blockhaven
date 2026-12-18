// ✉️ Direct messages between friends: on the home page and inside every game.
//
// How it's stored (see database.rules.json):
//  - dms/{a_b}/{msgId} = { u: sender uid, m: text, t: time }   a_b = the two uids sorted A→Z and joined with "_".
//    Only those two people (and the site owner, to keep things safe) can read it, and you can only write to it if
//    you're friends. Two exceptions: the owner can message anyone (👑 Admin → 🟢 Online / 📜 Chat logs → ✉️), and
//    anyone the owner messaged can reply to the owner.
//  - dmInbox/{me}/{friend} = { n: their name, m: last message, t: time, c: how many unread }
//    Your friend bumps this when they message you. You listen to your own inbox, so you get a pop-up
//    (and a little sound) wherever you are on the site, even in the middle of a game.
import "./typing-guard.js";   // ⌨️ typing in a text box never triggers game keys (see that file)
import { db, ref, set, update, push, onValue, query, limitToLast, serverTimestamp, increment } from "./firebase.js";
import { GAMES } from "./catalog.js";
import { esc, toast } from "./ui.js";
import { initVoice, startCall } from "./voice.js";
import { loadOwner, isOwnerUid, isOwnerAccount, devTag, staffTag, staffLabel, isCoOwnerUid } from "./owner.js";

let me = null, myName = "Player", friends = {}, inbox = {}, online = {}, openWith = null, btn = null, panel = null, started = false;
let iAmOwner = false;
const extraNames = {};   // people who aren't your friends but you can still message (the owner, or anyone if you're the owner)
let offMsgs = null;
const onlineOffs = new Map();
const convId = (a, b) => [a, b].sort().join("_");
// who shows up in your Messages: your friends, plus (not friends) the owner if they messaged you, or, if you ARE the
// owner, anyone who messaged you and anyone you opened a chat with
const known = uid => !!friends[uid] || (!!inbox[uid] && (iAmOwner || isOwnerUid(uid))) || (iAmOwner && !!extraNames[uid]);
const nameOf = uid => friends[uid]?.name || inbox[uid]?.n || extraNames[uid] || "Player";
const tagOf = uid => staffTag(uid);
const unreadTotal = () => Object.entries(inbox).reduce((n, [uid, x]) => n + (known(uid) ? Math.max(0, +x.c || 0) : 0), 0);
const gameTitle = id => GAMES.find(g => g.id === id)?.title || "a game";

/** Start DMs for this user. place = where the ✉️ button goes (a selector or element); null = a floating button. */
export function initDMs(user, profile, place) {
  if (started || !user) return;
  started = true;
  me = user.uid; myName = profile?.username || "Player";
  iAmOwner = isOwnerAccount(user);
  loadOwner().then(() => { badge(); drawList(); });
  css();
  initVoice(user, profile, null);   // 📞 so friends can call you from here (voice.js)
  // the button (with a red unread count)
  btn = document.createElement("button");
  btn.className = "dm-btn"; btn.title = "Messages"; btn.innerHTML = `✉️<b class="dm-badge" hidden></b>`;
  btn.onclick = () => togglePanel();
  const host = typeof place === "string" ? document.querySelector(place) : place;
  if (host) host.prepend(btn); else { btn.classList.add("float"); document.body.appendChild(btn); }

  // my friends (and whether each one is online / in a game)
  onValue(ref(db, `friends/${me}`), s => {
    friends = s.val() || {};
    for (const [uid, off] of onlineOffs) if (!friends[uid]) { off(); onlineOffs.delete(uid); delete online[uid]; }
    for (const uid of Object.keys(friends)) watchOnline(uid);
    drawList(); badge();
  }, () => {});

  // my inbox: a new message from a friend pops up wherever I am
  let first = true;
  onValue(ref(db, `dmInbox/${me}`), s => {
    const next = s.val() || {};
    if (!first) for (const [uid, x] of Object.entries(next)) {
      const old = inbox[uid];
      const isNew = (+x.c || 0) > 0 && (!old || (+x.t || 0) > (+old.t || 0));
      if (!isNew || !known(uid)) continue;
      if (openWith === uid && panel && !document.hidden) markRead(uid);   // I'm already looking at this chat
      else notify(uid, x);
    }
    first = false;
    inbox = next;
    for (const uid of Object.keys(inbox)) if (known(uid)) watchOnline(uid);
    badge(); drawList();
  }, () => {});
}

function watchOnline(uid) { if (!onlineOffs.has(uid)) onlineOffs.set(uid, onValue(ref(db, `online/${uid}`), o => { online[uid] = o.val(); drawList(); }, () => {})); }
/** Open a chat with anyone (the owner's ✉️ buttons in the admin panel). */
export function openDM(uid, name) {
  if (!started || !uid || uid === me) return;
  if (!known(uid) && !iAmOwner) return toast("You can only message friends.", "err");
  if (name) extraNames[uid] = String(name).slice(0, 30);
  watchOnline(uid);
  togglePanel(uid);
}

function badge() {
  const n = unreadTotal(), b = btn?.querySelector(".dm-badge");
  if (b) { b.hidden = !n; b.textContent = n > 99 ? "99+" : n; }
  // the tab title shows unread messages too, so you notice from another tab
  const base = document.title.replace(/^\(\d+\+?\) /, "");
  document.title = n ? `(${n > 99 ? "99+" : n}) ${base}` : base;
}

// a pop-up card in the corner + a short "ding"
function notify(uid, x) {
  ding();
  let wrap = document.getElementById("dm-pops");
  if (!wrap) { wrap = document.createElement("div"); wrap.id = "dm-pops"; document.body.appendChild(wrap); }
  const card = document.createElement("div");
  card.className = "dm-pop";
  card.innerHTML = `<div><b>✉️ ${esc(friends[uid]?.name || x.n || "Friend")}${tagOf(uid)}</b><span>${esc(x.m || "sent you a message")}</span></div><button class="btn btn-sm btn-primary">Reply</button>`;
  card.onclick = () => { card.remove(); togglePanel(uid); };
  wrap.appendChild(card);
  while (wrap.children.length > 3) wrap.firstChild.remove();
  setTimeout(() => card.classList.add("out"), 6500);
  setTimeout(() => card.remove(), 7000);
}
let actx = null;
function ding() {
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    for (const [f, d] of [[880, 0], [1320, 0.09]]) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = f; o.type = "sine";
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.12, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.25);
      o.connect(g).connect(actx.destination); o.start(t + d); o.stop(t + d + 0.3);
    }
  } catch { /* no sound, no problem */ }
}

// ------------------------------------------------------------ the Messages window
function togglePanel(withUid) {
  if (panel && !withUid) { closePanel(); return; }
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "dm-panel";
    document.body.appendChild(panel);
    document.exitPointerLock?.();   // free the mouse in first-person games
    // typing a message must not move your character or trigger game keys, and clicking / dragging in here
    // (e.g. to select text) must not shoot, look around, or get blocked by the game
    for (const t of ["keydown", "keyup", "keypress", "pointerdown", "mousedown", "touchstart", "contextmenu"]) panel.addEventListener(t, e => e.stopPropagation());
  }
  if (withUid) openChat(withUid); else drawList();
}
function closePanel() { offMsgs?.(); offMsgs = null; openWith = null; panel?.remove(); panel = null; }

function drawList() {
  if (!panel || openWith) return;
  const ids = new Set([...Object.keys(friends), ...Object.keys(inbox).filter(known), ...(iAmOwner ? Object.keys(extraNames) : [])]);
  ids.delete(me);
  const list = [...ids].map(uid => ({ uid, name: nameOf(uid), x: inbox[uid], on: online[uid], friend: !!friends[uid] }))
    .sort((a, b) => (+b.x?.t || 0) - (+a.x?.t || 0) || !!b.on - !!a.on || a.name.localeCompare(b.name));
  panel.innerHTML = `<div class="dm-head"><b>✉️ Messages</b><button class="dm-x" title="Close">✕</button></div>
    <div class="dm-list">${list.map(f => `<button class="dm-friend" data-uid="${esc(f.uid)}">
        <span class="dm-dot ${f.on ? "on" : ""}"></span>
        <span class="dm-fi"><b>${esc(f.name)}${tagOf(f.uid)}</b><small>${f.friend ? "" : "Not a friend · "}${f.on ? (f.on.game ? `Playing ${esc(gameTitle(f.on.game))}` : "Online") : "Offline"}${f.x?.m ? ` · ${esc(f.x.m)}` : ""}</small></span>
        ${+f.x?.c > 0 ? `<i class="dm-count">${+f.x.c > 99 ? "99+" : +f.x.c}</i>` : ""}</button>`).join("")
      || `<p class="dm-empty">No friends yet. Add friends on the home page, then message them here.</p>`}</div>
    <p class="dm-note">Messages are saved, and the site owner can check them to keep everyone safe.</p>`;
  panel.querySelector(".dm-x").onclick = closePanel;
  panel.querySelectorAll("[data-uid]").forEach(b => (b.onclick = () => openChat(b.dataset.uid)));
}

function openChat(uid) {
  if (!known(uid)) { toast("You can only message friends.", "err"); return; }
  offMsgs?.();
  openWith = uid;
  const f = { name: nameOf(uid) }, on = online[uid], friend = !!friends[uid];
  panel.innerHTML = `<div class="dm-head"><button class="dm-back" title="Back">‹</button><span class="dm-dot ${on ? "on" : ""}"></span>
      <b style="flex:1">${esc(f.name || "Friend")}${tagOf(uid)}<small>${friend ? "" : "Not a friend · "}${on ? (on.game ? `Playing ${esc(gameTitle(on.game))}` : "Online") : "Offline"}</small></b>
      ${friend ? `<button class="dm-call" data-call="0" title="Voice call">📞</button><button class="dm-call" data-call="1" title="Video call">📹</button>` : ""}<button class="dm-x" title="Close">✕</button></div>
    <div class="dm-msgs"><p class="dm-empty">Loading…</p></div>
    <form class="dm-send"><input maxlength="300" placeholder="Message ${esc(f.name || "your friend")}…" autocomplete="off"><button class="btn btn-sm btn-primary">Send</button></form>`;
  panel.querySelector(".dm-x").onclick = closePanel;
  panel.querySelectorAll("[data-call]").forEach(b => (b.onclick = () => {
    if (!online[uid]) toast(`${esc(f.name || "Your friend")} looks offline, but ringing anyway…`);
    startCall(uid, f.name || "Friend", b.dataset.call === "1");
  }));
  panel.querySelector(".dm-back").onclick = () => { offMsgs?.(); offMsgs = null; openWith = null; drawList(); };
  const box = panel.querySelector(".dm-msgs"), input = panel.querySelector("input");
  panel.querySelector("form").onsubmit = e => { e.preventDefault(); send(uid, input.value); input.value = ""; input.focus(); };
  input.focus();
  // the last 100 messages, live
  offMsgs = onValue(query(ref(db, `dms/${convId(me, uid)}`), limitToLast(100)), s => {
    const msgs = [];
    s.forEach(c => { msgs.push(c.val()); });
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    let lastDay = "";
    box.innerHTML = msgs.map(m => {
      const d = new Date(+m.t || Date.now()), day = d.toDateString();
      const sep = day !== lastDay ? `<div class="dm-day">${day === new Date().toDateString() ? "Today" : esc(d.toLocaleDateString())}</div>` : "";
      lastDay = day;
      return `${sep}<div class="dm-msg ${m.u === me ? "me" : ""}"><span>${linkify(esc(m.m))}</span><small>${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small></div>`;
    }).join("") || `<p class="dm-empty">${iAmOwner && !friend ? `${esc(f.name)} isn't your friend, but you can message them because you run Blockhaven. They'll be able to reply.` : `Say hi to ${esc(f.name || "your friend")}! 👋`}</p>`;
    if (atBottom || box.dataset.first !== "0") { box.scrollTop = box.scrollHeight; box.dataset.first = "0"; }
    markRead(uid);
  }, () => { box.innerHTML = `<p class="dm-empty">Couldn't load messages. Re-paste database.rules.json in Firebase.</p>`; });
}

function markRead(uid) {
  if (+inbox[uid]?.c > 0) update(ref(db, `dmInbox/${me}/${uid}`), { c: 0 }).catch(() => {});
}

// links to Blockhaven itself (like "Join me!" invites) are clickable; every other link stays plain text
const linkify = t => t.replace(new RegExp("(" + location.origin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "/[^\\s<]*)", "g"), '<a href="$1" style="color:#bfdbfe;font-weight:800;text-decoration:underline">Join me</a>');
/** Sends a direct message to a friend (used by the in-game "Invite" button). */
export const sendDM = (uid, text) => send(uid, text);
async function send(uid, text) {
  text = String(text || "").trim().slice(0, 300);
  if (!text) return;
  try {
    await set(push(ref(db, `dms/${convId(me, uid)}`)), { u: me, m: text, t: serverTimestamp() });
    // bump their inbox so they get the pop-up (and the unread count goes up by one)
    await update(ref(db, `dmInbox/${uid}/${me}`), { n: myName.slice(0, 20), m: text.slice(0, 150), t: serverTimestamp(), c: increment(1) });
  } catch (e) {
    toast(/permission/i.test(e?.message || "") ? "Couldn't send. You must be friends (and not banned). If you are, re-paste database.rules.json in Firebase." : esc(e?.message || "Couldn't send"), "err");
    return;
  }
}

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const s = document.createElement("style");
  s.textContent = `
  .dm-btn { position: relative; background: #1d4ed8; color: #fff; border: 0; border-radius: 10px; width: 36px; height: 36px; font-size: 17px; cursor: pointer; margin-right: 6px; }
  .dm-btn.float { position: fixed; right: 12px; bottom: 12px; z-index: 9000; width: 44px; height: 44px; border-radius: 14px; box-shadow: 0 8px 24px rgba(0,0,0,.4); margin: 0; }
  .dm-badge { position: absolute; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: #ef4444; color: #fff; font: 900 11px/18px system-ui, sans-serif; box-shadow: 0 0 0 2px #0c0d10; }
  #dm-panel { position: fixed; right: 12px; bottom: 64px; width: min(360px, 94vw); height: min(500px, calc(100vh - 140px)); z-index: 9450; display: flex; flex-direction: column;
    background: #101218; color: #e5e7eb; border: 1px solid #2a3350; border-radius: 16px; box-shadow: 0 24px 60px rgba(0,0,0,.6); overflow: hidden; animation: dmIn .18s ease; font-size: 14px; }
  @keyframes dmIn { from { opacity: 0; transform: translateY(10px) scale(.97); } }
  .dm-head { display: flex; gap: 8px; align-items: center; padding: 10px 12px; background: linear-gradient(90deg, #1e3a8a, #312e81); }
  .dm-head b { font-size: 15px; } .dm-head b small { display: block; font-size: 11px; font-weight: 700; color: #c7d2fe; }
  .dm-head > b:first-child { flex: 1; }
  .dm-x, .dm-back { background: rgba(255,255,255,.1); color: #fff; border: 0; border-radius: 8px; width: 28px; height: 28px; cursor: pointer; font-size: 15px; font-weight: 900; }
  .dm-list { flex: 1; overflow: auto; padding: 6px; display: flex; flex-direction: column; gap: 4px; }
  .dm-friend { display: flex; gap: 10px; align-items: center; text-align: left; background: rgba(255,255,255,.03); border: 0; border-radius: 12px; padding: 9px 10px; color: inherit; cursor: pointer; }
  .dm-friend:hover { background: rgba(255,255,255,.07); }
  .dm-fi { flex: 1; min-width: 0; } .dm-fi b { display: block; } .dm-fi small { display: block; color: #94a3b8; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dm-dot { width: 10px; height: 10px; border-radius: 50%; background: #475569; flex: none; } .dm-dot.on { background: #22c55e; box-shadow: 0 0 8px #22c55e; }
  .dm-count { font-style: normal; background: #ef4444; color: #fff; border-radius: 999px; padding: 1px 7px; font-size: 12px; font-weight: 900; }
  .dm-msgs { flex: 1; overflow: auto; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
  .dm-msg { max-width: 80%; align-self: flex-start; display: flex; flex-direction: column; }
  .dm-msg span { background: #1f2937; padding: 7px 11px; border-radius: 14px 14px 14px 4px; word-wrap: break-word; white-space: pre-wrap; }
  .dm-msg.me { align-self: flex-end; align-items: flex-end; } .dm-msg.me span { background: #2563eb; color: #fff; border-radius: 14px 14px 4px 14px; }
  .dm-msg small { font-size: 10px; color: #64748b; margin: 2px 6px 0; }
  /* game pages switch off text selection so you don't highlight things while playing; messages can be selected and copied */
  #dm-panel { touch-action: auto; }
  #dm-panel .dm-msgs, #dm-panel .dm-msgs * { user-select: text; -webkit-user-select: text; }
  .dm-msg span { cursor: text; }
  .dm-msg span::selection, .dm-msg small::selection { background: #facc15; color: #111; }
  .dm-day { align-self: center; font-size: 11px; color: #64748b; font-weight: 800; margin: 4px 0; }
  .dm-empty { color: #94a3b8; font-weight: 700; text-align: center; margin: 20px 10px; }
  .dm-note { margin: 0; padding: 6px 12px 8px; font-size: 11px; color: #64748b; font-weight: 700; text-align: center; border-top: 1px solid #1f2937; }
  .dm-send { display: flex; gap: 6px; padding: 8px; border-top: 1px solid #1f2937; }
  .dm-send input { flex: 1; min-width: 0; background: #0b0d12; color: #e5e7eb; border: 1px solid #2a2f3a; border-radius: 10px; padding: 8px 10px; }
  #dm-pops { position: fixed; top: 58px; right: 12px; z-index: 9600; display: flex; flex-direction: column; gap: 8px; width: min(320px, 92vw); }
  .dm-pop { display: flex; gap: 10px; align-items: center; background: #111827; color: #e5e7eb; border: 1px solid #3b82f6; border-radius: 14px; padding: 10px 12px; box-shadow: 0 14px 40px rgba(0,0,0,.55); cursor: pointer; animation: dmPop .25s cubic-bezier(.2,1.3,.4,1); transition: opacity .4s, transform .4s; }
  .dm-pop div { flex: 1; min-width: 0; } .dm-pop b { display: block; } .dm-pop span { display: block; color: #cbd5e1; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dm-pop.out { opacity: 0; transform: translateX(30px); }
  @keyframes dmPop { from { opacity: 0; transform: translateX(40px); } }`;
  document.head.appendChild(s);
}

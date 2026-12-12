// In-game social stuff that every game gets from startGame() (game-common.js):
//   💬 Chat: press / to type, Enter to send. Messages go to chat/{room} in the database
//      (room = the game's id, or what the game picks with setChatRoom, e.g. a server number).
//   😀 Emotes: press . (or the 😀 button) for the emote menu, or type /e dance in chat.
//      Only games built on the 3D engine can play emotes; the engine says so with setEmotePlayer().
// It also has a tiny message bus (on / emit) so the 3D engine can show chat bubbles over heads.
import { setVoiceRoom } from "./voice.js";
import { db, ref, push, remove, onChildAdded, query, limitToLast, orderByChild, endAt, limitToFirst, get, serverTimestamp, GHOST } from "./firebase.js";
import { isOwnerUid, devTag, staffTag, staffLabel, isCoOwnerUid } from "./owner.js";
import { roomName } from "./servers.js";
import { myEmotes, emoteInfo } from "./animpacks.js";
import { ensureAnim } from "./customanim.js";   // player-made emotes from the Marketplace
import { esc, toast } from "./ui.js";

// ---------- message bus ----------
const listeners = {};
export const bus = {
  on(type, fn) { (listeners[type] ||= new Set()).add(fn); return () => listeners[type].delete(fn); },
  emit(type, data) { for (const fn of listeners[type] || []) { try { fn(data); } catch (e) { console.error(e); } } },
};

// ---------- a very small word filter (like Roblox's ####) ----------
const BAD = ["fuck", "shit", "bitch", "asshole", "dick", "pussy", "cunt", "nigger", "nigga", "faggot", "retard", "whore", "slut", "porn", "sex"];
const badRe = new RegExp(BAD.map(w => w.split("").join("[\\W_]*")).join("|"), "gi");
export const filterText = s => String(s).replace(badRe, m => "#".repeat(m.length));

let me = null, profile = null, room = null, roomOff = null, joinedAt = 0;
let box = null, log = null, input = null, emoteBtn = null, emoteMenu = null;
let emotePlayer = null; // (name) => void, set by the 3D engine
let lastSend = 0, fadeTimer = 0;
const MAX_LEN = 150;

/** Called by startGame once you're logged in. */
export function mountInGame(user, prof, gameId) {
  me = user; profile = prof;
  // games with their own chat (Grow a Garden) keep theirs
  if (!document.getElementById("chatbox")) mountChat();
  mountEmotes();
  if (!room) setChatRoom(gameId);
}
/** Keep the profile fresh (new emotes bought, name changes). */
export function updateProfile(prof) { profile = prof; if (emoteMenu && !emoteMenu.hidden) drawEmoteMenu(); }

/** Switch which chat channel this page uses (e.g. "tycoon-s3" for server 3). */
export function setChatRoom(name) {
  const r = roomName(String(name || "lobby")).replace(/[.#$[\]/]/g, "_").slice(0, 80);
  if (r === room) return;
  room = r;
  setVoiceRoom(r);   // 🎙️ voice chat follows the chat room (each server talks on its own)
  roomOff?.();
  if (log) log.innerHTML = "";
  joinedAt = Date.now();
  if (!box) return;
  // the last 30 messages, then new ones as they come
  roomOff = onChildAdded(query(ref(db, `chat/${room}`), limitToLast(30)), s => addLine(s.key, s.val()));
  cleanOld();
  sysLine(GHOST ? "👻 You're spectating, so chat is read-only here." : "Chat with everyone in this game. Press / to type. Be nice! Chats are saved so they can be checked if someone breaks the rules.");
}
// anyone may delete messages older than an hour (keeps the database small)
function cleanOld() {
  const cut = Date.now() - 3600000;
  get(query(ref(db, `chat/${room}`), orderByChild("t"), endAt(cut), limitToFirst(40)))
    .then(s => s.forEach(c => { remove(c.ref).catch(() => {}); }))
    .catch(() => {});
}

// ---------- chat window ----------
function mountChat() {
  if (box) return;
  box = document.createElement("div");
  box.className = "ig-chat";
  box.innerHTML = `<div class="ig-log"></div>
    <form class="ig-form"><input class="ig-input" maxlength="${MAX_LEN}" placeholder="Press / to chat" autocomplete="off" enterkeyhint="send"></form>`;
  document.body.appendChild(box);
  log = box.querySelector(".ig-log");
  input = box.querySelector(".ig-input");
  let hidden = false;
  try { hidden = localStorage.getItem("bh_chat_hidden") === "1"; } catch {}
  box.classList.toggle("off", hidden);
  // a 💬 button in the game bar shows / hides the chat
  const right = document.querySelector(".gb-right");
  if (right) {
    const b = document.createElement("button");
    b.className = "gb-chat"; b.title = "Chat (/)"; b.textContent = "💬";
    b.onclick = () => { const off = !box.classList.toggle("off"); try { localStorage.setItem("bh_chat_hidden", off ? "0" : "1"); } catch {} if (!box.classList.contains("off")) input.focus(); };
    right.prepend(b);
  }
  // keys typed into the chat must not move your character
  for (const t of ["keydown", "keyup", "keypress"]) input.addEventListener(t, e => {
    e.stopPropagation();
    if (t === "keydown" && e.key === "Escape") input.blur();
  });
  input.addEventListener("focus", () => {
    box.classList.add("typing"); wake();
    if (document.pointerLockElement) document.exitPointerLock();
    // let go of any keys that were held (so you don't keep walking)
    dispatchEvent(new Event("blur"));
  });
  input.addEventListener("blur", () => { box.classList.remove("typing"); wake(); });
  box.querySelector(".ig-form").addEventListener("submit", e => { e.preventDefault(); send(input.value); input.value = ""; input.blur(); });
  box.addEventListener("pointerenter", wake);
  addEventListener("keydown", e => {
    if (e.target.closest?.("input,textarea,select,[contenteditable]")) return;
    if (e.key === "/" && !e.ctrlKey && !e.metaKey) { e.preventDefault(); box.classList.remove("off"); input.focus(); }
  });
  wake();
}
// the chat fades out when nobody's using it (like Roblox)
function wake() {
  if (!box) return;
  box.classList.remove("faded");
  clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => { if (document.activeElement !== input && !box.matches(":hover")) box.classList.add("faded"); }, 20000);
}
function sysLine(text) {
  if (!log) return;
  const d = document.createElement("div");
  d.className = "ig-sys"; d.textContent = text;
  log.appendChild(d); trim(); wake();
}
function trim() { while (log.children.length > 60) log.firstChild.remove(); log.scrollTop = log.scrollHeight; }
const nameColor = n => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h},85%,68%)`; };
function addLine(key, m) {
  if (!m || typeof m.m !== "string") return;
  if (m.t && Date.now() - m.t > 15 * 60000 && m.t < joinedAt) return; // skip old chatter
  const d = document.createElement("div");
  d.className = "ig-msg" + (m.u === me?.uid ? " mine" : "");
  d.innerHTML = `<b style="color:${nameColor(m.n)}">${esc(m.n || "Player")}${staffTag(m.u)}:</b> ${esc(filterText(m.m))}`;   // (the owner's small "dev" tag: owner.js)
  log.appendChild(d); trim(); wake();
  // only new messages get a bubble over the player's head
  if (!m.t || m.t >= joinedAt - 3000) bus.emit("chat", { uid: m.u, name: m.n, text: filterText(m.m), mine: m.u === me?.uid });
}
function send(text) {
  text = String(text || "").trim().slice(0, MAX_LEN);
  if (!text || !me) return;
  // /e dance plays an emote
  const em = text.match(/^\/e(?:mote)?\s+(\w+)/i);
  if (em) { playEmote(em[1].toLowerCase()); return; }
  if (GHOST) return sysLine("👻 You're spectating: nobody here can see you, so you can't chat.");
  if (Date.now() - lastSend < 1200) return toast("Slow down a little!", "err");
  lastSend = Date.now();
  // 📜 a copy goes in your chat log (chatLog/{uid}), which only the owner can read. Game chat itself is cleaned
  // up after an hour, so this is how the owner can check what someone said later (👑 Admin → 📜 Chat logs).
  push(ref(db, `chatLog/${me.uid}`), { r: room, m: text, t: serverTimestamp() }).catch(() => {});
  push(ref(db, `chat/${room}`), { u: me.uid, n: profile?.username || "Player", m: text, t: serverTimestamp() }).catch(e => {
    // say why, so problems are easy to track down (PERMISSION_DENIED = the database rules in Firebase are out of date)
    console.warn("chat", e);
    const why = /permission/i.test(e?.message || e?.code || "") ? " (permission denied: the database rules need updating)" : /network|offline|disconnect/i.test(e?.message || "") ? " (no connection)" : "";
    sysLine(`Your message couldn't be sent${why}.`);
  });
}

// ---------- emotes ----------
/** The 3D engine registers how to play an emote (or null when the world closes). */
export function setEmotePlayer(fn) {
  emotePlayer = fn;
  if (emoteBtn) emoteBtn.hidden = !fn;
  if (!fn && emoteMenu) emoteMenu.hidden = true;
}
// Emotes you bought from players (made in the Animation Editor): looked up once from your inventory.
// They're called "m:{itemId}" and loaded from the Marketplace before they play.
let customEmotes = [], customLoaded = false;
async function loadCustomEmotes() {
  if (customLoaded || !me) return; customLoaded = true;
  try {
    const inv = Object.keys((await get(ref(db, `inventory/${me.uid}`))).val() || {}).slice(0, 150);
    const found = await Promise.all(inv.map(async id => {
      const type = (await get(ref(db, `market/items/${id}/type`)).catch(() => null))?.val();
      if (type !== "emote") return null;
      const n = (await get(ref(db, `market/items/${id}/name`)).catch(() => null))?.val() || "Emote";
      return { id: "m:" + id, n };
    }));
    customEmotes = found.filter(Boolean);
    if (emoteMenu && !emoteMenu.hidden) drawEmoteMenu();
  } catch { customLoaded = false; }
}
const allEmotes = () => [...myEmotes(profile), ...customEmotes.map(c => c.id)];
const infoOf = n => emoteInfo(n) || (n.startsWith("m:") ? { n: customEmotes.find(c => c.id === n)?.n || "Emote", e: "🎬" } : null);
function playEmote(name) {
  if (!emotePlayer) return sysLine("Emotes don't work in this game.");
  if (name.startsWith("m:")) {
    if (!customEmotes.some(c => c.id === name)) return sysLine("You don't own that emote.");
    ensureAnim(name).then(ok => (ok ? emotePlayer?.(name) : sysLine("That emote couldn't be loaded.")));
    return;
  }
  if (!myEmotes(profile).includes(name)) return sysLine(emoteInfo(name) ? `You don't own the ${emoteInfo(name).n} emote yet. Get it in the Marketplace!` : `There's no emote called "${name}".`);
  emotePlayer(name);
}
function mountEmotes() {
  if (emoteBtn) return;
  const right = document.querySelector(".gb-right");
  emoteBtn = document.createElement("button");
  emoteBtn.className = "gb-chat"; emoteBtn.title = "Emotes (.)"; emoteBtn.textContent = "😀";
  emoteBtn.hidden = !emotePlayer;
  emoteBtn.onclick = () => toggleEmotes();
  right?.prepend(emoteBtn);
  emoteMenu = document.createElement("div");
  emoteMenu.className = "ig-emotes"; emoteMenu.hidden = true;
  document.body.appendChild(emoteMenu);
  emoteMenu.addEventListener("click", e => {
    const b = e.target.closest("[data-em]");
    if (b) { playEmote(b.dataset.em); emoteMenu.hidden = true; }
    if (e.target.closest("[data-close]")) emoteMenu.hidden = true;
  });
  addEventListener("keydown", e => {
    if (e.target.closest?.("input,textarea,select,[contenteditable]")) return;
    if (e.key === "." && emotePlayer) { e.preventDefault(); toggleEmotes(); }
    else if (e.key === "Escape" && !emoteMenu.hidden) emoteMenu.hidden = true;
    else if (!emoteMenu.hidden && /^[1-9]$/.test(e.key)) { const n = allEmotes()[+e.key - 1]; if (n) { playEmote(n); emoteMenu.hidden = true; } }
  });
}
function toggleEmotes(v = emoteMenu.hidden) {
  emoteMenu.hidden = !v;
  if (v) { if (document.pointerLockElement) document.exitPointerLock(); drawEmoteMenu(); loadCustomEmotes(); }
}
function drawEmoteMenu() {
  const list = allEmotes();
  emoteMenu.innerHTML = `<div class="ig-em-head"><b>Emotes</b><button data-close>✕</button></div>
    <div class="ig-em-grid">${list.map((n, i) => { const e = infoOf(n) || { n, e: "🙂" }; return `<button data-em="${n}">${i < 9 ? `<kbd>${i + 1}</kbd>` : ""}<span>${e.e}</span>${esc(e.n)}</button>`; }).join("")}</div>
    <p>Get more emotes in the Marketplace → Emotes. You can also type <b>/e ${list[0]}</b> in chat.</p>`;
}

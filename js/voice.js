// 🎙️ Voice chat in every game, and 📞 voice / video calls in DMs.
//
// How it works: WebRTC. The sound (and video) goes straight from one browser to the other. Firebase only
// carries the short "here's how to reach me" messages that set up each connection (called signaling):
//  - rtc/{toUid}/{msgId} = { f: from uid, c: channel, k: "offer" | "answer" | "ice" | "bye", d: data (JSON text), t }
//    Messages waiting for you. You read each one and delete it. The channel says what it's for:
//    "v:{room}" = a game's voice chat, "c:{a_b}" = a call between two friends.
//  - voice/{room}/{uid} = { n: name, m: muted?, t }   who's in a game's voice chat right now (removed when you leave or lose connection)
//  - calls/{toUid}/{fromUid} = { n: name, v: 1 if video, s: "ring" | "ok" | "no" | "busy" | "end", t }
//    Ringing a friend, and their answer. Only friends can call each other (database.rules.json).
//
// Voice chat is a "mesh": everyone connects to everyone else in the room (up to MAX_PEERS), so it's for small
// groups like a game server. In each pair, the player whose id comes first alphabetically starts the connection,
// so two people never both try at the same moment.
//
// Nobody's microphone turns on until they press Join (or answer a call). You can mute yourself, mute anyone,
// or only hear friends.
//
// 📞 Calls keep going when you change page (a game → the dashboard → Studio...). A page can't keep a connection
// alive after it closes, so: when the page closes mid-call, it writes the call down in sessionStorage (this tab only)
// instead of hanging up. The next page reads it, turns your mic back on and tells your friend "I'm back"
// (an "ok" call message with r: 1). The two browsers then connect again (a second or two). Meanwhile your friend
// sees "Reconnecting…", and if you don't come back within 30 seconds (you closed the tab) the call ends.
import { db, ref, set, update, remove, push, onValue, onChildAdded, onChildChanged, onDisconnect, serverTimestamp } from "./firebase.js";
import { esc, toast } from "./ui.js";

// STUN servers tell your browser its public address, so two computers on different networks can find each other.
// (Some strict school / work networks block direct connections; then voice won't connect there.)
const ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun2.l.google.com:19302"] }];
const MAX_PEERS = 10;
let me = null, myName = "Player", started = false, clockOff = 0, friends = {};
const peers = new Map();      // "channel|uid" → { ch, uid, pc, ice: [], remoteSet }
const channels = new Map();   // channel → { accept(uid) → MediaStream | false, onTrack(uid, stream), onState(uid, state), onBye(uid) }
const sNow = () => Date.now() + clockOff;

// ------------------------------------------------------------ signaling + connections
function rtcInit(user, profile) {
  if (started || !user) return;
  started = true;
  me = user.uid; myName = profile?.username || "Player";
  css();
  onValue(ref(db, ".info/serverTimeOffset"), s => { clockOff = +s.val() || 0; }, () => {});
  onValue(ref(db, `friends/${me}`), s => { friends = s.val() || {}; if (VC.on) syncPeers(); drawPanel(); }, () => {});
  // messages for me: handled one at a time, in order (an "ice" message must never be handled before its "offer")
  let chain = Promise.resolve();
  const done = new Set();   // (each message is handled once, even if it shows up again)
  onChildAdded(ref(db, `rtc/${me}`), s => {
    const m = s.val();
    remove(s.ref).catch(() => {});
    if (done.has(s.key)) return;
    done.add(s.key);
    if (!m || typeof m !== "object" || (m.t && sNow() - m.t > 60000)) return;   // (old leftovers)
    chain = chain.then(() => onSignal(m)).catch(e => console.warn("voice:", e));
  }, () => {});
  addEventListener("pagehide", () => { leaveVoice(true); saveCall(); });
}
function sendSig(to, ch, k, d) {
  return set(push(ref(db, `rtc/${to}`)), { f: me, c: ch, k, d: JSON.stringify(d ?? null), t: serverTimestamp() }).catch(() => {});
}
const pkey = (ch, uid) => ch + "|" + uid;
function openPeer(ch, uid, stream) {
  closePeer(ch, uid, true);
  const C = channels.get(ch);
  const pc = new RTCPeerConnection({ iceServers: ICE });
  const P = { ch, uid, pc, ice: [], remoteSet: false, at: Date.now() };
  peers.set(pkey(ch, uid), P);
  if (stream) for (const t of stream.getTracks()) pc.addTrack(t, stream);
  pc.onicecandidate = e => { if (e.candidate) sendSig(uid, ch, "ice", e.candidate.toJSON()); };
  pc.ontrack = e => C?.onTrack?.(uid, e.streams[0] || new MediaStream([e.track]));
  pc.onconnectionstatechange = () => C?.onState?.(uid, pc.connectionState);
  return P;
}
/** I start a connection: make an offer and send it. */
async function callPeer(ch, uid, stream) {
  const P = openPeer(ch, uid, stream);
  const o = await P.pc.createOffer();
  await P.pc.setLocalDescription(o);
  sendSig(uid, ch, "offer", { type: o.type, sdp: o.sdp });
  return P;
}
function closePeer(ch, uid, quiet) {
  const P = peers.get(pkey(ch, uid));
  if (!P) return;
  peers.delete(pkey(ch, uid));
  try { P.pc.close(); } catch { /* already closed */ }
  if (!quiet) sendSig(uid, ch, "bye");
}
async function flushIce(P) { for (const c of P.ice.splice(0)) await P.pc.addIceCandidate(c).catch(() => {}); }
async function onSignal(m) {
  const ch = String(m.c || ""), from = String(m.f || ""), C = channels.get(ch);
  if (!C || !from || from === me) return;
  let d = null;
  try { d = JSON.parse(m.d || "null"); } catch { return; }
  let P = peers.get(pkey(ch, from));
  if (m.k === "offer" && d) {
    const stream = C.accept?.(from);
    if (!stream) return;   // (not someone I want to connect to)
    P = openPeer(ch, from, stream);
    await P.pc.setRemoteDescription(d); P.remoteSet = true; await flushIce(P);
    const a = await P.pc.createAnswer();
    await P.pc.setLocalDescription(a);
    sendSig(from, ch, "answer", { type: a.type, sdp: a.sdp });
  } else if (m.k === "answer" && P && d && P.pc.signalingState === "have-local-offer") {
    await P.pc.setRemoteDescription(d); P.remoteSet = true; await flushIce(P);
  } else if (m.k === "ice" && P && d) {
    if (P.remoteSet) await P.pc.addIceCandidate(d).catch(() => {}); else P.ice.push(d);
  } else if (m.k === "bye") {
    closePeer(ch, from, true);
    C.onBye?.(from);
  }
}
async function getMic(video) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use a microphone here.");
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    video: video ? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" } : false,
  });
}
const micError = e => toast(/denied|allowed|permission/i.test(e?.message || e?.name || "") ? "Your browser blocked the microphone. Click the 🔒 next to the address and allow it." : "Couldn't turn on your microphone" + (e?.message ? `: ${esc(e.message)}` : "."), "err");
const stopStream = s => s?.getTracks().forEach(t => t.stop());

// ------------------------------------------------------------ how loud everyone is (the green "talking" dots)
let actx = null;
const meters = new Map();   // id → { an, buf, lvl }
function meter(id, stream) {
  unmeter(id);
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    actx.resume?.();
    const src = actx.createMediaStreamSource(stream), an = actx.createAnalyser();
    an.fftSize = 512; src.connect(an);
    meters.set(id, { src, an, buf: new Uint8Array(an.fftSize), lvl: 0 });
  } catch { /* no meter, no problem */ }
}
function unmeter(id) { const m = meters.get(id); if (m) { try { m.src.disconnect(); } catch {} meters.delete(id); } }
const talking = id => (meters.get(id)?.lvl || 0) > 0.035;
setInterval(() => {
  if (!meters.size) return;
  for (const m of meters.values()) {
    m.an.getByteTimeDomainData(m.buf);
    let sum = 0;
    for (const v of m.buf) sum += ((v - 128) / 128) ** 2;
    m.lvl = m.lvl * 0.5 + Math.sqrt(sum / m.buf.length) * 0.5;   // smoothed, so the dots don't flicker
  }
  drawTalk();
  drawLevels();
}, 120);

// ------------------------------------------------------------ 🎙️ voice chat in games
const VC = { room: null, on: false, stream: null, muted: false, members: {}, off: null, count: 0, countOff: null, audio: new Map(), state: {},
  onlyFriends: localStorage.getItem("bh_vc_friends") === "1", blocked: new Set(JSON.parse(localStorage.getItem("bh_vc_block") || "[]")) };
let vcBtn = null, vcPanel = null;
const vch = () => "v:" + VC.room;
const allowed = uid => !VC.onlyFriends || !!friends[uid];

/** Which voice room this page uses. Called with the chat room (so a game's servers each get their own voice),
 *  or by a game that wants something else (Blitz Arena: one per match). */
export function setVoiceRoom(name) {
  const room = String(name || "lobby").replace(/[.#$[\]/]/g, "_").slice(0, 80);
  if (room === VC.room) return;
  const was = VC.on;
  if (was) leaveVoice(true);
  VC.room = room;
  watchCount();
  if (was) joinVoice();
  drawPanel();
}
/** Adds the 🎙️ button (in the game bar) and starts listening for calls. */
export function initVoice(user, profile, place) {
  rtcInit(user, profile);
  initCalls();
  if (vcBtn || !place) return;
  vcBtn = document.createElement("button");
  vcBtn.className = "vc-btn"; vcBtn.title = "Voice chat";
  vcBtn.innerHTML = `🎙️<b class="vc-n" hidden></b>`;
  vcBtn.onclick = () => (vcPanel ? closeVcPanel() : openVcPanel());
  const host = typeof place === "string" ? document.querySelector(place) : place;
  (host || document.body).prepend(vcBtn);
  if (!host) vcBtn.classList.add("float");
  watchCount();
  drawBtn();
}
// how many people are in this room's voice chat (shown on the button even before you join)
function watchCount() {
  VC.countOff?.(); VC.countOff = null;
  if (!started || !VC.room) return;
  VC.countOff = onValue(ref(db, `voice/${VC.room}`), s => {
    VC.members = s.val() || {};
    VC.count = Object.keys(VC.members).length;
    if (VC.on) syncPeers();
    drawBtn(); drawPanel();
  }, () => {});
}
async function joinVoice() {
  if (VC.on || !VC.room) return;
  try { VC.stream = await getMic(false); } catch (e) { micError(e); return; }
  VC.on = true; VC.muted = false;
  channels.set(vch(), {
    accept: uid => (VC.on && VC.members[uid] && allowed(uid) && countPeers() < MAX_PEERS ? VC.stream : false),
    onTrack: (uid, stream) => playVoice(uid, stream),
    onState: (uid, st) => {
      VC.state[uid] = st; drawPanel();
      // a connection that failed: the one who starts connections tries again a bit later
      if (st === "failed" && me < uid) setTimeout(() => { if (VC.on && VC.members[uid] && allowed(uid)) { closePeer(vch(), uid, true); callPeer(vch(), uid, VC.stream).catch(() => {}); } }, 3000);
    },
    onBye: uid => dropVoice(uid),
  });
  const mine = ref(db, `voice/${VC.room}/${me}`);
  onDisconnect(mine).remove();
  await set(mine, { n: myName.slice(0, 20), m: false, t: serverTimestamp() }).catch(() => toast("Couldn't join voice chat. Re-paste database.rules.json in Firebase.", "err"));
  meter("me", VC.stream);
  syncPeers();
  drawBtn(); drawPanel();
  toast("🎙️ You joined voice chat");
}
export function leaveVoice(quiet) {
  if (!VC.on) return;
  const ch = vch();
  for (const P of [...peers.values()]) if (P.ch === ch) { closePeer(ch, P.uid, false); dropVoice(P.uid); }
  channels.delete(ch);
  remove(ref(db, `voice/${VC.room}/${me}`)).catch(() => {});
  stopStream(VC.stream); VC.stream = null; VC.on = false; VC.state = {};
  unmeter("me");
  drawBtn(); drawPanel(); drawTalk();
  if (!quiet) toast("You left voice chat");
}
const countPeers = () => [...peers.values()].filter(P => P.ch === vch()).length;
// connect to everyone in the room I should hear; drop anyone who left
function syncPeers() {
  if (!VC.on) return;
  const ch = vch();
  for (const uid of Object.keys(VC.members)) {
    if (uid === me || !allowed(uid) || peers.has(pkey(ch, uid)) || countPeers() >= MAX_PEERS) continue;
    if (me < uid) callPeer(ch, uid, VC.stream).catch(() => {});   // (otherwise they call me)
  }
  for (const P of [...peers.values()]) if (P.ch === ch && (!VC.members[P.uid] || !allowed(P.uid))) { closePeer(ch, P.uid, !VC.members[P.uid]); dropVoice(P.uid); }
}
function playVoice(uid, stream) {
  let a = VC.audio.get(uid);
  if (!a) { a = document.createElement("audio"); a.autoplay = true; a.hidden = true; document.body.appendChild(a); VC.audio.set(uid, a); }
  a.srcObject = stream;
  a.muted = VC.blocked.has(uid);
  a.play().catch(() => {});
  meter(uid, stream);
}
function dropVoice(uid) {
  const a = VC.audio.get(uid);
  if (a) { a.srcObject = null; a.remove(); VC.audio.delete(uid); }
  unmeter(uid); delete VC.state[uid];
}
function setMuted(m) {
  VC.muted = m;
  VC.stream?.getAudioTracks().forEach(t => (t.enabled = !m));
  if (VC.on) update(ref(db, `voice/${VC.room}/${me}`), { m }).catch(() => {});
  drawBtn(); drawPanel();
}
function toggleBlock(uid) {
  if (VC.blocked.has(uid)) VC.blocked.delete(uid); else VC.blocked.add(uid);
  try { localStorage.setItem("bh_vc_block", JSON.stringify([...VC.blocked].slice(-200))); } catch {}
  const a = VC.audio.get(uid); if (a) a.muted = VC.blocked.has(uid);
  drawPanel();
}

function drawBtn() {
  if (!vcBtn) return;
  vcBtn.classList.toggle("on", VC.on && !VC.muted);
  vcBtn.classList.toggle("muted", VC.on && VC.muted);
  vcBtn.innerHTML = `${VC.on && VC.muted ? "🔇" : "🎙️"}<b class="vc-n" ${VC.count ? "" : "hidden"}>${VC.count}</b>`;
  vcBtn.title = VC.on ? (VC.muted ? "Voice chat (you're muted)" : "Voice chat (you're talking)") : VC.count ? `Voice chat: ${VC.count} talking` : "Voice chat";
}
function openVcPanel() {
  vcPanel = document.createElement("div");
  vcPanel.id = "vc-panel";
  document.body.appendChild(vcPanel);
  document.exitPointerLock?.();   // free the mouse in first-person games
  for (const t of ["keydown", "keyup", "keypress", "pointerdown", "mousedown", "touchstart", "contextmenu", "wheel"]) vcPanel.addEventListener(t, e => e.stopPropagation());
  drawPanel();
}
function closeVcPanel() { vcPanel?.remove(); vcPanel = null; }
function drawPanel() {
  if (!vcPanel) return;
  const others = Object.entries(VC.members).filter(([uid]) => uid !== me);
  const stLabel = uid => !allowed(uid) ? "Not a friend: not connected" : ({ connected: "", connecting: "Connecting…", new: "Connecting…", failed: "Couldn't connect", disconnected: "Reconnecting…" })[VC.state[uid] || (VC.on ? "new" : "")] ?? "";
  vcPanel.innerHTML = `<div class="vc-head"><b>🎙️ Voice chat</b><button class="vc-x" title="Close">✕</button></div>
    <div class="vc-body">
    ${VC.on ? `<div class="vc-row"><button class="btn btn-sm ${VC.muted ? "btn-primary" : ""}" id="vc-mute">${VC.muted ? "🎙️ Unmute" : "🔇 Mute my mic"}</button><button class="btn btn-sm" id="vc-leave" style="background:#b91c1c;color:#fff">Leave</button></div>`
      : `<p class="vc-note">${VC.count ? `<b>${VC.count}</b> ${VC.count === 1 ? "person is" : "people are"} talking here.` : "Nobody's talking here yet."} Your microphone only turns on when you join.</p>
         <button class="btn btn-primary" id="vc-join" style="width:100%">🎙️ Join voice chat</button>`}
    <label class="vc-check"><input type="checkbox" id="vc-friends" ${VC.onlyFriends ? "checked" : ""}> Only talk with my friends</label>
    <div class="vc-list">
      ${VC.on ? `<div class="vc-p"><span class="vc-dot" data-lvl="me"></span><span class="vc-nm"><b>${esc(myName)} (you)</b><small>${VC.muted ? "Muted" : "Talking is on"}</small></span></div>` : ""}
      ${others.map(([uid, x]) => `<div class="vc-p"><span class="vc-dot" data-lvl="${esc(uid)}"></span><span class="vc-nm"><b>${esc(x?.n || "Player")}${friends[uid] ? " ⭐" : ""}</b><small>${x?.m ? "🔇 Muted · " : ""}${esc(stLabel(uid))}</small></span>
        <button class="btn btn-sm" data-blk="${esc(uid)}" title="${VC.blocked.has(uid) ? "Hear them again" : "Stop hearing them"}">${VC.blocked.has(uid) ? "🔈 Unmute" : "🔇 Mute"}</button></div>`).join("")}
    </div>
    <p class="vc-note small">Be kind. If someone's mean, mute them, and tell an admin.</p></div>`;
  vcPanel.querySelector(".vc-x").onclick = closeVcPanel;
  vcPanel.querySelector("#vc-join")?.addEventListener("click", joinVoice);
  vcPanel.querySelector("#vc-leave")?.addEventListener("click", () => leaveVoice());
  vcPanel.querySelector("#vc-mute")?.addEventListener("click", () => setMuted(!VC.muted));
  vcPanel.querySelector("#vc-friends").onchange = e => { VC.onlyFriends = e.target.checked; try { localStorage.setItem("bh_vc_friends", VC.onlyFriends ? "1" : "0"); } catch {} syncPeers(); drawPanel(); };
  vcPanel.querySelectorAll("[data-blk]").forEach(b => (b.onclick = () => toggleBlock(b.dataset.blk)));
}
function drawLevels() {
  vcPanel?.querySelectorAll("[data-lvl]").forEach(d => d.classList.toggle("on", talking(d.dataset.lvl === "me" ? "me" : d.dataset.lvl)));
  CALL.el?.querySelectorAll("[data-lvl]").forEach(d => d.classList.toggle("on", talking(d.dataset.lvl)));
}
// little "🔊 Name" chips on the left while people talk (so you know who's speaking without opening anything)
let talkEl = null, talkSig = "";
function drawTalk() {
  const list = VC.on ? Object.entries(VC.members).filter(([uid]) => (uid === me ? talking("me") && !VC.muted : talking(uid) && !VC.blocked.has(uid))) : [];
  const sig = list.map(([u]) => u).join(",");
  if (sig === talkSig) return;
  talkSig = sig;
  if (!talkEl) { talkEl = document.createElement("div"); talkEl.id = "vc-talk"; document.body.appendChild(talkEl); }
  talkEl.innerHTML = list.slice(0, 6).map(([uid, x]) => `<span>🔊 ${esc(uid === me ? "You" : x?.n || "Player")}</span>`).join("");
}

// ------------------------------------------------------------ 📞 calls between friends (started from DMs)
const CALL = { with: null, name: "", video: false, state: "", stream: null, remote: null, startAt: 0, el: null, ringEl: null, timer: null, tick: null, ringing: null, camOff: false, micOff: false };
const conv = uid => "c:" + [me, uid].sort().join("_");
let callsOn = false;
function initCalls() {
  if (callsOn || !me) return;
  callsOn = true;
  // calls/{me}/{friend}: a friend ringing me, or answering / ending a call with me
  onChildAdded(ref(db, `calls/${me}`), s => {
    const from = s.key, x = s.val();
    remove(s.ref).catch(() => {});
    if (!x || (x.t && sNow() - x.t > 45000)) return;
    onCallMsg(from, x);
  }, () => {});
  onChildChanged(ref(db, `calls/${me}`), s => {
    const from = s.key, x = s.val();
    remove(s.ref).catch(() => {});
    if (!x || (x.t && sNow() - x.t > 45000)) return;
    onCallMsg(from, x);
  }, () => {});
  resumeCall();
}

// ---- keeping a call going when you change page ----
const KEEP = "bh-call", KEEP_RING = "bh-ring";
function saveCall() {
  try {
    if (CALL.with) {
      const r = CALL.el?.getBoundingClientRect();
      sessionStorage.setItem(KEEP, JSON.stringify({ with: CALL.with, name: CALL.name, video: CALL.video, state: CALL.state, startAt: CALL.startAt,
        micOff: CALL.micOff, camOff: CALL.camOff, at: Date.now(), pos: CALL.el?.style.left ? { left: CALL.el.style.left, top: CALL.el.style.top } : null, h: r?.height }));
    }
    if (CALL.ringInfo && CALL.ringInfo.until > Date.now()) sessionStorage.setItem(KEEP_RING, JSON.stringify(CALL.ringInfo));
  } catch { /* storage blocked: the call just ends like before */ }
}
function resumeCall() {
  let c = null, r = null;
  try { c = JSON.parse(sessionStorage.getItem(KEEP) || "null"); r = JSON.parse(sessionStorage.getItem(KEEP_RING) || "null"); sessionStorage.removeItem(KEEP); sessionStorage.removeItem(KEEP_RING); } catch {}
  if (r?.from && r.until > Date.now() && !(c?.with)) showRing(String(r.from), String(r.name || "Friend").slice(0, 20), !!r.video, r.until);
  if (!c?.with || Date.now() - c.at > 30000) return;
  const uid = String(c.with);
  Object.assign(CALL, { with: uid, name: String(c.name || "Friend").slice(0, 20), video: !!c.video, state: c.state === "calling" ? "calling" : "reconnecting",
    startAt: +c.startAt || 0, micOff: !!c.micOff, camOff: !!c.camOff, remote: null, stream: null, pos: c.pos || null });
  callChannel(uid);   // (ready now, so nothing your friend sends gets thrown away)
  drawCall();
  getMic(CALL.video).then(stream => {
    if (CALL.with !== uid) { stopStream(stream); return; }   // (hung up while the mic was starting)
    CALL.stream = stream;
    stream.getAudioTracks().forEach(t => (t.enabled = !CALL.micOff));
    stream.getVideoTracks().forEach(t => (t.enabled = !CALL.camOff));
    meter("call:me", stream);
    drawCall();
    if (CALL.state === "calling") {
      if (CALL.pendingOk) { CALL.pendingOk = false; CALL.state = "connecting"; callPeer(conv(uid), uid, stream).catch(() => endCall("Couldn't connect the call.")); drawCall(); return; }
      callMsg(uid, "ring", { v: CALL.video ? 1 : 0 });   // still ringing them
      ringTone(true);
      CALL.timer = setTimeout(() => { if (CALL.state === "calling") { callMsg(uid, "end"); endCall(`${CALL.name} didn't answer.`); } }, 35000);
    } else {
      reconnecting(uid);
      callMsg(uid, "ok", { r: 1 });   // "I'm back": they connect to me again
    }
  }).catch(e => { micError(e); callMsg(uid, "end"); endCall(""); });
}
// the call's connection is gone for now: show "Reconnecting…", keep trying, and give up after 30 seconds
function reconnecting(uid) {
  if (CALL.with !== uid) return;
  if (CALL.state !== "reconnecting") { CALL.state = "reconnecting"; drawCall(); }
  clearTimeout(CALL.drop);
  CALL.drop = setTimeout(() => { if (CALL.with === uid && CALL.state === "reconnecting") endCall("The call lost its connection."); }, 30000);
  // Every few seconds, if nothing is happening (a message got lost, or the internet hiccuped): the one whose id comes
  // first makes a fresh connection, and the other one says "I'm here, connect to me" again.
  clearInterval(CALL.retry);
  CALL.retry = setInterval(() => {
    if (CALL.with !== uid || CALL.state !== "reconnecting") { clearInterval(CALL.retry); return; }
    if (!CALL.stream) return;
    const P = peers.get(pkey(conv(uid), uid)), st = P?.pc.connectionState;
    if (P && (st === "new" || st === "connecting") && Date.now() - P.at < 5000) return;   // (still on its way: let it finish)
    if (me < uid) callPeer(conv(uid), uid, CALL.stream).catch(() => {});
    else callMsg(uid, "ok", { r: 1 });
  }, 2500);
}

const callRef = to => ref(db, `calls/${to}/${me}`);
const callMsg = (to, s, extra = {}) => set(callRef(to), { n: myName.slice(0, 20), s, t: serverTimestamp(), ...extra }).catch(e => {
  toast(/permission/i.test(e?.message || "") ? "Couldn't call. You must be friends. If you are, re-paste database.rules.json in Firebase." : "Couldn't reach them.", "err");
  if (s === "ring") endCall("");
});
function onCallMsg(from, x) {
  if (x.s === "ring") {
    if (CALL.with && CALL.with !== from) { set(callRef(from), { n: myName.slice(0, 20), s: "busy", t: serverTimestamp() }).catch(() => {}); return; }
    if (CALL.with === from) return;
    showRing(from, String(x.n || "Friend").slice(0, 20), !!x.v);
  } else if (x.s === "ok" && x.r) {
    // r: 1 = "I changed page, connect to me again"; r: 2 = "you make the connection"
    if (CALL.with !== from) { if (x.r === 1) set(callRef(from), { n: myName.slice(0, 20), s: "end", t: serverTimestamp() }).catch(() => {}); return; }
    if (!CALL.stream) return;   // (I'm changing page too: I'll send my own "I'm back" in a moment)
    reconnecting(from);
    if (x.r === 2 || me < from) callPeer(conv(from), from, CALL.stream).catch(() => {});   // (one side makes the offer, so they don't both)
    else callMsg(from, "ok", { r: 2 });
  } else if (x.s === "ok") {
    if (CALL.with === from && CALL.state === "calling" && !CALL.stream) { CALL.pendingOk = true; return; }   // (they answered while my page was loading)
    if (CALL.with === from && CALL.state === "calling") {
      CALL.state = "connecting"; stopRing(); clearTimeout(CALL.timer);
      callPeer(conv(from), from, CALL.stream).catch(() => endCall("Couldn't connect the call."));
      drawCall();
    }
  } else if (x.s === "no" || x.s === "busy") {
    if (CALL.with === from) endCall(x.s === "busy" ? `${CALL.name} is in another call.` : `${CALL.name} can't answer right now.`);
  } else if (x.s === "end") {
    if (CALL.with === from) endCall("Call ended");
    if (CALL.ringFrom === from) hideRing();
  }
}
function callChannel(uid) {
  channels.set(conv(uid), {
    accept: from => (from === CALL.with ? CALL.stream : false),
    onTrack: (u, stream) => { CALL.remote = stream; attachRemote(); meter("call:" + u, stream); },
    onState: (u, st) => {
      if (st === "connected" && CALL.state !== "live") { CALL.state = "live"; CALL.startAt ||= Date.now(); clearTimeout(CALL.drop); clearInterval(CALL.retry); drawCall(); }
      // the connection dropped (your friend changed page, or the internet hiccuped): wait for it to come back
      if ((st === "failed" || st === "disconnected") && CALL.with === u && CALL.state === "live") reconnecting(u);
    },
    onBye: () => endCall("Call ended"),
  });
}
/** Ring a friend (from the DM window). */
export async function startCall(uid, name, video) {
  if (!me) return;
  if (CALL.with) { toast("You're already in a call.", "err"); return; }
  try { CALL.stream = await getMic(video); } catch (e) { micError(e); return; }
  Object.assign(CALL, { with: uid, name: name || "Friend", video: !!video, state: "calling", startAt: 0, camOff: false, micOff: false, remote: null });
  callChannel(uid);
  callMsg(uid, "ring", { v: video ? 1 : 0 });
  ringTone(true);
  CALL.timer = setTimeout(() => { if (CALL.state === "calling") { callMsg(uid, "end"); endCall(`${CALL.name} didn't answer.`); } }, 35000);
  drawCall();
}
async function acceptCall(from, name, video) {
  hideRing();
  if (CALL.with) return;
  try { CALL.stream = await getMic(video); } catch (e) { micError(e); set(callRef(from), { n: myName.slice(0, 20), s: "no", t: serverTimestamp() }).catch(() => {}); return; }
  Object.assign(CALL, { with: from, name, video: !!video, state: "connecting", startAt: 0, camOff: false, micOff: false, remote: null });
  callChannel(from);
  callMsg(from, "ok");
  drawCall();
}
function declineCall(from) { hideRing(); set(callRef(from), { n: myName.slice(0, 20), s: "no", t: serverTimestamp() }).catch(() => {}); }
export function hangUp(quiet) {
  if (!CALL.with) return;
  const uid = CALL.with;
  callMsg(uid, "end");
  closePeer(conv(uid), uid, false);
  endCall(quiet ? "" : "Call ended");
}
function endCall(msg) {
  const uid = CALL.with;
  if (uid) { closePeer(conv(uid), uid, true); channels.delete(conv(uid)); unmeter("call:" + uid); unmeter("call:me"); }
  stopStream(CALL.stream);
  stopRing(); clearTimeout(CALL.timer); clearTimeout(CALL.drop); clearInterval(CALL.tick); clearInterval(CALL.retry);
  Object.assign(CALL, { with: null, state: "", stream: null, remote: null, pendingOk: false, pos: null });
  CALL.el?.remove(); CALL.el = null;
  if (msg) toast(`📞 ${esc(msg)}`);
}
const mmss = ms => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
function drawCall() {
  if (!CALL.with) return;
  if (!CALL.el) {
    CALL.el = document.createElement("div");
    CALL.el.id = "call-win";
    document.body.appendChild(CALL.el);
    for (const t of ["keydown", "keyup", "pointerdown", "mousedown", "touchstart", "wheel"]) CALL.el.addEventListener(t, e => e.stopPropagation());
    // drag the window around by its top bar (so it never covers what you need)
    CALL.el.addEventListener("pointerdown", e => {
      if (!e.target.closest(".call-top")) return;
      const r = CALL.el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
      const move = ev => { CALL.el.style.left = Math.max(0, Math.min(innerWidth - r.width, ev.clientX - dx)) + "px"; CALL.el.style.top = Math.max(0, Math.min(innerHeight - 60, ev.clientY - dy)) + "px"; CALL.el.style.right = "auto"; };
      const up = () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
      addEventListener("pointermove", move); addEventListener("pointerup", up);
    });
    clearInterval(CALL.tick);
    CALL.tick = setInterval(() => { const t = CALL.el?.querySelector(".call-st"); if (t && CALL.state === "live") t.textContent = mmss(Date.now() - CALL.startAt); }, 1000);
    if (CALL.stream) meter("call:me", CALL.stream);
    if (CALL.pos) { CALL.el.style.left = CALL.pos.left; CALL.el.style.top = CALL.pos.top; CALL.el.style.right = "auto"; }
  }
  const st = { calling: "Calling…", connecting: "Connecting…", reconnecting: "Reconnecting…", live: mmss(Date.now() - (CALL.startAt || Date.now())) }[CALL.state] || "";
  CALL.el.innerHTML = `<div class="call-top"><span class="call-av" data-lvl="call:${esc(CALL.with)}">${esc((CALL.name[0] || "?").toUpperCase())}</span>
      <span class="call-info"><b>${esc(CALL.name)}</b><small class="call-st">${st}</small></span><span class="call-kind">${CALL.video ? "📹" : "📞"}</span></div>
    ${CALL.video ? `<div class="call-vid"><video class="call-remote" autoplay playsinline></video><video class="call-self" autoplay playsinline muted></video></div>` : `<audio class="call-remote" autoplay></audio>`}
    <div class="call-btns"><button class="call-b ${CALL.micOff ? "off" : ""}" data-c="mic" title="Mute">${CALL.micOff ? "🔇" : "🎙️"}</button>
      ${CALL.video ? `<button class="call-b ${CALL.camOff ? "off" : ""}" data-c="cam" title="Camera">${CALL.camOff ? "🚫" : "📷"}</button>` : ""}
      <button class="call-b end" data-c="end" title="Hang up">📵</button></div>`;
  const self = CALL.el.querySelector(".call-self");
  if (self) self.srcObject = CALL.stream;
  attachRemote();
  CALL.el.querySelector('[data-c="mic"]').onclick = () => { CALL.micOff = !CALL.micOff; CALL.stream?.getAudioTracks().forEach(t => (t.enabled = !CALL.micOff)); drawCall(); };
  CALL.el.querySelector('[data-c="cam"]')?.addEventListener("click", () => { CALL.camOff = !CALL.camOff; CALL.stream?.getVideoTracks().forEach(t => (t.enabled = !CALL.camOff)); drawCall(); });
  CALL.el.querySelector('[data-c="end"]').onclick = () => (CALL.state === "calling" ? (callMsg(CALL.with, "end"), endCall("Call cancelled")) : hangUp());
}
function attachRemote() {
  const el = CALL.el?.querySelector(".call-remote");
  if (el && CALL.remote && el.srcObject !== CALL.remote) { el.srcObject = CALL.remote; el.play?.().catch(() => {}); }
}
function showRing(from, name, video, until = Date.now() + 35000) {
  hideRing();
  CALL.ringFrom = from; CALL.ringInfo = { from, name, video, until };
  const el = (CALL.ringEl = document.createElement("div"));
  el.id = "call-ring";
  el.innerHTML = `<span class="call-av ring">${esc((name[0] || "?").toUpperCase())}</span><span class="call-info"><b>${esc(name)}</b><small>${video ? "📹 Video call" : "📞 Voice call"}…</small></span>
    <button class="call-b ok" title="Answer">${video ? "📹" : "📞"}</button><button class="call-b end" title="Decline">📵</button>`;
  for (const t of ["keydown", "pointerdown", "mousedown", "touchstart"]) el.addEventListener(t, e => e.stopPropagation());
  document.body.appendChild(el);
  document.exitPointerLock?.();
  el.querySelector(".ok").onclick = () => acceptCall(from, name, video);
  el.querySelector(".end").onclick = () => declineCall(from);
  ringTone(false);
  CALL.ringT = setTimeout(hideRing, Math.max(0, until - Date.now()));   // (they gave up)
}
function hideRing() { CALL.ringEl?.remove(); CALL.ringEl = null; CALL.ringFrom = null; CALL.ringInfo = null; clearTimeout(CALL.ringT); if (!CALL.with) stopRing(); }
// the ringtone (incoming) and the "brr-brr" while you wait for them to answer, made with the Web Audio API
function ringTone(outgoing) {
  stopRing();
  const beep = () => {
    try {
      actx ||= new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime;
      const notes = outgoing ? [[440, 0, 0.9], [480, 0, 0.9]] : [[784, 0, 0.18], [988, 0.2, 0.18], [784, 0.45, 0.18], [988, 0.65, 0.18]];
      for (const [f, d, len] of notes) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.frequency.value = f; o.type = "sine";
        g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(outgoing ? 0.05 : 0.12, t + d + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d + len);
        o.connect(g).connect(actx.destination); o.start(t + d); o.stop(t + d + len + 0.05);
      }
    } catch { /* no sound */ }
  };
  beep();
  CALL.ringing = setInterval(beep, outgoing ? 3000 : 2000);
}
function stopRing() { clearInterval(CALL.ringing); CALL.ringing = null; }

/** For the test tools. */
export const __voice = { VC, CALL, peers, channels, joinVoice, leaveVoice, setMuted, talking };

// ------------------------------------------------------------ looks
let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const s = document.createElement("style");
  s.textContent = `
  .vc-btn { position: relative; background: #334155; color: #fff; border: 0; border-radius: 10px; width: 36px; height: 36px; font-size: 17px; cursor: pointer; margin-right: 6px; }
  .vc-btn.on { background: #16a34a; box-shadow: 0 0 0 2px rgba(74,222,128,.4); } .vc-btn.muted { background: #b91c1c; }
  .vc-btn.float { position: fixed; right: 64px; bottom: 12px; z-index: 9000; width: 44px; height: 44px; border-radius: 14px; margin: 0; }
  .vc-n { position: absolute; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: #22c55e; color: #052e16; font: 900 11px/18px system-ui, sans-serif; box-shadow: 0 0 0 2px #0c0d10; }
  #vc-panel { position: fixed; right: 12px; top: 56px; width: min(320px, 94vw); max-height: calc(100vh - 80px); z-index: 9450; display: flex; flex-direction: column;
    background: #101218; color: #e5e7eb; border: 1px solid #1f5135; border-radius: 16px; box-shadow: 0 24px 60px rgba(0,0,0,.6); overflow: hidden; font-size: 14px; animation: vcIn .18s ease; }
  @keyframes vcIn { from { opacity: 0; transform: translateY(-8px); } }
  .vc-head { display: flex; align-items: center; padding: 10px 12px; background: linear-gradient(90deg, #14532d, #065f46); } .vc-head b { flex: 1; font-size: 15px; }
  .vc-x { background: rgba(255,255,255,.12); color: #fff; border: 0; border-radius: 8px; width: 28px; height: 28px; cursor: pointer; font-weight: 900; }
  .vc-body { padding: 10px 12px; overflow: auto; }
  .vc-row { display: flex; gap: 6px; } .vc-row .btn { flex: 1; }
  .vc-note { color: #cbd5e1; font-weight: 700; margin: 0 0 10px; } .vc-note.small { font-size: 11px; color: #64748b; margin: 10px 0 0; }
  .vc-check { display: flex; gap: 8px; align-items: center; font-weight: 700; font-size: 13px; margin: 10px 0 6px; cursor: pointer; }
  .vc-list { display: flex; flex-direction: column; gap: 4px; }
  .vc-p { display: flex; gap: 9px; align-items: center; padding: 7px 8px; border-radius: 10px; background: rgba(255,255,255,.04); }
  .vc-nm { flex: 1; min-width: 0; } .vc-nm b { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .vc-nm small { display: block; color: #94a3b8; font-size: 11px; font-weight: 700; }
  .vc-dot { width: 12px; height: 12px; border-radius: 50%; background: #334155; flex: none; transition: background .1s, box-shadow .1s; }
  .vc-dot.on { background: #4ade80; box-shadow: 0 0 10px #4ade80; }
  #vc-talk { position: fixed; left: 10px; top: 42%; z-index: 9300; display: flex; flex-direction: column; gap: 4px; pointer-events: none; }
  #vc-talk span { background: rgba(20,83,45,.9); color: #dcfce7; font: 800 12px system-ui, sans-serif; padding: 4px 9px; border-radius: 999px; box-shadow: 0 0 0 2px rgba(74,222,128,.5); animation: vcIn .15s; }
  #call-win, #call-ring { position: fixed; right: 384px; top: 56px; z-index: 9500; width: min(300px, 94vw); background: #0f1420; color: #e5e7eb; border: 1px solid #3b82f6; border-radius: 16px;
    box-shadow: 0 24px 60px rgba(0,0,0,.6); padding: 10px; font-size: 14px; animation: vcIn .18s; }
  #call-ring { display: flex; gap: 10px; align-items: center; border-color: #22c55e; }
  @media (max-width: 760px) { #call-win, #call-ring { right: 12px; } }
  .call-top { cursor: grab; touch-action: none; }
  .call-top { display: flex; gap: 10px; align-items: center; }
  .call-av { width: 42px; height: 42px; border-radius: 50%; background: linear-gradient(135deg, #2563eb, #7c3aed); display: grid; place-items: center; font-weight: 900; font-size: 18px; flex: none; transition: box-shadow .1s; }
  .call-av.on { box-shadow: 0 0 0 3px #4ade80, 0 0 14px #4ade80; }
  .call-av.ring { animation: callRing 1s ease-in-out infinite; }
  @keyframes callRing { 50% { box-shadow: 0 0 0 8px rgba(34,197,94,.25); } }
  .call-info { flex: 1; min-width: 0; } .call-info b { display: block; } .call-info small { display: block; color: #93c5fd; font-weight: 800; font-size: 12px; }
  .call-kind { font-size: 18px; }
  .call-vid { position: relative; margin-top: 8px; border-radius: 12px; overflow: hidden; background: #000; aspect-ratio: 4 / 3; }
  .call-vid .call-remote { width: 100%; height: 100%; object-fit: cover; }
  .call-vid .call-self { position: absolute; right: 6px; bottom: 6px; width: 30%; border-radius: 8px; border: 2px solid rgba(255,255,255,.6); transform: scaleX(-1); background: #111; }
  .call-btns { display: flex; justify-content: center; gap: 10px; margin-top: 10px; }
  .call-b { width: 44px; height: 44px; border-radius: 50%; border: 0; background: #334155; color: #fff; font-size: 19px; cursor: pointer; flex: none; }
  .call-b.off { background: #b91c1c; } .call-b.end { background: #dc2626; } .call-b.ok { background: #16a34a; animation: callRing 1s infinite; }
  .dm-call { background: rgba(255,255,255,.12); color: #fff; border: 0; border-radius: 8px; width: 30px; height: 28px; cursor: pointer; font-size: 14px; }`;
  document.head.appendChild(s);
}

// Firebase setup + account, profile and presence helpers.
// Loaded straight from Google's CDN so it works on Neocities (no build step needed).
// (the shutdown switch is imported by firebase.js, which loads this file)
import "./typing-guard.js";   // ⌨️ typing in a text box never triggers game keys (see that file)
import "./framerate.js";      // 🎞️ the Frame rate setting (vsync / uncapped / limited): loaded before any game starts drawing
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-analytics.js";
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signInAnonymously, signOut, updateProfile, EmailAuthProvider, linkWithCredential,
  reauthenticateWithCredential, updatePassword,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase, goOffline, goOnline, ref, get, set as _set, update as _update, remove as _remove, push as _push, onValue, onDisconnect as _onDisconnect, onChildAdded,
  onChildChanged, onChildRemoved, serverTimestamp, increment, runTransaction as _runTransaction,
  query, orderByChild, orderByKey, startAt, endAt, limitToFirst, limitToLast,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { DEFAULT_AVATAR } from "./avatar.js";
import { toast } from "./ui.js";
import { pushFromOffline } from "./offline-sync.js";

const firebaseConfig = {
  apiKey: "AIzaSyBa82zX1Nngyyp1oKaly9m-SEpLzY64PlQ",
  authDomain: "roblox-b3883.firebaseapp.com",
  databaseURL: "https://roblox-b3883-default-rtdb.firebaseio.com",
  projectId: "roblox-b3883",
  storageBucket: "roblox-b3883.firebasestorage.app",
  messagingSenderId: "206481266273",
  appId: "1:206481266273:web:7fb6fc6219cdd07ea4fc20",
  measurementId: "G-XG40KG3V0X",
};

export const app = initializeApp(firebaseConfig);
isSupported().then(ok => ok && getAnalytics(app)).catch(() => {});
export const auth = getAuth(app);
export const db = getDatabase(app);

// 🔌 Fewer connections. The free Firebase plan allows only 100 open connections at once (one per open tab), so a tab that
// nobody is looking at hangs up, and comes back by itself:
//   - hidden for 90 seconds (another tab, minimized, phone locked)  -> disconnects, reconnects when you return
//   - no mouse, keys or touches for 10 minutes while visible        -> disconnects, "Still there?" bar reconnects on click
// While offline you show as offline to friends; coming back runs the normal reconnect (presence is put back by startPresence).
const HIDE_MS = 90 * 1000, AFK_MS = 10 * 60 * 1000;
let netOff = false, hideT = 0, afkT = 0, afkBar = null;
const offline = why => {
  if (netOff || GHOST) return; netOff = true;
  try { goOffline(db); } catch { /* ignore */ }
  if (why === "afk" && !afkBar && document.body) {
    afkBar = document.createElement("button");
    afkBar.textContent = "💤 You went idle, so Blockhaven paused your connection. Click here to jump back in.";
    afkBar.style.cssText = "position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:99999;background:#1d4ed8;color:#fff;border:0;border-radius:12px;padding:12px 18px;font:800 14px system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5);cursor:pointer;max-width:92vw";
    afkBar.onclick = () => online();
    document.body.appendChild(afkBar);
  }
};
const online = () => {
  clearTimeout(hideT); afkBar?.remove(); afkBar = null; armAfk();
  if (!netOff) return; netOff = false;
  try { goOnline(db); } catch { /* ignore */ }
};
const armAfk = () => { clearTimeout(afkT); afkT = setTimeout(() => offline("afk"), AFK_MS); };
document.addEventListener("visibilitychange", () => {
  clearTimeout(hideT);
  if (document.hidden) hideT = setTimeout(() => offline("hidden"), HIDE_MS);
  else online();
});
let lastAct = 0;
for (const ev of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) addEventListener(ev, () => {
  const n = Date.now(); if (n - lastAct < 2000) return; lastAct = n;   // (don't re-arm the timer on every tiny movement)
  if (netOff) { if (!afkBar) online(); return; }   // (a hidden-tab disconnect: any activity reconnects)
  armAfk();
}, { passive: true, capture: true });
armAfk();

export {
  ref, get, onValue, onChildAdded, onChildChanged,
  onChildRemoved, serverTimestamp, increment, query, orderByChild,
  orderByKey, startAt, endAt, limitToFirst, limitToLast,
};

// ---------- 👻 ghost mode (the owner spectating a game without being in it) ----------
// A game page opened with ?ghost={their uid} (from 👑 Admin → 🟢 Online → 🎥 Spectate) is read-only: every save to
// the database is quietly skipped, except a few owner tools (messages, bans, admin commands, announcements). So you
// don't join the room (nobody sees you), don't show as playing, don't chat, and don't change anyone's game.
// It all happens here, so every game works this way without changing each one. (admin.js points the camera at them.)
const ghostQ = new URLSearchParams(location.search).get("ghost") || "";
export const GHOST = /^[A-Za-z0-9_-]{6,60}$/.test(ghostQ) ? ghostQ : null;
const GHOST_OK = /^(adminCmds|bans|announce|dms|dmInbox|admins|adminCfg|gameTweaks)(\/|$)/;
const pathOf = r => { try { return decodeURIComponent(new URL(r.toString()).pathname.replace(/^\/+/, "")); } catch { return ""; } };
const blocked = r => !!GHOST && !GHOST_OK.test(pathOf(r));
const NOPE = () => Promise.resolve();
export const set = (r, v) => blocked(r) ? NOPE() : _set(r, v);
export const remove = r => blocked(r) ? NOPE() : _remove(r);
export function update(r, v) {
  if (!GHOST) return _update(r, v);
  const base = pathOf(r);
  if (base) return blocked(r) ? NOPE() : _update(r, v);
  // an update at the top of the database: keep only the allowed paths
  const ok = Object.fromEntries(Object.entries(v || {}).filter(([k]) => GHOST_OK.test(k)));
  return Object.keys(ok).length ? _update(r, ok) : NOPE();
}
export function push(r, v) { return v !== undefined && blocked(r) ? _push(r) : _push(r, v); }   // (push without a value only makes a new key: no save)
export function runTransaction(r, fn, o) {
  return blocked(r) ? Promise.resolve({ committed: false, snapshot: { val: () => null, exists: () => false, key: null } }) : _runTransaction(r, fn, o);
}
export function onDisconnect(r) {
  if (!blocked(r)) return _onDisconnect(r);
  return { set: NOPE, remove: NOPE, update: NOPE, cancel: NOPE, setWithPriority: NOPE };
}

// ---------- usernames ----------
// Players log in with a username. Firebase needs an email, so we turn the
// username into a private placeholder address. No emails are ever sent.
export const validUsername = u => /^[A-Za-z0-9_]{3,20}$/.test(u || "");
const usernameToEmail = u => `${u.trim().toLowerCase()}@${firebaseConfig.authDomain}`;
// The name you log in with never really changes inside Firebase (it's your account's hidden email): when you change
// your username, aliases/{new name} remembers your original login name, so logging in with the new name still works.
// aliases can be read before logging in (it only holds login names, never passwords).
async function loginNameFor(username) {
  const key = username.trim().toLowerCase();
  try { const a = (await get(ref(db, `aliases/${key}`))).val(); if (typeof a === "string") return a; } catch {}
  return key;
}
/** The name this account was made with (part of its hidden email). */
export const loginName = (user = auth.currentUser) => String(user?.email || "").split("@")[0];
/** What everyone sees: your display name if you set one, otherwise your username. */
export const shownName = p => (p && (p.displayName || p.username)) || "Player";
const USERNAME_RULE = "Usernames are 3–20 characters: letters, numbers and _ only.";

let pendingName = null;

async function ensureProfile(user) {
  const r = ref(db, `users/${user.uid}`);
  const snap = await get(r);
  if (snap.exists()) return snap.val();
  const name = pendingName || user.displayName ||
    (user.isAnonymous ? "Guest_" + Math.floor(1000 + Math.random() * 9000) : "Player");
  pendingName = null;
  const profile = {
    username: name,
    bricks: user.isAnonymous ? 0 : 100,
    avatar: { ...DEFAULT_AVATAR },
    guest: !!user.isAnonymous,
    joined: Date.now(),
  };
  await set(r, profile);
  return profile;
}

let warned = false;
export function dbProblem(e) {
  console.warn(e);
  if (warned) return;
  if (String(e?.code || e?.message || e).toUpperCase().includes("PERMISSION")) {
    warned = true;
    toast("Database permission denied. Paste database.rules.json into Firebase (see README).", "err");
  }
}

/** Calls cb(user, profile) on login/logout and whenever the profile changes. */
export function watchUser(cb) {
  let unsub = null;
  onAuthStateChanged(auth, async user => {
    if (unsub) { unsub(); unsub = null; }
    if (!user) { cb(null, null); return; }
    const fallback = { username: user.displayName || "Player", bricks: 0, avatar: { ...DEFAULT_AVATAR }, guest: user.isAnonymous };
    try {
      const prof = await ensureProfile(user);
      // 🔄 progress made in offline mode on this device is sent to the account now (offline-sync.js)
      try {
        const r = await pushFromOffline({ db, ref, update: _update, increment }, user);
        if (r.pushed) toast("🔄 Your offline progress was saved to your account.");
        else if (r.failed) toast("Some of your offline progress couldn't be sent yet. It will try again next time you sign in.", "err");
      } catch (e) { console.warn("offline sync:", e); }
      // let other players find this account by name (accounts only; guests can't be searched)
      if (!user.isAnonymous && prof?.username) {
        const key = `usernames/${String(prof.username).toLowerCase()}`;
        get(ref(db, key)).then(s => { if (s.val() !== user.uid) set(ref(db, key), user.uid).catch(() => {}); }).catch(() => {});
      }
    } catch (e) { dbProblem(e); }
    // profile.username = the name to SHOW (your display name if you set one); profile.handle = your real @username
    unsub = onValue(ref(db, `users/${user.uid}`),
      s => { const v = { ...fallback, ...(s.val() || {}) }; cb(user, { ...v, handle: v.username, username: shownName(v) }); },
      e => { dbProblem(e); cb(user, fallback); });
  });
}

export async function signUp(username, password) {
  username = (username || "").trim();
  if (!validUsername(username)) throw new Error(USERNAME_RULE);
  if ((await loginNameFor(username)) !== username.toLowerCase()) throw new Error("That username is already taken.");
  pendingName = username;
  const cred = await createUserWithEmailAndPassword(auth, usernameToEmail(username), password);
  await updateProfile(cred.user, { displayName: username }).catch(() => {});
  return cred.user;
}

export async function logIn(username, password) {
  username = (username || "").trim();
  if (!validUsername(username)) throw new Error(USERNAME_RULE);
  return (await signInWithEmailAndPassword(auth, usernameToEmail(await loginNameFor(username)), password)).user;
}

export async function playAsGuest() {
  pendingName = "Guest_" + Math.floor(1000 + Math.random() * 9000);
  return (await signInAnonymously(auth)).user;
}

/** Turn a guest account into a real one, keeping all progress. */
export async function upgradeGuest(username, password) {
  username = (username || "").trim();
  if (!validUsername(username)) throw new Error(USERNAME_RULE);
  const user = auth.currentUser;
  if (!user || !user.isAnonymous) throw new Error("You already have an account.");
  if ((await loginNameFor(username)) !== username.toLowerCase()) throw new Error("That username is already taken.");
  await linkWithCredential(user, EmailAuthProvider.credential(usernameToEmail(username), password));
  await updateProfile(user, { displayName: username }).catch(() => {});
  await update(ref(db, `users/${user.uid}`), { username, guest: false, bricks: increment(100) });
  await update(ref(db, `online/${user.uid}`), { name: username }).catch(() => {});
}

// ---------- changing your account ----------
const WEEK = 7 * 24 * 3600 * 1000;
/** Display name: shown everywhere instead of your username. Change it any time. Empty = show your username. */
export async function setDisplayName(name) {
  const u = auth.currentUser; if (!u) throw new Error("Log in first.");
  name = String(name || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);
  if (name && name.length < 2) throw new Error("Display names need at least 2 characters.");
  await update(ref(db, `users/${u.uid}`), { displayName: name || null });
  await update(ref(db, `online/${u.uid}`), { name: name || (await get(ref(db, `users/${u.uid}/username`))).val() }).catch(() => {});
}
/** Password: needs your current one (Firebase asks you to prove it's you before changing it). */
export async function changePassword(current, next) {
  const u = auth.currentUser; if (!u || u.isAnonymous) throw new Error("Guests don't have a password. Save your account first.");
  if (String(next || "").length < 6) throw new Error("Your new password needs at least 6 characters.");
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, current));
  await updatePassword(u, next);
}
/** When you can next change your username (0 = now). */
export async function nextNameChange() {
  const u = auth.currentUser; if (!u) return 0;
  const t = (await get(ref(db, `nameChanges/${u.uid}/t`))).val();
  return t ? Math.max(0, t + WEEK - Date.now()) : 0;
}
/** Username: once a week. Old names you had are freed for others (except the one you signed up with). */
export async function changeUsername(newName) {
  const u = auth.currentUser; if (!u || u.isAnonymous) throw new Error("Guests can't change their username. Save your account first.");
  newName = String(newName || "").trim();
  if (!validUsername(newName)) throw new Error(USERNAME_RULE);
  const prof = (await get(ref(db, `users/${u.uid}`))).val() || {}, old = String(prof.username || ""), oldKey = old.toLowerCase(), newKey = newName.toLowerCase();
  const orig = loginName(u);
  if (newName === old) throw new Error("That's already your username.");
  // only the capital letters changed: same name underneath, so it's free and doesn't count as your weekly change
  if (newKey === oldKey) { await update(ref(db, `users/${u.uid}`), { username: newName }); return; }
  const wait = await nextNameChange();
  if (wait > 0) throw new Error(`You can change your username again in ${Math.ceil(wait / 3600000 / 24)} day${wait > 86400000 ? "s" : ""}.`);
  const owner = (await get(ref(db, `usernames/${newKey}`))).val();
  if ((owner && owner !== u.uid) || (await loginNameFor(newName)) !== newKey && newKey !== orig) throw new Error("That username is already taken.");
  // everything in one write, so it either all happens or none of it does (database.rules.json checks the week)
  const up = { [`nameChanges/${u.uid}`]: { t: serverTimestamp() }, [`usernames/${newKey}`]: u.uid, [`users/${u.uid}/username`]: newName };
  if (oldKey && oldKey !== orig) { up[`usernames/${oldKey}`] = null; up[`aliases/${oldKey}`] = null; }
  if (newKey !== orig) up[`aliases/${newKey}`] = orig;
  try { await update(ref(db), up); }
  catch (e) { throw new Error(String(e?.message || e).includes("PERMISSION") ? "Someone just took that name, or it isn't a week since your last change." : e?.message || "Couldn't change it"); }
  await updateProfile(u, { displayName: newName }).catch(() => {});
  if (!prof.displayName) await update(ref(db, `online/${u.uid}`), { name: newName }).catch(() => {});
}

export async function logOut() {
  const u = auth.currentUser;
  if (u) await remove(ref(db, `online/${u.uid}`)).catch(() => {});
  await signOut(auth);
}

export function friendlyError(e) {
  const map = {
    "auth/email-already-in-use": "That username is already taken.",
    "auth/credential-already-in-use": "That username is already taken.",
    "auth/invalid-credential": "Wrong username or password.",
    "auth/wrong-password": "Wrong username or password.",
    "auth/user-not-found": "Wrong username or password.",
    "auth/invalid-login-credentials": "Wrong username or password.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/missing-password": "Enter a password.",
    "auth/too-many-requests": "Too many tries. Wait a minute and try again.",
    "auth/network-request-failed": "Network error. Check your connection.",
    "auth/operation-not-allowed": "This sign-in type isn't switched on in Firebase yet (see README).",
    "auth/admin-restricted-operation": "Guest play isn't switched on in Firebase yet (see README).",
  };
  return map[e?.code] || e?.message || "Something went wrong.";
}

// ---------- presence ----------
let presenceOn = false;
/** Marks the player online (and inside a game, if gameId is given). Cleans up on disconnect. */
// Extra things a game adds to your online/{uid} row (Blitz Arena: which match you're in, so friends can spectate).
// Kept here so they're written again whenever your presence is (after a Wi-Fi drop it's rewritten from scratch).
const presenceExtra = {};
let presenceUid = null;
export function setPresenceExtra(obj) {
  Object.assign(presenceExtra, obj);
  if (presenceUid) update(ref(db, `online/${presenceUid}`), obj).catch(() => {});
}
export function startPresence(user, profile, gameId = null) {
  if (presenceOn) return;
  presenceOn = true;
  presenceUid = user.uid;
  const onlineRef = ref(db, `online/${user.uid}`);
  const playingRef = gameId ? ref(db, `playing/${gameId}/${user.uid}`) : null;
  let connected = false;
  const mark = async () => {
    try {
      await onDisconnect(onlineRef).remove();
      await set(onlineRef, {
        name: profile.username,
        avatar: profile.avatar || DEFAULT_AVATAR,
        game: gameId,
        t: serverTimestamp(),
        ...presenceExtra,
      });
      if (playingRef) {
        await onDisconnect(playingRef).remove();
        await set(playingRef, true);
      }
    } catch (e) { dbProblem(e); }
  };
  onValue(ref(db, ".info/connected"), snap => {
    connected = snap.val() === true;
    if (connected) mark();
  });
  // When you go from one page to another (dashboard -> game), the OLD page's "remove me when I disconnect"
  // can reach the server late (up to a minute) and delete the status the NEW page just set, so you showed
  // as offline while playing. If our status disappears while we're still connected, put it straight back.
  let fixing = false;
  onValue(onlineRef, s => {
    if (s.exists() || !connected || fixing) return;
    fixing = true;
    setTimeout(() => { fixing = false; if (connected) mark(); }, 400);
  }, () => {});
  if (playingRef) onValue(playingRef, s => { if (!s.exists() && connected && !fixing) { fixing = true; setTimeout(() => { fixing = false; if (connected) mark(); }, 400); } }, () => {});
}

export function addBricks(uid, n) {
  return update(ref(db, `users/${uid}`), { bricks: increment(n) });
}

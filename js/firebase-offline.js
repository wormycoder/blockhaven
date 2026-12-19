// 🔌 Offline mode: a tiny stand-in for Firebase that keeps everything on THIS device (browser storage). Nothing here ever
// talks to Firebase or any server. It has the same functions as firebase-online.js, so every page works the same way.
//   - one local player, always signed in (no account, no password)
//   - everything you save (Bricks, game saves, avatar, Studio projects) is kept in this browser; clearing the site's data erases it
//   - other people don't exist here: friends, chat, leaderboards and the market are switched off by the pages that use them
// It is used when offline mode is on (see offline-flag.js). The real database code is in firebase-online.js.
import { DEFAULT_AVATAR } from "./avatar.js";
import { toast } from "./ui.js";
import { readBase } from "./offline-sync.js";
import "./typing-guard.js";   // ⌨️ typing in a text box never triggers game keys (see that file)
import "./framerate.js";      // 🎞️ the Frame rate setting: loaded before any game starts drawing

const KEY = "bh.offlinedb";
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; } };
let tree = load();
let fullWarned = false;
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(tree)); }
  catch (e) { if (!fullWarned) { fullWarned = true; toast("This device's storage is full, so offline progress can't be saved. Free some space (or delete big Studio projects).", "err"); } }
};
const split = p => String(p || "").split("/").filter(Boolean);
function getAt(path) {
  if (path === ".info/serverTimeOffset") return 0;
  if (path === ".info/connected") return true;
  let n = tree;
  for (const k of split(path)) { if (n == null || typeof n !== "object") return null; n = n[k]; }
  return n === undefined ? null : n;
}
function clean(v) {
  if (v == null) return null;
  if (typeof v !== "object") return v;
  if (v[".sv"] === "timestamp") return Date.now();
  if (Array.isArray(v)) { const a = v.map(clean); return a.length ? a : null; }
  const out = {}; let any = false;
  for (const [k, x] of Object.entries(v)) { const c = clean(x); if (c !== null) { out[k] = c; any = true; } }
  return any ? out : null;
}
function setAt(path, v) {
  const ks = split(path);
  if (!ks.length) { tree = clean(v) || {}; return; }
  let n = tree;
  for (let i = 0; i < ks.length - 1; i++) { if (n[ks[i]] == null || typeof n[ks[i]] !== "object") n[ks[i]] = {}; n = n[ks[i]]; }
  const last = ks[ks.length - 1];
  if (v && typeof v === "object" && v[".sv"] && v[".sv"].increment != null) v = (Number(n[last]) || 0) + v[".sv"].increment;
  const c = clean(v);
  if (c === null) delete n[last]; else n[last] = c;
  // prune empty parents
  for (let i = ks.length - 1; i > 0; i--) {
    const p = getAt(ks.slice(0, i).join("/"));
    if (p && typeof p === "object" && !Object.keys(p).length) { let m = tree; for (let j = 0; j < i - 1; j++) m = m[ks[j]]; delete m[ks[i - 1]]; } else break;
  }
}
function write(fn) { tree = load(); fn(); save(); changed(); }

export const app = {}, auth = { currentUser: null }, db = { offline: true };
export function ref(_db, path = "") {
  const ks = split(path), key = ks.length ? ks[ks.length - 1] : null;
  return { _path: ks.join("/"), key, get parent() { return ks.length ? ref(db, ks.slice(0, -1).join("/")) : null; }, toString() { return "fake://" + ks.join("/"); } };
}
const P = r => r._q ? r._r._path : r._path;
export const serverTimestamp = () => ({ ".sv": "timestamp" });
export const increment = n => ({ ".sv": { increment: n } });
const later = f => Promise.resolve().then(f);
function _set(r, v) { write(() => setAt(r._path, v)); return Promise.resolve(); }
function _update(r, obj) { write(() => { for (const [k, v] of Object.entries(obj || {})) setAt((r._path ? r._path + "/" : "") + k, v); }); return Promise.resolve(); }
function _remove(r) { write(() => setAt(r._path, null)); return Promise.resolve(); }
let pushN = 0;
function _push(r, v) {
  const key = Date.now().toString(36).padStart(9, "0") + (pushN++).toString(36).padStart(4, "0") + Math.random().toString(36).slice(2, 6);
  const c = ref(db, (r._path ? r._path + "/" : "") + key);
  const pr = v === undefined ? Promise.resolve(c) : _set(c, v).then(() => c);
  return Object.assign(c, { then: pr.then.bind(pr), catch: pr.catch.bind(pr) });
}
// ---- queries ----
export const orderByChild = k => ({ t: "oc", k });
export const orderByKey = () => ({ t: "ok" });
export const limitToLast = n => ({ t: "ll", n });
export const limitToFirst = n => ({ t: "lf", n });
export const startAt = v => ({ t: "sa", v });
export const endAt = v => ({ t: "ea", v });
export function query(r, ...cs) { return { _q: true, _r: r._q ? r._r : r, cs: [...(r._q ? r.cs : []), ...cs], key: (r._q ? r._r : r).key }; }
function evalQuery(r) {
  const v = getAt(P(r));
  if (!r._q || v == null || typeof v !== "object") return { v, keys: v && typeof v === "object" ? Object.keys(v).sort() : [] };
  let keys = Object.keys(v);
  const oc = r.cs.find(c => c.t === "oc");
  const val = k => oc ? (v[k] && typeof v[k] === "object" ? v[k][oc.k] : null) : k;
  keys.sort((a, b) => { const x = val(a), y = val(b); return x == null ? -1 : y == null ? 1 : x < y ? -1 : x > y ? 1 : a < b ? -1 : 1; });
  for (const c of r.cs) {
    if (c.t === "sa") keys = keys.filter(k => val(k) >= c.v);
    if (c.t === "ea") keys = keys.filter(k => String(val(k)) <= String(c.v) || val(k) <= c.v);
    if (c.t === "ll") keys = keys.slice(-c.n);
    if (c.t === "lf") keys = keys.slice(0, c.n);
  }
  const out = {}; keys.forEach(k => out[k] = v[k]);
  return { v: keys.length ? out : null, keys };
}
function snap(path, v, keys) {
  const ks = split(path);
  return {
    key: ks.length ? ks[ks.length - 1] : null, ref: ref(db, path),
    val: () => v == null ? null : JSON.parse(JSON.stringify(v)), exists: () => v != null,
    get size() { return v && typeof v === "object" ? Object.keys(v).length : 0; },
    child: k => snap(path + "/" + k, v && typeof v === "object" ? v[k] ?? null : null),
    forEach(cb) { for (const k of (keys || (v && typeof v === "object" ? Object.keys(v).sort() : []))) if (cb(snap(path + "/" + k, v[k])) === true) return true; return false; },
  };
}
export function get(r) { tree = load(); const q = evalQuery(r); return Promise.resolve(snap(P(r), q.v, q.keys)); }
// ---- listeners ----
const subs = new Set();
function listen(type, r, cb) {
  const s = { type, r, cb, last: undefined, kids: null };
  subs.add(s); later(() => check(s, true));
  return () => subs.delete(s);
}
function check(s, first) {
  if (!subs.has(s)) return;
  const q = evalQuery(s.r), path = P(s.r);
  if (s.type === "value") {
    const j = JSON.stringify(q.v);
    if (first || j !== s.last) { s.last = j; try { s.cb(snap(path, q.v, q.keys)); } catch (e) { console.error(e); } }
    return;
  }
  const now = {}; for (const k of q.keys) now[k] = JSON.stringify(q.v[k]);
  const prev = s.kids || {};
  s.kids = now;
  for (const k of q.keys) {
    if (!(k in prev)) { if (s.type === "child_added") try { s.cb(snap(path + "/" + k, q.v[k])); } catch (e) { console.error(e); } }
    else if (prev[k] !== now[k] && s.type === "child_changed") try { s.cb(snap(path + "/" + k, q.v[k])); } catch (e) { console.error(e); }
  }
  if (s.type === "child_removed") for (const k in prev) if (!(k in now)) try { s.cb(snap(path + "/" + k, JSON.parse(prev[k]))); } catch (e) { console.error(e); }
}
let pending = false;
function changed() { if (pending) return; pending = true; setTimeout(() => { pending = false; for (const s of [...subs]) check(s, false); }, 0); }
addEventListener("storage", e => { if (e.key === KEY) { tree = load(); changed(); } });
export const onValue = (r, cb) => listen("value", r, cb);
export const onChildAdded = (r, cb) => listen("child_added", r, cb);
export const onChildChanged = (r, cb) => listen("child_changed", r, cb);
export const onChildRemoved = (r, cb) => listen("child_removed", r, cb);
function _runTransaction(r, fn) {
  tree = load();
  const cur = getAt(r._path), nv = fn(cur == null ? null : JSON.parse(JSON.stringify(cur)));
  if (nv === undefined) return Promise.resolve({ committed: false, snapshot: snap(r._path, cur) });
  write(() => setAt(r._path, nv));
  return Promise.resolve({ committed: true, snapshot: snap(r._path, getAt(r._path)) });
}
const onDis = [];
function _onDisconnect(r) {
  return { remove() { onDis.push(() => setAt(r._path, null)); return Promise.resolve(); }, set(v) { onDis.push(() => setAt(r._path, v)); return Promise.resolve(); },
    update(o) { onDis.push(() => { for (const [k, v] of Object.entries(o)) setAt(r._path + "/" + k, v); }); return Promise.resolve(); }, cancel() { return Promise.resolve(); } };
}
addEventListener("pagehide", () => { tree = load(); onDis.forEach(f => f()); save(); });
// ---- the one local player ----
// If you went offline while signed in, the player here is YOUR account's offline copy (same uid, same Bricks and saves: see
// offline-sync.js). Otherwise it's a fresh local player that never syncs anywhere.
const base = readBase();
export const OFFLINE_UID = base?.uid || "offline_player";
const user = { uid: OFFLINE_UID, isAnonymous: false, displayName: base?.username || "Player", email: "offline@this-device" };
export const OFFLINE_START_BRICKS = 1000000;   // offline Bricks can't be spent anywhere that matters, so there's plenty to try everything
export const validUsername = u => /^[A-Za-z0-9_]{3,20}$/.test(u || "");
export function dbProblem(e) { console.warn(e); }
export const GHOST = null;   // (spectating other players needs the internet)
export function watchUser(cb) {
  auth.currentUser = user;
  later(async () => {
    if (!getAt("users/" + user.uid)) {
      await _set(ref(db, "users/" + user.uid), { username: "Player", bricks: OFFLINE_START_BRICKS, avatar: { ...DEFAULT_AVATAR }, joined: Date.now(), welcomed: Date.now(), offline: true });
    }
    onValue(ref(db, "users/" + user.uid), s => { const v = s.val() || {}; cb(user, { ...v, handle: v.username, username: v.displayName || v.username }); });
  });
}
const nope = async () => user;
export const signUp = nope, logIn = nope, playAsGuest = nope, upgradeGuest = async () => {};
export async function logOut() { /* "Go online" in the menu leaves offline mode (offline-flag.js) */ }
export const friendlyError = e => e?.message || String(e);
export const loginName = () => base?.loginName || "player", shownName = p => (p && (p.displayName || p.username)) || "Player";
// nobody else can see you, so presence is a no-op
export function setPresenceExtra() {}
export function startPresence() {}
export function addBricks(uid, n) { return update(ref(db, "users/" + uid), { bricks: increment(n) }); }
export async function setDisplayName(n) {
  n = String(n || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);
  if (n && n.length < 2) throw new Error("Display names need at least 2 characters.");
  await update(ref(db, "users/" + user.uid), { displayName: n || null });
}
export async function changePassword() { throw new Error("There's no password in offline mode."); }
export async function nextNameChange() { return 0; }
export async function changeUsername(n) {
  n = String(n || "").trim();
  if (!validUsername(n)) throw new Error("Usernames are 3–20 characters: letters, numbers and _ only.");
  await update(ref(db, "users/" + user.uid), { username: n });
}

// ---- the same wrappers as the online file (ghost mode never happens offline, so these just pass through) ----
export const set = _set, remove = _remove, update = _update, push = _push, runTransaction = _runTransaction, onDisconnect = _onDisconnect;

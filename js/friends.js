// Friends: requests, accepting, removing, and finding people by username.
import { db, ref, get, set, update, remove, onValue, dbProblem, query, orderByKey, startAt, endAt, limitToFirst } from "./firebase.js";
import { fixA } from "./avatar.js";
import { toast, esc } from "./ui.js";

export const F = { friends: {}, requests: {}, cache: {} };
let unsubs = [], me = null, myName = "", onChange = () => {}, seenRequests = null;

/** Start listening for my friends and incoming requests. */
export function watchFriends(user, profile, cb) {
  unsubs.forEach(u => u()); unsubs = []; F.friends = {}; F.requests = {}; seenRequests = null;
  me = user; myName = profile?.username || "Player"; onChange = cb || onChange;
  if (!user) return onChange();
  // let other players find me by username (accounts only; guests can still be added from the online list)
  if (!user.isAnonymous && (profile?.handle || profile?.username)) {
    const key = String(profile.handle || profile.username).toLowerCase();   // (handle = your real @username; username = the name shown)
    get(ref(db, `usernames/${key}`)).then(s => { if (s.val() !== user.uid) set(ref(db, `usernames/${key}`), user.uid).catch(() => {}); }).catch(() => {});
  }
  unsubs.push(onValue(ref(db, `friends/${user.uid}`), s => { F.friends = s.val() || {}; onChange(); }, dbProblem));
  unsubs.push(onValue(ref(db, `friendRequests/${user.uid}`), s => {
    F.requests = s.val() || {};
    if (seenRequests) for (const [k, r] of Object.entries(F.requests)) if (!seenRequests.has(k)) toast(`${esc(r.name)} sent you a friend request!`);
    seenRequests = new Set(Object.keys(F.requests));
    onChange();
  }, dbProblem));
}

export const isFriend = uid => !!F.friends[uid];
export const requestCount = () => Object.keys(F.requests).length;

/** Look up someone's public profile (name + avatar), cached. */
export async function lookup(uid) {
  if (F.cache[uid]) return F.cache[uid];
  try {
    const v = (await get(ref(db, `users/${uid}`))).val();
    if (!v) return null;
    return (F.cache[uid] = { uid, name: v.displayName || v.username || "Player", handle: v.username || "", avatar: fixA(v.avatar), guest: !!v.guest });
  } catch { return null; }
}

/** Find a player by exact username. */
export async function findByName(name) {
  name = String(name || "").trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(name)) return null;
  const uid = (await get(ref(db, `usernames/${name}`))).val();
  return uid ? lookup(uid) : null;
}

/**
 * Find players by (part of) their name. Empty text = everyone, A to Z.
 * Returns [{ uid, name, avatar }] — online or not.
 */
export async function searchPeople(text, limit = 40) {
  text = String(text || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
  const found = new Map();
  const take = snap => snap.forEach(c => { if (typeof c.val() === "string" && found.size < limit && (!text || c.key.includes(text))) found.set(c.key, c.val()); });
  try {
    const q = text
      ? query(ref(db, "usernames"), orderByKey(), startAt(text), endAt(text + "\uf8ff"), limitToFirst(limit))
      : query(ref(db, "usernames"), orderByKey(), limitToFirst(limit));
    take(await get(q));
    if (text && found.size < limit) take(await get(query(ref(db, "usernames"), orderByKey(), limitToFirst(800)))); // names that contain the text
  } catch (e) { dbProblem(e); }
  const people = await Promise.all([...found.values()].filter(u => u !== me?.uid).map(lookup));
  return people.filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
}

/** Have I already sent this person a request? */
export async function sentTo(uid) {
  try { return (await get(ref(db, `friendRequests/${uid}/${me.uid}`))).exists(); } catch { return false; }
}

export async function sendRequest(uid, name) {
  if (!me || uid === me.uid) return;
  if (isFriend(uid)) return toast("You're already friends.");
  if (F.requests[uid]) return accept(uid, name); // they already asked me
  try {
    await set(ref(db, `friendRequests/${uid}/${me.uid}`), { name: myName, t: Date.now() });
    toast(`Friend request sent to ${esc(name || "them")}.`);
  } catch (e) {
    if (String(e?.code || e).toUpperCase().includes("PERMISSION")) toast("You've already sent them a request.");
    else dbProblem(e);
  }
}

export async function accept(uid, name) {
  name = name || F.requests[uid]?.name || "Player";
  const now = Date.now();
  try {
    await update(ref(db), {
      [`friends/${me.uid}/${uid}`]: { name, t: now },
      [`friends/${uid}/${me.uid}`]: { name: myName, t: now },
      [`friendRequests/${me.uid}/${uid}`]: null,
    });
    remove(ref(db, `friendRequests/${uid}/${me.uid}`)).catch(() => {});
    toast(`You and ${esc(name)} are now friends!`);
  } catch (e) { dbProblem(e); toast("Couldn't accept. Try again.", "err"); }
}

export async function decline(uid) {
  try { await remove(ref(db, `friendRequests/${me.uid}/${uid}`)); } catch (e) { dbProblem(e); }
}

export async function unfriend(uid) {
  try {
    await update(ref(db), { [`friends/${me.uid}/${uid}`]: null, [`friends/${uid}/${me.uid}`]: null });
    toast("Removed from friends.");
  } catch (e) { dbProblem(e); }
}

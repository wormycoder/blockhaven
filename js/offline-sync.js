// 🔄 Offline progress sync. No imports from the database files on purpose: the caller hands in the Firebase functions.
//   Going offline (while signed in):  pullForOffline() copies your account (Bricks, game saves, avatar, Studio projects, gear)
//                                     into this device's offline storage and remembers what it looked like (the "baseline").
//   Coming back online (signing in):  pushFromOffline() compares the offline copy with the baseline and sends only what you
//                                     changed while offline to your account. Bricks are sent as "+ what you earned" so anything
//                                     you earned online in the meantime isn't lost; saves, avatar, Studio projects: the offline copy wins.
// Offline-only players (no account was ever pulled) have no baseline, so nothing of theirs is ever sent anywhere.
const BASE_KEY = "bh.offlinebase", DB_KEY = "bh.offlinedb";
const IGNORE = new Set(["welcomed", "offline", "bricks", "saves"]);   // (bricks and saves are handled on their own below)

const stable = v => v && typeof v === "object" ? (Array.isArray(v) ? v.map(stable) : Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])]))) : v;
function hash(v) {   // a small fingerprint of a value (cyrb53): equal values give equal fingerprints
  const s = JSON.stringify(stable(v) ?? null);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
const hashMap = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, hash(v)]));
const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } };

/** The account whose copy lives in offline storage: { uid, loginName, username, t, bricks, u, s, st, ge } or null. */
export const readBase = () => read(BASE_KEY);

function diff(base) {
  const db = read(DB_KEY) || {}, uid = base.uid;
  const me = db.users?.[uid] || {}, out = { sets: {}, users: {}, studio: {}, gear: {}, bricks: 0 };
  out.bricks = Math.round((Number(me.bricks) || 0) - (Number(base.bricks) || 0));
  const cmp = (baseH, cur, path, bucket) => {
    for (const k of new Set([...Object.keys(baseH || {}), ...Object.keys(cur || {})])) {
      const now = cur?.[k] === undefined ? null : cur[k];
      if (hash(now) !== (baseH?.[k] ?? hash(null))) bucket[`${path}/${k}`] = now;
    }
  };
  const profile = Object.fromEntries(Object.entries(me).filter(([k]) => !IGNORE.has(k)));
  cmp(base.u, profile, `users/${uid}`, out.users);
  cmp(base.s, me.saves, `users/${uid}/saves`, out.users);
  cmp(base.st, db.studio?.[uid], `studio/${uid}`, out.studio);
  cmp(base.ge, db.gear?.[uid], `gear/${uid}`, out.gear);
  return out;
}
const count = d => Math.abs(d.bricks) ? 1 + Object.keys(d.users).length + Object.keys(d.studio).length + Object.keys(d.gear).length : Object.keys(d.users).length + Object.keys(d.studio).length + Object.keys(d.gear).length;
/** True if there's offline progress that hasn't been sent to the account yet. */
export function hasPending() { const b = readBase(); return !!b && count(diff(b)) > 0; }

/** Copies the signed-in player's account into offline storage. api = { db, ref, get }. Throws if it can't (so the page stays online). */
export async function pullForOffline(api, user, loginName) {
  const old = readBase();
  if (old && old.uid === user.uid && hasPending()) await pushFromOffline(api, user);   // (never overwrite offline progress that hasn't been sent)
  const uid = user.uid, val = async p => (await api.get(api.ref(api.db, p))).val();
  const [me, inv, studio, gear] = await Promise.all([val(`users/${uid}`), val(`inventory/${uid}`), val(`studio/${uid}`), val(`gear/${uid}`)]);
  if (!me) throw new Error("Your account isn't ready yet.");
  const profile = { ...me, welcomed: me.welcomed || Date.now() };   // (offline mode never shows the welcome pop-up)
  const tree = { users: { [uid]: profile } };
  if (inv) tree.inventory = { [uid]: inv };
  if (studio) tree.studio = { [uid]: studio };
  if (gear) tree.gear = { [uid]: gear };
  const { saves, bricks, ...rest } = me;
  const base = { uid, loginName: loginName || "player", username: me.displayName || me.username || "Player", t: Date.now(), bricks: Number(bricks) || 0,
    u: hashMap(Object.fromEntries(Object.entries(rest).filter(([k]) => !IGNORE.has(k)))), s: hashMap(saves), st: hashMap(studio), ge: hashMap(gear) };
  // (write the copy first, then the baseline: if the page dies in between, the old baseline is still the older one)
  localStorage.setItem(DB_KEY, JSON.stringify(tree));
  localStorage.setItem(BASE_KEY, JSON.stringify(base));
  return base;
}

/** Sends what changed offline to the account (only when this is the same account that was copied). api = { db, ref, update, increment }. */
export async function pushFromOffline(api, user) {
  const base = readBase();
  if (!base || base.uid !== user.uid) return { pushed: false };
  const d = diff(base);
  if (!count(d)) { clearOffline(); return { pushed: false }; }
  const parts = [
    ["users", { ...d.users, ...(d.bricks ? { [`users/${base.uid}/bricks`]: api.increment(d.bricks) } : {}) }],
    ["studio", d.studio], ["gear", d.gear],
  ];
  let failed = 0;
  for (const [name, up] of parts) {
    if (!Object.keys(up).length) continue;
    try { await api.update(api.ref(api.db), up); rebase(base, name); }
    catch (e) { failed++; console.warn("offline sync:", name, e); }
  }
  if (failed) return { pushed: false, failed };   // (nothing is thrown away, and parts that did go through are marked as sent so a retry never doubles them)
  clearOffline();
  return { pushed: true, bricks: d.bricks, items: count(d) };
}
// after one part was sent: the baseline now matches the offline copy for that part
function rebase(base, name) {
  const db = read(DB_KEY) || {}, me = db.users?.[base.uid] || {};
  if (name === "users") {
    base.bricks = Number(me.bricks) || 0;
    base.u = hashMap(Object.fromEntries(Object.entries(me).filter(([k]) => !IGNORE.has(k))));
    base.s = hashMap(me.saves);
  } else if (name === "studio") base.st = hashMap(db.studio?.[base.uid]);
  else base.ge = hashMap(db.gear?.[base.uid]);
  try { localStorage.setItem(BASE_KEY, JSON.stringify(base)); } catch { /* ignore */ }
}
/** Forget the offline copy of an account (after it was sent). */
export function clearOffline() { try { localStorage.removeItem(BASE_KEY); localStorage.removeItem(DB_KEY); } catch { /* ignore */ } }

// 🌐 One shared brain per game: everything the buddy learns on anyone's screen makes everyone's buddy better.
//
// How it works (nothing runs on a server: it's just the database and everybody's browser):
//  - The brain is a list of ~800 numbers (the "weights", see rl-brain.js). The shared copy lives at rl/v1/{game}/w/{0..n}.
//  - Your buddy practises on its own copy. About every 45 seconds it compares its copy with the one it last
//    downloaded (that difference is "what I learned since then"), downloads the newest shared copy, adds your
//    difference to it (capped, see below) and saves that. Your buddy keeps everything it learned itself AND adds what
//    other people's buddies taught the shared copy in the meantime. So many people's lessons add up.
//  - Safety (database.rules.json): each number may move at most 0.25 per save, stay between -8 and 8, and you can only
//    save once every 18 seconds, so nobody can wreck the shared brain with one bad save.
//    The owner can wipe a game's brain by deleting rl/v1/{game} in the Firebase console.
//  - The first person to open a game saves the starting numbers. Every browser makes the same ones from the game's
//    name, so it doesn't matter who goes first.
import { db, ref, get, update, increment, serverTimestamp } from "./firebase.js";
import { Brain, hashStr } from "./rl-brain.js";
import { OBS, ACTIONS } from "./rl-env.js";

const MAX_STEP = 0.2;
export const safeId = id => String(id || "game").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 40) || "game";
const base = g => `rl/v1/${safeId(g)}`;
const toArr = (v, n) => { if (!v) return null; const a = new Float32Array(n); for (let i = 0; i < n; i++) { const x = Array.isArray(v) ? v[i] : v[String(i)]; if (typeof x !== "number") return null; a[i] = x; } return a; };

/** The brain everyone in a game starts from (same on every browser). */
export function startingWeights(gameId) { return new Brain(OBS, ACTIONS, hashStr("bh-rl:" + safeId(gameId))).w; }

/** Download the shared brain: { w: Float32Array | null (nobody has saved yet), steps: how much practice it has had }. */
export async function pullShared(gameId, n) {
  const s = (await get(ref(db, base(gameId)))).val() || {};
  return { w: toArr(s.w, n), steps: +s.steps || 0 };
}

/**
 * Save what this browser learned. local = the brain's weights now, from = the shared copy it started from,
 * steps = how many practice steps it did since the last save. Returns { w: the shared weights after your save,
 * g: the shared weights just BEFORE it (so you can see what others added), steps }.
 */
export async function pushShared(gameId, uid, local, from, steps) {
  const n = local.length, cur = await pullShared(gameId, n);
  const g = cur.w || startingWeights(gameId), out = new Float32Array(n), up = {};
  for (let i = 0; i < n; i++) {
    let d = local[i] - from[i]; if (!isFinite(d)) d = 0;
    d = Math.max(-MAX_STEP, Math.min(MAX_STEP, d));
    const v = Math.max(-7.9, Math.min(7.9, g[i] + d)); out[i] = v;
    if (!cur.w || Math.abs(v - g[i]) > 1e-5) up[`${base(gameId)}/w/${i}`] = +v.toFixed(5);
  }
  if (Object.keys(up).length) {
    up[`${base(gameId)}/last/${uid}`] = serverTimestamp();
    if (steps > 0) up[`${base(gameId)}/steps`] = increment(Math.min(5000000, Math.round(steps)));
    await update(ref(db), up);
  }
  return { w: out, g, steps: cur.steps + steps };
}

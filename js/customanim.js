// 🎬 Player-made animations (from the Animation Editor, animator.html) and how avatars play them.
//
// An animation is a list of KEYFRAMES. Each keyframe says, at one moment (t, in seconds), how much each joint
// is turned (degrees) and how far it is moved (avatar units): { t, p: { torso: [x, y, z], head: [x, y, z, mx, my, mz], armL: [...], ... } }.
// "torso" is the whole body. The 3 moves are optional: with them a part can go anywhere, even off the body.
// In between two keyframes the game blends smoothly from one pose to the next ("tweening").
//
//   clip  = { len, loop, keys: [...] }                         one animation
//           + ls, le (optional): a LOOP SECTION from ls to le seconds. The animation plays from the start once, and
//             every time it reaches le it goes back to ls, forever (so it can move into a pose, then keep repeating
//             a move there). The keyframes in the section blend back into the section's first keyframe, the same
//             way a whole looping animation blends back into its first keyframe.
//   emote = { k: "emote", clip }                               played from the emote menu
//   pack  = { k: "pack", idle: clip, walk: clip, air: clip }   how you stand, walk and jump in every 3D game
//
// They're sold in the Marketplace as items of type "emote" / "anim" (market/items/{id}/anim holds the data).
// In games they're called "m:{itemId}", so other players' games can load the same item and see it too.
import { EMOTES } from "./emotes.js";
import { ANIM_PACKS } from "./animpacks.js";
import { poseJoint } from "./avatar3d.js";

export const JOINTS = ["torso", "head", "armL", "armR", "legL", "legR"];
export const JOINT_NAMES = { torso: "Whole body", head: "Head", armL: "Right arm", armR: "Left arm", legL: "Right leg", legR: "Left leg" };   // (armL is on the character's right side)
const D2R = Math.PI / 180;
const num = (v, lo, hi, d = 0) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };

/** Make any (maybe broken or hacked) clip safe to use. Firebase turns arrays into objects, so accept both. */
export function cleanClip(c) {
  const len = num(c?.len, 0.2, 30, 2);
  const keys = Object.values(c?.keys || {}).slice(0, 200).map(k => {
    const p = {};
    // each joint: 3 turns (degrees), then optionally 3 moves (avatar units; any part can go anywhere, even off the body)
    for (const j of JOINTS) {
      const v = Object.values(k?.p?.[j] || {}), r = [num(v[0], -720, 720), num(v[1], -720, 720), num(v[2], -720, 720)];
      const m = [num(v[3], -20, 20), num(v[4], -20, 20), num(v[5], -20, 20)];
      p[j] = m.some(x => x) ? [...r, ...m] : r;
    }
    const e = EASES[k?.e] ? k.e : undefined;   // (how this keyframe blends into the next one; see EASES)
    return e && e !== "smooth" ? { t: num(k?.t, 0, len), p, e } : { t: num(k?.t, 0, len), p };
  }).sort((a, b) => a.t - b.t);
  if (!keys.length) keys.push({ t: 0, p: restPose() });
  // speed: how fast it plays in games (1 = normal, 0.5 = half speed, 2 = double). Any number from 0.01 to 20.
  const speed = Math.round(num(c?.speed, 0.01, 20, 1) * 1000) / 1000;
  const out = speed !== 1 ? { len, loop: !!c?.loop, keys, speed } : { len, loop: !!c?.loop, keys };
  // 🔁 the loop section (only if it's a real stretch of time inside the animation)
  const ls = Math.round(num(c?.ls, 0, len, -1) * 100) / 100, le = Math.round(num(c?.le, 0, len, -1) * 100) / 100;
  if (ls >= 0 && le - ls >= 0.05) { out.ls = ls; out.le = le; out.loop = false; }
  return out;
}
/** Does this clip have a loop section (part of it repeats forever)? */
export const loopsPart = c => !!c && c.le - c.ls >= 0.05;
export const restPose = () => Object.fromEntries(JOINTS.map(j => [j, [0, 0, 0]]));
export function cleanAnim(a) {
  if (a?.k === "pack") return { k: "pack", idle: cleanClip(a.idle), walk: cleanClip(a.walk), air: cleanClip(a.air) };
  return { k: "emote", clip: cleanClip(a?.clip) };
}

/** Interpolation: how a keyframe blends into the next one. Each takes f (0 → 1, how far between the two
 *  keyframes we are) and gives back how far the pose has moved (0 = still the first pose, 1 = the next pose).
 *  Some go past 1 for a moment (back, elastic) so the move overshoots and settles, like a cartoon. */
export const EASES = {
  smooth: { n: "Smooth", f: f => f * f * (3 - 2 * f) },                     // starts slow, ends slow (the default)
  linear: { n: "Linear", f: f => f },                                       // the same speed the whole way
  in: { n: "Ease in", f: f => f * f * f },                                  // starts slow, ends fast
  out: { n: "Ease out", f: f => 1 - (1 - f) ** 3 },                         // starts fast, ends slow
  constant: { n: "Constant (snap)", f: f => (f < 1 ? 0 : 1) },              // holds the pose, then jumps
  back: { n: "Overshoot", f: f => { const c = 1.70158; return 1 + (c + 1) * (f - 1) ** 3 + c * (f - 1) ** 2; } },
  bounce: { n: "Bounce", f: f => { const n = 7.5625, d = 2.75; if (f < 1 / d) return n * f * f; if (f < 2 / d) return n * (f -= 1.5 / d) * f + 0.75; if (f < 2.5 / d) return n * (f -= 2.25 / d) * f + 0.9375; return n * (f -= 2.625 / d) * f + 0.984375; } },
  elastic: { n: "Elastic", f: f => (f === 0 || f === 1 ? f : 2 ** (-10 * f) * Math.sin((f * 10 - 0.75) * (2 * Math.PI) / 3) + 1) },
};

/** The pose at time t: find the two keyframes around t and blend between them (using the first one's interpolation). */
export function samplePose(clip, t) {
  // 🔁 a loop section: once we're past its start, fold the time back into it, and blend between just its keyframes
  // (times shifted so the section starts at 0, so it's like a little looping animation of its own)
  if (loopsPart(clip) && t >= clip.ls) {
    const ls = clip.ls, n = clip.le - ls, tt = (t - ls) % n;
    const inside = clip.keys.filter(k => k.t >= ls - 1e-6 && k.t < clip.le - 1e-6).map(k => ({ ...k, t: k.t - ls }));
    if (inside.length) return blendKeys(inside, tt, n, true);
    return blendKeys(clip.keys, ls + tt, clip.len, false);   // (no keyframes in it: just whatever is there)
  }
  return blendKeys(clip.keys, t, clip.len, clip.loop);
}
/** Blend keyframes ks (sorted by time) at time t, in an animation len long that does or doesn't loop. */
function blendKeys(ks, t, len, loop) {
  const clip = { len, loop };
  if (clip.loop) t = ((t % clip.len) + clip.len) % clip.len; else t = Math.max(0, Math.min(clip.len, t));
  if (ks.length === 1 || t <= ks[0].t && !clip.loop) return ks[0].p;
  let a = ks[ks.length - 1], b = ks[0], span, f;
  const i = ks.findIndex(k => k.t > t);
  if (i === -1) {                                        // after the last keyframe
    if (!clip.loop) return a.p;
    span = clip.len - a.t + b.t; f = span > 0 ? (t - a.t) / span : 0;   // loops: blend back into the first keyframe
  } else if (i === 0) {                                  // before the first keyframe (only when looping)
    a = ks[ks.length - 1]; b = ks[0]; span = clip.len - a.t + b.t; f = span > 0 ? (t + clip.len - a.t) / span : 0;
  } else { a = ks[i - 1]; b = ks[i]; span = b.t - a.t; f = span > 0 ? (t - a.t) / span : 0; }
  const s = (EASES[a.e] || EASES.smooth).f(f);           // the first keyframe's interpolation (smooth if it has none)
  const out = {};
  for (const j of JOINTS) {
    const A = a.p[j] || [], B = b.p[j] || [], moved = A.length > 3 || B.length > 3;
    out[j] = (moved ? [0, 1, 2, 3, 4, 5] : [0, 1, 2]).map(n => (A[n] || 0) + ((B[n] || 0) - (A[n] || 0)) * s);
  }
  return out;
}

/** Put a pose on an avatar model (see avatar3d.js). k < 1 eases toward it instead of snapping. */
export function applyPose(model, pose, k = 1) {
  const u = model.userData;
  for (const j of JOINTS) poseJoint(u, j, pose[j] || (j === "torso" ? [0, 0, 0] : null), k);
}

// ---------------------------------------------------------------- loading + registering
const loaded = new Map();   // "m:id" -> Promise<boolean>
/** Make "m:{id}" usable as an emote / animation pack from its (cleaned) data. */
export function registerAnim(name, anim, info = {}) {
  const a = cleanAnim(anim);
  if (a.k === "emote") {
    const clip = a.clip;
    const sp = clip.speed || 1;   // (a faster emote finishes sooner: its length in real seconds is len / speed)
    // Like Roblox, an emote is a layer on top of your animation pack: it only moves the joints it really animates
    // (the rest keep doing what your pack does), and its whole-body turn and move are added to the pack's.
    // So an emote that waves an arm keeps an upside-down pack upside down.
    const used = JOINTS.filter(j => clip.keys.some(k => (k.p[j] || []).some(v => Math.abs(v) > 1e-6)));
    // (an emote with a loop section never ends: len Infinity, so games keep giving it the real time since it
    // started (time % Infinity = time), and samplePose does the looping)
    EMOTES[name] = { len: loopsPart(clip) ? Infinity : clip.len / sp, loop: clip.loop || loopsPart(clip), custom: true, n: info.n, pose: (u, t) => {
      const P = samplePose(clip, t * sp);
      for (const j of used) {
        if (j !== "torso") { poseJoint(u, j, P[j], 1); continue; }
        const base = u._packTorso || [0, 0, 0, 0, 0, 0], v = P.torso || [];
        poseJoint(u, "torso", [0, 1, 2, 3, 4, 5].map(i => (base[i] || 0) + (v[i] || 0)), 1);
      }
    } };
  } else {
    ANIM_PACKS[name] = {
      n: info.n || "Custom", e: "🎬", custom: true,
      // full poses (all three turns of every joint), unlike the built-in packs
      idle: t => samplePose(a.idle, t * (a.idle.speed || 1)), walk: p => samplePose(a.walk, (p / 11) * (a.walk.speed || 1)), air: t => samplePose(a.air, t * (a.air.speed || 1)),
    };
  }
  return a.k;
}
export const isCustom = name => typeof name === "string" && /^m:[\w-]{4,40}$/.test(name);
/** Load a player-made animation from the Marketplace (once). Resolves true when it's ready to play. */
export function ensureAnim(name) {
  if (!isCustom(name)) return Promise.resolve(!!(EMOTES[name] || ANIM_PACKS[name]));
  if (EMOTES[name] || ANIM_PACKS[name]) return Promise.resolve(true);
  if (!loaded.has(name)) loaded.set(name, (async () => {
    try {
      const { db, ref, get } = await import("./firebase.js");
      const it = (await get(ref(db, `market/items/${name.slice(2)}`))).val();
      if (!it || !it.anim || (it.type !== "anim" && it.type !== "emote")) return false;
      registerAnim(name, it.anim, { n: it.name });
      return true;
    } catch { loaded.delete(name); return false; }
  })());
  return loaded.get(name);
}

/** Starting points for the editor: sample a built-in emote into keyframes. */
export function clipFromEmote(name, model, steps = 8) {
  const e = EMOTES[name];
  if (!e || e.custom) return null;
  const u = model.userData, keys = [];
  for (let i = 0; i <= steps; i++) {
    const t = (e.len * i) / steps;
    for (const j of JOINTS) { const l = u[j === "head" ? "head" : j]; if (l) l.rotation.set(0, 0, 0); }
    e.pose(u, t);
    const p = {};
    for (const j of JOINTS) { const l = u[j === "head" ? "head" : j]; p[j] = l ? [l.rotation.x / D2R, l.rotation.y / D2R, l.rotation.z / D2R].map(v => Math.round(v * 10) / 10) : [0, 0, 0]; }
    keys.push({ t: Math.round(t * 100) / 100, p });
  }
  for (const j of JOINTS) { const l = u[j === "head" ? "head" : j]; if (l) l.rotation.set(0, 0, 0); }
  return { len: e.len, loop: !!e.loop, keys: e.loop ? keys.slice(0, -1) : keys };
}

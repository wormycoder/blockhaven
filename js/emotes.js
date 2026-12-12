import { syncHead, relaxPose } from "./avatar3d.js";
// Built-in avatar animations ("emotes") that scripts can play with an Animation whose AnimationId is "blockhaven://name".
// Real Roblox animation ids can't be downloaded here, but Roblox's own default emote ids are mapped to these.
// Each emote poses the arms and legs (the avatar's limbs swing from the shoulder / hip, see avatar3d.js).
// x: swing forward (negative) / back, z: lift sideways (side = +1 or -1 depending on the arm).

export const EMOTES = {
  wave: { len: 2, pose(u, t) { lift(u.armR, 2.6 + Math.sin(t * 10) * 0.35); } },
  point: { len: 1.6, pose(u) { swing(u.armR, -1.55); } },
  cheer: { len: 2, pose(u, t) { lift(u.armL, 2.75 + Math.sin(t * 12) * 0.15); lift(u.armR, 2.75 + Math.sin(t * 12 + 1) * 0.15); } },
  salute: { len: 1.6, pose(u) { swing(u.armR, -2.35); u.armR.rotation.z = -side(u.armR) * 0.7; } },
  shrug: { len: 1.4, pose(u, t) { const k = Math.min(1, t * 4); lift(u.armL, 0.6 * k); lift(u.armR, 0.6 * k); swing(u.armL, -0.4 * k); swing(u.armR, -0.4 * k); } },
  laugh: { len: 2, pose(u, t) { for (const a of [u.armL, u.armR]) { swing(a, -0.7 + Math.sin(t * 22) * 0.12); a.rotation.z = -side(a) * 0.35; } } },
  clap: { len: 2, pose(u, t) { const k = Math.abs(Math.sin(t * 9)); for (const a of [u.armL, u.armR]) { swing(a, -1.3); a.rotation.z = -side(a) * (0.05 + 0.35 * (1 - k)); } } },
  dance: { len: 3, loop: true, pose(u, t) {
    lift(u.armL, 1.2 + Math.sin(t * 8) * 0.9); lift(u.armR, 1.2 + Math.sin(t * 8 + Math.PI) * 0.9);
    u.legL.rotation.x = Math.sin(t * 8) * 0.35; u.legR.rotation.x = -Math.sin(t * 8) * 0.35;
  } },
  dance2: { len: 3, loop: true, pose(u, t) {
    swing(u.armL, -1.2 + Math.sin(t * 10) * 0.6); swing(u.armR, -1.2 + Math.sin(t * 10 + Math.PI) * 0.6);
    u.legL.rotation.z = Math.max(0, Math.sin(t * 5)) * 0.5 * side(u.legL);
  } },
  dance3: { len: 3, loop: true, pose(u, t) {
    lift(u.armL, 1.55); lift(u.armR, 1.55);
    swing(u.armL, Math.sin(t * 6) * 0.8); swing(u.armR, -Math.sin(t * 6) * 0.8);
    u.legL.rotation.x = Math.max(0, Math.sin(t * 6)) * -1.1; u.legR.rotation.x = Math.max(0, -Math.sin(t * 6)) * -1.1;
  } },
  jumpingjacks: { len: 1, loop: true, pose(u, t) {
    const k = (Math.sin(t * Math.PI * 2 - Math.PI / 2) + 1) / 2;
    lift(u.armL, k * 2.8); lift(u.armR, k * 2.8);
    u.legL.rotation.z = side(u.legL) * k * 0.4; u.legR.rotation.z = side(u.legR) * k * 0.4;
  } },
  sit: { len: 1, loop: true, pose(u) { u.legL.rotation.x = u.legR.rotation.x = -1.5; swing(u.armL, -0.5); swing(u.armR, -0.5); } },
  punch: { len: 0.45, pose(u, t) { swing(u.armR, -1.57 * Math.sin(Math.min(1, t / 0.45) * Math.PI)); } },
  swing: { len: 0.5, pose(u, t) { const k = Math.min(1, t / 0.5); swing(u.armR, -2.6 + k * 2.4); } },
  // turning a hand crank (Dropper Tycoon): the right arm reaches forward and goes round in a circle once per turn,
  // the left arm steadies, and the body leans in a little
  crank: { len: 0.6, pose(u, t) {
    const a = (t / 0.6) * Math.PI * 2, k = Math.min(1, t * 8, (0.6 - t) * 8 + 0.35);
    swing(u.armR, (-1.25 + Math.sin(a) * 0.42) * k); u.armR.rotation.z = -side(u.armR) * (0.12 + Math.cos(a) * 0.22) * k;
    swing(u.armL, -0.55 * k); lift(u.armL, 0.15 * k);
    u.legL.rotation.x = -0.12 * k; u.legR.rotation.x = 0.1 * k;
  } },
  idle: { len: 2, loop: true, pose(u, t) { swing(u.armL, Math.sin(t * 2) * 0.05); swing(u.armR, -Math.sin(t * 2) * 0.05); } },
  // Marketplace emotes (see animpacks.js)
  floss: { len: 2, loop: true, pose(u, t) {
    const k = Math.sin(t * 9), s = side(u.armL);
    swing(u.armL, k * 0.55); swing(u.armR, k * 0.55);
    u.armL.rotation.z = s * (0.25 + 0.25 * k); u.armR.rotation.z = -s * (0.25 - 0.25 * k);
    u.legL.rotation.z = side(u.legL) * Math.max(0, -k) * 0.15; u.legR.rotation.z = side(u.legR) * Math.max(0, k) * 0.15;
  } },
  robotdance: { len: 2, loop: true, pose(u, t) {
    const step = Math.floor(t * 4) % 4;
    swing(u.armL, [-1.57, -0.8, 0, -0.8][step]); swing(u.armR, [0, -0.8, -1.57, -0.8][step]);
    u.legL.rotation.x = step === 1 ? -0.3 : 0; u.legR.rotation.x = step === 3 ? -0.3 : 0;
  } },
  flex: { len: 2.4, pose(u, t) { const k = Math.min(1, t * 5); lift(u.armL, 1.57 * k); lift(u.armR, 1.57 * k); u.armL.rotation.y = -side(u.armL) * 1.2 * k; u.armR.rotation.y = -side(u.armR) * 1.2 * k; } },
  bow: { len: 2, pose(u, t) { const k = Math.sin(Math.min(1, t / 2) * Math.PI); swing(u.armL, -0.9 * k); u.armL.rotation.z = -side(u.armL) * 0.6 * k; swing(u.armR, 0.5 * k); if (u.head) u.head.rotation.x = 0.5 * k; } },
  headbang: { len: 2, loop: true, pose(u, t) { if (u.head) u.head.rotation.x = Math.max(0, Math.sin(t * 14)) * 0.45; lift(u.armL, 2.7); lift(u.armR, 0.3); swing(u.armR, -1 + Math.sin(t * 14) * 0.3); } },
};

// Roblox's own default emote ids, so scripts copied from Roblox still do something
export const ROBLOX_EMOTE_IDS = {
  507770239: "wave", 507770453: "point", 507770677: "cheer", 507770818: "laugh", 507771019: "dance", 507776043: "dance2", 507777268: "dance3",
  3360689775: "salute", 3360692915: "tilt", 3576968026: "shrug", 3333499508: "clap",
};

/** Which built-in emote an AnimationId means (or null). */
export function emoteName(id) {
  const s = String(id || "").trim();
  let m = s.match(/^blockhaven:\/\/(\w+)/i);
  if (m && EMOTES[m[1].toLowerCase()]) return m[1].toLowerCase();
  m = s.match(/(\d{5,})/);
  if (m && EMOTES[ROBLOX_EMOTE_IDS[m[1]]]) return ROBLOX_EMOTE_IDS[m[1]];
  return null;
}

const side = limb => (limb.position.x >= 0 ? 1 : -1);
function lift(arm, a) { arm.rotation.z = side(arm) * a; }
function swing(limb, a) { limb.rotation.x = a; }

/** Pose an avatar for emote `name` at time t (seconds since it started). Call after the walk animation. */
export function poseEmote(model, name, t) {
  const e = EMOTES[name];
  if (!e) return;
  const u = model.userData;
  if (!e.custom) for (const limb of [u.armL, u.armR, u.legL, u.legR]) { limb.rotation.order = "XYZ"; limb.rotation.z = 0; limb.rotation.y = 0; }
  e.pose(u, t);
  syncHead(model);   // hair and face follow the head
}
/** Undo the sideways lift when an emote ends (the walk animation only swings forward and back). */
export function clearEmote(model) {
  const u = model.userData;
  // animated every frame (animateAvatar)? then it eases back to the animation pack by itself: snapping everything
  // straight here would flip an upside-down pack upright for a moment
  if (u._animated) return;
  relaxPose(u, 1);   // (player-made emotes can turn the whole body and move parts off it)
  for (const limb of [u.armL, u.armR, u.legL, u.legR]) { limb.rotation.z = 0; limb.rotation.y = 0; }
  if (u.head) u.head.rotation.set(0, 0, 0);   // (all 3 ways: an emote that turned or tilted the head used to leave it stuck sideways)
  syncHead(model);
}

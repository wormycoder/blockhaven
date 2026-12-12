// Animation packs and emotes sold in the Marketplace. These are made by Blockhaven (hard-coded here),
// so players can't create them. Buying one is stored like a gamepass of the "_shop" game:
// users/{uid}/passes/_shop/anim_ninja = true (the Bricks go to the site owners).
// The animation pack you're using is saved on your avatar (avatar.anim), so everyone in a game sees it.
//
// ---------------------------------------------------------------- how a pack works
// A pack is 5 poses, and animateAvatar() (avatar3d.js) blends between them smoothly:
//   idle(t)  standing still (t = time in seconds, for breathing, looking around...)
//   walk(p)  walking (p = step timer: one full stride every 2π, so sin(p) swings the legs)
//   jump(t)  going up in a jump        fall(t)  coming down
//   land(k)  added for a moment when you land (k goes from 1 down to 0)
// Optional: cadence (how fast the steps are, default 11), plant (0 = don't keep the feet on the ground,
// for floating packs).
//
// A pose says how far each joint is turned, in degrees:
//   b  = the whole body: [lean forward, turn, tilt sideways, move x, move up/down, move z]  (moves are in avatar units)
//   h  = head:           [nod down, turn, tilt]
//   rA / lA = right / left arm:  [swing back (negative = forward, -180 = straight up), lift out to the side, twist]
//   rL / lL = right / left leg:  [swing back (negative = forward), out to the side, twist]
// Anything left out is 0. Two things happen on their own so poses are easier to write:
//   - when the legs swing out, the body is lowered so the feet stay on the ground (instead of floating);
//   - when the body leans, the legs are turned back the other way so they stay under you.

const s = Math.sin, c = Math.cos, ab = Math.abs, pos = v => Math.max(0, v);

/** The normal animation (no pack): a nicer version of the classic blocky walk. */
export const DEFAULT_ANIM = {
  cadence: 11,
  idle: t => ({ b: [0, 0, 0, 0, s(t * 1.8) * 0.012], h: [s(t * 0.7) * 2, s(t * 0.37) * 7, 0], rA: [s(t * 1.8) * 2.5, 3], lA: [-s(t * 1.8) * 2.5, 3] }),
  walk: p => ({ b: [4, s(p) * 5, 0], h: [-2, -s(p) * 4, 0], rL: [-s(p) * 42], lL: [s(p) * 42], rA: [s(p) * 40, 4], lA: [-s(p) * 40, 4] }),
  jump: () => ({ b: [-4], h: [-6], rA: [-165, 8], lA: [-165, 8], rL: [-22], lL: [10] }),
  fall: t => ({ b: [6], h: [8], rA: [-140 + s(t * 9) * 6, 22], lA: [-140 - s(t * 9) * 6, 22], rL: [-15, 6], lL: [15, 6] }),
  land: k => ({ b: [10 * k, 0, 0, 0, -0.16 * k], h: [8 * k], rA: [-15 * k, 14 * k], lA: [-15 * k, 14 * k] }),
};

export const ANIM_PACKS = {
  ninja: {
    n: "Ninja", e: "🥷", price: 150, d: "A low guard stance, a sprint with your arms swept back, tucked flips and a crouching landing.",
    cadence: 13,
    idle: t => ({ b: [10, 15, 0, 0, -0.1 + s(t * 3) * 0.015], h: [-6, -14, 0], rA: [-55, 20, 25], lA: [30, 15, -10], rL: [-22, 8], lL: [18, 6] }),
    walk: p => ({ b: [22, s(p) * 8, 0, 0, -0.06], h: [-16, -s(p) * 5, 0], rL: [-s(p) * 60], lL: [s(p) * 60], rA: [75 + s(p * 2) * 5, 14], lA: [75 - s(p * 2) * 5, 14] }),
    jump: () => ({ b: [-12], h: [10], rL: [-75], lL: [-55], rA: [-35, 50], lA: [-35, 50] }),
    fall: t => ({ b: [15], h: [-10], rA: [20, 72 + s(t * 6) * 4], lA: [20, 72 - s(t * 6) * 4], rL: [-25, 15], lL: [25, 15] }),
    land: k => ({ b: [28 * k, 0, 0, 0, -0.32 * k], h: [-15 * k], rA: [40 * k, 35 * k], lA: [40 * k, 35 * k], rL: [-10 * k, 10 * k], lL: [10 * k, 10 * k] }),
  },
  zombie: {
    n: "Zombie", e: "🧟", price: 120, d: "Arms out, head lolling, a limping shuffle that drags one leg. Braaains.",
    cadence: 6,
    idle: t => ({ b: [6, 0, s(t * 0.9) * 5], h: [12 + s(t * 0.7) * 6, s(t * 0.5) * 10, 14 + s(t * 0.9) * 6], rA: [-88 + s(t * 1.3) * 4, 4], lA: [-82 + s(t * 1.3 + 1) * 4, -2], rL: [0, 3], lL: [3, 2] }),
    walk: p => ({ b: [10, s(p) * 6, s(p) * 8], h: [14, s(p) * 8, 18 - s(p) * 6], rL: [-s(p) * 30], lL: [s(p) * 16 + 6, 0, 8], rA: [-90 + s(p) * 6, 4], lA: [-80 - s(p) * 6, 0] }),
    jump: t => ({ h: [-20], rA: [-150 + s(t * 14) * 15, 20], lA: [-140 - s(t * 14) * 15, 20], rL: [-25], lL: [20] }),
    fall: () => ({ h: [-25, 0, 20], rA: [-110, 40], lA: [-95, 30], rL: [20, 10], lL: [-10, 10] }),
    land: k => ({ b: [18 * k, 0, 10 * k, 0, -0.2 * k], h: [25 * k] }),
  },
  robot: {
    n: "Robot", e: "🤖", price: 120, d: "Stiff, clicking steps, a head that scans the room and rocket-boot jumps.",
    cadence: 8,
    idle: t => ({ h: [0, [0, 35, 0, -35][Math.floor(t * 0.7) % 4], 0], rA: [-90 + (Math.floor(t * 2) % 2) * 4, 0], lA: [-90, 0] }),
    walk: p => { const k = Math.sign(s(p)); return { b: [0, k * 6, 0, 0, -0.03 * ab(k)], h: [0, -k * 6, 0], rL: [-k * 28], lL: [k * 28], rA: [-90 + k * 15], lA: [-90 - k * 15] }; },
    jump: () => ({ h: [-10], rA: [0, 10], lA: [0, 10] }),
    fall: () => ({ rA: [0, 90], lA: [0, 90], rL: [0, 10], lL: [0, 10] }),
    land: k => ({ b: [0, 0, 0, 0, -0.12 * k], rA: [-40 * k], lA: [-40 * k] }),
  },
  superhero: {
    n: "Superhero", e: "🦸", price: 250, d: "Hands on hips, chest out. Fist to the sky when you jump, fly flat when you fall, and a hero landing.",
    cadence: 10,
    idle: t => ({ b: [-6, 0, 0, 0, s(t * 1.5) * 0.01], h: [-8, s(t * 0.4) * 10, 0], rA: [20, 38, -30], lA: [20, 38, -30], rL: [0, 8], lL: [0, 8] }),
    walk: p => ({ b: [-4, s(p) * 6], h: [-6], rL: [-s(p) * 44], lL: [s(p) * 44], rA: [s(p) * 30, 8], lA: [-s(p) * 30, 8] }),
    jump: () => ({ b: [-8], h: [-15], rA: [-178, 5], lA: [30, 15], rL: [-35], lL: [15] }),
    fall: () => ({ b: [60], h: [-45], rA: [-175, 0], lA: [20, 10], rL: [0, 4], lL: [12, 4] }),
    land: k => ({ b: [32 * k, 0, 0, 0, -0.36 * k], h: [10 * k], rL: [-50 * k], lL: [45 * k], rA: [40 * k, 25 * k], lA: [-30 * k, 10 * k] }),
  },
  cartoony: {
    n: "Cartoony", e: "🎨", price: 100, d: "Hops in every step, huge arm swings, a tapping foot and windmilling arms when you fall.",
    cadence: 12,
    idle: t => ({ b: [0, 0, s(t * 3) * 5, 0, ab(s(t * 3)) * 0.06], h: [s(t * 6) * 4, 0, -s(t * 3) * 8], rA: [s(t * 3) * 12, 18 + s(t * 6) * 5], lA: [-s(t * 3) * 12, 18 - s(t * 6) * 5], rL: [0, 3], lL: [-ab(s(t * 3)) * 14, 3] }),
    walk: p => ({ b: [8, s(p) * 12, -s(p) * 6, 0, ab(s(p)) * 0.14], h: [-4, -s(p) * 10, s(p) * 8], rL: [-s(p) * 65], lL: [s(p) * 65], rA: [s(p) * 80, 22], lA: [-s(p) * 80, 22] }),
    jump: () => ({ b: [-8, 0, 0, 0, 0.1], h: [-12], rA: [-175, 25], lA: [-175, 25], rL: [-55], lL: [-35] }),
    fall: t => ({ h: [0, 0, s(t * 16) * 10], rA: [-90 + s(t * 16) * 90, 40], lA: [-90 - s(t * 16) * 90, 40], rL: [s(t * 14) * 45], lL: [-s(t * 14) * 45] }),
    land: k => ({ b: [12 * k, 0, 0, 0, -0.36 * k], h: [20 * k], rA: [0, 60 * k], lA: [0, 60 * k] }),
  },
  levitation: {
    n: "Levitation", e: "🧘", price: 200, d: "Float above the ground with your legs together and glide instead of walking.",
    cadence: 4, plant: 0,
    idle: t => ({ b: [-3, 0, s(t * 0.9) * 3, 0, 0.28 + s(t * 1.6) * 0.06], h: [-5 + s(t * 0.8) * 4, s(t * 0.5) * 8], rA: [10, 40 + s(t * 1.6) * 6], lA: [10, 40 + s(t * 1.6 + 1) * 6], rL: [12, 2], lL: [16, -1] }),
    walk: p => ({ b: [14, 0, s(p) * 3, 0, 0.26 + s(p * 2) * 0.03], h: [-12], rA: [30, 32 + s(p) * 5], lA: [30, 32 - s(p) * 5], rL: [25], lL: [30] }),
    jump: () => ({ b: [-6, 0, 0, 0, 0.2], rA: [-20, 70], lA: [-20, 70], rL: [10], lL: [14] }),
    fall: t => ({ b: [0, 0, 0, 0, 0.2], rA: [0, 60 + s(t * 3) * 8], lA: [0, 60 + s(t * 3 + 1) * 8], rL: [20], lL: [20] }),
    land: k => ({ b: [4 * k, 0, 0, 0, -0.08 * k] }),
  },
  stylish: {
    n: "Stylish", e: "😎", price: 150, d: "A swagger with your shoulders, one hand chilling, and nodding to a beat only you can hear.",
    cadence: 9,
    idle: t => ({ b: [-2, 6, -4 + s(t * 1.2) * 1.5, 0.04], h: [-4 + pos(s(t * 4)) * 6, -10, 4], rA: [5, 4, -10], lA: [-10, 14, 20], rL: [0, 6], lL: [-6, -2] }),
    walk: p => ({ b: [-3, s(p) * 10, -s(p) * 5], h: [-2 + ab(s(p)) * 5, -s(p) * 6, s(p) * 4], rL: [-s(p) * 36, 4], lL: [s(p) * 36, 4], rA: [s(p) * 28, 10, -10], lA: [8, 6, -20] }),
    jump: () => ({ b: [-6, 15], rA: [-60, 20], lA: [-150, 25], rL: [-45], lL: [10] }),
    fall: () => ({ h: [-10, 15], rA: [-30, 45], lA: [-160, 20], rL: [-20], lL: [20] }),
    land: k => ({ b: [6 * k, 10 * k, 0, 0, -0.12 * k] }),
  },
  toy: {
    n: "Toy", e: "🧸", price: 100, d: "A wind-up waddle: stiff little steps, rocking side to side, arms flapping out.",
    cadence: 9,
    idle: t => ({ b: [0, 0, s(t * 2.5) * 3], h: [0, 0, s(t * 2.5) * 5], rA: [0, 12 + ab(s(t * 2.5)) * 10], lA: [0, 12 + ab(s(t * 2.5)) * 10] }),
    walk: p => ({ b: [0, 0, s(p) * 12], h: [0, 0, -s(p) * 8], rL: [-s(p) * 25], lL: [s(p) * 25], rA: [0, 20 + pos(s(p)) * 45], lA: [0, 20 + pos(-s(p)) * 45] }),
    jump: () => ({ rA: [0, 80], lA: [0, 80] }),
    fall: t => ({ rA: [-20, 85 + s(t * 20) * 5], lA: [-20, 85 - s(t * 20) * 5] }),
    land: k => ({ b: [0, 0, s(k * 20) * 8 * k, 0, -0.1 * k] }),
  },
  // ---- new in v3.17 ----
  astronaut: {
    n: "Astronaut", e: "🧑‍🚀", price: 200, d: "Moon gravity: slow bounding hops, arms out for balance and floaty pedalling jumps.",
    cadence: 5, plant: 0.5,
    idle: t => ({ b: [4, 0, 0, 0, s(t * 1.2) * 0.03], h: [-4, s(t * 0.4) * 15], rA: [-10, 25], lA: [-10, 25], rL: [0, 6], lL: [0, 6] }),
    walk: p => ({ b: [12, 0, 0, 0, ab(s(p)) * 0.45], h: [-6], rL: [-s(p) * 32, 6], lL: [s(p) * 32, 6], rA: [-20 + s(p) * 20, 35], lA: [-20 - s(p) * 20, 35] }),
    jump: () => ({ b: [-4], rA: [-40, 50], lA: [-40, 50], rL: [-30, 8], lL: [10, 8] }),
    fall: t => ({ rL: [s(t * 3) * 30, 8], lL: [-s(t * 3) * 30, 8], rA: [-30 + s(t * 2) * 10, 55], lA: [-30 - s(t * 2) * 10, 55] }),
    land: k => ({ b: [10 * k, 0, 0, 0, -0.15 * k] }),
  },
  sneaky: {
    n: "Sneaky", e: "🐾", price: 120, d: "Crouched low on your tiptoes, hands up, looking over your shoulder.",
    cadence: 9,
    idle: t => ({ b: [22, 0, 0, 0, -0.22], h: [-18, s(t * 0.9) * 35, 0], rA: [-55, 18, 20], lA: [-50, 18, 20] }),
    walk: p => ({ b: [26, s(p) * 5, 0, 0, -0.2 + ab(s(p)) * 0.05], h: [-22, s(p * 0.5) * 25], rL: [-s(p) * 30], lL: [s(p) * 30], rA: [-60 + s(p) * 10, 22], lA: [-60 - s(p) * 10, 22] }),
    jump: () => ({ b: [10], rA: [-90, 30], lA: [-90, 30], rL: [-40], lL: [-20] }),
    fall: () => ({ rA: [-40, 60], lA: [-40, 60], rL: [-10, 10], lL: [10, 10] }),
    land: k => ({ b: [20 * k, 0, 0, 0, -0.3 * k] }),
  },
  oldtimer: {
    n: "Old Timer", e: "👴", price: 100, d: "Hunched over with one hand behind your back and the other on an invisible cane. Kids these days.",
    cadence: 6,
    idle: t => ({ b: [24, 0, s(t * 1.1) * 2, 0, -0.08], h: [-20 + s(t * 9) * 1.5], rA: [-35, 6], lA: [45, 10, 40], rL: [-8, 4], lL: [8, 4] }),
    walk: p => ({ b: [26, s(p) * 4, s(p) * 3, 0, -0.08], h: [-22 + ab(s(p)) * 4], rL: [-s(p) * 22], lL: [s(p) * 22], rA: [-35 + s(p) * 14, 6], lA: [45, 10, 40] }),
    jump: () => ({ b: [10], h: [-10], rA: [-60, 20], lA: [-60, 20] }),
    fall: () => ({ h: [-30], rA: [-120, 30], lA: [-120, 30], rL: [-10], lL: [10] }),
    land: k => ({ b: [30 * k, 0, 0, 0, -0.2 * k] }),
  },
  werewolf: {
    n: "Werewolf", e: "🐺", price: 250, d: "Hunched and breathing hard, a loping run on the moonlight, a pounce when you jump, and now and then a howl.",
    cadence: 12,
    idle: t => { const w = t % 7 > 5.4 ? s(((t % 7) - 5.4) / 1.6 * Math.PI) : 0; return { b: [28 - w * 30, 0, 0, 0, -0.18 + s(t * 2.2) * 0.03], h: [-24 - w * 70], rA: [-25, 25, -10], lA: [-25, 25, -10], rL: [-15, 12], lL: [15, 12] }; },
    walk: p => ({ b: [32, 0, 0, 0, -0.1 + ab(c(p)) * 0.1], h: [-30 + s(p) * 6], rA: [s(p) * 70 - 10, 18], lA: [s(p) * 70 - 10, 18], rL: [-s(p) * 50], lL: [-s(p + 0.9) * 50] }),
    jump: () => ({ b: [35], h: [-35], rA: [-120, 20], lA: [-120, 20], rL: [50], lL: [40] }),
    fall: () => ({ b: [10], rA: [-90, 45], lA: [-90, 45], rL: [20, 15], lL: [-20, 15] }),
    land: k => ({ b: [40 * k, 0, 0, 0, -0.35 * k], rA: [-40 * k, 30 * k], lA: [-40 * k, 30 * k] }),
  },
  bubbly: {
    n: "Bubbly", e: "🫧", price: 100, d: "Skip everywhere, swing your arms high and tilt your head side to side. Happy happy happy.",
    cadence: 10,
    idle: t => ({ b: [0, 0, s(t * 2) * 4, 0, ab(s(t * 2)) * 0.03], h: [0, 0, s(t * 2) * 10], rA: [-10 + s(t * 4) * 8, 25], lA: [-10 - s(t * 4) * 8, 25], rL: [-pos(s(t * 2)) * 15], lL: [-pos(-s(t * 2)) * 15] }),
    walk: p => ({ b: [6, 0, s(p) * 6, 0, pos(s(p * 2)) * 0.12], h: [0, 0, s(p) * 10], rL: [-s(p) * 45 - pos(-s(p)) * 20], lL: [s(p) * 45 - pos(s(p)) * 20], rA: [s(p) * 60 - 20, 28], lA: [-s(p) * 60 - 20, 28] }),
    jump: () => ({ rA: [-160, 35], lA: [-160, 35], rL: [-40], lL: [20] }),
    fall: () => ({ rA: [-150, 50], lA: [-150, 50], rL: [-15], lL: [15] }),
    land: k => ({ b: [8 * k, 0, 0, 0, -0.15 * k], rA: [-60 * k, 30 * k], lA: [-60 * k, 30 * k] }),
  },
};
export const animPackOk = id => Object.prototype.hasOwnProperty.call(ANIM_PACKS, id);

// ---------------------------------------------------------------- blending poses
export const POSE_KEYS = ["b", "h", "rA", "lA", "rL", "lL"];
/** a + (b - a) * w, joint by joint (missing numbers count as 0) */
export function mixPose(a, b, w) {
  if (w <= 0) return a;
  if (w >= 1) return b;
  const out = {};
  for (const k of POSE_KEYS) {
    const x = a[k], y = b[k];
    if (!x && !y) continue;
    const n = Math.max(x?.length || 0, y?.length || 0), r = new Array(n);
    for (let i = 0; i < n; i++) { const p = x?.[i] || 0; r[i] = p + ((y?.[i] || 0) - p) * w; }
    out[k] = r;
  }
  return out;
}
/** a + b, joint by joint */
export function addPose(a, b) {
  const out = { ...a };
  for (const k of POSE_KEYS) {
    const y = b[k]; if (!y) continue;
    const x = a[k] || [], n = Math.max(x.length, y.length), r = new Array(n);
    for (let i = 0; i < n; i++) r[i] = (x[i] || 0) + (y[i] || 0);
    out[k] = r;
  }
  return out;
}

// Emotes: these come free with every account, the rest are sold in the Marketplace.
export const FREE_EMOTES = ["wave", "point", "cheer", "laugh", "dance"];
export const SHOP_EMOTES = {
  dance2: { n: "Dance 2", e: "🕺", price: 60 },
  dance3: { n: "Dance 3", e: "💃", price: 60 },
  floss: { n: "Floss", e: "🦷", price: 120 },
  robotdance: { n: "Robot Dance", e: "🤖", price: 100 },
  flex: { n: "Flex", e: "💪", price: 80 },
  salute: { n: "Salute", e: "🫡", price: 40 },
  shrug: { n: "Shrug", e: "🤷", price: 40 },
  clap: { n: "Clap", e: "👏", price: 40 },
  jumpingjacks: { n: "Jumping Jacks", e: "🤸", price: 80 },
  sit: { n: "Sit", e: "🪑", price: 50 },
  bow: { n: "Bow", e: "🙇", price: 60 },
  headbang: { n: "Headbang", e: "🤘", price: 100 },
};
export const FREE_EMOTE_INFO = {
  wave: { n: "Wave", e: "👋" }, point: { n: "Point", e: "👉" }, cheer: { n: "Cheer", e: "🙌" }, laugh: { n: "Laugh", e: "😂" }, dance: { n: "Dance", e: "🎶" },
};
export const emoteInfo = name => SHOP_EMOTES[name] || FREE_EMOTE_INFO[name] || null;

// the "_shop" pass ids
export const SHOP_GAME = "_shop";
export const animPassId = id => "anim_" + id;
export const emotePassId = id => "emote_" + id;
export const ownsAnim = (profile, id) => !!profile?.passes?.[SHOP_GAME]?.[animPassId(id)];
export const ownsEmote = (profile, id) => FREE_EMOTES.includes(id) || !!profile?.passes?.[SHOP_GAME]?.[emotePassId(id)];
/** Every emote this player can use, free ones first. */
export const myEmotes = profile => [...FREE_EMOTES, ...Object.keys(SHOP_EMOTES).filter(k => ownsEmote(profile, k))];

// 🎒 3D gear: things your avatar wears in 3D (backpacks, shoulder pets, hiking gear...) and models you upload
// yourself from Blockbench (.bbmodel) or as .obj files.
//
// How it works:
//  - avatar.gear is a list like ["b:hikepack", "b:parrot", "u:{uid}/{id}"].
//      "b:..." = built-in gear (defined below as a list of simple shapes)
//      "u:{uid}/{id}" = a model someone uploaded (saved in the database at gear/{uid}/{id})
//  - Every piece of gear has a SLOT: where on the body it goes (back, right shoulder, head, hands, feet...).
//    It's attached to that body part, so it moves along when the avatar walks, jumps or plays an emote.
//  - An uploaded model can also be a WHOLE AVATAR (slot "body"): your normal body is hidden and the model is
//    used instead. Parts named like "head", "arm" or "leg" are stuck onto the real head / arms / legs, so they
//    still animate. (In Blockbench, name your groups head, body, left_arm, right_arm, left_leg, right_leg.)
//  - Uploaded models are turned into a small format first (see parseBBModel / parseOBJ) so they load fast.

// ---------------------------------------------------------------- where gear goes
// at: the body part it rides on. o: where on that part (avatar units; the avatar is 2.35 tall, its head 0.6 wide).
export const SLOTS = {
  back: { n: "Back", at: "rig", o: [0, 1.325, -0.25] },
  shoulderR: { n: "Right shoulder", at: "rig", o: [-0.3, 1.75, 0] },
  shoulderL: { n: "Left shoulder", at: "rig", o: [0.3, 1.75, 0] },
  head: { n: "On the head", at: "head", o: [0, 0.3, 0] },
  face: { n: "Face", at: "head", o: [0, 0, 0.3] },
  neck: { n: "Neck", at: "rig", o: [0, 1.7, 0.25] },
  chest: { n: "Chest (on the front)", at: "rig", o: [0, 1.4, 0.27] },   // (badges, armor plates, a logo on your shirt)
  torso: { n: "Torso (replaces just your torso)", at: "rig", o: [0, 1.325, 0], hide: ["torso"] },   // (head, arms and legs stay)
  waist: { n: "Waist", at: "rig", o: [0, 0.95, 0] },
  handR: { n: "Right hand", at: "armL", o: [0, -0.85, 0] },   // (armL is the avatar's right arm)
  handL: { n: "Left hand", at: "armR", o: [0, -0.85, 0] },
  feet: { n: "Feet (both)", at: "feet", o: [0, -0.9, 0] },
  body: { n: "Whole avatar (replaces your body)", at: "body", o: [0, 0, 0] },
};
export const MAX_GEAR = 10;
// 🧊 Marketplace accessories (item type "acc", made with 3D Blocks or 3D Mesh) are worn as gear "m:{itemId}".
// The item says where it goes (slot: any spot above except "body") and how big it is (sz: 1 = normal).
export const ACC_SLOTS = Object.keys(SLOTS).filter(k => k !== "body");
export const ACC_SZ = [0.2, 4];
export const cleanAcc = (it, cleanArt) => {
  const art = it && cleanArt(it.art, "acc");
  if (!art) return null;
  const sz = Number(it.sz);
  return { art, slot: ACC_SLOTS.includes(it.slot) ? it.slot : "back", sz: sz >= ACC_SZ[0] && sz <= ACC_SZ[1] ? Math.round(sz * 100) / 100 : 1 };
};

// ---------------------------------------------------------------- built-in gear
// Shapes (sizes and positions in avatar units, turns in degrees; a color starting with "!" glows):
//   ["b", color, w, h, d, x, y, z, rx, ry, rz]        box
//   ["c", color, rTop, rBottom, h, x, y, z, rx, ry, rz] cylinder (standing up)
//   ["s", color, r, x, y, z, sx, sy, sz]               sphere (sx/sy/sz squash it)
//   ["k", color, r, h, x, y, z, rx, ry, rz]            cone (point up)
//   ["t", color, R, tube, x, y, z, rx, ry, rz, arc]    torus (a ring, standing like a wheel facing +z; arc = how much
//                                                       of the ring in degrees, starting at the right side, default 360)
//   ["g", x, y, z, rx, ry, rz, [shapes...]]            a group: turn and move several shapes together
const STRAPS = [["b", "#1f2937", 0.1, 0.9, 0.04, -0.28, 0.05, 0.53], ["b", "#1f2937", 0.1, 0.9, 0.04, 0.28, 0.05, 0.53], ["b", "#1f2937", 0.1, 0.04, 0.55, -0.28, 0.45, 0.26], ["b", "#1f2937", 0.1, 0.04, 0.55, 0.28, 0.45, 0.26]];
const FEATHERS = (c, s) => [0, 1, 2, 3].map(i => ["b", c, 0.75 - i * 0.12, 0.14, 0.04, s * (0.45 + i * 0.03), 0.38 - i * 0.16, -0.12, 0, s * -25, s * (18 + i * 6)]);
export const GEAR = {
  // ---- back ----
  hikepack: { n: "Hiking Backpack", e: "🎒", slot: "back", s: [
    ["b", "#15803d", 0.78, 0.95, 0.38, 0, 0.02, -0.2], ["b", "#166534", 0.8, 0.25, 0.4, 0, 0.5, -0.2], ["b", "#14532d", 0.5, 0.35, 0.12, 0, -0.12, -0.43],
    ["b", "#15803d", 0.14, 0.5, 0.3, -0.46, -0.1, -0.2], ["b", "#15803d", 0.14, 0.5, 0.3, 0.46, -0.1, -0.2],
    ["c", "#dc2626", 0.16, 0.16, 0.95, 0, 0.78, -0.2, 0, 0, 90], ["t", "#111827", 0.17, 0.02, -0.3, 0.78, -0.2, 0, 90, 0], ["t", "#111827", 0.17, 0.02, 0.3, 0.78, -0.2, 0, 90, 0],
    ["c", "#38bdf8", 0.08, 0.08, 0.3, 0.56, -0.02, -0.15], ["c", "#0f172a", 0.05, 0.05, 0.06, 0.56, 0.16, -0.15], ...STRAPS] },
  schoolbag: { n: "School Backpack", e: "🎒", slot: "back", s: [
    ["b", "#2563eb", 0.7, 0.8, 0.3, 0, 0, -0.17], ["b", "#1d4ed8", 0.5, 0.35, 0.1, 0, -0.12, -0.36], ["b", "#facc15", 0.07, 0.07, 0.03, 0, -0.02, -0.42], ...STRAPS] },
  jetpack: { n: "Jetpack", e: "🚀", slot: "back", s: [
    ["b", "#475569", 0.55, 0.45, 0.12, 0, 0.05, -0.06],
    ...[-0.2, 0.2].flatMap(x => [["c", "#cbd5e1", 0.16, 0.16, 0.75, x, 0.05, -0.24], ["k", "#ef4444", 0.16, 0.22, x, 0.53, -0.24], ["c", "#334155", 0.12, 0.16, 0.12, x, -0.38, -0.24], ["k", "!#f97316", 0.12, 0.42, x, -0.64, -0.24, 180, 0, 0], ["k", "!#fde047", 0.07, 0.26, x, -0.57, -0.24, 180, 0, 0]])] },
  wings: { n: "Angel Wings", e: "🪽", slot: "back", s: [...FEATHERS("#ffffff", 1), ...FEATHERS("#ffffff", -1)] },
  batwings: { n: "Bat Wings", e: "🦇", slot: "back", s: [...FEATHERS("#3b0764", 1), ...FEATHERS("#3b0764", -1), ["b", "#1e1b4b", 0.06, 0.6, 0.06, 0.42, 0.25, -0.1, 0, 0, -40], ["b", "#1e1b4b", 0.06, 0.6, 0.06, -0.42, 0.25, -0.1, 0, 0, 40]] },
  sword: { n: "Sword on Back", e: "⚔️", slot: "back", s: [["g", 0, 0.1, -0.08, 0, 0, 35, [
    ["b", "#cbd5e1", 0.12, 1.2, 0.04, 0, -0.1, 0], ["k", "#cbd5e1", 0.085, 0.16, 0, -0.78, 0, 180, 45, 0], ["b", "#a16207", 0.4, 0.07, 0.08, 0, 0.53, 0], ["b", "#78350f", 0.08, 0.3, 0.08, 0, 0.72, 0], ["s", "#facc15", 0.06, 0, 0.9, 0]]]] },
  guitar: { n: "Guitar on Back", e: "🎸", slot: "back", s: [["g", 0, 0, -0.1, 0, 0, -30, [
    ["s", "#c2410c", 0.3, 0, -0.32, 0, 1, 1, 0.3], ["s", "#c2410c", 0.22, 0, 0, 0, 1, 1, 0.3], ["c", "#111827", 0.08, 0.08, 0.02, 0, -0.12, -0.08, 90, 0, 0],
    ["b", "#78350f", 0.09, 0.85, 0.05, 0, 0.55, 0], ["b", "#451a03", 0.14, 0.2, 0.05, 0, 1.05, 0]]]] },
  cape: { n: "Hero Cape", e: "🦸", slot: "back", s: [["b", "#dc2626", 0.95, 1.35, 0.04, 0, -0.27, -0.06, 8, 0, 0], ["b", "#991b1b", 0.95, 0.12, 0.08, 0, 0.42, -0.02], ["s", "#facc15", 0.06, -0.38, 0.42, 0.5], ["s", "#facc15", 0.06, 0.38, 0.42, 0.5]] },
  quiver: { n: "Quiver of Arrows", e: "🏹", slot: "back", s: [["g", 0.1, 0.1, -0.14, 0, 0, 25, [
    ["c", "#92400e", 0.14, 0.12, 0.85, 0, 0, 0], ["t", "#451a03", 0.14, 0.02, 0, 0.42, 0, 90, 0, 0],
    ...[-0.06, 0, 0.06].flatMap((x, i) => [["c", "#d6d3d1", 0.015, 0.015, 0.4, x, 0.6, (i - 1) * 0.03], ["b", "#ef4444", 0.06, 0.1, 0.01, x, 0.75, (i - 1) * 0.03]])]]] },
  shield: { n: "Shield on Back", e: "🛡️", slot: "back", s: [["c", "#b91c1c", 0.45, 0.45, 0.06, 0, 0, -0.05, 90, 0, 0], ["t", "#facc15", 0.43, 0.03, 0, 0, -0.08], ["c", "#facc15", 0.12, 0.12, 0.08, 0, 0, -0.1, 90, 0, 0]] },
  rope: { n: "Climbing Rope", e: "🪢", slot: "back", s: [["t", "#d97706", 0.26, 0.05, 0, 0, -0.1], ["t", "#b45309", 0.21, 0.05, 0, 0, -0.14], ["t", "#ea580c", 0.31, 0.04, 0, 0, -0.06]] },
  // ---- shoulders ----
  parrot: { n: "Parrot", e: "🦜", slot: "shoulderR", s: [
    ["s", "#ef4444", 0.13, 0, 0.16, 0, 1, 1.25, 1], ["s", "#ef4444", 0.1, 0, 0.35, 0.04], ["k", "#fde047", 0.04, 0.1, 0, 0.33, 0.15, 90, 0, 0],
    ["b", "#2563eb", 0.04, 0.2, 0.17, -0.13, 0.15, -0.02], ["b", "#2563eb", 0.04, 0.2, 0.17, 0.13, 0.15, -0.02], ["b", "#facc15", 0.1, 0.28, 0.03, 0, 0, -0.15, -40, 0, 0],
    ["s", "#111827", 0.022, -0.06, 0.38, 0.11], ["s", "#111827", 0.022, 0.06, 0.38, 0.11]] },
  cat: { n: "Shoulder Cat", e: "🐱", slot: "shoulderL", s: [
    ["b", "#fb923c", 0.22, 0.16, 0.34, 0, 0.09, -0.02], ["b", "#fb923c", 0.2, 0.18, 0.18, 0, 0.22, 0.16], ["k", "#fb923c", 0.04, 0.08, -0.06, 0.34, 0.16], ["k", "#fb923c", 0.04, 0.08, 0.06, 0.34, 0.16],
    ["c", "#fb923c", 0.025, 0.025, 0.3, 0, 0.18, -0.25, -50, 0, 0], ["s", "#111827", 0.02, -0.05, 0.25, 0.26], ["s", "#111827", 0.02, 0.05, 0.25, 0.26], ["s", "#f9a8d4", 0.015, 0, 0.21, 0.26]] },
  owl: { n: "Owl Friend", e: "🦉", slot: "shoulderR", s: [
    ["s", "#92400e", 0.15, 0, 0.17, 0, 1, 1.2, 0.9], ["s", "#fef3c7", 0.1, 0, 0.15, 0.08, 1, 1.2, 0.6], ["s", "#fbbf24", 0.045, -0.06, 0.28, 0.12], ["s", "#fbbf24", 0.045, 0.06, 0.28, 0.12],
    ["s", "#111827", 0.022, -0.06, 0.28, 0.16], ["s", "#111827", 0.022, 0.06, 0.28, 0.16], ["k", "#f97316", 0.025, 0.06, 0, 0.23, 0.15, 90, 0, 0], ["k", "#92400e", 0.04, 0.08, -0.08, 0.37, 0], ["k", "#92400e", 0.04, 0.08, 0.08, 0.37, 0]] },
  hamster: { n: "Hamster Buddy", e: "🐹", slot: "shoulderL", s: [
    ["s", "#f59e0b", 0.12, 0, 0.1, 0, 1.1, 0.9, 1.2], ["s", "#fef3c7", 0.07, 0, 0.08, 0.08], ["s", "#f59e0b", 0.035, -0.07, 0.2, 0.02], ["s", "#f59e0b", 0.035, 0.07, 0.2, 0.02],
    ["s", "#111827", 0.018, -0.04, 0.14, 0.11], ["s", "#111827", 0.018, 0.04, 0.14, 0.11], ["s", "#fca5a5", 0.02, -0.07, 0.1, 0.09], ["s", "#fca5a5", 0.02, 0.07, 0.1, 0.09]] },
  minidragon: { n: "Mini Dragon", e: "🐉", slot: "shoulderR", s: [
    ["s", "#16a34a", 0.12, 0, 0.12, -0.02, 1, 0.9, 1.4], ["b", "#16a34a", 0.14, 0.13, 0.18, 0, 0.26, 0.14], ["k", "#fde047", 0.025, 0.08, -0.04, 0.36, 0.1], ["k", "#fde047", 0.025, 0.08, 0.04, 0.36, 0.1],
    ["b", "#14532d", 0.25, 0.02, 0.15, -0.17, 0.2, -0.02, 0, 0, 30], ["b", "#14532d", 0.25, 0.02, 0.15, 0.17, 0.2, -0.02, 0, 0, -30], ["k", "#16a34a", 0.05, 0.25, 0, 0.08, -0.25, -100, 0, 0],
    ["s", "!#fde047", 0.02, -0.04, 0.29, 0.23], ["s", "!#fde047", 0.02, 0.04, 0.29, 0.23]] },
  // ---- head & face ----
  headlamp: { n: "Headlamp", e: "🔦", slot: "head", s: [["b", "#111827", 0.64, 0.08, 0.64, 0, -0.18, 0], ["b", "#374151", 0.16, 0.13, 0.07, 0, -0.18, 0.34], ["c", "!#fef9c3", 0.05, 0.05, 0.02, 0, -0.18, 0.38, 90, 0, 0]] },
  buckethat: { n: "Hiking Hat", e: "👒", slot: "head", s: [["c", "#c8a97e", 0.3, 0.34, 0.24, 0, 0.1, 0], ["c", "#a8895e", 0.5, 0.5, 0.03, 0, -0.01, 0], ["c", "#57534e", 0.345, 0.345, 0.05, 0, 0.01, 0]] },
  headphones: { n: "Headphones", e: "🎧", slot: "head", s: [["t", "#111827", 0.34, 0.03, 0, -0.05, 0, 0, 0, -20, 220], ["c", "#ef4444", 0.12, 0.12, 0.08, -0.33, -0.28, 0, 0, 0, 90], ["c", "#ef4444", 0.12, 0.12, 0.08, 0.33, -0.28, 0, 0, 0, 90]] },
  frog: { n: "Frog on Head", e: "🐸", slot: "head", s: [
    ["s", "#22c55e", 0.16, 0, 0.1, 0, 1.2, 0.7, 1.1], ["s", "#22c55e", 0.06, -0.08, 0.2, 0.08], ["s", "#22c55e", 0.06, 0.08, 0.2, 0.08], ["s", "#111827", 0.03, -0.08, 0.22, 0.13], ["s", "#111827", 0.03, 0.08, 0.22, 0.13],
    ["b", "#15803d", 0.08, 0.04, 0.14, -0.14, 0.02, 0.08], ["b", "#15803d", 0.08, 0.04, 0.14, 0.14, 0.02, 0.08]] },
  antlers: { n: "Antlers", e: "🦌", slot: "head", s: [-1, 1].flatMap(sd => [["c", "#92400e", 0.03, 0.04, 0.4, sd * 0.18, 0.18, 0, 0, 0, sd * -25], ["c", "#92400e", 0.025, 0.03, 0.2, sd * 0.32, 0.33, 0.04, 0, 0, sd * -70], ["c", "#92400e", 0.025, 0.03, 0.18, sd * 0.24, 0.42, 0, 0, 0, sd * 10]]) },
  sunglasses: { n: "Sunglasses", e: "🕶️", slot: "face", s: [["b", "#111827", 0.22, 0.12, 0.03, -0.13, 0.05, 0.02], ["b", "#111827", 0.22, 0.12, 0.03, 0.13, 0.05, 0.02], ["b", "#111827", 0.06, 0.03, 0.03, 0, 0.08, 0.02], ["b", "#111827", 0.02, 0.03, 0.42, -0.31, 0.08, -0.19], ["b", "#111827", 0.02, 0.03, 0.42, 0.31, 0.08, -0.19]] },
  goggles: { n: "Ski Goggles", e: "🥽", slot: "face", s: [["b", "#111827", 0.64, 0.08, 0.64, 0, 0.06, -0.3], ["b", "#f97316", 0.48, 0.16, 0.06, 0, 0.06, 0.03], ["b", "!#67e8f9", 0.42, 0.11, 0.02, 0, 0.06, 0.07]] },
  mustache: { n: "Fancy Mustache", e: "🥸", slot: "face", s: [["b", "#451a03", 0.16, 0.05, 0.03, -0.07, -0.08, 0.02, 0, 0, 12], ["b", "#451a03", 0.16, 0.05, 0.03, 0.07, -0.08, 0.02, 0, 0, -12], ["s", "#451a03", 0.03, -0.16, -0.06, 0.02], ["s", "#451a03", 0.03, 0.16, -0.06, 0.02]] },
  // ---- neck, chest, waist ----
  scarf: { n: "Cozy Scarf", e: "🧣", slot: "neck", s: [["t", "#dc2626", 0.33, 0.07, 0, 0.03, -0.25, 90, 0, 0], ["b", "#dc2626", 0.16, 0.45, 0.06, 0.2, -0.22, 0.03], ["b", "#fef3c7", 0.16, 0.05, 0.065, 0.2, -0.3, 0.03]] },
  binoculars: { n: "Binoculars", e: "🔭", slot: "neck", s: [["b", "#111827", 0.03, 0.5, 0.02, -0.18, -0.05, 0.01, 0, 0, -20], ["b", "#111827", 0.03, 0.5, 0.02, 0.18, -0.05, 0.01, 0, 0, 20], ["c", "#1f2937", 0.07, 0.07, 0.2, -0.08, -0.3, 0.07, 90, 0, 0], ["c", "#1f2937", 0.07, 0.07, 0.2, 0.08, -0.3, 0.07, 90, 0, 0], ["c", "!#7dd3fc", 0.05, 0.05, 0.01, -0.08, -0.3, 0.17, 90, 0, 0], ["c", "!#7dd3fc", 0.05, 0.05, 0.01, 0.08, -0.3, 0.17, 90, 0, 0]] },
  camera: { n: "Camera", e: "📷", slot: "neck", s: [["b", "#111827", 0.03, 0.45, 0.02, -0.15, -0.05, 0.01, 0, 0, -18], ["b", "#111827", 0.03, 0.45, 0.02, 0.15, -0.05, 0.01, 0, 0, 18], ["b", "#374151", 0.3, 0.2, 0.12, 0, -0.32, 0.07], ["c", "#111827", 0.07, 0.07, 0.1, 0, -0.32, 0.17, 90, 0, 0], ["c", "!#a5f3fc", 0.045, 0.045, 0.01, 0, -0.32, 0.225, 90, 0, 0]] },
  medal: { n: "Gold Medal", e: "🏅", slot: "neck", s: [["b", "#2563eb", 0.05, 0.4, 0.02, -0.08, -0.08, 0.01, 0, 0, -15], ["b", "#2563eb", 0.05, 0.4, 0.02, 0.08, -0.08, 0.01, 0, 0, 15], ["c", "#facc15", 0.1, 0.1, 0.03, 0, -0.32, 0.03, 90, 0, 0]] },
  belt: { n: "Utility Belt", e: "🧰", slot: "waist", s: [["b", "#78350f", 1.0, 0.12, 0.56, 0, 0, 0], ["b", "#facc15", 0.12, 0.1, 0.03, 0, 0, 0.29], ["b", "#57534e", 0.14, 0.16, 0.1, -0.34, -0.03, 0.31], ["b", "#57534e", 0.14, 0.16, 0.1, 0.34, -0.03, 0.31], ["b", "#57534e", 0.1, 0.16, 0.14, 0.52, -0.03, 0]] },
  canteen: { n: "Canteen", e: "🥤", slot: "waist", s: [["b", "#78350f", 1.0, 0.1, 0.56, 0, 0, 0], ["c", "#65a30d", 0.15, 0.15, 0.08, 0.55, -0.12, 0, 0, 0, 90], ["c", "#3f3f46", 0.03, 0.03, 0.06, 0.55, 0.06, 0]] },
  fannypack: { n: "Fanny Pack", e: "👝", slot: "waist", s: [["b", "#111827", 1.0, 0.08, 0.56, 0, 0.02, 0], ["b", "#a855f7", 0.42, 0.2, 0.14, 0, -0.03, 0.33], ["b", "#facc15", 0.36, 0.02, 0.01, 0, 0.03, 0.405]] },
  // ---- hands ----
  stick: { n: "Walking Stick", e: "🦯", slot: "handR", s: [["c", "#92400e", 0.035, 0.035, 1.85, 0, -0.02, 0.12], ["s", "#78350f", 0.06, 0, 0.92, 0.12], ["b", "#dc2626", 0.08, 0.12, 0.08, 0, 0.6, 0.12]] },
  lantern: { n: "Lantern", e: "🏮", slot: "handL", s: [["t", "#374151", 0.08, 0.015, 0, -0.06, 0.08], ["b", "#374151", 0.2, 0.04, 0.2, 0, -0.16, 0.08], ["b", "!#fde68a", 0.15, 0.22, 0.15, 0, -0.3, 0.08], ["b", "#374151", 0.2, 0.04, 0.2, 0, -0.43, 0.08]] },
  torch: { n: "Torch", e: "🔥", slot: "handR", s: [["c", "#78350f", 0.04, 0.03, 0.7, 0, -0.05, 0.12, 60, 0, 0], ["k", "!#f97316", 0.08, 0.22, 0, -0.27, 0.45, 60, 0, 0], ["k", "!#fde047", 0.05, 0.14, 0, -0.26, 0.47, 60, 0, 0]] },
  fishrod: { n: "Fishing Rod", e: "🎣", slot: "handR", s: [["c", "#a16207", 0.02, 0.035, 1.8, 0, -0.1, 0.75, 70, 0, 0], ["c", "#e5e7eb", 0.06, 0.06, 0.06, 0.05, -0.05, 0.15, 0, 0, 90], ["c", "#e5e7eb", 0.004, 0.004, 0.9, 0, -0.65, 1.6], ["s", "#ef4444", 0.05, 0, -1.1, 1.6]] },
  teddy: { n: "Teddy Bear", e: "🧸", slot: "handL", s: [["s", "#a16207", 0.13, 0, -0.12, 0.14], ["s", "#a16207", 0.1, 0, 0.05, 0.14], ["s", "#a16207", 0.04, -0.07, 0.13, 0.14], ["s", "#a16207", 0.04, 0.07, 0.13, 0.14], ["s", "#fde68a", 0.04, 0, 0.03, 0.23], ["s", "#111827", 0.015, -0.035, 0.08, 0.23], ["s", "#111827", 0.015, 0.035, 0.08, 0.23]] },
  balloon: { n: "Balloon", e: "🎈", slot: "handR", s: [["c", "#f8fafc", 0.006, 0.006, 1.5, 0, 0.75, 0.1], ["s", "#ef4444", 0.3, 0, 1.75, 0.1, 1, 1.2, 1], ["k", "#ef4444", 0.05, 0.08, 0, 1.43, 0.1, 180, 0, 0]] },
  compass: { n: "Compass", e: "🧭", slot: "handL", s: [["c", "#b45309", 0.12, 0.12, 0.05, 0, -0.08, 0.14, 90, 0, 0], ["c", "#f8fafc", 0.1, 0.1, 0.01, 0, -0.08, 0.17, 90, 0, 0], ["b", "#ef4444", 0.02, 0.14, 0.01, 0, -0.08, 0.18]] },
  // ---- added with the ready-made characters (js/characters.js) ----
  wormbuddy: { n: "Worm Buddy", e: "🪱", slot: "head", s: [   // a pink worm curled up on your head, waving hello
    ["s", "#f9a8d4", 0.1, -0.2, 0.06, -0.05, 1.1, 0.8, 1], ["s", "#f472b6", 0.1, -0.06, 0.1, -0.1, 1.1, 0.85, 1], ["s", "#f9a8d4", 0.1, 0.08, 0.1, -0.05, 1.1, 0.85, 1],
    ["s", "#f472b6", 0.095, 0.17, 0.2, 0.04], ["s", "#f9a8d4", 0.1, 0.17, 0.35, 0.1],
    ["s", "#ffffff", 0.035, 0.13, 0.39, 0.19], ["s", "#ffffff", 0.035, 0.21, 0.39, 0.19], ["s", "#111827", 0.017, 0.13, 0.39, 0.22], ["s", "#111827", 0.017, 0.21, 0.39, 0.22],
    ["t", "#be185d", 0.03, 0.008, 0.17, 0.31, 0.2, 0, 0, 0]] },
  monocle: { n: "Monocle", e: "🧐", slot: "face", s: [["t", "#d4a537", 0.085, 0.014, 0.15, 0.06, 0.02], ["c", "!#e0f2fe", 0.075, 0.075, 0.005, 0.15, 0.06, 0.02, 90, 0, 0], ["b", "#d4a537", 0.01, 0.32, 0.01, 0.2, -0.12, 0.02, 0, 0, 12]] },
  bowtie: { n: "Bow Tie", e: "🎀", slot: "neck", s: [["k", "#dc2626", 0.08, 0.16, -0.08, -0.05, 0.03, 0, 0, 90], ["k", "#dc2626", 0.08, 0.16, 0.08, -0.05, 0.03, 0, 0, -90], ["b", "#991b1b", 0.06, 0.07, 0.06, 0, -0.05, 0.04]] },
  leafblower: { n: "Leaf Blower", e: "🍂", slot: "handR", s: [
    ["b", "#f97316", 0.2, 0.26, 0.32, 0, -0.08, 0.1], ["b", "#1f2937", 0.06, 0.08, 0.22, 0, 0.08, 0.1], ["c", "#9ca3af", 0.07, 0.06, 0.85, 0, -0.2, 0.62, 75, 0, 0],
    ["c", "#4b5563", 0.08, 0.08, 0.06, 0, -0.31, 1.03, 75, 0, 0], ["b", "#fde68a", 0.14, 0.05, 0.02, 0.105, -0.06, 0.1]] },
  wateringcan: { n: "Watering Can", e: "🪴", slot: "handL", s: [
    ["c", "#22c55e", 0.14, 0.16, 0.28, 0, -0.32, 0.14], ["t", "#16a34a", 0.1, 0.02, 0, -0.12, 0.14, 0, 90, 0], ["c", "#16a34a", 0.025, 0.03, 0.35, 0, -0.26, 0.38, 55, 0, 0], ["c", "#86efac", 0.05, 0.035, 0.04, 0, -0.16, 0.52, 55, 0, 0]] },
  laptop: { n: "Laptop", e: "💻", slot: "handL", s: [["g", 0, -0.15, 0.22, -70, 0, 0, [
    ["b", "#cbd5e1", 0.5, 0.03, 0.34, 0, 0, 0], ["b", "#94a3b8", 0.5, 0.34, 0.03, 0, 0.17, -0.17],
    ["b", "!#0f172a", 0.44, 0.27, 0.01, 0, 0.18, -0.15], ...[0, 1, 2, 3].map(i => ["b", i % 2 ? "!#a78bfa" : "!#4ade80", 0.12 + (i * 0.07) % 0.2, 0.03, 0.005, -0.12 + (i * 0.05) % 0.1, 0.27 - i * 0.05, -0.144])]]] },
  rubberchicken: { n: "Rubber Chicken", e: "🐔", slot: "handR", s: [["g", 0, -0.12, 0.16, 0, 0, 0, [
    ["s", "#fde047", 0.1, 0, -0.18, 0, 0.8, 1.6, 0.8], ["s", "#fde047", 0.07, 0, -0.42, 0.04], ["k", "#f97316", 0.03, 0.08, 0, -0.43, 0.13, 90, 0, 0],
    ["b", "#dc2626", 0.02, 0.07, 0.06, 0, -0.5, 0.03], ["s", "#111827", 0.012, -0.045, -0.4, 0.09], ["s", "#111827", 0.012, 0.045, -0.4, 0.09],
    ["c", "#f97316", 0.012, 0.012, 0.16, -0.03, 0.04, 0], ["c", "#f97316", 0.012, 0.012, 0.16, 0.03, 0.04, 0]]]] },
  // ---- feet ----
  boots: { n: "Hiking Boots", e: "🥾", slot: "feet", s: [["b", "#78350f", 0.5, 0.3, 0.55, 0, 0.14, 0.04], ["b", "#1c1917", 0.52, 0.06, 0.6, 0, 0.01, 0.05], ["b", "#fde68a", 0.18, 0.2, 0.02, 0, 0.2, 0.32]] },
  skates: { n: "Roller Skates", e: "🛼", slot: "feet", s: [["b", "#ec4899", 0.48, 0.3, 0.52, 0, 0.16, 0.03], ["b", "#f8fafc", 0.5, 0.05, 0.56, 0, 0.0, 0.04], ...[[-0.15, -0.16], [0.15, -0.16], [-0.15, 0.22], [0.15, 0.22]].map(([x, z]) => ["c", "#facc15", 0.07, 0.07, 0.06, x, -0.07, z, 0, 0, 90])] },
};
// one tap, a whole look
export const KITS = [
  { n: "Hiking kit", e: "⛰️", gear: ["hikepack", "buckethat", "stick", "boots", "canteen"] },
  { n: "Explorer", e: "🧭", gear: ["schoolbag", "binoculars", "compass", "boots"] },
  { n: "Cave diver", e: "🔦", gear: ["headlamp", "rope", "belt", "lantern", "boots"] },
  { n: "Pirate pal", e: "🏴‍☠️", gear: ["parrot", "sword", "mustache"] },
  { n: "Superhero", e: "🦸", gear: ["cape", "goggles", "belt"] },
];

// ---------------------------------------------------------------- building shapes
const matCache = new Map();
function mat(THREE, c, side) {
  const key = c + (side ? "2" : "");
  if (!matCache.has(key)) {
    const glow = c.startsWith("!"), col = new THREE.Color(glow ? c.slice(1) : c);
    matCache.set(key, glow ? new THREE.MeshBasicMaterial({ color: col }) : new THREE.MeshLambertMaterial({ color: col, side: side ? THREE.DoubleSide : THREE.FrontSide }));
  }
  return matCache.get(key);
}
const D = Math.PI / 180;
function shapes(THREE, list, parent) {
  for (const s of list) {
    if (s[0] === "g") { const g = new THREE.Group(); g.position.set(s[1], s[2], s[3]); g.rotation.set(s[4] * D, s[5] * D, s[6] * D); shapes(THREE, s[7], g); parent.add(g); continue; }
    let geo, at, rot = [0, 0, 0], sc = null;
    if (s[0] === "b") { geo = new THREE.BoxGeometry(s[2], s[3], s[4]); at = s.slice(5, 8); rot = s.slice(8, 11); }
    else if (s[0] === "c") { geo = new THREE.CylinderGeometry(s[2], s[3], s[4], 16); at = s.slice(5, 8); rot = s.slice(8, 11); }
    else if (s[0] === "s") { geo = new THREE.SphereGeometry(s[2], 16, 12); at = s.slice(3, 6); sc = s.slice(6, 9); }
    else if (s[0] === "k") { geo = new THREE.ConeGeometry(s[2], s[3], 12); at = s.slice(4, 7); rot = s.slice(7, 10); }
    else if (s[0] === "t") { geo = new THREE.TorusGeometry(s[2], s[3], 8, 24, s[10] ? s[10] * Math.PI / 180 : Math.PI * 2); at = s.slice(4, 7); rot = s.slice(7, 10); }
    else continue;
    const m = new THREE.Mesh(geo, mat(THREE, s[1], s[0] === "b" && Math.min(s[2], s[3], s[4]) < 0.05));
    m.position.set(at[0] || 0, at[1] || 0, at[2] || 0);
    m.rotation.set((rot[0] || 0) * D, (rot[1] || 0) * D, (rot[2] || 0) * D);
    if (sc && sc.length) m.scale.set(sc[0] ?? 1, sc[1] ?? 1, sc[2] ?? 1);
    m.castShadow = true;
    parent.add(m);
  }
  return parent;
}
export function buildBuiltin(THREE, id) {
  const def = GEAR[id]; if (!def) return null;
  return shapes(THREE, def.s, new THREE.Group());
}

// ---------------------------------------------------------------- uploaded models: our small format
// data = { v: 1, k: "bb" | "obj", tex: [dataURL...], tw: [[w, h]...], root: node, box: [minX, minY, minZ, maxX, maxY, maxZ] }
// node = { n: name, o: [x, y, z] (pivot), r: [rx, ry, rz], c: [cube...], m: [mesh...], ch: [node...] }
// cube = [x0, y0, z0, x1, y1, z1, ox, oy, oz, rx, ry, rz, faces]  faces = { n|e|s|w|u|d: [u1, v1, u2, v2, texture, rotation] }
// mesh = { p: [x, y, z, ...], uv: [u, v, ...] or null, i: [triangle indices], col: "#hex", t: texture index or -1 }
const round = (v, d = 1000) => Math.round(v * d) / d;
const texCache = new Map();
function loadTex(THREE, url) {
  if (!texCache.has(url)) {
    const t = new THREE.TextureLoader().load(url);
    t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    texCache.set(url, t);
  }
  return texCache.get(url);
}
const FACE_CORNERS = {   // the 4 corners of each cube face (top-left, top-right, bottom-right, bottom-left, seen from outside)
  n: (a, b) => [[b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], a[1], a[2]], [b[0], a[1], a[2]]],
  s: (a, b) => [[a[0], b[1], b[2]], [b[0], b[1], b[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]],
  e: (a, b) => [[b[0], b[1], b[2]], [b[0], b[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]]],
  w: (a, b) => [[a[0], b[1], a[2]], [a[0], b[1], b[2]], [a[0], a[1], b[2]], [a[0], a[1], a[2]]],
  u: (a, b) => [[a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]],
  d: (a, b) => [[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], a[1], a[2]], [a[0], a[1], a[2]]],
};
const PLAIN = ["#94a3b8", "#60a5fa", "#4ade80", "#facc15", "#f87171", "#c084fc", "#fb923c", "#f472b6"];
function cubeMesh(THREE, data, cube, mats) {
  const [x0, y0, z0, x1, y1, z1, ox, oy, oz, rx, ry, rz, faces] = cube;
  const a = [x0 - ox, y0 - oy, z0 - oz], b = [x1 - ox, y1 - oy, z1 - oz];
  // one geometry per texture used by this cube
  const groups = new Map();
  for (const [f, fd] of Object.entries(faces || {})) {
    if (!FACE_CORNERS[f]) continue;
    const ti = fd[4] ?? -1;
    if (!groups.has(ti)) groups.set(ti, { p: [], uv: [], i: [] });
    const g = groups.get(ti), base = g.p.length / 3, corners = FACE_CORNERS[f](a, b);
    const [tw, th] = data.tw?.[ti] || [16, 16];
    let uvs = [[fd[0], fd[1]], [fd[2], fd[1]], [fd[2], fd[3]], [fd[0], fd[3]]];
    const turns = ((fd[5] || 0) / 90) & 3;
    for (let k = 0; k < turns; k++) uvs = [uvs[3], uvs[0], uvs[1], uvs[2]];
    corners.forEach((c, k) => { g.p.push(...c); g.uv.push(uvs[k][0] / tw, 1 - uvs[k][1] / th); });
    g.i.push(base, base + 3, base + 2, base, base + 2, base + 1);
  }
  const holder = new THREE.Group();
  holder.position.set(ox, oy, oz); holder.rotation.set((rx || 0) * D, (ry || 0) * D, (rz || 0) * D);
  for (const [ti, g] of groups) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(g.p, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(g.uv, 2));
    geo.setIndex(g.i); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mats(ti, cube[13])); m.castShadow = true; holder.add(m);
  }
  return holder;
}
function meshMesh(THREE, m, mats) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(m.p, 3));
  if (m.uv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(m.uv, 2));
  geo.setIndex(m.i); geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m.t >= 0 && m.uv ? mats(m.t) : mats(-1, m.col)); mesh.castShadow = true;
  return mesh;
}
/** Build an uploaded model (our small format) as a three.js group, in the model's own units. Each node remembers its name. */
export function buildModel(THREE, data) {
  const texMats = (data.tex || []).map(url => new THREE.MeshLambertMaterial({ map: loadTex(THREE, url), side: THREE.DoubleSide, alphaTest: 0.5, transparent: false }));
  const colMats = new Map();
  const mats = (ti, col) => {
    if (ti >= 0 && texMats[ti]) return texMats[ti];
    const c = typeof col === "string" ? col : PLAIN[(+col || 0) % PLAIN.length];
    if (!colMats.has(c)) colMats.set(c, new THREE.MeshLambertMaterial({ color: new THREE.Color(c), side: THREE.DoubleSide }));
    return colMats.get(c);
  };
  const build = (node, parentO) => {
    const g = new THREE.Group(); g.name = node.n || "";
    const o = node.o || [0, 0, 0];
    g.position.set(o[0] - parentO[0], o[1] - parentO[1], o[2] - parentO[2]);
    g.rotation.set((node.r?.[0] || 0) * D, (node.r?.[1] || 0) * D, (node.r?.[2] || 0) * D);
    for (const c of node.c || []) { const h = cubeMesh(THREE, data, c.map ? c.map((v, i) => (i >= 6 && i <= 8 ? v - o[i - 6] : i < 6 ? v - o[i % 3] : v)) : c, mats); h.userData.cube = true; g.add(h); }
    for (const m of node.m || []) { const mm = meshMesh(THREE, m, mats); mm.position.set(-o[0], -o[1], -o[2]); g.add(mm); }
    for (const ch of node.ch || []) g.add(build(ch, o));
    return g;
  };
  return build(data.root, [0, 0, 0]);
}

// ---------------------------------------------------------------- reading files
/** Shrink a texture to at most 256 pixels wide/tall (keeps pixel art sharp) and return it as a PNG data URL. */
async function shrinkImage(src, max = 256) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext("2d"); x.imageSmoothingEnabled = false; x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
function boxOf(root) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  const add = (x, y, z) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], x); b[4] = Math.max(b[4], y); b[5] = Math.max(b[5], z); };
  const walk = n => { for (const c of n.c || []) { add(c[0], c[1], c[2]); add(c[3], c[4], c[5]); } for (const m of n.m || []) for (let i = 0; i < m.p.length; i += 3) add(m.p[i], m.p[i + 1], m.p[i + 2]); (n.ch || []).forEach(walk); };
  walk(root);
  return b[0] === Infinity ? [0, 0, 0, 1, 1, 1] : b.map(v => round(v));
}

/** Blockbench (.bbmodel): cubes (and mesh elements) inside groups, with textures stored in the file. */
export async function parseBBModel(text) {
  const bb = JSON.parse(text);
  const W = bb.resolution?.width || 16, Hh = bb.resolution?.height || 16;
  const tex = [], tw = [];
  for (const t of (bb.textures || []).slice(0, 4)) {
    if (!t.source || !/^data:image\//.test(t.source)) { tex.push(null); tw.push([W, Hh]); continue; }
    tex.push(await shrinkImage(t.source)); tw.push([t.uv_width || W, t.uv_height || Hh]);
  }
  const texIndex = t => (t === null || t === undefined || t === false ? -1 : Number.isInteger(t) ? (t < tex.length && tex[t] ? t : -1) : (() => { const i = (bb.textures || []).findIndex(x => x.uuid === t || x.id === t); return i >= 0 && i < tex.length && tex[i] ? i : -1; })());
  const els = new Map((bb.elements || []).map(e => [e.uuid, e]));
  let cubes = 0, tris = 0;
  const FACE_KEYS = { north: "n", east: "e", south: "s", west: "w", up: "u", down: "d" };
  const elem = (e, node) => {
    if (e.visibility === false) return;
    const rot = Array.isArray(e.rotation) ? e.rotation : e.rotation?.axis ? ["x", "y", "z"].map(a => (e.rotation.axis === a ? e.rotation.angle || 0 : 0)) : [0, 0, 0];
    const org = e.origin || e.rotation?.origin || [0, 0, 0];
    if (e.type === "mesh" && e.vertices && e.faces) {
      // mesh element: polygons (3 or 4 corners) with their own UVs
      const p = [], uv = [], idx = []; let ti = -1;
      for (const f of Object.values(e.faces)) {
        const vs = (f.vertices || []).filter(k => e.vertices[k]);
        if (vs.length < 3) continue;
        ti = texIndex(f.texture); const [tw0, th0] = tw[ti] || [W, Hh];
        const base = p.length / 3;
        // turn the corner by the element's rotation around its origin, so the mesh ends up in model space
        const R = new Euler3(rot);
        for (const k of vs) { const v = R.apply(e.vertices[k]); p.push(round(v[0] + org[0]), round(v[1] + org[1]), round(v[2] + org[2])); const u = f.uv?.[k] || [0, 0]; uv.push(round(u[0] / tw0, 1e4), round(1 - u[1] / th0, 1e4)); }
        for (let i = 1; i < vs.length - 1; i++) idx.push(base, base + i, base + i + 1);
        tris += vs.length - 2;
      }
      if (idx.length) node.m.push({ p, uv, i: idx, col: PLAIN[(e.color || 0) % PLAIN.length], t: ti });
      return;
    }
    if (!e.from || !e.to) return;
    const inf = e.inflate || 0, faces = {};
    const size = [e.to[0] - e.from[0], e.to[1] - e.from[1], e.to[2] - e.from[2]].map(Math.abs);
    for (const [k, short] of Object.entries(FACE_KEYS)) {
      const f = e.faces?.[k];
      if (!f || f.enabled === false) continue;
      let uv = f.uv;
      if (!uv && e.uv_offset) {   // box UV: work out each face's spot on the texture from the cube's size
        const [u, v] = e.uv_offset, [w, h, d] = size;
        uv = { up: [u + d, v, u + d + w, v + d], down: [u + d + w, v, u + d + 2 * w, v + d], east: [u, v + d, u + d, v + d + h], north: [u + d, v + d, u + d + w, v + d + h], west: [u + d + w, v + d, u + 2 * d + w, v + d + h], south: [u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h] }[k];
      }
      faces[short] = [...(uv || [0, 0, size[0], size[1]]).map(n => round(n, 100)), texIndex(f.texture), f.rotation || 0];
    }
    const c = [e.from[0] - inf, e.from[1] - inf, e.from[2] - inf, e.to[0] + inf, e.to[1] + inf, e.to[2] + inf, org[0], org[1], org[2], rot[0] || 0, rot[1] || 0, rot[2] || 0, faces].map((v, i) => (i < 12 ? round(v, 100) : v));
    c.push(e.color || 0); node.c.push(c); cubes++;   // (13: Blockbench's marker color, used when a face has no texture)
  };
  const group = g => {
    const node = { n: String(g.name || "").slice(0, 40), o: g.origin || [0, 0, 0], r: g.rotation || [0, 0, 0], c: [], m: [], ch: [] };
    for (const ch of g.children || []) {
      if (typeof ch === "string") { const e = els.get(ch); if (e) elem(e, node); }
      else if (ch && typeof ch === "object" && ch.visibility !== false) node.ch.push(group(ch));
    }
    return node;
  };
  const root = { n: "", o: [0, 0, 0], r: [0, 0, 0], c: [], m: [], ch: [] };
  const outl = bb.outliner || [];
  if (!outl.length) for (const e of els.values()) elem(e, root);
  for (const ch of outl) { if (typeof ch === "string") { const e = els.get(ch); if (e) elem(e, root); } else if (ch && ch.visibility !== false) root.ch.push(group(ch)); }
  if (cubes > 800) throw new Error(`That model has ${cubes} cubes. The most is 800.`);
  if (tris > 15000) throw new Error(`That model has ${tris} triangles. The most is 15,000.`);
  if (!cubes && !tris) throw new Error("No cubes or meshes found in that file.");
  const data = { v: 1, k: "bb", tex: tex.map(t => t || ""), tw, root };
  data.box = boxOf(root);
  return { data, stats: `${cubes} cubes${tris ? `, ${tris} triangles` : ""}, ${tex.filter(Boolean).length} texture${tex.filter(Boolean).length === 1 ? "" : "s"}` };
}
// a tiny rotation helper (degrees, applied X then Y then Z like Blockbench) so parsing doesn't need three.js
function Euler3(r) {
  const [a, b, c] = r.map(v => (v || 0) * D), ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  this.apply = v => {
    let [x, y, z] = v;
    [y, z] = [y * ca - z * sa, y * sa + z * ca];
    [x, z] = [x * cb + z * sb, -x * sb + z * cb];
    [x, y] = [x * cc - y * sc, x * sc + y * cc];
    return [x, y, z];
  };
}

/** .obj (+ optional .mtl and texture pictures): triangles, split into parts by "o" / "g" names. */
export async function parseOBJ(text, mtlText = "", images = {}) {
  // materials: colors (Kd) and pictures (map_Kd)
  const mtl = {}; let curM = null;
  for (const line of String(mtlText).split(/\r?\n/)) {
    const [k, ...r] = line.trim().split(/\s+/);
    if (k === "newmtl") { curM = r.join(" "); mtl[curM] = {}; }
    else if (curM && k === "Kd") mtl[curM].col = "#" + r.slice(0, 3).map(v => Math.round(Math.min(1, Math.max(0, +v)) * 255).toString(16).padStart(2, "0")).join("");
    else if (curM && k === "map_Kd") mtl[curM].map = r[r.length - 1].split(/[\\/]/).pop();
  }
  const tex = [], texOf = {};
  const useTex = async name => {
    if (!name || !images[name.toLowerCase()]) return -1;
    if (texOf[name] === undefined) { if (tex.length >= 4) return -1; texOf[name] = tex.length; tex.push(await shrinkImage(images[name.toLowerCase()], 512)); }
    return texOf[name];
  };
  const V = [], VT = [];
  const parts = []; let part = null, cur = "";
  const newPart = name => { part = { n: name || `part ${parts.length + 1}`, mat: cur, verts: new Map(), p: [], uv: [], i: [] }; parts.push(part); };
  let tris = 0;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim(); if (!line || line[0] === "#") continue;
    const [k, ...r] = line.split(/\s+/);
    if (k === "v") V.push([+r[0], +r[1], +r[2]]);
    else if (k === "vt") VT.push([+r[0], +r[1]]);
    else if (k === "o" || k === "g") newPart(r.join(" "));
    else if (k === "usemtl") { cur = r.join(" "); if (part && part.i.length) newPart(part.n); else if (part) part.mat = cur; }
    else if (k === "f") {
      if (!part) newPart("model");
      const ids = r.map(t => {
        const [vi, ti] = t.split("/"), v = +vi < 0 ? V.length + +vi : +vi - 1, u = ti ? (+ti < 0 ? VT.length + +ti : +ti - 1) : -1, key = v + "/" + u;
        if (!part.verts.has(key)) { const P = V[v] || [0, 0, 0], T = VT[u]; part.verts.set(key, part.p.length / 3); part.p.push(round(P[0], 1e4), round(P[1], 1e4), round(P[2], 1e4)); part.uv.push(T ? round(T[0], 1e4) : 0, T ? round(T[1], 1e4) : 0); }
        return part.verts.get(key);
      });
      for (let i = 1; i < ids.length - 1; i++) part.i.push(ids[0], ids[i], ids[i + 1]);
      tris += ids.length - 2;
      if (tris > 20000) throw new Error("That model has more than 20,000 triangles. Try a simpler one (Blender: Decimate).");
    }
  }
  const root = { n: "", o: [0, 0, 0], r: [0, 0, 0], c: [], m: [], ch: [] };
  for (const pt of parts) {
    if (!pt.i.length) continue;
    const m = mtl[pt.mat] || {}, t = await useTex(m.map);
    root.ch.push({ n: pt.n.slice(0, 40), o: [0, 0, 0], r: [0, 0, 0], c: [], m: [{ p: pt.p, uv: t >= 0 ? pt.uv : null, i: pt.i, col: m.col || "#b8c0cc", t }], ch: [] });
  }
  if (!root.ch.length) throw new Error("No faces found in that .obj file.");
  const data = { v: 1, k: "obj", tex, tw: tex.map(() => [1, 1]), root };
  data.box = boxOf(root);
  return { data, stats: `${tris.toLocaleString()} triangles, ${root.ch.length} part${root.ch.length === 1 ? "" : "s"}, ${tex.length} texture${tex.length === 1 ? "" : "s"}` };
}

/** Good starting placement for a new upload: big enough to see, sitting on its slot. */
export function defaultPlace(data, slot) {
  const b = data.box, h = b[4] - b[1], size = Math.max(b[3] - b[0], h, b[5] - b[2]) || 1;
  const body = slot === "body", w = b[3] - b[0], d = b[5] - b[2];
  // a whole avatar is made as tall as an avatar; a torso fits the torso (0.95 wide, 0.85 tall, 0.5 deep); a chest
  // piece is a bit smaller than the chest; everything else is about 0.8 across
  const s = body ? 2.35 / (h || 1) : slot === "torso" ? Math.min(0.95 / (w || 1), 0.85 / (h || 1), 0.6 / (d || 1)) : slot === "chest" ? 0.6 / size : 0.8 / size;
  return { s: round(s, 1e4), x: 0, y: 0, z: 0, rx: 0, ry: data.k === "bb" ? 180 : 0, rz: 0 };   // (Blockbench models face north, our avatars face +z)
}

// ---------------------------------------------------------------- loading uploads + putting gear on an avatar
const temp = new Map();   // "t:..." → a model being edited in the uploader (not saved yet)
export const setTempGear = (key, rec) => temp.set(key, rec);
const cache = new Map();   // "u:uid/id" → Promise<record or null>
export function loadGear(key) {
  if (key.startsWith("t:")) return Promise.resolve(temp.get(key) || null);
  if (key.startsWith("m:") && !cache.has(key)) cache.set(key, (async () => {   // 🧊 a Marketplace accessory
    try {
      const [{ db, ref, get }, { cleanArt }] = await Promise.all([import("./firebase.js"), import("./assets.js")]);
      const it = (await get(ref(db, `market/items/${key.slice(2)}`))).val();
      if (!it || it.type !== "acc" || it.deleted) return null;
      const acc = cleanAcc(it, cleanArt);
      return acc ? { acc } : null;
    } catch { cache.delete(key); return null; }
  })());
  if (!cache.has(key)) cache.set(key, (async () => {
    try {
      const { db, ref, get } = await import("./firebase.js");
      const r = (await get(ref(db, `gear/${key.slice(2)}`))).val();
      if (!r || typeof r.data !== "string") return null;
      return { ...r, data: JSON.parse(r.data) };
    } catch { cache.delete(key); return null; }
  })());
  return cache.get(key);
}
export const forgetGear = key => cache.delete(key);

/** Put every piece of gear on an avatar model made by buildAvatar (built-in gear right away, uploads when they've loaded). */
export function attachGear(THREE, model, list) {
  const u = model.userData;
  u.gearObjs ||= [];
  for (const key of list) {
    if (key.startsWith("b:")) { const def = GEAR[key.slice(2)]; if (def) place(THREE, model, def.slot, () => buildBuiltin(THREE, key.slice(2)), null, key); }
    else loadGear(key).then(async rec => {
      if (!rec) return;
      if (rec.acc) {   // 🧊 a Marketplace accessory: build its blocks / mesh, centred, at its size, on its spot
        const { buildHat } = await import("./avatar3d.js");
        const slot = ACC_SLOTS.includes(rec.acc.slot) ? rec.acc.slot : "back";
        return place(THREE, model, slot, () => buildAcc(THREE, buildHat, rec.acc, slot), null, key);
      }
      const slot = SLOTS[rec.slot] ? rec.slot : "back";
      place(THREE, model, slot, () => buildModel(THREE, rec.data), rec, key);
    }).catch(() => {});
  }
}
// which way is "out of the body" at each spot: an accessory is pushed that way by half its thickness, so it sits ON
// the body instead of half inside it (a backpack on your back, a badge on your chest, a crown on top of your head)
const ACC_OUT = { back: [0, 0, -1], chest: [0, 0, 1], neck: [0, 0, 1], face: [0, 0, 1], head: [0, 1, 0], shoulderR: [0, 1, 0], shoulderL: [0, 1, 0], handR: [0, -1, 0], handL: [0, -1, 0] };
/** An accessory's 3D object: made like a hat (buildHat, free = keep every block), moved so its middle is at the
 *  spot (then out of the body, see ACC_OUT), and scaled by its size. */
function buildAcc(THREE, buildHat, acc, slot) {
  const obj = buildHat(THREE, acc.art, true), inner = new THREE.Group();
  inner.add(obj); obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj), c = new THREE.Vector3(), size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getCenter(c); box.getSize(size); obj.position.sub(c);
    const o = ACC_OUT[slot];
    if (o) obj.position.add(new THREE.Vector3(o[0] * size.x / 2, o[1] * size.y / 2, o[2] * size.z / 2));
  }
  inner.scale.setScalar(acc.sz || 1);
  return inner;
}
function place(THREE, model, slot, make, rec, key) {
  const u = model.userData, S = SLOTS[slot];
  const wrap = () => {
    const w = new THREE.Group(); w.userData.gear = key; w.userData.slot = slot;
    const obj = make(); if (!obj) return null;
    if (rec) {
      // an upload: scale and turn it, centered on the slot
      const p = rec.place || defaultPlace(rec.data, slot), b = rec.data.box, inner = new THREE.Group();
      inner.add(obj);
      const cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, cy = slot === "body" ? b[1] : (b[1] + b[4]) / 2;
      obj.position.set(-cx, -cy, -cz);
      inner.scale.setScalar(p.s || 1); inner.rotation.set((p.rx || 0) * D, (p.ry || 0) * D, (p.rz || 0) * D);
      inner.position.set(p.x || 0, p.y || 0, p.z || 0);
      w.add(inner);
    } else w.add(obj);
    return w;
  };
  if (S.at === "body") return wearBody(THREE, model, wrap());
  const targets = S.at === "feet" ? [u.legL, u.legR] : [S.at === "head" ? u.headPivot : S.at === "rig" ? u.rig : u[S.at]];
  targets.forEach(t => {
    if (!t) return;
    const w = wrap(); if (!w) return;
    // the head holder sits at the head's centre; the rig and limb pivots are measured from the avatar's feet / shoulder / hip
    w.position.set(...S.o);
    t.add(w); u.gearObjs.push(w);
  });
  // a spot that replaces a body part (Torso): hide that part. userData.hidden keeps it hidden when first person or
  // invisible-avatar code turns parts back on.
  for (const part of S.hide || []) { const m = u.meshes?.[part]; if (m) { m.visible = false; m.userData.hidden = true; } }
}
/** A whole-avatar model: hide the normal body, and stick the model's head / arm / leg parts onto the real joints. */
function wearBody(THREE, model, w) {
  if (!w) return;
  const u = model.userData;
  if (u.bodyModel) u.bodyModel.parent?.remove(u.bodyModel);
  u.bodyModel = w;
  // put everything back to rest for a moment, so the parts are stuck on in the right place
  const joints = [u.rig, u.head, u.headPivot, u.armL, u.armR, u.legL, u.legR].filter(Boolean);
  const saved = joints.map(o => [o.position.clone(), o.rotation.clone()]);
  for (const o of joints) { o.rotation.set(0, 0, 0); if (o.userData.base) o.position.copy(o.userData.base); }
  u.rig.position.set(0, 0, 0);
  if (u.head && u.headPivot) u.headPivot.position.copy(u.head.position);
  u.rig.add(w); model.updateMatrixWorld(true);
  // find the parts by name; arms and legs go to the side they're actually on
  const pick = [];
  w.traverse(o => {
    if (o === w || !o.isGroup || !o.name) return;
    const n = o.name.toLowerCase();
    if (pick.some(([p]) => { let x = o.parent; while (x) { if (x === p) return true; x = x.parent; } return false; })) return;   // (inside a part already picked)
    const side = () => { const v = new THREE.Vector3(); o.getWorldPosition(v); model.worldToLocal(v); if (Math.abs(v.x) < 0.01) { const b = new THREE.Box3().setFromObject(o), c = new THREE.Vector3(); b.getCenter(c); model.worldToLocal(c); return c.x; } return v.x; };
    if (/head|helmet|skull/.test(n)) pick.push([o, u.headPivot]);
    else if (/arm|hand/.test(n)) pick.push([o, side() < 0 ? u.armL : u.armR]);   // (armL is the avatar's right arm, on the -x side)
    else if (/leg|foot|feet/.test(n)) pick.push([o, side() < 0 ? u.legL : u.legR]);
  });
  for (const [o, target] of pick) if (target) target.attach(o);
  joints.forEach((o, i) => { o.position.copy(saved[i][0]); o.rotation.copy(saved[i][1]); });
  // hide the normal body (and keep it hidden: first person and invisible-avatar code read userData.hidden)
  for (const m of Object.values(u.meshes || {})) { m.visible = false; m.userData.hidden = true; }
  if (u.face) { u.face.visible = false; u.face = null; }
  if (u.hat) { u.hat.visible = false; u.hat = null; }
  u.gearObjs.push(w);
}

/** Clean a gear list from the database: only real built-ins and well-formed upload keys, no repeats. */
export function cleanGear(list) {
  if (!list || typeof list !== "object") return [];
  const out = [];
  for (const k of Object.values(list)) {
    if (typeof k !== "string" || out.includes(k)) continue;
    if ((k.startsWith("b:") && GEAR[k.slice(2)]) || /^u:[\w-]{1,64}\/[\w-]{1,40}$/.test(k) || /^t:[a-z0-9]{1,12}$/.test(k) || /^m:[\w-]{4,40}$/.test(k)) out.push(k);   // (m: = a Marketplace accessory)
    if (out.length >= MAX_GEAR) break;
  }
  return out;
}

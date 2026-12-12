// Blitz Arena data shared by the lobby (arena-lobby.html) and the matches (arena.html):
// weapons, which slot they go in, when they unlock, and the level / rank maths.
export const W = {
  burst:   { name: "Burst Rifle", slot: 0, dmg: 21, head: 1.7, rate: 0.34, burst: 3, burstGap: 0.065, mag: 24, reload: 2.0, hip: 0.02, ads: 0.004, fov: 50, range: 220, fall: [40, 90, 0.75], kick: 0.012, snd: "rifle", pref: 26, desc: "3-round bursts. Deadly when you aim.", stats: [60, 55, 75] },
  rifle:   { name: "Assault Rifle", slot: 0, dmg: 15, head: 1.6, rate: 0.095, auto: true, mag: 30, reload: 1.9, hip: 0.024, ads: 0.006, fov: 56, range: 200, fall: [35, 80, 0.7], kick: 0.011, snd: "rifle", pref: 20, desc: "Full-auto. Good at any range.", stats: [45, 80, 60] },
  shotgun: { name: "Shotgun", slot: 0, dmg: 11, pellets: 9, head: 1.3, rate: 0.85, mag: 6, reload: 2.3, hip: 0.075, ads: 0.055, fov: 66, range: 50, fall: [9, 28, 0.3], kick: 0.06, snd: "shotgun", pref: 6, desc: "Huge damage up close.", stats: [100, 25, 20] },
  sniper:  { name: "Sniper", slot: 0, dmg: 95, head: 2, rate: 1.25, mag: 5, reload: 2.6, hip: 0.07, ads: 0, fov: 20, range: 400, kick: 0.07, scope: true, adsSlow: 0.45, snd: "sniper", pref: 40, desc: "One headshot is enough.", stats: [95, 10, 100] },
  handgun: { name: "Handgun", slot: 1, dmg: 26, head: 1.6, rate: 0.2, mag: 12, reload: 1.3, hip: 0.013, ads: 0.004, fov: 62, range: 140, fall: [25, 60, 0.7], kick: 0.028, snd: "handgun", pref: 18, desc: "Accurate and quick to pull out.", stats: [55, 45, 70] },
  revolver:{ name: "Revolver", slot: 1, dmg: 48, head: 1.75, rate: 0.55, mag: 6, reload: 2.1, hip: 0.016, ads: 0.003, fov: 58, range: 160, fall: [30, 70, 0.7], kick: 0.06, snd: "revolver", pref: 20, desc: "Hits hard, fires slow.", stats: [80, 20, 70] },
  uzi:     { name: "Uzi", slot: 1, dmg: 10, head: 1.4, rate: 0.06, auto: true, mag: 32, reload: 1.6, hip: 0.036, ads: 0.022, fov: 70, range: 90, fall: [14, 40, 0.55], kick: 0.008, snd: "uzi", pref: 11, desc: "Sprays fast up close.", stats: [30, 100, 30] },
  knife:   { name: "Knife", slot: 2, melee: true, dmg: 55, rate: 0.5, range: 3.3, speed: 1.18, snd: "swing", desc: "You run faster with it out.", stats: [55, 65, 8] },
  fists:   { name: "Fists", slot: 2, melee: true, dmg: 34, rate: 0.34, range: 3.0, speed: 1.22, dj: true, snd: "swing", desc: "Quick punches, and you can double jump while they're out (or during a quick melee).", stats: [34, 85, 6] },
  bat:     { name: "Bat", slot: 2, melee: true, dmg: 70, rate: 0.85, range: 3.6, speed: 1.1, knock: 15, snd: "swing", desc: "Slow swings that knock people flying.", stats: [70, 35, 10] },
  grenade: { name: "Grenade", slot: 3, util: true, count: 2, desc: "2 per life. Bounces, then boom. (G)" },
  medkit:  { name: "Medkit", slot: 3, util: true, count: 1, desc: "Heals 50 HP, once per life." },
  // added later: unlocked by levelling up
  lmg:     { name: "LMG", slot: 0, dmg: 17, head: 1.5, rate: 0.085, auto: true, mag: 60, reload: 3.2, hip: 0.032, ads: 0.009, fov: 58, range: 200, fall: [35, 80, 0.7], kick: 0.01, snd: "rifle", pref: 22, desc: "A huge 60-round belt. Slow to reload.", stats: [50, 85, 55] },
  dmr:     { name: "Marksman Rifle", slot: 0, dmg: 45, head: 1.8, rate: 0.36, mag: 10, reload: 2.1, hip: 0.03, ads: 0.001, fov: 40, range: 300, fall: [60, 120, 0.8], kick: 0.04, snd: "revolver", pref: 30, desc: "Semi-auto and pin-point. Two body shots or one headshot.", stats: [75, 35, 90] },
  crossbow:{ name: "Crossbow", slot: 1, dmg: 85, head: 1.6, rate: 0.9, mag: 1, reload: 1.25, hip: 0.02, ads: 0.002, fov: 50, range: 180, fall: [50, 120, 0.8], kick: 0.03, snd: "handgun", pref: 25, desc: "One heavy bolt, then reload.", stats: [85, 12, 80] },
  dbarrel: { name: "Sawed-Off", slot: 1, dmg: 12, pellets: 8, head: 1.2, rate: 0.28, mag: 2, reload: 1.8, hip: 0.09, ads: 0.07, fov: 66, range: 30, fall: [7, 20, 0.3], kick: 0.07, snd: "shotgun", pref: 5, desc: "Two quick blasts. Brutal up close.", stats: [95, 40, 10] },
  katana:  { name: "Katana", slot: 2, melee: true, dmg: 62, rate: 0.6, range: 3.9, speed: 1.15, snd: "swing", desc: "Long reach and quick swings.", stats: [62, 55, 12] },
  // ---- more of the Rivals arsenal ----
  // spin = seconds to reach full speed (it only fires once it's turning); firingSlow = how fast you walk while firing
  minigun: { name: "Minigun", slot: 0, dmg: 11, head: 1.4, rate: 0.045, auto: true, spin: 0.85, firingSlow: 0.6, mag: 120, reload: 4.0, hip: 0.032, ads: 0.016, fov: 60, range: 160, fall: [30, 70, 0.65], kick: 0.005, snd: "uzi", pref: 16, desc: "Spins up, then shreds. You walk slowly while it's firing.", stats: [35, 100, 45] },
  // recharge = ammo per second that comes back on its own (no reloading)
  energy:  { name: "Energy Rifle", slot: 0, dmg: 17, head: 1.5, rate: 0.11, auto: true, mag: 22, recharge: 9, reload: 0, hip: 0.02, ads: 0.005, fov: 55, range: 220, fall: [40, 90, 0.75], kick: 0.009, snd: "laser", tracer: "#22d3ee", pref: 24, desc: "Never reloads: the battery fills back up when you stop shooting.", stats: [50, 70, 65] },
  // proj = fires a real projectile; splash = blast radius; pspeed = how fast it flies
  rpg:     { name: "RPG", slot: 0, proj: "rocket", dmg: 100, splash: 6.5, pspeed: 55, rate: 1.0, mag: 1, reload: 2.3, hip: 0.012, ads: 0.003, fov: 60, range: 300, kick: 0.08, snd: "rocket", pref: 14, desc: "Rockets explode on impact. Fire at your feet to rocket jump!", stats: [100, 10, 70] },
  glauncher:{ name: "Grenade Launcher", slot: 0, proj: "gl", dmg: 80, splash: 5.5, pspeed: 30, fuse: 1.3, rate: 0.55, mag: 4, reload: 2.8, hip: 0.012, ads: 0.004, fov: 62, range: 120, kick: 0.05, snd: "shotgun", pref: 14, desc: "Lobs grenades that pop when they touch someone, or after a moment.", stats: [80, 40, 45] },
  flamer:  { name: "Flamethrower", slot: 0, dmg: 5, pellets: 2, head: 1, rate: 0.06, auto: true, mag: 100, reload: 3.0, hip: 0.09, ads: 0.07, fov: 66, range: 17, fall: [10, 17, 0.5], kick: 0.002, snd: "flame", tracer: "#fb923c", flame: true, pref: 6, desc: "A short cone of fire that melts anyone close.", stats: [60, 100, 15] },
  epistols:{ name: "Energy Pistols", slot: 1, dmg: 14, head: 1.5, rate: 0.13, auto: true, mag: 16, recharge: 8, reload: 0, hip: 0.018, ads: 0.006, fov: 62, range: 130, fall: [25, 60, 0.7], kick: 0.012, snd: "laser", tracer: "#a78bfa", pref: 16, desc: "Twin blasters that recharge on their own.", stats: [40, 75, 50] },
  scythe:  { name: "Scythe", slot: 2, melee: true, dmg: 75, rate: 0.85, range: 4.6, speed: 1.08, snd: "swing", desc: "The longest reach of any melee.", stats: [75, 35, 16] },
  chainsaw:{ name: "Chainsaw", slot: 2, melee: true, dmg: 15, rate: 0.11, range: 3.1, speed: 1.0, snd: "saw", desc: "Hold to keep cutting.", stats: [15, 100, 8] },
  axe:     { name: "Battle Axe", slot: 2, melee: true, dmg: 90, rate: 1.05, range: 3.8, speed: 1.04, knock: 12, snd: "swing", desc: "Huge, slow chops that knock people back.", stats: [90, 25, 10] },
  // throwables: hold the button to cook/aim (you see where it will land), let go to throw
  flashbang:{ name: "Flashbang", slot: 3, util: true, count: 2, desc: "Blinds anyone looking at it when it pops." },
  smoke:   { name: "Smoke Grenade", slot: 3, util: true, count: 2, desc: "A thick cloud of smoke to hide in." },
  molotov: { name: "Molotov", slot: 3, util: true, count: 1, desc: "Smashes and leaves a pool of fire for a few seconds." },
};
export const CHOICES = [["rifle", "burst", "shotgun", "sniper", "lmg", "dmr", "energy", "flamer", "rpg", "minigun", "glauncher"], ["handgun", "revolver", "uzi", "crossbow", "dbarrel", "epistols"], ["knife", "bat", "fists", "katana", "scythe", "chainsaw", "axe"], ["grenade", "medkit", "flashbang", "smoke", "molotov"]];
export const SLOT_NAMES = ["Primary", "Secondary", "Melee", "Utility"];
export const DEFAULT_LOADOUT = ["rifle", "handgun", "knife", "grenade"];

// the level you need to use each weapon (everything else is unlocked from the start)
export const UNLOCK = { burst: 2, uzi: 3, flashbang: 3, shotgun: 4, fists: 5, revolver: 6, medkit: 6, bat: 7, sniper: 8, smoke: 8, energy: 9, lmg: 10, flamer: 11, dbarrel: 12, molotov: 12, epistols: 13, katana: 14, rpg: 15, dmr: 16, scythe: 17, crossbow: 18, chainsaw: 19, minigun: 20, axe: 21, glauncher: 22 };
export const unlockLevel = k => UNLOCK[k] || 1;

// ---- levels: XP from eliminations and matches ----
export const xpForLevel = lvl => 100 + 50 * (lvl - 1);            // XP needed to go from lvl to lvl + 1
export function levelOf(xp) {
  let lvl = 1, left = Math.max(0, xp || 0);
  while (left >= xpForLevel(lvl) && lvl < 200) { left -= xpForLevel(lvl); lvl++; }
  return { lvl, into: left, need: xpForLevel(lvl) };
}
export const XP = { kill: 25, head: 10, win: 150, loss: 50, round: 20 };

// ---- ranked: everyone starts at 1000 ----
export const RANKS = [
  { n: "Bronze", min: 0, c: "#cd7f32", e: "🥉" }, { n: "Silver", min: 1100, c: "#cbd5e1", e: "🥈" }, { n: "Gold", min: 1250, c: "#facc15", e: "🥇" },
  { n: "Platinum", min: 1400, c: "#67e8f9", e: "💠" }, { n: "Diamond", min: 1550, c: "#818cf8", e: "💎" }, { n: "Champion", min: 1700, c: "#f472b6", e: "👑" },
];
export const rankOf = r => [...RANKS].reverse().find(x => (r ?? 1000) >= x.min);
export const RATING_START = 1000;

// ---- the queue pads in the lobby ----
export const PADS = [
  { m: "duel1", n: "1v1", size: 1 }, { m: "duel2", n: "2v2", size: 2 }, { m: "duel3", n: "3v3", size: 3 }, { m: "duel4", n: "4v4", size: 4 }, { m: "duel5", n: "5v5", size: 5 },
  { m: "ranked1", n: "Ranked 1v1", size: 1, ranked: true, mode: "duel1" }, { m: "ranked2", n: "Ranked 2v2", size: 2, ranked: true, mode: "duel2" },
  { m: "ffa", n: "Free For All", size: 8, ffa: true }, { m: "tdm", n: "Team Deathmatch", size: 4 }, { m: "gungame", n: "Gun Game", size: 8, ffa: true },
  { m: "snipers", n: "Snipers Only", size: 8, ffa: true }, { m: "shotguns", n: "Shotgun Frenzy", size: 8, ffa: true }, { m: "melee", n: "Melee Mayhem", size: 8, ffa: true },
];

// ---- maps (built in arena.html); the lobby picks one for each match ----
export const MAP_LIST = [
  { k: "crossroads", n: "Crossroads", d: "City streets with buildings you can climb" },
  { k: "docks", n: "Docks", d: "Shipping containers and a big warehouse" },
  { k: "classic", n: "Classic Arena", d: "The original arena with jump pads" },
];

// 👑 Admin panel ("Worm Admin"): the owner (the "worm" account) and anyone the owner gives it to.
//
// Who is an admin is stored in the database (admins/{uid}), and the database rules only let the owner
// (or an admin with the "admins" permission) change that list. Bans (bans/{uid}) and giving Bricks to
// other people are protected by the rules the same way, so nobody can fake them from the browser console.
//
// The hacks run on your own computer, inside each game:
//  - Each game tells this file what it supports with registerHacks({ hacks: [...], ctx, players, give, actions }).
//  - The game asks hack("fly"), mul("speed"), val("flySpeed")... while it runs its physics.
//  - The game calls adminFrame(dt) once a frame, right before drawing. That's where the hacks that work the same
//    in every game happen: ESP and tracers (drawn on a see-through canvas on top of the game), fullbright, no fog,
//    FOV, freecam, spectate, click teleport, and following / orbiting / sitting on other players.
// hack() only says yes when the database says you have that permission. The anti-cheat in other players' games
// leaves real admins alone (isAdminUid) but still flags anyone faking it.
import { db, ref, get, set, update, remove, onValue, increment, query, orderByKey, orderByChild, startAt, endAt, limitToFirst, push, GHOST } from "./firebase.js";
import { OWNER_CATS, ownerTab, wireOwner, initGhostBar, startOrderAlerts, ordersTab, wireOrders } from "./owner-tools.js";   // 🟢 Online · 📜 Chat logs · 📢 Announce, and spectating from anywhere (owner only)
import { esc, toast } from "./ui.js";
import { GAMES } from "./catalog.js";

const OWNER_NAME = "worm";

// What the owner can hand out. (The keys are the same as before, so admins given out earlier keep working.)
export const PERMS = [
  ["fly", "Fly", "Fly like Roblox"],
  ["noclip", "Noclip", "Walk through walls"],
  ["speed", "Movement mods", "Speed, jump power, gravity, infinite jump, wall climb, anti-void"],
  ["tp", "Teleports", "Teleport to players, click teleport, follow / orbit / headsit / spectate"],
  ["god", "God mode", "Can't be hurt or killed"],
  ["esp", "Visuals", "ESP, tracers, fullbright, no fog, FOV, freecam"],
  ["aimbot", "Aim", "Aimbot, silent aim, triggerbot, hitbox expander"],
  ["ammo", "Gun mods", "Infinite ammo, rapid fire, insta fire, instant reload, full auto, wallbang, melee reach, no recoil, damage"],
  ["killall", "Kill all & kill aura", "Kill all, kill aura, freeze enemies"],
  ["give", "Give stuff to yourself", "Cash, pets, items... in games, for yourself only"],
  ["giveOthers", "Give stuff to others", "Change other players' cash, pets, items... in games (Manage → find them)"],
  ["data", "Game data: their own", "🧬 Change their OWN game settings and save data (pet storage, any value in their save)"],
  ["dataOthers", "Game data: anyone", "🧬 Change anyone's game settings and save data, and settings for everyone"],
  ["bricksSelf", "Bricks for yourself", "Give, take or set your OWN Bricks only"],
  ["bricks", "Bricks for anyone", "Give, take or set anyone's Bricks (including yours)"],
  ["control", "Control other players", "Bring them to you, freeze, launch, kick out of the game, send them a message"],
  ["ban", "Ban", "Ban and unban people"],
  ["admins", "Manage admins", "Give or take away this panel"],
];

// Every hack. v = its number settings: a slider from min to max, plus a box where you can type ANY number (no limit).
// generic = works in any game that hands us its camera and players (see adminFrame), so games don't list it.
const FEATURES = [
  // 🏃 movement
  { id: "fly", perm: "fly", cat: "move", n: "Fly", d: "W flies where you look · E up · Q down", v: [{ k: "flySpeed", l: "Speed", min: 5, max: 200, step: 1, def: 30 }] },
  { id: "noclip", perm: "noclip", cat: "move", n: "Noclip", d: "Walk through walls (ramps still work) · hold Space to float up" },
  { id: "speed", perm: "speed", cat: "move", n: "Speed", d: "Walk and run faster", v: [{ k: "speedMul", l: "Speed ×", min: 1, max: 10, step: 0.1, def: 2.5 }] },
  { id: "jump", perm: "speed", cat: "move", n: "Jump power", d: "Jump higher", v: [{ k: "jumpMul", l: "Jump ×", min: 1, max: 10, step: 0.1, def: 2 }] },
  { id: "infjump", perm: "speed", cat: "move", n: "Infinite jump", d: "Press Space in the air to jump again" },
  { id: "gravity", perm: "speed", cat: "move", n: "Gravity", d: "Below 1 = floaty, above 1 = heavy, below 0 = fall up", v: [{ k: "gravMul", l: "Gravity ×", min: 0, max: 3, step: 0.05, def: 0.35 }] },
  { id: "spider", perm: "speed", cat: "move", n: "Wall climb", d: "Walk into a wall to climb straight up it" },
  { id: "antivoid", perm: "speed", cat: "move", n: "Anti-void", d: "Fall off the map and you pop back to where you last stood" },
  { id: "autopilot", perm: "fly", cat: "move", n: "Autopilot", d: "Plays for you: flies through every gap (Jet Brick), walks to the right colour (Color Floor)" },
  { id: "magnet", perm: "speed", cat: "move", n: "Coin magnet", d: "Pulls coins to you from far away (Jet Brick)", v: [{ k: "magnetRange", l: "Range", min: 2, max: 40, step: 1, def: 12 }] },
  { id: "clicktp", perm: "tp", cat: "move", n: "Click teleport", d: "Hold Ctrl and click to teleport there (first person: where you aim)", generic: true },
  // ⚔️ combat
  { id: "god", perm: "god", cat: "combat", n: "God mode", d: "Nothing can hurt or kill you" },
  { id: "aimbot", perm: "aimbot", cat: "combat", n: "Aimbot", d: "Hold right-click: your aim locks onto the nearest enemy's head", v: [{ k: "aimFov", l: "FOV °", min: 5, max: 180, step: 1, def: 70 }, { k: "aimSmooth", l: "Snap speed", min: 1, max: 60, step: 1, def: 22 }] },
  { id: "silent", perm: "aimbot", cat: "combat", n: "Silent aim", d: "Bullets go to the nearest enemy even if you aren't aiming at them", v: [{ k: "silentFov", l: "FOV °", min: 5, max: 180, step: 1, def: 120 }] },
  { id: "trigger", perm: "aimbot", cat: "combat", n: "Triggerbot", d: "Shoots by itself the moment your crosshair is on an enemy" },
  { id: "hitbox", perm: "aimbot", cat: "combat", n: "Hitbox expander", d: "Enemies are bigger targets for your bullets", v: [{ k: "hitboxMul", l: "Size ×", min: 1, max: 6, step: 0.1, def: 2.5 }] },
  { id: "infammo", perm: "ammo", cat: "combat", n: "Infinite ammo", d: "Never run out, never reload" },
  { id: "rapid", perm: "ammo", cat: "combat", n: "Rapid fire", d: "Shoot faster", v: [{ k: "fireMul", l: "Fire rate ×", min: 1, max: 10, step: 0.1, def: 2.5 }] },
  { id: "norecoil", perm: "ammo", cat: "combat", n: "No recoil & spread", d: "Every bullet goes exactly where you aim" },
  { id: "wallbang", perm: "ammo", cat: "combat", n: "Wallbang", d: "Bullets and melee hits go straight through walls" },
  { id: "reach", perm: "ammo", cat: "combat", n: "Melee reach", d: "Hit people from far away with melee. With Wallbang: across the whole map, through walls", v: [{ k: "reachRange", l: "Reach (studs)", min: 5, max: 500, step: 1, def: 300 }] },
  { id: "instafire", perm: "ammo", cat: "combat", n: "Insta fire", d: "No wait at all between shots or swings (one every frame)" },
  { id: "instareload", perm: "ammo", cat: "combat", n: "Instant reload", d: "Reloading takes no time" },
  { id: "fullauto", perm: "ammo", cat: "combat", n: "Full auto", d: "Every gun keeps firing while you hold the button" },
  { id: "damage", perm: "ammo", cat: "combat", n: "Damage multiplier", d: "Multiply the damage you deal", v: [{ k: "dmgMul", l: "Damage ×", min: 1, max: 20, step: 0.5, def: 2 }] },
  { id: "killaura", perm: "killall", cat: "combat", n: "Kill aura", d: "Hurts every enemy close to you, non-stop", v: [{ k: "auraRange", l: "Range", min: 2, max: 60, step: 1, def: 12 }] },
  { id: "freeze", perm: "killall", cat: "combat", n: "Freeze enemies", d: "Enemies can't move" },
  // 👁 visuals
  { id: "esp", perm: "esp", cat: "visual", n: "ESP", d: "Boxes, names, distance and health through walls", generic: true },
  { id: "tracers", perm: "esp", cat: "visual", n: "Tracers", d: "Lines from you to everyone", generic: true },
  { id: "fullbright", perm: "esp", cat: "visual", n: "Fullbright", d: "Everything lit up, no dark corners", generic: true },
  { id: "nofog", perm: "esp", cat: "visual", n: "No fog", d: "See all the way to the edge of the map", generic: true },
  { id: "fov", perm: "esp", cat: "visual", n: "Field of view", d: "Zoom out (bigger) or in (smaller)", v: [{ k: "fovVal", l: "FOV", min: 30, max: 150, step: 1, def: 100 }], generic: true },
  { id: "freecam", perm: "esp", cat: "visual", n: "Freecam", d: "Fly the camera on its own: WASD, E up, Q down, Shift = fast. You stay still", v: [{ k: "camSpeed", l: "Speed", min: 2, max: 200, step: 1, def: 30 }], generic: true },
];
const FEAT = Object.fromEntries(FEATURES.map(f => [f.id, f]));
const CATS = [
  ["move", "🏃", "Movement"], ["combat", "⚔️", "Combat"], ["visual", "👁", "Visuals"], ["world", "🌍", "World"], ["players", "🎯", "Players"],
  ["give", "🎁", "Give"], ["data", "🧬", "Game data"], ["manage", "🛠", "Manage"], ["orders", "🧾", "Orders"], ...OWNER_CATS, ["admins", "👑", "Admins"], ["bans", "⛔", "Bans"], ["settings", "⚙️", "Settings"],
];
const OWNER_ONLY = new Set(OWNER_CATS.map(c => c[0]));

// ------------------------------------------------------------ state
let myUid = null, owner = false, me = null, ownerUid = null, inited = false;
let admins = {}, bans = {};
const on = {};                              // which hacks are switched on (saved, so they stay on across games and reloads)
let follow = null, spectate = null;         // follow = { uid, mode: "behind" | "orbit" | "headsit" }
let game = { hacks: new Set(), give: [], actions: [], players: null, tp: null, ctx: null, targets: [], spawn: null, emotes: null, remote: null, tweaks: [], saveIO: null };
let selUid = null;   // the player picked in the Players dropdown
// settings that are remembered on this computer: number values, key binds, panel keys, the on-screen list
// EVERYTHING is remembered — which hacks are on, numbers, key binds, emote loop, spawn options, the last tab —
// in two places: this browser (localStorage, instant) and your account (adminCfg/{uid} in the database, private to you),
// so it carries over between games, reloads, leaving and coming back, other tabs, and other computers.
// u = when it was last changed; whichever copy is newer wins.
const DEFAULTS = { on: {}, vals: {}, binds: {}, panelKey: "Insert", panicKey: "End", hud: true, hudSide: "left", pos: null, tab: "move",
  emoteLoop: false, spawn: { kind: "brick", size: 2, count: 1, color: "#f59e0b", rand: true }, u: 0 };
let S = { ...DEFAULTS };
const adopt = x => {
  S = { ...DEFAULTS, ...(x || {}) };
  for (const k of ["on", "vals", "binds"]) S[k] = { ...(S[k] || {}) };            // (the database leaves out empty lists)
  S.spawn = { ...DEFAULTS.spawn, ...(S.spawn || {}) };
  for (const k in on) delete on[k];
  for (const [k, v] of Object.entries(S.on)) if (v && FEAT[k]) on[k] = true;
};
try { adopt(JSON.parse(localStorage.getItem("bh-admin") || "{}")); } catch { /* storage blocked */ }
let cloudT = 0;
function save() {
  S.on = Object.fromEntries(Object.entries(on).filter(([, v]) => v));
  S.u = Date.now();
  try { localStorage.setItem("bh-admin", JSON.stringify(S)); } catch { /* storage blocked */ }
  // the account copy is written a moment later, so dragging a slider doesn't send hundreds of writes
  clearTimeout(cloudT);
  cloudT = setTimeout(pushCloud, 800);
}
function pushCloud() {
  if (!myUid || !isAdmin()) return;
  set(ref(db, `adminCfg/${myUid}`), JSON.parse(JSON.stringify(S))).catch(() => {});
}
// another tab changed the settings: pick them up here too
addEventListener("storage", e => {
  if (e.key !== "bh-admin" || !e.newValue) return;
  try { adopt(JSON.parse(e.newValue)); } catch { return; }
  drawHud(); if (panelOpen()) draw();
});
// leaving the page: make sure the account copy is up to date
addEventListener("pagehide", () => { if (cloudT) { clearTimeout(cloudT); cloudT = 0; pushCloud(); } });
const valDef = k => { for (const f of FEATURES) for (const v of f.v || []) if (v.k === k) return v.def; return k === "orbitR" ? 5 : k === "orbitSpeed" ? 3 : 1; };

// The owner can also limit an admin to some games (admins/{uid}/games = { gameId: true }; none = every game).
// Bans, admins and Bricks are for the whole site, so they work everywhere.
const SITE_WIDE = new Set(["ban", "admins", "bricks", "bricksSelf"]);
const gameOk = p => !me?.games || SITE_WIDE.has(p) || !game.gameId || !!me.games[game.gameId];
/** Do I have this permission? */
export function can(p) { return owner || !!me?.full || (!!me?.p?.[p] && gameOk(p)); }
// controlling players: the whole group ("control"), or single ones (p.c_bring, p.c_kick...)
export const CTRL = [["_bring", "🧲 Bring"], ["_freeze", "🧊 Freeze"], ["_launch", "🚀 Launch"], ["_msg", "💬 Message"], ["_kick", "👢 Kick"]];
const canCtl = op => can("control") || can("c" + op);
const canAnyCtl = () => CTRL.some(([op]) => canCtl(op));
// limits the owner can set: the most Bricks per change, the longest ban (hours). null = no limit.
const limit = k => (owner || me?.full ? null : Number.isFinite(+me?.lim?.[k]) && me?.lim?.[k] != null ? +me.lim[k] : null);
// one hack on its own: an admin can be given a whole group ("Movement mods") or just some of it ("Speed" only).
// Single hacks are saved as p.f_{hack id} (e.g. p.f_speed).
const canFeat = f => can(f.perm) || can("f_" + f.id);
export const isAdmin = () => owner || !!me;
/** Is this hack switched on (and am I allowed to use it)? */
export function hack(id) { const f = FEAT[id]; return !!on[id] && !!f && can(f.perm); }
/** A number setting (what you typed or slid). */
export function val(k) { const v = S.vals[k]; return typeof v === "number" && isFinite(v) ? v : valDef(k); }
/** A multiplier hack: its value when on, 1 when off. mul("speed"), mul("jump"), mul("gravity"), mul("rapid"), mul("damage"), mul("hitbox"). */
export function mul(id) { return hack(id) ? val(FEAT[id].v[0].k) : 1; }
/** Is the admin moving the camera by itself (freecam or spectating)? Games stop your character moving / hide the gun. */
export function adminCam() { return isAdmin() && ((hack("freecam")) || (!!spectate && can("tp"))); }
/** Is this player a real admin (from the database)? Used by the anti-cheat to leave admins alone. */
export function isAdminUid(uid) { return !!uid && (uid === ownerUid || !!admins[uid]); }
const supported = id => game.hacks.has(id) || (FEAT[id]?.generic && !!game.ctx);
const allowed = id => canFeat(FEAT[id]) && supported(id);

/** A game says what it supports:
 *  { hacks: ["fly", ...], ctx: { THREE, scene, camera, canvas, me(), setPos(x,y,z), ray(ox,oy,oz,dx,dy,dz,max), height },
 *    players: () => [{ uid, name, x, y, z, ry, hp, maxHp, enemy, bot }], targets: () => [{ name, x, y, z, hp, maxHp }],
 *    tp(uid), give: [{ label, kind: "number"|"select"|"none"|"fields", options, value, fields: [{ kind, label, options, value }], run(value...) }],
 *      (a "number" row can also have get() and set(v) instead of run: then the panel shows Give, Take and Set to)
 *    actions: [{ label, perm, cat, run() }], spawn: { run(kind, size, color, count), clear() }, emotes: { list, play(name, loop), stop() } } */
export function registerHacks(spec) {
  for (const h of spec.hacks || []) game.hacks.add(h);
  if (spec.players) game.players = spec.players;
  if (spec.tp) game.tp = spec.tp;
  if (spec.ctx) game.ctx = spec.ctx;
  if (spec.spawn) game.spawn = spec.spawn;
  if (spec.emotes) game.emotes = spec.emotes;
  if (spec.targets) game.targets.push(spec.targets);
  if (spec.give) game.give.push(...spec.give);
  if (spec.actions) game.actions.push(...spec.actions);
  if (spec.remote) game.remote = spec.remote;
  if (spec.gameId) game.gameId = spec.gameId;   // { id: game id, title, ops: [...] }: what an admin can change for OTHER players
  if (spec.tweaks) game.tweaks.push(...spec.tweaks);
  if (spec.saveIO) game.saveIO = spec.saveIO;
  watchTweaks();
  if (panelOpen()) draw();
}

// ------------------------------------------------------------ ⚙️ game settings ("tweaks")
// A game can let admins change its rules for one player, or for everyone:
//   registerHacks({ tweaks: [{ id: "petMax", label: "Pet storage", def: () => 100, min: 0, max: 100000, int: true }] })
// The game asks tweak("petMax", normalValue) wherever it uses that number. The values live in
// gameTweaks/{gameId}/{uid} (just that player) and gameTweaks/{gameId}/_all (everyone); the player's own wins.
// Only admins can write them (database.rules.json), and they work for everyone, not just admins.
const TW = { mine: {}, all: {}, on: false, got: 0 };
const tweakCbs = [];
let tweakDone = null;
const tweakWait = new Promise(r => { tweakDone = r; setTimeout(r, 3000); });   // (never waits more than 3 s)
/** Resolves once this player's settings have loaded. */
export const tweaksReady = () => tweakWait;
export function tweak(id, fallback) {
  const v = TW.mine[id] ?? TW.all[id];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}
/** Runs cb whenever an admin changes this player's settings for this game. */
export function onTweaks(cb) { tweakCbs.push(cb); }
function watchTweaks() {
  if (TW.on || !myUid || !game.gameId) return;
  TW.on = true;
  const changed = () => { tweakCbs.forEach(f => { try { f(); } catch (e) { console.error(e); } }); if (panelOpen() && tab === "data") drawBody(); };
  const got = () => { if (++TW.got >= 2) tweakDone(); };
  let a = true, b = true;
  onValue(ref(db, `gameTweaks/${game.gameId}/${myUid}`), s => { TW.mine = s.val() || {}; if (a) { a = false; got(); } changed(); }, () => { if (a) { a = false; got(); } });
  onValue(ref(db, `gameTweaks/${game.gameId}/_all`), s => { TW.all = s.val() || {}; if (b) { b = false; got(); } changed(); }, () => { if (b) { b = false; got(); } });
}

function setOn(id, v, quiet) {
  if (v && !allowed(id)) return;
  on[id] = !!v;
  save();
  if (id === "freecam" && v && game.ctx) fc.pos = game.ctx.camera.position.clone();
  if (!quiet) toast(`${FEAT[id].n} ${v ? "on" : "off"}`);
  const box = document.querySelector(`#adm [data-tog="${id}"]`);
  if (box) { box.checked = !!v; box.closest(".adm-f")?.classList.toggle("on", !!v); }
  drawHud();
}
function allOff() {
  for (const k in on) on[k] = false;
  follow = null; spectate = null;
  save();
  toast("👑 Everything off");
  if (panelOpen()) draw();
  drawHud();
}

// ------------------------------------------------------------ start-up
/** Call once you know who's logged in. place = where to put the 👑 button. */
export function initAdmin(user, profile, place) {
  if (inited || !user) return;
  inited = true;
  myUid = user.uid;
  myDisplayName = String(profile?.username || "an admin").slice(0, 30);
  watchTweaks();
  onValue(ref(db, `users/${user.uid}/bricks`), s => { myBricks = s.val() || 0; }, () => {});
  // (by the name the account was made with, so the owner stays the owner even after changing username or display name)
  owner = !user.isAnonymous && String(String(user.email || "").split("@")[0] || profile?.handle || profile?.username || "").toLowerCase() === OWNER_NAME;
  get(ref(db, `usernames/${OWNER_NAME}`)).then(s => { ownerUid = s.val(); }).catch(() => {});
  // your saved hack settings from your account: use them if they're newer than this browser's copy
  get(ref(db, `adminCfg/${myUid}`)).then(s => {
    const cloud = s.val();
    if (cloud && (+cloud.u || 0) > (+S.u || 0)) {
      adopt(cloud);
      try { localStorage.setItem("bh-admin", JSON.stringify(S)); } catch { /* storage blocked */ }
      drawHud(); if (panelOpen()) draw();
    } else if ((+S.u || 0) > (+cloud?.u || 0)) pushCloud();   // this browser has newer settings: send them up
  }).catch(() => {});
  onValue(ref(db, "admins"), s => {
    admins = s.val() || {};
    me = admins[myUid] || null;
    showButton(place);
    if (panelOpen()) draw();
  }, () => {});
  // bans: you get a full-screen message as soon as you're banned (the database also refuses your writes)
  onValue(ref(db, `bans/${myUid}`), s => banScreen(s.val()), () => {});
  if (owner) showButton(place);
  // 👻 opened from 🟢 Online → 🎥 Spectate: the camera follows them, with a bar at the top (owner-tools.js)
  if (GHOST && owner) initGhostBar({ players: () => (game.players ? game.players() : []), spec: uid => { spectate = uid; drawHud(); }, specNow: () => spectate, supported: () => !!game.players });
  addEventListener("keydown", onKey, true);
  addEventListener("keyup", e => { fc.keys[e.code] = false; }, true);
  addEventListener("blur", () => { fc.keys = {}; });
  // Ctrl + click = click teleport (caught before the game sees the click, so it doesn't also shoot)
  for (const type of ["pointerdown", "mousedown"]) addEventListener(type, e => {
    if (!e.ctrlKey || e.button !== 0 || !hack("clicktp") || !game.ctx) return;
    if (e.target.closest?.("#adm, button, input, select, a")) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (type === "pointerdown") clickTeleport(e);
  }, true);
}

const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "") || document.activeElement?.isContentEditable;
function onKey(e) {
  fc.keys[e.code] = true;
  if (!isAdmin()) return;
  // waiting for a key to bind?
  if (binding) {
    e.preventDefault(); e.stopImmediatePropagation();
    const clear = e.code === "Escape" || e.code === "Backspace";
    if (binding === "@panel") S.panelKey = clear ? "Insert" : e.code;
    else if (binding === "@panic") S.panicKey = clear ? "" : e.code;
    else if (clear) delete S.binds[binding];
    else {
      for (const k in S.binds) if (S.binds[k] === e.code) delete S.binds[k];   // one key = one hack
      S.binds[binding] = e.code;
    }
    binding = null; save(); draw();
    return;
  }
  if (typing() || e.repeat) return;
  if (e.code === S.panelKey) { e.preventDefault(); togglePanel(); return; }
  if (S.panicKey && e.code === S.panicKey) { allOff(); return; }
  for (const [id, code] of Object.entries(S.binds)) if (code === e.code && FEAT[id] && allowed(id)) setOn(id, !on[id]);
}

// ⛔ Banned: in a game you get kicked straight away (the page goes back to the home page, which closes the game's
// connection, so the server removes you from the room and other players stop seeing you). On the home page you get
// a full-screen message instead. The database also refuses a banned player's game writes (database.rules.json).
let kicking = false;
function banScreen(b) {
  const old = document.getElementById("ban-screen");
  const active = b && b.until > Date.now();
  if (!active) { old?.remove(); return; }
  if (/\/games\//.test(location.pathname)) return kick(b);
  if (old) return;
  const d = document.createElement("div");
  d.id = "ban-screen";
  d.style.cssText = "position:fixed;inset:0;z-index:10000;display:grid;place-items:center;background:rgba(5,6,10,.95);color:#fff;text-align:center;padding:20px";
  const forever = b.until > 9e14;
  d.innerHTML = `<div style="max-width:460px"><div style="font-size:54px">⛔</div><h2 style="margin:8px 0">You're banned</h2>
    <p style="font-weight:700;margin-bottom:6px">${forever ? "This ban is permanent." : `Until ${esc(new Date(b.until).toLocaleString())}.`}</p>
    ${b.reason ? `<p class="muted" style="font-weight:700">Reason: ${esc(b.reason)}</p>` : ""}</div>`;
  document.body.appendChild(d);
  if (!forever) setTimeout(() => banScreen(b), Math.min(2 ** 31 - 1, b.until - Date.now() + 500));
}

function kick(b) {
  if (kicking) return;
  kicking = true;
  const forever = b.until > 9e14;
  const d = document.createElement("div");
  d.id = "ban-screen";
  d.style.cssText = "position:fixed;inset:0;z-index:10000;display:grid;place-items:center;background:rgba(5,6,10,.97);color:#fff;text-align:center;padding:20px";
  d.innerHTML = `<div style="max-width:460px"><div style="font-size:54px">⛔</div><h2 style="margin:8px 0">You've been banned</h2>
    <p style="font-weight:700;margin-bottom:6px">You were kicked from this game. ${forever ? "This ban is permanent." : `Banned until ${esc(new Date(b.until).toLocaleString())}.`}</p>
    ${b.reason ? `<p class="muted" style="font-weight:700">Reason: ${esc(b.reason)}</p>` : ""}</div>`;
  document.body.appendChild(d);
  document.exitPointerLock?.();
  // stop the game hearing the keyboard and mouse while the page changes
  for (const t of ["keydown", "keyup", "pointerdown", "mousedown", "touchstart", "wheel"]) addEventListener(t, e => { e.stopImmediatePropagation(); e.preventDefault(); }, { capture: true, passive: false });
  setTimeout(() => location.replace("../index.html"), 2500);
}

// ------------------------------------------------------------ every frame (games call this right before drawing)
const fc = { pos: null, keys: {} };          // freecam position and the keys being held
let overlay = null, octx = null, fbLight = null, savedFog = null, origFov = null, specPos = null, auraT = 0, clock = 0, hudT = 0;
const lastSafe = { x: 0, y: 0, z: 0, ok: false };
export function adminFrame(dt) {
  const c = game.ctx;
  if (!c || !isAdmin()) { if (octx) clearOverlay(); return; }
  clock += dt;
  const { THREE, camera, scene } = c;
  const mine = c.me?.();
  const list = game.players ? game.players() : [];

  // follow someone: stand behind them, circle around them, or sit on their head
  if (follow && can("tp") && mine) {
    const t = list.find(p => p.uid === follow.uid);
    if (!t) follow = null;
    else {
      const ry = t.ry || 0;
      if (follow.mode === "behind") c.setPos(t.x - Math.sin(ry) * 2.4, t.y, t.z - Math.cos(ry) * 2.4);
      else if (follow.mode === "orbit") { const a = clock * val("orbitSpeed"), r = val("orbitR"); c.setPos(t.x + Math.cos(a) * r, t.y, t.z + Math.sin(a) * r); }
      else c.setPos(t.x, t.y + (c.height || 2.3) + 0.15, t.z);
    }
  }
  // anti-void: remember the last spot you stood on (games call adminVoid when you fall out)
  if (mine && mine.grounded) { lastSafe.x = mine.x; lastSafe.y = mine.y; lastSafe.z = mine.z; lastSafe.ok = true; }

  // camera: spectate someone, or freecam
  if (spectate && can("tp")) {
    const t = list.find(p => p.uid === spectate);
    if (!t) { if (!GHOST) spectate = null; }   // (spectating from 🟢 Online: keep waiting for them to show up)
    else {
      const ry = t.ry || 0, want = new THREE.Vector3(t.x - Math.sin(ry) * 7, t.y + 4, t.z - Math.cos(ry) * 7);
      specPos = specPos ? specPos.lerp(want, Math.min(1, dt * 6)) : want;
      camera.position.copy(specPos); camera.lookAt(t.x, t.y + 1.8, t.z);
    }
  } else specPos = null;
  if (hack("freecam") && !spectate) {
    if (!fc.pos) fc.pos = camera.position.clone();
    const f = new THREE.Vector3(); camera.getWorldDirection(f);
    const r = new THREE.Vector3().crossVectors(f, camera.up).normalize(), k = fc.keys;
    const mv = new THREE.Vector3()
      .addScaledVector(f, (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0))
      .addScaledVector(r, (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0));
    mv.y += (k.KeyE || k.Space ? 1 : 0) - (k.KeyQ ? 1 : 0);
    if (mv.lengthSq() > 0) fc.pos.addScaledVector(mv.normalize(), val("camSpeed") * (k.ShiftLeft || k.ShiftRight ? 3 : 1) * dt);
    camera.position.copy(fc.pos);
  } else fc.pos = null;

  // FOV
  if (hack("fov")) { if (origFov == null) origFov = camera.fov; camera.fov = val("fovVal"); camera.updateProjectionMatrix(); }
  else if (origFov != null) { camera.fov = origFov; camera.updateProjectionMatrix(); origFov = null; }
  // fullbright: one bright light that lights everything evenly
  if (hack("fullbright")) { if (!fbLight) fbLight = new THREE.AmbientLight(0xffffff, 2.2); if (fbLight.parent !== scene) scene.add(fbLight); }
  else if (fbLight?.parent) fbLight.parent.remove(fbLight);
  // no fog (games can make new fog, e.g. when the sky changes, so keep clearing it)
  if (hack("nofog")) { if (scene.fog) { savedFog = scene.fog; scene.fog = null; } }
  else if (savedFog) { if (!scene.fog) scene.fog = savedFog; savedFog = null; }

  drawOverlay(c, list, mine);
  if ((hudT -= dt) <= 0) { hudT = 0.5; drawHud(); }
}
/** Anti-void: games call this when you fall out of the map. Returns true if it saved you. */
export function adminVoid() {
  if (!hack("antivoid") || !lastSafe.ok || !game.ctx) return false;
  game.ctx.setPos(lastSafe.x, lastSafe.y + 0.05, lastSafe.z);
  return true;
}
/** Kill aura timing for games: true a few times a second while kill aura is on. */
export function auraTick(dt) {
  if (!hack("killaura")) return false;
  auraT -= dt;
  if (auraT > 0) return false;
  auraT = 0.25; return true;
}

// ESP and tracers, drawn on a see-through canvas over the game
function clearOverlay() { if (octx) octx.clearRect(0, 0, overlay.width, overlay.height); }
function drawOverlay(c, list, mine) {
  const esp = hack("esp"), tr = hack("tracers");
  if (!esp && !tr) { if (octx) clearOverlay(); return; }
  if (!overlay) {
    overlay = document.createElement("canvas");
    overlay.id = "adm-overlay";
    overlay.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9300";
    document.body.appendChild(overlay); octx = overlay.getContext("2d");
  }
  const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
  if (overlay.width !== W || overlay.height !== H) { overlay.width = W; overlay.height = H; }
  const g = octx; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, innerWidth, innerHeight);
  const rect = c.canvas.getBoundingClientRect(), v = new c.THREE.Vector3(), cam = c.camera, hgt = c.height || 2.3;
  cam.updateMatrixWorld();   // the camera may have just moved (spectate, freecam); three.js only updates this when drawing
  const toScreen = (x, y, z) => { v.set(x, y, z).project(cam); return v.z > 1 || v.z < -1 ? null : [rect.left + (v.x + 1) / 2 * rect.width, rect.top + (1 - v.y) / 2 * rect.height]; };
  const all = [...list.map(p => ({ ...p, kind: p.enemy === false ? "friend" : "player" })), ...game.targets.flatMap(f => f().map(t => ({ ...t, kind: "npc" })))];
  g.font = "700 12px system-ui, sans-serif"; g.textAlign = "center"; g.lineWidth = 1.5;
  for (const p of all) {
    if (p.dead) continue;
    const ph = p.h || hgt, feet = toScreen(p.x, p.y, p.z), head = toScreen(p.x, p.y + ph, p.z);
    const col = p.kind === "friend" ? "#22c55e" : p.kind === "npc" ? "#fb923c" : "#f43f5e";
    if (tr && feet) { g.strokeStyle = col; g.globalAlpha = 0.7; g.beginPath(); g.moveTo(rect.left + rect.width / 2, rect.bottom); g.lineTo(feet[0], feet[1]); g.stroke(); g.globalAlpha = 1; }
    if (!esp || !feet || !head) continue;
    const h = Math.max(6, feet[1] - head[1]), w = h * 0.55, x = feet[0] - w / 2, y = head[1];
    g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 3.5; g.strokeRect(x, y, w, h);
    g.strokeStyle = col; g.lineWidth = 1.5; g.strokeRect(x, y, w, h);
    if (p.maxHp && p.hp != null) {   // health bar down the left side
      const f = Math.max(0, Math.min(1, p.hp / p.maxHp));
      g.fillStyle = "rgba(0,0,0,.7)"; g.fillRect(x - 6, y - 1, 4, h + 2);
      g.fillStyle = f > 0.6 ? "#22c55e" : f > 0.3 ? "#facc15" : "#ef4444"; g.fillRect(x - 5, y + h * (1 - f), 2, h * f);
    }
    const dist = mine ? Math.round(Math.hypot(p.x - mine.x, p.y - mine.y, p.z - mine.z)) : null;
    const label = `${p.name || "?"}${dist != null ? ` [${dist}m]` : ""}`;
    g.lineWidth = 3; g.strokeStyle = "rgba(0,0,0,.85)"; g.strokeText(label, feet[0], y - 5); g.fillStyle = "#fff"; g.fillText(label, feet[0], y - 5);
  }
}
function clickTeleport(e) {
  const c = game.ctx, { THREE, camera, canvas } = c;
  const dir = new THREE.Vector3();
  if (document.pointerLockElement || e.target !== canvas) camera.getWorldDirection(dir);
  else {
    const r = canvas.getBoundingClientRect();
    dir.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
  }
  const o = camera.position, d = c.ray(o.x, o.y, o.z, dir.x, dir.y, dir.z, 2000);
  if (!(d < 2000)) { toast("Nothing there to teleport to.", "err"); return; }
  const back = Math.min(0.6, d);   // stop just in front of what you clicked so you don't land inside it
  c.setPos(o.x + dir.x * (d - back), o.y + dir.y * (d - back) + 0.05, o.z + dir.z * (d - back));
}

// the list of hacks that are on (like an executor's "array list")
let hudEl = null;
function drawHud() {
  const ids = FEATURES.filter(f => on[f.id] && can(f.perm)).map(f => f.n);
  if (follow) ids.push({ behind: "Stay behind", orbit: "Orbit", headsit: "Headsit" }[follow.mode]);
  if (spectate) ids.push("Spectate");
  if (!S.hud || !isAdmin() || !ids.length) { hudEl?.remove(); hudEl = null; return; }
  if (!hudEl) { hudEl = document.createElement("div"); hudEl.id = "adm-hud"; document.body.appendChild(hudEl); css(); }
  hudEl.className = S.hudSide === "right" ? "right" : "";
  ids.sort((a, b) => b.length - a.length);
  const html = `<b>👑 Worm Admin</b>` + ids.map((n, i) => `<span style="--h:${(i * 28) % 360}">${esc(n)}</span>`).join("");
  if (hudEl.innerHTML !== html) hudEl.innerHTML = html;
}

// ------------------------------------------------------------ the panel
let btn = null;
function showButton(place) {
  if (!isAdmin()) { btn?.remove(); btn = null; document.getElementById("adm")?.remove(); follow = spectate = null; drawHud(); return; }
  if (btn) return;
  startOrderAlerts(n => { if (btn) { btn.dataset.n = n || ""; btn.title = n ? `Admin panel: ${n} Ko-fi order${n === 1 ? "" : "s"} waiting` : "Admin panel"; } if (panelOpen() && tab === "orders") drawBody(); });
  btn = document.createElement("button");
  btn.className = "adm-btn"; btn.title = "Admin panel"; btn.textContent = "👑";
  btn.onclick = togglePanel;
  const host = (typeof place === "string" ? document.querySelector(place) : place) || null;
  if (host) host.prepend(btn); else { btn.classList.add("float"); document.body.appendChild(btn); }
  css();
}
const panelOpen = () => !!document.getElementById("adm");
let tab = S.tab || "move", found = null, search = "", binding = null, refreshTimer = 0;
function togglePanel() {
  const old = document.getElementById("adm");
  if (old) { S.pos = { x: old.offsetLeft, y: old.offsetTop, w: old.offsetWidth, h: old.offsetHeight }; save(); old.remove(); clearInterval(refreshTimer); return; }
  if (!isAdmin()) return;
  css();
  const p = document.createElement("div");
  p.id = "adm";
  if (S.pos) {
    // put it back where you left it (but always on screen)
    p.style.left = Math.max(0, Math.min(innerWidth - 200, S.pos.x)) + "px"; p.style.top = Math.max(0, Math.min(innerHeight - 80, S.pos.y)) + "px";
    p.style.right = "auto"; if (S.pos.w) p.style.width = S.pos.w + "px"; if (S.pos.h) p.style.height = S.pos.h + "px";
  }
  p.innerHTML = `<div class="adm-head"><b>👑 Worm Admin <small>${owner ? "owner" : me?.full ? "full" : "partial"}</small></b>
      <input class="adm-search" placeholder="🔍 Search hacks…" value="${esc(search)}"><button class="adm-x" title="Close">✕</button></div>
    <div class="adm-main"><nav class="adm-side"></nav><div class="adm-body"></div></div>`;
  document.body.appendChild(p);
  document.exitPointerLock?.();
  // drag the panel around by its title bar
  const head = p.querySelector(".adm-head");
  head.onpointerdown = e => {
    if (e.target.closest("input, button")) return;
    const sx = e.clientX - p.offsetLeft, sy = e.clientY - p.offsetTop;
    head.setPointerCapture(e.pointerId);
    head.onpointermove = m => { p.style.left = Math.max(0, Math.min(innerWidth - 120, m.clientX - sx)) + "px"; p.style.top = Math.max(0, Math.min(innerHeight - 40, m.clientY - sy)) + "px"; p.style.right = "auto"; };
    head.onpointerup = () => { head.onpointermove = null; S.pos = { x: p.offsetLeft, y: p.offsetTop, w: p.offsetWidth, h: p.offsetHeight }; save(); };
  };
  p.querySelector(".adm-x").onclick = togglePanel;
  const sIn = p.querySelector(".adm-search");
  sIn.oninput = () => { search = sIn.value.trim().toLowerCase(); drawBody(); };
  sIn.onkeydown = e => { e.stopPropagation(); if (e.key === "Escape") { sIn.value = ""; search = ""; drawBody(); sIn.blur(); } };
  // keep the in-game player list fresh while you look at it (not while you're typing)
  refreshTimer = setInterval(() => { if (panelOpen() && tab === "players" && !search && !p.contains(document.activeElement)) drawBody(); }, 1500);
  draw();
}
function visibleCats() {
  const has = cat => FEATURES.some(f => f.cat === cat && allowed(f.id)) || game.actions.some(a => (a.cat || (a.perm === "killall" ? "combat" : "give")) === cat && can(a.perm));
  return CATS.filter(([k]) =>
    k === "move" || k === "combat" || k === "visual" ? has(k)
    : k === "world" ? !!(game.spawn && can("give")) || !!game.emotes || has("world")
    : k === "players" ? !!game.players && can("tp")
    : k === "give" ? (game.give.length && can("give")) || can("bricksSelf") || can("bricks") || has("give")
    : k === "data" ? !!game.gameId && (can("data") || can("dataOthers"))
    : OWNER_ONLY.has(k) ? owner
    : k === "admins" ? can("admins")
    : k === "bans" ? can("ban")
    : true);
}
function draw() {
  const p = document.getElementById("adm");
  if (!p) return;
  const cats = visibleCats();
  if (!cats.some(([k]) => k === tab)) tab = cats[0]?.[0] || "settings";
  p.querySelector(".adm-side").innerHTML = cats.map(([k, ic, l]) => `<button class="${tab === k && !search ? "on" : ""}" data-tab="${k}"><span>${ic}</span>${l}</button>`).join("");
  p.querySelectorAll("[data-tab]").forEach(b => (b.onclick = () => {
    tab = b.dataset.tab; search = ""; p.querySelector(".adm-search").value = "";
    S.tab = tab; save();
    if (tab === "bans") loadBans();
    draw();
  }));
  drawBody();
}
function drawBody() {
  const p = document.getElementById("adm");
  if (!p) return;
  const body = p.querySelector(".adm-body");
  p.querySelectorAll(".adm-side button").forEach(b => b.classList.toggle("on", !search && b.dataset.tab === tab));
  let h;
  if (search) {
    // search: every hack (in any category) whose name or description matches
    const hits = FEATURES.filter(f => allowed(f.id) && (f.n + " " + f.d).toLowerCase().includes(search));
    const gv = game.give.filter(g => can("give") && g.label.toLowerCase().includes(search));
    h = hits.length || gv.length ? hits.map(featRow).join("") + (gv.length ? `<div class="adm-sec">Give</div>` + gv.map(giveRow).join("") : "") : `<p class="adm-note">Nothing called "${esc(search)}" here.</p>`;
  } else h = tab === "move" || tab === "combat" || tab === "visual" ? featTab(tab)
    : tab === "world" ? worldTab() : tab === "players" ? playersTab() : tab === "give" ? giveTab() : tab === "manage" ? manageTab() : tab === "data" ? dataTab()
    : tab === "orders" ? ordersTab()
    : OWNER_ONLY.has(tab) && owner ? ownerTab(tab, drawBody)
    : tab === "admins" ? adminsTab() : tab === "bans" ? bansTab() : settingsTab();
  const keep = body.scrollTop;
  body.innerHTML = h;
  body.scrollTop = keep;
  wire(body);
  if (tab === "orders") wireOrders(body, () => myDisplayName);
  if (owner) wireOwner(body, { redraw: drawBody, go: t => { tab = t; S.tab = t; save(); draw(); }, myName: () => myDisplayName, searchUsers });
}

// one hack: an on/off switch, its name, a key bind button, and its number settings
const keyName = c => !c ? "" : c.replace(/^Key/, "").replace(/^Digit/, "").replace(/^Numpad/, "Num ").replace("Left", " L").replace("Right", " R").replace("Arrow", "↑→↓←".includes(c) ? "" : "Arrow ");
function featRow(f) {
  const vs = (f.v || []).map(v => {
    const x = val(v.k), sl = Math.max(v.min, Math.min(v.max, x));
    return `<div class="adm-val"><span>${esc(v.l)}</span><input type="range" min="${v.min}" max="${v.max}" step="${v.step}" value="${sl}" data-range="${v.k}"><input type="number" step="any" value="${x}" data-num="${v.k}" title="Type any number (no limit)"></div>`;
  }).join("");
  const b = S.binds[f.id];
  return `<div class="adm-f ${on[f.id] ? "on" : ""}">
    <label class="adm-sw" title="On / off"><input type="checkbox" data-tog="${f.id}" ${on[f.id] ? "checked" : ""}><i></i></label>
    <div class="adm-fi"><b>${esc(f.n)}</b><small>${esc(f.d)}</small></div>
    <button class="adm-bind ${b ? "set" : ""} ${binding === f.id ? "wait" : ""}" data-bind="${f.id}" title="Pick a key that turns this on and off">${binding === f.id ? "Press a key…" : b ? "⌨ " + esc(keyName(b)) : "+ key"}</button>
    ${vs}</div>`;
}
function featTab(cat) {
  const list = FEATURES.filter(f => f.cat === cat && allowed(f.id));
  const hidden = FEATURES.filter(f => f.cat === cat && can(f.perm) && !supported(f.id)).length;
  let h = list.map(featRow).join("");
  const acts = game.actions.filter(a => (a.cat || (a.perm === "killall" ? "combat" : "give")) === cat && can(a.perm));
  if (acts.length) h += `<div class="adm-sec">Actions</div><div class="adm-acts">${acts.map(a => `<button class="btn btn-sm" data-act="${game.actions.indexOf(a)}">${esc(a.label)}</button>`).join("")}</div>`;
  if (hidden) h += `<p class="adm-note">${hidden} more ${cat === "combat" ? "combat " : ""}hack${hidden > 1 ? "s" : ""} only work in other games (like Blitz Arena or Zombie Apocalypse).</p>`;
  return h || `<p class="adm-note">Nothing here in this game.</p>`;
}
function playersTab() {
  const pl = game.players ? game.players() : [];
  const c = game.ctx, mine = c?.me?.();
  if (!pl.some(x => x.uid === selUid)) selUid = pl[0]?.uid || null;
  const sel = pl.find(x => x.uid === selUid);
  // pick someone from the dropdown, then press what to do to them
  let h = `<div class="adm-card"><div class="adm-row"><b>Player</b><select data-a="psel" style="flex:1">${pl.map(x => `<option value="${esc(x.uid)}" ${x.uid === selUid ? "selected" : ""}>${esc(x.name || "?")}${x.bot ? " (bot)" : ""}</option>`).join("") || `<option>Nobody else is here</option>`}</select></div>`;
  if (sel) {
    const fm = follow?.uid === sel.uid ? follow.mode : null;
    const B = (mode, label) => `<button class="btn btn-sm ${fm === mode ? "btn-primary" : ""}" data-follow="${esc(sel.uid)}" data-mode="${mode}">${label}</button>`;
    h += `<div class="adm-acts">${game.tp ? `<button class="btn btn-sm" data-tp="${esc(sel.uid)}">📍 Teleport to</button>` : ""}${c ? B("behind", "🔙 Stay behind") + B("orbit", "🌀 Orbit") + B("headsit", "🪑 Headsit") + `<button class="btn btn-sm ${spectate === sel.uid ? "btn-primary" : ""}" data-spec="${esc(sel.uid)}">🎥 Spectate</button>` : ""}${!sel.bot ? `<button class="btn btn-sm" data-pick="${esc(sel.uid)}" data-pname="${esc(sel.name)}">🛠 Manage</button>` : ""}</div>`;
  }
  h += `</div><div class="adm-row"><span class="adm-note" style="flex:1">${pl.length} other player${pl.length === 1 ? "" : "s"} here</span>${follow || spectate ? `<button class="btn btn-sm" data-a="stopfollow">⏹ Stop following / spectating</button>` : ""}</div>`;
  h += pl.map(x => {
    const d = mine && x.x != null ? ` · ${Math.round(Math.hypot(x.x - mine.x, x.y - mine.y, x.z - mine.z))}m` : "";
    const hp = x.maxHp && x.hp != null ? ` · ❤️ ${Math.ceil(x.hp)}` : "";
    const fm = follow?.uid === x.uid ? follow.mode : null, sp = spectate === x.uid;
    const B = (mode, label) => `<button class="btn btn-sm ${fm === mode ? "btn-primary" : ""}" data-follow="${esc(x.uid)}" data-mode="${mode}">${label}</button>`;
    const ctl = !x.bot && canAnyCtl() && x.uid !== myUid && (x.uid !== ownerUid || owner) ? controlButtons(x.uid, x.name) : "";
    return `<div class="adm-player"><div><b>${esc(x.name || "?")}</b><small>${x.bot ? "bot" : "player"}${d}${hp}</small></div>${ctl}
      <div class="adm-acts">${game.tp ? `<button class="btn btn-sm" data-tp="${esc(x.uid)}">📍 Teleport</button>` : ""}${c ? B("behind", "🔙 Behind") + B("orbit", "🌀 Orbit") + B("headsit", "🪑 Headsit") : ""}${c ? `<button class="btn btn-sm ${sp ? "btn-primary" : ""}" data-spec="${esc(x.uid)}">🎥 Spectate</button>` : ""}</div></div>`;
  }).join("") || `<p class="adm-note">Nobody else is here right now.</p>`;
  if (c) h += `<div class="adm-sec">Orbit settings</div>
    <div class="adm-val"><span>Radius</span><input type="range" min="1" max="30" step="0.5" value="${Math.min(30, val("orbitR"))}" data-range="orbitR"><input type="number" step="any" value="${val("orbitR")}" data-num="orbitR"></div>
    <div class="adm-val"><span>Speed</span><input type="range" min="0.2" max="15" step="0.1" value="${Math.min(15, val("orbitSpeed"))}" data-range="orbitSpeed"><input type="number" step="any" value="${val("orbitSpeed")}" data-num="orbitSpeed"></div>`;
  return h;
}
const EMOTE_ICONS = { wave: "👋", point: "👉", cheer: "🙌", salute: "🫡", shrug: "🤷", laugh: "😂", clap: "👏", dance: "🕺", jumpingjacks: "🤸", sit: "🪑", punch: "👊", swing: "🏏", idle: "🧍", floss: "💃", robotdance: "🤖", flex: "💪", bow: "🙇", headbang: "🤘" };
const nice = k => k.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, c => c.toUpperCase()).replace("Jumpingjacks", "Jumping jacks").replace("Robotdance", "Robot dance").replace("Headbang", "Head bang");
function worldTab() {
  let h = featTab("world").replace(/<p class="adm-note">Nothing here in this game.<\/p>/, "");
  if (game.spawn && can("give")) h += `<div class="adm-sec">Spawn physics objects</div>
    <div class="adm-card"><div class="adm-row">
      <select id="adm-sk">${[["brick", "🧱 Brick"], ["box", "📦 Box"], ["ball", "⚽ Ball"]].map(([v, l]) => `<option value="${v}" ${S.spawn.kind === v ? "selected" : ""}>${l}</option>`).join("")}</select>
      <label class="adm-mini">Size <input id="adm-ss" type="number" step="any" value="${+S.spawn.size || 2}" style="width:64px" title="Any size"></label>
      <label class="adm-mini">How many <input id="adm-sn" type="number" step="1" value="${+S.spawn.count || 1}" style="width:64px" title="Any amount"></label>
      <label class="adm-mini">Colour <input id="adm-sc" type="color" value="${esc(/^#[0-9a-f]{6}$/i.test(S.spawn.color) ? S.spawn.color : "#f59e0b")}"></label>
      <label class="adm-mini"><input id="adm-sr" type="checkbox" ${S.spawn.rand ? "checked" : ""}> Random colours</label></div>
      <div class="adm-acts"><button class="btn btn-sm btn-primary" data-a="spawn">✨ Spawn</button><button class="btn btn-sm" data-a="spawnclear">🧹 Clear spawned</button></div>
      <p class="adm-note" style="font-size:12px">They land in front of you and you can push them around. Only you can see them.</p></div>`;
  if (game.emotes) h += `<div class="adm-sec">Emotes</div>
    <div class="adm-card"><div class="adm-row"><label class="adm-sw"><input type="checkbox" data-a="eloop" ${S.emoteLoop ? "checked" : ""}><i></i></label><span style="flex:1"><b>Loop</b> <small class="adm-note" style="font-size:11.5px">keeps going forever, even while you walk</small></span><button class="btn btn-sm" data-a="estop">⏹ Stop</button></div>
      <div class="adm-emotes">${game.emotes.list.map(k => `<button class="btn btn-sm" data-emote="${esc(k)}">${EMOTE_ICONS[k] || "✨"} ${esc(nice(k))}</button>`).join("")}</div></div>`;
  return h || `<p class="adm-note">Nothing here in this game.</p>`;
}
// short numbers for the panel: 1234 → 1,234 and 1.5e15 → 1.5e15
const fmtBig = n => (Math.abs(n) >= 1e12 ? Number(n).toExponential(2).replace("e+", "e") : Math.floor(n).toLocaleString());
function giveRow(g) {
  const i = game.give.indexOf(g);
  if (g.kind === "fields") return `<div class="adm-pl adm-fields"><span>${esc(g.label)}</span>${g.fields.map((f, j) => f.kind === "select"
      ? `<select data-gf="${i}:${j}" title="${esc(f.label || "")}">${f.options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select>`
      : `<input type="number" step="any" data-gf="${i}:${j}" value="${f.value ?? 1}" style="width:80px" title="${esc(f.label || "")} (any number)" placeholder="${esc(f.label || "")}">`).join("")}<button class="btn btn-sm btn-primary" data-give="${i}">Give</button></div>`;
  // money-style rows (get + set): Give adds, Take removes (never below 0), Set to puts it at exactly that number
  if (g.set && g.get) return `<div class="adm-pl"><span>${esc(g.label)} <small>now ${esc(fmtBig(g.get()))}</small></span><input type="number" step="any" data-gv="${i}" value="${g.value ?? 1000}" style="width:130px" title="Type any number (no limit)">
    <button class="btn btn-sm btn-primary" data-give="${i}" data-gm="give">Give</button><button class="btn btn-sm adm-danger" data-give="${i}" data-gm="take">Take</button><button class="btn btn-sm adm-set" data-give="${i}" data-gm="set">Set to</button></div>`;
  return `<div class="adm-pl"><span>${esc(g.label)}</span>${g.kind === "select" ? `<select data-gv="${i}">${g.options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select>` : g.kind === "none" ? "" : `<input type="number" step="any" data-gv="${i}" value="${g.value ?? 1000}" style="width:130px" title="Type any number (no limit)">`}<button class="btn btn-sm btn-primary" data-give="${i}">Give</button></div>`;
}
function giveTab() {
  let h = can("give") ? game.give.map(giveRow).join("") : "";
  // your own Bricks (admins with "Bricks for yourself" can't change anyone else's)
  if (can("bricksSelf") || can("bricks")) h = `<div class="adm-pl"><span>🧱 My Bricks <small>now ${esc(String(myBricks ?? "…"))}</small></span><input type="number" step="1" min="0" id="adm-mybricks" value="100" style="width:110px" title="Any amount">
    <button class="btn btn-sm btn-primary" data-mybricks="give">Give</button><button class="btn btn-sm adm-danger" data-mybricks="take">Take</button><button class="btn btn-sm adm-set" data-mybricks="set">Set to</button></div>` + h;
  const acts = game.actions.filter(a => (a.cat || (a.perm === "killall" ? "combat" : "give")) === "give" && can(a.perm));
  if (acts.length) h += `<div class="adm-acts">${acts.map(a => `<button class="btn btn-sm" data-act="${game.actions.indexOf(a)}">${esc(a.label)}</button>`).join("")}</div>`;
  return h || `<p class="adm-note">This game has nothing to give.</p>`;
}
// ------------------------------------------------------------ 🧬 Game data: change ANYTHING in this game
// Two parts:
//  - ⚙️ Game settings: the numbers this game lets you change (registerHacks tweaks), for you, the player you found
//    in Manage, or everyone.
//  - 🧬 Save data: every value in someone's save for this game (users/{uid}/saves/{gameId}), as a list you can edit
//    or as text (JSON). Your own: the game saves it and reloads. Someone else's: sent to them as a "~save" command;
//    their game saves it and reloads (right away if they're playing, or the next time they open this game).
//    (That's why it isn't written straight into their save: their game would save over it from memory.)
const D = { who: "me", uid: null, name: "", data: undefined, loading: false, filter: "", text: false, edits: {}, them: {} };
const dataWho = () => (D.who === "them" && found?.uid ? { uid: found.uid, name: found.name, key: found.uid } : D.who === "all" ? { uid: null, name: "everyone", key: "_all" } : { uid: myUid, name: "you", key: myUid });
const canData = w => (w.key === myUid ? can("data") || can("dataOthers") : can("dataOthers"));
function tweakNow(w, id) { const src = w.key === myUid ? TW.mine : w.key === "_all" ? TW.all : D.them; const v = src[id]; return typeof v === "number" ? v : null; }
// every value in a save as [path, value] (path like "pets/3/k")
function flatten(o, pre = "", out = []) {
  if (o && typeof o === "object") { for (const [k, v] of Object.entries(o)) flatten(v, pre ? `${pre}/${k}` : k, out); }
  else out.push([pre, o]);
  return out;
}
function setPath(o, path, v) {
  const ks = path.split("/");
  let cur = o;
  for (let i = 0; i < ks.length - 1; i++) { if (cur[ks[i]] == null || typeof cur[ks[i]] !== "object") cur[ks[i]] = {}; cur = cur[ks[i]]; }
  cur[ks[ks.length - 1]] = v;
}
async function loadData() {
  const w = dataWho();
  D.uid = w.uid; D.data = undefined; D.edits = {}; D.loading = true; drawBody();
  try {
    if (w.uid) D.data = (await get(ref(db, `users/${w.uid}/saves/${game.gameId}`))).val();
    if (w.uid && w.uid !== myUid) D.them = (await get(ref(db, `gameTweaks/${game.gameId}/${w.uid}`))).val() || {};
  } catch (e) { denied(e); }
  D.loading = false; drawBody();
}
function dataTab() {
  if (D.who === "them" && !found?.uid) D.who = "me";
  const w = dataWho();
  if (w.uid !== D.uid && !D.loading) { setTimeout(loadData, 0); }
  const W = (k, l, dis) => `<button class="btn btn-sm ${D.who === k ? "btn-primary" : ""}" data-dw="${k}" ${dis ? "disabled" : ""}>${l}</button>`;
  let h = `<div class="adm-row">Change it for: ${W("me", "🙋 Me")}${found?.uid && found.uid !== myUid ? W("them", "👤 " + esc(found.name), !can("dataOthers")) : ""}${W("all", "🌍 Everyone", !can("dataOthers"))}</div>`;
  if (!found?.uid) h += `<p class="adm-note">To change someone else's, find them in 🛠 Manage first.</p>`;
  if (!canData(w)) return h + `<p class="adm-note">You don't have permission for that (it needs "Game data: anyone").</p>`;
  // ⚙️ settings
  if (game.tweaks.length) {
    h += `<div class="adm-sec">⚙️ Game settings for ${esc(w.name)}</div>` + game.tweaks.map((t, i) => {
      const cur = tweakNow(w, t.id), norm = (() => { try { return t.def(); } catch { return null; } })();
      return `<div class="adm-pl"><span>${esc(t.label)} <small>${cur != null ? `<b style="color:#fbbf24">set to ${esc(fmtBig(cur))}</b>` : "normal"}${norm != null && w.key === myUid ? ` · normal for you: ${esc(fmtBig(norm))}` : ""}${t.hint ? ` · ${esc(t.hint)}` : ""}</small></span>
        <input type="number" step="any" data-twv="${i}" value="${cur ?? norm ?? 0}" style="width:110px"><button class="btn btn-sm adm-set" data-tw="${i}">Set</button>${cur != null ? `<button class="btn btn-sm" data-twr="${i}">Reset</button>` : ""}</div>`;
    }).join("") + `<p class="adm-note">${w.key === "_all" ? "For everyone in this game (someone's own setting wins over this)." : "Works straight away, and stays until you reset it."}</p>`;
  } else h += `<p class="adm-note">This game has no special settings, but you can change anything in the save data below.</p>`;
  if (w.key === "_all") return h;
  // 🧬 save data
  h += `<div class="adm-sec">🧬 Save data for ${esc(w.name)}</div>`;
  if (D.loading || D.data === undefined) return h + `<p class="adm-note">Loading…</p>`;
  if (D.data == null) return h + `<p class="adm-note">${w.key === myUid ? "You don't" : esc(w.name) + " doesn't"} have a save in this game yet.</p>`;
  h += `<div class="adm-row"><input id="adm-dfilter" placeholder="Search (e.g. cash, pets, rebirths)" value="${esc(D.filter)}" style="flex:1"><button class="btn btn-sm" data-da="text">${D.text ? "📋 List" : "📝 Edit as text"}</button><button class="btn btn-sm" data-da="reload">🔄</button></div>`;
  if (D.text) {
    h += `<textarea id="adm-djson" spellcheck="false" style="width:100%;height:260px;font:12px/1.4 ui-monospace,monospace;background:#0b0d12;color:#e5e7eb;border:1px solid #2a2f3a;border-radius:8px;padding:8px">${esc(JSON.stringify(D.data, null, 1))}</textarea>`;
  } else {
    const all = flatten(D.data), q = D.filter.toLowerCase(), list = all.filter(([k]) => !q || k.toLowerCase().includes(q)), shown = list.slice(0, 200);
    h += `<div class="adm-data">${shown.map(([k, v]) => {
      const e = D.edits[k] !== undefined ? D.edits[k] : v, id = esc(k);
      const input = typeof v === "boolean" ? `<select data-dp="${id}" data-dt="b"><option value="true" ${e === true ? "selected" : ""}>true</option><option value="false" ${e === false ? "selected" : ""}>false</option></select>`
        : `<input data-dp="${id}" data-dt="${typeof v === "number" ? "n" : "s"}" ${typeof v === "number" ? 'type="number" step="any"' : ""} value="${esc(String(e ?? ""))}">`;
      return `<label class="${D.edits[k] !== undefined ? "chg" : ""}"><span title="${id}">${id}</span>${input}</label>`;
    }).join("")}</div>${list.length > shown.length ? `<p class="adm-note">Showing 200 of ${list.length}. Search to find the rest, or use "Edit as text".</p>` : ""}`;
  }
  const n = Object.keys(D.edits).length;
  h += `<div class="adm-row"><button class="btn btn-sm btn-primary" data-da="save">💾 Save ${D.text ? "the text" : n ? `${n} change${n > 1 ? "s" : ""}` : "changes"}</button><span class="adm-note">${w.key === myUid ? "The game reloads to use it." : "Their game saves it and reloads (now if they're playing, or when they open it)."}</span></div>`;
  return h;
}
function wireData(p) {
  p.querySelectorAll("[data-dw]").forEach(b => (b.onclick = () => { D.who = b.dataset.dw; D.uid = undefined; drawBody(); }));
  p.querySelectorAll("[data-tw], [data-twr]").forEach(b => (b.onclick = () => {
    const w = dataWho(), i = +(b.dataset.tw ?? b.dataset.twr), t = game.tweaks[i], reset = b.dataset.twr != null;
    let v = parseFloat(p.querySelector(`[data-twv="${i}"]`).value);
    if (!reset) {
      if (!Number.isFinite(v)) return toast("Type a number.", "err");
      if (t.int) v = Math.round(v);
      if (t.min != null) v = Math.max(t.min, v);
      if (t.max != null) v = Math.min(t.max, v);
    }
    const r = ref(db, `gameTweaks/${game.gameId}/${w.key}/${t.id}`);
    (reset ? remove(r) : set(r, v)).then(() => {
      if (w.key !== myUid && w.key !== "_all") { if (reset) delete D.them[t.id]; else D.them[t.id] = v; }
      toast(`⚙️ ${esc(t.label)} for ${esc(w.name)}: ${reset ? "back to normal" : esc(fmtBig(v))}`); drawBody();
    }).catch(denied);
  }));
  const f = p.querySelector("#adm-dfilter");
  if (f) f.oninput = () => { D.filter = f.value; const pos = f.selectionStart; drawBody(); const g = document.getElementById("adm-dfilter"); g?.focus(); g?.setSelectionRange(pos, pos); };
  p.querySelectorAll("[data-dp]").forEach(i => (i.onchange = () => {
    const k = i.dataset.dp, t = i.dataset.dt;
    const v = t === "n" ? parseFloat(i.value) : t === "b" ? i.value === "true" : i.value;
    if (t === "n" && !Number.isFinite(v)) return toast("Type a number.", "err");
    D.edits[k] = v; drawBody();
  }));
  p.querySelectorAll("[data-da]").forEach(b => (b.onclick = () => {
    const a = b.dataset.da;
    if (a === "text") { D.text = !D.text; return drawBody(); }
    if (a === "reload") return loadData();
    if (a === "save") saveData(p);
  }));
}
function saveData(p) {
  const w = dataWho();
  let data;
  if (D.text) {
    try { data = JSON.parse(p.querySelector("#adm-djson").value); } catch (e) { return toast("That text isn't valid JSON: " + esc(e.message), "err"); }
    const bad = flatten(data).find(([k]) => k.split("/").some(x => /[.#$[\]]/.test(x) || !x));
    if (bad) return toast(`Names can't have . # $ [ ] in them: "${esc(bad[0])}"`, "err");
  } else {
    if (!Object.keys(D.edits).length) return toast("Change something first.", "err");
    data = JSON.parse(JSON.stringify(D.data));
    for (const [k, v] of Object.entries(D.edits)) setPath(data, k, v);
  }
  const text = JSON.stringify(data);
  if (text.length > 900000) return toast("That save is too big to send.", "err");
  if (w.key === myUid) {
    if (!game.saveIO) return toast("This page can't save game data.", "err");
    if (!confirm("Save this and reload the game?")) return;
    game.saveIO.apply(data);
  } else {
    if (!confirm(`Change ${w.name}'s save for this game? Their game reloads when it gets it.`)) return;
    push(ref(db, `adminCmds/${w.uid}`), { g: game.gameId, op: "~save", m: "go", v: text, by: myName(), t: Date.now() })
      .then(() => { toast(`🧬 Sent to ${esc(w.name)}`); D.data = data; D.edits = {}; drawBody(); }).catch(denied);
  }
}
function manageTab() {
  const pl = game.players ? game.players() : [];
  let h = `<div class="adm-row"><input id="adm-find" placeholder="Username or display name" value="${esc(found?.name || "")}" style="flex:1"><button class="btn btn-sm btn-primary" data-a="find">Find</button></div>`;
  if (pl.length) h += `<div class="adm-acts">${pl.filter(x => !x.bot).map(x => `<button class="btn btn-sm" data-pick="${esc(x.uid)}" data-pname="${esc(x.name)}">${esc(x.name)}</button>`).join("")}</div>`;
  if (!found?.uid && foundList?.length) h += `<div class="adm-sec">Who did you mean?</div>` + foundList.map(x => `<div class="adm-pl"><span><b>${esc(x.name)}</b> <small>${esc(x.why)}</small></span><button class="btn btn-sm btn-primary" data-pick="${esc(x.uid)}" data-pname="${esc(x.name)}">Open</button></div>`).join("");
  if (found?.uid) {
    const isOwnerAcc = found.uid === ownerUid, ad = admins[found.uid], bn = bans[found.uid];
    // two sub-tabs on the right of the player's card: 🛠 Player (their stuff) and 👑 Admin powers (what they can use in this panel)
    const powers = can("admins") && !isOwnerAcc && found.uid !== myUid;
    if (!powers) mTab = "player";
    h += `<div class="adm-card"><div class="adm-ctop"><span><b>${esc(found.name)}</b>${isOwnerAcc ? " 👑 owner" : ad ? ` · admin (${ad.full ? "full" : "partial"})` : ""}${found.bricks != null ? `<small>🧱 ${found.bricks} Bricks</small>` : ""}</span>
      ${powers ? `<span class="adm-stabs"><button class="${mTab === "player" ? "on" : ""}" data-mt="player">🛠 Player</button><button class="${mTab === "powers" ? "on" : ""}" data-mt="powers">👑 Admin powers</button></span>` : ""}</div>`;
    if (mTab === "powers") return h + permEditor(ad) + `</div>`;
    if (can("bricks") || (can("bricksSelf") && found.uid === myUid)) h += `<div class="adm-row">🧱 Bricks <input type="number" step="1" min="0" id="adm-bricks" value="100" style="width:120px" title="Any amount">
      <button class="btn btn-sm btn-primary" data-a="bricks">Give</button><button class="btn btn-sm adm-danger" data-a="bricks-take">Take</button><button class="btn btn-sm adm-set" data-a="bricks-set">Set to</button></div>`;
    if (game.remote && can("giveOthers")) h += remoteRows();
    if (canAnyCtl() && found.uid !== myUid && (found.uid !== ownerUid || owner)) h += controlRows(found.uid, found.name);
    if (can("ban") && !isOwnerAcc && !(ad && !owner)) {
      h += `<div class="adm-row">Ban <select id="adm-dur"><option value="3600000">1 hour</option><option value="86400000">1 day</option><option value="604800000">7 days</option><option value="2592000000">30 days</option><option value="forever">Forever</option><option value="custom">Custom (hours)…</option></select>
        <input id="adm-hours" type="number" step="any" placeholder="Hours" style="width:80px" hidden>
        <input id="adm-why" placeholder="Reason (optional)" style="flex:1"><button class="btn btn-sm adm-danger" data-a="ban">Ban</button></div>`;
      if (bn) h += `<div class="adm-row">Banned ${bn.until > 9e14 ? "forever" : "until " + esc(new Date(bn.until).toLocaleString())} <button class="btn btn-sm" data-a="unban">Unban</button></div>`;
    }
    h += `</div>`;
  } else if (!foundList?.length) h += `<p class="adm-note">Find anyone on Blockhaven (they don't need to be in this server): type a username, the start of one, or a display name.</p>`;
  return h;
}
// 🎮 change another player's stuff in THIS game (their cash, pets...). The game says what can be changed
// (registerHacks({ remote: { id, title, ops } })). The change is sent as a command in the database
// (adminCmds/{their uid}); their game does it right away if they're playing, or the next time they open it.
function remoteRows() {
  const R = game.remote;
  return `<div class="adm-sec">🎮 ${esc(R.title || "This game")}: change ${esc(found.name)}'s stuff</div>` + R.ops.map((o, i) => {
    if (o.kind === "number") return `<div class="adm-row">${esc(o.label)} <input type="number" step="any" id="adm-r${i}" value="${o.value ?? 1}" style="width:110px" title="Any amount (1e12 works too)">
      <button class="btn btn-sm btn-primary" data-ra="${i}:give">Give</button><button class="btn btn-sm adm-danger" data-ra="${i}:take">Take</button><button class="btn btn-sm adm-set" data-ra="${i}:set">Set to</button></div>`;
    if (o.kind === "fields") return `<div class="adm-row">${esc(o.label)} ${o.fields.map((f, k) => f.kind === "select"
      ? `<select id="adm-r${i}-${k}" title="${esc(f.label)}">${f.options.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join("")}</select>`
      : `<input type="number" step="any" id="adm-r${i}-${k}" value="${f.value ?? 1}" style="width:70px" title="${esc(f.label)}">`).join("")}<button class="btn btn-sm btn-primary" data-ra="${i}:go">${esc(o.go || "Send")}</button></div>`;
    return `<div class="adm-row"><button class="btn btn-sm ${o.danger ? "adm-danger" : ""}" data-ra="${i}:go">${esc(o.label)}</button></div>`;
  }).join("") + `<p class="adm-note">They get it right away if they're playing, or the next time they open ${esc(R.title || "the game")}.</p>`;
}
function sendRemote(i, mode) {
  const R = game.remote, o = R.ops[i], q2 = id => document.getElementById(id);
  let v = null;
  if (o.kind === "number") { v = parseFloat(q2(`adm-r${i}`).value); if (!Number.isFinite(v)) return toast("Type a number.", "err"); }
  if (o.kind === "fields") v = o.fields.map((f, k) => (f.kind === "select" ? q2(`adm-r${i}-${k}`).value : parseFloat(q2(`adm-r${i}-${k}`).value) || 0));
  const cmd = { g: R.id, op: o.id, m: mode, v: v === null ? 0 : v, by: myName(), t: Date.now() };
  push(ref(db, `adminCmds/${found.uid}`), cmd)
    .then(() => toast(`🎮 Sent to ${esc(found.name)}: ${esc(o.label)}${o.kind === "number" ? ` ${mode === "set" ? "set to" : mode} ${v}` : ""}`))
    .catch(denied);
}
let myDisplayName = "an admin", myBricks = null;
const myName = () => myDisplayName;

// 🎯 controlling another player (works on anyone in this game): sent as an adminCmds command starting with "_".
// Their game does it with handleControl() below. Commands older than 30 seconds are ignored, so a "bring" can't
// pull someone in the next time they open the game.
function controlButtons(uid, name) {
  const B = (op, label, v = "") => `<button class="btn btn-sm ${op === "_kick" ? "adm-danger" : ""}" data-ctl="${esc(uid)}" data-cname="${esc(name || "")}" data-op="${op}" data-v="${v}">${label}</button>`;
  const C = (op, label, v) => (canCtl(op) ? B(op, label, v) : "");
  return `<div class="adm-acts">${game.ctx ? C("_bring", "🧲 Bring") + C("_freeze", "🧊 Freeze 10s", 10) + C("_launch", "🚀 Launch") : ""}${C("_msg", "💬 Message")}${C("_kick", "👢 Kick")}</div>`;
}
function controlRows(uid, name) { return `<div class="adm-sec">🎯 Control ${esc(name)} (if they're in this game)</div>` + controlButtons(uid, name); }
function sendControl(uid, name, op, v) {
  if (!game.gameId) return toast("This page isn't a game.", "err");
  let value = +v || 0;
  if (op === "_bring") { const m = game.ctx?.me?.(); if (!m) return toast("Can't find where you are.", "err"); value = [m.x, m.y, m.z]; }
  if (op === "_msg") { value = prompt(`Message for ${name}:`, ""); if (!value) return; value = String(value).slice(0, 200); }
  if (op === "_kick" && !confirm(`Kick ${name} out of this game?`)) return;
  push(ref(db, `adminCmds/${uid}`), { g: game.gameId, op, m: "go", v: value, by: myName(), t: Date.now() })
    .then(() => toast(`🎯 Sent to ${esc(name)}`)).catch(denied);
}
/** On the other end: an admin's control command arrived for you. (Called by game-common.js.) */
export function handleControl(c) {
  if (Date.now() - (+c.t || 0) > 30000) return;   // (too old: they were probably not in the game when it was sent)
  const by = String(c.by || "An admin").slice(0, 30), ctx = game.ctx;
  if (c.op === "_msg") return showAdminMsg(by, String(c.v || ""));
  if (c.op === "_kick") { toast(`👢 ${esc(by)} kicked you out of this game`, "err"); setTimeout(() => (location.href = new URL("../index.html", import.meta.url).href), 1800); return; }
  if (!ctx?.setPos || !ctx.me) return;
  const me2 = ctx.me();
  if (c.op === "_bring" && Array.isArray(c.v)) { ctx.setPos(+c.v[0] + 2, +c.v[1] + 0.5, +c.v[2]); toast(`🧲 ${esc(by)} brought you to them`); }
  if (c.op === "_launch") { ctx.setPos(me2.x, me2.y + 40, me2.z); toast(`🚀 ${esc(by)} launched you!`); }
  if (c.op === "_freeze") {
    const until = Date.now() + Math.min(120, Math.max(1, +c.v || 10)) * 1000, at = { ...me2 };
    toast(`🧊 ${esc(by)} froze you!`);
    const iv = setInterval(() => { if (Date.now() > until) return clearInterval(iv); ctx.setPos(at.x, at.y, at.z); }, 30);
  }
}
function showAdminMsg(by, text) {
  const d = document.createElement("div");
  d.style.cssText = "position:fixed;inset:0;z-index:9800;display:grid;place-items:center;background:rgba(0,0,0,.55)";
  d.innerHTML = `<div style="max-width:420px;background:#1f2937;color:#fff;border:2px solid #facc15;border-radius:16px;padding:18px;text-align:center;font-weight:800"><div style="font-size:34px">💬</div><div style="color:#facc15;margin-bottom:6px">Message from ${esc(by)}</div><div style="font-size:18px"></div><button class="btn btn-primary" style="margin-top:12px">OK</button></div>`;
  d.querySelector("div div:nth-child(3)").textContent = text;
  d.querySelector("button").onclick = () => d.remove();
  document.body.appendChild(d);
}

// 👑 Admin powers: exactly what someone can use in this panel. Everything can be picked one by one:
// single hacks, giving, game data, Bricks (with a most-per-change limit), single control actions,
// bans (with a longest-ban limit), managing admins, and which games the panel works in.
// Saved as admins/{uid} = { name, full, p: { perm: true }, lim: { bricks, banH }, games: { gameId: true } }.
let mTab = "player";
const PRESETS = {
  helper: ["fly", "noclip", "speed", "tp", "esp"],
  mod: ["tp", "esp", "control", "ban"],
  giver: ["give", "data", "bricksSelf"],
  all: [...PERMS.map(x => x[0]).filter(k => k !== "admins"), ...CTRL.map(([op]) => "c" + op)],
};
function permEditor(ad) {
  const p = ad?.p || {}, lim = ad?.lim || {}, games = ad?.games || null, full = !!ad?.full;
  const on = k => full || !!p[k];
  const P = k => PERMS.find(x => x[0] === k) || [k, k, ""];
  const box = k => `<label class="adm-pbox" title="${esc(P(k)[2])}"><input type="checkbox" data-perm="${k}" ${on(k) ? "checked" : ""}><span><b>${esc(P(k)[1])}</b><small>${esc(P(k)[2])}</small></span></label>`;
  const sec = (icon, title, inner, note = "") => `<details class="adm-psec" open><summary>${icon} ${title}</summary><div>${inner}</div>${note ? `<p class="adm-note" style="font-size:11px;margin-top:4px">${note}</p>` : ""}</details>`;
  const groups = [...new Set(FEATURES.map(f => f.perm))];
  return `<label class="adm-tog"><input type="checkbox" id="adm-full" ${full ? "checked" : ""}><span><b>Full control</b><small>Everything, in every game, with no limits (including giving the panel to others)</small></span></label>
    <div class="adm-acts"><span class="adm-note" style="align-self:center">Quick picks:</span><button class="btn btn-sm" data-preset="helper">🏃 Helper</button><button class="btn btn-sm" data-preset="mod">🛡️ Moderator</button><button class="btn btn-sm" data-preset="giver">🎁 Giver</button><button class="btn btn-sm" data-preset="all">⭐ All but admins</button><button class="btn btn-sm" data-preset="none">Clear</button></div>
    ${sec("🏃", "Hacks", groups.map(g => `<div class="adm-onlyg"><label class="grp"><input type="checkbox" data-perm="${g}" ${on(g) ? "checked" : ""}> <b>${esc(P(g)[1])}</b> <small>all of it</small></label>${FEATURES.filter(f => f.perm === g).map(f => `<label title="${esc(f.d)}"><input type="checkbox" data-perm="f_${f.id}" data-grp="${g}" ${on(g) || p["f_" + f.id] ? "checked" : ""}> ${esc(f.n)}</label>`).join("")}</div>`).join(""), "Tick a whole group, or only the single hacks you want them to have.")}
    ${sec("🎁", "Giving stuff in games", box("give") + box("giveOthers"))}
    ${sec("🧬", "Game data", box("data") + box("dataOthers"))}
    ${sec("🧱", "Bricks", box("bricksSelf") + box("bricks") + `<label class="adm-lim">Most Bricks they can give or take at once <input type="number" min="1" step="1" id="adm-lim-bricks" value="${lim.bricks ?? ""}" placeholder="No limit"></label>`)}
    ${sec("🎯", "Controlling players", `<div class="adm-onlyg"><label class="grp"><input type="checkbox" data-perm="control" ${on("control") ? "checked" : ""}> <b>Everything</b> <small>all of these</small></label>${CTRL.map(([op, l]) => `<label><input type="checkbox" data-perm="c${op}" data-grp="control" ${on("control") || p["c" + op] ? "checked" : ""}> ${l}</label>`).join("")}</div>`, "Nobody but you can ever control or kick you.")}
    ${sec("⛔", "Bans", box("ban") + `<label class="adm-lim">Longest ban they can give (hours) <input type="number" min="1" step="any" id="adm-lim-ban" value="${lim.banH ?? ""}" placeholder="No limit"></label>`, "Admins can never ban other admins (only you can).")}
    ${sec("👑", "Admins", box("admins"), "Lets them give or take away this panel from other people (never from themselves or you).")}
    ${sec("🎮", "Which games", `<label class="adm-pbox"><input type="radio" name="adm-gm" value="all" ${!games ? "checked" : ""}><span><b>Every game</b></span></label><label class="adm-pbox"><input type="radio" name="adm-gm" value="some" ${games ? "checked" : ""}><span><b>Only these games:</b></span></label>
      <div class="adm-games">${GAMES.map(g => `<label><input type="checkbox" data-game="${esc(g.id)}" ${games?.[g.id] ? "checked" : ""}> ${esc(g.title)}</label>`).join("")}</div>`, "Bans, admins and Bricks work everywhere on the site.")}
    <div class="adm-row adm-psave"><button class="btn btn-sm btn-primary" data-a="grant">${ad ? "💾 Save" : "👑 Give panel"}</button>${ad ? `<button class="btn btn-sm adm-danger" data-a="revoke">Take it away</button>` : ""}<span class="adm-note" id="adm-psum"></span></div>`;
}
// "What they get" summary (Admins tab, and under the Save button)
function powersText(a) {
  if (!a) return "nothing";
  if (a.full) return "full control";
  const p = a.p || {}, out = [];
  for (const [k, l] of PERMS) if (p[k]) out.push(l);
  const singles = Object.keys(p).filter(k => p[k] && k.startsWith("f_") && !p[FEAT[k.slice(2)]?.perm]).length;
  if (singles) out.push(`${singles} single hack${singles > 1 ? "s" : ""}`);
  const ctl = CTRL.filter(([op]) => p["c" + op] && !p.control).map(([, l]) => l.split(" ")[1]);
  if (ctl.length) out.push(ctl.join(" / "));
  if (a.lim?.bricks) out.push(`≤${a.lim.bricks} Bricks a time`);
  if (a.lim?.banH) out.push(`bans ≤${a.lim.banH}h`);
  if (a.games) out.push(`only in ${Object.keys(a.games).length} game${Object.keys(a.games).length === 1 ? "" : "s"}`);
  return out.join(", ") || "nothing";
}
function adminsTab() {
  const list = Object.entries(admins);
  return list.length ? list.map(([uid, a]) => `<div class="adm-pl"><span><b>${esc(a.name || uid.slice(0, 6))}</b> <small>${esc(powersText(a))}</small></span><button class="btn btn-sm" data-pick="${esc(uid)}" data-pname="${esc(a.name || "")}" data-mt="powers">👑 Edit powers</button></div>`).join("") : `<p class="adm-note">Nobody else has the panel yet. Find someone in the Manage tab to give it to them.</p>`;
}
// The ban list is loaded once when you open the Bans tab, then drawn once.
// (Loading it from inside bansTab() was a bug: every draw started a new load, and every load
// finished with another draw, so the panel rebuilt itself non-stop and swallowed every click.)
let bansState = "idle";   // "idle" → "loading" → "ready" (or "error")
// ---- banning, shared by the Manage tab, the Bans tab and the home page ----
export const BAN_TIMES = [["3600000", "1 hour"], ["86400000", "1 day"], ["604800000", "7 days"], ["2592000000", "30 days"], ["forever", "Forever"]];
/** Can I ban this person? (never the owner, never yourself, and only the owner can ban other admins) */
export function canBanUid(uid) { return !!uid && can("ban") && uid !== ownerUid && uid !== myUid && !(admins[uid] && !owner); }
/** Ban someone. ms = how long (null = forever). */
export async function banUser(uid, name, ms, reason = "") {
  if (!canBanUid(uid)) throw new Error("You can't ban this person.");
  const L = limit("banH");   // (the owner can limit how long an admin's bans can be)
  if (L != null && (ms == null || ms > L * 3600000)) throw new Error(`You can only ban for up to ${L} hour${L === 1 ? "" : "s"}.`);
  const until = ms == null ? 9999999999999 : Math.min(9999999999999, Date.now() + ms);
  const b = { until, reason: String(reason || "").slice(0, 120), name: String(name || "Player").slice(0, 40), by: myUid, t: Date.now() };
  await set(ref(db, `bans/${uid}`), b);
  bans[uid] = b;
  return b;
}
export async function unbanUser(uid) { await remove(ref(db, `bans/${uid}`)); delete bans[uid]; }
/** Is this person banned right now? (fresh from the database) */
export async function banOf(uid) { const b = (await get(ref(db, `bans/${uid}`))).val(); return b && b.until > Date.now() ? b : null; }
const banMs = v => (v === "forever" ? null : +v);
const banLeft = b => (b.until > 9e14 ? "forever" : "until " + new Date(b.until).toLocaleString());
let online = {}, bSearch = "", bDur = "86400000", bWhy = "";
function loadBans() {
  if (bansState === "loading") return;
  bansState = "loading";
  // the ban list and who's online on the whole site, loaded together
  Promise.all([get(ref(db, "bans")), get(ref(db, "online")).catch(() => null)])
    .then(([s, o]) => { bans = s.val() || {}; online = o?.val() || {}; bansState = "ready"; })
    .catch(() => { bansState = "error"; })
    .finally(() => { if (tab === "bans") drawBody(); });
}
function bansTab() {
  if (bansState === "idle") { setTimeout(loadBans); return `<p class="adm-note">Loading bans…</p>`; }   // e.g. the panel reopened on this tab
  if (bansState === "loading") return `<p class="adm-note">Loading bans…</p>`;
  if (bansState === "error") return `<p class="adm-note">Couldn't load the ban list. Re-paste database.rules.json in Firebase and try again.</p>`;
  const f = bSearch.trim().toLowerCase(), match = n => !f || String(n || "").toLowerCase().includes(f);
  // one row: name, what they're doing, and Ban / Unban
  const row = (uid, name, sub) => {
    const b = bans[uid] && bans[uid].until > Date.now() ? bans[uid] : null;
    const btn = b ? `<button class="btn btn-sm" data-unban="${esc(uid)}">Unban</button>`
      : canBanUid(uid) ? `<button class="btn btn-sm adm-danger" data-qban="${esc(uid)}" data-qname="${esc(name)}">⛔ Ban</button>`
      : `<small class="adm-note">${uid === myUid ? "you" : "can't ban"}</small>`;
    return `<div class="adm-pl"><span><b>${esc(name || "Player")}</b> <small>${b ? `⛔ banned ${esc(banLeft(b))}${b.reason ? " · " + esc(b.reason) : ""}` : esc(sub || "")}</small></span>${btn}<button class="btn btn-sm" data-pick="${esc(uid)}" data-pname="${esc(name || "")}">🛠</button></div>`;
  };
  const here = (game.players ? game.players() : []).filter(x => !x.bot && match(x.name));
  const hereIds = new Set(here.map(x => x.uid));
  const onl = Object.entries(online).filter(([uid, o]) => o && !hereIds.has(uid) && uid !== myUid && match(o.name));
  const banned = Object.entries(bans).filter(([uid, b]) => b.until > Date.now() && match(b.name));
  let h = `<div class="adm-card">
    <div class="adm-row"><input id="adm-bsearch" placeholder="🔎 Search: filter the lists, or find anyone by username" value="${esc(bSearch)}" style="flex:1"></div>
    <div class="adm-row">Ban for <select id="adm-bdur">${BAN_TIMES.map(([v, l]) => `<option value="${v}" ${v === bDur ? "selected" : ""}>${l}</option>`).join("")}</select>
      <input id="adm-bwhy" placeholder="Reason (optional)" value="${esc(bWhy)}" style="flex:1"></div>
    <div id="adm-bres"></div></div>`;
  if (game.players) h += `<div class="adm-sec">In this game (${here.length})</div>` + (here.map(x => row(x.uid, x.name, "playing here")).join("") || `<p class="adm-note">${f ? "Nobody here matches." : "Nobody else is in this game."}</p>`);   // (not on the home page)
  h += `<div class="adm-sec">Online on Blockhaven (${onl.length})</div>` + (onl.slice(0, 60).map(([uid, o]) => row(uid, o.name, o.game ? `in ${o.game}` : "on the home page")).join("") || `<p class="adm-note">${f ? "Nobody online matches." : "Nobody else is online."}</p>`);
  h += `<div class="adm-sec">Banned (${banned.length})</div>` + (banned.map(([uid, b]) => row(uid, b.name || uid.slice(0, 6), "")).join("") || `<p class="adm-note">${f ? "No bans match." : "Nobody is banned."}</p>`);
  return h;
}
// typing in the search box: filter the lists, and look up everyone whose username starts with it
let bTimer = 0;
async function searchAll(text) {
  const box = document.getElementById("adm-bres"); if (!box) return;
  const t = text.trim();
  if (t.length < 2) { box.innerHTML = ""; return; }
  try {
    const rows = await searchUsers(t);
    if (bSearch.trim() !== t) return;   // (typed more since)
    box.innerHTML = rows.length ? `<div class="adm-sec">Everyone on Blockhaven matching “${esc(t)}”</div>` + rows.map(({ uid, name: n, why }) => {
      const b = bans[uid] && bans[uid].until > Date.now();
      return `<div class="adm-pl"><span><b>${esc(n)}</b> <small>${esc(why)}</small></span>${b ? `<button class="btn btn-sm" data-unban="${esc(uid)}">Unban</button>` : canBanUid(uid) ? `<button class="btn btn-sm adm-danger" data-qban="${esc(uid)}" data-qname="${esc(n)}">⛔ Ban</button>` : `<small class="adm-note">${uid === myUid ? "you" : "can't ban"}</small>`}<button class="btn btn-sm" data-pick="${esc(uid)}" data-pname="${esc(n)}">🛠</button></div>`;
    }).join("") : `<p class="adm-note">Nobody on Blockhaven matches “${esc(t)}”.</p>`;
    wireBans(box);
  } catch { box.innerHTML = `<p class="adm-note">Couldn't search right now.</p>`; }
}
function wireBans(root) {
  root.querySelectorAll("[data-qban]").forEach(b => (b.onclick = () => {
    const ms = banMs(bDur);
    banUser(b.dataset.qban, b.dataset.qname, ms, bWhy).then(() => { toast(`⛔ Banned ${esc(b.dataset.qname)} (${BAN_TIMES.find(x => x[0] === bDur)?.[1]})`); drawBody(); }).catch(denied);
  }));
  root.querySelectorAll("[data-unban]").forEach(b => (b.onclick = () => unbanUser(b.dataset.unban).then(() => { toast("Unbanned"); drawBody(); }).catch(denied)));
  if (root.id === "adm-bres") root.querySelectorAll("[data-pick]").forEach(b => (b.onclick = () => { tab = "manage"; search = ""; mTab = b.dataset.mt || "player"; draw(); findUser(b.dataset.pname || "", b.dataset.pick); }));
}
function settingsTab() {
  const kb = (what, code, empty) => `<button class="adm-bind ${code ? "set" : ""} ${binding === what ? "wait" : ""}" data-bind="${what}">${binding === what ? "Press a key…" : code ? "⌨ " + esc(keyName(code)) : empty}</button>`;
  return `<div class="adm-f"><div class="adm-fi"><b>Open / close this panel</b><small>(the 👑 button works too)</small></div>${kb("@panel", S.panelKey, "+ key")}</div>
    <div class="adm-f"><div class="adm-fi"><b>Panic key</b><small>Turns every hack off at once</small></div>${kb("@panic", S.panicKey, "+ key")}</div>
    <div class="adm-f"><label class="adm-sw"><input type="checkbox" data-a="hud" ${S.hud ? "checked" : ""}><i></i></label><div class="adm-fi"><b>Show active hacks on screen</b><small>A list of everything that's on</small></div>
      <select data-a="hudside"><option value="left" ${S.hudSide !== "right" ? "selected" : ""}>Left</option><option value="right" ${S.hudSide === "right" ? "selected" : ""}>Right</option></select></div>
    <p class="adm-note">Key binds: click "+ key" next to any hack, then press a key. Esc or Backspace removes it. Number boxes take any number, even past the end of the slider.</p>
    <div class="adm-acts"><button class="btn btn-sm" data-a="alloff">⏹ Turn everything off</button><button class="btn btn-sm" data-a="resetvals">↺ Reset numbers</button><button class="btn btn-sm" data-a="resetbinds">↺ Clear key binds</button></div>
    ${owner ? `<div class="adm-card" style="border-color:#7f1d1d;margin-top:14px">
      <b>⚠️ Economy reset</b>
      <p class="adm-note">Reset the site's Bricks balance for every account to the amount below. Guest accounts are set to 0. This is available to the owner at any time and cannot be undone. Player profiles, items, game saves, and other data are not changed. Type RESET to confirm.</p>
      <div class="adm-row"><label for="adm-rb-n" class="adm-note">New Bricks balance</label><input id="adm-rb-n" type="number" min="0" step="1" value="100" style="width:110px"><input id="adm-rb-ok" placeholder="Type RESET" style="width:110px"><button class="btn btn-sm adm-danger" data-a="resetbricks">Reset economy</button></div>
    </div>` : ""}`;
}
// 🔎 Find anyone on Blockhaven, wherever they are (not just in your server): by username (exact or how it starts),
// by display name (how it starts), or by the name of anyone online right now.
export async function searchUsers(text, limit = 12) {
  const raw = String(text || "").trim().replace(/^@/, "");
  if (!raw) return [];
  const key = raw.toLowerCase().replace(/[^a-z0-9_]/g, ""), out = new Map();
  const add = (uid, name, why) => { if (typeof uid === "string" && uid && !out.has(uid)) out.set(uid, { uid, name: String(name || "Player"), why }); };
  const show = v => (v?.displayName ? `${v.displayName} (@${v.username})` : v?.username);
  const jobs = [];
  if (key) {
    jobs.push(get(ref(db, `usernames/${key}`)).then(s => add(s.val(), key, "username")).catch(() => {}));
    jobs.push(get(query(ref(db, "usernames"), orderByKey(), startAt(key), endAt(key + "\uf8ff"), limitToFirst(limit))).then(s => s.forEach(c => add(c.val(), c.key, "username"))).catch(() => {}));
  }
  for (const v of new Set([raw, raw[0].toUpperCase() + raw.slice(1), raw.toLowerCase()]))
    jobs.push(get(query(ref(db, "users"), orderByChild("displayName"), startAt(v), endAt(v + "\uf8ff"), limitToFirst(limit))).then(s => s.forEach(c => add(c.key, show(c.val()), "display name"))).catch(() => {}));
  jobs.push(get(ref(db, "online")).then(s => { for (const [uid, o] of Object.entries(s.val() || {})) if (String(o?.name || "").toLowerCase().includes(raw.toLowerCase())) add(uid, o.name, "online now"); }).catch(() => {}));
  await Promise.all(jobs);
  // the exact username first, then the rest
  return [...out.values()].sort((a, b) => (b.name.toLowerCase() === key) - (a.name.toLowerCase() === key)).slice(0, 30);
}
let foundList = null;
async function findUser(name, knownUid) {
  name = String(name || "").trim().toLowerCase().replace(/^@/, "").replace(/ \(@.*\)$/, "");
  if (!name && !knownUid) return;
  let uid = knownUid;
  if (!uid) {
    const hits = await searchUsers(name);
    const exact = hits.find(h => h.why === "username" && h.name.toLowerCase() === name.replace(/[^a-z0-9_]/g, ""));
    if (exact || hits.length === 1) uid = (exact || hits[0]).uid;
    else { found = null; foundList = hits; if (!hits.length) toast("Nobody found with that name.", "err"); return drawBody(); }
  }
  foundList = null;
  const prof = (await get(ref(db, `users/${uid}`)).catch(() => null))?.val() || {};
  found = { uid, name: prof.displayName ? `${prof.displayName} (@${prof.username})` : prof.username || name, bricks: prof.bricks ?? null };
  const b = (await get(ref(db, `bans/${uid}`)).catch(() => null))?.val();
  if (b) bans[uid] = b; else delete bans[uid];
  drawBody();
}
function wire(p) {
  wireData(p);
  // switches
  p.querySelectorAll("[data-tog]").forEach(i => (i.onchange = () => { setOn(i.dataset.tog, i.checked); i.blur(); }));   // blur: give the keyboard back to the game
  // number settings: the slider and the box stay in step; the box takes any number at all
  p.querySelectorAll("[data-range]").forEach(r => (r.oninput = () => {
    S.vals[r.dataset.range] = +r.value; save();
    const box = r.parentElement.querySelector("[data-num]"); if (box) box.value = r.value;
  }));
  p.querySelectorAll("[data-num]").forEach(n => (n.oninput = () => {
    const x = parseFloat(n.value);
    if (!isFinite(x)) return;
    S.vals[n.dataset.num] = x; save();
    const r = n.parentElement.querySelector("[data-range]"); if (r) r.value = Math.max(+r.min, Math.min(+r.max, x));
  }));
  // key binds: click, then press a key
  p.querySelectorAll("[data-bind]").forEach(b => (b.onclick = () => { binding = binding === b.dataset.bind ? null : b.dataset.bind; b.blur(); drawBody(); }));
  p.querySelectorAll("[data-act]").forEach(b => (b.onclick = () => { try { game.actions[+b.dataset.act]?.run(); toast(`✅ ${esc(game.actions[+b.dataset.act].label)}`); } catch (e) { toast(esc(e.message || "Couldn't do that"), "err"); } }));
  p.querySelectorAll("[data-tp]").forEach(b => (b.onclick = () => { follow = null; game.tp?.(b.dataset.tp); drawBody(); drawHud(); }));
  p.querySelectorAll("[data-ctl]").forEach(b => (b.onclick = () => sendControl(b.dataset.ctl, b.dataset.cname, b.dataset.op, b.dataset.v)));
  p.querySelectorAll("[data-mybricks]").forEach(b => (b.onclick = async () => {
    const n = Math.max(0, Math.round(+p.querySelector("#adm-mybricks").value || 0)), m = b.dataset.mybricks, r = ref(db, `users/${myUid}/bricks`);
    try {
      const cur = (await get(r)).val() || 0, next = m === "give" ? cur + n : m === "take" ? Math.max(0, cur - n) : n;
      await set(r, next); myBricks = next; toast(`🧱 Your Bricks: ${next}`); drawBody();
    } catch (e) { denied(e); }
  }));
  p.querySelectorAll("[data-follow]").forEach(b => (b.onclick = () => {
    const same = follow?.uid === b.dataset.follow && follow.mode === b.dataset.mode;
    follow = same ? null : { uid: b.dataset.follow, mode: b.dataset.mode };
    drawBody(); drawHud();
  }));
  p.querySelectorAll("[data-spec]").forEach(b => (b.onclick = () => { spectate = spectate === b.dataset.spec ? null : b.dataset.spec; drawBody(); drawHud(); }));
  p.querySelectorAll("[data-give]").forEach(b => (b.onclick = () => {
    const g = game.give[+b.dataset.give], inp = p.querySelector(`[data-gv="${b.dataset.give}"]`);
    try {
      if (g.set && g.get && b.dataset.gm) {
        const v = +inp.value, now = +g.get() || 0;
        if (!Number.isFinite(v)) throw new Error("Type a number.");
        const to = b.dataset.gm === "set" ? v : b.dataset.gm === "take" ? Math.max(0, now - Math.abs(v)) : now + v;
        g.set(Math.max(0, to));
        toast(`${b.dataset.gm === "set" ? "✏️ Set" : b.dataset.gm === "take" ? "➖ Took" : "🎁 Gave"} ${esc(g.label)}: now ${esc(fmtBig(g.get()))}`);
        return drawBody();
      }
      if (g.kind === "fields") g.run(...g.fields.map((f, j) => { const el = p.querySelector(`[data-gf="${b.dataset.give}:${j}"]`); return f.kind === "select" ? el.value : +el.value; }));
      else g.run(g.kind === "number" || !g.kind ? +inp.value : inp?.value);
      toast(`🎁 ${esc(g.label)}`);
    } catch (e) { toast(esc(e.message || "Couldn't do that"), "err"); }
  }));
  p.querySelectorAll("[data-pick]").forEach(b => (b.onclick = () => { tab = "manage"; search = ""; mTab = b.dataset.mt || "player"; draw(); findUser(b.dataset.pname || "", b.dataset.pick); }));
  wireBans(p);
  // Bans tab: search box, ban length and reason (kept when the tab redraws)
  const bs = p.querySelector("#adm-bsearch");
  if (bs) {
    bs.oninput = () => {
      bSearch = bs.value; clearTimeout(bTimer);
      bTimer = setTimeout(() => { const pos = bs.selectionStart; drawBody(); const n = document.getElementById("adm-bsearch"); if (n) { n.focus(); n.setSelectionRange(pos, pos); } searchAll(bSearch); }, 250);
    };
    p.querySelector("#adm-bdur").onchange = e => (bDur = e.target.value);
    p.querySelector("#adm-bwhy").oninput = e => (bWhy = e.target.value);
    if (bSearch) searchAll(bSearch);
  }
  const q = s => p.querySelector(s);
  const A = (k, fn) => { const el = q(`[data-a="${k}"]`); if (el) el[el.tagName === "INPUT" || el.tagName === "SELECT" ? "onchange" : "onclick"] = () => fn(el); };
  A("stopfollow", () => { follow = null; spectate = null; drawBody(); drawHud(); });
  A("psel", el => { selUid = el.value; drawBody(); });
  A("eloop", el => { S.emoteLoop = el.checked; save(); });
  A("estop", () => game.emotes?.stop());
  p.querySelectorAll("[data-emote]").forEach(b => (b.onclick = () => { game.emotes?.play(b.dataset.emote, S.emoteLoop); b.blur(); }));
  // remember the spawn options as soon as you change any of them
  for (const id of ["#adm-sk", "#adm-ss", "#adm-sn", "#adm-sc", "#adm-sr"]) if (q(id)) q(id).onchange = () => {
    S.spawn = { kind: q("#adm-sk").value, size: +q("#adm-ss").value || 2, count: +q("#adm-sn").value || 1, color: q("#adm-sc").value, rand: q("#adm-sr").checked }; save();
  };
  A("spawn", () => {
    try { game.spawn.run(q("#adm-sk").value, +q("#adm-ss").value || 2, q("#adm-sr").checked ? null : q("#adm-sc").value, +q("#adm-sn").value || 1); toast("✨ Spawned"); }
    catch (e) { toast(esc(e.message || "Couldn't spawn that"), "err"); }
  });
  A("spawnclear", () => { game.spawn?.clear(); toast("🧹 Cleared"); });
  A("hud", el => { S.hud = el.checked; save(); drawHud(); });
  A("hudside", el => { S.hudSide = el.value; save(); drawHud(); });
  A("alloff", allOff);
  A("resetvals", () => { S.vals = {}; save(); toast("Numbers back to normal"); drawBody(); });
  A("resetbinds", () => { S.binds = {}; save(); toast("Key binds cleared"); drawBody(); });
  A("find", () => findUser(q("#adm-find").value));
  if (q("#adm-find")) q("#adm-find").onkeydown = e => { if (e.key === "Enter") findUser(q("#adm-find").value); };
  if (q("#adm-dur")) q("#adm-dur").onchange = () => { q("#adm-hours").hidden = q("#adm-dur").value !== "custom"; };
  // Bricks: Give adds, Take removes (only what they have, so it stops at 0), Set to makes it exactly that number
  const bricksRef = () => ref(db, `users/${found.uid}/bricks`);
  const bricksDone = msg => () => { toast(msg); findUser(found.name, found.uid); };
  const overLim = n => { const L = limit("bricks"); if (L != null && Math.abs(n) > L) { toast(`You can only give or take up to ${L} Bricks at once.`, "err"); return true; } return false; };
  A("bricks", () => {
    const n = Math.round(+q("#adm-bricks").value || 0);
    if (!n || overLim(n)) return;
    set(bricksRef(), increment(n)).then(bricksDone(`🧱 Gave ${n} Bricks to ${esc(found.name)}`)).catch(denied);
  });
  A("bricks-take", async () => {
    const n = Math.abs(Math.round(+q("#adm-bricks").value || 0));
    if (!n || overLim(n)) return;
    try {
      const have = +(await get(bricksRef())).val() || 0, take = Math.min(n, have);
      await set(bricksRef(), increment(-take));
      bricksDone(`➖ Took ${take} Bricks from ${esc(found.name)}${take < n ? " (that's all they had)" : ""}`)();
    } catch (e) { denied(e); }
  });
  // ⚠️ owner only: every account's Bricks to one number (guests to 0), in batches of 400 accounts per write
  A("resetbricks", async () => {
    if (!owner) return;
    if (q("#adm-rb-ok").value.trim() !== "RESET") return toast("Type RESET in the box to confirm.", "err");
    const n = Math.max(0, Math.round(+q("#adm-rb-n").value || 0));
    try {
      const all = Object.entries((await get(ref(db, "users"))).val() || {});
      for (let i = 0; i < all.length; i += 400) {
        const up = {};
        for (const [uid, u] of all.slice(i, i + 400)) up[`users/${uid}/bricks`] = u?.guest ? 0 : n;
        await update(ref(db), up);
      }
      q("#adm-rb-ok").value = "";
      toast(`🧱 Reset ${all.length} accounts to ${n} Bricks.`);
    } catch (e) { denied(e); }
  });
  A("bricks-set", async () => {
    const n = Math.max(0, Math.round(+q("#adm-bricks").value || 0));
    if (limit("bricks") != null) { try { if (overLim(n - (+(await get(bricksRef())).val() || 0))) return; } catch (e) { return denied(e); } }
    set(bricksRef(), n).then(bricksDone(`✏️ Set ${esc(found.name)}'s Bricks to ${n}`)).catch(denied);
  });
  A("ban", () => {
    const d = q("#adm-dur").value;
    const ms = d === "forever" ? null : d === "custom" ? (+q("#adm-hours").value || 0) * 3600000 : +d;
    if (ms !== null && !(ms > 0)) return toast("Type how many hours.", "err");
    banUser(found.uid, found.name, ms, q("#adm-why").value).then(() => { toast(`⛔ Banned ${esc(found.name)}`); findUser(found.name, found.uid); }).catch(denied);
  });
  p.querySelectorAll("[data-ra]").forEach(b => (b.onclick = () => { const [i, m] = b.dataset.ra.split(":"); sendRemote(+i, m); }));
  A("unban", () => unbanUser(found.uid).then(() => { toast("Unbanned"); findUser(found.name, found.uid); }).catch(denied));
  p.querySelectorAll("[data-mt]:not([data-pick])").forEach(b => (b.onclick = () => { mTab = b.dataset.mt; drawBody(); }));
  if (q('[data-a="grant"]')) {
    const full = q("#adm-full"), boxes = () => [...p.querySelectorAll("[data-perm]")];
    // what the editor would save right now
    const collect = () => {
      const perms = {};
      for (const c of boxes()) if (c.checked) perms[c.dataset.perm] = true;
      const lim = {}, lb = Math.round(+q("#adm-lim-bricks").value), lh = +q("#adm-lim-ban").value;
      if (lb > 0) lim.bricks = lb;
      if (lh > 0) lim.banH = lh;
      let games = null;
      if (q('input[name="adm-gm"][value="some"]').checked) { games = {}; p.querySelectorAll("[data-game]").forEach(c => { if (c.checked) games[c.dataset.game] = true; }); }
      return { full: full.checked, p: perms, lim, games };
    };
    const sum = () => { const el = q("#adm-psum"); if (el) el.textContent = "They'll get: " + powersText(collect()); };
    full.onchange = () => { if (full.checked) boxes().forEach(c => (c.checked = true)); sum(); };
    // a group box ticks / unticks everything in it; unticking one thing in a group unticks the group
    boxes().forEach(c => (c.onchange = () => {
      const k = c.dataset.perm, grp = c.dataset.grp;
      if (!grp) p.querySelectorAll(`[data-grp="${k}"]`).forEach(x => (x.checked = c.checked));
      else if (!c.checked) { const g = p.querySelector(`[data-perm="${grp}"]`); if (g) g.checked = false; }
      if (!c.checked) full.checked = false;
      sum();
    }));
    p.querySelectorAll("[data-game], [name='adm-gm'], #adm-lim-bricks, #adm-lim-ban").forEach(x => x.addEventListener("input", () => {
      if (x.dataset.game && x.checked) q('input[name="adm-gm"][value="some"]').checked = true;
      sum();
    }));
    p.querySelectorAll("[data-preset]").forEach(b => (b.onclick = () => {
      const want = new Set(PRESETS[b.dataset.preset] || []);
      full.checked = false;
      for (const c of boxes()) c.checked = want.has(c.dataset.perm) || (!!c.dataset.grp && want.has(c.dataset.grp));
      sum();
    }));
    sum();
    A("grant", () => {
      const x = collect();
      if (!x.full && !Object.keys(x.p).length) return toast("Tick at least one thing.", "err");
      if (x.games && !Object.keys(x.games).length) return toast("Pick at least one game (or choose Every game).", "err");
      const rec = { name: String(found.name).slice(0, 20), full: x.full, p: Object.keys(x.p).length ? x.p : { none: true }, by: myUid, t: Date.now() };
      if (!x.full && Object.keys(x.lim).length) rec.lim = x.lim;
      if (!x.full && x.games) rec.games = x.games;
      set(ref(db, `admins/${found.uid}`), rec).then(() => toast(`👑 Saved ${esc(found.name)}'s powers: ${esc(powersText(rec))}`)).catch(denied);
    });
  }
  A("revoke", () => remove(ref(db, `admins/${found.uid}`)).then(() => toast("Panel taken away")).catch(denied));
  // typing in the panel shouldn't move your character
  p.querySelectorAll("input, select").forEach(i => i.addEventListener("keydown", e => e.stopPropagation()));
}
const denied = e => toast(/permission/i.test(e?.message || "") ? "Not allowed (the database rules said no). Did you paste the latest rules?" : esc(e?.message || "That didn't work"), "err");

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const s = document.createElement("style");
  s.textContent = `
  .adm-btn { background: linear-gradient(135deg,#facc15,#f59e0b); color: #111; border: 0; border-radius: 10px; width: 36px; height: 36px; font-size: 18px; cursor: pointer; margin-right: 6px; }
  .adm-btn { position: relative; } .adm-btn[data-n]:not([data-n=""])::after { content: attr(data-n); position: absolute; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px; background: #ef4444; color: #fff; font: 900 11px/18px system-ui, sans-serif; }
  .adm-btn.float { position: fixed; right: 12px; bottom: 64px; z-index: 9000; margin: 0; }   /* above the ✉️ Messages button */
  #adm { position: fixed; top: 60px; right: 12px; width: min(680px, 96vw); height: min(520px, calc(100vh - 80px)); min-width: 320px; min-height: 260px; resize: both; overflow: hidden;
    display: flex; flex-direction: column; z-index: 9500; color: #e5e7eb; font-size: 14px;
    background: linear-gradient(180deg, rgba(20,16,32,.97), rgba(10,11,18,.97)); border: 1px solid #3b2f63; border-radius: 16px;
    box-shadow: 0 0 0 1px rgba(250,204,21,.15), 0 24px 60px rgba(0,0,0,.65), 0 0 40px rgba(168,85,247,.18); animation: admIn .18s ease; backdrop-filter: blur(6px); }
  @keyframes admIn { from { opacity: 0; transform: translateY(-8px) scale(.97); } }
  .adm-head { display: flex; gap: 10px; align-items: center; padding: 10px 12px; cursor: move; user-select: none;
    background: linear-gradient(90deg, rgba(250,204,21,.16), rgba(168,85,247,.16), rgba(34,211,238,.12)); border-bottom: 1px solid #2b2545; }
  .adm-head > b { white-space: nowrap; background: linear-gradient(90deg,#fde047,#f0abfc,#67e8f9); -webkit-background-clip: text; background-clip: text; color: transparent; font-size: 15px; }
  .adm-head small { color: #a5b4fc; -webkit-text-fill-color: #a5b4fc; font-size: 11px; margin-left: 4px; }
  .adm-search { flex: 1; min-width: 0; cursor: text; }
  .adm-x { background: rgba(255,255,255,.06); border: 0; color: #fbbf24; font-size: 16px; cursor: pointer; border-radius: 8px; width: 30px; height: 30px; }
  .adm-main { flex: 1; display: flex; min-height: 0; }
  .adm-side { width: 132px; flex: none; padding: 8px; display: flex; flex-direction: column; gap: 3px; border-right: 1px solid #221d38; overflow: auto; }
  .adm-side button { display: flex; gap: 8px; align-items: center; text-align: left; background: none; color: #cbd5e1; border: 0; border-radius: 9px; padding: 7px 9px; font-weight: 800; cursor: pointer; font-size: 13px; }
  .adm-side button span { width: 18px; text-align: center; }
  .adm-side button:hover { background: rgba(255,255,255,.05); }
  .adm-side button.on { background: linear-gradient(90deg, rgba(250,204,21,.25), rgba(168,85,247,.22)); color: #fff; box-shadow: inset 3px 0 0 #facc15; }
  .adm-body { flex: 1; min-width: 0; overflow: auto; padding: 10px 12px 14px; display: flex; flex-direction: column; gap: 7px; }
  .adm-body > * { flex-shrink: 0; }   /* (the panel scrolls; nothing inside gets squashed) */
  .adm-f { display: grid; grid-template-columns: auto 1fr auto; gap: 4px 10px; align-items: center; background: rgba(255,255,255,.035); border: 1px solid rgba(255,255,255,.06); border-radius: 12px; padding: 8px 10px; transition: border-color .15s, background .15s; }
  .adm-f.on { border-color: rgba(250,204,21,.55); background: linear-gradient(90deg, rgba(250,204,21,.09), rgba(168,85,247,.07)); }
  .adm-fi b { display: block; } .adm-fi small { display: block; color: #94a3b8; font-size: 11.5px; line-height: 1.3; }
  .adm-f .adm-val { grid-column: 1 / -1; }
  .adm-val { display: grid; grid-template-columns: 84px 1fr 92px; gap: 8px; align-items: center; font-size: 12px; font-weight: 800; color: #cbd5e1; }
  .adm-val input[type=range] { accent-color: #facc15; width: 100%; }
  .adm-sw { position: relative; width: 40px; height: 22px; flex: none; cursor: pointer; }
  .adm-sw input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
  .adm-sw i { position: absolute; inset: 0; border-radius: 999px; background: #2a2f3a; transition: background .15s; pointer-events: none; }
  .adm-sw i::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #e5e7eb; transition: transform .15s; }
  .adm-sw input:checked + i { background: linear-gradient(90deg,#f59e0b,#a855f7); }
  .adm-sw input:checked + i::after { transform: translateX(18px); }
  .adm-bind { background: rgba(255,255,255,.05); color: #94a3b8; border: 1px dashed #3b3f4d; border-radius: 8px; padding: 4px 8px; font-size: 11px; font-weight: 800; cursor: pointer; white-space: nowrap; }
  .adm-bind.set { color: #fde047; border-style: solid; border-color: rgba(250,204,21,.4); }
  .adm-bind.wait { color: #111; background: #facc15; border-color: #facc15; animation: admPulse .8s ease-in-out infinite alternate; }
  @keyframes admPulse { to { opacity: .6; } }
  .adm-player { display: flex; gap: 8px; align-items: center; justify-content: space-between; flex-wrap: wrap; background: rgba(255,255,255,.035); border-radius: 12px; padding: 8px 10px; }
  .adm-player small { display: block; color: #94a3b8; font-size: 11.5px; }
  .adm-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .adm-grid.small label { font-size: 12px; font-weight: 700; display: flex; gap: 5px; align-items: center; }
  .adm-only { margin: 8px 0; font-size: 12px; } .adm-only summary { cursor: pointer; font-weight: 800; color: #c4b5fd; }
  .adm-onlyg { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; margin: 6px 0; padding: 6px 8px; border-radius: 8px; background: rgba(255,255,255,.04); }
  .adm-onlyg b { width: 100%; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: #a5b4fc; }
  .adm-onlyg label { display: flex; gap: 4px; align-items: center; font-weight: 700; }
  .adm-tog { display: flex; gap: 8px; align-items: flex-start; background: #161922; border-radius: 10px; padding: 7px; cursor: pointer; }
  .adm-tog small { display: block; color: #94a3b8; font-size: 11px; }
  .adm-row, .adm-pl { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .adm-set { background: #475569; color: #fff; }
  .adm-pl > span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .adm-pl small { color: #94a3b8; }
  .adm-acts { display: flex; gap: 6px; flex-wrap: wrap; }
  .adm-emotes { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 6px; }
  .adm-mini { display: flex; gap: 5px; align-items: center; font-size: 12px; font-weight: 800; color: #cbd5e1; }
  .adm-fields select { max-width: 170px; }
  .adm-sec { font-weight: 900; color: #fbbf24; margin-top: 6px; }
  .adm-data { display: flex; flex-direction: column; gap: 3px; flex-shrink: 0; max-height: 300px; overflow: auto; background: rgba(0,0,0,.2); border-radius: 8px; padding: 6px; }
  .adm-data label { display: flex; gap: 6px; align-items: center; font: 12px ui-monospace, monospace; }
  .adm-data label span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #cbd5e1; }
  .adm-data label input, .adm-data label select { width: 150px; font: 12px ui-monospace, monospace; }
  .adm-data label.chg span { color: #fbbf24; font-weight: 900; }
  .adm-note { color: #94a3b8; font-weight: 700; margin: 0; font-size: 13px; }
  .adm-card { background: rgba(255,255,255,.04); border-radius: 12px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  .adm-card small { color: #94a3b8; margin-left: 6px; }
  .adm-ctop { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; } .adm-ctop > span:first-child { flex: 1; min-width: 0; }
  .adm-stabs { display: flex; gap: 2px; background: rgba(0,0,0,.3); border-radius: 10px; padding: 3px; margin-left: auto; }
  .adm-stabs button { background: none; border: 0; color: #cbd5e1; font-weight: 800; font-size: 12px; padding: 5px 10px; border-radius: 8px; cursor: pointer; }
  .adm-stabs button.on { background: #facc15; color: #111; }
  .adm-psec { background: rgba(255,255,255,.03); border: 1px solid rgba(255,255,255,.07); border-radius: 10px; padding: 6px 8px; }
  .adm-psec summary { cursor: pointer; font-weight: 900; color: #fbbf24; }
  .adm-psec > div { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
  .adm-pbox { display: flex; gap: 8px; align-items: flex-start; font-size: 12px; cursor: pointer; } .adm-pbox small { display: block; color: #94a3b8; font-size: 11px; font-weight: 600; }
  .adm-onlyg label.grp { width: 100%; } .adm-onlyg label.grp b { width: auto; } .adm-onlyg label.grp small { margin-left: 0; color: #94a3b8; font-size: 11px; }
  .adm-lim { display: flex; gap: 6px; align-items: center; font-size: 12px; font-weight: 700; } .adm-lim input { width: 110px; }
  .adm-games { display: grid; grid-template-columns: 1fr 1fr; gap: 2px 10px; font-size: 12px; font-weight: 700; max-height: 160px; overflow: auto; padding: 4px 0 0 24px; }
  .adm-games label { display: flex; gap: 5px; align-items: center; }
  .adm-psave { position: sticky; bottom: -14px; background: #12101c; padding: 8px 0; flex-wrap: wrap; }
  .adm-danger { background: #b91c1c !important; color: #fff !important; }
  /* owner tabs (owner-tools.js) */
  .adm-in { flex: 1; min-width: 0; font: inherit; }
  #adm textarea.ot-ta { width: 100%; box-sizing: border-box; background: #0b0d12; color: #e5e7eb; border: 1px solid #2a2f3a; border-radius: 8px; padding: 7px 9px; font: inherit; resize: vertical; }
  .ot-row, .ot-who-head { display: flex; gap: 6px; align-items: center; padding: 7px 8px; border-radius: 10px; background: rgba(255,255,255,.03); }
  .ot-who-head { justify-content: space-between; background: rgba(250,204,21,.07); } .ot-who-head span { display: flex; gap: 6px; }
  .ot-who { flex: 1; min-width: 0; } .ot-who b, .ot-conv b { display: flex; align-items: center; } .ot-who small, .ot-conv small { display: block; color: #94a3b8; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ot-hit, .ot-conv { display: block; width: 100%; text-align: left; background: rgba(255,255,255,.03); color: inherit; border: 0; border-radius: 10px; padding: 7px 9px; cursor: pointer; font: inherit; }
  .ot-hit:hover, .ot-conv:hover { background: rgba(255,255,255,.08); } .ot-hit small { color: #94a3b8; }
  .ot-log { display: flex; flex-direction: column; gap: 3px; max-height: 340px; overflow: auto; background: #0b0d12; border-radius: 10px; padding: 8px; user-select: text; }
  .ot-line { font-size: 13px; line-height: 1.4; word-wrap: break-word; } .ot-line small { display: block; color: #64748b; font-size: 11px; } .ot-line.them b { color: #fbbf24; }
  .ot-line b { display: inline-flex; align-items: center; }
  .ot-ann { background: rgba(59,130,246,.1); border: 1px solid #1e40af; border-radius: 10px; padding: 9px; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
  .ot-ann p { margin: 0; white-space: pre-wrap; } .ot-ann small { color: #94a3b8; }
  .ot-split { display: flex; flex-direction: column; gap: 6px; align-items: stretch; }
  .ot-srow { display: flex; gap: 6px; align-items: center; } .ot-srow i { font-style: normal; color: #94a3b8; font-weight: 800; }
  .ot-srow input[data-ot="sName"] { flex: 1; } .ot-srow input[type=number] { width: 74px; flex: none; }
  .ot-screator { background: rgba(255,255,255,.03); border-radius: 10px; padding: 7px 8px; } .ot-screator span { flex: 1; min-width: 0; }
  .ot-screator small, .ot-scheck small { display: block; color: #94a3b8; font-size: 12px; font-weight: 600; }
  .ot-split > .btn { align-self: flex-start; }
  .ot-stotal { margin: 2px 0; font-weight: 800; } .ot-stotal.ok { color: #4ade80; } .ot-stotal.bad { color: #f87171; }
  .ot-scheck { display: flex; gap: 8px; align-items: flex-start; font-weight: 700; cursor: pointer; } .ot-scheck input { margin-top: 3px; }
  .ot-tagedit { display: flex; flex-direction: column; gap: 8px; background: rgba(255,255,255,.03); border-radius: 10px; padding: 10px; margin: 6px 0; }
  .ot-tagprev { font-size: 15px; padding: 6px 2px; } .ot-tagprev small { color: #64748b; }
  #adm input[type=color] { width: 44px; height: 32px; padding: 2px; flex: none; cursor: pointer; }
  .ot-swatches { display: flex; gap: 6px; flex-wrap: wrap; } .ot-sw { width: 24px; height: 24px; border-radius: 7px; border: 2px solid rgba(255,255,255,.25); cursor: pointer; padding: 0; }
  .ot-sw:hover { transform: scale(1.12); }
  .ot-h { margin: 12px 0 4px; font-size: 13px; color: #94a3b8; }
  .ot-sug { background: rgba(255,255,255,.03); border-radius: 10px; padding: 9px 10px; margin: 6px 0; }
  .ot-sug-top { display: flex; gap: 8px; align-items: center; } .ot-sug-top small { color: #94a3b8; flex: 1; }
  .ot-sug p { margin: 6px 0 0; white-space: pre-wrap; word-break: break-word; line-height: 1.4; }
  #adm input:not([type=range]):not([type=checkbox]), #adm select { background: #0b0d12; color: #e5e7eb; border: 1px solid #2a2f3a; border-radius: 8px; padding: 5px 7px; min-width: 0; }
  #adm input:focus, #adm select:focus { outline: 2px solid rgba(250,204,21,.5); }
  #adm-hud { position: fixed; left: 10px; top: 200px; z-index: 9200; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; pointer-events: none; font: 800 12px system-ui, sans-serif; }
  #adm-hud.right { left: auto; right: 10px; align-items: flex-end; }
  #adm-hud b { color: #fde047; text-shadow: 0 1px 3px #000; font-size: 13px; margin-bottom: 2px; }
  #adm-hud span { background: rgba(10,11,18,.72); color: hsl(var(--h), 90%, 72%); padding: 2px 8px; border-left: 3px solid hsl(var(--h), 90%, 60%); border-radius: 4px; }
  #adm-hud.right span { border-left: 0; border-right: 3px solid hsl(var(--h), 90%, 60%); }
  @media (max-width: 560px) { .adm-side { width: 52px; } .adm-side button { font-size: 0; justify-content: center; } .adm-side button span { font-size: 16px; } .adm-val { grid-template-columns: 60px 1fr 74px; } }`;
  document.head.appendChild(s);
}

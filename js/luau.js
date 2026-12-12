// Advanced-mode scripting: real Lua (Lua 5.3 via fengari) with the most common Luau extras,
// and a Roblox-style object model (game, workspace, Instance.new, Vector3, task.wait, Touched...).
import { startWorld, registerMedia } from "./engine.js";
import { LUA_PRELUDE } from "./luau-prelude.js";
import { LUA_PRELUDE_MORE } from "./luau-prelude-more.js";
import { createGuiLayer, plainText } from "./gui-render.js";
import { createSoundSystem } from "./sound.js";
import { emoteName, EMOTES } from "./emotes.js";

const FENGARI_URL = "https://cdn.jsdelivr.net/npm/fengari-web@0.1.4/dist/fengari-web.js";
let fengariPromise = null;
export function loadLua() {
  if (window.fengari) return Promise.resolve(window.fengari);
  if (!fengariPromise) {
    fengariPromise = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = FENGARI_URL;
      s.onload = () => (window.fengari ? res(window.fengari) : rej(new Error("Lua didn't load")));
      s.onerror = () => rej(new Error("Couldn't load the Lua engine. Check your internet connection."));
      document.head.appendChild(s);
    });
  }
  return fengariPromise;
}

// Luau syntax (+=, continue, `{interp}`, types, if-expressions...) is turned into Lua 5.3 by luau-transpile.js
import { transpile } from "./luau-transpile.js";
import { setHealth } from "./healthbar.js";
export { transpile };

// ---------------- running a game ----------------
/**
 * Runs an Advanced game. `tree` is the saved explorer tree. Returns { world, stop() }.
 * hooks: onOutput(kind, text), onStats(list), onMessage(kind, text), plus any engine hooks.
 */
export async function runLuaGame(container, { tree, settings, avatar, name, uid, room, hooks = {}, speedMul, doubleJump, assets }) {
  registerMedia(assets);
  const F = await loadLua();
  const { lua, lauxlib, lualib, to_luastring, to_jsstring } = F;
  const out = (kind, text) => hooks.onOutput?.(kind, text);
  let L = null, budget = 0, dead = false;
  const byId = new Map();

  const call = (fname, ...args) => {
    if (dead || !L) return;
    lua.lua_getglobal(L, to_luastring(fname));
    for (const a of args) pushJS(a);
    budget = 4000;
    const st = lua.lua_pcall(L, args.length, 0, 0);
    if (st !== 0) { out("error", luaStr(-1)); lua.lua_pop(L, 1); }
  };
  const luaStr = idx => { const s = lua.lua_tostring(L, idx); return s ? to_jsstring(s) : "(error)"; };
  // S = the Lua state/thread to use (functions called from inside a script run on that script's thread)
  function pushJS(v, depth = 0, S = L) {
    if (v == null) lua.lua_pushnil(S);
    else if (typeof v === "number") lua.lua_pushnumber(S, v);
    else if (typeof v === "boolean") lua.lua_pushboolean(S, v);
    else if (typeof v === "string") lua.lua_pushstring(S, to_luastring(v));
    else if (Array.isArray(v)) {
      lua.lua_createtable(S, v.length, 0);
      v.forEach((x, i) => { pushJS(x, depth + 1, S); lua.lua_rawseti(S, -2, i + 1); });
    } else if (typeof v === "object" && depth < 60) {
      lua.lua_createtable(S, 0, 0);
      for (const [k, x] of Object.entries(v)) { if (x === undefined) continue; lua.lua_pushstring(S, to_luastring(k)); pushJS(x, depth + 1, S); lua.lua_rawset(S, -3); }
    } else lua.lua_pushnil(S);
  }
  function toJS(idx, depth = 0, S = L) {
    const t = lua.lua_type(S, idx);
    if (t === lua.LUA_TNUMBER) return lua.lua_tonumber(S, idx);
    if (t === lua.LUA_TBOOLEAN) return lua.lua_toboolean(S, idx);
    if (t === lua.LUA_TSTRING) return to_jsstring(lua.lua_tostring(S, idx));
    if (t === lua.LUA_TTABLE && depth < 8) {
      const o = {};
      const abs = lua.lua_absindex(S, idx);
      lua.lua_pushnil(S);
      while (lua.lua_next(S, abs) !== 0) {
        const k = lua.lua_type(S, -2) === lua.LUA_TSTRING ? to_jsstring(lua.lua_tostring(S, -2)) : String(lua.lua_tonumber(S, -2));
        o[k] = toJS(-1, depth + 1, S);
        lua.lua_pop(S, 1);
      }
      // Lua lists ({1, 2, 3}) become JavaScript arrays
      const keys = Object.keys(o);
      if (keys.length && keys.every((k, i) => k === String(i + 1))) return keys.map(k => o[k]);
      return o;
    }
    return null;
  }

  // engine world (parts come from the scripts' Workspace)
  let world, gui, sounds;
  const warnOnce = new Set();
  const warn = msg => { if (!warnOnce.has(msg)) { warnOnce.add(msg); out("warning", msg); } };
  const soundAt = new Map(); // sound id -> part id (sounds inside parts get quieter far away)
  world = await startWorld(container, {
    parts: [], settings, avatar, name, uid, room, speedMul, doubleJump, noResetKey: false, noCameraKeys: true,
    hooks: {
      ...hooks,
      onTouch(o, began) { if (o.id != null) call("__touch", o.id, began); hooks.onTouch?.(o, began); },
      onKey(code, down) { const m = world?.mouse; call("__key", code, down, m?.x ?? 0, m?.y ?? 0); },
      onDeath() { call("__died"); hooks.onDeath?.(); },
      onRespawn() { call("__respawned"); hooks.onRespawn?.(); },
      onPartTouch(o, q, began) { if (o.id != null && q.id != null) call("__touchPart", o.id, q.id, began); },
      onPartMoved(o) { if (o.id != null) call("__moved", o.id, o.x, o.y, o.z, o.vx || 0, o.vy || 0, o.vz || 0, o.rx || 0, o.ry || 0, o.rz || 0); },
      onFrame(dt, api) {
        const p = api.player.pos, cam = api.camera, ms = api.mouse;
        const e = cam.matrixWorld.elements, cv = api.canvas;
        const v = api.playerVelocity;
        // everything scripts can read each frame: camera, mouse, screen size, player velocity
        call("__step", dt, p.x, p.y, p.z, {
          yaw: api.yaw, face: api.facing, cam: [cam.position.x, cam.position.y, cam.position.z, e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]],
          fov: cam.fov, vw: cv.clientWidth, vh: cv.clientHeight, mx: ms.x, my: ms.y, mdx: ms.dx, mdy: ms.dy, wheel: ms.wheel,
          vel: [v.x, v.y, v.z], swim: api.swimming,
        });
        ms.dx = ms.dy = ms.wheel = 0;
        gui?.frame();
        // sounds in parts: full volume within 10 studs, silent past 120
        for (const [sid, pid] of soundAt) {
          const o = byId.get(pid);
          if (!o) continue;
          const d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z);
          sounds.setDistance(sid, d < 10 ? 1 : Math.max(0, 1 - (d - 10) / 110));
        }
        hooks.onFrame?.(dt, api);
      },
    },
  });

  // Lua state
  L = lauxlib.luaL_newstate();
  lualib.luaL_openlibs(L);
  // stop runaway loops ("Script timeout") instead of freezing the browser
  lua.lua_sethook(L, (L2) => { if (--budget <= 0) { budget = 4000; lauxlib.luaL_error(L2, to_luastring("Script timeout: exhausted allowed execution time (add task.wait() inside long loops)")); } }, lua.LUA_MASKCOUNT, 1000);

  // GUIs (drawn as HTML over the game) and sounds
  // files uploaded in the Studio's Assets panel are used as "asset://Name"
  const assetMap = {};
  for (const a of Object.values(assets || {})) if (a && a.n && typeof a.d === "string") assetMap[a.n] = a.d;
  const resolve = s => { const m = /^asset:\/\/(.+)$/i.exec(String(s || "").trim()); return m ? assetMap[m[1]] || "" : s; };
  gui = createGuiLayer(container, {
    resolve,
    onEvent: (id, name, a, b) => call("__gui", id, name, a, b),
    warn,
    // screen position for a BillboardGui above a part (or above your own head: -1)
    project(adornee, off) {
      let x, y, z;
      if (adornee === -1 || adornee === -2) { const pp = world.player.pos; x = pp.x; y = pp.y + (adornee === -1 ? 2.6 : 1.2); z = pp.z; }
      else { const o = byId.get(adornee); if (!o || o.hidden) return null; x = o.x; y = o.maxY; z = o.z; }
      const v = new world.THREE.Vector3(x + (off[0] || 0), y + (off[1] || 0), z + (off[2] || 0));
      const cam = world.camera;
      const depth = v.distanceTo(cam.position);
      v.project(cam);
      if (v.z > 1) return null;
      const cv = world.canvas;
      const pxPerStud = cv.clientHeight / (2 * Math.tan((cam.fov * Math.PI) / 360) * Math.max(depth, 0.1));
      return { x: (v.x + 1) / 2 * cv.clientWidth, y: (1 - v.y) / 2 * cv.clientHeight, depth, pxPerStud };
    },
  });
  sounds = createSoundSystem({ warn, resolve, onEnded: id => { soundAt.delete(id); call("__sound", id, "ended"); } });

  const host = {
    print(kind, msg) { out(kind, msg); return 0; },
    clock() { return [performance.now() / 1000]; },
    partAdd(id, spec) { const o = world.addPart({ ...spec, id }); if (o) byId.set(id, o); return 0; },
    partSet(id, spec) { const o = byId.get(id); if (o) world.updatePart(o, spec); return 0; },
    partRemove(id) { const o = byId.get(id); if (o) { world.removePart(o); byId.delete(id); } return 0; },
    // fast move/turn (no other property changed)
    partMove(id, x, y, z, rx, ry, rz) { const o = byId.get(id); if (o) world.movePart(o, x, y, z, rx, ry, rz); return 0; },
    partVel(id, x, y, z) { const o = byId.get(id); if (o) world.setPartVelocity(o, x, y, z); return 0; },
    partImpulse(id, x, y, z, mass) { const o = byId.get(id); if (o) world.impulse(o, x / Math.max(mass, 0.001), y / Math.max(mass, 0.001), z / Math.max(mass, 0.001)); return 0; },
    partMover(id, mv) { const o = byId.get(id); if (o) world.setMover(o, cleanMover(mv)); return 0; },
    playerVel(x, y, z) { world.pushPlayer(x, y, z); return 0; },
    playerMover(mv) {
      const m = cleanMover(mv);
      // the player moves in smaller units than Roblox (see engine.js pushPlayer)
      if (m?.vel) m.vel = { x: m.vel.x * 0.625, y: m.vel.y * 0.3, z: m.vel.z * 0.625 };
      world.setPlayerMover(m);
      return 0;
    },
    // GUIs
    guiAdd(id, parent, cls, props) { gui.add(id, parent, cls, props); return 0; },
    guiSet(id, props) { gui.set(id, props); return 0; },
    guiRemove(id) { gui.remove(id); return 0; },
    guiRect(id) { return gui.rect(id); },
    guiTextBounds(id) { return gui.textBounds(id); },
    guiContent(id) { return gui.contentSize(id); },
    guiFocus(id, on) { gui.focus(id, on); return 0; },
    notify(title, text, secs) { gui.notify(title, text, secs); return 0; },
    plainText(s) { return [plainText(s)]; },
    // sounds
    soundPlay(id, soundId, volume, loop, speed, time, partId) {
      const len = sounds.play(id, { id: soundId, volume, loop, speed, time });
      if (partId) soundAt.set(id, partId); else soundAt.delete(id);
      return [len];
    },
    soundStop(id) { sounds.stop(id); soundAt.delete(id); return 0; },
    soundSet(id, o) { sounds.set(id, o || {}); return 0; },
    soundLength(soundId) { return [sounds.length(soundId)]; },
    // animations
    emoteInfo(animId) {
      const name = emoteName(animId);
      if (!name) {
        if (String(animId || "").trim()) warn(`Animation "${String(animId).slice(0, 40)}" isn't a built-in one, so it won't move your avatar. Try "blockhaven://dance" (or wave, point, cheer, laugh, dance2, dance3, salute, clap, shrug, sit, punch, swing, jumpingjacks).`);
        return [];
      }
      return [name, EMOTES[name].len, !!EMOTES[name].loop];
    },
    emotePlay(name, speed, loop) { return [world.playEmote(name, speed, loop)]; },
    emoteStop() { world.stopEmote(); return 0; },
    // effects on parts
    light(key, pid, cfg) { return [world.setLight(key, pid ? byId.get(pid) : null, cfg)]; },
    emitter(key, pid, cfg) { world.setEmitter(key, pid ? byId.get(pid) : null, cfg); return 0; },
    emit(key, n) { world.emitBurst(key, n); return 0; },
    highlight(key, ids, cfg) { world.setHighlight(key, (ids || []).map(i => byId.get(i)).filter(Boolean), cfg); return 0; },
    decal(key, pid, cfg) {
      const url = resolve(String(cfg?.url || ""));
      if (cfg) cfg.url = url;
      const ok = /^https:\/\/[^\s"'()]+$/i.test(url) || /^data:image\/(png|jpeg|gif|webp);base64,/i.test(url);
      if (cfg && url && !ok && /^rbxasset/i.test(url)) warn("Decals from Roblox can't be loaded here. Use an https:// image link or upload an image in the Studio.");
      world.setDecal(key, pid ? byId.get(pid) : null, ok ? cfg : null);
      return 0;
    },
    effect(kind, x, y, z, r) { world.effect(kind, x, y, z, r); return 0; },
    watchTouch(id, on) { const o = byId.get(id); if (o) world.watchTouch(o, on); return 0; },
    prompt(id, data) { gui.prompt(id, data); return 0; },
    hotbar(list) { gui.hotbar(list); return 0; },
    // camera and mouse
    camSet(c) { world.setCameraOverride(c ? { x: c[0], y: c[1], z: c[2], m: c.slice(3, 12) } : null); return 0; },
    camFov(f) { world.setFov(f); return 0; },
    camSubject(id) { world.setCameraSubject(id ? byId.get(id) : null); return 0; },
    mouseLock(on) { world.setMouseLock(!!on); return 0; },
    mouseIcon(icon) {
      const s = resolve(String(icon || ""));
      world.setCursor(s === "none" || s === "pointer" ? s : /^https:\/\/[^\s"'()]+$/i.test(s) ? `url("${s}"), auto` : "");
      if (/^rbxasset/i.test(s)) warn("Roblox images can't be used as the mouse icon here. Use an https:// image link.");
      return 0;
    },
    playerSet(x, y, z) { world.teleport(x, y, z); return 0; },
    humanoid(walk, jump) { world.setHumanoid({ walk, jump }); return 0; },
    kill() { world.kill(); return 0; },
    health(v, m) { setHealth(Number(v), Number(m)); return 0; },   // ❤️ Humanoid.Health -> the health bar (healthbar.js)
    gravity(g) { world.setGravity(g); return 0; },
    lighting(sky, mode) { world.setLighting(sky, mode); return 0; },
    stats(list) { hooks.onStats?.(Object.values(list || {})); return 0; },
    message(kind, text) { hooks.onMessage?.(kind, text); return 0; },
    finish() { world.finish(); return 0; },
    shiftLockOption(on) { world.setShiftLockAllowed(!!on); return 0; },
    camera(mode) { world.setCameraMode(mode === "first" ? "first" : (settings?.cam === "first" ? "both" : settings?.cam || "third")); return 0; },
    ownsPass(id) { return [!!hooks.ownsPass?.(id)]; },
    promptPass(id) { hooks.promptPass?.(id, ok => call("__passBought", id, !!ok)); return 0; },
    raycast(ox, oy, oz, dx, dy, dz, ignore) {
      const skip = new Set(String(ignore || "").split(",").filter(Boolean).map(Number));
      const r = world.raycast({ x: ox, y: oy, z: oz }, { x: dx, y: dy, z: dz }, o => skip.has(o.id) || o.t === "lowgrav");
      if (!r || r.part.id == null) return [];
      return [r.part.id, r.point.x, r.point.y, r.point.z, r.normal.x, r.normal.y, r.normal.z, r.distance];
    },
  };
  lua.lua_createtable(L, 0, 0);
  for (const [k, fn] of Object.entries(host)) {
    lua.lua_pushstring(L, to_luastring(k));
    lua.lua_pushcfunction(L, (L2) => {
      const n = lua.lua_gettop(L2), args = [];
      for (let i = 1; i <= n; i++) args.push(toJS(i, 0, L2));
      let res;
      try { res = fn(...args); } catch (e) { console.error(e); res = 0; }
      if (Array.isArray(res)) { res.forEach(v => pushJS(v, 0, L2)); return res.length; }
      return 0;
    });
    lua.lua_rawset(L, -3);
  }
  lua.lua_setglobal(L, to_luastring("__host"));

  budget = 100000;
  if (lauxlib.luaL_loadbuffer(L, to_luastring(LUA_PRELUDE + "\n" + LUA_PRELUDE_MORE), null, to_luastring("=prelude")) !== 0 || lua.lua_pcall(L, 0, 0, 0) !== 0) {
    out("error", "Engine error: " + luaStr(-1));
    throw new Error("prelude failed");
  }

  // transpile every script before booting
  const prep = node => {
    const n = { ...node };
    if (typeof n.s === "string") { try { n.s = transpile(n.s); } catch (e) { out("warning", `${n.n}: couldn't convert Luau syntax (${e.message})`); } }
    if (Array.isArray(n.k)) n.k = n.k.map(prep);
    return n;
  };
  call("__boot", prep(tree), name || "Player", uid ? Math.abs(hashCode(uid)) : 1);
  world.reset();

  return {
    world,
    stop() { dead = true; sounds.destroy(); gui.destroy(); world.destroy(); L = null; },
  };
}

// Body movers from Lua: { vel: [x,y,z], pos: [x,y,z], force: [x,y,z], spin: [x,y,z], face: [rx,ry,rz], max: [fx,fy,fz], resp, maxSpeed }
function cleanMover(mv) {
  if (!mv || typeof mv !== "object") return null;
  const v3 = a => (Array.isArray(a) && a.length >= 3 ? { x: +a[0] || 0, y: +a[1] || 0, z: +a[2] || 0 } : null);
  const m = { vel: v3(mv.vel), pos: v3(mv.pos), force: v3(mv.force), spin: v3(mv.spin), face: v3(mv.face), resp: +mv.resp || 0, maxSpeed: +mv.maxSpeed || 0 };
  const max = Array.isArray(mv.max) ? mv.max : [Infinity, Infinity, Infinity];
  m.fx = +max[0] || 0; m.fy = +max[1] || 0; m.fz = +max[2] || 0;
  if (!m.vel && !m.pos && !m.force && !m.spin && !m.face) return null;
  return m;
}

function hashCode(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

/** Check a script for syntax errors without running it. Returns null or an error message. */
export async function checkSyntax(src, name = "Script") {
  const F = await loadLua();
  const { lua, lauxlib, to_luastring, to_jsstring } = F;
  const L = lauxlib.luaL_newstate();
  let code;
  try { code = transpile(src); } catch (e) { return `${name}: ${e.message}`; }
  const st = lauxlib.luaL_loadbuffer(L, to_luastring(code), null, to_luastring("=" + name));
  if (st === 0) return null;
  return to_jsstring(lua.lua_tostring(L, -1));
}

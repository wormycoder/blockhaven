// 3D platformer engine used by Studio games (Beginner and Advanced), prebuilt maps and Lava Rising.
// A world is a list of parts (boxes). A part's type ("t") gives it a ready-made behaviour.
import { hpDie, hpFull } from "./healthbar.js";   // ❤️ the health bar empties when you die and fills when you respawn
import { nameTagSub, buildAvatar, animateAvatar, nameTag, chatBubble } from "./avatar3d.js";
import { roomName } from "./servers.js";
import { bus, setEmotePlayer } from "./ingame.js";
import { db, ref, set, update, remove, onDisconnect, onChildAdded, onChildChanged, onChildRemoved, onValue, GHOST } from "./firebase.js";
import { DEFAULT_AVATAR, fixA } from "./avatar.js";
import { isHex, allowInvisible } from "./assets.js";
import { shiftLock, cleanShiftKey } from "./shiftlock.js";
import { tuneRenderer, mouseDelta, lockPointer, ANTIALIAS, shadowType } from "./gfx.js";
import { attachPerf, createBatcher } from "./perf.js";
import { createWatch } from "./anticheat.js";
import { hack, mul, val, registerHacks, isAdminUid, adminFrame, adminCam, adminVoid } from "./admin.js";   // 👑 admin hacks (only work with permission from the database)
import { poseEmote, clearEmote, EMOTES } from "./emotes.js";
import { ensureAnim } from "./customanim.js";   // player-made emotes and animation packs
import { MATERIALS, materialTexture, imageTexture, modelPartMesh, spritePartMesh, mediaByName } from "./media.js";
export { registerMedia } from "./media.js";

export const PART_TYPES = {
  normal: { label: "Block", color: "#a3a8b3", desc: "A plain solid block." },
  spawn: { label: "Spawn", color: "#9ca3af", desc: "Where players start." },
  checkpoint: { label: "Checkpoint", color: "#60a5fa", desc: "Players respawn here after reaching it." },
  finish: { label: "Finish", color: "#ffc83d", desc: "Touch it to finish. Times go on the leaderboard." },
  kill: { label: "Kill brick", color: "#ff4d1f", desc: "Touching it sends you back to your checkpoint." },
  bounce: { label: "Bounce pad", color: "#22c55e", desc: "Launches players into the air." },
  speed: { label: "Speed pad", color: "#38bdf8", desc: "A short burst of speed." },
  move: { label: "Moving block", color: "#a78bfa", desc: "Slides back and forth." },
  spin: { label: "Spinning bar", color: "#ff3d1a", desc: "A spinning kill bar. Jump over it!" },
  fade: { label: "Vanishing block", color: "#f1f5f9", desc: "Disappears soon after you stand on it." },
  coin: { label: "Coin", color: "#fde047", desc: "Players collect these." },
  teleport: { label: "Teleporter", color: "#d946ef", desc: "Step on it to jump to the other teleporter with the same channel number." },
  conveyor: { label: "Conveyor", color: "#475569", desc: "Carries players along while they stand on it." },
  ladder: { label: "Ladder", color: "#a16207", desc: "Walk into it to climb up." },
  sign: { label: "Message pad", color: "#0ea5e9", desc: "Shows your message on screen when someone steps on it." },
  lowgrav: { label: "Low gravity zone", color: "#c4b5fd", desc: "An invisible area where players float and jump higher." },
};
export const MAX_PARTS = 1500;
export const SHAPES = ["ball", "cylinder", "wedge", "cornerwedge"];
const D2R = Math.PI / 180;
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * 100) / 100 : d; };

/** Make one part safe to use (it may come from the database or a script). */
export function cleanPart(p) {
  if (!p || !PART_TYPES[p.t]) return null;
  const o = {
    t: p.t, x: num(p.x, -2000, 2000, 0), y: num(p.y, -500, 2000, 0), z: num(p.z, -2000, 2000, 0),
    w: num(p.w, 0.05, 1000, 4), h: num(p.h, 0.05, 1000, 1), d: num(p.d, 0.05, 1000, 4),
    c: isHex(p.c) ? p.c.toLowerCase() : PART_TYPES[p.t].color,
  };
  if (p.t === "move") { o.ax = ["x", "y", "z"].includes(p.ax) ? p.ax : "x"; o.dist = num(p.dist, 0.5, 50, 4); o.spd = num(p.spd, 0.1, 5, 1); }
  if (p.t === "spin") o.spd = num(p.spd, -6, 6, 1.6);
  if (p.t === "bounce") o.pw = num(p.pw, 8, 60, 26);
  if (p.t === "teleport") o.ch = num(p.ch, 1, 9, 1) | 0;
  if (p.t === "conveyor") { o.dir = ["x+", "x-", "z+", "z-"].includes(p.dir) ? p.dir : "z+"; o.spd = num(p.spd, 1, 30, 8); }
  if (p.t === "sign") o.txt = String(p.txt || "Hello!").slice(0, 120);
  if (p.neon) o.neon = true;
  if (p.glass) o.glass = true;
  if (p.tr) o.tr = num(p.tr, 0, 1, 0);
  if (p.nc) o.nc = true;            // no collision
  // rotation in degrees, turned around Y, then X, then Z (like a Roblox part's Orientation)
  if (p.ry) o.ry = num(p.ry, -360, 360, 0);
  if (p.rx) o.rx = num(p.rx, -360, 360, 0);
  if (p.rz) o.rz = num(p.rz, -360, 360, 0);
  if (SHAPES.includes(p.shape)) o.shape = p.shape; // ball, cylinder, wedge (default: block)
  if (p.loose) o.loose = true;      // unanchored: moved by physics
  if (p.weld) o.weld = true;        // welded to another part: scripts move it, physics doesn't
  if (p.water) o.water = true;      // terrain water: swim in it
  if (p.mass) o.mass = num(p.mass, 0.001, 1e9, 1);
  if (p.id != null) o.id = p.id;
  if (typeof p.g === "string" && p.g) o.g = p.g.slice(0, 60); // Studio group (a Toolbox model): "Name#id"
  // looks (see media.js): a material, an uploaded picture as a texture, an uploaded 3D model, or a flat picture
  const nm = v => (typeof v === "string" && v ? v.replace(/^asset:\/\//, "").slice(0, 40) : null);
  if (MATERIALS[p.mat] && p.mat !== "plastic") o.mat = p.mat;
  if (nm(p.tex)) { o.tex = nm(p.tex); o.ts = num(p.ts, 0.25, 100, 4); }
  if (nm(p.model)) o.model = nm(p.model);
  if (nm(p.sprite)) { o.sprite = nm(p.sprite); if (p.bb) o.bb = true; }
  return o;
}
export function cleanParts(parts) {
  if (parts && !Array.isArray(parts)) parts = Object.values(parts);
  if (!Array.isArray(parts)) return [];
  return parts.slice(0, MAX_PARTS).map(cleanPart).filter(Boolean);
}

export const DEFAULT_SETTINGS = { sky: "#8fd2ff", lava: false, lavaY: 0, light: "day", win: "finish", cam: "both", invis: true, slKey: "Shift" };
export const CAMERA_MODES = { both: "First + third person (zoom all the way in) - default", third: "Third person only", first: "First person only" };
const LIGHTS = {
  day: { sky: null, hemi: 1.5, sun: 2.3 },
  sunset: { sky: "#f59e6b", hemi: 1.1, sun: 1.6, tint: 0xffb37a },
  night: { sky: "#0b1026", hemi: 0.45, sun: 0.35, tint: 0x9db4ff },
};
export function cleanSettings(s) {
  s = s || {};
  return {
    sky: isHex(s.sky) ? s.sky : DEFAULT_SETTINGS.sky, lava: !!s.lava, lavaY: num(s.lavaY, -50, 500, 0),
    light: LIGHTS[s.light] ? s.light : "day", win: s.win === "coins" ? "coins" : "finish",
    // Unless a game forces a camera, you can zoom all the way in to first person (like Roblox).
    // Games saved before this had "third" as the default, so "third" only counts when it was picked on purpose (camSet).
    cam: CAMERA_MODES[s.cam] && (s.cam !== "third" || s.camSet) ? s.cam : "both",
    camSet: !!s.camSet, // true once the creator picks a camera in Game settings
    invis: s.invis !== false, // false = invisible avatars (hidden body parts, see-through pixels) are turned off
    slKey: cleanShiftKey(s.slKey), // the shift lock key ("off" = no shift lock)
  };
}

// ---------- shared textures / meshes (also used by the Studio) ----------
let tileTexCache = null;
export function tileTexture(THREE) {
  if (tileTexCache) return tileTexCache;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, 128, 128);
  x.fillStyle = "rgba(0,0,0,.08)"; x.fillRect(0, 122, 128, 6); x.fillRect(122, 0, 6, 128);
  x.fillStyle = "rgba(255,255,255,.6)"; x.fillRect(0, 0, 128, 4); x.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (tileTexCache = t);
}
let lavaTexCache = null;
export function lavaTexture(THREE) {
  if (lavaTexCache) return lavaTexCache;
  const c = document.createElement("canvas"); c.width = c.height = 256;
  const x = c.getContext("2d");
  x.fillStyle = "#ff5014"; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    const px = Math.random() * 256, py = Math.random() * 256, r = 6 + Math.random() * 26;
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const col = Math.random() < 0.5 ? "255,190,40" : "220,40,10";
    g.addColorStop(0, `rgba(${col},.9)`); g.addColorStop(1, `rgba(${col},0)`);
    x.fillStyle = g;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { x.beginPath(); x.arc(px + ox, py + oy, r, 0, 7); x.fill(); }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (lavaTexCache = t);
}
const stripeCache = {};
function stripeTexture(THREE, kind) { // arrows for conveyors, rungs for ladders
  if (stripeCache[kind]) return stripeCache[kind];
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, 64, 64);
  x.fillStyle = "rgba(0,0,0,.28)";
  if (kind === "conveyor") { x.beginPath(); x.moveTo(12, 44); x.lineTo(32, 18); x.lineTo(52, 44); x.lineTo(42, 44); x.lineTo(32, 30); x.lineTo(22, 44); x.fill(); }
  else { x.fillRect(0, 26, 64, 12); x.fillRect(0, 0, 8, 64); x.fillRect(56, 0, 8, 64); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return (stripeCache[kind] = t);
}

/** The mesh for one part. */
export function partMesh(THREE, p) {
  if (p.model && mediaByName(p.model)) return placeMesh(THREE, modelPartMesh(THREE, p), p);
  if (p.sprite && mediaByName(p.sprite)) return placeMesh(THREE, spritePartMesh(THREE, p), p);
  let geo, mat;
  const glow = p.neon || p.t === "kill" || p.t === "spin" || p.t === "teleport";
  if (p.t === "coin") {
    geo = new THREE.CylinderGeometry(Math.min(p.w, p.h) / 2, Math.min(p.w, p.h) / 2, Math.max(0.12, p.d * 0.25), 24);
    geo.rotateX(Math.PI / 2);
    mat = new THREE.MeshLambertMaterial({ color: p.c, emissive: new THREE.Color(p.c).multiplyScalar(0.35) });
  } else {
    geo = shapeGeometry(THREE, p);
    if (glow) mat = new THREE.MeshBasicMaterial({ color: p.c });
    else if (p.water || (p.shape && !p.mat && !p.tex)) mat = new THREE.MeshLambertMaterial({ color: p.c });
    else {
      let t;
      if (p.t === "conveyor" || p.t === "ladder") {
        t = stripeTexture(THREE, p.t).clone(); t.needsUpdate = true;
        if (p.t === "conveyor") {
          const along = p.dir?.[0] === "x" ? p.w : p.d;
          t.repeat.set(1, Math.max(1, along / 1.5));
          t.center.set(0.5, 0.5);
          t.rotation = { "z+": Math.PI, "z-": 0, "x+": -Math.PI / 2, "x-": Math.PI / 2 }[p.dir] || 0;
        } else t.repeat.set(1, Math.max(1, p.h / 1));
      } else if (p.tex && imageTexture(THREE, p.tex)) {
        // an uploaded picture, repeated every ts studs (white, so the picture keeps its own colors)
        t = imageTexture(THREE, p.tex).clone(); t.needsUpdate = true;
        t.repeat.set(Math.max(0.05, Math.max(p.w, p.h) / (p.ts || 4)), Math.max(0.05, Math.max(p.d, p.h) / (p.ts || 4)));
      } else if (p.mat) {
        t = materialTexture(THREE, p.mat).clone(); t.needsUpdate = true;
        t.repeat.set(Math.max(0.5, Math.max(p.w, p.h) / 4), Math.max(0.5, Math.max(p.d, p.h) / 4));
      } else {
        t = tileTexture(THREE).clone(); t.needsUpdate = true;
        t.repeat.set(Math.max(1, p.w / 2), Math.max(1, p.d / 2));
      }
      const M = MATERIALS[p.mat];
      if (p.tex && !t.isCanvasTexture) mat = new THREE.MeshLambertMaterial({ color: "#ffffff", map: t });
      else if (M?.metal != null || M?.rough != null) mat = new THREE.MeshStandardMaterial({ color: p.c, map: t, metalness: M.metal || 0, roughness: M.rough ?? 0.8 });
      else mat = new THREE.MeshLambertMaterial({ color: p.c, map: t });
    }
  }
  const alpha = p.t === "lowgrav" ? Math.max(p.tr || 0, 0.8) : p.water ? Math.max(p.tr || 0, 0.4) : p.glass ? Math.max(p.tr || 0, 0.45) : p.tr || 0;
  if (alpha || p.t === "fade") { mat.transparent = true; mat.opacity = 1 - alpha; mat.depthWrite = alpha < 0.5; }
  const m = new THREE.Mesh(geo, mat);
  m.position.set(p.x, p.y, p.z);
  m.rotation.set((p.rx || 0) * D2R, (p.ry || 0) * D2R, (p.rz || 0) * D2R, "YXZ");
  m.castShadow = !glow && alpha < 0.5;
  m.receiveShadow = true;
  m.visible = alpha < 1;
  return m;
}

/** Puts a model / sprite part's mesh where the part is. */
function placeMesh(THREE, m, p) {
  m.position.set(p.x, p.y, p.z);
  m.rotation.set((p.rx || 0) * D2R, (p.ry || 0) * D2R, (p.rz || 0) * D2R, "YXZ");
  if (p.tr) m.traverse(o => { if (o.material && !Array.isArray(o.material)) { o.material.transparent = true; o.material.opacity = 1 - p.tr; } });
  return m;
}

/** Geometry for a part's shape. Cylinders lie along X and wedges slope up toward the back (+Z), like Roblox. */
export function shapeGeometry(THREE, p) {
  if (p.shape === "ball") return new THREE.SphereGeometry(Math.min(p.w, p.h, p.d) / 2, 28, 18);
  if (p.shape === "cylinder") {
    const r = Math.min(p.h, p.d) / 2;
    const g = new THREE.CylinderGeometry(r, r, p.w, 28);
    g.rotateZ(Math.PI / 2);
    return g;
  }
  if (p.shape === "wedge" || p.shape === "cornerwedge") {
    const x = p.w / 2, y = p.h / 2, z = p.d / 2;
    const A = [-x, -y, -z], B = [x, -y, -z], C = [x, -y, z], Dd = [-x, -y, z], E = [-x, y, z], F = [x, y, z];
    // triangles listed so each face points outward
    const tris = [[A, B, C], [A, C, Dd], [Dd, C, F], [Dd, F, E], [A, E, F], [A, F, B], [A, Dd, E], [B, F, C]];
    const pos = [], uv = [];
    for (const t of tris) { for (const v of t) pos.push(...v); uv.push(0, 0, 1, 0, 1, 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  }
  return new THREE.BoxGeometry(p.w, p.h, p.d);
}

/** Rotation matrix (row by row) for a part turned around Y, then X, then Z (degrees). */
export function rotMatrix(rx = 0, ry = 0, rz = 0) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx * D2R), Math.sin(rx * D2R), Math.cos(ry * D2R), Math.sin(ry * D2R), Math.cos(rz * D2R), Math.sin(rz * D2R)];
  // Ry * Rx * Rz
  return [
    cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx,
    cx * sz, cx * cz, -sx,
    -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx,
  ];
}
/**
 * The flat faces of a part in its own space, as planes { n: normal, o: offset } (inside means n·p <= o).
 * Used for collisions and raycasts against turned parts and wedges.
 */
function partPlanes(o) {
  const x = o.w / 2, y = o.h / 2, z = o.d / 2;
  const planes = [{ n: [1, 0, 0], o: x }, { n: [-1, 0, 0], o: x }, { n: [0, -1, 0], o: y }, { n: [0, 0, 1], o: z }, { n: [0, 0, -1], o: z }];
  if (o.shape === "wedge" || o.shape === "cornerwedge") {
    const L = Math.hypot(o.d, o.h);
    planes.push({ n: [0, o.d / L, -o.h / L], o: 0 });
  } else planes.push({ n: [0, 1, 0], o: y });
  return planes;
}

// ---------- the playable world ----------
/**
 * Starts a playable world in `container`. Options:
 *   parts, settings, avatar, name, room (multiplayer room path), uid,
 *   maxParts (default MAX_PARTS: raise it for games that build a lot of parts),
 *   speedMul(), doubleJump(), hooks: { onStart, onDeath, onRespawn, onCheckpoint, onFinish, onCoin,
 *   onFrame(dt, api), onPlayers, onTouch(part, began), onPartMoved(part), onKey(code, down), onMessage(text) }
 */
export async function startWorld(container, opts) {
  const THREE = await import("three");
  const hooks = opts.hooks || {};
  const settings = cleanSettings(opts.settings);
  allowInvisible(settings.invis);

  container.classList.add("world");
  container.insertAdjacentHTML("beforeend", `
    <canvas class="world-canvas"></canvas>
    <div class="world-touch"><div class="joy"><div class="knob"></div></div><button class="jump">JUMP</button></div>`);
  const canvas = container.querySelector(".world-canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: ANTIALIAS });
  tuneRenderer(renderer);   // smoother on Chromebooks (see gfx.js)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = shadowType(THREE);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1500);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x9a7a6a, 1.5);
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.3);
  sun.castShadow = true; sun.shadow.bias = -0.0005;
  sun.position.set(25, 50, 18);   // only the direction matters: perf.js keeps the shadows centred on you
  scene.add(hemi, sun, sun.target);
  // graphics settings (shadows, far shadows, detail, view distance, mipmaps...) and part batching: see perf.js
  const perf = attachPerf({ THREE, renderer, scene, camera, sun, focus: () => player.pos });
  // 👑 the hacks this engine supports (admin.js shows them on the admin panel for people allowed to use them)
  // (these functions only run once the game is going, after player, others and the rest below exist)
  const spawned = [];   // physics objects spawned from the admin panel (only you can see them)
  registerHacks({
    hacks: ["fly", "noclip", "speed", "jump", "infjump", "gravity", "spider", "antivoid", "god"],
    // what admin.js needs for the hacks that work the same everywhere (ESP, tracers, freecam, click teleport...)
    ctx: {
      THREE, scene, camera, canvas, height: 2.3,
      me: () => ({ x: player.pos.x, y: player.pos.y, z: player.pos.z, grounded: player.grounded }),
      setPos(x, y, z) { player.pos.set(x, y, z); player.vel.set(0, 0, 0); },
      ray(ox, oy, oz, dx, dy, dz, max) { const h = raycast({ x: ox, y: oy, z: oz }, { x: dx * max, y: dy * max, z: dz * max }, o => !o.solid || o.water); return h ? h.distance : max; },
    },
    players: () => [...others.entries()].map(([uid, o]) => ({ uid, name: o.name, x: o.g.position.x, y: o.g.position.y, z: o.g.position.z, ry: o.g.rotation.y })),
    tp: uid => { const o = others.get(uid); if (o) { player.pos.copy(o.g.position); player.pos.y += 0.5; player.vel.set(0, 0, 0); } },
    // spawn bricks, boxes and balls that fall, roll and get pushed around (unanchored parts)
    spawn: {
      run(kind, size, color, count) {
        const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0;
        if (f.lengthSq() < 1e-4) f.set(-Math.sin(yaw), 0, -Math.cos(yaw)); f.normalize();
        const s = Math.max(0.2, size), n = Math.max(1, Math.round(count));
        let made = 0;
        for (let i = 0; i < n; i++) {
          const c = /^#[0-9a-f]{6}$/i.test(color || "") ? color : "#" + new THREE.Color().setHSL(Math.random(), 0.75, 0.55).getHexString();
          const [w, h, d] = kind === "brick" ? [s * 2, s, s] : [s, s, s];
          const o = addPart({ t: "normal", x: player.pos.x + f.x * (3 + s) + (Math.random() - 0.5) * s, y: player.pos.y + 2 + h / 2 + (i % 40) * h * 1.05, z: player.pos.z + f.z * (3 + s) + (Math.random() - 0.5) * s,
            w, h, d, c, loose: true, mass: w * h * d, ...(kind === "ball" ? { shape: "ball" } : {}) });
          if (!o) break;
          spawned.push(o); made++;
        }
        if (made < n) throw new Error(`Spawned ${made}: the game is full of parts (${MAX_PARTS} max)`);
      },
      clear() { spawned.forEach(o => removePart(o)); spawned.length = 0; },
    },
    // play any emote, and keep it looping (even while you walk) if you want
    emotes: {
      list: Object.keys(EMOTES),
      play(name, loop) {
        if (!EMOTES[name]) return;
        if (emote) clearEmote(avatar);
        emote = { name, speed: 1, loop: !!loop || !!EMOTES[name].loop, start: t, user: true, id: ++emoteN, keep: !!loop };
      },
      stop() { if (emote) clearEmote(avatar); emote = null; },
    },
  });
  const batcher = createBatcher(THREE, scene);
  function setLighting(sky, mode) {
    const L = LIGHTS[mode] || LIGHTS.day;
    const col = new THREE.Color(L.sky || sky);
    scene.background = col;
    scene.fog = new THREE.Fog(col, 120, 400);
    hemi.intensity = L.hemi; sun.intensity = L.sun;
    sun.color.set(L.tint || 0xfff4e0);
  }
  setLighting(settings.sky, settings.light);

  // lava floor (optional)
  let lavaY = settings.lava ? settings.lavaY : -Infinity;
  const lavaTex = lavaTexture(THREE);
  lavaTex.repeat.set(50, 50);
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ map: lavaTex }));
  lava.rotation.x = -Math.PI / 2;
  lava.visible = settings.lava;
  scene.add(lava);

  // ----- parts -----
  const P = [];
  // Every part has a box around it (min/max). Parts that are turned at odd angles, balls and wedges
  // are "convex" (o.cv) and use their real shape for collisions and raycasts (see partHit and rayHit).
  function bounds(o) {
    const rx = o.rx || 0, ry = o.ry || 0, rz = o.rz || 0;
    const k = Math.round(ry / 90);
    const square = !rx && !rz && Math.abs(ry - k * 90) < 0.01;
    o.cv = !!o.shape || !square;
    let hx = o.w / 2, hy = o.h / 2, hz = o.d / 2;
    if (o.cv) {
      o.R = rotMatrix(rx, ry, rz);
      o.planes = partPlanes(o);
      const R = o.R;
      if (o.shape === "ball") hx = hy = hz = Math.min(o.w, o.h, o.d) / 2;
      else {
        const w = o.w / 2, h = o.h / 2, d = o.d / 2;
        hx = Math.abs(R[0]) * w + Math.abs(R[1]) * h + Math.abs(R[2]) * d;
        hy = Math.abs(R[3]) * w + Math.abs(R[4]) * h + Math.abs(R[5]) * d;
        hz = Math.abs(R[6]) * w + Math.abs(R[7]) * h + Math.abs(R[8]) * d;
      }
    } else if (k % 2) { hx = o.d / 2; hz = o.w / 2; } // turned a quarter: width and depth swap
    o.minX = o.x - hx; o.maxX = o.x + hx;
    o.minY = o.y - hy; o.maxY = o.y + hy;
    o.minZ = o.z - hz; o.maxZ = o.z + hz;
  }
  // world point -> the part's own space
  function toLocal(o, x, y, z) {
    const R = o.R, dx = x - o.x, dy = y - o.y, dz = z - o.z;
    return [R[0] * dx + R[3] * dy + R[6] * dz, R[1] * dx + R[4] * dy + R[7] * dz, R[2] * dx + R[5] * dy + R[8] * dz];
  }
  const toWorldDir = (o, v) => [o.R[0] * v[0] + o.R[1] * v[1] + o.R[2] * v[2], o.R[3] * v[0] + o.R[4] * v[1] + o.R[5] * v[2], o.R[6] * v[0] + o.R[7] * v[1] + o.R[8] * v[2]];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  /**
   * Does a standing capsule (from y0 to y1, radius r, at x/z) hit convex part o?
   * Returns { n: world direction to push the capsule out, depth } or null.
   * It tries pushing out through every face and keeps the shortest push (the "separating axis" idea).
   */
  function partHit(o, x, y0, y1, z, r) {
    const a = toLocal(o, x, y0 + r, z), b = toLocal(o, x, Math.max(y0 + r, y1 - r), z);
    if (o.shape === "ball") {
      const rad = Math.min(o.w, o.h, o.d) / 2;
      // closest point on the capsule's middle line to the ball's centre
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = dot3(ab, ab);
      const t = L2 > 0 ? Math.max(0, Math.min(1, -dot3(a, ab) / L2)) : 0;
      const c = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t], dist = Math.hypot(...c);
      if (dist >= rad + r) return null;
      const n = dist > 1e-6 ? [c[0] / dist, c[1] / dist, c[2] / dist] : [0, 1, 0];
      return { n: toWorldDir(o, n), depth: rad + r - dist };
    }
    let best = null;
    for (const pl of o.planes) {
      const depth = pl.o - (Math.min(dot3(pl.n, a), dot3(pl.n, b)) - r);
      if (depth <= 0) return null; // a gap on this side: not touching
      if (!best || depth < best.depth) best = { n: pl.n, depth };
    }
    return { n: toWorldDir(o, best.n), depth: best.depth };
  }
  /** Ray against one part. Returns { distance, normal } or null. Rays that start inside a part don't hit it (like Roblox). */
  function rayHit(o, origin, d, len) {
    let lo, ld;
    if (o.cv) { lo = toLocal(o, origin.x, origin.y, origin.z); const R = o.R; ld = [R[0] * d.x + R[3] * d.y + R[6] * d.z, R[1] * d.x + R[4] * d.y + R[7] * d.z, R[2] * d.x + R[5] * d.y + R[8] * d.z]; }
    else { lo = [origin.x - o.x, origin.y - o.y, origin.z - o.z]; ld = [d.x, d.y, d.z]; }
    let tmin = 0, tmax = len, nn = null;
    if (o.shape === "ball") {
      const rad = Math.min(o.w, o.h, o.d) / 2, bq = dot3(lo, ld), cq = dot3(lo, lo) - rad * rad;
      if (cq < 0) return null;
      const disc = bq * bq - cq;
      if (disc < 0) return null;
      const t = -bq - Math.sqrt(disc);
      if (t < 0 || t > len) return null;
      const n = [(lo[0] + ld[0] * t) / rad, (lo[1] + ld[1] * t) / rad, (lo[2] + ld[2] * t) / rad];
      return { distance: t, normal: toWorldDir(o, n) };
    }
    const planes = o.cv ? o.planes : [{ n: [1, 0, 0], o: (o.maxX - o.minX) / 2 }, { n: [-1, 0, 0], o: (o.maxX - o.minX) / 2 }, { n: [0, 1, 0], o: o.h / 2 }, { n: [0, -1, 0], o: o.h / 2 }, { n: [0, 0, 1], o: (o.maxZ - o.minZ) / 2 }, { n: [0, 0, -1], o: (o.maxZ - o.minZ) / 2 }];
    for (const pl of planes) {
      const denom = dot3(pl.n, ld), dist = pl.o - dot3(pl.n, lo);
      if (Math.abs(denom) < 1e-9) { if (dist < 0) return null; continue; }
      const t = dist / denom;
      if (denom < 0) { if (t > tmin) { tmin = t; nn = pl.n; } }
      else if (t < tmax) tmax = t;
      if (tmin > tmax) return null;
    }
    if (!nn) return null;
    return { distance: tmin, normal: o.cv ? toWorldDir(o, nn) : nn };
  }
  const solidType = t => !["spin", "coin", "lowgrav"].includes(t);
  function addPart(raw) {
    const p = cleanPart(raw);
    if (!p || P.length >= (opts.maxParts || MAX_PARTS)) return null;
    const o = { ...p, mesh: partMesh(THREE, p), base: { x: p.x, y: p.y, z: p.z }, dx: 0, dy: 0, dz: 0, angle: 0, vx: 0, vy: 0, vz: 0 };
    o.solid = !p.nc && !p.water && solidType(p.t);
    scene.add(o.mesh);
    batcher.touch(o, false);   // gets merged with its neighbours once it has sat still for 2 seconds
    bounds(o);
    P.push(o);
    return o;
  }
  function updatePart(o, props) {
    const p = cleanPart({ ...o, ...props, id: o.id });
    if (!p) return;
    batcher.touch(o);   // take it out of its merged group so the change shows
    const visualChange = ["w", "h", "d", "c", "t", "neon", "glass", "tr", "dir", "shape", "water"].some(k => k in props && props[k] !== o[k]);
    const wasLoose = o.loose;
    Object.assign(o, p);
    for (const k of ["tr", "neon", "glass", "nc", "loose", "rx", "ry", "rz", "shape", "weld", "water"]) if (!(k in p)) delete o[k];
    o.solid = !p.nc && !p.water && solidType(p.t);
    if (o.loose && !wasLoose) { o.vx = o.vy = o.vz = 0; o.rest = false; }
    if ("x" in props || "y" in props || "z" in props) { o.base = { x: o.x, y: o.y, z: o.z }; o.rest = false; }
    if (visualChange) { scene.remove(o.mesh); o.mesh = partMesh(THREE, o); scene.add(o.mesh); o.extras?.forEach(fn => fn()); }
    placeMesh(o);
  }
  function placeMesh(o) {
    o.mesh.position.set(o.x, o.y, o.z);
    if (o.t !== "spin" && o.t !== "coin") o.mesh.rotation.set((o.rx || 0) * D2R, (o.ry || 0) * D2R, (o.rz || 0) * D2R, "YXZ");
    bounds(o);
  }
  /** Fast move/turn from scripts (no rebuilding the mesh). */
  // Parts with o.carry = true carry the player standing on them: movePart moves you along with the part you're
  // standing on, and remembers how far it moved (cdx, cdy, cdz) so a jump off it keeps that speed (airCarry).
  const carried = new Set();
  let airCarry = null;   // (the speed of the carry part you just jumped off)
  function movePart(o, x, y, z, rx, ry, rz) {
    batcher.touch(o);
    const ox = o.x, oy = o.y, oz = o.z;
    o.x = num(x, -2000, 2000, o.x); o.y = num(y, -500, 2000, o.y); o.z = num(z, -2000, 2000, o.z);
    if (o.carry) {
      const dx = o.x - ox, dy = o.y - oy, dz = o.z - oz;
      o.cdx = (o.cdx || 0) + dx; o.cdy = (o.cdy || 0) + dy; o.cdz = (o.cdz || 0) + dz; carried.add(o);
      // standing on it: move with it right now (and the avatar too), so you never lag a frame behind it
      if (player.ground === o) { player.pos.x += dx; player.pos.y += dy; player.pos.z += dz; avatar.position.copy(player.pos); }
    }
    if (rx != null) { o.rx = rx || undefined; o.ry = ry || undefined; o.rz = rz || undefined; }
    o.base = { x: o.x, y: o.y, z: o.z };
    o.rest = false;
    placeMesh(o);
  }
  function removePart(o) {
    const i = P.indexOf(o);
    if (i < 0) return;
    P.splice(i, 1);
    batcher.remove(o);
    scene.remove(o.mesh);
    touching.delete(o);
    for (const [k, l] of lights) if (l.o === o) { scene.remove(l.light); lights.delete(k); }
    for (const [k, e] of emitters) if (e.o === o) { scene.remove(e.points); emitters.delete(k); }
    if (player.ground === o) player.ground = null;
    carried.delete(o);
    if (cp === o) cp = null;
  }
  (opts.parts ? cleanParts(opts.parts) : []).forEach(addPart);
  const spawns = () => P.filter(o => o.t === "spawn");
  const lowest = () => (P.length ? Math.min(...P.map(o => o.minY)) : 0);
  const coinsTotal = P.filter(o => o.t === "coin").length;

  // ----- player -----
  const HW = 0.45, H = 2.3, BASE_SPEED = 10, BASE_JUMP = 15, BASE_GRAV = 45;
  let walkMul = 1, jumpMul = 1, gravMul = 1;
  const player = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), grounded: false, ground: null, push: { x: 0, z: 0 }, mover: null, swimming: false };
  let avatar = buildAvatar(THREE, opts.avatar || DEFAULT_AVATAR);
  scene.add(avatar);
  let cp = null, started = false, finished = false, coins = 0, boost = 0, moving = false, onGround = true;
  let yaw = Math.PI, pitch = 0.42, dist = 13, tpCool = 0, signCool = new Map();
  let camMode = settings.cam; // "third" | "both" | "first"
  let camOverride = null, camFov = 70, camSubject = null, emote = null;
  const firstPerson = () => camMode === "first" || (camMode === "both" && dist <= 1);
  if (camMode === "first") pitch = 0;
  const touching = new Set();

  function spawnPoint() {
    const s = cp || spawns()[0];
    if (s) return new THREE.Vector3(s.x, s.maxY + 0.01, s.z);
    return new THREE.Vector3(0, Math.max(5, (P.length ? Math.max(...P.map(o => o.maxY)) : 0) + 2), 0);
  }
  function respawn() {
    hpFull();
    player.pos.copy(spawnPoint()); player.vel.set(0, 0, 0); player.ground = null; airCarry = null; boost = 0;
    hooks.onRespawn?.();
  }
  function die() {
    hpDie();
    hooks.onDeath?.();
    respawn();
  }
  function reset() {
    cp = null; started = false; finished = false; coins = 0;
    for (const o of P) if (o.t === "coin") { o.taken = false; o.mesh.visible = true; }
    for (const o of P) if (o.t === "checkpoint") o.mesh.material.color.set(o.c);
    respawn();
    if (spawns()[0]) yaw = Math.PI;
  }
  reset();

  const boxOverlaps = (o, pad = 0) =>
    player.pos.x + HW + pad > o.minX && player.pos.x - HW - pad < o.maxX &&
    player.pos.z + HW + pad > o.minZ && player.pos.z - HW - pad < o.maxZ &&
    player.pos.y + H + pad > o.minY && player.pos.y - pad < o.maxY;
  const overlaps = (o, pad = 0) => boxOverlaps(o, pad) && (!o.cv || !!partHit(o, player.pos.x, player.pos.y - pad, player.pos.y + H + pad, player.pos.z, HW + pad));
  // how high a ledge you can walk up without jumping (you're 2.3 tall)
  const STEP_UP = 0.65;
  // is there space for the player standing at height y? (skip = the part being stepped onto)
  function roomAt(y, skip) {
    const keep = player.pos.y;
    player.pos.y = y;
    let ok = true;
    for (const o of P) if (o !== skip && o.solid && !o.hidden && overlaps(o)) { ok = false; break; }
    player.pos.y = keep;
    return ok;
  }
  function collide(axis) {
    for (const o of P) {
      if (!o.solid || o.hidden || o.cv || !boxOverlaps(o)) continue;
      if (o.loose && axis !== "y" && (o.mass || 1) < 400) {
        // push unanchored parts out of the way
        const v = axis === "x" ? player.vel.x : player.vel.z, toward = Math.sign((axis === "x" ? o.x : o.z) - player.pos[axis]);
        if (v * toward > 0) { const k = Math.min(1, 40 / (o.mass || 1)); o["v" + axis] = v * (0.4 + 0.5 * k); o.rest = false; }
      }
      if (axis === "y") {
        if (player.vel.y <= 0) { player.pos.y = o.maxY; player.vel.y = 0; player.grounded = true; player.ground = o; }
        else { player.pos.y = o.minY - H; player.vel.y = 0; }
      } else {
        // a small lip (a floor edge, a curb, the top of a ramp): step up onto it instead of stopping,
        // as long as you're not jumping up fast and there's room for your head up there
        const lip = o.maxY - player.pos.y;
        if (lip > 0 && lip <= STEP_UP && player.vel.y <= 1 && !(o.loose && (o.mass || 1) < 400) && o.t !== "ladder" && roomAt(o.maxY + 1e-3, o)) {
          player.pos.y = o.maxY + 1e-3;
          if (player.vel.y < 0) player.vel.y = 0;
          continue;
        }
        const min = axis === "x" ? o.minX : o.minZ, max = axis === "x" ? o.maxX : o.maxZ;
        const pushPos = max - (player.pos[axis] - HW), pushNeg = (player.pos[axis] + HW) - min;
        player.pos[axis] += pushPos < pushNeg ? pushPos + 1e-4 : -(pushNeg + 1e-4);
        if (o.t === "ladder") climbing = true;
        wallTouch = true;   // 👑 wall climb uses this
      }
    }
  }
  // 👑 noclip on foot: no walls at all, but still land on floors and walk up steps and ramps.
  // Only a floor whose top is just above your feet counts, so walking inside a tall wall doesn't lift you onto it.
  function ghostFloor() {
    if (player.vel.y > 0) return;                     // floating up (holding Space) goes through everything
    for (const o of P) {
      if (!o.solid || o.hidden || !boxOverlaps(o)) continue;
      if (!o.cv) {
        const lip = o.maxY - player.pos.y;
        if (lip > 0 && lip <= STEP_UP + 0.1) { player.pos.y = o.maxY; player.vel.y = 0; player.grounded = true; player.ground = o; }
      } else {
        const hit = partHit(o, player.pos.x, player.pos.y, player.pos.y + H, player.pos.z, HW);
        if (hit && hit.n[1] > 0.55 && hit.depth / hit.n[1] <= 1.2) {    // a ramp or other walkable slope
          player.pos.y += hit.depth / hit.n[1]; player.vel.y = 0; player.grounded = true; player.ground = o;
        }
      }
    }
  }
  // turned parts, wedges and balls: push the player out the shortest way. Gentle slopes count as floor.
  function collideShapes() {
    for (const o of P) {
      if (!o.solid || o.hidden || !o.cv || !boxOverlaps(o)) continue;
      const hit = partHit(o, player.pos.x, player.pos.y, player.pos.y + H, player.pos.z, HW);
      if (!hit) continue;
      const [nx, ny, nz] = hit.n;
      if (ny > 0.55) {
        // floor or walkable slope: lift straight up so you don't slide down it
        player.pos.y += Math.min(hit.depth / ny, 2);
        if (player.vel.y <= 0) { player.vel.y = 0; player.grounded = true; player.ground = o; }
      } else if (ny < -0.55) {
        player.pos.x += nx * hit.depth; player.pos.y += ny * hit.depth; player.pos.z += nz * hit.depth;
        if (player.vel.y > 0) player.vel.y = 0;
      } else {
        const hl = Math.hypot(nx, nz) || 1;
        player.pos.x += (nx / hl) * hit.depth; player.pos.z += (nz / hl) * hit.depth;
        if (o.t === "ladder") climbing = true;
      }
    }
  }

  // ----- input -----
  const keys = {};
  let touchJump = false, jumpTap = false, airJumps = 0, climbing = false, wallTouch = false;
  // aim mode (shooters like Zombie Apocalypse): the mouse stays locked and turns the camera, the camera sits over your
  // right shoulder, and your character always faces where you aim — like Roblox shift lock, but switched on by the game
  let aimMode = false;
  const joy = { x: 0, y: 0 };
  const onKey = e => {
    if (e.target.closest?.("input,textarea,select,.CodeMirror")) return;
    const down = e.type === "keydown";
    if (down && e.repeat) { if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault(); return; }
    keys[e.code] = down;
    if (down && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
    if (down && e.code === "Space") jumpTap = true;
    if (down && e.code === "KeyR" && !finished && !opts.noResetKey) die();
    hooks.onKey?.(e.code, down);
  };
  const onBlur = () => { for (const k in keys) keys[k] = false; };
  // shift lock: the game's key comes from opts (built-in games) or the Studio setting
  const sl = shiftLock(canvas, { key: opts.shiftKey || settings.slKey });
  let slOff = 0; // how far the camera has slid over your shoulder (0 to 1)
  addEventListener("keydown", onKey); addEventListener("keyup", onKey); addEventListener("blur", onBlur);
  let dragId = null, lastX = 0, lastY = 0;
  // How far the camera can tilt, in radians (1.57 would be straight up or down; we stop just short so the view never flips).
  // Positive pitch = looking down at you from above, negative = from below, looking up at the sky.
  const MAX_PITCH = 1.48;
  const minPitch = () => -MAX_PITCH;
  // where the mouse is over the game (scripts read it through Player:GetMouse() and UserInputService)
  const mouse = { x: 0, y: 0, dx: 0, dy: 0, wheel: 0, lockCenter: false };
  const trackMouse = e => {
    if (document.pointerLockElement === canvas) { mouse.x = canvas.clientWidth / 2; mouse.y = canvas.clientHeight / 2; mouse.dx += e.movementX || 0; mouse.dy += e.movementY || 0; return; }
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    mouse.dx += x - mouse.x; mouse.dy += y - mouse.y;
    mouse.x = x; mouse.y = y;
  };
  container.addEventListener("pointermove", trackMouse);
  let btnDown = 0;
  canvas.addEventListener("pointerdown", e => {
    trackMouse(e);
    // in first person on a computer, lock the mouse so moving it looks around (Esc to unlock)
    if ((firstPerson() || mouse.lockCenter) && e.pointerType === "mouse" && document.pointerLockElement !== canvas) lockPointer(canvas).catch(() => {});
    const btn = e.button === 2 ? "MouseButton2" : "MouseButton1";
    // While the mouse is locked (first person, or a shooter like Zombie Apocalypse), the browser refuses
    // setPointerCapture and throws. That error used to stop this function before the game heard the click,
    // so after the mouse locked, clicking never shot. capture() skips it when locked and never throws.
    const capture = id => { if (document.pointerLockElement) return; try { canvas.setPointerCapture(id); } catch { /* not needed */ } };
    if (e.button === 0 || e.pointerType !== "mouse") { dragId = e.pointerId; lastX = e.clientX; lastY = e.clientY; capture(e.pointerId); }
    if (e.button === 2 && dragId == null) { dragId = e.pointerId; lastX = e.clientX; lastY = e.clientY; capture(e.pointerId); }
    btnDown |= e.button === 2 ? 2 : 1;
    hooks.onKey?.(btn, true);
  });
  canvas.addEventListener("pointermove", e => {
    if (camOverride) return; // a script is moving the camera
    if (document.pointerLockElement === canvas) {
      const d = mouseDelta(e); if (!d) return;   // skip Chrome's fake mouse jumps
      yaw -= d[0] * 0.0028;
      pitch = Math.min(MAX_PITCH, Math.max(minPitch(), pitch + d[1] * 0.0024));
      return;
    }
    if (e.pointerId !== dragId) return;
    yaw -= (e.clientX - lastX) * 0.006;
    pitch = Math.min(MAX_PITCH, Math.max(minPitch(), pitch + (e.clientY - lastY) * 0.005));
    lastX = e.clientX; lastY = e.clientY;
  });
  const endDrag = e => {
    if (e.pointerId === dragId) dragId = null;
    const bit = e.button === 2 ? 2 : 1;
    if (btnDown & bit) { btnDown &= ~bit; hooks.onKey?.(bit === 2 ? "MouseButton2" : "MouseButton1", false); }
    else if (e.type === "pointercancel" && btnDown) { if (btnDown & 1) hooks.onKey?.("MouseButton1", false); if (btnDown & 2) hooks.onKey?.("MouseButton2", false); btnDown = 0; }
  };
  canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  // zoom: scroll the mouse wheel, or I (in) / O (out) like Roblox
  const zoom = out => {
    if (camMode === "first") return;
    if (camMode === "both" && dist <= 1 && out) { dist = 4; pitch = Math.max(pitch, 0.2); return; } // zoom back out of first person
    dist = Math.min(40, Math.max(camMode === "both" ? 0.5 : 4, dist * (out ? 1.1 : 0.9)));
    if (camMode === "both" && dist < 3.2) dist = 0.5; // snap into first person
  };
  canvas.addEventListener("wheel", e => { e.preventDefault(); mouse.wheel += e.deltaY > 0 ? -1 : 1; if (!camOverride) zoom(e.deltaY > 0); }, { passive: false });
  const zoomKeys = e => {
    if (e.target.closest?.("input,textarea,select,.CodeMirror")) return;
    if (e.code === "KeyI") zoom(false);
    if (e.code === "KeyO") zoom(true);
  };
  addEventListener("keydown", zoomKeys);
  if (matchMedia("(pointer: coarse)").matches) container.classList.add("touch-ui");
  const joyEl = container.querySelector(".joy"), knob = container.querySelector(".knob");
  let joyId = null;
  const joyMove = e => {
    const r = joyEl.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx *= R / len; dy *= R / len; }
    joy.x = dx / R; joy.y = dy / R;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  joyEl.addEventListener("pointerdown", e => { joyId = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); });
  joyEl.addEventListener("pointermove", e => { if (e.pointerId === joyId) joyMove(e); });
  const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; knob.style.transform = ""; };
  joyEl.addEventListener("pointerup", joyEnd); joyEl.addEventListener("pointercancel", joyEnd);
  const jb = container.querySelector(".jump");
  jb.addEventListener("pointerdown", e => { e.preventDefault(); touchJump = true; jumpTap = true; });
  jb.addEventListener("pointerup", () => { touchJump = false; });
  jb.addEventListener("pointercancel", () => { touchJump = false; });

  // ----- multiplayer ghosts -----
  const others = new Map();
  const netTimers = [], netOffs = [];
  let myRoom = null, currentLook = opts.avatar, roomAlive = true;
  let faceAt = null;   // a spot to turn and face when standing still (api.faceToward)
  if (opts.room) opts.room = roomName(opts.room);   // private servers get their own room (see servers.js)
  // Times in the room use the *server's* clock (your clock + Firebase's offset). Comparing someone's time
  // to your own computer's clock hid players whose clock was a few minutes off (common on school Chromebooks).
  let clockOffset = 0;
  const serverNow = () => Date.now() + clockOffset;
  if (opts.room && opts.uid) {
    myRoom = ref(db, `${opts.room}/${opts.uid}`);
    netOffs.push(onValue(ref(db, ".info/serverTimeOffset"), s => { clockOffset = +s.val() || 0; }, () => {}));
    // put my whole entry (name, look and position) in the room. Done at the start and again after a
    // Wi-Fi drop: Firebase deletes your entry when you disconnect, and before this fix only your
    // position got written back, so other people saw nobody (or a nameless default avatar) until you moved.
    const join = () => {
      onDisconnect(myRoom).remove();
      const p = player.pos;
      return set(myRoom, { n: opts.name || "Player", a: fixA(currentLook), x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), r: +avatar.rotation.y.toFixed(2), m: 0, g: 1, t: serverNow() }).catch(() => {});
    };
    join();
    let wasConnected = true;
    netOffs.push(onValue(ref(db, ".info/connected"), s => {
      const on = s.val() === true;
      if (on && !wasConnected && roomAlive) join();
      wasConnected = on;
    }, () => {}));
    const roomRef = ref(db, opts.room);
    // the ground under a spot: cast a ray straight down through the parts
    const floorAt = (x, z, y) => { const h = raycast({ x, y: y + 0.5, z }, { x: 0, y: -1, z: 0 }); return h ? h.point.y : 0; };
    var watch = opts.watchPlayers ? createWatch({ floorAt, maxSpeed: opts.maxSpeed || 60, maxHover: 5 }) : null;
    const add = (k, v) => {
      if (!v || typeof v.x !== "number" || others.has(k) || (v.t && serverNow() - v.t > 120000)) return;
      // a broken or odd avatar must never make a player invisible: fall back to the default look
      let g;
      try { g = buildAvatar(THREE, fixA(v.a)); } catch (err) { console.warn("avatar", err); g = buildAvatar(THREE, DEFAULT_AVATAR); }
      const sub = nameTagSub(k), tag = nameTag(THREE, v.n || "Player", "#ffffff", 2.6, sub); tag.position.y = 2.95; g.add(tag); g.userData.tag = tag; g.userData.subK = JSON.stringify(sub);   // (nameTagSub: the owner / co-owner line, or a custom 🏷️ tag: owner.js)
      g.position.set(v.x, v.y, v.z);
      scene.add(g);
      others.set(k, { g, name: v.n || "Player", target: new THREE.Vector3(v.x, v.y, v.z), r: v.r || 0, m: v.m, gr: v.g, seen: Date.now(), e: "", emote: null });
      otherEmote(others.get(k), v.e);
      hooks.onPlayers?.([...others.values()].map(o => o.name), [...others.keys()]);   // (names, and their uids for 🏷️ tags)
    };
    onChildAdded(roomRef, s => { if (s.key !== opts.uid) add(s.key, s.val()); });
    onChildChanged(roomRef, s => {
      if (s.key === opts.uid) return;
      const o = others.get(s.key), v = s.val();
      if (!o) return add(s.key, v);
      o.target.set(v.x, v.y, v.z); o.r = v.r; o.m = v.m; o.gr = v.g; o.seen = Date.now();
      otherEmote(o, v.e);
      // 🏷️ the owner gave them a tag (or changed it) while they're here: redraw their name tag
      const sub = nameTagSub(s.key), subK = JSON.stringify(sub);
      if (!o.flagged && subK !== o.g.userData.subK) {
        const old = o.g.userData.tag; if (old) o.g.remove(old);
        const tag = nameTag(THREE, o.name, "#ffffff", 2.6, sub); tag.position.y = 2.95; o.g.add(tag); o.g.userData.tag = tag; o.g.userData.subK = subK;
      }
      // watch for flying / speed hacks (games turn this on with watchPlayers: true; see anticheat.js)
      if (watch && typeof v.x === "number" && watch.see(s.key, v.x, v.y, v.z) && !o.flagged && !isAdminUid(s.key)) {
        o.flagged = true;
        const old = o.g.userData.tag; if (old) o.g.remove(old);
        const tag = nameTag(THREE, "⚠ " + o.name); tag.position.y = 2.95; o.g.add(tag); o.g.userData.tag = tag;
        opts.onCheater?.(s.key, o.name, watch.why(s.key));
      }
    });
    onChildRemoved(roomRef, s => {
      if (s.key === opts.uid) { if (roomAlive) setTimeout(() => roomAlive && join(), 300); return; } // my entry vanished: put it back
      const o = others.get(s.key);
      if (o) { scene.remove(o.g); others.delete(s.key); hooks.onPlayers?.([...others.values()].map(x => x.name), [...others.keys()]); }
    });
    let lastSent = "", lastBeat = 0;
    netTimers.push(setInterval(() => {
      const p = player.pos, data = { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), r: +avatar.rotation.y.toFixed(2), m: moving ? 1 : 0, g: onGround ? 1 : 0, e: emote?.user ? `${emote.name}:${emote.id}${emote.keep ? ":L" : ""}` : "" };
      const key = JSON.stringify(data), now = Date.now();
      if (key === lastSent && now - lastBeat < 20000) return;
      if (now - lastBeat >= 20000) { data.t = serverNow(); lastBeat = now; }
      lastSent = key;
      update(myRoom, data).catch(() => {});
    }, 100));
    netTimers.push(setInterval(() => {
      for (const [k, o] of others) if (Date.now() - o.seen > 90000) { scene.remove(o.g); others.delete(k); }
    }, 30000));
    addEventListener("pagehide", () => { roomAlive = false; remove(myRoom); });
    addEventListener("pageshow", e => { if (e.persisted && alive) { roomAlive = true; join(); } }); // came back from the back/forward cache
  }

  // another player started or stopped an emote ("dance:3" = the 3rd emote they played; "" = none)
  function otherEmote(o, e) {
    e = typeof e === "string" ? e : "";
    if (e === o.e) return;
    o.e = e;
    if (o.emote) clearEmote(o.g);
    const parts = e.split(":"), custom = parts[0] === "m";   // "dance:3:L" = looping (admin emote picker); "m:{itemId}:3" = a player-made emote
    const name = custom ? "m:" + parts[1] : parts[0], L = custom ? parts[3] : parts[2];
    o.emote = EMOTES[name] ? { name, start: null, loop: L === "L" } : null;
    // a player-made emote ("m:{itemId}"): load it from the Marketplace first, then play it if they're still doing it
    if (!o.emote && name && name.startsWith("m:")) ensureAnim(name).then(ok => { if (ok && o.e === e) o.emote = { name, start: null, loop: L === "L" }; });
  }
  // ----- chat bubbles over heads (chat comes from ingame.js) -----
  const offChat = bus.on("chat", ({ uid, text, mine }) => {
    const g = (opts.uid ? uid === opts.uid : mine) ? avatar : others.get(uid)?.g;
    if (!g || !text) return;
    if (g.userData.bubble) { g.remove(g.userData.bubble); g.userData.bubble.material.map.dispose(); }
    const b = chatBubble(THREE, text);
    b.position.y = 3.7;
    g.add(b); g.userData.bubble = b;
    setTimeout(() => { if (g.userData.bubble === b) { g.remove(b); g.userData.bubble = null; b.material.map.dispose(); } }, 9000);
  });
  // emotes picked from the emote menu or typed as /e dance (they stop when you walk, like Roblox)
  let emoteN = 0;
  setEmotePlayer(name => {
    if (!EMOTES[name]) return;
    if (emote) clearEmote(avatar);
    emote = { name, speed: 1, loop: !!EMOTES[name].loop, start: t, user: true, id: ++emoteN };
  });

  // ----- raycast (slab test against every part) -----
  // parts the camera passes through instead of bumping into: see-through, no-collision, water, coins, checkpoints...
  const camSeeThrough = o => !o.solid || o.water || (o.tr || 0) > 0.4;
  function raycast(origin, dir, ignore) {
    let best = null;
    const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
    const d = { x: dir.x / len, y: dir.y / len, z: dir.z / len };
    for (const o of P) {
      if (o.hidden || (ignore && ignore(o))) continue;
      const h = rayHit(o, origin, d, best ? best.distance : len);
      if (h && (!best || h.distance < best.distance)) {
        const n = h.normal;
        best = { part: o, distance: h.distance, point: { x: origin.x + d.x * h.distance, y: origin.y + d.y * h.distance, z: origin.z + d.z * h.distance }, normal: { x: n[0], y: n[1], z: n[2] } };
      }
    }
    return best;
  }

  // ----- lights, particles, highlights, decals, effects (for scripts) -----
  const lights = new Map(), emitters = new Map(), effects = [];
  const MAX_LIGHTS = 8;
  function setLight(key, o, cfg) {
    let l = lights.get(key);
    if (!o || !cfg || cfg.enabled === false) { if (l) { scene.remove(l.light); lights.delete(key); } return true; }
    if (!l) {
      if (lights.size >= MAX_LIGHTS) return false;
      const light = cfg.spot ? new THREE.SpotLight() : new THREE.PointLight();
      light.decay = 1.2;
      scene.add(light);
      if (cfg.spot) scene.add(light.target);
      l = { light }; lights.set(key, l);
    }
    l.o = o;
    l.light.color.set(cfg.color || "#ffffff");
    l.light.intensity = Math.max(0, cfg.brightness ?? 1) * 6;
    l.light.distance = Math.max(0.5, cfg.range ?? 8) * 1.4;
    if (cfg.spot) l.light.angle = Math.min(Math.PI / 2, ((cfg.angle ?? 90) * D2R) / 2);
    l.face = cfg.face || null;
    return true;
  }
  // a soft round dot used for every particle
  let dotTex = null;
  function dot() {
    if (dotTex) return dotTex;
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.45, "rgba(255,255,255,.8)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return (dotTex = new THREE.CanvasTexture(c));
  }
  const seqAt = (seq, t, d) => {
    if (!seq?.length) return d;
    if (t <= seq[0][0]) return seq[0][1];
    for (let i = 0; i < seq.length - 1; i++) if (t <= seq[i + 1][0]) { const k = (t - seq[i][0]) / ((seq[i + 1][0] - seq[i][0]) || 1); return typeof seq[i][1] === "number" ? seq[i][1] + (seq[i + 1][1] - seq[i][1]) * k : [seq[i][1], seq[i + 1][1], k]; }
    return seq[seq.length - 1][1];
  };
  /** Particle emitters (ParticleEmitter, Fire, Smoke, Sparkles). cfg: rate, life [min,max], speed [min,max], spread (degrees), colors [[t,"#hex"]], sizes [[t,n]], trans [[t,n]], accel {x,y,z}, dir "Top"... */
  function setEmitter(key, o, cfg) {
    let e = emitters.get(key);
    if (!o || !cfg) { if (e) { scene.remove(e.points); emitters.delete(key); } return; }
    if (!e) {
      const MAX = 400;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
      geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
      const mat = new THREE.PointsMaterial({ size: 1, map: dot(), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true });
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      scene.add(points);
      e = { points, list: [], acc: 0, MAX };
      emitters.set(key, e);
    }
    e.o = o; e.cfg = cfg;
    e.points.material.blending = cfg.glow ? THREE.AdditiveBlending : THREE.NormalBlending;
  }
  const rnd = (r, d) => (Array.isArray(r) ? r[0] + Math.random() * ((r[1] ?? r[0]) - r[0]) : d);
  function spawnParticle(e) {
    const c = e.cfg, o = e.o;
    if (e.list.length >= e.MAX) return;
    const dirs = { Top: [0, 1, 0], Bottom: [0, -1, 0], Front: [0, 0, -1], Back: [0, 0, 1], Right: [1, 0, 0], Left: [-1, 0, 0] };
    let d = dirs[c.dir] || dirs.Top;
    if (o.cv) d = [o.R[0] * d[0] + o.R[1] * d[1] + o.R[2] * d[2], o.R[3] * d[0] + o.R[4] * d[1] + o.R[5] * d[2], o.R[6] * d[0] + o.R[7] * d[1] + o.R[8] * d[2]];
    // tilt the direction randomly inside the spread angle
    const sp = ((c.spread ?? 0) * D2R) * Math.random(), az = Math.random() * Math.PI * 2;
    const v = new THREE.Vector3(...d);
    const perp = new THREE.Vector3(1, 0, 0); if (Math.abs(v.x) > 0.9) perp.set(0, 0, 1);
    const ax = new THREE.Vector3().crossVectors(v, perp).normalize().applyAxisAngle(v, az);
    v.applyAxisAngle(ax, sp);
    const speed = rnd(c.speed, 5);
    // start somewhere inside the part
    const w = (o.maxX - o.minX) * (c.fromCenter ? 0 : 0.5), h = (o.maxY - o.minY) * (c.fromCenter ? 0 : 0.5), dd = (o.maxZ - o.minZ) * (c.fromCenter ? 0 : 0.5);
    e.list.push({ x: o.x + (Math.random() - 0.5) * w, y: o.y + (Math.random() - 0.5) * h, z: o.z + (Math.random() - 0.5) * dd, vx: v.x * speed, vy: v.y * speed, vz: v.z * speed, age: 0, life: Math.max(0.05, rnd(c.life, 2)) });
  }
  function emitBurst(key, count) { const e = emitters.get(key); if (e) for (let i = 0; i < Math.min(400, count); i++) spawnParticle(e); }
  function stepEffects(dt) {
    for (const l of lights.values()) {
      l.light.position.set(l.o.x, l.o.y, l.o.z);
      if (l.light.isSpotLight) {
        const f = { Top: [0, 1, 0], Bottom: [0, -1, 0], Front: [0, 0, -1], Back: [0, 0, 1], Right: [1, 0, 0], Left: [-1, 0, 0] }[l.face || "Front"] || [0, 0, -1];
        const d = l.o.cv ? [l.o.R[0] * f[0] + l.o.R[1] * f[1] + l.o.R[2] * f[2], l.o.R[3] * f[0] + l.o.R[4] * f[1] + l.o.R[5] * f[2], l.o.R[6] * f[0] + l.o.R[7] * f[1] + l.o.R[8] * f[2]] : f;
        l.light.target.position.set(l.o.x + d[0] * 10, l.o.y + d[1] * 10, l.o.z + d[2] * 10);
      }
    }
    const col = new THREE.Color(), col2 = new THREE.Color();
    for (const e of emitters.values()) {
      const c = e.cfg;
      if (c.enabled !== false && !e.o.hidden) { e.acc += (c.rate || 0) * dt; while (e.acc >= 1) { e.acc--; spawnParticle(e); } }
      const pos = e.points.geometry.attributes.position, cl = e.points.geometry.attributes.color;
      const ac = c.accel || { x: 0, y: 0, z: 0 }, drag = Math.exp(-(c.drag || 0) * dt);
      let n = 0, sizeSum = 0, transSum = 0;
      e.list = e.list.filter(p => (p.age += dt) < p.life);
      for (const p of e.list) {
        p.vx = (p.vx + ac.x * dt) * drag; p.vy = (p.vy + ac.y * dt) * drag; p.vz = (p.vz + ac.z * dt) * drag;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const t = p.age / p.life;
        pos.setXYZ(n, p.x, p.y, p.z);
        const cv = seqAt(c.colors, t, "#ffffff");
        if (Array.isArray(cv)) col.set(cv[0]).lerp(col2.set(cv[1]), cv[2]); else col.set(cv);
        cl.setXYZ(n, col.r, col.g, col.b);
        sizeSum += seqAt(c.sizes, t, 1); transSum += seqAt(c.trans, t, 0);
        n++;
      }
      e.points.geometry.setDrawRange(0, n);
      pos.needsUpdate = cl.needsUpdate = true;
      e.points.material.size = n ? (sizeSum / n) * 1.2 : 1;
      e.points.material.opacity = n ? Math.max(0, 1 - transSum / n) : 1;
    }
    for (let i = effects.length - 1; i >= 0; i--) {
      const f = effects[i];
      f.t += dt;
      const k = f.t / f.len;
      if (k >= 1) { scene.remove(f.mesh); effects.splice(i, 1); continue; }
      f.mesh.scale.setScalar(0.2 + k * f.r);
      f.mesh.material.opacity = 0.85 * (1 - k);
    }
  }
  function effect(kind, x, y, z, r = 4) {
    if (kind !== "explosion") return;
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: 0xff8a1f, transparent: true, depthWrite: false }));
    mesh.position.set(x, y, z);
    scene.add(mesh);
    effects.push({ mesh, t: 0, len: 0.6, r: Math.max(1, r) });
  }
  /** Highlight: a coloured outline (and see-through fill) around parts. */
  function setHighlight(key, parts, cfg) {
    for (const o of P) if (o.extras?.has("hl" + key)) { o.extras.delete("hl" + key); const old = o.mesh.getObjectByName("hl" + key); if (old) o.mesh.remove(old); }
    if (!cfg || cfg.enabled === false) return;
    for (const o of parts) {
      const build = () => {
        const g = new THREE.Group(); g.name = "hl" + key;
        if ((cfg.outlineT ?? 0) < 1) {
          const out = new THREE.Mesh(o.mesh.geometry, new THREE.MeshBasicMaterial({ color: cfg.outline || "#ffffff", side: THREE.BackSide, transparent: true, opacity: 1 - (cfg.outlineT ?? 0), depthTest: !cfg.onTop }));
          const s = 1 + 0.12 / Math.max(0.3, Math.min(o.w, o.h, o.d)); out.scale.setScalar(s); g.add(out);
        }
        if ((cfg.fillT ?? 0.5) < 1) g.add(new THREE.Mesh(o.mesh.geometry, new THREE.MeshBasicMaterial({ color: cfg.fill || "#ff0000", transparent: true, opacity: 1 - (cfg.fillT ?? 0.5), depthWrite: false, depthTest: !cfg.onTop })));
        batcher.touch(o); o.mesh.add(g);
      };
      o.extras = o.extras || new Map();
      o.extras.set("hl" + key, build);
      build();
    }
  }
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin("anonymous");
  /** Decal / Texture: a picture on one face of a part. cfg: { face, url, transparency, color, tile: [studsU, studsV] } */
  function setDecal(key, o, cfg) {
    if (o?.extras?.has("dc" + key)) { o.extras.delete("dc" + key); const old = o.mesh.getObjectByName("dc" + key); if (old) o.mesh.remove(old); }
    for (const q of P) if (q !== o && q.extras?.has("dc" + key)) { q.extras.delete("dc" + key); const old = q.mesh.getObjectByName("dc" + key); if (old) q.mesh.remove(old); }
    if (!o || !cfg?.url) return;
    const tex = loader.load(cfg.url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const build = () => {
      const f = cfg.face || "Front";
      const [w, h] = { Front: [o.w, o.h], Back: [o.w, o.h], Left: [o.d, o.h], Right: [o.d, o.h], Top: [o.w, o.d], Bottom: [o.w, o.d] }[f] || [o.w, o.h];
      const t2 = tex.clone(); t2.needsUpdate = true;
      if (cfg.tile) { t2.wrapS = t2.wrapT = THREE.RepeatWrapping; t2.repeat.set(w / Math.max(0.1, cfg.tile[0]), h / Math.max(0.1, cfg.tile[1])); }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t2, transparent: true, opacity: 1 - (cfg.transparency || 0), color: cfg.color || "#ffffff", depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.name = "dc" + key;
      const e = 0.01;
      ({
        Front: () => { m.position.z = -o.d / 2 - e; m.rotation.y = Math.PI; }, Back: () => { m.position.z = o.d / 2 + e; },
        Right: () => { m.position.x = o.w / 2 + e; m.rotation.y = Math.PI / 2; }, Left: () => { m.position.x = -o.w / 2 - e; m.rotation.y = -Math.PI / 2; },
        Top: () => { m.position.y = o.h / 2 + e; m.rotation.x = -Math.PI / 2; }, Bottom: () => { m.position.y = -o.h / 2 - e; m.rotation.x = Math.PI / 2; },
      }[f] || (() => {}))();
      batcher.touch(o); o.mesh.add(m);
    };
    o.extras = o.extras || new Map();
    o.extras.set("dc" + key, build);
    build();
  }
  // parts that a script listens to (Touched) also report touching other parts, not just the player
  function stepPartTouches() {
    if (!hooks.onPartTouch) return;
    for (const o of P) {
      if (!o.watch || o.hidden) continue;
      const now = new Set();
      for (const q of P) {
        if (q === o || q.hidden || q.t === "lowgrav") continue;
        if (o.maxX + 0.05 > q.minX && o.minX - 0.05 < q.maxX && o.maxY + 0.05 > q.minY && o.minY - 0.05 < q.maxY && o.maxZ + 0.05 > q.minZ && o.minZ - 0.05 < q.maxZ) now.add(q);
      }
      const before = o.touchSet || new Set();
      for (const q of now) if (!before.has(q)) hooks.onPartTouch(o, q, true);
      for (const q of before) if (!now.has(q)) hooks.onPartTouch(o, q, false);
      o.touchSet = now;
    }
  }

  // ----- unanchored parts -----
  // Loose parts have a velocity, fall with the Workspace's gravity (196.2 studs/s² like Roblox), slide to a stop,
  // float in water and can be pushed by scripts (ApplyImpulse, AssemblyLinearVelocity, BodyVelocity, VectorForce...).
  // They collide using the box around them.
  const PART_GRAV = 196.2;
  /** Steer a velocity toward what a mover wants (mv.vel = target velocity, mv.pos = target position), limited by its force. */
  function moverVel(v, mv, at, mass, dt) {
    let tx, ty, tz;
    if (mv.pos) {
      const k = mv.resp || 8;
      tx = (mv.pos.x - at.x) * k; ty = (mv.pos.y - at.y) * k; tz = (mv.pos.z - at.z) * k;
      const sp = Math.hypot(tx, ty, tz), max = mv.maxSpeed || 200;
      if (sp > max) { tx *= max / sp; ty *= max / sp; tz *= max / sp; }
    } else if (mv.vel) { tx = mv.vel.x; ty = mv.vel.y; tz = mv.vel.z; }
    else return;
    const step = (cur, want, f) => {
      if (!f) return cur;
      const dv = want - cur, lim = f === Infinity ? Infinity : (f / Math.max(mass, 0.01)) * dt;
      return cur + Math.max(-lim, Math.min(lim, dv));
    };
    v.x = step(v.x, tx, mv.fx); v.y = step(v.y, ty, mv.fy); v.z = step(v.z, tz, mv.fz);
  }
  const boxHit = (o, q) => o.maxX > q.minX && o.minX < q.maxX && o.maxY > q.minY && o.minY < q.maxY && o.maxZ > q.minZ && o.minZ < q.maxZ;
  function simulateLoose(dt) {
    const g = PART_GRAV * gravMul;
    for (const o of P) {
      if (!o.loose || o.weld || o.hidden) continue;
      const mv = o.mv, mass = o.mass || 1;
      const was = { x: o.x, y: o.y, z: o.z, rx: o.rx, ry: o.ry, rz: o.rz };
      if (o.rest && !mv && !o.kick) continue;
      o.kick = false;
      const sub = 2, h = dt / sub;
      for (let s = 0; s < sub; s++) {
        const v = { x: o.vx, y: o.vy, z: o.vz };
        let ay = mv?.fy && (mv.vel || mv.pos) ? 0 : -g;
        if (mv?.force) { v.x += (mv.force.x / mass) * h; v.z += (mv.force.z / mass) * h; ay += mv.force.y / mass; }
        // water pushes up
        const wet = P.find(w => w.water && !w.hidden && o.x > w.minX && o.x < w.maxX && o.z > w.minZ && o.z < w.maxZ && o.y > w.minY && o.y < w.maxY);
        if (wet) { ay += g * 1.35; v.x *= Math.exp(-h * 2); v.y *= Math.exp(-h * 3); v.z *= Math.exp(-h * 2); }
        v.y = Math.max(v.y + ay * h, -300);
        if (mv) moverVel(v, mv, o, mass, h);
        o.vx = v.x; o.vy = v.y; o.vz = v.z;
        let grounded = false;
        for (const ax of ["x", "y", "z"]) {
          const dv = o["v" + ax] * h;
          if (!dv) continue;
          o[ax] += dv; bounds(o);
          for (const q of P) {
            if (q === o || !q.solid || q.hidden || q.weldTo === o || !boxHit(o, q)) continue;
            const A = ax.toUpperCase();
            if (dv > 0) o[ax] -= o["max" + A] - q["min" + A] + 1e-4;
            else { o[ax] += q["max" + A] - o["min" + A] + 1e-4; if (ax === "y") grounded = true; }
            if (q.loose && ax !== "y") { q["v" + ax] = o["v" + ax] * 0.5; q.rest = false; q.kick = true; }
            o["v" + ax] = 0;
            bounds(o);
          }
        }
        // the player is solid to falling parts too
        if (o.vy < 0 && boxOverlaps(o) && player.pos.y + H > o.minY && player.pos.y + H - 0.6 < o.minY) { o.y = player.pos.y + H + (o.maxY - o.minY) / 2; o.vy = 0; grounded = true; bounds(o); }
        if (grounded) { const f = Math.exp(-h * 6); o.vx *= f; o.vz *= f; }
      }
      // spin (AngularVelocity / BodyAngularVelocity)
      if (mv?.spin) {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((o.rx || 0) * D2R, (o.ry || 0) * D2R, (o.rz || 0) * D2R, "YXZ"));
        const w = mv.spin, wl = Math.hypot(w.x, w.y, w.z);
        if (wl > 1e-6) {
          q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(w.x / wl, w.y / wl, w.z / wl), wl * dt));
          const e = new THREE.Euler().setFromQuaternion(q, "YXZ");
          o.rx = e.x / D2R; o.ry = e.y / D2R; o.rz = e.z / D2R;
        }
      }
      if (mv?.face) { o.rx = mv.face.x; o.ry = mv.face.y; o.rz = mv.face.z; }
      placeMesh(o);
      const moved = Math.abs(o.x - was.x) + Math.abs(o.y - was.y) + Math.abs(o.z - was.z) > 1e-4 || o.rx !== was.rx || o.ry !== was.ry || o.rz !== was.rz;
      o.rest = !moved && !mv && Math.abs(o.vx) + Math.abs(o.vy) + Math.abs(o.vz) < 0.01;
      if (moved) hooks.onPartMoved?.(o);
    }
  }

  // ----- loop -----
  const clock = new THREE.Clock();
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
  // 👑 fly: where you want to go (flyWant) and how fast you're going now (flyVel), so starting and stopping feel smooth
  const flyLook = new THREE.Vector3(), flyWant = new THREE.Vector3(), flyVel = new THREE.Vector3();
  let t = 0, alive = true;
  const speedMul = () => (opts.speedMul ? opts.speedMul() : 1);
  const canDoubleJump = () => (opts.doubleJump ? opts.doubleJump() : false);
  const conveyorPush = { "x+": [1, 0], "x-": [-1, 0], "z+": [0, 1], "z-": [0, -1] };

  function frame() {
    if (!alive) return;
    requestAnimationFrame(frame);
    const w = container.clientWidth, h = container.clientHeight;
    if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
    }
    const dt = Math.min(clock.getDelta(), 0.05) * (opts.timeScale || 1); // timeScale is only used by the automated play-tester
    t += dt;
    // (Q and E used to turn the camera here; they're left free for games to use, e.g. E to interact)
    const frozen = adminCam();   // 👑 freecam / spectating: the keys move the camera, not you
    const ix = frozen ? 0 : (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + joy.x;
    const iz = frozen ? 0 : (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - joy.y;
    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    move.set(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(right, ix);
    if (move.lengthSq() > 1) move.normalize();
    if (finished || walkMul <= 0) move.set(0, 0, 0);
    // 👑 Roblox-style fly: W goes the way the camera looks (up and down too), A/D strafe, E up, Q down
    const flyOn = hack("fly");
    if (flyOn) {
      camera.getWorldDirection(flyLook);                       // a 1-long arrow pointing where the camera looks
      flyWant.set(0, 0, 0).addScaledVector(flyLook, iz).addScaledVector(right, ix);
      if (!frozen) flyWant.y += ((keys.KeyE || keys.Space || touchJump) ? 1 : 0) - (keys.KeyQ ? 1 : 0);
      if (flyWant.lengthSq() > 1) flyWant.normalize();
      flyWant.multiplyScalar(val("flySpeed"));
    }
    let botJump = false;
    if (opts.botInput) { const b = opts.botInput(api); move.set(b.x || 0, 0, b.z || 0); botJump = !!b.jump; if (move.lengthSq() > 1) move.normalize(); }
    moving = move.lengthSq() > 0.01;
    const wantJump = (keys.Space || touchJump || botJump) && !finished && !frozen;
    boost = Math.max(0, boost - dt);
    tpCool = Math.max(0, tpCool - dt);
    const inLowGrav = P.some(o => o.t === "lowgrav" && overlaps(o));
    // terrain water: swim (sink slowly, hold jump to rise)
    const swimming = player.swimming = P.some(o => o.water && !o.hidden && overlaps(o, -0.6));
    const grav = BASE_GRAV * gravMul * (inLowGrav ? 0.3 : swimming ? 0.12 : 1) * mul("gravity");   // 👑 gravity hack
    const jumpV = BASE_JUMP * jumpMul * (inLowGrav ? 1.25 : 1) * mul("jump");                         // 👑 jump power

    // standing on a carry part that moved since the last step (a boat, a lift moved by a script): move with it,
    // up AND down, so you stay standing on it instead of falling a little every time it dips
    // (jumping off one keeps its speed while you're in the air, like real momentum, so you land back on a moving boat)
    const gc = player.ground;
    if (gc && gc.carry && carried.has(gc)) airCarry = dt > 0 && Math.hypot(gc.cdx, gc.cdz) < 60 * dt ? { x: gc.cdx / dt, z: gc.cdz / dt } : null;   // (not for a part that was teleported)   // (you were already moved, in movePart) else if (gc || swimming) airCarry = null;
    else if (airCarry) { player.pos.x += airCarry.x * dt; player.pos.z += airCarry.z * dt; }
    for (const o of carried) o.cdx = o.cdy = o.cdz = 0;
    carried.clear();
    const steps = Math.ceil(dt / (1 / 120)), hdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      const st = t - dt + hdt * (s + 1);
      for (const o of P) {
        if (o.t === "move") {
          const off = Math.sin(st * o.spd) * o.dist;
          const nx = o.base.x + (o.ax === "x" ? off : 0), ny = o.base.y + (o.ax === "y" ? off : 0), nz = o.base.z + (o.ax === "z" ? off : 0);
          o.dx = nx - o.x; o.dy = ny - o.y; o.dz = nz - o.z;
          o.x = nx; o.y = ny; o.z = nz; bounds(o);
          o.mesh.position.set(nx, ny, nz);
        }
      }
      const g0 = player.ground;
      if (g0 && g0.t === "move") { player.pos.x += g0.dx; player.pos.y += Math.max(0, g0.dy); player.pos.z += g0.dz; }
      if (g0 && g0.t === "conveyor") { const c = conveyorPush[g0.dir]; player.pos.x += c[0] * g0.spd * hdt; player.pos.z += c[1] * g0.spd * hdt; }
      const spd = BASE_SPEED * walkMul * speedMul() * (boost > 0 ? 1.7 : 1) * (swimming ? 0.75 : 1) * mul("speed");
      // a script's push (setting the HumanoidRootPart's velocity) fades out, faster on the ground
      const pk = Math.exp(-hdt * (player.grounded ? 9 : 1.2));
      player.push.x *= pk; player.push.z *= pk;
      player.vel.x = move.x * spd + player.push.x;
      player.vel.z = move.z * spd + player.push.z;
      const mv = player.mover;
      if (mv) moverVel(player.vel, mv, { x: player.pos.x, y: player.pos.y + 1, z: player.pos.z }, 8, hdt);
      if (swimming) {
        if (wantJump) player.vel.y = Math.min(player.vel.y + 60 * hdt, 6);
        player.vel.y = Math.max(player.vel.y, -5);
      }
      if (wantJump && player.grounded && jumpMul > 0) { player.vel.y = jumpV; player.grounded = false; jumpTap = false; airJumps = canDoubleJump() ? 1 : 0; }
      else if (jumpTap && !player.grounded && airJumps > 0 && !finished) { player.vel.y = jumpV * 0.92; airJumps--; jumpTap = false; }
      else if (jumpTap && !player.grounded && hack("infjump") && !frozen) { player.vel.y = jumpV; jumpTap = false; }   // 👑 infinite jump
      // 👑 fly: no gravity, glide toward flyWant. Noclip: walk through walls, hold Space to float up
      const flying = flyOn, ghost = hack("noclip");
      if (flying) { flyVel.lerp(flyWant, 1 - Math.exp(-10 * hdt)); player.vel.copy(flyVel); }
      else if (ghost && !frozen && (keys.Space || touchJump)) player.vel.y = 18;
      else if (climbing && moving) player.vel.y = 7;
      else if (!(mv && (mv.vel || mv.pos) && mv.fy)) player.vel.y = Math.min(150, Math.max(player.vel.y - grav * hdt, inLowGrav ? -12 : -70));
      climbing = false;
      if (!flying) flyVel.copy(player.vel);
      player.pos.x += player.vel.x * hdt; if (!ghost) collide("x");
      player.pos.z += player.vel.z * hdt; if (!ghost) collide("z");
      if (wallTouch && moving && !flying && hack("spider")) player.vel.y = 10;   // 👑 wall climb: walking into a wall climbs it
      wallTouch = false;
      player.pos.y += player.vel.y * hdt;
      player.grounded = false; player.ground = null;
      if (!ghost) { collide("y"); collideShapes(); }
      else if (!flying) ghostFloor();   // noclip on foot: still stand on floors and walk up ramps
      if (player.grounded) {
        airJumps = canDoubleJump() ? 1 : 0;
        const g = player.ground;
        if (g.t === "bounce") { player.vel.y = g.pw || 26; player.grounded = false; }
        if (g.t === "speed") boost = 2.5;
      }
    }
    jumpTap = false;

    simulateLoose(dt);
    stepEffects(dt);
    stepPartTouches();

    // behaviours
    const fellOut = player.pos.y < Math.min(lowest() - 60, -80);
    let dead = (fellOut && !adminVoid()) || player.pos.y < lavaY + 0.3;   // 👑 anti-void puts you back instead
    for (const o of P) {
      if (o.t === "fade") {
        if (player.ground === o && !o.fadeAt && !o.hidden) o.fadeAt = t + 0.55;
        if (o.fadeAt && !o.hidden) {
          o.mesh.material.opacity = 0.35 + 0.65 * Math.abs(Math.sin(t * 18));
          if (t > o.fadeAt) { o.hidden = true; o.mesh.visible = false; o.backAt = t + 3; }
        }
        if (o.hidden && t > o.backAt) { o.hidden = false; o.fadeAt = 0; o.mesh.visible = true; o.mesh.material.opacity = 1 - (o.tr || 0); }
      } else if (o.t === "kill") {
        if (overlaps(o, 0.06)) dead = true;
      } else if (o.t === "spin") {
        o.angle += o.spd * dt;
        o.mesh.rotation.y = o.angle;
        const rx = player.pos.x - o.x, rz = player.pos.z - o.z;
        const along = rx * Math.cos(o.angle) - rz * Math.sin(o.angle), perp = rx * Math.sin(o.angle) + rz * Math.cos(o.angle);
        if (Math.abs(along) < o.w / 2 + HW && Math.abs(perp) < o.d / 2 + HW && player.pos.y < o.maxY && player.pos.y + H > o.minY) dead = true;
      } else if (o.t === "coin") {
        o.mesh.rotation.y = t * 2.5;
        if (!o.taken && overlaps(o, 0.2)) {
          o.taken = true; o.mesh.visible = false; coins++; hooks.onCoin?.(coins, coinsTotal);
          if (settings.win === "coins" && coins === coinsTotal && !finished) { finished = true; hooks.onFinish?.(); }
        }
      } else if (o.t === "teleport") {
        if (tpCool <= 0 && player.ground === o) {
          const pads = P.filter(q => q.t === "teleport" && q.ch === o.ch);
          if (pads.length > 1) {
            const dest = pads[(pads.indexOf(o) + 1) % pads.length];
            player.pos.set(dest.x, dest.maxY + 0.01, dest.z); player.vel.set(0, 0, 0);
            tpCool = 1.2;
          }
        }
      } else if (o.t === "sign") {
        if (player.ground === o && (signCool.get(o) || 0) < t) { signCool.set(o, t + 4); hooks.onMessage?.(o.txt); }
      }
    }
    if (dead && !finished && (!hack("god") || fellOut)) die();   // 👑 god mode: kill bricks, spinners and lava can't kill you

    // touch events (for scripts)
    if (hooks.onTouch) {
      for (const o of P) {
        if (o.hidden) continue;
        const now = overlaps(o, 0.08);
        if (now && !touching.has(o)) { touching.add(o); hooks.onTouch(o, true); }
        else if (!now && touching.has(o)) { touching.delete(o); hooks.onTouch(o, false); }
      }
    }

    const g = player.ground;
    const sp = spawns()[0];
    const onSpawn = sp && player.pos.x > sp.minX && player.pos.x < sp.maxX && player.pos.z > sp.minZ && player.pos.z < sp.maxZ && Math.abs(player.pos.y - sp.maxY) < 3;
    if (!started && !finished && !onSpawn) { started = true; hooks.onStart?.(); }
    if (g && g.t === "checkpoint" && cp !== g) {
      cp = g;
      g.mesh.material.color.set("#22c55e");
      const cps = P.filter(o => o.t === "checkpoint");
      hooks.onCheckpoint?.(cps.indexOf(g) + 1, cps.length);
    }
    if (g && g.t === "finish" && started && !finished && settings.win === "finish") { finished = true; hooks.onFinish?.(); }

    // avatar
    avatar.position.copy(player.pos);
    if ((sl.active || aimMode) && !firstPerson()) avatar.rotation.y = yaw + Math.PI; // shift lock / aim mode: always face where the camera looks
    else if (moving || faceAt) {
      // walking: turn toward where you're going. Standing still, a game can turn you toward something (api.faceToward)
      const want = moving ? Math.atan2(move.x, move.z) : Math.atan2(faceAt.x - player.pos.x, faceAt.z - player.pos.z);
      let diff = want - avatar.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      avatar.rotation.y += diff * (1 - Math.exp(-dt * 14));
      if (moving) faceAt = null;
    }
    onGround = player.grounded || !!g;
    animateAvatar(avatar, t, moving, onGround, dt);
    if (emote) {
      const et = (t - emote.start) * emote.speed;
      const e = EMOTES[emote.name];
      if (!e || (!emote.loop && et > e.len) || (moving && !emote.keep && (!emote.loop || emote.user) && et > 0.3)) { clearEmote(avatar); emote = null; }
      else poseEmote(avatar, emote.name, e.loop || emote.loop ? et % e.len : et);
    }
    for (const o of others.values()) {
      o.g.position.lerp(o.target, 1 - Math.exp(-dt * 12));
      const diff = o.r - o.g.rotation.y;
      o.g.rotation.y += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-dt * 10));
      animateAvatar(o.g, t, !!o.m, o.gr !== 0, dt);
      if (o.emote) {
        if (o.emote.start == null) o.emote.start = t;
        const e = EMOTES[o.emote.name], et = t - o.emote.start;
        const lp = e && (e.loop || o.emote.loop);
        if (!e || (!lp && et > e.len)) { clearEmote(o.g); o.emote = null; }
        else poseEmote(o.g, o.emote.name, lp ? et % e.len : et);
      }
    }
    lavaTex.offset.x = t * 0.01; lavaTex.offset.y = t * 0.006;
    lava.position.y = lavaY;

    hooks.onFrame?.(dt, api);

    // camera
    if (camFov !== camera.fov) { camera.fov = camFov; camera.updateProjectionMatrix(); }
    const subj = camSubject && P.includes(camSubject) ? camSubject : null;
    const tx = subj ? subj.x : player.pos.x, ty = subj ? subj.y + 1 : player.pos.y + (aimMode ? 1.75 : 1.8), tz = subj ? subj.z : player.pos.z;   // aim mode: the crosshair starts at chest height, straight ahead
    const fp = firstPerson() && !subj && !camOverride;
    avatar.visible = !fp;
    if (camOverride) {
      // a script set Camera.CameraType = Scriptable and moves Camera.CFrame itself
      const m = camOverride.m;
      camera.position.set(camOverride.x, camOverride.y, camOverride.z);
      camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1));
    } else if (fp) {
      const ey = player.pos.y + 2.1;
      camera.position.set(tx, ey, tz);
      camera.lookAt(tx - Math.sin(yaw) * Math.cos(pitch), ey - Math.sin(pitch), tz - Math.cos(yaw) * Math.cos(pitch));
      avatar.rotation.y = yaw + Math.PI;
    } else {
      // shift lock slides the camera (and the point it looks at) to the right, over your shoulder
      slOff += ((sl.active || aimMode ? 1 : 0) - slOff) * (1 - Math.exp(-dt * 12));
      const sx = Math.cos(yaw) * 1.7 * slOff, sz = -Math.sin(yaw) * 1.7 * slOff;
      // camera collision, like Roblox: shoot a ray from your head back toward where the camera wants to be.
      // If it hits the floor (you're looking up) or a wall, the camera sits just in front of it instead of inside it.
      const cx = Math.sin(yaw) * Math.cos(pitch), cy = Math.sin(pitch), cz = Math.cos(yaw) * Math.cos(pitch);
      const want = aimMode ? Math.min(dist, 9) : dist;   // aim mode keeps the camera close behind your shoulder
      const hit = raycast({ x: tx + sx, y: ty, z: tz + sz }, { x: cx * want, y: cy * want, z: cz * want }, camSeeThrough);
      const camDist = hit ? Math.max(0.3, hit.distance - 0.35) : want;
      camera.position.set(tx + sx + cx * camDist, ty + cy * camDist, tz + sz + cz * camDist);
      camera.lookAt(tx + sx, ty, tz + sz);
      avatar.visible = camDist > 2.2;   // camera squeezed right up to you (e.g. looking up from the floor): hide your body so it doesn't block the view, like Roblox
      // (third person without shift lock gives the mouse back — unless the game wants it locked, e.g. aim mode.
      //  This used to free it every frame even then, so Zombie Apocalypse's mouse lock never stuck.)
      if (!sl.active && !aimMode && !mouse.lockCenter && document.pointerLockElement === canvas) document.exitPointerLock?.();
    }
    if (sl.active || fp || aimMode) mouse.x = canvas.clientWidth / 2, mouse.y = canvas.clientHeight / 2;
    batcher.step();
    perf.update();     // shadows follow you, far things get simpler, settings apply (perf.js)
    adminFrame(dt);   // 👑 ESP, tracers, freecam, spectate, FOV, fullbright... (admin.js)
    if (GHOST) avatar.visible = false;   // 👻 the owner spectating (firebase.js): you're not really here, so your body isn't either
    renderer.render(scene, camera);
  }

  const api = {
    THREE, scene, player, respawn, reset, raycast, renderer, perf,
    /** How many parts are merged (for testing): { batches, parts, waiting } */
    get batchStats() { return batcher.stats; },
    get parts() { return P; },
    get finished() { return finished; },
    get checkpoint() { return cp; },
    get coins() { return coins; }, coinsTotal,
    get checkpoints() { return P.filter(o => o.t === "checkpoint").length; },
    addPart, updatePart, removePart, movePart, camera, canvas, mouse,
    get yaw() { return yaw; },
    set yaw(v) { if (isFinite(v)) yaw = v; },
    get facing() { return avatar.rotation.y; },
    /** Other players in the room: [{ uid, name, x, y, z, r }] (where they're drawn right now). */
    get otherPlayers() { return [...others.entries()].map(([uid, o]) => ({ uid, name: o.name, x: o.g.position.x, y: o.g.position.y, z: o.g.position.z, r: o.g.rotation.y })); },
    /** Scripts push parts: add to an unanchored part's velocity. */
    impulse(o, x, y, z) { if (!o.loose) return; batcher.touch(o); o.vx += x; o.vy += y; o.vz += z; o.rest = false; o.kick = true; },
    setPartVelocity(o, x, y, z) { batcher.touch(o); o.vx = x; o.vy = y; o.vz = z; o.rest = false; o.kick = true; },
    /** Body movers on a part: { vel, pos, fx, fy, fz, force, spin, face, resp, maxSpeed } (or null). */
    setMover(o, mv) { batcher.touch(o); o.mv = mv; o.rest = false; },
    /** A push on the player (Roblox units: setting HumanoidRootPart velocity). */
    pushPlayer(x, y, z) { player.push.x = x * 0.625; player.push.z = z * 0.625; if (y) { player.vel.y = y * 0.3; player.grounded = false; } },
    setPlayerMover(mv) { player.mover = mv; },
    get playerVelocity() { return { x: player.vel.x / 0.625, y: player.vel.y / 0.3, z: player.vel.z / 0.625 }; },
    /** Script camera: { x, y, z, m: [9 rotation numbers] } or null to give the camera back. */
    setCameraOverride(c) { camOverride = c; if (c && document.pointerLockElement === canvas && !sl.active) document.exitPointerLock?.(); },
    setFov(f) { camFov = Math.max(1, Math.min(120, Number(f) || 70)); },
    setCameraSubject(o) { camSubject = o || null; },
    /** Aim mode for shooters: locked mouse turns the camera, over-the-shoulder camera, you face where you aim. */
    setAimMode(on) { if (on && !aimMode) pitch = 0.03; aimMode = !!on; mouse.lockCenter = !!on;   // (level the camera so the crosshair points ahead, not at the ground)
      if (!on && document.pointerLockElement === canvas && !firstPerson() && !sl.active) document.exitPointerLock?.(); },
    get aimMode() { return aimMode; },
    setMouseLock(on) { mouse.lockCenter = !!on; if (!on && document.pointerLockElement === canvas && !firstPerson() && !sl.active) document.exitPointerLock?.(); },
    setCursor(c) { canvas.style.cursor = c || ""; },
    /** Turn your character to face a spot (until you walk), e.g. the crank you're turning. */
    faceToward(x, z) { faceAt = { x: +x || 0, z: +z || 0 }; },
    playEmote(name, speed = 1, loop = false) { if (!EMOTES[name]) return false; if (emote) clearEmote(avatar); emote = { name, speed: speed || 1, loop: !!loop, start: t }; return true; },
    stopEmote() { if (emote) clearEmote(avatar); emote = null; },
    get swimming() { return player.swimming; },
    setLight, setEmitter, emitBurst, setHighlight, setDecal, effect,
    watchTouch(o, on) { o.watch = !!on; if (!on) o.touchSet = null; },
    kill() { if (!finished) die(); },
    teleport(x, y, z) { player.pos.set(x, y, z); player.vel.set(0, 0, 0); player.ground = null; airCarry = null; },
    setHumanoid({ walk, jump } = {}) { if (walk != null) walkMul = Math.max(0, walk) / 16; if (jump != null) jumpMul = Math.max(0, jump) / 50; },
    setGravity(g) { gravMul = Math.max(0, g) / 196.2; },
    setLighting,
    setLava(y) { lavaY = y; lava.visible = Number.isFinite(y); },
    get lavaY() { return lavaY; },
    finish() { if (!finished) { finished = true; hooks.onFinish?.(); } },
    setCameraMode(m) { if (CAMERA_MODES[m]) { camMode = m; if (m === "first") { pitch = 0; } else if (m === "third" && dist < 4) dist = 13; } },
    get cameraMode() { return camMode; },
    get firstPerson() { return firstPerson(); },
    get shiftLock() { return sl.active; },
    /** Scripts: StarterPlayer.EnableMouseLockOption = false turns shift lock off. */
    setShiftLockAllowed(v) { sl.setAllowed(v); },
    setAvatar(a) { scene.remove(avatar); avatar = buildAvatar(THREE, a); scene.add(avatar); currentLook = a; if (myRoom) update(myRoom, { a: fixA(a) }).catch(() => {}); },
    /** Your own 3D character (a THREE.Group; userData has armL/armR/legL/legR pivots). Games can hang tools on it. */
    get avatar() { return avatar; },
    /** Another player's 3D character by uid (or null). */
    avatarOf(uid) { return others.get(uid)?.g || null; },
    destroy() {
      alive = false;
      sl.destroy();
      offChat(); setEmotePlayer(null);
      container.removeEventListener("pointermove", trackMouse);
      removeEventListener("keydown", onKey); removeEventListener("keydown", zoomKeys); removeEventListener("keyup", onKey); removeEventListener("blur", onBlur);
      if (document.pointerLockElement === canvas) document.exitPointerLock?.();
      netTimers.forEach(clearInterval); roomAlive = false; netOffs.forEach(f => { try { typeof f === "function" && f(); } catch {} });
      if (myRoom) remove(myRoom).catch(() => {});
      perf.dispose();
      renderer.dispose();
      container.querySelectorAll(".world-canvas,.world-touch").forEach(e => e.remove());
    },
  };
  frame();
  window.__bhWorld = api;   // (🧊 Export to Blockbench finds the world here: js/bbexport.js)
  return api;
}

// Shared pieces for Blockhaven's top-down 2D games (Brainrot Heist, Pet Haven):
// a canvas that follows the player, keyboard + on-screen joystick movement, a tap/E "use" button,
// Blockhaven avatars with name tags, and a simple online room where every player writes only their own entry
// (rooms/{game}/{uid}, which the database rules already allow) and reads everyone else's.
import { db, ref, set, update, remove, onValue, onDisconnect, onChildAdded, onChildChanged, onChildRemoved } from "./firebase.js";
import { roomName } from "./servers.js";
import { drawAvatar, fixA } from "./avatar.js";

// ---------- server time (so every player's clock agrees) ----------
let offset = 0;
onValue(ref(db, ".info/serverTimeOffset"), s => { offset = s.val() || 0; }, () => {});
export const serverNow = () => Date.now() + offset;

// ---------- view ----------
/** A full-size canvas with a camera. cam.x/cam.y is the world point in the middle of the screen. */
export function createView(canvas) {
  const ctx = canvas.getContext("2d");
  const v = { canvas, ctx, W: 0, H: 0, dpr: 1, cam: { x: 0, y: 0, zoom: 1 } };
  v.resize = () => {
    v.dpr = Math.min(devicePixelRatio || 1, 2);
    v.W = canvas.clientWidth; v.H = canvas.clientHeight;
    canvas.width = Math.round(v.W * v.dpr); canvas.height = Math.round(v.H * v.dpr);
    // zoom out a bit on small screens so you can see around you
    v.cam.zoom = Math.max(0.55, Math.min(1.2, Math.min(v.W, v.H) / 620));
  };
  /** Start drawing in world coordinates. */
  v.begin = () => {
    const z = v.cam.zoom;
    ctx.setTransform(v.dpr * z, 0, 0, v.dpr * z, v.dpr * (v.W / 2 - v.cam.x * z), v.dpr * (v.H / 2 - v.cam.y * z));
  };
  /** Back to screen pixels (for things that stay put, like a HUD). */
  v.screen = () => ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  v.toWorld = (sx, sy) => ({ x: (sx - v.W / 2) / v.cam.zoom + v.cam.x, y: (sy - v.H / 2) / v.cam.zoom + v.cam.y });
  v.follow = (x, y, dt, bounds) => {
    const k = 1 - Math.exp(-dt * 8);
    v.cam.x += (x - v.cam.x) * k; v.cam.y += (y - v.cam.y) * k;
    if (bounds) {
      const hw = v.W / 2 / v.cam.zoom, hh = v.H / 2 / v.cam.zoom;
      v.cam.x = bounds.w < hw * 2 ? bounds.w / 2 : Math.max(hw, Math.min(bounds.w - hw, v.cam.x));
      v.cam.y = bounds.h < hh * 2 ? bounds.h / 2 : Math.max(hh, Math.min(bounds.h - hh, v.cam.y));
    }
  };
  addEventListener("resize", v.resize);
  v.resize();
  return v;
}

// ---------- input ----------
/**
 * WASD / arrow keys and an on-screen joystick on touch screens. move() gives a direction of length 0..1.
 * keyPressed(code) is true once per press (for E, F, Space...).
 */
export function createInput(stage) {
  const keys = new Set(), pressed = new Set();
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
  addEventListener("keydown", e => {
    if (typing(e)) return;
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) e.preventDefault();
  });
  addEventListener("keyup", e => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  // joystick: drag anywhere on the left half of the screen
  const touch = matchMedia("(pointer: coarse)").matches;
  if (touch) document.body.classList.add("touch");
  const joy = document.createElement("div");
  joy.className = "td-joy";
  joy.innerHTML = `<i></i>`;
  stage.appendChild(joy);
  const knob = joy.firstChild;
  const j = { x: 0, y: 0, id: null };
  const moveJoy = e => {
    const r = joy.getBoundingClientRect(), R = r.width / 2;
    let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
    const m = Math.hypot(dx, dy), max = R - 14;
    if (m > max) { dx *= max / m; dy *= max / m; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    j.x = m < max * 0.15 ? 0 : dx / max; j.y = m < max * 0.15 ? 0 : dy / max;
  };
  joy.addEventListener("pointerdown", e => { e.preventDefault(); j.id = e.pointerId; joy.setPointerCapture(e.pointerId); moveJoy(e); });
  joy.addEventListener("pointermove", e => { if (e.pointerId === j.id) moveJoy(e); });
  const end = e => { if (e.pointerId !== j.id) return; j.id = null; j.x = j.y = 0; knob.style.transform = ""; };
  joy.addEventListener("pointerup", end); joy.addEventListener("pointercancel", end); joy.addEventListener("lostpointercapture", end);
  return {
    keys, touch,
    down: c => keys.has(c),
    keyPressed(c) { if (pressed.has(c)) { pressed.delete(c); return true; } return false; },
    endFrame() { pressed.clear(); },
    move() {
      let x = 0, y = 0;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) x--;
      if (keys.has("KeyD") || keys.has("ArrowRight")) x++;
      if (keys.has("KeyW") || keys.has("ArrowUp")) y--;
      if (keys.has("KeyS") || keys.has("ArrowDown")) y++;
      if (!x && !y) { x = j.x; y = j.y; }
      const m = Math.hypot(x, y);
      return m > 1 ? { x: x / m, y: y / m } : { x, y };
    },
  };
}

// ---------- drawing ----------
/** A Blockhaven avatar standing at (x, y) (its feet), h tall, with a name tag. */
export function drawPerson(ctx, avatar, x, y, h, name, opts = {}) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.22)";
  ctx.beginPath(); ctx.ellipse(x, y, h * 0.28, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  if (opts.flash) ctx.globalAlpha = 0.5 + 0.5 * Math.sin(performance.now() / 50);
  drawAvatar(ctx, fixA(avatar), x, y, h, { swing: opts.moving ? Math.sin(performance.now() / 90) : 0 });
  ctx.globalAlpha = 1;
  if (name) label(ctx, name, x, y - h * 1.08, opts.nameColor || "#fff", 13);
  ctx.restore();
}
/** Outlined text centred at (x, y). */
export function label(ctx, text, x, y, color = "#fff", size = 14, weight = 900) {
  ctx.font = `${weight} ${size}px Nunito, "Trebuchet MS", sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = Math.max(3, size / 4); ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.lineJoin = "round";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
/** Floating "+$10" style numbers. */
export function createPops() {
  const list = [];
  return {
    add(x, y, text, color = "#86efac") { list.push({ x, y, text, color, age: 0 }); if (list.length > 40) list.shift(); },
    step(dt) { for (let i = list.length - 1; i >= 0; i--) { const p = list[i]; p.age += dt; p.y -= 30 * dt; if (p.age > 1.2) list.splice(i, 1); } },
    draw(ctx) { for (const p of list) { ctx.globalAlpha = Math.max(0, 1 - p.age / 1.2); label(ctx, p.text, p.x, p.y, p.color, 16); } ctx.globalAlpha = 1; },
  };
}

// ---------- online room ----------
/**
 * Join rooms/{game}. Each player writes only rooms/{game}/{their uid}; everyone reads the whole room.
 * Returns { others: Map(uid -> { d: latest data, x, y: smoothed position }), send(patch), sendNow(patch), leave() }.
 * Entries older than `staleMs` (closed tabs that didn't clean up) are ignored.
 */
export function joinRoom(game, uid, first, { staleMs = 45000, onChange } = {}) {
  game = roomName(game);   // private servers get their own room (see servers.js)
  const roomRef = ref(db, `rooms/${game}`), myRef = ref(db, `rooms/${game}/${uid}`);
  const others = new Map();
  let pending = {}, timer = 0, alive = true;
  // `full` is everything we've ever sent. If the Wi-Fi drops, Firebase deletes our entry (onDisconnect);
  // when we're back we write the whole thing again, otherwise only the next small patch would be saved
  // and everyone else would see a half-empty player (no name, no plot...).
  const full = { ...first };
  const join = () => {
    if (!alive) return;
    onDisconnect(myRef).remove().catch(() => {});
    set(myRef, { ...full, t: serverNow() }).catch(() => {});
  };
  join();
  let wasOn = true;
  const put = (k, d) => {
    if (k === uid || !d || typeof d !== "object") return;
    let o = others.get(k);
    if (!o) { o = { d, x: +d.x || 0, y: +d.y || 0 }; others.set(k, o); }
    o.d = d;
    onChange?.(k, d);
  };
  const offs = [
    onChildAdded(roomRef, s => put(s.key, s.val()), () => {}),
    onChildChanged(roomRef, s => put(s.key, s.val()), () => {}),
    onChildRemoved(roomRef, s => { if (s.key === uid) { setTimeout(join, 300); return; } others.delete(s.key); onChange?.(s.key, null); }, () => {}),
    onValue(ref(db, ".info/connected"), s => { const on = s.val() === true; if (on && !wasOn) join(); wasOn = on; }, () => {}),
  ];
  const flush = () => {
    timer = 0;
    if (!alive || !Object.keys(pending).length) return;
    const p = { ...pending, t: serverNow() };
    pending = {};
    update(myRef, p).catch(() => {});
  };
  // keep our entry fresh so others know we're still here
  const beat = setInterval(() => { if (alive) update(myRef, { t: serverNow() }).catch(() => {}); }, 15000);
  return {
    others,
    live: o => serverNow() - (o.d.t || 0) < staleMs,
    /** Queue changes (sent at most ~8 times a second). */
    send(patch) { Object.assign(full, patch); Object.assign(pending, patch); if (!timer) timer = setTimeout(flush, 120); },
    sendNow(patch) { Object.assign(full, patch); Object.assign(pending, patch); clearTimeout(timer); flush(); },
    /** Move everyone's drawn position smoothly toward where they really are. */
    smooth(dt) { const k = 1 - Math.exp(-dt * 10); for (const o of others.values()) { o.x += ((+o.d.x || 0) - o.x) * k; o.y += ((+o.d.y || 0) - o.y) * k; } },
    leave() { alive = false; clearInterval(beat); offs.forEach(f => f()); remove(myRef).catch(() => {}); },
  };
}

// ---------- numbers ----------
const SUFFIX = ["", "K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];
export function short(n) {
  n = Number(n) || 0;
  if (!Number.isFinite(n)) return n > 0 ? "∞" : "-∞";
  if (Math.abs(n) >= 1e36) return n.toExponential(2).replace("e+", "e");   // (past "Dc": show it like 1.23e40)
  if (Math.abs(n) < 1000) return String(Math.floor(n));
  let i = 0;
  while (Math.abs(n) >= 1000 && i < SUFFIX.length - 1) { n /= 1000; i++; }
  if (Math.abs(n) >= 999.5 && i < SUFFIX.length - 1) { n /= 1000; i++; } // 999,999 shows as 1M, not 1000K
  return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)).replace(/\.0+$/, "") + SUFFIX[i];
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const dist = (a, b, c, d) => Math.hypot(a - c, b - d);

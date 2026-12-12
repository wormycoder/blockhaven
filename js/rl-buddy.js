// 🤖 The learning buddy: a player that learns each game by trying it, and shares what it learns with everyone.
//
// What you'll see in a 3D game: a character with a name tag walking around by itself. It isn't scripted and there's no
// chat AI. It's a small neural network (rl-brain.js) that is rewarded for reaching the game's goal (rl-env.js): the
// finish, else the next checkpoint, else coins, else climbing. It has a real body (gravity, jumping, can't walk through
// blocks, dies on kill bricks / lava / falling) and plays by the same rules as you.
//
// Two copies of the buddy run at once:
//   - PRACTICE: invisible and fast. It plays the game's blocks over and over in the background (a few milliseconds
//     of every frame) and learns from it. This is where the learning happens.
//   - THE ONE YOU SEE: walks in real time using whatever the brain knows right now, so you watch it get better.
// The brain is shared: every ~45 s your lessons are added to the game's shared brain and you get everyone else's
// (rl-shared.js). It only works in the games built on the shared 3D engine (see README, "Learning buddy").
//
// 🧠 Click the 🤖 button to watch: it shows what the buddy sees (and draws its "eyes" in the world), how likely each
// action is, and what it's "thinking". None of that is worked out while the panel is closed, so it costs nothing.
import { esc, toast } from "./ui.js";
import { Brain } from "./rl-brain.js";
import { BuddyEnv, OBS, ACTIONS, ACTION_NAMES, DEC_SECONDS } from "./rl-env.js";
import { pullShared, pushShared, startingWeights } from "./rl-shared.js";

const SYNC_MS = 45_000, BATCH = 128;
const PRACTICE_MS = { off: 0, light: 1.5, fast: 5 };
const blank = () => ({ on: true, name: "Buddy", practice: "fast" });
let me = null, S = blank(), game = { id: "game", title: "" }, btn = null, panel = null, open = false;
const key = () => `bh-buddy-${me || "guest"}`;
function load() { try { S = { ...blank(), ...(JSON.parse(localStorage.getItem(key())) || {}) }; } catch { S = blank(); } }
function save() { try { localStorage.setItem(key(), JSON.stringify(S)); } catch {} }
const nm = () => (S.name || "Buddy").slice(0, 16);

// ---------------- the brain and its practice ----------------
let brain = null, base = null, sinceSync = 0, shared = { steps: 0, ok: null }, syncing = false;
const stats = { steps: 0, episodes: 0, tries: [], avgR: 0, lastTrain: null };
let epGoals = 0;   // goals reached in the current try (a finish, a checkpoint, a coin or a step up)
let tEnv = null, B = null, tObs = null, tr = 0;
const newBatch = () => ({ obs: [], acts: [], rews: [], dones: [], lastObs: null });

function startBrain() {
  brain = new Brain(OBS, ACTIONS, 1); brain.w.set(startingWeights(game.id)); base = Float32Array.from(brain.w);
  pullShared(game.id, brain.w.length).then(s => { shared.steps = s.steps; shared.ok = true; if (s.w) { brain.w.set(s.w); base = Float32Array.from(s.w); } }).catch(() => { shared.ok = false; });
}
async function sync() {
  if (syncing || !brain || sinceSync < 400 || !me) return;
  syncing = true;
  try {
    const r = await pushShared(game.id, me, brain.w, base, sinceSync);
    for (let i = 0; i < base.length; i++) brain.w[i] += r.g[i] - base[i];   // what everyone else taught the shared brain since last time
    base = Float32Array.from(r.w); shared.steps = r.steps; shared.ok = true; sinceSync = 0;
  }
  catch (e) { shared.ok = false; }
  syncing = false;
}
function practiceStep() {
  const { pi } = brain.forward(tObs), a = brain.sample(pi), x = Float32Array.from(tObs);
  const r = tEnv.step(a);
  B.obs.push(x); B.acts.push(a); B.rews.push(r.reward); B.dones.push(r.done);
  stats.steps++; sinceSync++; tr += r.reward;
  if (r.event && r.event !== "died" && r.event !== "timeout") epGoals++;
  if (r.done) { stats.episodes++; stats.tries.push(epGoals); epGoals = 0; if (stats.tries.length > 100) stats.tries.shift(); stats.avgR = stats.avgR * 0.9 + tr * 0.1; tr = 0; }
  tObs = tEnv.observe(tObs);
  if (B.acts.length >= BATCH) { B.lastObs = Float32Array.from(tObs); stats.lastTrain = brain.train(B); B = newBatch(); }
}

// ---------------- in the 3D world ----------------
let world = null, pEnv = null, pObs = new Float32Array(OBS), av = null, tag = null, bubble = null, bubbleT = 0, loop = 0, lastT = 0;
let animate = null, attaching = false, acc = 0, hold = 0, prev = null, cur = null, lastSay = 0, lastRefresh = 0, thought = null, rays = null, lastAct = 0, lastPi = new Float32Array(ACTIONS), lastV = 0, probe = null, lastPanel = 0, animT = 0;
const lookDefault = { head: "#f2c094", arms: "#f2c094", torso: "#22c55e", legs: "#1f2937" };

const worldAdapter = (w, real) => ({
  parts: () => (w.parts || []).filter(p => p && !p.gone),
  lavaY: real ? () => (Number.isFinite(w.lavaY) ? w.lavaY : -Infinity) : () => -Infinity,   // (practice has no rising lava of its own)
});
async function attach() {
  const w = window.__bhWorld;
  if (!w || w === world || attaching) return;
  attaching = true; detach(); world = w;
  const { buildAvatar, nameTag, animateAvatar } = await import("./avatar3d.js");
  attaching = false; animate = animateAvatar;
  if (world !== w) return;
  tEnv = new BuddyEnv(worldAdapter(w, false)); pEnv = new BuddyEnv(worldAdapter(w, true));
  B = newBatch(); tObs = tEnv.observe();
  av = buildAvatar(w.THREE, lookDefault, {}); av.position.set(pEnv.x, pEnv.y, pEnv.z);
  tag = nameTag(w.THREE, `🤖 ${nm()}`, "#c4b5fd", 2.9); tag.position.y = 3.0; av.add(tag);
  av.visible = !!S.on; w.scene.add(av); prev = cur = { x: pEnv.x, y: pEnv.y, z: pEnv.z, yaw: pEnv.yaw };
}
function detach() {
  if (av) av.parent?.remove(av);
  clearRays(); av = tag = bubble = null; world = null; pEnv = tEnv = null;
}
function say(text) {
  if (!av || !world || performance.now() - lastSay < 4000) return;
  lastSay = performance.now();
  import("./avatar3d.js").then(({ chatBubble }) => {
    if (!av) return;
    if (bubble) { av.remove(bubble); bubble.material.map.dispose(); }
    bubble = chatBubble(world.THREE, text); bubble.position.y = 4.4; av.add(bubble); bubbleT = 3;
  });
}
const LINES = { died: ["Ouch!", "Oops!", "Not like that…"], finish: ["I made it!", "Finished!"], checkpoint: ["Checkpoint!"], coin: ["Got one!"] };
const pick = a => a[Math.floor(Math.random() * a.length)];

function frame(now) {
  loop = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000 || 0.016); lastT = now;
  if (window.__bhWorld !== world) { attach(); return; }
  if (!world || !pEnv || !av) return;
  if (!S.on) { av.visible = false; return; }
  av.visible = true;
  if (now - lastRefresh > 2000) { lastRefresh = now; tEnv.refresh(); pEnv.refresh(); }
  // 1. practice (hidden, fast)
  const ms = PRACTICE_MS[S.practice] || 0;
  if (ms && brain) { const t0 = performance.now(); do { for (let i = 0; i < 20; i++) practiceStep(); } while (performance.now() - t0 < ms); }
  // 2. the buddy you see: one decision every 0.1 s, using the brain as it is now
  if (hold > 0) hold -= dt; else {
    acc += dt;
    while (acc >= DEC_SECONDS) {
      acc -= DEC_SECONDS;
      prev = { x: pEnv.x, y: pEnv.y, z: pEnv.z, yaw: pEnv.yaw };
      if (open) { probe = { ground: [], walls: [], hazard: null }; pEnv.observe(pObs, probe); } else pEnv.observe(pObs);
      const f = brain.forward(pObs); const a = brain.sample(f.pi);
      if (open) { lastPi = Float32Array.from(f.pi); lastV = f.v; lastAct = a; }
      const r = pEnv.step(a);
      cur = { x: pEnv.x, y: pEnv.y, z: pEnv.z, yaw: pEnv.yaw };
      if (r.event && LINES[r.event]) say(pick(LINES[r.event]));
      if (r.event === "died" || r.event === "finish") { hold = 1.2; prev = cur; acc = 0; break; }
    }
  }
  // 3. draw it (smoothly between decisions)
  const k = Math.min(1, acc / DEC_SECONDS);
  if (prev && cur) {
    av.position.set(prev.x + (cur.x - prev.x) * k, prev.y + (cur.y - prev.y) * k, prev.z + (cur.z - prev.z) * k);
    const dy = Math.atan2(Math.sin(cur.yaw - av.rotation.y), Math.cos(cur.yaw - av.rotation.y)); av.rotation.y += dy * Math.min(1, dt * 12);
  }
  animT += dt;
  animate?.(av, animT, hold <= 0, pEnv.grounded, dt);
  if (bubble && (bubbleT -= dt) <= 0) { av.remove(bubble); bubble.material.map.dispose(); bubble = null; }
  // 4. only while the panel is open: the eyes in the world, and the numbers
  if (open) { drawRays(); if (now - lastPanel > 125) { lastPanel = now; drawPanelLive(); } }
}

// ---------------- what it sees, drawn in the world (only while the panel is open) ----------------
function clearRays() { if (rays) { rays.parent?.remove(rays); rays.geometry.dispose(); rays.material.dispose(); rays = null; } }
function drawRays() {
  if (!probe || !world || !pEnv) return;
  const T = world.THREE, segs = [], col = [];
  const line = (a, b, c) => { segs.push(a[0], a[1], a[2], b[0], b[1], b[2]); col.push(c[0], c[1], c[2], c[0], c[1], c[2]); };
  const ex = pEnv.x, ey = pEnv.y + 1.4, ez = pEnv.z;
  for (const g of probe.ground) { const c = g.y === null ? [1, .2, .2] : g.v > -0.25 ? [.3, 1, .4] : [1, .85, .2]; line([g.x, (g.y ?? pEnv.y - 6) + 0.05, g.z], [g.x, (g.y ?? pEnv.y - 6) + 1.4, g.z], c); }
  for (const w of probe.walls) { const c = w.d < 2 ? [1, .3, .3] : w.d < 4 ? [1, .85, .2] : [.4, .7, 1]; line([ex, ey - 0.2, ez], [ex + w.dx * w.d, ey - 0.2, ez + w.dz * w.d], c); }
  const t = pEnv.target; if (t) line([ex, ey + 0.4, ez], [(t.minX + t.maxX) / 2, (t.minY + t.maxY) / 2, (t.minZ + t.maxZ) / 2], [.4, 1, 1]);
  if (probe.hazard) line([ex, ey, ez], [probe.hazard.x, ey, probe.hazard.z], [1, 0, .2]);
  if (!rays || rays.userData.n < segs.length / 3) {
    clearRays();
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(new Float32Array(40 * 6), 3)); geo.setAttribute("color", new T.BufferAttribute(new Float32Array(40 * 6), 3));
    rays = new T.LineSegments(geo, new T.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true })); rays.renderOrder = 30; rays.frustumCulled = false; rays.userData.n = 40 * 2; world.scene.add(rays);
  }
  const P = rays.geometry.attributes.position, C = rays.geometry.attributes.color; P.array.fill(0); C.array.fill(0);
  P.array.set(segs); C.array.set(col); P.needsUpdate = C.needsUpdate = true; rays.geometry.setDrawRange(0, segs.length / 3);
}

// ---------------- the panel ----------------
const OBS_NAMES = ["target ahead", "target right", "target far", "target above", "falling speed", "on ground", "above lava",
  ...["near", "far"].flatMap(d => ["far left", "left", "ahead", "right", "far right"].map(s => `floor ${s}, ${d}`)),
  ...["far left", "left", "ahead", "right", "far right"].map(s => `wall ${s}`), "danger ahead", "danger right", "danger close"];
function think() {
  const o = pObs, t = pEnv?.target, bits = [];
  if (t) { const d = Math.round(o[2] * 40), kind = t.t === "finish" ? "the finish" : t.t === "checkpoint" ? "the next checkpoint" : "a coin"; bits.push(`I'm heading for ${kind}, about ${d} studs away${o[3] > 0.2 ? " and up" : o[3] < -0.2 ? " and down" : ""}.`); }
  else bits.push("There's nothing to aim for, so I'll try to get higher.");
  if (o[5] === 0 && o[4] > 0.1) bits.push("I'm in the air going up."); else if (o[5] === 0) bits.push("I'm falling.");
  if (o[9] <= -1 || o[14] <= -1) bits.push("There's a gap in front of me.");
  if (o[19] < 0.4) bits.push("A wall is right ahead.");
  if (o[24] > 0.4) bits.push("Danger is close!");
  const p = lastPi[lastAct] || 0; bits.push(`I'm ${Math.round(p * 100)}% sure about "${ACTION_NAMES[lastAct]}".`);
  return bits.join(" ");
}
function ensurePanel() {
  if (panel) return;
  if (!document.getElementById("rlb-css")) {
    const s = document.createElement("style"); s.id = "rlb-css";
    s.textContent = `.rlb{position:fixed;left:12px;bottom:56px;width:330px;max-height:78vh;overflow:auto;z-index:9500;background:#12141c;color:#e5e7eb;border:1px solid #3b3f55;border-radius:14px;box-shadow:0 12px 40px #0009;font:600 12px/1.4 Nunito,system-ui,sans-serif;padding:10px}
.rlb h4{margin:0 0 6px;font-size:14px;display:flex;align-items:center;gap:8px}.rlb h4 span{flex:1}.rlb h5{margin:10px 0 4px;font-size:11px;opacity:.7;text-transform:none}
.rlb button.x{background:none;border:0;color:#9ca3af;font-size:16px;cursor:pointer}.rlb .th{background:#1d2030;border-radius:8px;padding:7px 8px}
.rlb .bar{display:flex;align-items:center;gap:6px;margin:1px 0}.rlb .bar i{flex:0 0 116px;font-style:normal;opacity:.8;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.rlb .bar u{flex:1;height:7px;background:#232637;border-radius:4px;position:relative;text-decoration:none}.rlb .bar u b{position:absolute;top:0;bottom:0;background:#7c8cff;border-radius:4px}
.rlb .bar.pick i{color:#fff;opacity:1}.rlb .bar.pick u b{background:#4ade80}.rlb label{display:flex;gap:6px;align-items:center;margin:5px 0}.rlb input,.rlb select{background:#1d2030;color:#fff;border:1px solid #3b3f55;border-radius:6px;padding:3px 6px;font:inherit}
.rlb small{opacity:.7;display:block;margin-top:6px}`;
    document.head.appendChild(s);
  }
  panel = document.createElement("div"); panel.className = "rlb";
  panel.innerHTML = `<h4><span>🧠 <b data-n></b>'s mind</span><button class="x" data-x title="Close">✕</button></h4>
    <div data-top></div><div class="th" data-th></div><div data-live></div>
    <h5>Settings</h5>
    <label><input type="checkbox" data-on> Show my buddy in games</label>
    <label>Name <input data-name maxlength="16" style="width:120px"></label>
    <label>Practice <select data-prac><option value="off">Off (just watch)</option><option value="light">Light</option><option value="fast">Fast</option></select></label>
    <small>The buddy learns this game in the background and shares what it learns with every player. Closing this panel stops the extra numbers being worked out.</small>`;
  document.body.appendChild(panel);
  panel.querySelector("[data-x]").onclick = () => toggle(false);
  panel.querySelector("[data-on]").onchange = e => { S.on = e.target.checked; save(); };
  panel.querySelector("[data-name]").onchange = e => { S.name = e.target.value.trim().slice(0, 16) || "Buddy"; save(); panel.querySelector("[data-n]").textContent = nm(); renameTag(); };
  panel.querySelector("[data-prac]").onchange = e => { S.practice = e.target.value; save(); };
}
function renameTag() { if (!av || !world) return; import("./avatar3d.js").then(({ nameTag }) => { if (!av) return; av.remove(tag); tag = nameTag(world.THREE, `🤖 ${nm()}`, "#c4b5fd", 2.9); tag.position.y = 3.0; av.add(tag); }); }
function drawPanelLive() {
  if (!panel) return;
  const goals = stats.tries.length ? (stats.tries.reduce((a, b) => a + b, 0) / stats.tries.length).toFixed(1) : "0";
  panel.querySelector("[data-n]").textContent = nm();
  panel.querySelector("[data-top]").innerHTML = `<div>Practice: <b>${stats.steps.toLocaleString()}</b> steps · <b>${stats.episodes.toLocaleString()}</b> tries · <b>${goals}</b> goals per try (recent)</div>
    <div>Shared brain: <b>${(shared.steps + sinceSync).toLocaleString()}</b> steps learned by everyone ${shared.ok === false ? "· <span style='color:#fbbf24'>sharing paused (offline)</span>" : shared.ok ? "" : "· loading…"}</div>`;
  panel.querySelector("[data-th]").textContent = "💭 " + think();
  const odds = (names, vals, pickIdx) => names.map((n, i) => `<div class="bar${i === pickIdx ? " pick" : ""}"><i>${esc(n)}</i><u><b style="left:0;width:${Math.round(Math.min(1, vals[i]) * 100)}%"></b></u></div>`).join("");
  const signed = (names, vals) => names.map((n, i) => { const v = Math.max(-1, Math.min(1, vals[i])), w = Math.round(Math.abs(v) * 50); return `<div class="bar"><i>${esc(n)}</i><u><b style="left:${v < 0 ? 50 - w : 50}%;width:${w}%"></b></u></div>`; }).join("");
  panel.querySelector("[data-live]").innerHTML = `<h5>What it chooses (the odds)</h5>${odds(ACTION_NAMES, lastPi, lastAct)}<h5>What it sees</h5>${signed(OBS_NAMES, pObs)}<small>Eyes in the world: green = floor, yellow = a drop, red = a hole or danger, blue lines = walls, cyan = its target.</small>`;
  panel.querySelector("[data-on]").checked = !!S.on; panel.querySelector("[data-prac]").value = S.practice;
  const nameEl = panel.querySelector("[data-name]"); if (document.activeElement !== nameEl) nameEl.value = S.name;
}
function toggle(v = !open) {
  open = v; ensurePanel(); panel.style.display = open ? "" : "none";
  if (open) drawPanelLive(); else { clearRays(); probe = null; }
}

// ---------------- start ----------------
/** In a game (game-common.js): shows the 🤖 button once the game turns out to be a shared-engine 3D game. */
export function initBuddy(user, profile, place, g = {}) {
  if (!user || btn || loop) return;
  me = user.uid; game = { id: g.id || "game", title: g.title || "" }; load(); startBrain();
  let n = 0;
  const wait = setInterval(() => {
    if (window.__bhWorld) {
      clearInterval(wait);
      btn = document.createElement("button"); btn.className = "ai-btn"; btn.title = `${nm()}, the learning buddy`; btn.textContent = "🤖"; btn.onclick = () => toggle();
      const host = typeof place === "string" ? document.querySelector(place) : place;
      if (host) host.prepend(btn); else { btn.classList.add("float"); document.body.appendChild(btn); }
      lastT = performance.now(); loop = requestAnimationFrame(frame); setInterval(sync, SYNC_MS);
      addEventListener("pagehide", () => { sync(); });
    } else if (++n > 40) clearInterval(wait);   // (not a shared-engine game: no buddy here)
  }, 750);
}
/** Home page: a small window to turn the buddy on/off and rename it. */
export function openBuddySettings(userId) {
  me = userId || me; load();
  const w = document.createElement("div");
  w.style.cssText = "position:fixed;inset:0;z-index:99999;background:#000a;display:flex;align-items:center;justify-content:center";
  w.innerHTML = `<div style="background:#12141c;color:#e5e7eb;border:1px solid #3b3f55;border-radius:16px;max-width:420px;width:92%;padding:18px;font:600 14px/1.5 Nunito,system-ui,sans-serif">
    <h3 style="margin:0 0 8px;font-size:20px">🤖 Learning buddy</h3>
    <p style="margin:0 0 10px">A buddy walks around in 3D games and <b>teaches itself to play</b> by trying, failing and trying again. Everything it learns goes into a shared brain, so it gets better as more people play. Open a 3D game and press the 🤖 button to watch what it sees and thinks.</p>
    <label style="display:flex;gap:8px;margin:6px 0"><input type="checkbox" data-on ${S.on ? "checked" : ""}> Show my buddy in games</label>
    <label style="display:flex;gap:8px;margin:6px 0;align-items:center">Name <input data-name maxlength="16" value="${esc(S.name)}" style="background:#1d2030;color:#fff;border:1px solid #3b3f55;border-radius:6px;padding:4px 8px;font:inherit"></label>
    <label style="display:flex;gap:8px;margin:6px 0;align-items:center">Practice <select data-prac style="background:#1d2030;color:#fff;border:1px solid #3b3f55;border-radius:6px;padding:4px 8px;font:inherit"><option value="off">Off</option><option value="light">Light</option><option value="fast">Fast</option></select></label>
    <p style="margin:8px 0 0;font-size:12px;opacity:.7">It works in the games that use Blockhaven's 3D engine, like Lava Rising, Coins and Tycoon, and in games made in Studio.</p>
    <div style="text-align:right;margin-top:12px"><button class="btn btn-primary" data-ok>Done</button></div></div>`;
  document.body.appendChild(w);
  w.querySelector("[data-prac]").value = S.practice;
  w.onclick = e => { if (e.target === w) w.remove(); };
  w.querySelector("[data-ok]").onclick = () => { S.on = w.querySelector("[data-on]").checked; S.name = w.querySelector("[data-name]").value.trim().slice(0, 16) || "Buddy"; S.practice = w.querySelector("[data-prac]").value; save(); w.remove(); toast("Buddy settings saved."); };
}

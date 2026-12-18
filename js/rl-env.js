// 🌍 The buddy's world: what it can SEE, what it can DO, and what it's REWARDED for. Plain JavaScript with no
// 3D library in it, so it also runs in a test with no browser (that's how the learning was checked).
//
// The buddy is played by the same rules as you: it has a body with gravity, walks at your speed, jumps as high as
// you do, can't walk through blocks, and dies (and starts again at its last checkpoint) if it touches a kill brick,
// a spinning bar or lava, or falls into the void. It never teleports or cheats.
//
// It gets "parts" from the game: { t: type, solid, hidden, minX, maxX, minY, maxY, minZ, maxZ } (the engine's own boxes).
//
// WHAT IT SEES (OBS numbers, all roughly -1..1):
//   0-3   where its target is, from its point of view: ahead, to the right, how far, how much higher
//   4-6   its own up/down speed, on the ground or not, how high it is above the lava
//   7-16  the ground ahead: 5 directions x 2 distances (how far down/up the floor is there; -1 = a hole)
//   17-21 walls ahead: 5 directions (how close)
//   22-24 the nearest danger (kill brick / spinning bar) within 7 studs: ahead, right, closeness
// WHAT IT CAN DO (ACTIONS): 0 walk, 1 walk + jump, 2 curve left, 3 curve right, 4 curve left + jump, 5 curve right + jump
// WHAT IT'S REWARDED FOR: getting closer to its target (a finish, else the next checkpoint, else a platform just above
//   it that it can reach ("the next step up", for climbing games), else the nearest coin; with none of those, climbing higher), +bonus for reaching it, a penalty for dying and a tiny one for dawdling.
export const OBS = 25, ACTIONS = 6;
export const ACTION_NAMES = ["walk", "walk + jump", "curve left", "curve right", "curve left + jump", "curve right + jump"];
const HW = 0.45, H = 2.3, SPEED = 10, JUMP = 15, GRAV = 45, TURN = 3.0, SUB = 1 / 60, DEC = 0.1, STEP_UP = 0.6;
export const DEC_SECONDS = DEC;
const GROUND_ANG = [-70, -35, 0, 35, 70].map(d => d * Math.PI / 180), GROUND_DIST = [2, 4.5];
const WALL_ANG = GROUND_ANG, WALL_LEN = 5, HAZ_R = 7, MAX_EP = 1500;
const clip = (v, lo = -1, hi = 1) => v < lo ? lo : v > hi ? hi : v;
const KILL = new Set(["kill", "spin"]);
const BOUNCE = 26;   // a part of type "bounce" (a bounce pad) throws whoever lands on it up at this speed

export class BuddyEnv {
  /** world = { parts(): [part], lavaY(): number (or -Infinity) , rand?: () => number } */
  constructor(world) { this.world = world; this.rand = world.rand || Math.random; this.cp = null; this.visited = new Set(); this.coins = new Set(); this.refresh(); this.reset(true); }
  /** Look at the game's parts again (call now and then: parts can be added, or hidden). */
  refresh() {
    const P = this.world.parts();
    this.P = P; this.solids = []; this.hazards = []; this.finish = []; this.checks = []; this.coinParts = []; this.spawn = null;
    let low = Infinity;
    for (const o of P) {
      if (o.hidden) continue;
      if (o.solid) { this.solids.push(o); if (o.minY < low) low = o.minY; }
      if (KILL.has(o.t)) this.hazards.push(o);
      else if (o.t === "finish") this.finish.push(o); else if (o.t === "checkpoint") this.checks.push(o);
      else if (o.t === "coin") this.coinParts.push(o); else if (o.t === "spawn" && !this.spawn) this.spawn = o;
    }
    this.voidY = (isFinite(low) ? low : 0) - 40;
  }
  _near() { // only the blocks close to the buddy (the rest can't touch it in the next moment)
    const { x, y, z } = this, r = 14; this.nearS = this.solids.filter(o => o.maxX > x - r && o.minX < x + r && o.maxZ > z - r && o.minZ < z + r && o.maxY > y - 8 && o.minY < y + 12);
  }
  reset(first) {
    const at = this.cp || this.spawn;
    if (at) { this.x = (at.minX + at.maxX) / 2; this.z = (at.minZ + at.maxZ) / 2; this.y = at.maxY + 0.02; }
    else { this.x = 0; this.y = 3; this.z = 0; }
    if (first) { this.visited = new Set(); this.coins = new Set(); this.cp = null; }
    this.vy = 0; this.grounded = false; this.noProg = 0; this.yaw = (this.rand() * 2 - 1) * Math.PI; this.steps = 0; this.bestY = this.y;
    this._near(); this.pickTarget(); this.phi = this._phi();
  }
  pickTarget() {
    const hd = o => Math.hypot((o.minX + o.maxX) / 2 - this.x, (o.minZ + o.maxZ) / 2 - this.z);
    const d = o => hd(o) + Math.abs((o.minY + o.maxY) / 2 - this.y);
    const best = list => { let b = null, bd = 1e9; for (const o of list) { const k = d(o); if (k < bd) { bd = k; b = o; } } return b; };
    this.tSince = 0;
    // (a game can say `ordered`: a course that winds back and forth, where the finish is no help until the last stage.
    //  Then the buddy goes for the next checkpoint in course order, and the finish only after all of them.)
    if (this.world.ordered) this.target = this.checks.find(o => !this.visited.has(o)) || best(this.finish);
    else this.target = best(this.finish) || best(this.checks.filter(o => !this.visited.has(o)));
    if (!this.target) {
      // "the next step up": the nearest platform a little above its feet that is within reach. Chosen each time it lands.
      let nb = null, nd = 1e9;
      for (const o of this.nearS) {
        const up = o.maxY - this.y;
        if (up < 0.4 || up > 3.2 || o.t === "kill" || (o.maxX - o.minX) * (o.maxZ - o.minZ) < 1) continue;
        const k = Math.max(0, Math.hypot((o.minX + o.maxX) / 2 - this.x, (o.minZ + o.maxZ) / 2 - this.z) - Math.max(o.maxX - o.minX, o.maxZ - o.minZ) / 2);
        if (k < 9 && k + up * 0.5 < nd) { nd = k + up * 0.5; nb = o; }
      }
      this.target = nb;
    }
    if (!this.target) this.target = best(this.coinParts.filter(o => !this.coins.has(o))) || null;
  }
  _reached(t) {
    if (t.t === "finish" || t.t === "checkpoint" || t.t === "coin") return this._touch(t, t.t === "coin" ? 0.9 : 0.4);
    return this.grounded && Math.abs(this.y - t.maxY) < 0.2 && t.maxX > this.x - HW && t.minX < this.x + HW && t.maxZ > this.z - HW && t.minZ < this.z + HW;   // (a "step": standing on it)
  }
  _phi() { const t = this.target; if (!t) return 0.25 * this.bestY; return -this._dist(t) / 4; }
  get kind() { const t = this.target; return !t ? "climb" : t.t === "finish" ? "finish" : t.t === "checkpoint" ? "checkpoint" : t.t === "coin" ? "coin" : "step"; }
  _dist(t) { return Math.hypot((t.minX + t.maxX) / 2 - this.x, (t.minZ + t.maxZ) / 2 - this.z) + 0.7 * Math.abs((t.minY + t.maxY) / 2 - (this.y + 1)); }
  _touch(o, pad) { return o.maxX + pad > this.x - HW && o.minX - pad < this.x + HW && o.maxZ + pad > this.z - HW && o.minZ - pad < this.z + HW && o.maxY + pad > this.y && o.minY - pad < this.y + H; }
  // -------- one decision (0.1 s): returns { reward, done, event } --------
  step(a) {
    const left = a === 2 || a === 4, right = a === 3 || a === 5, jump = a === 1 || a === 4 || a === 5;
    let dead = false, event = null, reward = -0.002;
    const lava = this.world.lavaY();
    for (let s = 0; s < DEC / SUB; s++) {
      if (left) this.yaw -= TURN * SUB; else if (right) this.yaw += TURN * SUB;
      const sx = Math.sin(this.yaw) * SPEED * SUB, sz = Math.cos(this.yaw) * SPEED * SUB;
      this._moveH("x", sx); this._moveH("z", sz);
      if (jump && this.grounded) { this.vy = JUMP; this.grounded = false; }
      this.vy -= GRAV * SUB; if (this.vy < -80) this.vy = -80;
      this._moveY(this.vy * SUB);
      if (this.y > this.bestY) this.bestY = this.y;
      if (this.y < this.voidY || this.y < lava + 0.3) { dead = true; break; }
      for (const o of this.hazards) if (this._touch(o, 0.05)) { dead = true; break; }
      if (dead) break;
    }
    this.steps++;
    if (dead) { this.reset(false); return { reward: reward - 2, done: true, event: "died" }; }
    const t = this.target;
    if (t && this._reached(t)) {
      if (t.t === "finish") { reward += 10; event = "finish"; this.reset(true); return { reward, done: true, event }; }
      if (t.t === "checkpoint") { reward += 2; event = "checkpoint"; this.visited.add(t); this.cp = t; }
      else if (t.t === "coin") { reward += 1; event = "coin"; this.coins.add(t); }
      else { reward += 0.6; event = "step"; this.last = t; }
      this._near(); this.pickTarget(); this.phi = this._phi();
    } else {
      if (t && ++this.tSince > 150) { this._near(); this.pickTarget(); this.phi = this._phi(); }   // stuck for 15 s: look again
      const p = this._phi(); reward += p - this.phi; if (p > this.phi + 0.01) this.noProg = 0; else this.noProg++; this.phi = p;
    }
    if (event) this.noProg = 0;
    if (this.noProg > 300) { this.reset(false); return { reward: reward - 0.5, done: true, event: "stuck" }; }   // 30 s without getting anywhere: try again
    if (this.steps >= MAX_EP) { this.reset(false); return { reward, done: true, event: "timeout" }; }
    if (this.steps % 10 === 0) { this._near(); if (!t || t.t === "coin") { const was = this.target; this.pickTarget(); if (this.target !== was) this.phi = this._phi(); } }
    return { reward, done: false, event };
  }
  _ov(o) { return o.maxX > this.x - HW && o.minX < this.x + HW && o.maxZ > this.z - HW && o.minZ < this.z + HW && o.maxY > this.y && o.minY < this.y + H; }
  _moveH(ax, d) {
    if (!d) return;
    this[ax] += d;
    for (const o of this.nearS) {
      if (!this._ov(o)) continue;
      if (o.maxY - this.y <= STEP_UP && o.maxY - this.y > 0 && this.grounded) { this.y = o.maxY + 0.001; continue; }   // a small lip: step up
      const A = ax.toUpperCase();
      if (d > 0) this[ax] = o["min" + A] - HW - 1e-4; else this[ax] = o["max" + A] + HW + 1e-4;
    }
  }
  _moveY(d) {
    this.y += d; this.grounded = false;
    for (const o of this.nearS) {
      if (!this._ov(o)) continue;
      if (d <= 0) { this.y = o.maxY + 1e-4; if (o.t === "bounce") { this.vy = BOUNCE; this.grounded = false; } else { this.vy = 0; this.grounded = true; } } else { this.y = o.minY - H - 1e-4; this.vy = 0; }
    }
    if (!this.grounded && d <= 0) { // standing right on top counts as grounded
      for (const o of this.nearS) if (o.t !== "bounce" && this.y - o.maxY < 0.03 && this.y - o.maxY > -0.01 && o.maxX > this.x - HW && o.minX < this.x + HW && o.maxZ > this.z - HW && o.minZ < this.z + HW) { this.grounded = true; break; }
    }
  }
  // -------- what it sees --------
  /** Fills and returns the OBS numbers. If `probe` is given it's filled with where each "eye" looked (for the 👁 view). */
  observe(out = new Float32Array(OBS), probe = null) {
    const { x, y, z, yaw } = this, sn = Math.sin(yaw), cs = Math.cos(yaw), t = this.target;
    if (t) {
      const dx = (t.minX + t.maxX) / 2 - x, dz = (t.minZ + t.maxZ) / 2 - z, d = Math.hypot(dx, dz) + 1e-6;
      out[0] = (dx * sn + dz * cs) / d; out[1] = (dx * cs - dz * sn) / d; out[2] = clip(d / 40, 0, 1); out[3] = clip(((t.minY + t.maxY) / 2 - (y + 1)) / 15);
    } else { out[0] = out[1] = out[2] = 0; out[3] = 1; }
    out[4] = clip(this.vy / 20); out[5] = this.grounded ? 1 : 0;
    const lava = this.world.lavaY(); out[6] = isFinite(lava) ? clip((y - lava) / 30, -1, 1) : 1;
    let i = 7;
    for (const d of GROUND_DIST) for (let k = 0; k < 5; k++) {
      const ang = GROUND_ANG[k], px = x + Math.sin(yaw + ang) * d, pz = z + Math.cos(yaw + ang) * d;
      let top = -Infinity;
      for (const o of this.nearS) if (px > o.minX && px < o.maxX && pz > o.minZ && pz < o.maxZ && o.maxY <= y + 3 && o.maxY > top) top = o.maxY;
      const v = top === -Infinity ? -1 : clip((top - y) / 10, -1, 0.3);
      out[i++] = v; if (probe) probe.ground.push({ x: px, z: pz, y: top === -Infinity ? null : top, v });
    }
    for (let k = 0; k < 5; k++) {
      const a = yaw + WALL_ANG[k], dx = Math.sin(a), dz = Math.cos(a), oy = y + 1.2;
      let best = WALL_LEN;
      for (const o of this.nearS) {
        if (oy < o.minY || oy > o.maxY) continue;
        let t0 = 0, t1 = best;
        for (const [p, d, lo, hi] of [[x, dx, o.minX, o.maxX], [z, dz, o.minZ, o.maxZ]]) {
          if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { t0 = 1e9; break; } continue; }
          let a0 = (lo - p) / d, a1 = (hi - p) / d; if (a0 > a1) [a0, a1] = [a1, a0];
          if (a0 > t0) t0 = a0; if (a1 < t1) t1 = a1; if (t0 > t1) break;
        }
        if (t0 <= t1 && t0 < best && t0 >= 0) best = t0;
      }
      out[i++] = best / WALL_LEN; if (probe) probe.walls.push({ dx, dz, d: best });
    }
    let hb = null, hd = HAZ_R;
    for (const o of this.hazards) { const cx = (o.minX + o.maxX) / 2 - x, cz = (o.minZ + o.maxZ) / 2 - z, d = Math.max(0, Math.hypot(cx, cz) - Math.max(o.maxX - o.minX, o.maxZ - o.minZ) / 2); if (d < hd && o.maxY > y - 2 && o.minY < y + 4) { hd = d; hb = [cx, cz]; } }
    if (hb) { const d = Math.hypot(hb[0], hb[1]) + 1e-6; out[22] = (hb[0] * sn + hb[1] * cs) / d; out[23] = (hb[0] * cs - hb[1] * sn) / d; out[24] = 1 - hd / HAZ_R; } else out[22] = out[23] = out[24] = 0;
    if (probe) probe.hazard = hb ? { x: x + hb[0], z: z + hb[1] } : null;
    return out;
  }
}

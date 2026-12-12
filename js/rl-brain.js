// 🧠 The buddy's brain: a tiny neural network trained with reinforcement learning (actor-critic, "A2C").
//
// What it is:
//  - It looks at a list of numbers (what the buddy "sees": see rl-env.js) and answers two things:
//      1. POLICY: how likely each action is (walk, walk + jump, steer left/right...). It picks one at random using those odds.
//      2. VALUE: how good it thinks its situation is (used to judge whether an action turned out better than expected).
//  - Every few seconds it looks back at what happened and nudges its numbers (the "weights") so that actions that
//    worked out better than expected become more likely. That's reinforcement learning.
//  - All the weights live in ONE flat list of numbers (Float32Array), so they're easy to save, send to Firebase and
//    average with other players' brains (rl-shared.js).
//
// Layout of the weights, in order: W1 (hidden x obs), b1 (hidden), W2 (actions x hidden), b2 (actions), Wv (hidden), bv (1).
export const HID = 24;

export const sizes = (obs, act) => ({ obs, act, hid: HID, n: HID * obs + HID + act * HID + act + HID + 1 });

/** A repeatable random number generator, so everyone starts a game's brain with the SAME numbers. */
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hashStr = str => { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

export class Brain {
  constructor(obs, act, seed = 1) {
    this.S = sizes(obs, act);
    this.w = new Float32Array(this.S.n);
    this.initWeights(seed);
    this.m = new Float32Array(this.S.n); this.v = new Float32Array(this.S.n); this.t = 0;   // Adam's memory
    this._h = new Float32Array(HID); this._pi = new Float32Array(act);
  }
  initWeights(seed) {
    const { obs, act, hid } = this.S, r = rng(seed), w = this.w;
    let i = 0;
    const fill = (n, scale) => { for (let k = 0; k < n; k++) w[i++] = (r() * 2 - 1) * scale; };
    fill(hid * obs, Math.sqrt(6 / (obs + hid))); fill(hid, 0);
    fill(act * hid, 0.1); fill(act, 0);   // (small output weights: start with almost-equal odds)
    fill(hid, 0.1); fill(1, 0);
  }
  /** Run the network. Returns { pi: action odds, v: value }. (Re-uses buffers: copy them if you keep them.) */
  forward(x, w = this.w) {
    const { obs, act, hid } = this.S, h = this._h, pi = this._pi;
    let i = 0;
    for (let j = 0; j < hid; j++) { let s = w[hid * obs + j]; for (let k = 0; k < obs; k++) s += w[i + k] * x[k]; i += obs; h[j] = Math.tanh(s); }
    const o2 = hid * obs + hid, ob2 = o2 + act * hid, ov = ob2 + act, obv = ov + hid;
    let mx = -1e9; const lg = pi;
    for (let a = 0; a < act; a++) { let s = w[ob2 + a]; for (let j = 0; j < hid; j++) s += w[o2 + a * hid + j] * h[j]; lg[a] = s; if (s > mx) mx = s; }
    let z = 0; for (let a = 0; a < act; a++) { lg[a] = Math.exp(lg[a] - mx); z += lg[a]; }
    for (let a = 0; a < act; a++) lg[a] /= z;
    let v = w[obv]; for (let j = 0; j < hid; j++) v += w[ov + j] * h[j];
    return { pi, v, h };
  }
  /** Pick an action number using the odds. */
  sample(pi, rand = Math.random) { let r = rand(), a = 0; for (; a < pi.length - 1; a++) { r -= pi[a]; if (r <= 0) break; } return a; }
  /**
   * Learn from a batch of experience: obs[] (arrays of numbers), acts[], rews[], dones[] (the episode ended after
   * this step), and lastObs (what it saw next, to estimate the value of the unfinished end).
   * Returns { loss, entropy, avgAdv }.
   */
  train(B, { lr = 0.004, gamma = 0.97, entropy = 0.02, clip = 1 } = {}) {   // (entropy = how much it's rewarded for staying curious)
    const { obs, act, hid, n } = this.S, T = B.acts.length, w = this.w;
    const o2 = hid * obs + hid, ob2 = o2 + act * hid, ov = ob2 + act, obv = ov + hid;
    // 1. what it expected (values) and the real discounted returns
    const V = new Float32Array(T), H = []; const PI = [];
    for (let t = 0; t < T; t++) { const f = this.forward(B.obs[t]); V[t] = f.v; H.push(Float32Array.from(f.h)); PI.push(Float32Array.from(f.pi)); }
    let G = B.dones[T - 1] ? 0 : this.forward(B.lastObs).v;
    const R = new Float32Array(T);
    for (let t = T - 1; t >= 0; t--) { if (B.dones[t]) G = 0; G = B.rews[t] + gamma * G; R[t] = G; }
    // 2. advantage = how much better than expected, normalised so the step size doesn't depend on the reward scale
    const A = new Float32Array(T); let mean = 0;
    for (let t = 0; t < T; t++) { A[t] = R[t] - V[t]; mean += A[t]; }
    mean /= T; let sd = 0; for (let t = 0; t < T; t++) sd += (A[t] - mean) ** 2; sd = Math.sqrt(sd / T) + 1e-6;
    // 3. gradients (backpropagation)
    const g = new Float32Array(n); let loss = 0, ent = 0;
    // (if it has become too sure of itself, push harder to keep trying other things: it stops it getting stuck doing one thing)
    let h0 = 0; for (let t = 0; t < T; t++) for (let k = 0; k < act; k++) h0 -= PI[t][k] * Math.log(PI[t][k] + 1e-8);
    if (h0 / T < 0.7) entropy *= 6;
    for (let t = 0; t < T; t++) {
      const pi = PI[t], h = H[t], a = B.acts[t], adv = (A[t] - mean) / sd, x = B.obs[t];
      let H0 = 0; for (let k = 0; k < act; k++) H0 -= pi[k] * Math.log(pi[k] + 1e-8);
      ent += H0; loss += -adv * Math.log(pi[a] + 1e-8);
      const dh = new Float32Array(hid);
      for (let k = 0; k < act; k++) {
        const dl = -adv * ((k === a ? 1 : 0) - pi[k]) + entropy * pi[k] * (Math.log(pi[k] + 1e-8) + H0);
        g[ob2 + k] += dl; for (let j = 0; j < hid; j++) { g[o2 + k * hid + j] += dl * h[j]; dh[j] += dl * w[o2 + k * hid + j]; }
      }
      const dv = 0.5 * (V[t] - R[t]) / (sd + 1);   // value loss (scaled)
      g[obv] += dv; for (let j = 0; j < hid; j++) { g[ov + j] += dv * h[j]; dh[j] += dv * w[ov + j]; }
      for (let j = 0; j < hid; j++) { const d = dh[j] * (1 - h[j] * h[j]); g[hid * obs + j] += d; for (let k = 0; k < obs; k++) g[j * obs + k] += d * x[k]; }
    }
    // 4. a step (Adam), with the gradient size capped so one odd batch can't wreck the brain
    let gn = 0; for (let i = 0; i < n; i++) { g[i] /= T; gn += g[i] * g[i]; } gn = Math.sqrt(gn);
    const sc = gn > clip ? clip / gn : 1; this.t++;
    const b1 = 0.9, b2 = 0.999, c1 = 1 - Math.pow(b1, this.t), c2 = 1 - Math.pow(b2, this.t);
    for (let i = 0; i < n; i++) {
      const gi = g[i] * sc; this.m[i] = b1 * this.m[i] + (1 - b1) * gi; this.v[i] = b2 * this.v[i] + (1 - b2) * gi * gi;
      w[i] -= lr * (this.m[i] / c1) / (Math.sqrt(this.v[i] / c2) + 1e-8);
    }
    return { loss: loss / T, entropy: ent / T, avgAdv: mean };
  }
}

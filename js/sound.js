// Sounds for Advanced games. A Sound's SoundId can be:
//   "blockhaven://coin"  a built-in sound made on the fly with the Web Audio API (no files needed), see SYNTHS
//   "https://..."        any .mp3 / .ogg / .wav link
// Roblox audio ids (rbxassetid://...) can't be downloaded outside Roblox, so they play nothing (with one warning).

let ctx = null;
function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // browsers only allow sound after the player clicks or presses a key
    const wake = () => ctx.resume().catch(() => {});
    addEventListener("pointerdown", wake); addEventListener("keydown", wake);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

// ---- built-in sounds: each one builds a few oscillators / noise bursts and returns how long it lasts ----
function tone(c, out, { type = "sine", from, to = from, at = 0, len = 0.2, vol = 0.4, attack = 0.005 }) {
  const o = c.createOscillator(), g = c.createGain();
  const t0 = c.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(from, t0);
  if (to !== from) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + len);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  o.connect(g).connect(out);
  o.start(t0); o.stop(t0 + len + 0.02);
  return o;
}
function noise(c, out, { at = 0, len = 0.3, vol = 0.5, filter = 1200, to }) {
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  const t0 = c.currentTime + at;
  src.buffer = buf; f.type = "lowpass"; f.frequency.setValueAtTime(filter, t0);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t0 + len);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
  src.connect(f).connect(g).connect(out);
  src.start(t0);
  return src;
}
const NOTE = n => 440 * 2 ** ((n - 69) / 12);
export const SYNTHS = {
  click: (c, o) => { tone(c, o, { type: "square", from: 1400, to: 900, len: 0.05, vol: 0.2 }); return 0.06; },
  pop: (c, o) => { tone(c, o, { type: "sine", from: 300, to: 1200, len: 0.09, vol: 0.5 }); return 0.1; },
  jump: (c, o) => { tone(c, o, { type: "square", from: 220, to: 660, len: 0.18, vol: 0.18 }); return 0.2; },
  coin: (c, o) => { tone(c, o, { type: "square", from: NOTE(83), len: 0.08, vol: 0.15 }); tone(c, o, { type: "square", from: NOTE(88), at: 0.07, len: 0.28, vol: 0.15 }); return 0.36; },
  ding: (c, o) => { tone(c, o, { type: "sine", from: NOTE(84), len: 0.9, vol: 0.4 }); tone(c, o, { type: "sine", from: NOTE(96), len: 0.5, vol: 0.12 }); return 0.9; },
  hit: (c, o) => { noise(c, o, { len: 0.12, vol: 0.6, filter: 2500, to: 400 }); tone(c, o, { type: "triangle", from: 180, to: 60, len: 0.12, vol: 0.4 }); return 0.14; },
  hurt: (c, o) => { tone(c, o, { type: "sawtooth", from: 400, to: 120, len: 0.25, vol: 0.2 }); return 0.26; },
  explosion: (c, o) => { noise(c, o, { len: 1.3, vol: 0.9, filter: 1800, to: 60 }); tone(c, o, { type: "sine", from: 90, to: 30, len: 0.9, vol: 0.7 }); return 1.3; },
  laser: (c, o) => { tone(c, o, { type: "sawtooth", from: 1800, to: 200, len: 0.22, vol: 0.18 }); return 0.23; },
  shoot: (c, o) => { noise(c, o, { len: 0.18, vol: 0.7, filter: 4000, to: 300 }); return 0.2; },
  swoosh: (c, o) => { noise(c, o, { len: 0.35, vol: 0.35, filter: 600, to: 3000 }); return 0.36; },
  whoosh: (c, o) => SYNTHS.swoosh(c, o),
  powerup: (c, o) => { [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => tone(c, o, { type: "square", from: NOTE(n), at: i * 0.06, len: 0.1, vol: 0.12 })); return 0.5; },
  levelup: (c, o) => SYNTHS.powerup(c, o),
  win: (c, o) => { [[72, 0], [76, 0.15], [79, 0.3], [84, 0.45]].forEach(([n, t]) => tone(c, o, { type: "triangle", from: NOTE(n), at: t, len: t === 0.45 ? 0.7 : 0.18, vol: 0.3 })); return 1.2; },
  lose: (c, o) => { [[67, 0], [63, 0.22], [60, 0.44], [55, 0.66]].forEach(([n, t]) => tone(c, o, { type: "triangle", from: NOTE(n), at: t, len: t > 0.6 ? 0.8 : 0.22, vol: 0.3 })); return 1.5; },
  error: (c, o) => { tone(c, o, { type: "square", from: 160, len: 0.12, vol: 0.2 }); tone(c, o, { type: "square", from: 120, at: 0.13, len: 0.2, vol: 0.2 }); return 0.35; },
  step: (c, o) => { noise(c, o, { len: 0.06, vol: 0.25, filter: 900 }); return 0.07; },
  splash: (c, o) => { noise(c, o, { len: 0.6, vol: 0.5, filter: 2500, to: 400 }); return 0.6; },
  bell: (c, o) => { [1, 2.76, 5.4].forEach((m, i) => tone(c, o, { type: "sine", from: NOTE(76) * m, len: 1.6 / (i + 1), vol: 0.25 / (i + 1) })); return 1.6; },
  beep: (c, o) => { tone(c, o, { type: "sine", from: 880, len: 0.15, vol: 0.3 }); return 0.16; },
  countdown: (c, o) => { tone(c, o, { type: "square", from: 660, len: 0.12, vol: 0.18 }); return 0.13; },
  go: (c, o) => { tone(c, o, { type: "square", from: 1320, len: 0.4, vol: 0.18 }); return 0.41; },
  // a short loop of music (set Looped = true)
  music: (c, o) => {
    const mel = [64, 67, 71, 72, 71, 67, 64, 62, 60, 64, 67, 69, 67, 64, 62, 59];
    mel.forEach((n, i) => tone(c, o, { type: "triangle", from: NOTE(n), at: i * 0.25, len: 0.22, vol: 0.13 }));
    [40, 40, 45, 43].forEach((n, i) => tone(c, o, { type: "sine", from: NOTE(n), at: i, len: 0.9, vol: 0.2 }));
    return 4;
  },
  music2: (c, o) => {
    const mel = [69, 72, 76, 72, 74, 77, 81, 77, 72, 76, 79, 76, 71, 74, 77, 74];
    mel.forEach((n, i) => tone(c, o, { type: "square", from: NOTE(n), at: i * 0.2, len: 0.15, vol: 0.06 }));
    [45, 41, 48, 43].forEach((n, i) => tone(c, o, { type: "triangle", from: NOTE(n), at: i * 0.8, len: 0.75, vol: 0.25 }));
    return 3.2;
  },
};
export const SOUND_NAMES = Object.keys(SYNTHS);

/** One sound system per running game. Sounds are keyed by the Lua Sound's id. */
export function createSoundSystem({ warn, onEnded, resolve } = {}) {
  const playing = new Map();
  const warned = new Set();
  const lenCache = {};
  const warnOnce = (k, m) => { if (!warned.has(k)) { warned.add(k); warn?.(m); } };

  function parse(id) {
    let s = String(id || "").trim();
    if (resolve) s = resolve(s);
    if (/^data:audio\/[\w.+-]+;base64,/i.test(s)) return { url: s };
    const m = s.match(/^blockhaven:\/\/(\w+)/i);
    if (m) return SYNTHS[m[1].toLowerCase()] ? { synth: m[1].toLowerCase() } : null;
    if (/^https:\/\/[^\s"'<>]+$/i.test(s)) return { url: s };
    if (/^asset:\/\//i.test(s)) { warnOnce("asset" + s, `There's no uploaded sound called "${s.slice(8)}" in this game.`); return null; }
    if (/^(rbxassetid:\/\/|rbxasset:\/\/|\d+$|https?:\/\/www\.roblox\.com)/i.test(s)) {
      warnOnce("rbx", `Roblox audio (${s.slice(0, 40)}) can't be played outside Roblox. Use a built-in sound like "blockhaven://coin" or an https:// link to an .mp3.`);
    }
    return null;
  }
  // how long a sound is (TimeLength)
  function length(id) {
    const src = parse(id);
    if (!src?.synth) return 0;
    if (lenCache[src.synth] == null) {
      // play it once into a silent output just to learn its length
      const c = audio(); if (!c) return 0;
      const g = c.createGain(); g.gain.value = 0; g.connect(c.destination);
      lenCache[src.synth] = SYNTHS[src.synth](c, g);
    }
    return lenCache[src.synth];
  }

  function play(key, { id, volume = 0.5, loop = false, speed = 1, time = 0 }) {
    stop(key, true);
    const src = parse(id);
    if (!src) return 0;
    const vol = Math.max(0, Math.min(1, volume));
    if (src.url) {
      const a = new Audio(src.url);
      a.loop = loop; a.playbackRate = Math.max(0.1, Math.min(4, speed)); a.volume = vol;
      try { a.currentTime = time; } catch { /* not loaded yet */ }
      a.play().catch(() => {});
      a.addEventListener("ended", () => { if (playing.get(key)?.a === a) { playing.delete(key); onEnded?.(key); } });
      playing.set(key, { a, vol, dist: 1 });
      return 1;
    }
    const c = audio();
    if (!c) return 0;
    const gain = c.createGain();
    gain.gain.value = vol;
    gain.connect(c.destination);
    const rec = { gain, vol, dist: 1, timers: [] };
    const once = () => {
      const len = SYNTHS[src.synth](c, gain) / Math.max(0.1, speed);
      rec.timers.push(setTimeout(() => {
        if (playing.get(key) !== rec) return;
        if (loop) once(); else { playing.delete(key); gain.disconnect(); onEnded?.(key); }
      }, len * 1000));
      return len;
    };
    playing.set(key, rec);
    return once();
  }
  function stop(key, quiet) {
    const r = playing.get(key);
    if (!r) return;
    playing.delete(key);
    if (r.a) { r.a.pause(); r.a.src = ""; }
    else { r.timers.forEach(clearTimeout); try { r.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => r.gain.disconnect(), 200); } catch { /* already gone */ } }
  }
  function set(key, { volume, speed, loop }) {
    const r = playing.get(key);
    if (!r) return;
    if (volume != null) r.vol = Math.max(0, Math.min(1, volume));
    if (r.a) { if (speed != null) r.a.playbackRate = Math.max(0.1, Math.min(4, speed)); if (loop != null) r.a.loop = !!loop; }
    apply(r);
  }
  // sounds inside parts get quieter with distance
  function setDistance(key, k) { const r = playing.get(key); if (r) { r.dist = k; apply(r); } }
  function apply(r) { const v = r.vol * r.dist; if (r.a) r.a.volume = Math.max(0, Math.min(1, v)); else if (ctx) r.gain.gain.setTargetAtTime(v, ctx.currentTime, 0.03); }
  return {
    play, stop, set, setDistance, length,
    isPlaying: key => playing.has(key),
    destroy() { for (const k of [...playing.keys()]) stop(k, true); },
  };
}

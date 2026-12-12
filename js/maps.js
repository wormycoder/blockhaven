// Prebuilt maps for the Studio engine. They are also offered as Studio templates.
// B(type, x, top, z, width, depth, height, extra) places a part by the height of its top surface.
const B = (t, x, top, z, w, d, h = 1, extra = {}) => ({ t, x, y: top - h / 2, z, w, h, d, ...extra });
const coin = (x, y, z) => ({ t: "coin", x, y, z, w: 1, h: 1, d: 0.3 });

function candy() {
  const P = [
    B("spawn", 0, 0, 0, 10, 10, 1, { c: "#fbcfe8" }),
    B("normal", 0, 0, 10, 4, 6, 1, { c: "#f472b6" }),
    B("speed", 0, 0, 18, 4, 6), coin(0, 1.5, 18),
    B("normal", 0, 0, 30, 4, 14, 1, { c: "#fb7185" }), coin(0, 1.5, 26), coin(0, 1.5, 32),
    B("normal", 0, 0, 48, 4, 6, 1, { c: "#f9a8d4" }), coin(0, 3, 41),
    B("checkpoint", 0, 0, 56, 6, 6),
    B("bounce", 0, 0, 64, 4, 4),
    B("normal", 0, 6, 72, 6, 6, 1, { c: "#a78bfa" }), coin(0, 9, 66),
    B("move", 0, 6, 80, 3, 3, 1, { ax: "x", dist: 3, spd: 1.2 }),
    B("normal", 0, 6, 87, 3, 3, 1, { c: "#c084fc" }),
    // the kill-strip run: you land on clear ground, then hop two strips 7 apart
    B("normal", 0, 6, 99, 4, 18, 1, { c: "#f9a8d4" }),
    B("kill", 0, 6.8, 96.5, 4, 1, 0.8), B("kill", 0, 6.8, 103.5, 4, 1, 0.8), coin(0, 8.5, 100),
    B("checkpoint", 0, 6, 114, 6, 6),
    B("normal", 0, 6, 124, 8, 8, 1, { c: "#fb7185" }),
    // pivot sits off to the side: the bar sweeps across your path, but its hub is never in the way
    { t: "spin", x: 2.6, y: 6.6, z: 124, w: 5.6, h: 0.4, d: 0.5, spd: 1.2 },
    { t: "normal", x: 2.6, y: 6.75, z: 124, w: 0.7, h: 1.5, d: 0.7, c: "#475569" },
    B("fade", 0, 6, 132.5, 3, 3), B("fade", 0, 6.6, 137.5, 3, 3), B("fade", 0, 7.2, 142.5, 3, 3), coin(0, 9.5, 137.5),
    B("checkpoint", 0, 7.2, 149.5, 7, 7),
    // ---- part 2: Sugar Rush ----
    // a conveyor that pushes you backwards: keep running!
    // (it starts right at the checkpoint, so if you stop it just carries you back there, not off the edge)
    B("conveyor", 0, 7.2, 160, 4, 14, 1, { dir: "z-", spd: 7 }), coin(0, 8.8, 158), coin(0, 8.8, 164),
    B("normal", 0, 7.2, 172, 4, 4, 1, { c: "#f472b6" }),
    // climb the candy-cane ladder up to the cloud level
    B("ladder", 0, 17, 175.5, 3, 1, 9.8),
    B("normal", 0, 17, 179, 5, 6, 1, { c: "#fde68a" }), coin(0, 18.6, 179),
    B("normal", 0, 17, 188, 3, 3, 1, { c: "#fb7185" }), B("normal", 0, 17.6, 194, 3, 3, 1, { c: "#c084fc" }),
    B("normal", 0, 18.2, 200, 4, 4, 1, { c: "#f9a8d4" }),
    // low gravity over the gap: float across the sugar clouds
    { t: "lowgrav", x: 0, y: 22, z: 214, w: 8, h: 12, d: 24 },
    B("normal", 0, 18.2, 208, 3, 3, 1, { c: "#ffffff" }), B("normal", 0, 18.6, 216, 3, 3, 1, { c: "#ffffff" }), coin(0, 22, 212), coin(0, 22.5, 220),
    B("normal", 0, 19, 226, 5, 6, 1, { c: "#fbcfe8" }),
    // sliding gumdrops
    B("move", 0, 19, 234, 3, 3, 1, { ax: "x", dist: 3, spd: 1.1 }), B("move", 0, 19, 241, 3, 3, 1, { ax: "x", dist: 3, spd: 1.5 }),
    B("move", 0, 19, 248, 3, 3, 1, { ax: "x", dist: 3.5, spd: 1.3 }), coin(0, 21, 241),
    B("checkpoint", 0, 19, 257, 6, 6),
    // bounce up the lollipop steps
    B("bounce", 0, 19, 265, 4, 4), B("normal", 0, 25, 273, 6, 6, 1, { c: "#a78bfa" }), coin(0, 28, 268),
    B("bounce", 0, 25, 281, 4, 4), B("normal", 0, 31, 289, 6, 6, 1, { c: "#38bdf8" }), coin(0, 34, 284),
    // the spinner gauntlet: two bars sweeping across a long strip
    B("normal", 0, 31, 302, 8, 14, 1, { c: "#fb7185" }),
    { t: "spin", x: 2.6, y: 31.6, z: 298, w: 5.6, h: 0.4, d: 0.5, spd: 1.3 }, { t: "normal", x: 2.6, y: 31.75, z: 298, w: 0.7, h: 1.5, d: 0.7, c: "#475569" },
    { t: "spin", x: -2.6, y: 31.6, z: 305, w: 5.6, h: 0.4, d: 0.5, spd: -1.5 }, { t: "normal", x: -2.6, y: 31.75, z: 305, w: 0.7, h: 1.5, d: 0.7, c: "#475569" },
    coin(0, 33, 302),
    B("fade", 0, 31, 314, 3, 3), B("fade", 0, 31.6, 319, 3, 3), B("fade", 0, 32.2, 324, 3, 3), coin(0, 34.5, 319),
    B("finish", 0, 32.2, 332, 8, 8),
    // decoration for part 2: more pillars, lollipops and gumdrops, and big cotton-candy clouds round the low-gravity jump
    ...[[12, 170, "#38bdf8"], [-12, 205, "#facc15"], [12, 240, "#f472b6"], [-12, 280, "#4ade80"], [12, 320, "#a78bfa"]]
      .flatMap(([x, z, c]) => [{ t: "normal", x, y: 5, z, w: 3, h: 52, d: 3, c, nc: true }, { t: "normal", x, y: 33, z, w: 5, h: 5, d: 5, c: c === "#facc15" ? "#f472b6" : "#fde047", shape: "ball", nc: true }]),
    ...[[-9, 212], [9, 220], [-8, 230]].map(([x, z]) => ({ t: "normal", x, y: 15, z, w: 8, h: 4, d: 6, c: "#fbcfe8", shape: "ball", nc: true })),
    // bonus coins in risky spots (beside the slider, over the spinner hub, above the vanishing steps)
    coin(3.2, 8.5, 80), coin(0, 9.4, 124), coin(0, 10.4, 140),
    // decoration: candy pillars
    ...[[-12, 20, "#f472b6"], [12, 45, "#a78bfa"], [-12, 80, "#38bdf8"], [12, 118, "#facc15"], [-12, 146, "#fb7185"]]
      .map(([x, z, c]) => ({ t: "normal", x, y: -6, z, w: 3, h: 30, d: 3, c, nc: true })),
    // lollipops on the pillars, candy canes and gumdrops around the track (all decoration: you can't stand on them)
    ...[[-12, 20, "#fde047"], [12, 45, "#4ade80"], [-12, 80, "#f472b6"], [12, 118, "#60a5fa"], [-12, 146, "#a78bfa"]]
      .map(([x, z, c]) => ({ t: "normal", x, y: 11, z, w: 5, h: 5, d: 5, c, shape: "ball", nc: true })),
    ...[[8, 8], [-8, 34], [9, 62], [-9, 100], [8, 132]].flatMap(([x, z]) =>
      Array.from({ length: 6 }, (_, i) => ({ t: "normal", x, y: -2 + i * 1.6, z, w: 1, h: 1.6, d: 1, c: i % 2 ? "#f8fafc" : "#ef4444", nc: true }))
        .concat([{ t: "normal", x: x + (x > 0 ? -0.8 : 0.8), y: 7.8, z, w: 2.2, h: 1, d: 1, c: "#ef4444", nc: true }])),
    ...[[-7, 14, "#f472b6"], [7, 26, "#38bdf8"], [-7, 52, "#4ade80"], [7, 90, "#fbbf24"], [-7, 120, "#a78bfa"], [7, 150, "#fb7185"]]
      .map(([x, z, c]) => ({ t: "normal", x, y: -1.2, z, w: 3, h: 3, d: 3, c, shape: "ball", glass: true, nc: true })),
  ];
  return { title: "Candy Speedway", settings: { sky: "#ffd1e8", lava: false }, parts: P };
}

function spiral() {
  // A helix of floating platforms around a central tower. One lap is ~15 platforms and climbs ~9 units,
  // so laps never touch (platforms used to be pillars down to the lava, which buried the first lap).
  const P = [], R = 15, colors = ["#4ade80", "#60a5fa", "#a78bfa", "#f472b6", "#fbbf24", "#2dd4bf"];
  const at = i => [+(Math.cos(i * 0.42) * R).toFixed(2), +(Math.sin(i * 0.42) * R).toFixed(2)];
  P.push({ t: "spawn", x: R + 2, y: 3.5, z: 0, w: 8, h: 1, d: 8 });
  P.push({ t: "normal", x: R + 2, y: 1.5, z: 0, w: 2, h: 3, d: 2, c: "#57534e", nc: true }); // decorative stalk under the spawn
  for (let i = 1; i <= 44; i++) {
    const [x, z] = at(i), top = 4 + i * 0.6;
    const slab = (t, size, extra = {}) => P.push({ t, x, y: top - 0.5, z, w: size, h: 1, d: size, ...extra });
    if (i % 6 === 0) slab("checkpoint", 4);
    else if (i === 9 || i === 15 || i === 27 || i === 33 || i === 39) {
      slab("normal", 7, { c: colors[i % 6] });
      // pivot pushed outwards (away from the tower) so the walking line never crosses the hub
      const k = 2.6 / R;
      P.push({ t: "spin", x: +(x * (1 + k)).toFixed(2), y: top + 0.6, z: +(z * (1 + k)).toFixed(2), w: 5, h: 0.4, d: 0.4, spd: (i % 2 ? 1 : -1) * (1 + i * 0.012) });
      P.push({ t: "normal", x: +(x * (1 + k)).toFixed(2), y: top + 0.75, z: +(z * (1 + k)).toFixed(2), w: 0.7, h: 1.5, d: 0.7, c: "#475569" });
    } else if (i % 6 === 3) slab("fade", 3.2);
    else if (i === 11 || i === 20 || i === 29 || i === 37 || i === 43) slab("move", 3, { ax: "y", dist: 0.8, spd: 1.2 + i * 0.01 });
    else if (i === 25 || i === 35) slab("fade", 3.2);
    else if (i > 24 && i % 4 === 0) slab("normal", 2.6, { c: colors[i % 6] });   // smaller platforms on the second lap
    else slab("normal", 3.2, { c: colors[i % 6] });
    if (i % 4 === 2) P.push(coin(x, top + 1.6, z));
    if ([9, 15, 27, 33, 39].includes(i)) P.push(coin(x, top + 2.4, z)); // bonus coins over the spinners
  }
  // decoration: fluffy clouds and floating rocks around the spiral, and a glowing beacon on the tower
  for (let k = 0; k < 10; k++) {
    const a = k * 0.63, r = 32 + (k % 3) * 6, y = 6 + (k * 7) % 22;
    const cx = +(Math.cos(a) * r).toFixed(1), cz = +(Math.sin(a) * r).toFixed(1);
    P.push({ t: "normal", x: cx, y, z: cz, w: 7, h: 3, d: 5, c: "#ffffff", shape: "ball", nc: true });
    P.push({ t: "normal", x: cx + 3, y: y + 0.6, z: cz + 1, w: 5, h: 3, d: 4, c: "#f1f5f9", shape: "ball", nc: true });
  }
  for (let k = 0; k < 6; k++) {
    const a = k * 1.05 + 0.3, r = 24;
    P.push({ t: "normal", x: +(Math.cos(a) * r).toFixed(1), y: 2 + k * 3, z: +(Math.sin(a) * r).toFixed(1), w: 4, h: 3, d: 4, c: "#57534e", shape: "wedge", rx: 180, nc: true });
  }
  P.push({ t: "normal", x: 0, y: 36, z: 0, w: 2.4, h: 2.4, d: 2.4, c: "#fde047", neon: true, shape: "ball", nc: true });
  const [fx, fz] = at(45.2);
  P.push({ t: "finish", x: fx, y: 4 + 45 * 0.6 - 0.5, z: fz, w: 6, h: 1, d: 6 });
  P.push({ t: "normal", x: 0, y: 16, z: 0, w: 4, h: 38, d: 4, c: "#57534e", nc: true }); // centre tower (decoration)
  for (let k = 0; k < 4; k++) P.push({ t: "normal", x: 0, y: 6 + k * 9, z: 0, w: 0.3, h: 6, d: 6, c: colors[k], shape: "cylinder", rz: 90, neon: true, nc: true }); // glowing rings round the tower
  return { title: "Sky Spiral", settings: { sky: "#7cc7ff", lava: true, lavaY: 0 }, parts: P };
}

function baseplate() {
  return { title: "Baseplate", settings: { sky: "#8fd2ff", lava: false }, parts: [
    { t: "normal", x: 0, y: -0.5, z: 0, w: 80, h: 1, d: 80, c: "#5fb85f" },
    { t: "spawn", x: 0, y: 0.25, z: 0, w: 6, h: 0.5, d: 6 },
  ] };
}

// An endless(ish) tower: 300 platforms in a random spiral around the middle.
// Every jump goes forward around the spiral, so a lap is always 11+ units above the one below it
// (nothing can ever hang low over a jump), and each jump is between 4.6 and 6.0 units centre to centre.
export function lavaTower(seed) {
  const COLORS = ["#4ade80", "#60a5fa", "#a78bfa", "#f472b6", "#fbbf24", "#2dd4bf"];
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const parts = [{ t: "spawn", x: 0, y: 0, z: 0, w: 10, h: 2, d: 10 }];
  let ang = 0, r = 11, top = 1;
  // first platform: just off the spawn
  let x = Math.cos(ang) * r, z = Math.sin(ang) * r;
  for (let i = 1; i < 300; i++) {
    const size = +(2.8 + rnd() * 1.2).toFixed(2);
    const dist = 4.6 + rnd() * 1.4;                         // centre-to-centre jump length
    r = Math.max(9, Math.min(14, r + (rnd() - 0.5) * 2));   // wander in and out a little
    ang += 2 * Math.asin(Math.min(1, dist / (2 * r)));      // always move forward around the spiral
    x = Math.cos(ang) * r; z = Math.sin(ang) * r;
    const rr = rnd();
    let t = "normal", rise = 0.8 + rnd() * 0.7;
    if (i > 8 && rr < 0.1) t = "fade";
    else if (i > 15 && rr < 0.15) t = "bounce";
    else if (i > 25 && rr < 0.2) t = "move";
    if (i === 1) { x = 7.5; z = 0; ang = Math.atan2(z, x); r = 7.5; }
    const p = { t, x: +x.toFixed(2), y: +(top + rise - 0.5).toFixed(2), z: +z.toFixed(2), w: size, h: 1, d: size };
    if (t === "normal") p.c = COLORS[i % COLORS.length];
    if (t === "move") { p.ax = "y"; p.dist = 0.8; p.spd = 1 + rnd(); } // gentle elevators: never slide out of reach
    top += rise;
    parts.push(p);
    if (t === "bounce") { // a bounce pad launches you up to a high platform just ahead
      ang += 2 * Math.asin(Math.min(1, 4.5 / (2 * r)));
      x = Math.cos(ang) * r; z = Math.sin(ang) * r;
      top += 5.5;
      parts.push({ t: "normal", x: +x.toFixed(2), y: +(top - 0.5).toFixed(2), z: +z.toFixed(2), w: 4, h: 1, d: 4, c: "#e2e8f0" });
    }
    if (i % 25 === 0) parts.push({ t: "coin", x: p.x, y: +(top + 1.5).toFixed(2), z: p.z, w: 1, h: 1, d: 0.3 });
  }
  return parts;
}

export const MAPS = { candy, spiral, baseplate };
export const getMap = id => (MAPS[id] ? MAPS[id]() : null);

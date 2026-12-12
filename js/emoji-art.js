// 🎨 Blockhaven's own art instead of emojis.
//
// Every emoji the site uses has a small drawing here (an SVG, 32×32), all in the same chunky sticker style:
// bright flat colours with a dark outline. A watcher (MutationObserver) looks at everything that appears on
// the page and swaps emoji characters for the matching drawing — menus, buttons, game HUDs, chat, DMs, all of it.
// The real emoji stays inside, invisible, so copying text still copies the emoji.
//
// Things drawn on a <canvas> (3D name tags, some 2D games) can't be swapped this way and keep the normal emoji.
//
// How the drawings are made: uppercase helpers draw a shape WITH the dark outline (C circle, E ellipse, R rect,
// P path, Q polygon), lowercase ones draw a flat detail WITHOUT an outline (c, e, r, p, q). Lots of the art comes
// from little "generators" — one function that can draw any animal face, fruit, flower, hand or person from a
// short recipe — so 300+ drawings stay small.

const OL = "#2b2d42";                     // outline colour
const at = (o = "") => o;
const C = (x, y, r, f, o) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${at(o)}/>`;
const E = (x, y, rx, ry, f, o) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${at(o)}/>`;
const R = (x, y, w, h, rx, f, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" ${at(o)}/>`;
const P = (d, f, o) => `<path d="${d}" fill="${f}" ${at(o)}/>`;
const Q = (pts, f, o) => `<polygon points="${pts}" fill="${f}" ${at(o)}/>`;
const N = 'stroke="none"';
const c = (x, y, r, f, o = "") => C(x, y, r, f, N + " " + o);
const e = (x, y, rx, ry, f, o = "") => E(x, y, rx, ry, f, N + " " + o);
const r = (x, y, w, h, rx, f, o = "") => R(x, y, w, h, rx, f, N + " " + o);
const p = (d, f, o = "") => P(d, f, N + " " + o);
const q = (pts, f, o = "") => Q(pts, f, N + " " + o);
const L = (d, w = 1.6, col = OL) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shine = (x, y, s = 1) => e(x, y, 2.2 * s, 1.3 * s, "#fff", `opacity=".55" transform="rotate(-35 ${x} ${y})"`);
const eyes = (y = 15, dx = 4, s = 1.6, cx = 16) => c(cx - dx, y, s, OL) + c(cx + dx, y, s, OL) + c(cx - dx + 0.5, y - 0.6, s * 0.35, "#fff") + c(cx + dx + 0.5, y - 0.6, s * 0.35, "#fff");
const star = (cx, cy, R1, R2, n = 5, rot = -90) => { let s = ""; for (let i = 0; i < n * 2; i++) { const a = (rot + i * 180 / n) * Math.PI / 180, rr = i % 2 ? R2 : R1; s += `${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)} `; } return s; };
const shade = (hex, amt) => { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v + amt * 255))); return "#" + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, "0")).join(""); };

// ---------------------------------------------------------------- generators
/** Round yellow faces. */
function face(mood) {
  let s = C(16, 16, 13, "#fcd34d") + shine(10.5, 9.5);
  const ey = { e: eyes(14, 4.5, 1.8) };
  if (mood === "grin") s += ey.e + P("M9 18 Q16 27 23 18 Z", "#7c2d12") + p("M11 19.5 h10 v1.6 h-10z", "#fff");
  if (mood === "smile") s += ey.e + L("M10.5 19.5 Q16 24.5 21.5 19.5");
  if (mood === "blush") s += L("M9 14 q2.5 -2.5 5 0") + L("M18 14 q2.5 -2.5 5 0") + e(9, 19, 2.4, 1.4, "#f87171", 'opacity=".6"') + e(23, 19, 2.4, 1.4, "#f87171", 'opacity=".6"') + L("M11.5 20 Q16 24 20.5 20");
  if (mood === "yum") s += L("M9 14 q2.5 -2.5 5 0") + L("M18 14 q2.5 -2.5 5 0") + L("M10.5 19.5 Q16 24.5 21.5 19.5") + P("M17 21.5 q3 5 5.5 0z", "#f472b6");
  if (mood === "joy") s += L("M8.5 13 l3.5 1.5 -3.5 1.5") + L("M23.5 13 l-3.5 1.5 3.5 1.5") + P("M9 18 Q16 27 23 18 Z", "#7c2d12") + e(6, 18, 2, 3.5, "#60a5fa") + e(26, 18, 2, 3.5, "#60a5fa");
  if (mood === "sob") s += L("M8.5 14 h5") + L("M18.5 14 h5") + p("M9 15 h3.5 v14 h-3.5z", "#60a5fa", 'opacity=".9"') + p("M19.5 15 h3.5 v14 h-3.5z", "#60a5fa", 'opacity=".9"') + P("M12 22 Q16 18 20 22 Q16 24 12 22Z", "#7c2d12");
  if (mood === "halo") s = E(16, 4.5, 8, 2.6, "none", `stroke="#facc15" stroke-width="2.2"`) + s + L("M9 15 q2.5 -2.5 5 0") + L("M18 15 q2.5 -2.5 5 0") + L("M10.5 20 Q16 25 21.5 20");
  if (mood === "cool") s += P("M6 12 h20 v2 l-1 3.5 q-1 2 -4 2 h-1.5 q-2.5 0 -3 -2.5 l-.5 -1.5 l-.5 1.5 q-.5 2.5 -3 2.5 h-1.5 q-3 0 -4 -2 l-1 -3.5z", "#1f2937") + L("M11.5 21.5 Q16 24 20.5 21");
  if (mood === "hot") s = C(16, 16, 13, "#f87171") + shine(10.5, 9.5) + eyes(14, 4.5, 1.8) + P("M11 20 Q16 18 21 20 Q16 26 11 20Z", "#7c2d12") + p("M14 22 q2 4 4 0z", "#f472b6") + e(26, 9, 1.5, 2.5, "#60a5fa");
  if (mood === "sick") s = C(16, 16, 13, "#bef264") + shine(10.5, 9.5) + L("M9 14 h5") + L("M18 14 h5") + L("M11 21 h10") + R(12, 21, 4, 9, 1.5, "#e5e7eb", `transform="rotate(-25 14 25)"`) + r(13, 26, 2, 3, .6, "#ef4444", `transform="rotate(-25 14 25)"`);
  return s;
}

/** Animal faces from a recipe. b = fur, s = snout/face patch, ears: cat|dog|bun|round|bear|fox|horn|none, plus extras. */
function animal(o) {
  const b = o.b, d = shade(b, -0.12), sn = o.s || shade(b, 0.18);
  let back = "", front = "";
  const ear = (side) => {
    const m = side < 0 ? "" : `transform="translate(32 0) scale(-1 1)"`;
    if (o.ears === "cat") return P("M7 14 L6 3.5 L14.5 9 Z", b, m) + p("M8.3 11 L7.9 6.5 L12 9.2 Z", o.inner || "#fda4af", m);
    if (o.ears === "fox") return P("M6.5 15 L5 3 L15 8.5 Z", b, m) + p("M8 12 L7.2 6.2 L12.4 8.8 Z", "#1f2937", m);
    if (o.ears === "dog") return P("M8 8 Q2 9 3.5 19 Q5.5 22 8.5 17 Z", d, m);
    if (o.ears === "bun") return E(11, 6, 3, 7, b, `transform="rotate(-12 11 6)" ${m}`) + e(11, 6, 1.5, 5, o.inner || "#fda4af", `transform="rotate(-12 11 6)" ${m}`);
    if (o.ears === "round") return C(8, 8.5, 4.2, b, m) + c(8, 8.5, 2.2, o.inner || shade(b, -0.2), m);
    if (o.ears === "bear") return C(8.5, 8.5, 4, b, m) + c(8.5, 8.5, 2, shade(b, -0.18), m);
    if (o.ears === "small") return E(8, 9, 3, 2.6, b, m);
    if (o.ears === "horn") return P("M10 9 Q6 2 4 5 Q6 7 8.5 12 Z", "#e7e5e4", m) + E(6, 13, 3.4, 2, b, m);
    if (o.ears === "deer") return P("M10 8 L7 2 M7 4.5 L4 3 M8.5 4 L10 1.5", "none", `stroke="#a16207" stroke-width="2" stroke-linecap="round" ${m}`) + E(6, 12, 3.4, 2, b, m);
    return "";
  };
  back += ear(-1) + ear(1);
  const head = o.shape === "wide" ? E(16, 18, 13, 11, b) : o.shape === "tall" ? E(16, 17, 10, 12.5, b) : C(16, 17.5, 12, b);
  front += head;
  if (o.mask) front += p(o.mask, o.maskC || "#1f2937");
  if (o.patch) front += o.patch;
  // eyes
  if (o.eyes === "closed") front += L("M9.5 16 q2 -2 4 0") + L("M18.5 16 q2 -2 4 0");
  else if (o.eyes === "big") front += C(11, 15, 3.6, "#fff") + C(21, 15, 3.6, "#fff") + c(11.6, 15.2, 2, OL) + c(20.4, 15.2, 2, OL) + c(12.2, 14.4, .7, "#fff") + c(21, 14.4, .7, "#fff");
  else front += eyes(o.ey || 15.5, o.ex || 4.6, 1.7);
  // snout / beak / nose
  if (o.beak) front += Q(o.beak === "down" ? "13,19 19,19 16,24.5" : "12,20 20,20 16,23.5", o.beakC || "#f59e0b");
  else if (o.snout !== false) {
    front += E(16, 21.5, o.sw || 5.5, o.sh || 4, sn, 'stroke-width="1.2"');
    front += o.pig ? c(14.3, 21.5, 1, "#9d174d") + c(17.7, 21.5, 1, "#9d174d") : E(16, 19.6, 1.9, 1.3, o.nose || OL, N);
    if (!o.pig) front += L("M16 21 v1.4 M13.8 23 q2.2 1.6 4.4 0", 1.2);
  }
  if (o.cheeks) front += e(8.5, 21, 2, 1.2, "#fb7185", 'opacity=".55"') + e(23.5, 21, 2, 1.2, "#fb7185", 'opacity=".55"');
  if (o.top) front += o.top;
  return back + front;
}

/** Fruit / round food: a body with a stem and leaf. */
function fruit(col, o = {}) {
  let s = "";
  const body = o.shape === "berry" ? P("M16 29 Q4 20 7 12 Q10 7 16 9 Q22 7 25 12 Q28 20 16 29Z", col)
    : o.shape === "long" ? E(16, 18, 7, 11.5, col)
    : o.shape === "pear" ? P("M16 7 Q20 7 20 12 Q27 16 25 23 Q22 30 16 29 Q10 30 7 23 Q5 16 12 12 Q12 7 16 7Z", col)
    : C(16, 18.5, 10.5, col);
  s += body;
  if (o.seeds) for (const [x, y] of [[12, 15], [18, 14], [15, 20], [20, 20], [11, 21], [16, 25]]) s += e(x, y, .7, 1.1, o.seeds);
  if (o.stripes) s += L("M10 10 Q8 19 11 27 M16 8 V29 M22 10 Q24 19 21 27", 1.4, shade(col, -0.2));
  s += shine(11.5, 13);
  if (o.leaf !== false) s += L("M16 9 Q16.5 5.5 18.5 4", 1.8, "#7c4a1e") + P("M17.5 7 Q22 2.5 26 5.5 Q22 9.5 17.5 7Z", o.leafC || "#22c55e");
  if (o.crown) s += Q("10,9 13,6 16,9 19,6 22,9 16,12", "#22c55e");
  return s;
}

/** Flowers: n petals around a centre. */
function flower(petal, mid = "#facc15", n = 6, o = {}) {
  let s = o.stem !== false ? L("M16 18 V30", 2.2, "#15803d") + P("M16 25 Q10 21 8 24 Q12 27 16 25Z", "#22c55e") : "";
  for (let i = 0; i < n; i++) { const a = i * 360 / n; s += E(16, o.stem !== false ? 9.5 : 10, 3.6, 5.4, petal, `transform="rotate(${a} 16 ${o.stem !== false ? 13.5 : 16}) translate(0 ${o.stem !== false ? -0.5 : -2})"`); }
  s += C(16, o.stem !== false ? 13.5 : 16, 3.4, mid);
  return s;
}

/** Blocky people (Roblox-style). pose = arm angles etc. */
function person(o = {}) {
  const skin = o.skin || "#fcd9a8", shirt = o.shirt || "#3b82f6", pants = o.pants || "#374151";
  const al = o.al ?? 0, ar = o.ar ?? 0, ll = o.ll ?? 0, lr = o.lr ?? 0, lean = o.lean || 0;
  let s = `<g transform="rotate(${lean} 16 18)">`;
  s += R(10.5, 21, 4.8, 9, 1, pants, `transform="rotate(${ll} 13 21)"`) + R(16.7, 21, 4.8, 9, 1, pants, `transform="rotate(${lr} 19 21)"`);
  s += R(5.6, 12, 4.6, 9, 1.5, o.armC || skin, `transform="rotate(${al} 8 13)"`) + R(22, 12, 4.6, 9, 1.5, o.armC || skin, `transform="rotate(${ar} 24 13)"`);
  s += R(10, 11.5, 12, 10.5, 1.5, shirt);
  s += R(11, 1.8, 10, 9.6, 3, skin);
  if (o.face !== false) s += c(14, 6.4, 0.9, OL) + c(18, 6.4, 0.9, OL) + L("M14.2 8.6 Q16 9.8 17.8 8.6", 1);
  if (o.extra) s += o.extra;
  return s + "</g>";
}

/** Hands. kind: wave | open | point | up | fist | rock | clap | raise | flat */
function hand(kind, col = "#fcd34d") {
  const d = shade(col, -0.15);
  if (kind === "fist") return R(7, 9, 18, 15, 5, col) + L("M11.5 9.5 v5 M16 9.5 v5 M20.5 9.5 v5", 1.3) + P("M7.5 15 Q4 15 5 19 Q6 22 10 21", col);
  if (kind === "point") return P("M5 13 H20 Q23 13 23 15.5 Q23 18 20 18 H15", col) + R(8, 13, 11, 14, 4, col) + L("M11 17.5 h6 M11 21 h6", 1.2);
  if (kind === "up") return R(13, 2.5, 5.5, 14, 2.7, col) + R(8, 12, 16, 15, 5, col) + L("M12 17 h9 M12 20.5 h9", 1.2);
  if (kind === "rock") return R(7, 3, 5, 14, 2.5, col) + R(21, 3, 5, 14, 2.5, col) + R(7, 12, 19, 15, 5, col) + L("M11.5 17 h11 M11.5 20.5 h11", 1.2);
  if (kind === "flat") return P("M3 19 Q3 13 9 13 H25 Q29 13 29 16 Q29 19 25 19 H24 Q27 21 25 23 H10 Q3 23 3 19Z", col) + L("M24 16 H14 M24 19 H14", 1.2);
  if (kind === "pray") return P("M10 29 L14 9 Q16 6 18 9 L22 29Z", col) + L("M16 9 V28", 1.3);
  // open / wave / raise: 4 fingers and a thumb
  let s = "";
  for (const [x, h] of [[8.2, 11], [12.6, 13], [17, 13], [21.4, 11]]) s += R(x, 14 - h + 2, 4.2, h + 4, 2.1, col);
  s += P("M7.5 15 Q3 13 3.2 17.5 Q4 21 8.5 23", col) + R(7.5, 13.5, 18.5, 14.5, 5, col) + L("M12 19 q4 3 9 0", 1.2, d);
  if (kind === "wave") s = `<g transform="rotate(-18 16 18)">${s}</g>` + L("M26 5 q2.5 2 2.5 5 M28.5 3 q3 3 3 7", 1.6);
  return s;
}

const coin = (x = 16, y = 16, R0 = 12) => C(x, y, R0, "#fbbf24") + C(x, y, R0 * 0.72, "#f59e0b", 'stroke-width="1.2"') + p(`M${x - 2} ${y - 4} h4 l-1 8 h-2z`, "#fde68a") + shine(x - R0 * 0.45, y - R0 * 0.45, R0 / 12);
const dot = (col) => C(16, 16, 11, col) + shine(11.5, 11);
const square = (col) => R(5, 5, 22, 22, 5, col) + shine(10, 10);
const arrow = (rot, col = "#38bdf8") => `<g transform="rotate(${rot} 16 16)">${Q("16,3 28,16 21,16 21,29 11,29 11,16 4,16", col)}</g>`;
const bubble = (col = "#fff", tail = "l") => P(tail === "l" ? "M5 6 H27 Q29 6 29 8.5 V20 Q29 22.5 27 22.5 H13 L7 28 L8.5 22.5 H5 Q3 22.5 3 20 V8.5 Q3 6 5 6Z" : "M5 6 H27 Q29 6 29 8.5 V20 Q29 22.5 27 22.5 H23.5 L25 28 L19 22.5 H5 Q3 22.5 3 20 V8.5 Q3 6 5 6Z", col);
const gem = (col) => Q("9,5 23,5 29,12 16,28 3,12", col) + q("9,5 13,12 3,12", "#fff", 'opacity=".35"') + q("13,12 19,12 16,28", "#fff", 'opacity=".2"') + L("M3 12 H29 M9 5 L13 12 L16 5 L19 12 L23 5 M13 12 L16 28 L19 12", 1.1);
const box = (col, lid) => P("M4 12 L16 7 L28 12 V24 L16 29 L4 24Z", col) + p("M16 17 L28 12 V24 L16 29Z", shade(col, -0.15)) + L("M4 12 L16 17 L28 12 M16 17 V29") + (lid || "");
const medal = (col, n) => Q("9,2 15,2 18,12 12,12", "#3b82f6") + Q("17,2 23,2 20,12 14,12", "#ef4444") + C(16, 20, 9, col) + C(16, 20, 6, shade(col, 0.12), 'stroke-width="1"') + `<text x="16" y="23.5" text-anchor="middle" font-size="9" font-weight="900" fill="${OL}" font-family="system-ui">${n}</text>`;

// ---------------------------------------------------------------- the drawings
const ART = {
  // ----- the ones used most -----
  "👑": Q("4,11 10,17 16,6 22,17 28,11 25,26 7,26", "#fbbf24") + R(6, 24, 20, 4, 1.5, "#f59e0b") + c(16, 6, 2, "#f43f5e") + c(4, 11, 1.8, "#38bdf8") + c(28, 11, 1.8, "#38bdf8") + c(16, 19, 2.2, "#f43f5e") + c(10, 21, 1.3, "#38bdf8") + c(22, 21, 1.3, "#38bdf8"),
  "🪙": coin(),
  "🥚": E(16, 17.5, 9.5, 12, "#fef3c7") + p("M8 20 l3 -2.5 3 2.5 3 -2.5 3 2.5 3 -2.5 1.5 1.5", "none", `stroke="#f59e0b" stroke-width="1.6" fill="none"`) + c(12, 13, 1.3, "#93c5fd") + c(19, 24, 1.1, "#93c5fd") + c(20, 11, 1, "#fca5a5") + shine(12, 10.5),
  "🔒": L("M10 14 V10 Q10 4 16 4 Q22 4 22 10 V14", 2.6) + R(6.5, 13.5, 19, 15, 3.5, "#fbbf24") + c(16, 19.5, 2.3, OL) + r(15, 20, 2, 4.5, 1, OL),
  "🔓": L("M10 14 V10 Q10 4 16 4 Q21 4 22 8", 2.6) + R(6.5, 13.5, 19, 15, 3.5, "#fbbf24") + c(16, 19.5, 2.3, OL) + r(15, 20, 2, 4.5, 1, OL),
  "💎": gem("#38bdf8"),
  "💠": Q("16,3 29,16 16,29 3,16", "#38bdf8") + Q("16,9 23,16 16,23 9,16", "#bae6fd", 'stroke-width="1.2"'),
  "✨": Q(star(13, 15, 10, 3, 4), "#fde047") + Q(star(25, 7, 5, 1.6, 4), "#fde047", 'stroke-width="1.2"') + Q(star(25, 24, 4, 1.4, 4), "#fde047", 'stroke-width="1.2"'),
  "⚠": P("M16 3.5 L29.5 27 H2.5Z", "#fbbf24") + r(14.6, 11, 2.8, 9, 1.4, OL) + c(16, 23.3, 1.7, OL),
  "🌍": C(16, 16, 13, "#38bdf8") + p("M9 7 Q14 6 14 10 Q11 12 12 15 Q9 18 6 15 Q4 10 9 7Z M18 14 Q24 12 26 17 Q25 23 20 25 Q18 21 20 19 Q17 17 18 14Z M14 22 Q16 23 15 27 Q12 26 12 24Z", "#4ade80") + shine(9.5, 8.5),
  "🌐": C(16, 16, 13, "#60a5fa") + L("M3 16 H29 M16 3 Q8 16 16 29 M16 3 Q24 16 16 29 M5.5 9.5 H26.5 M5.5 22.5 H26.5", 1.3),
  "🌱": L("M16 29 V15", 2.4, "#15803d") + P("M16 17 Q6 18 4 9 Q13 7 16 17Z", "#4ade80") + P("M16 15 Q18 5 28 5 Q27 14 16 15Z", "#22c55e") + p("M3 29 H29 V30.5 H3Z", "#a16207"),
  "❌": `<g transform="rotate(45 16 16)">${R(13, 3, 6, 26, 2.5, "#ef4444")}${R(3, 13, 26, 6, 2.5, "#ef4444")}${r(13.4, 13.4, 5.2, 5.2, 0, "#ef4444")}</g>`,
  "🎁": R(4, 14, 24, 14, 2, "#ef4444") + R(3, 9.5, 26, 6, 2, "#f87171") + r(14, 9.5, 4, 18.5, 0, "#facc15") + L("M14 9.5 V28 M18 9.5 V28", 1.2) + P("M16 9.5 Q9 2 7.5 6 Q7 9 16 9.5 Q25 9 24.5 6 Q23 2 16 9.5Z", "#facc15"),
  "🤝": P("M2 12 L9 9 L15 12 L21 9 L30 12 V19 L23 25 Q20 27 17 24 L9 18 L2 19Z", "#fcd34d") + L("M9 18 L13 21 M12 16 L16.5 19.5 M15 14 L19.5 17.5 M15 12 L11 15 Q9.5 16.5 11 17", 1.4) + r(1, 11, 4, 9, 1, "#3b82f6") + r(27, 11, 4, 9, 1, "#ef4444"),
  "🐾": C(16, 21, 6.5, "#f472b6") + E(8, 13, 3, 3.8, "#f472b6") + E(13.5, 8, 3, 3.8, "#f472b6") + E(19.5, 8, 3, 3.8, "#f472b6") + E(25, 13, 3, 3.8, "#f472b6"),
  "✅": R(3.5, 3.5, 25, 25, 6, "#22c55e") + L("M9 16.5 L14 21.5 L23.5 11", 3.2, "#fff"),
  "👥": `<g transform="translate(9 -1) scale(.75)">${person({ shirt: "#a78bfa" })}</g><g transform="translate(-3 4) scale(.85)">${person({ shirt: "#3b82f6" })}</g>`,
  "👤": C(16, 10, 6.5, "#94a3b8") + P("M4 29 Q4 18 16 18 Q28 18 28 29Z", "#94a3b8"),
  "🧱": R(2.5, 7, 27, 18, 2, "#f59e0b") + R(5.5, 3.5, 7, 5, 2, "#fbbf24") + R(19.5, 3.5, 7, 5, 2, "#fbbf24") + r(2.5, 20, 27, 5, 2, "#d97706") + shine(8, 11),
  "🏆": P("M8 4 H24 V12 Q24 21 16 21 Q8 21 8 12Z", "#fbbf24") + L("M8 7 Q2 7 3.5 12 Q5 16 9 15 M24 7 Q30 7 28.5 12 Q27 16 23 15", 2) + R(14, 20, 4, 4, 0, "#f59e0b") + R(9, 24, 14, 5, 1.5, "#a16207") + shine(12.5, 9),
  "⚙": `<g>${Q(star(16, 16, 13, 10, 8, -90), "#94a3b8")}${C(16, 16, 8, "#cbd5e1")}${C(16, 16, 3.5, "#64748b")}</g>`,
  "🗑": R(7, 9, 18, 20, 2.5, "#94a3b8") + R(5, 6, 22, 4, 1.5, "#cbd5e1") + R(13, 3, 6, 3.5, 1.2, "#cbd5e1") + L("M12 13 V25 M16 13 V25 M20 13 V25", 1.4),
  "🎒": R(7, 8, 18, 21, 6, "#ef4444") + L("M12 8 Q12 3 16 3 Q20 3 20 8", 2) + R(10, 18, 12, 8, 2.5, "#f87171") + r(15, 16.5, 2, 3, 1, "#fbbf24"),
  "⚡": Q("19,2 6,18 14.5,18 12,30 26,12 17.5,12 21,2", "#facc15"),
  "🛒": L("M3 5 H7 L10.5 21 H25 L28 10 H8.5", 2.2) + p("M8.5 10 H28 L25 21 H10.5Z", "#60a5fa") + C(12, 26, 2.4, "#475569") + C(23, 26, 2.4, "#475569"),
  "💰": P("M11 8 Q16 11 21 8 L23 10 Q30 17 28 23 Q26 29 16 29 Q6 29 4 23 Q2 17 9 10Z", "#fbbf24") + P("M11 8 Q9 3 12 3 L16 5 L20 3 Q23 3 21 8Z", "#f59e0b") + L("M10 9 Q16 12 22 9", 1.4) + `<text x="16" y="25" text-anchor="middle" font-size="11" font-weight="900" fill="#92400e" font-family="system-ui">$</text>`,
  "💵": R(2, 8, 28, 16, 2.5, "#4ade80") + C(16, 16, 4.5, "#86efac", 'stroke-width="1.2"') + c(6.5, 12.5, 1.5, "#16a34a") + c(25.5, 19.5, 1.5, "#16a34a") + `<text x="16" y="19.3" text-anchor="middle" font-size="8.5" font-weight="900" fill="#166534" font-family="system-ui">$</text>`,
  "📦": box("#d6a35c", r(14.5, 7.6, 3, 4, 0, "#fde68a", 'transform="skewY(-22) translate(0 6)"')),
  "🤖": L("M16 7 V3", 1.8) + C(16, 3, 1.8, "#f43f5e") + R(5, 7, 22, 17, 5, "#94a3b8") + R(8.5, 11, 15, 8, 3, "#1e293b") + c(12.5, 15, 1.8, "#22d3ee") + c(19.5, 15, 1.8, "#22d3ee") + R(2, 12, 3, 7, 1.2, "#64748b") + R(27, 12, 3, 7, 1.2, "#64748b") + R(10, 24, 12, 5, 1.5, "#64748b"),
  "♻": `<g fill="#22c55e">${[0, 120, 240].map(a => `<g transform="rotate(${a} 16 17)">${Q("10,8 16,3 19,9 16.5,9 13,15 9.5,13", "#22c55e")}</g>`).join("")}</g>`,
  "📋": R(6, 5, 20, 25, 3, "#d6a35c") + R(9, 9, 14, 18, 1.5, "#fff", 'stroke-width="1.2"') + R(11.5, 2.5, 9, 5, 2, "#94a3b8") + L("M12 14 H20 M12 18 H20 M12 22 H17", 1.3),
  "❓": `<text x="16" y="27" text-anchor="middle" font-size="27" font-weight="900" fill="#ef4444" stroke="${OL}" stroke-width="1.4" paint-order="stroke" font-family="system-ui">?</text>`,
  "✋": hand("open"),
  "🔥": P("M16 30 Q5 29 6 19 Q7 12 12 8 Q12 13 15 14 Q14 7 19 2 Q20 9 24 13 Q28 18 26 23 Q24 30 16 30Z", "#f97316") + p("M16 29 Q10 28 11 22 Q12 18 15 17 Q15 20 17 21 Q18 17 20 15 Q23 20 21 25 Q20 29 16 29Z", "#fde047"),
  "⛏": L("M7 27 L22 12", 3.4, "#a16207") + P("M6 9 Q16 0 29 10 Q22 7 19 9 L15 13 Q12 9 6 9Z", "#94a3b8"),
  "🏠": Q("16,3 30,15 26,15 26,29 6,29 6,15 2,15", "#f87171") + R(6, 15, 20, 14, 0, "#fde68a") + R(13, 20, 6, 9, 1, "#a16207") + R(8, 17.5, 4, 4, 1, "#7dd3fc", 'stroke-width="1.1"') + R(20, 17.5, 4, 4, 1, "#7dd3fc", 'stroke-width="1.1"'),
  "🏡": Q("16,4 29,15 25,15 25,27 7,27 7,15 3,15", "#f87171") + R(7, 15, 18, 12, 0, "#fde68a") + R(13.5, 19, 5, 8, 1, "#a16207") + C(4, 24, 3, "#22c55e") + C(28, 24, 3, "#22c55e") + p("M1 27 H31 V30 H1Z", "#4ade80"),
  "✉": R(3, 7, 26, 18, 3, "#fff") + L("M3.5 8 L16 18 L28.5 8", 1.6),
  "📨": R(3, 9, 26, 18, 3, "#fff") + L("M3.5 10 L16 20 L28.5 10", 1.6) + L("M1 4 H8 M2 7 H6", 1.6, "#60a5fa"),
  "💾": R(4, 4, 24, 24, 3, "#3b82f6") + R(9, 4, 13, 8, 1, "#cbd5e1") + r(17, 5.5, 3, 5, 0.5, "#475569") + R(8, 16, 16, 12, 1.5, "#f8fafc"),
  "👋": hand("wave"),
  "🚶": person({ al: 25, ar: -25, ll: -20, lr: 20 }),
  "🏃": person({ al: 60, ar: -55, ll: -35, lr: 30, lean: 12, shirt: "#ef4444" }),
  "🧍": person({ shirt: "#22c55e" }),
  "🟢": dot("#22c55e"), "⚫": dot("#1f2937"), "⚪": dot("#f8fafc"), "🟣": dot("#a855f7"), "🔵": dot("#3b82f6"),
  "🟥": square("#ef4444"), "🟩": square("#22c55e"), "🟦": square("#3b82f6"),
  "☄": P("M4 4 L22 16 Q27 21 23 25 Q19 29 15 24Z", "#fdba74", 'opacity=".9"') + C(21, 21, 7, "#a8a29e") + c(19, 19, 1.6, "#78716c") + c(23.5, 23, 1.3, "#78716c"),
  "⭐": Q(star(16, 16.5, 14, 6), "#facc15") + shine(12, 11),
  "🌟": Q(star(16, 16.5, 14, 6), "#fde047") + c(16, 16.5, 4, "#fff", 'opacity=".7"') + L("M2 4 l2 2 M30 4 l-2 2 M16 1 v2", 1.4, "#facc15"),
  "💬": bubble("#fff") + c(10, 14.5, 1.6, OL) + c(16, 14.5, 1.6, OL) + c(22, 14.5, 1.6, OL),
  "💭": C(17, 13, 10, "#fff") + C(7, 25, 2.6, "#fff") + C(3.5, 29, 1.5, "#fff"),
  "🎡": C(16, 14, 11, "none", 'stroke-width="2"') + L("M16 3 V25 M5 14 H27 M8 6 L24 22 M24 6 L8 22", 1.2) + [0, 60, 120, 180, 240, 300].map(a => c(16 + Math.cos(a * Math.PI / 180) * 11, 14 + Math.sin(a * Math.PI / 180) * 11, 2.2, ["#f43f5e", "#fbbf24", "#22c55e", "#38bdf8", "#a855f7", "#fb923c"][a / 60])).join("") + Q("16,14 9,30 23,30", "#94a3b8"),
  "🌈": [["#ef4444", 14], ["#f97316", 12], ["#facc15", 10], ["#22c55e", 8], ["#3b82f6", 6], ["#a855f7", 4]].map(([col, rr]) => `<path d="M${16 - rr} 26 A${rr} ${rr} 0 0 1 ${16 + rr} 26" fill="none" stroke="${col}" stroke-width="2.3"/>`).join("") + E(5, 26, 4, 2.6, "#fff") + E(27, 26, 4, 2.6, "#fff"),
  "🎉": P("M3 29 L10 9 L23 22Z", "#facc15") + L("M6 21 L13 24 M8 15 L18 20", 1.3, "#ef4444") + L("M14 6 Q16 2 19 4 M22 9 Q26 7 28 10 M24 15 Q27 15 28 18", 1.6, "#3b82f6") + c(19, 9, 1.5, "#ec4899") + c(27, 4, 1.3, "#22c55e") + c(29, 14, 1.2, "#f97316"),
  "🎊": C(16, 12, 9, "#ec4899") + p("M7 12 H25", "none", `stroke="${OL}" stroke-width="1.4"`) + L("M10 21 l-2 5 M16 21 v7 M22 21 l2 5", 1.6, "#facc15") + c(5, 26, 1.3, "#22c55e") + c(27, 28, 1.3, "#3b82f6"),
  "🔬": L("M10 28 H26 M14 28 Q14 22 19 21", 2.2) + R(14, 3, 6, 16, 1.5, "#94a3b8", 'transform="rotate(-25 17 11)"') + R(13, 17, 10, 4, 1.5, "#64748b") + C(22, 23, 3, "#38bdf8", 'stroke-width="1.2"'),
  "⚗": L("M13 3 H19 M14 3 V11 L5 26 Q4 29 8 29 H24 Q28 29 27 26 L18 11 V3", 1.8) + p("M8.5 21 H23.5 L26 26.5 Q26.5 28 24 28 H8 Q5.5 28 6 26.5Z", "#a855f7"),
  "🧪": R(12, 3, 8, 26, 4, "#e0f2fe") + p("M12.8 16 H19.2 V25 Q19.2 28.2 16 28.2 Q12.8 28.2 12.8 25Z", "#4ade80") + R(10.5, 2, 11, 3, 1.2, "#94a3b8"),
  "⚔": `<g transform="rotate(45 16 16)">${R(14.5, 2, 3, 20, 1, "#cbd5e1")}${R(10, 21, 12, 2.6, 1, "#a16207")}${R(14.5, 23, 3, 6, 1, "#7c4a1e")}</g><g transform="rotate(-45 16 16)">${R(14.5, 2, 3, 20, 1, "#e2e8f0")}${R(10, 21, 12, 2.6, 1, "#a16207")}${R(14.5, 23, 3, 6, 1, "#7c4a1e")}</g>`,
  "🗡": `<g transform="rotate(45 16 16)">${P("M14 2 L16 0 L18 2 V20 H14Z", "#e2e8f0")}${R(10, 20, 12, 3, 1, "#a16207")}${R(14.5, 23, 3, 7, 1, "#7c4a1e")}</g>`,
  "🔪": `<g transform="rotate(-40 16 16)">${P("M13 3 Q19 6 18 19 H13Z", "#e2e8f0")}${R(12.5, 19, 6, 10, 2, "#1f2937")}</g>`,
  "🪓": L("M9 29 L22 6", 3, "#a16207") + P("M18 4 Q27 3 29 12 Q24 11 21 14 L17 11Z", "#94a3b8"),
  "🔫": P("M3 9 H27 V15 H13 L11 24 Q10 27 7 26 L5 25 Q4 24 5 21 L7 15 H3Z", "#64748b") + r(23, 7, 3, 2.5, .5, "#475569") + L("M13 15 Q14 19 17 18", 1.4),
  "🪑": R(8, 3, 16, 14, 2, "#c2793c") + R(6, 16, 20, 4, 1.5, "#d6a35c") + L("M8 20 V29 M24 20 V29", 2.6, "#7c4a1e"),
  "🫳": hand("flat"),
  "😀": face("grin"), "🙂": face("smile"), "😊": face("blush"), "😋": face("yum"), "😂": face("joy"), "😭": face("sob"),
  "😇": face("halo"), "😎": face("cool"), "🥵": face("hot"), "🤒": face("sick"),
  "📁": P("M3 8 Q3 5 6 5 H12 L15 8 H26 Q29 8 29 11 V25 Q29 28 26 28 H6 Q3 28 3 25Z", "#fbbf24") + r(3, 12, 26, 2, 0, "#f59e0b"),
  "💪": P("M8 29 Q3 22 6 14 L9 6 Q11 3 14 5 L15 9 Q18 9 18 12 Q24 9 28 14 Q31 20 26 25 Q20 30 8 29Z", "#fcd34d") + L("M17 12 Q14 16 18 20", 1.3),
  "🍀": [0, 90, 180, 270].map(a => `<g transform="rotate(${a} 16 14)">${C(11.5, 9.5, 5, "#22c55e")}</g>`).join("") + L("M16 15 Q18 23 23 29", 2.2, "#15803d"),
  "🌌": R(2, 4, 28, 24, 5, "#1e1b4b") + e(16, 16, 12, 4.5, "#a855f7", 'opacity=".7" transform="rotate(-25 16 16)"') + e(16, 16, 7, 2.5, "#f0abfc", 'opacity=".8" transform="rotate(-25 16 16)"') + c(7, 9, .9, "#fff") + c(25, 8, 1.1, "#fff") + c(23, 24, .9, "#fff") + c(9, 23, .8, "#fff"),
  "🚨": R(5, 26, 22, 4, 1.5, "#64748b") + P("M8 26 V17 Q8 8 16 8 Q24 8 24 17 V26Z", "#ef4444") + e(13, 15, 2, 3.5, "#fecaca") + L("M3 6 L6 9 M29 6 L26 9 M16 2 V5", 1.8, "#ef4444"),
  "💧": P("M16 3 Q26 15 25 21 Q24 29 16 29 Q8 29 7 21 Q6 15 16 3Z", "#38bdf8") + shine(12, 19),
  "💦": P("M11 6 Q19 15 18 20 Q17 26 11 26 Q5 26 4.5 20 Q4 15 11 6Z", "#38bdf8") + P("M23 12 Q29 19 28.5 22.5 Q28 27 23.5 27 Q19 27 18.6 22.5 Q18.3 19 23 12Z", "#7dd3fc"),
  "🔄": `<path d="M26 12 A11 11 0 0 0 6 13" fill="none" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="round"/><path d="M6 20 A11 11 0 0 0 26 19" fill="none" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="round"/>` + q("22,10 29,10 28,4", "#38bdf8") + q("10,22 3,22 4,28", "#38bdf8"),
  "📍": P("M16 30 Q6 19 6 12 Q6 3 16 3 Q26 3 26 12 Q26 19 16 30Z", "#ef4444") + C(16, 12, 3.8, "#fff"),
  "🛴": L("M8 26 H24 L22 5 H27", 2.4, "#3b82f6") + C(8, 26, 3, "#475569") + C(25, 26, 3, "#475569"),
  "💃": person({ al: -130, ar: 40, ll: 10, lr: -25, shirt: "#ec4899", pants: "#ec4899", lean: -6 }),
  "🕺": person({ al: -150, ar: 30, ll: -10, lr: 25, shirt: "#a855f7", lean: 6 }),
};

// ----- animals -----
Object.assign(ART, {
  "🐶": animal({ b: "#e0a86b", ears: "dog", s: "#fde7c8" }),
  "🦮": animal({ b: "#f0c27b", ears: "dog", s: "#fff1d6" }) + R(4, 26, 24, 3, 1.5, "#ef4444"),
  "🐱": animal({ b: "#fdba74", ears: "cat", s: "#fff7ed", top: L("M3 19 H9 M3 22.5 H9 M23 19 H29 M23 22.5 H29", 1) + p("M14 7 l1 3 l1 -3 l1 3 l1 -3", "none", 'stroke="#c2410c" stroke-width="1.2" fill="none"') }),
  "🐈": animal({ b: "#9ca3af", ears: "cat", s: "#e5e7eb", top: L("M3 19 H9 M3 22.5 H9 M23 19 H29 M23 22.5 H29", 1) }),
  "🐰": animal({ b: "#f5f5f4", ears: "bun", s: "#fff", cheeks: true }),
  "🐇": animal({ b: "#d6c4a8", ears: "bun", s: "#f5ede0", inner: "#f9a8d4" }),
  "🦊": animal({ b: "#f97316", ears: "fox", s: "#fff7ed", sw: 7, sh: 4.6 }),
  "🦉": animal({ b: "#a16207", ears: "small", eyes: "big", beak: "down", snout: false, patch: e(16, 24, 7, 4, "#fde68a") }),
  "🐷": animal({ b: "#f9a8d4", ears: "small", s: "#fbcfe8", pig: true, cheeks: true }),
  "🐭": animal({ b: "#cbd5e1", ears: "round", inner: "#f9a8d4", s: "#e2e8f0", sw: 4, sh: 3 }),
  "🐁": animal({ b: "#a8a29e", ears: "round", inner: "#f9a8d4", s: "#d6d3d1", sw: 4, sh: 3 }),
  "🐹": animal({ b: "#fbbf24", ears: "round", inner: "#fde68a", s: "#fff7ed", cheeks: true, shape: "wide" }),
  "🐮": animal({ b: "#fff", ears: "horn", s: "#fbcfe8", pig: true, patch: p("M6 12 Q9 8 13 11 Q12 15 8 15Z M21 9 Q26 10 25 14 Q22 15 20 12Z", "#1f2937"), shape: "wide" }),
  "🦝": animal({ b: "#9ca3af", ears: "cat", inner: "#4b5563", s: "#f3f4f6", mask: "M5 16 Q8 11 13 14 L16 16 L19 14 Q24 11 27 16 Q24 20 19 18 L16 17 L13 18 Q8 20 5 16Z" }),
  "🐻": animal({ b: "#a16207", ears: "bear", s: "#e7c49b" }),
  "🐻‍❄": animal({ b: "#f8fafc", ears: "bear", s: "#fff" }),
  "🐼": animal({ b: "#fff", ears: "bear", s: "#fff", patch: e(11, 15.5, 3.3, 4, "#1f2937", 'transform="rotate(-20 11 15.5)"') + e(21, 15.5, 3.3, 4, "#1f2937", 'transform="rotate(20 21 15.5)"') }).replace(/#a16207|#8a5308/g, "#1f2937"),
  "🐨": animal({ b: "#9ca3af", ears: "round", inner: "#e5e7eb", snout: false, top: E(16, 20, 3.5, 4.5, "#374151") }),
  "🐯": animal({ b: "#fb923c", ears: "bear", s: "#fff7ed", patch: L("M16 6 V10 M11 7 L12.5 10 M21 7 L19.5 10 M5 15 H8 M24 15 H27 M5.5 19 H8.5 M23.5 19 H26.5", 1.6) }),
  "🐺": animal({ b: "#94a3b8", ears: "fox", s: "#e2e8f0", sw: 6.5 }),
  "🐒": animal({ b: "#92400e", ears: "round", inner: "#fcd9a8", snout: false, patch: E(16, 18.5, 8, 7.5, "#fcd9a8") + E(16, 22, 4, 2, "#e7b98a") }),
  "🦍": animal({ b: "#374151", ears: "small", snout: false, patch: E(16, 19, 8, 7, "#6b7280") + E(16, 22.5, 4.5, 2.2, "#4b5563") }),
  "🐸": C(10, 9, 5, "#4ade80") + C(22, 9, 5, "#4ade80") + E(16, 19, 13, 10, "#4ade80") + C(10, 9, 3, "#fff") + C(22, 9, 3, "#fff") + c(10.5, 9.5, 1.6, OL) + c(21.5, 9.5, 1.6, OL) + L("M9 21 Q16 26 23 21", 1.5) + e(7, 19, 2, 1.2, "#fb7185", 'opacity=".5"') + e(25, 19, 2, 1.2, "#fb7185", 'opacity=".5"'),
  "🦌": animal({ b: "#b45309", ears: "deer", s: "#fde7c8", nose: "#1f2937" }),
  "🐤": animal({ b: "#fde047", ears: "none", beak: "flat", snout: false, cheeks: true, top: P("M14 6 Q16 1 18 6", "#fde047") }),
  "🐣": P("M5 18 Q5 6 16 6 Q27 6 27 18Z", "#fde047") + eyes(14, 4, 1.6) + Q("13,16.5 19,16.5 16,20", "#f59e0b") + P("M3 17 L8 21 L12 17 L16 21 L20 17 L24 21 L29 17 V24 Q29 30 16 30 Q3 30 3 24Z", "#fef3c7"),
  "🐔": animal({ b: "#fff", ears: "none", beak: "down", snout: false, top: P("M12 6 Q12 2 14.5 3 Q16 0.5 17.5 3 Q20 2 20 6Z", "#ef4444") + e(16, 26.5, 1.8, 2.6, "#ef4444") }),
  "🐓": animal({ b: "#f59e0b", ears: "none", beak: "down", snout: false, top: P("M11 7 Q10 1 13.5 2.5 Q16 -0.5 18.5 2.5 Q22 1 21 7Z", "#dc2626") + e(16, 26.5, 2, 2.8, "#dc2626") }),
  "🦆": animal({ b: "#16a34a", ears: "none", beak: "flat", beakC: "#f59e0b", snout: false, patch: p("M6 24 Q16 29 26 24 V27 Q16 31 6 27Z", "#fff") }),
  "🐧": E(16, 17, 11, 13, "#1f2937") + E(16, 19, 7.5, 9.5, "#fff", N) + C(12, 13, 2.2, "#fff", N) + C(20, 13, 2.2, "#fff", N) + c(12.4, 13.3, 1.1, OL) + c(19.6, 13.3, 1.1, OL) + Q("13.5,16 18.5,16 16,19.5", "#f59e0b") + E(11, 29, 3, 1.5, "#f59e0b") + E(21, 29, 3, 1.5, "#f59e0b"),
  "🦜": animal({ b: "#22c55e", ears: "none", beak: "down", beakC: "#fbbf24", snout: false, top: P("M10 8 Q14 -1 20 3 Q17 4 16 8Z", "#ef4444") + p("M8 22 Q16 30 24 22 V25 Q16 31 8 25Z", "#3b82f6") }),
  "🦚": `<g>${[-60, -35, -10, 15, 40, 65].map(a => `<g transform="rotate(${a} 16 24)">${E(16, 9, 3.4, 8, "#14b8a6")}${c(16, 5, 1.8, "#1d4ed8")}</g>`).join("")}</g>` + E(16, 22, 4.5, 6, "#2563eb") + C(16, 14, 3.4, "#2563eb") + c(16.8, 13.4, .8, "#fff") + Q("18.5,14 22,15 18.5,16", "#f59e0b"),
  "🦭": E(16, 20, 13, 9, "#94a3b8") + C(16, 14, 8, "#94a3b8") + eyes(13, 3.2, 1.5) + E(16, 17, 3, 2, "#cbd5e1", N) + c(16, 16, .9, OL) + L("M10 17 H5 M10 19 H5.5 M22 17 H27 M22 19 H26.5", .9),
  "🦦": animal({ b: "#8b5a2b", ears: "small", s: "#e7c49b", sw: 6, sh: 4.5 }),
  "🦫": animal({ b: "#7c4a1e", ears: "small", s: "#b07a4a", top: r(14.5, 24, 3, 3.5, .5, "#fff", `stroke="${OL}" stroke-width=".8"`) }),
  "🦔": P("M4 24 Q3 10 16 8 Q29 8 29 22 Q29 27 22 27 H8 Q4 27 4 24Z", "#92400e") + L("M7 14 L4 10 M11 10 L9 5 M16 9 L16 4 M21 10 L23 5 M25 14 L29 10 M27 19 L31 18", 1.6) + E(23, 22, 7, 5.5, "#f5d0a9") + c(22, 20.5, 1.2, OL) + c(29.5, 22.5, 1.3, OL),
  "🦡": animal({ b: "#6b7280", ears: "small", s: "#d1d5db", patch: p("M14 5 H18 V20 H14Z", "#fff") }),
  "🐎": P("M6 29 Q5 18 10 13 L12 5 Q13 2 16 4 L20 6 Q26 8 28 15 Q29 19 26 20 Q22 19 20 16 Q18 22 22 29Z", "#a16207") + P("M12 5 Q8 12 9 20 L12 14Z", "#3f2a13") + c(21, 10, 1.3, OL),
  "🦄": P("M6 29 Q5 18 10 13 L12 5 Q13 2 16 4 L20 6 Q26 8 28 15 Q29 19 26 20 Q22 19 20 16 Q18 22 22 29Z", "#fdf4ff") + P("M12 5 Q7 11 9 21 L12 14Z", "#e879f9") + Q("17,5 25,0 20,8", "#fbbf24") + c(21, 10, 1.3, OL),
  "🐉": P("M3 26 Q9 18 14 22 Q17 12 24 11 L23 6 L27 9 L30 8 L28 14 Q30 20 24 19 Q20 26 12 28 Q6 30 3 26Z", "#22c55e") + Q("8,20 10,14 13,19", "#86efac") + Q("14,15 17,9 19,14", "#86efac") + c(25.5, 13, 1.1, OL),
  "🐲": animal({ b: "#22c55e", ears: "horn", s: "#86efac", top: L("M12.5 20 l-1 2 M19.5 20 l1 2", 1) }),
  "🐢": E(17, 18, 11, 8, "#65a30d") + E(17, 17, 8, 6, "#84cc16", 'stroke-width="1.1"') + L("M13 13 L15 17 L13 21 M21 13 L19 17 L21 21 M15 17 H19", 1.1) + C(4.5, 21, 3.5, "#a3e635") + c(3.5, 20, .9, OL) + E(10, 26, 2.5, 2, "#a3e635") + E(24, 26, 2.5, 2, "#a3e635"),
  "🐍": P("M5 26 Q3 18 11 18 H20 Q25 18 25 14 Q25 10 20 10 H15", "none", `stroke="${OL}" stroke-width="7.6" stroke-linecap="round"`) + P("M5 26 Q3 18 11 18 H20 Q25 18 25 14 Q25 10 20 10 H15", "none", 'stroke="#4ade80" stroke-width="5" stroke-linecap="round"') + C(12, 10, 4.5, "#4ade80") + c(11, 8.8, 1, OL) + L("M7.5 10 H4 l-1.5 -1.5 M4 10 l-1.5 1.5", 1.1, "#ef4444"),
  "🐋": P("M3 19 Q3 9 15 9 Q25 9 26 17 L30 13 L29 21 L30 26 L25 22 Q22 27 13 27 Q3 27 3 19Z", "#3b82f6") + p("M5 21 Q14 27 24 21 Q20 26 13 26 Q6 26 5 21Z", "#bfdbfe") + c(10, 15, 1.4, OL) + L("M13 6 Q13 2 11 1 M13 6 Q14 2 17 2", 1.4, "#60a5fa"),
  "🐙": P("M6 18 Q4 4 16 4 Q28 4 26 18 Q27 22 29 25 Q25 25 24 22 Q22 26 23 29 Q19 28 19 23 Q16 26 16 29 Q13 26 13 23 Q12 28 8 29 Q9 26 8 22 Q7 25 3 25 Q5 22 6 18Z", "#f472b6") + eyes(13, 4, 1.7) + L("M13.5 17.5 Q16 19 18.5 17.5", 1.2),
  "🦋": E(10, 11, 7, 7.5, "#38bdf8", 'transform="rotate(-20 10 11)"') + E(22, 11, 7, 7.5, "#38bdf8", 'transform="rotate(20 22 11)"') + E(11, 22, 5, 5.5, "#818cf8") + E(21, 22, 5, 5.5, "#818cf8") + R(14.8, 7, 2.4, 20, 1.2, "#1f2937") + L("M15.5 7 Q13 3 11 3 M16.5 7 Q19 3 21 3", 1),
  "🐛": C(8, 20, 5, "#84cc16") + C(14, 20, 5, "#a3e635") + C(20, 19, 5.5, "#84cc16") + C(25, 14, 5.5, "#a3e635") + eyes(13, 2, 1.1, 25) + L("M23 9 L21 5 M27 9 L29 5", 1.3),
  "🐜": E(8, 20, 5, 4.5, "#7f1d1d") + E(16, 19, 3.5, 3, "#991b1b") + C(24, 16, 4.8, "#7f1d1d") + L("M13 21 L9 28 M16 22 L16 29 M19 21 L23 28 M13 17 L9 11 M19 17 L22 10 M25 11 L23 5 M27 12 L30 7", 1.4) + c(25.5, 15, 1, "#fff"),
  "🐝": E(16, 18, 10, 8, "#facc15") + p("M11 11 Q9 18 11 25 H14 Q12 18 14 11Z M18 10.5 Q16 18 18 25.5 H21 Q19 18 21 10.5Z", "#1f2937") + E(12, 8, 5, 3.5, "#e0f2fe", 'opacity=".9"') + E(21, 8, 5, 3.5, "#e0f2fe", 'opacity=".9"') + c(24, 16.5, 1.2, OL) + Q("5,18 1,19 5,20", OL),
  "🪰": E(16, 19, 6, 8, "#374151") + E(9.5, 11, 6.5, 3.5, "#bae6fd", 'opacity=".85" transform="rotate(-30 9.5 11)"') + E(22.5, 11, 6.5, 3.5, "#bae6fd", 'opacity=".85" transform="rotate(30 22.5 11)"') + C(16, 9, 4, "#374151") + c(13.8, 8, 1.6, "#ef4444") + c(18.2, 8, 1.6, "#ef4444"),
  "🦗": E(14, 18, 10, 5, "#65a30d") + C(24, 14, 4, "#84cc16") + L("M8 21 L4 29 M14 22 L12 29 M18 20 L26 26 L28 30 M25 11 L19 2 M26 11 L29 3", 1.3) + c(25, 13, 1, OL),
  "🐌": E(13, 25, 11, 3.5, "#d6b38a") + C(13, 16, 8.5, "#d97706") + `<path d="M13 16 m0 -5 a5 5 0 1 1 -4.6 7 a3 3 0 1 1 3.5 -4.4" fill="none" stroke="${OL}" stroke-width="1.4"/>` + C(25, 21, 3.5, "#d6b38a") + L("M24 18 L23 13 M26.5 18 L28 13", 1.2) + c(23, 13, 1.1, OL) + c(28, 13, 1.1, OL),
  "🐿": P("M18 28 Q31 26 29 13 Q28 5 21 6 Q25 10 23 16 Q21 21 18 28Z", "#b45309") + E(13, 21, 7, 8, "#d97706") + C(12, 11, 5.5, "#d97706") + Q("9,6 10,1.5 13,6", "#d97706") + c(10.5, 10.5, 1.1, OL) + E(13, 23, 3.5, 4.5, "#fde7c8", N),
});

// ----- food, plants, weather, nature -----
Object.assign(ART, {
  "🐼": C(8.5, 8.5, 4, "#1f2937") + C(23.5, 8.5, 4, "#1f2937") + animal({ b: "#fff", ears: "none", s: "#fff", patch: e(11, 15.5, 3.3, 4, "#1f2937", 'transform="rotate(-20 11 15.5)"') + e(21, 15.5, 3.3, 4, "#1f2937", 'transform="rotate(20 21 15.5)"') }),
  "🍎": fruit("#ef4444"), "🍏": fruit("#84cc16"),
  "🍓": fruit("#ef4444", { shape: "berry", seeds: "#fde68a", leaf: false, crown: true }),
  "🍅": fruit("#f43f5e", { crown: true, leaf: false }),
  "🍈": fruit("#bef264", { stripes: true }),
  "🍉": P("M3 13 H29 Q29 28 16 28 Q3 28 3 13Z", "#22c55e") + p("M5.5 13 H26.5 Q26 25.5 16 25.5 Q6 25.5 5.5 13Z", "#f43f5e") + [10, 14, 18, 22].map((x, i) => e(x, 17 + (i % 2) * 2.5, .9, 1.4, "#1f2937")).join(""),
  "🍇": [[12, 10], [20, 10], [16, 14], [10, 17], [22, 17], [13, 21], [19, 21], [16, 26]].map(([x, y]) => C(x, y, 4.2, "#a855f7")).join("") + P("M16 6 Q22 0 27 4 Q22 8 16 6Z", "#22c55e"),
  "🫐": [[11, 13], [21, 13], [16, 21]].map(([x, y]) => C(x, y, 6.5, "#4f46e5") + q(`${x - 1.5},${y - 3} ${x + 1.5},${y - 3} ${x},${y - 1}`, "#1e1b4b")).join(""),
  "🥭": fruit("#fb923c", { shape: "pear" }),
  "🥥": C(16, 17, 12, "#7c4a1e") + C(16, 17, 8.5, "#fef3c7", N) + C(16, 17, 6.5, "#fff", N) + L("M4.5 13 Q16 9 27.5 13", 1.2),
  "🥕": P("M6 28 L21 9 Q25 8 25 12 Z", "#f97316") + L("M10 23 L13 24 M14 18 L17 19 M18 13 L20.5 14", 1.2) + P("M22 10 Q20 2 23 1 Q25 5 24 9 Q28 3 31 5 Q28 10 24 11Z", "#22c55e"),
  "🌽": E(16, 15, 6, 12, "#facc15") + [9, 13, 17, 21].map(y => L(`M11 ${y} H21`, 1)).join("") + P("M10 15 Q6 26 16 30 Q12 22 13 15Z", "#22c55e") + P("M22 15 Q26 26 16 30 Q20 22 19 15Z", "#4ade80"),
  "🍄": P("M3 17 Q3 4 16 4 Q29 4 29 17Z", "#ef4444") + C(10, 11, 2.3, "#fff", N) + C(20, 9, 2.8, "#fff", N) + C(24, 14, 1.6, "#fff", N) + R(11, 17, 10, 12, 4, "#fef3c7"),
  "🌶": P("M6 27 Q20 26 25 11 Q26 8 23 8 Q19 9 18 14 Q15 22 6 23 Q3 25 6 27Z", "#ef4444") + P("M22 9 Q22 4 26 3 Q27 6 25 9Z", "#22c55e"),
  "🫘": [[11, 13, -30], [20, 12, 20], [15, 21, 0]].map(([x, y, a]) => E(x, y, 5, 7, "#b45309", `transform="rotate(${a} ${x} ${y})"`) + e(x - 1.5, y - 2, 1.2, 2.2, "#fff", `opacity=".4" transform="rotate(${a} ${x} ${y})"`)).join(""),
  "🍕": P("M4 6 Q16 1 28 6 L16 30Z", "#fbbf24") + P("M4 6 Q16 1 28 6 L27 9 Q16 4.5 5 9Z", "#d97706") + C(12, 11, 2.2, "#ef4444", N) + C(19, 13, 2.2, "#ef4444", N) + C(16, 19, 2, "#ef4444", N),
  "🍩": C(16, 16, 12, "#d97706") + C(16, 15, 10.5, "#f472b6", N) + C(16, 16, 4, "#fff", N) + C(16, 16, 4, "none") + L("M9 10 l1 1.5 M21 9 l1.5 1 M23 18 l1 1.5 M10 20 l-1.5 1 M15 8 h2", 1.4, "#fde047"),
  "🍭": L("M16 18 V31", 2.2, "#e5e7eb") + C(16, 12, 10, "#f472b6") + `<path d="M16 12 m0 -6 a6 6 0 1 1 -5.5 8.5 a3.5 3.5 0 1 1 4 -5" fill="none" stroke="#fff" stroke-width="2"/>`,
  "🍬": Q("3,9 9,13 9,19 3,23", "#f472b6") + Q("29,9 23,13 23,19 29,23", "#f472b6") + E(16, 16, 8.5, 6.5, "#f472b6") + L("M12 11 L14 21 M17 10 L19 21", 1.4, "#fff"),
  "🍖": P("M17 6 Q27 4 28 13 Q28 21 18 22 L11 25 Q9 30 6 28 Q2 28 4 25 Q2 22 6 22 L10 18 Q8 9 17 6Z", "#c2410c") + C(5, 27, 2.6, "#fef3c7") + C(4, 23.5, 2.2, "#fef3c7"),
  "🌷": L("M16 18 V30", 2.2, "#15803d") + P("M16 25 Q10 21 8 24 Q12 27 16 25Z", "#22c55e") + P("M9 7 L12.5 10 L16 5 L19.5 10 L23 7 V14 Q23 20 16 20 Q9 20 9 14Z", "#f43f5e"),
  "🌹": L("M16 18 V30", 2.2, "#15803d") + P("M16 25 Q22 21 24 24 Q20 27 16 25Z", "#22c55e") + C(16, 12, 8, "#e11d48") + `<path d="M16 12 m-3 0 a3 3 0 1 1 3 3 a5 5 0 1 1 5 -5" fill="none" stroke="#9f1239" stroke-width="1.4"/>`,
  "🌼": flower("#fef08a", "#f59e0b", 8), "🌺": flower("#f43f5e", "#fde047", 5), "🌸": flower("#f9a8d4", "#fde047", 5, { stem: false }),
  "🌻": flower("#facc15", "#92400e", 10),
  "🌿": L("M8 30 Q16 18 26 4", 2, "#15803d") + [[11, 22, -50], [15, 16, -40], [19, 11, -35], [22, 7, -30]].map(([x, y, a]) => E(x - 2, y - 1, 4, 2, "#22c55e", `transform="rotate(${a} ${x - 2} ${y - 1})"`) + E(x + 3, y + 2, 4, 2, "#4ade80", `transform="rotate(${a + 70} ${x + 3} ${y + 2})"`)).join(""),
  "🪴": P("M8 18 H24 L22 30 H10Z", "#c2410c") + R(6.5, 16, 19, 4, 1.5, "#ea580c") + P("M16 16 Q8 15 6 6 Q14 6 16 16Z", "#22c55e") + P("M16 16 Q24 15 26 6 Q18 6 16 16Z", "#4ade80") + P("M16 16 Q14 6 16 2 Q18 6 16 16Z", "#16a34a"),
  "🌵": R(12, 4, 8, 26, 4, "#22c55e") + P("M12 17 H8 Q5 17 5 14 V9 Q5 7 7 7 Q9 7 9 9 V13 H12", "#22c55e") + P("M20 14 H24 Q27 14 27 11 V7 Q27 5 25 5 Q23 5 23 7 V10 H20", "#22c55e"),
  "🌳": R(13.5, 18, 5, 12, 1.5, "#a16207") + C(10, 13, 7, "#22c55e") + C(22, 13, 7, "#22c55e") + C(16, 8, 7.5, "#4ade80"),
  "🎍": R(10, 6, 5, 23, 1, "#84cc16") + R(17, 10, 5, 19, 1, "#65a30d") + L("M10 12 H15 M17 16 H22", 1.1) + P("M5 29 H27 V23 H5Z", "#d97706"),
  "🎃": E(10, 18, 6.5, 10, "#f97316") + E(22, 18, 6.5, 10, "#f97316") + E(16, 18, 7, 11, "#fb923c") + R(14.5, 3, 3, 5, 1, "#15803d") + q("10,15 13,12 13,15", OL) + q("19,15 22,12 22,15", OL) + p("M10 21 L12 23 L14 21 L16 23 L18 21 L20 23 L22 21 L20 25 H12Z", OL),
  "🍃": P("M5 27 Q3 10 26 4 Q29 22 5 27Z", "#4ade80") + L("M6 26 Q14 17 22 9", 1.3),
  "☀": [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="14.8" y="1.5" width="2.4" height="6" rx="1.2" fill="#f59e0b" transform="rotate(${a} 16 16)"/>`).join("") + C(16, 16, 8, "#facc15"),
  "🌙": P("M21 3 Q6 4 6 16 Q6 28 21 29 Q27 29 29 25 Q17 27 15 16 Q15 6 25 4 Q23 3 21 3Z", "#fde047") + c(12, 13, 1.6, "#facc15") + c(11, 21, 1.2, "#facc15"),
  "🌕": C(16, 16, 13, "#fef08a") + c(11, 12, 3, "#fde047") + c(20, 20, 4, "#fde047") + c(21, 9, 2, "#fde047"),
  "☁": P("M8 25 Q2 25 2 19.5 Q2 14 8 14 Q9 7 16 7 Q23 7 24 13 Q30 13 30 19 Q30 25 24 25Z", "#f1f5f9"),
  "🌧": P("M8 20 Q2 20 2 15 Q2 10 8 10 Q9 4 16 4 Q23 4 24 9 Q30 9 30 14.5 Q30 20 24 20Z", "#cbd5e1") + L("M9 24 L7.5 28 M16 24 L14.5 28 M23 24 L21.5 28", 1.8, "#3b82f6"),
  "⛈": P("M8 18 Q2 18 2 13 Q2 8 8 8 Q9 2 16 2 Q23 2 24 7 Q30 7 30 12.5 Q30 18 24 18Z", "#94a3b8") + Q("17,17 11,25 15,25 13,31 21,22 17,22 19,17", "#facc15"),
  "🌦": [0, 60, 120, 180, 240].map(a => `<rect x="21" y="1" width="2" height="4.5" rx="1" fill="#f59e0b" transform="rotate(${a} 22 9)"/>`).join("") + C(22, 9, 5, "#facc15") + P("M7 23 Q2 23 2 18.5 Q2 14 7 14 Q8 9 14 9 Q20 9 21 13.5 Q26 13.5 26 18 Q26 23 21 23Z", "#f1f5f9") + L("M9 26 l-1 3 M15 26 l-1 3", 1.6, "#3b82f6"),
  "❄": `<g stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round">${[0, 60, 120].map(a => `<g transform="rotate(${a} 16 16)"><path d="M16 3 V29 M12 6 L16 9 L20 6 M12 26 L16 23 L20 26" fill="none"/></g>`).join("")}</g>`,
  "🧊": box("#bae6fd") + shine(10, 13),
  "💨": L("M3 10 H18 Q23 10 23 6 Q23 3 20 3", 2.4, "#94a3b8") + L("M3 17 H25 Q29 17 29 21 Q29 25 25 24", 2.4, "#94a3b8") + L("M6 24 H15", 2.4, "#94a3b8"),
  "🌬": P("M8 24 Q3 24 3 19 Q3 14 9 14 Q10 7 17 7 Q24 7 25 13 Q30 13 30 18.5 Q30 24 24 24Z", "#e2e8f0") + eyes(16, 3.5, 1.3, 15) + E(21, 18, 2.5, 2, "#94a3b8") + L("M24 18 H31 M25 21 H30", 1.6, "#94a3b8"),
  "🌪": L("M3 5 H29 M6 10 H26 M9 15 H22 M12 20 H20 M14 25 H18 M15.5 29 H16.5", 2.8, "#94a3b8"),
  "🌊": P("M2 22 Q6 8 16 9 Q22 9 23 14 Q19 12 17 15 Q16 19 22 20 Q27 21 30 18 V30 H2Z", "#3b82f6") + p("M17 15 Q19 12 23 14 Q20 15 20 17Z", "#fff"),
  "🌋": Q("2,29 12,9 20,9 30,29", "#78716c") + P("M12 9 L20 9 L18 15 L16 13 L14 16Z", "#f97316") + C(11, 5, 3, "#a8a29e") + C(16, 3.5, 3.2, "#d6d3d1") + C(21, 5, 2.6, "#a8a29e"),
  "🏜": R(1, 21, 30, 9, 2, "#fcd34d") + C(24, 8, 4, "#fbbf24") + R(6, 9, 4, 13, 2, "#22c55e") + P("M6 16 H3.5 V12", "none", `stroke="${OL}" stroke-width="3" stroke-linecap="round"`),
  "🌀": `<path d="M16 16 m0 -2 a2 2 0 1 1 -2 2 a5 5 0 1 1 5 5 a8 8 0 1 1 -8 -8 a11 11 0 1 1 11 11" fill="none" stroke="#3b82f6" stroke-width="2.6" stroke-linecap="round"/>`,
  "⛲": E(16, 25, 13, 4.5, "#60a5fa") + R(13.5, 10, 5, 15, 1.5, "#cbd5e1") + L("M16 10 Q8 4 5 20 M16 10 Q24 4 27 20 M16 10 V3", 1.6, "#38bdf8"),
  "🕳": E(16, 18, 13, 7, "#1f2937") + e(16, 19, 9, 4.5, "#000"),
  "🌲": Q("16,2 26,14 21,14 28,24 4,24 11,14 6,14", "#16a34a") + R(14, 24, 4, 6, 1, "#a16207"),
});

// ----- people, hands, places, objects -----
const doc = (col, lines = 3) => P("M7 3 H20 L26 9 V29 H7Z", col) + P("M20 3 V9 H26", "#e2e8f0") + [13, 17, 21, 25].slice(0, lines).map(y => L(`M11 ${y} H22`, 1.2, "#94a3b8")).join("");
const building = (col, h, extra = "") => R(6, 30 - h, 20, h, 1.5, col) + [...Array(Math.floor((h - 6) / 5))].map((_, i) => r(9, 33 - h + i * 5, 4, 3, .5, "#bae6fd") + r(19, 33 - h + i * 5, 4, 3, .5, "#bae6fd")).join("") + extra;
Object.assign(ART, {
  "👆": hand("up"), "👉": hand("point"), "👊": hand("fist"), "🤘": hand("rock"), "🙏": hand("pray"),
  "👏": `<g transform="rotate(-20 12 18) translate(-4 0) scale(.85)">${hand("open")}</g><g transform="rotate(20 20 18) translate(7 2) scale(.85)">${hand("open", "#fbbf24")}</g>` + L("M2 6 l3 3 M6 2 l1 4", 1.3),
  "🙌": `<g transform="translate(-1 2) scale(.6)">${hand("open")}</g><g transform="translate(13 2) scale(.6)">${hand("open")}</g>` + L("M5 26 l-2 3 M27 26 l2 3 M16 24 v4", 1.3, "#facc15"),
  "🫡": face("smile") + `<g transform="translate(17 1) scale(.45) rotate(15)">${hand("open")}</g>`,
  "🤷": person({ al: -100, ar: 100, shirt: "#0ea5e9" }), "🤸": person({ al: -160, ar: 160, ll: -30, lr: 30, shirt: "#f97316" }),
  "🙇": person({ al: 10, ar: -10, lean: 35, shirt: "#64748b" }), "🧘": person({ al: 50, ar: -50, ll: -70, lr: 70, shirt: "#a78bfa" }),
  "🦸": P("M8 12 L4 29 H28 L24 12Z", "#ef4444") + person({ al: -150, ar: 30, shirt: "#2563eb", pants: "#2563eb", extra: Q("13,14 19,14 16,19", "#facc15") }),
  "🦹": P("M8 12 L4 29 H28 L24 12Z", "#7c3aed") + person({ shirt: "#1f2937", pants: "#1f2937", extra: r(11, 4.5, 10, 3.2, 1, "#1f2937") }),
  "🥷": person({ shirt: "#111827", pants: "#111827", armC: "#111827", skin: "#111827", face: false, extra: r(12, 5, 8, 3, 1, "#fcd9a8") + c(14.2, 6.5, .8, OL) + c(17.8, 6.5, .8, OL) }),
  "🧟": person({ skin: "#86c06c", shirt: "#7c3aed", al: -90, ar: -90, extra: L("M14 8.5 h4", 1) }),
  "🧑‍🌾": person({ shirt: "#16a34a", pants: "#1d4ed8", extra: P("M7 4 Q16 -2 25 4 L22 5 H10Z", "#facc15") }),
  "🧑‍🚀": person({ shirt: "#e5e7eb", pants: "#e5e7eb", armC: "#e5e7eb", extra: C(16, 6.5, 6.5, "#93c5fd", 'opacity=".55"') + r(13, 14, 6, 4, 1, "#3b82f6") }),
  "👽": P("M16 2 Q29 2 28 14 Q27 25 16 30 Q5 25 4 14 Q3 2 16 2Z", "#86efac") + E(10.5, 15, 4.5, 3, "#1f2937", 'transform="rotate(30 10.5 15)"') + E(21.5, 15, 4.5, 3, "#1f2937", 'transform="rotate(-30 21.5 15)"') + L("M14 24 h4", 1.2),
  "💀": P("M16 2 Q28 2 28 14 Q28 20 24 22 V27 H8 V22 Q4 20 4 14 Q4 2 16 2Z", "#f1f5f9") + C(11, 14, 3.6, "#1f2937", N) + C(21, 14, 3.6, "#1f2937", N) + q("16,18 14,22 18,22", "#1f2937") + L("M12 24 V27 M16 24 V27 M20 24 V27", 1.1),
  "🗿": P("M9 3 H23 L25 29 H7Z", "#94a3b8") + r(10, 11, 12, 2.5, .5, "#64748b") + R(14, 13, 4, 8, 1, "#a8b4c4") + L("M12 24 H20", 1.6),
  "🙈": animal({ b: "#92400e", ears: "round", inner: "#fcd9a8", snout: false, patch: E(16, 19, 8, 7, "#fcd9a8") }) + `<g transform="translate(5 9) scale(.4)">${hand("open", "#fcd9a8")}</g><g transform="translate(15 9) scale(.4)">${hand("open", "#fcd9a8")}</g>`,
  "👁": P("M2 16 Q16 3 30 16 Q16 29 2 16Z", "#fff") + C(16, 16, 6, "#3b82f6") + c(16, 16, 3, OL) + c(17.5, 14.5, 1.2, "#fff"),
  "❤": P("M16 28 Q3 19 3 11 Q3 4 9.5 4 Q14 4 16 9 Q18 4 22.5 4 Q29 4 29 11 Q29 19 16 28Z", "#ef4444") + shine(9, 9),
  "💝": P("M16 28 Q3 19 3 11 Q3 4 9.5 4 Q14 4 16 9 Q18 4 22.5 4 Q29 4 29 11 Q29 19 16 28Z", "#f472b6") + L("M16 9 V28 M4 13 H28", 2.2, "#facc15"),
  "🩸": P("M16 3 Q26 15 25 21 Q24 29 16 29 Q8 29 7 21 Q6 15 16 3Z", "#dc2626") + shine(12, 19),
  "🩹": `<g transform="rotate(-40 16 16)">${R(3, 11, 26, 10, 5, "#fcd9a8")}${R(11, 11, 10, 10, 1, "#f5c48e")}${c(14, 14, .7, OL)}${c(18, 14, .7, OL)}${c(14, 18, .7, OL)}${c(18, 18, .7, OL)}</g>`,
  "🦷": P("M8 4 Q16 1 24 4 Q28 8 25 16 L23 28 Q21 30 19.5 27 L16 20 L12.5 27 Q11 30 9 28 L7 16 Q4 8 8 4Z", "#fff"),
  "🧬": L("M9 3 Q23 10 9 16 Q-5 22 23 29", 2.2, "#3b82f6") + L("M23 3 Q9 10 23 16 Q37 22 9 29", 2.2, "#ef4444") + L("M12 6 H20 M11 13 H21 M11 20 H21 M12 26 H20", 1.4, "#94a3b8"),
  "👟": P("M3 22 Q3 12 8 12 L13 10 Q16 14 21 15 Q29 16 29 22 V25 H3Z", "#ef4444") + R(3, 24, 26, 4, 1.5, "#fff") + L("M10 13 L12 16 M13 12 L15 15", 1.2, "#fff"),
  "👢": P("M9 3 H19 V18 Q28 19 28 25 V28 H9Z", "#a16207") + R(8, 26, 21, 3, 1, "#78350f"),
  "👕": P("M11 4 L4 8 L6 15 L9 14 V29 H23 V14 L26 15 L28 8 L21 4 Q16 8 11 4Z", "#3b82f6"),
  "🎩": R(8, 4, 16, 18, 2, "#1f2937") + E(16, 24, 14, 4, "#1f2937") + r(8, 17, 16, 3, 0, "#ef4444"),
  "🎀": Q("16,15 4,7 4,23", "#f472b6") + Q("16,15 28,7 28,23", "#f472b6") + C(16, 15, 3.5, "#ec4899") + Q("14,17 10,29 14,27", "#f472b6") + Q("18,17 22,29 18,27", "#f472b6"),
  "🪽": P("M4 26 Q8 6 28 4 Q26 10 20 11 Q25 13 20 17 Q23 19 16 22 Q10 25 4 26Z", "#f8fafc") + L("M8 22 Q14 16 22 8", 1.1, "#cbd5e1"),
  "🪶": P("M6 28 Q4 12 24 3 Q28 14 14 22Z", "#60a5fa") + L("M5 29 Q14 16 23 5", 1.4),
  "🧸": C(9, 8, 3.5, "#c2793c") + C(23, 8, 3.5, "#c2793c") + C(16, 11, 7, "#d6a35c") + E(16, 23, 9, 7.5, "#d6a35c") + eyes(10.5, 2.6, 1.1) + E(16, 13.5, 2.5, 1.8, "#fde7c8", N) + c(16, 13, .8, OL) + E(16, 23, 5, 4, "#fde7c8", N),
  "🎮": P("M7 9 H25 Q31 9 30 18 Q29 27 24 25 L20 21 H12 L8 25 Q3 27 2 18 Q1 9 7 9Z", "#4b5563") + L("M9 13 V19 M6 16 H12", 2.2, "#e5e7eb") + c(22, 14, 1.6, "#ef4444") + c(25, 17, 1.6, "#22c55e"),
  "🕹": R(5, 22, 22, 7, 2.5, "#1f2937") + L("M16 22 V10", 2.6, "#64748b") + C(16, 8, 4.5, "#ef4444") + c(23, 25.5, 1.6, "#facc15"),
  "🎲": R(4, 4, 24, 24, 5, "#fff") + [[10, 10], [22, 10], [16, 16], [10, 22], [22, 22]].map(([x, y]) => c(x, y, 2.1, "#ef4444")).join(""),
  "🎯": C(16, 16, 13, "#fff") + C(16, 16, 10, "#ef4444", N) + C(16, 16, 7, "#fff", N) + C(16, 16, 4, "#ef4444", N) + L("M16 16 L28 4", 2) + q("25,3 29,3 29,7", "#3b82f6"),
  "🎪": Q("16,3 29,14 3,14", "#ef4444") + R(5, 14, 22, 15, 1, "#fef3c7") + p("M5 14 H9 V29 H5Z M13 14 H17 V29 H13Z M21 14 H25 V29 H21Z", "#ef4444") + P("M13 29 Q13 21 16 21 Q19 21 19 29Z", "#1f2937"),
  "⛺": Q("16,4 30,28 2,28", "#f59e0b") + Q("16,4 20,28 12,28", "#92400e") + L("M16 4 L14 1 M16 4 L18 1", 1.4),
  "🎨": P("M16 3 Q29 3 29 15 Q29 22 22 21 Q18 20 18 24 Q18 29 13 29 Q3 28 3 16 Q3 3 16 3Z", "#fde7c8") + c(10, 11, 2.3, "#ef4444") + c(16, 8, 2.3, "#facc15") + c(22, 11, 2.3, "#3b82f6") + c(9, 18, 2.3, "#22c55e"),
  "🎵": P("M11 24 V7 L25 3 V20 H22 V8.5 L14 10.5 V24Z", "#a855f7") + C(9, 24, 4, "#a855f7") + C(21, 21, 4, "#a855f7"),
  "🎶": P("M7 25 V9 L19 6 V22 H16.5 V10 L9.5 11.8 V25Z", "#a855f7") + C(5.5, 25, 3.2, "#a855f7") + C(15.5, 22, 3.2, "#a855f7") + P("M24 27 V12 L28 14 V16 L26.3 15.3 V27Z", "#ec4899") + C(22.5, 27, 3, "#ec4899"),
  "🔊": P("M3 12 H9 L17 5 V27 L9 20 H3Z", "#64748b") + L("M21 11 Q24 16 21 21 M24.5 7.5 Q30 16 24.5 24.5", 2, "#64748b"),
  "📢": P("M4 12 H9 L25 4 V28 L9 20 H4Z", "#ef4444") + R(9, 20, 4, 8, 1.5, "#94a3b8") + L("M28 12 V20", 2),
  "🔔": P("M16 3 Q24 3 24 13 V20 L28 24 H4 L8 20 V13 Q8 3 16 3Z", "#facc15") + C(16, 27, 3, "#f59e0b"),
  "💤": `<text x="6" y="27" font-size="15" font-weight="900" fill="#60a5fa" stroke="${OL}" stroke-width="1" paint-order="stroke" font-family="system-ui">z</text><text x="15" y="18" font-size="11" font-weight="900" fill="#60a5fa" stroke="${OL}" stroke-width="1" paint-order="stroke" font-family="system-ui">z</text><text x="22" y="10" font-size="8" font-weight="900" fill="#60a5fa" stroke="${OL}" stroke-width=".8" paint-order="stroke" font-family="system-ui">z</text>`,
  "💥": Q(star(16, 16, 14, 7, 9, -80), "#f97316") + Q(star(16, 16, 8, 4, 9, -60), "#fde047", N),
  "💣": C(14, 19, 10, "#1f2937") + L("M20 11 Q23 5 27 6", 2, "#a16207") + Q(star(28, 5, 4, 1.6, 6), "#facc15", N) + shine(10, 15),
  "🚀": P("M16 2 Q23 8 22 20 H10 Q9 8 16 2Z", "#e5e7eb") + C(16, 12, 3, "#38bdf8") + Q("10,15 5,24 10,22", "#ef4444") + Q("22,15 27,24 22,22", "#ef4444") + P("M12 21 Q16 31 20 21Z", "#f97316"),
  "✈": P("M15 3 Q17 1 18 3 V12 L29 18 V21 L18 18 V25 L22 28 V30 L16.5 28.5 L11 30 V28 L15 25 V18 L4 21 V18 L15 12Z", "#e5e7eb"),
  "🛸": E(16, 18, 14, 5.5, "#94a3b8") + P("M8 16 Q9 6 16 6 Q23 6 24 16Z", "#a7f3d0") + c(8, 19, 1.3, "#facc15") + c(16, 21, 1.3, "#facc15") + c(24, 19, 1.3, "#facc15"),
  "🏎": P("M2 21 Q3 15 9 15 L13 11 H20 L24 15 Q30 15 30 21 V23 H2Z", "#ef4444") + R(14, 12.5, 5, 3, .5, "#bae6fd") + C(9, 23, 3.5, "#1f2937") + C(24, 23, 3.5, "#1f2937"),
  "🚪": R(7, 2, 18, 28, 2, "#a16207") + R(10, 5, 12, 9, 1, "#c2793c", 'stroke-width="1.1"') + c(21, 18, 1.5, "#facc15"),
  "🪜": L("M9 2 V30 M23 2 V30", 2.6, "#a16207") + L("M9 7 H23 M9 13 H23 M9 19 H23 M9 25 H23", 2, "#c2793c"),
  "🧺": P("M3 13 H29 L26 29 H6Z", "#d6a35c") + L("M6 13 Q16 0 26 13", 2) + L("M8 18 H24 M9 23 H23 M12 13 V29 M16 13 V29 M20 13 V29", 1.1),
  "🧹": L("M24 3 L15 17", 2.4, "#a16207") + P("M12 15 L19 19 L13 30 Q6 31 3 27Z", "#fbbf24") + L("M7 26 L13 19 M10 28 L15 20", 1),
  "🧽": R(4, 9, 24, 15, 3, "#facc15") + r(4, 20, 24, 4, 2, "#22c55e") + c(10, 14, 1.3, "#f59e0b") + c(18, 13, 1.7, "#f59e0b") + c(23, 16, 1.1, "#f59e0b"),
  "🧰": R(3, 11, 26, 17, 2.5, "#ef4444") + L("M11 11 V7 H21 V11", 2.2) + R(3, 16, 26, 3, 0, "#b91c1c") + r(14, 15, 4, 5, 1, "#cbd5e1"),
  "🛠": `<g transform="rotate(45 16 16)">${R(14.5, 8, 3, 22, 1, "#a16207")}${R(9, 3, 14, 6, 1.5, "#94a3b8")}</g><g transform="rotate(-45 16 16)">${R(14.5, 3, 3, 24, 1, "#cbd5e1")}${P("M12 3 Q12 0 16 0 Q20 0 20 3 L18 6 H14Z", "#cbd5e1")}</g>`,
  "🔨": `<g transform="rotate(-35 16 16)">${R(14.5, 9, 3, 21, 1, "#a16207")}${R(8, 3, 16, 7, 1.5, "#94a3b8")}</g>`,
  "🔧": `<g transform="rotate(45 16 16)">${R(14, 9, 4, 21, 2, "#94a3b8")}${P("M11 3 Q11 10 16 10 Q21 10 21 3 L19 3 V6 H13 V3Z", "#94a3b8")}</g>`,
  "🧲": P("M5 6 V17 Q5 28 16 28 Q27 28 27 17 V6 H20 V17 Q20 21 16 21 Q12 21 12 17 V6Z", "#ef4444") + r(5, 6, 7, 4, 0, "#e5e7eb") + r(20, 6, 7, 4, 0, "#e5e7eb"),
  "🔗": `<g transform="rotate(-45 16 16)">${R(4, 11, 13, 10, 5, "none", 'stroke-width="3.2"')}${R(15, 11, 13, 10, 5, "none", 'stroke-width="3.2"')}<rect x="4" y="11" width="13" height="10" rx="5" fill="none" stroke="#94a3b8" stroke-width="1.6"/><rect x="15" y="11" width="13" height="10" rx="5" fill="none" stroke="#94a3b8" stroke-width="1.6"/></g>`,
  "🔍": C(13, 13, 9, "#bae6fd") + shine(10, 10) + L("M19.5 19.5 L28 28", 4, OL),
  "🔭": `<g transform="rotate(-25 16 16)">${R(3, 11, 22, 7, 2, "#3b82f6")}${R(24, 10, 5, 9, 1.5, "#1d4ed8")}</g>` + L("M14 20 L9 30 M15 20 L20 30", 1.8),
  "🔦": `<g transform="rotate(-35 16 16)">${R(4, 12, 15, 8, 2, "#475569")}${P("M19 10 L27 7 V25 L19 22Z", "#94a3b8")}</g>` + L("M24 4 L29 1 M27 9 L31 8", 1.4, "#facc15"),
  "💡": P("M16 3 Q26 3 26 13 Q26 18 21 21 V25 H11 V21 Q6 18 6 13 Q6 3 16 3Z", "#fde047") + R(11, 24, 10, 5, 1.5, "#94a3b8") + L("M13 21 V15 L16 18 L19 15 V21", 1.2, "#f59e0b"),
  "🔆": [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="14.8" y="2" width="2.4" height="5" rx="1.2" fill="#f59e0b" transform="rotate(${a} 16 16)"/>`).join("") + C(16, 16, 7, "#fde047"),
  "📷": R(3, 9, 26, 18, 3, "#475569") + R(9, 5, 9, 5, 1.5, "#475569") + C(16, 18, 6, "#94a3b8") + c(16, 18, 3.5, "#1e293b") + c(24, 13, 1.2, "#facc15"),
  "🎥": R(3, 11, 19, 14, 2.5, "#475569") + Q("22,15 29,11 29,25 22,21", "#64748b") + C(9, 8, 3.2, "#94a3b8") + C(16, 8, 3.2, "#94a3b8"),
  "🖼": R(3, 5, 26, 22, 2, "#d6a35c") + R(6, 8, 20, 16, 1, "#bae6fd") + p("M6 24 L13 15 L18 20 L21 17 L26 24Z", "#22c55e") + c(21, 12, 2, "#facc15"),
  "💻": R(6, 6, 20, 14, 2, "#475569") + r(8, 8, 16, 10, 1, "#38bdf8") + P("M3 21 H29 L27 25 H5Z", "#94a3b8"),
  "🖥": R(3, 4, 26, 18, 2.5, "#475569") + r(5.5, 6.5, 21, 13, 1, "#38bdf8") + R(13, 22, 6, 4, 0, "#64748b") + R(9, 26, 14, 2.5, 1, "#64748b"),
  "🖱": R(9, 4, 14, 24, 7, "#e5e7eb") + L("M16 4 V13 M9 13 H23", 1.2),
  "🖲": E(16, 19, 13, 8, "#475569") + C(16, 16, 6.5, "#a855f7") + shine(13.5, 13.5),
  "📞": P("M8 4 L12 4 L14 11 L11 13 Q13 19 19 21 L21 18 L28 20 V24 Q28 28 23 28 Q5 26 4 8 Q4 4 8 4Z", "#22c55e"),
  "☎": P("M3 13 Q3 5 16 5 Q29 5 29 13 L24 14 L22 10 H10 L8 14Z", "#ef4444") + P("M8 14 H24 L27 28 H5Z", "#ef4444") + C(16, 21, 4, "#fff"),
  "📡": P("M5 9 Q14 26 27 20 Q20 18 14 12 Q9 8 5 9Z", "#cbd5e1") + L("M15 18 L22 10 M13 23 L11 30 M7 30 H17", 2) + c(22, 10, 2, "#ef4444"),
  "📊": R(4, 4, 24, 24, 3, "#fff") + r(8, 16, 4, 9, .5, "#3b82f6") + r(14, 10, 4, 15, .5, "#22c55e") + r(20, 13, 4, 12, .5, "#ef4444"),
  "📅": R(4, 6, 24, 23, 3, "#fff") + p("M4 9 Q4 6 7 6 H25 Q28 6 28 9 V12 H4Z", "#ef4444") + L("M10 3 V8 M22 3 V8", 2) + [[9, 17], [14, 17], [19, 17], [24, 17], [9, 22], [14, 22], [19, 22]].map(([x, y]) => r(x - 1.5, y - 1.5, 3, 3, .5, "#94a3b8")).join(""),
  "🕒": C(16, 16, 13, "#fff") + L("M16 8 V16 H22", 2.2) + c(16, 16, 1.4, OL),
  "📖": P("M2 7 Q9 4 16 8 V28 Q9 24 2 27Z", "#fff") + P("M30 7 Q23 4 16 8 V28 Q23 24 30 27Z", "#fff") + L("M5 12 H12 M5 16 H12 M20 12 H27 M20 16 H27", 1.1, "#94a3b8"),
  "📚": R(4, 20, 24, 7, 1.5, "#ef4444") + R(6, 13, 22, 7, 1.5, "#3b82f6") + R(3, 6, 23, 7, 1.5, "#22c55e") + L("M8 23.5 H24", 1, "#fecaca"),
  "📘": R(6, 3, 20, 26, 2.5, "#3b82f6") + r(9, 3, 2.5, 26, 0, "#1d4ed8") + R(14, 8, 9, 5, 1, "#bfdbfe", 'stroke-width="1"'),
  "📜": R(7, 6, 18, 20, 0, "#fde68a") + C(7, 7, 3, "#fcd34d") + C(25, 25, 3, "#fcd34d") + L("M11 11 H21 M11 15 H21 M11 19 H18", 1.1, "#a16207"),
  "📄": doc("#fff"), "📃": doc("#fff", 4),
  "📤": R(3, 15, 26, 13, 3, "#94a3b8") + p("M3 19 H10 L12 22 H20 L22 19 H29", "none") + arrow(0, "#22c55e").replace('rotate(0 16 16)', 'translate(4 -1) scale(.75)'),
  "📥": R(3, 15, 26, 13, 3, "#94a3b8") + arrow(180, "#3b82f6").replace('rotate(180 16 16)', 'translate(4 0) scale(.75) rotate(180 16 16)'),
  "🗄": R(5, 3, 22, 26, 2, "#94a3b8") + L("M5 12 H27 M5 20 H27", 1.4) + r(13, 7, 6, 2, 1, OL) + r(13, 15, 6, 2, 1, OL) + r(13, 23, 6, 2, 1, OL),
  "🏷": P("M3 5 Q3 3 5 3 H16 L29 16 L16 29 L3 16Z", "#facc15") + C(9, 9, 2.2, "#fff"),
  "🛍": R(5, 10, 22, 19, 2.5, "#ec4899") + L("M11 13 V8 Q11 3 16 3 Q21 3 21 8 V13", 2),
  "🪧": L("M16 22 V30", 2.4, "#a16207") + R(3, 5, 26, 17, 2.5, "#fde68a") + L("M8 11 H24 M8 16 H19", 1.4, "#a16207"),
  "🚩": L("M7 3 V30", 2.4, "#64748b") + P("M8 4 H26 L21 10 L26 16 H8Z", "#ef4444"),
  "🏁": L("M6 3 V30", 2.4, "#64748b") + R(7, 4, 20, 13, 1, "#fff") + p("M7 4 h5 v4.3 h-5z M17 4 h5 v4.3 h-5z M12 8.3 h5 v4.3 h-5z M22 8.3 h5 v4.3 h-5z M7 12.6 h5 v4.4 h-5z M17 12.6 h5 v4.4 h-5z", OL),
  "🔺": Q("16,5 28,26 4,26", "#ef4444"), "🔻": Q("4,6 28,6 16,27", "#ef4444"),
  "🔘": C(16, 16, 12, "#cbd5e1") + C(16, 16, 6, "#475569"),
  "🔤": R(2, 6, 28, 20, 4, "#3b82f6") + `<text x="16" y="21" text-anchor="middle" font-size="12" font-weight="900" fill="#fff" font-family="system-ui">abc</text>`,
  "🔢": R(2, 6, 28, 20, 4, "#3b82f6") + `<text x="16" y="21" text-anchor="middle" font-size="12" font-weight="900" fill="#fff" font-family="system-ui">123</text>`,
  "🅴": R(4, 4, 24, 24, 5, "#ef4444") + `<text x="16" y="23" text-anchor="middle" font-size="17" font-weight="900" fill="#fff" font-family="system-ui">E</text>`,
  "🧩": P("M5 9 H12 Q11 4 15 4 Q19 4 18 9 H25 V16 Q30 15 30 19 Q30 23 25 22 V28 H5Z", "#22c55e"),
  "📐": Q("4,28 4,4 28,28", "#fbbf24") + Q("9,23 9,16 16,23", "#fff", 'stroke-width="1.1"'),
  "⛔": C(16, 16, 13, "#ef4444") + r(7, 13.5, 18, 5, 1.5, "#fff"),
  "🔙": R(2, 5, 28, 22, 5, "#3b82f6") + `<text x="16" y="15" text-anchor="middle" font-size="8.5" font-weight="900" fill="#fff" stroke="none" font-family="system-ui">BACK</text>` + L("M7 21 H25 M7 21 L11 18 M7 21 L11 24", 2.2, "#fff"),
  "🥇": medal("#fbbf24", 1), "🥈": medal("#cbd5e1", 2), "🥉": medal("#d97706", 3),
  "🛡": P("M16 2 L28 7 V15 Q28 25 16 30 Q4 25 4 15 V7Z", "#3b82f6") + p("M16 5 L25 9 V15 Q25 23 16 27Z", "#60a5fa"),
  "🎾": C(16, 16, 12, "#d9f99d") + L("M6 8 Q14 16 6 24 M26 8 Q18 16 26 24", 1.6, "#fff"),
  "⚽": C(16, 16, 13, "#fff") + Q("16,10 21,14 19,20 13,20 11,14", OL) + L("M16 10 V4 M21 14 L27 12 M19 20 L22 26 M13 20 L10 26 M11 14 L5 12", 1.3),
  "🏏": `<g transform="rotate(35 16 16)">${R(13, 3, 6, 19, 2.5, "#d6a35c")}${R(14.6, 21, 2.8, 9, 1, "#7c4a1e")}</g>` + C(25, 24, 3.2, "#ef4444"),
  "🛋": R(2, 13, 6, 12, 2.5, "#8b5cf6") + R(24, 13, 6, 12, 2.5, "#8b5cf6") + R(7, 8, 18, 10, 2.5, "#a78bfa") + R(6, 17, 20, 7, 2, "#8b5cf6") + L("M5 25 V29 M27 25 V29", 2),
  "🛁": R(3, 14, 26, 9, 4, "#fff") + L("M7 23 L5 28 M25 23 L27 28", 2) + L("M6 14 V5 Q6 3 9 3 Q11 3 11 6", 1.8) + c(14, 11, 1.8, "#bae6fd") + c(19, 9, 2.2, "#bae6fd") + c(23, 12, 1.5, "#bae6fd"),
  "🛝": L("M6 30 V8 H11 V30", 2) + L("M6 13 H11 M6 18 H11 M6 23 H11", 1.4) + P("M11 8 H14 Q20 8 23 20 L28 28 H25 L20 21 Q17 11 11 11Z", "#f97316"),
  "🏖": R(1, 23, 30, 7, 2, "#fcd34d") + L("M17 25 L12 6", 2, "#a16207") + P("M3 12 Q12 1 22 9 Z", "#ef4444") + p("M9 7 L12 11 L16 5", "none", 'stroke="#fff" stroke-width="2" fill="none"'),
  "🏫": building("#f87171", 18, Q("16,3 28,12 4,12", "#ef4444") + R(14, 22, 4, 8, 1, "#a16207")),
  "🏥": building("#f1f5f9", 22, R(12, 10, 8, 8, 1, "#ef4444").replace('fill="#ef4444"', 'fill="#fff"') + p("M14.8 11 h2.4 v2.4 h2.4 v2.4 h-2.4 v2.4 h-2.4 v-2.4 h-2.4 v-2.4 h2.4z", "#ef4444")),
  "🏢": building("#60a5fa", 27), "🏭": R(3, 14, 26, 15, 1, "#94a3b8") + Q("3,14 10,9 10,14", "#94a3b8") + Q("10,14 17,9 17,14", "#94a3b8") + R(21, 3, 5, 12, 1, "#64748b") + r(6, 19, 4, 4, .5, "#fde047") + r(13, 19, 4, 4, .5, "#fde047") + c(23.5, 2, 2, "#cbd5e1"),
  "🏗": L("M6 30 V4 H28 M6 8 L24 4 M10 4 L6 8 M24 4 V14", 2, "#f59e0b") + R(20, 14, 8, 6, 1, "#94a3b8") + p("M3 29 H14 V31 H3Z", "#64748b"),
  "🗼": Q("16,2 23,30 19,30 16,18 13,30 9,30", "#f97316") + L("M11 22 H21 M13 14 H19", 1.6),
  "🃏": R(8, 3, 18, 26, 3, "#fff", 'transform="rotate(12 17 16)"') + R(5, 4, 18, 26, 3, "#fff") + `<text x="9" y="13" font-size="8" font-weight="900" fill="#ef4444" stroke="none" font-family="system-ui">J</text>` + C(14, 19, 5, "#a855f7") + Q(star(14, 19, 3.5, 1.4), "#fde047", N),
  "🎰": R(4, 6, 22, 22, 3, "#ef4444") + R(7, 10, 16, 10, 1.5, "#fff") + L("M12.3 10 V20 M17.6 10 V20", 1.2) + `<text x="9.7" y="18" text-anchor="middle" font-size="7" font-weight="900" fill="#ef4444" stroke="none" font-family="system-ui">7</text><text x="15" y="18" text-anchor="middle" font-size="7" font-weight="900" fill="#ef4444" stroke="none" font-family="system-ui">7</text><text x="20.3" y="18" text-anchor="middle" font-size="7" font-weight="900" fill="#ef4444" stroke="none" font-family="system-ui">7</text>` + r(7, 22, 16, 3, 1, "#fbbf24") + L("M26 12 H28 V5", 1.8) + C(28, 4, 2.2, "#facc15"),
  "🍒": L("M10 20 Q12 10 20 4 M22 21 Q21 11 20 4", 1.6, "#15803d") + P("M20 4 Q26 3 28 7 Q23 8 20 4Z", "#22c55e") + C(10, 22, 6, "#dc2626") + C(22, 23, 6, "#ef4444") + shine(8, 20, .7) + shine(20, 21, .7),
  "🍋": E(16, 17, 12, 9, "#fde047", 'transform="rotate(-20 16 17)"') + p("M4 21 l-2 2 M28 13 l2 -2", "none", `stroke="${OL}" stroke-width="1.6"`) + shine(11, 13),
  "🎬": R(3, 12, 26, 17, 2, "#1f2937") + P("M3 7 L27 3 L28 8 L4 12Z", "#1f2937") + p("M8 6.3 L11 10.8 M14 5.3 L17 9.8 M20 4.4 L23 8.8", "none", 'stroke="#fff" stroke-width="2.4"') + L("M7 18 H25 M7 23 H18", 1.6, "#94a3b8"),
  "🪩": C(16, 16, 12, "#cbd5e1") + L("M4 16 H28 M16 4 V28 M7 9 H25 M7 23 H25 M10 5 Q6 16 10 27 M22 5 Q26 16 22 27", .9, "#64748b") + q("8,8 13,8 13,13 8,13", "#fff", 'opacity=".7"'),
});
// a few spare names for the same pictures
for (const [a, b] of [["🧑‍🌾", "🧑‍🌾"]]) if (ART[b] && !ART[a]) ART[a] = ART[b];

// ---------------------------------------------------------------- swapping emojis on the page
const wrap = k => `<svg viewBox="0 0 32 32" aria-hidden="true"><g stroke="${OL}" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${ART[k]}</g></svg>`;
/** The drawing for an emoji as HTML (or null), for code that wants to put art in directly. */
export const artFor = emoji => (ART[String(emoji).replace(/️/g, "")] ? wrap(String(emoji).replace(/️/g, "")) : null);
export { ART };
export const hasArt = emoji => !!ART[String(emoji).replace(/️/g, "")];

// one pattern that finds any emoji we have art for (longest first, so 🐻‍❄️ wins over 🐻), ignoring the
// invisible "show as emoji" marker (U+FE0F) that sometimes follows them
const KEYS = Object.keys(ART).sort((a, b) => b.length - a.length);
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RE = new RegExp(KEYS.map(k => [...k].map(ch => escRe(ch) + "\\uFE0F?").join("")).join("|"), "gu");
const MAYBE = /[←-⇿⌀-⏿☀-➿⬀-⯿\u{1F000}-\u{1FAFF}]/u;          // quick check before the big pattern
const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "SELECT", "OPTION", "NOSCRIPT", "CANVAS", "TITLE", "CODE", "PRE"]);

const made = new Map();   // emoji -> a ready <span> we clone (fast, even for text that changes every frame)
function piece(k) {
  let t = made.get(k);
  if (!t) {
    t = document.createElement("span");
    t.className = "ea"; t.setAttribute("role", "img"); t.setAttribute("aria-label", k);
    // the real emoji stays inside (invisible), so selecting + copying text still copies the emoji
    t.innerHTML = wrap(k) + `<span class="ea-t">${k}</span>`;
    made.set(k, t);
  }
  return t.cloneNode(true);
}
function skip(el) {
  for (let n = el; n && n !== document.body && n !== document.documentElement; n = n.parentNode) {
    if (n.nodeType !== 1) continue;
    if (SKIP.has(n.nodeName) || n.isContentEditable || n.namespaceURI === "http://www.w3.org/2000/svg") return true;
    const cl = n.classList;
    if (cl && (cl.contains("ea") || cl.contains("no-art"))) return true;
  }
  return false;
}
function fixText(node) {
  const t = node.nodeValue;
  if (!t || !MAYBE.test(t) || !node.parentNode || skip(node.parentNode)) return;
  RE.lastIndex = 0;
  if (!RE.test(t)) return;
  RE.lastIndex = 0;
  const frag = document.createDocumentFragment();
  let last = 0, m;
  while ((m = RE.exec(t))) {
    if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
    frag.appendChild(piece(m[0].replace(/️/g, "")));
    last = m.index + m[0].length;
  }
  if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
  node.parentNode.replaceChild(frag, node);
}
function scan(root) {
  if (root.nodeType === 3) return fixText(root);
  if (root.nodeType !== 1 || skip(root)) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (MAYBE.test(n.nodeValue) ? 1 : 3) });
  const list = [];
  while (w.nextNode()) list.push(w.currentNode);
  list.forEach(fixText);
}
function start() {
  if (document.documentElement.dataset.noArt != null) return;   // a page can say no with <html data-no-art>
  const st = document.createElement("style");
  st.textContent = `.ea { display: inline-block; position: relative; width: 1.18em; height: 1.18em; vertical-align: -0.22em; line-height: 1; flex: none; }
    .ea > svg { display: block; width: 100%; height: 100%; overflow: visible; }
    .ea-t { position: absolute; inset: 0; opacity: 0; font-size: .7em; overflow: hidden; pointer-events: none; }`;
  document.head.appendChild(st);
  scan(document.body);
  new MutationObserver(muts => {
    for (const m of muts) {
      if (m.type === "characterData") fixText(m.target);
      else for (const n of m.addedNodes) scan(n);
    }
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
}
if (typeof document !== "undefined") {
  if (document.body) start(); else addEventListener("DOMContentLoaded", start, { once: true });
}

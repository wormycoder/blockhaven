// Game artwork, drawn as SVG (no image files needed): thumbnails for the home page, game pages and the Creator Hub.
// Every scene is drawn on a 480 x 270 canvas. Square cards crop the middle (the logo always fits there).
//   gameArt(kind, { title, seed, square }) -> "<svg ...>"
// Helpers below draw skies, blocky characters, 3D-ish blocks and chunky logos, so new scenes are quick to make.

let N = 0;
const uid = () => "g" + (++N).toString(36) + Math.random().toString(36).slice(2, 5);
function shade(hex, k) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return "#" + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map(v => v.toString(16).padStart(2, "0")).join("");
}
function rng(seed) { let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------------- building blocks ----------------
/** Sky: a vertical gradient. */
function sky(defs, top, bottom, mid) {
  const id = uid();
  defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/>${mid ? `<stop offset=".55" stop-color="${mid}"/>` : ""}<stop offset="1" stop-color="${bottom}"/></linearGradient>`);
  return `<rect width="480" height="270" fill="url(#${id})"/>`;
}
function glow(defs, x, y, r, color, o = 0.8) {
  const id = uid();
  defs.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${o}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`);
  return `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/>`;
}
const sun = (defs, x, y, r, c = "#fff4b8") => glow(defs, x, y, r * 2.6, c, 0.55) + `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const cloud = (x, y, s = 1, o = 0.92) => `<g opacity="${o}" fill="#fff"><rect x="${x}" y="${y}" width="${70 * s}" height="${18 * s}" rx="${9 * s}"/><rect x="${x + 14 * s}" y="${y - 12 * s}" width="${38 * s}" height="${22 * s}" rx="${11 * s}"/></g>`;
/** A 3D-looking block: front face at (x, y, w, h), d = depth (drawn up and to the right). */
function block(x, y, w, h, d, c, studs = false) {
  const dx = d * 0.55, dy = d * 0.42;
  let s = `<path d="M${x} ${y}L${x + dx} ${y - dy}L${x + w + dx} ${y - dy}L${x + w} ${y}Z" fill="${shade(c, 0.28)}"/>
    <path d="M${x + w} ${y}L${x + w + dx} ${y - dy}L${x + w + dx} ${y + h - dy}L${x + w} ${y + h}Z" fill="${shade(c, -0.28)}"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/><rect x="${x}" y="${y}" width="${w}" height="${Math.min(4, h / 4)}" fill="#fff" opacity=".22"/>`;
  if (studs) for (let i = 0; i < Math.floor(w / 18); i++) s += `<ellipse cx="${x + 10 + i * 18 + dx / 2}" cy="${y - dy / 2}" rx="5" ry="2.4" fill="${shade(c, 0.45)}"/>`;
  return s;
}
/**
 * A blocky character standing with feet at (x, y), s pixels tall.
 * o = { skin, shirt, pants, hat, pose: "stand" | "run" | "jump" | "wave" | "aim" | "zombie", flip, face, gun, hair }
 */
function fig(x, y, s, o = {}) {
  const skin = o.skin || "#ffcf9e", shirt = o.shirt || "#4f7cff", pants = o.pants || "#2f3542";
  const u = s / 10, flip = o.flip ? -1 : 1, pose = o.pose || "stand";
  const hs = 2.7 * u, tw = 3.6 * u, th = 3.3 * u, lw = 1.7 * u, lh = 3.9 * u, aw = 1.5 * u, ah = 3.5 * u, side = 0.55 * u;
  const by = y - lh, ty = by - th, hy = ty - hs;
  const g = [];
  const rect = (rx, ry, rw, rh, c, rot = 0, ox = 0, oy = 0) => `<g transform="rotate(${rot * flip} ${ox} ${oy})"><rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" rx="${u * 0.25}" fill="${c}"/><rect x="${rx + rw - side}" y="${ry}" width="${side}" height="${rh}" fill="#000" opacity=".16"/></g>`;
  // legs
  const legRot = pose === "run" ? [32, -28] : pose === "jump" ? [-20, 25] : [0, 0];
  g.push(rect(x - lw, by, lw, lh, pants, legRot[0], x - lw / 2, by));
  g.push(rect(x, by, lw, lh, shade(pants, -0.08), legRot[1], x + lw / 2, by));
  // arms
  const armL = pose === "run" ? -40 : pose === "jump" ? -150 : pose === "wave" ? 0 : pose === "aim" ? -80 : pose === "zombie" ? -90 : 6;
  const armR = pose === "run" ? 40 : pose === "jump" ? 150 : pose === "wave" ? 150 : pose === "aim" ? -86 : pose === "zombie" ? -96 : -6;
  const armCol = o.sleeves === false ? skin : shirt;
  g.push(rect(x - tw / 2 - aw, ty, aw, ah, armCol, armL, x - tw / 2 - aw / 2, ty + aw / 2) + `<g transform="rotate(${armL * flip} ${x - tw / 2 - aw / 2} ${ty + aw / 2})"><rect x="${x - tw / 2 - aw}" y="${ty + ah - aw}" width="${aw}" height="${aw}" fill="${skin}"/></g>`);
  // torso
  g.push(`<rect x="${x - tw / 2}" y="${ty}" width="${tw}" height="${th}" rx="${u * 0.3}" fill="${shirt}"/><rect x="${x + tw / 2 - side}" y="${ty}" width="${side}" height="${th}" fill="#000" opacity=".15"/><rect x="${x - tw / 2}" y="${ty}" width="${tw}" height="${u * 0.45}" fill="#fff" opacity=".18"/>`);
  if (o.logo) g.push(`<circle cx="${x}" cy="${ty + th * 0.45}" r="${u * 0.75}" fill="${o.logo}"/>`);
  g.push(rect(x + tw / 2, ty, aw, ah, armCol, armR, x + tw / 2 + aw / 2, ty + aw / 2) + `<g transform="rotate(${armR * flip} ${x + tw / 2 + aw / 2} ${ty + aw / 2})"><rect x="${x + tw / 2}" y="${ty + ah - aw}" width="${aw}" height="${aw}" fill="${skin}"/>
    ${o.gun ? `<rect x="${x + tw / 2 - aw * 0.2}" y="${ty + ah - aw * 0.2}" width="${aw * 1.4}" height="${u * 3.6}" fill="${o.gun}"/><rect x="${x + tw / 2 + aw * 0.1}" y="${ty + ah + u * 3.2}" width="${aw * 0.8}" height="${u * 1.2}" fill="#111827"/>` : ""}</g>`);
  // head
  g.push(`<rect x="${x - hs / 2}" y="${hy}" width="${hs}" height="${hs}" rx="${u * 0.5}" fill="${skin}"/><rect x="${x + hs / 2 - side}" y="${hy}" width="${side}" height="${hs}" fill="#000" opacity=".14"/>`);
  const ex = x + flip * u * 0.15, face = o.face || (pose === "zombie" ? "zombie" : "smile");
  if (face === "smile") g.push(`<rect x="${ex - u * 0.75}" y="${hy + hs * 0.32}" width="${u * 0.36}" height="${u * 0.62}" rx="${u * 0.18}" fill="#1b1d22"/><rect x="${ex + u * 0.4}" y="${hy + hs * 0.32}" width="${u * 0.36}" height="${u * 0.62}" rx="${u * 0.18}" fill="#1b1d22"/><path d="M${ex - u * 0.6} ${hy + hs * 0.64}Q${ex} ${hy + hs * 0.86} ${ex + u * 0.6} ${hy + hs * 0.64}" stroke="#1b1d22" stroke-width="${u * 0.22}" fill="none" stroke-linecap="round"/>`);
  if (face === "zombie") g.push(`<rect x="${ex - u * 0.8}" y="${hy + hs * 0.3}" width="${u * 0.5}" height="${u * 0.5}" fill="#fef08a"/><rect x="${ex + u * 0.35}" y="${hy + hs * 0.34}" width="${u * 0.45}" height="${u * 0.45}" fill="#fef08a"/><rect x="${ex - u * 0.6}" y="${hy + hs * 0.68}" width="${u * 1.3}" height="${u * 0.3}" fill="#3f1d1d"/>`);
  if (face === "focus") g.push(`<rect x="${ex - u * 0.8}" y="${hy + hs * 0.38}" width="${u * 0.5}" height="${u * 0.3}" fill="#1b1d22"/><rect x="${ex + u * 0.35}" y="${hy + hs * 0.38}" width="${u * 0.5}" height="${u * 0.3}" fill="#1b1d22"/><rect x="${ex - u * 0.4}" y="${hy + hs * 0.7}" width="${u * 0.9}" height="${u * 0.2}" fill="#1b1d22"/>`);
  if (o.hair) g.push(`<rect x="${x - hs / 2 - u * 0.1}" y="${hy - u * 0.3}" width="${hs + u * 0.2}" height="${u * 0.9}" rx="${u * 0.3}" fill="${o.hair}"/>`);
  if (o.hat) g.push(`<rect x="${x - hs / 2 - u * 0.2}" y="${hy - u * 0.25}" width="${hs + u * 0.4}" height="${u * 0.55}" rx="${u * 0.2}" fill="${shade(o.hat, -0.2)}"/><rect x="${x - hs / 2 + u * 0.2}" y="${hy - u * 1.3}" width="${hs - u * 0.4}" height="${u * 1.2}" rx="${u * 0.3}" fill="${o.hat}"/>`);
  if (o.jet) g.push(`<rect x="${x - tw / 2 - u * 1.2}" y="${ty + u * 0.2}" width="${u * 1.3}" height="${th}" rx="${u * 0.4}" fill="#94a3b8"/><path d="M${x - tw / 2 - u * 1.1} ${ty + th}l${u * 0.55} ${u * 3.4}l${u * 0.55} ${-u * 3.4}z" fill="#f97316"/><path d="M${x - tw / 2 - u * 0.85} ${ty + th}l${u * 0.3} ${u * 2}l${u * 0.3} ${-u * 2}z" fill="#fde047"/>`);
  return `<g>${`<ellipse cx="${x}" cy="${y + u * 0.15}" rx="${tw * 0.75}" ry="${u * 0.45}" fill="#000" opacity=".22"/>`}${g.join("")}</g>`;
}
/** Big chunky game logo with an outline and a drop shadow. lines = ["BRICK", "TYCOON"] */
function logo(defs, lines, o = {}) {
  const id = uid(), cx = o.x ?? 240, cy = o.y ?? 78, size = o.size || 44, rot = o.rot ?? -4;
  defs.push(`<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.top || "#fff"}"/><stop offset="1" stop-color="${o.bottom || "#ffe066"}"/></linearGradient>`);
  const t = lines.map((l, i) => {
    const sz = (Array.isArray(o.sizes) ? o.sizes[i] : null) || size, yy = cy + i * size * 0.98 - (lines.length - 1) * size * 0.45;
    const common = `x="${cx}" y="${yy}" text-anchor="middle" font-family="Nunito, 'Arial Black', system-ui, sans-serif" font-weight="900" font-size="${sz}" letter-spacing="${o.ls ?? 1}"${o.italic ? ` font-style="italic"` : ""}`;
    return `<text ${common} fill="#000" opacity=".35" transform="translate(4 6)">${esc(l)}</text>
      <text ${common} fill="none" stroke="${o.stroke || "#1f1147"}" stroke-width="${sz * 0.22}" stroke-linejoin="round">${esc(l)}</text>
      <text ${common} fill="url(#${id})">${esc(l)}</text>`;
  }).join("");
  return `<g transform="rotate(${rot} ${cx} ${cy})">${t}</g>`;
}
const coin = (x, y, r = 8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#facc15"/><circle cx="${x}" cy="${y}" r="${r * 0.62}" fill="none" stroke="#fde68a" stroke-width="${r * 0.22}"/><rect x="${x - r * 0.12}" y="${y - r * 0.4}" width="${r * 0.24}" height="${r * 0.8}" fill="#b45309"/>`;
const sparkle = (x, y, s = 6, c = "#fff") => `<path d="M${x} ${y - s}L${x + s * 0.25} ${y - s * 0.25}L${x + s} ${y}L${x + s * 0.25} ${y + s * 0.25}L${x} ${y + s}L${x - s * 0.25} ${y + s * 0.25}L${x - s} ${y}L${x - s * 0.25} ${y - s * 0.25}Z" fill="${c}"/>`;
function pet(x, y, s, c, c2, kind = "dog") {
  const ear = kind === "cat" ? `<path d="M${x - s * 0.32} ${y - s * 0.92}l${s * 0.1} ${-s * 0.28}l${s * 0.16} ${s * 0.22}z M${x + s * 0.06} ${y - s * 0.92}l${s * 0.1} ${-s * 0.28}l${s * 0.16} ${s * 0.22}z" fill="${c}"/>`
    : kind === "bunny" ? `<rect x="${x - s * 0.28}" y="${y - s * 1.35}" width="${s * 0.13}" height="${s * 0.45}" rx="${s * 0.06}" fill="${c}"/><rect x="${x + s * 0.02}" y="${y - s * 1.35}" width="${s * 0.13}" height="${s * 0.45}" rx="${s * 0.06}" fill="${c}"/>`
    : `<ellipse cx="${x - s * 0.3}" cy="${y - s * 0.78}" rx="${s * 0.1}" ry="${s * 0.18}" fill="${c2}"/><ellipse cx="${x + s * 0.18}" cy="${y - s * 0.78}" rx="${s * 0.1}" ry="${s * 0.18}" fill="${c2}"/>`;
  return `<g><ellipse cx="${x}" cy="${y}" rx="${s * 0.5}" ry="${s * 0.07}" fill="#000" opacity=".2"/>
    <ellipse cx="${x + s * 0.1}" cy="${y - s * 0.28}" rx="${s * 0.45}" ry="${s * 0.28}" fill="${c}"/>
    <rect x="${x - s * 0.2}" y="${y - s * 0.12}" width="${s * 0.1}" height="${s * 0.14}" fill="${shade(c, -0.25)}"/><rect x="${x + s * 0.32}" y="${y - s * 0.12}" width="${s * 0.1}" height="${s * 0.14}" fill="${shade(c, -0.25)}"/>
    ${ear}<circle cx="${x - s * 0.06}" cy="${y - s * 0.62}" r="${s * 0.3}" fill="${c}"/>
    <circle cx="${x - s * 0.16}" cy="${y - s * 0.66}" r="${s * 0.045}" fill="#111"/><circle cx="${x + s * 0.06}" cy="${y - s * 0.66}" r="${s * 0.045}" fill="#111"/>
    <ellipse cx="${x - s * 0.05}" cy="${y - s * 0.54}" rx="${s * 0.07}" ry="${s * 0.04}" fill="${c2}"/></g>`;
}
function creature(x, y, s, c, c2, extra = "tie") { // a goofy "brainrot"
  return `<g><ellipse cx="${x}" cy="${y}" rx="${s * 0.45}" ry="${s * 0.07}" fill="#000" opacity=".2"/>
    <path d="M${x - s * 0.18} ${y - s * 0.25}L${x - s * 0.2} ${y}M${x + s * 0.18} ${y - s * 0.25}L${x + s * 0.2} ${y}" stroke="#1f2937" stroke-width="${s * 0.06}" stroke-linecap="round"/>
    <ellipse cx="${x}" cy="${y - s * 0.52}" rx="${s * 0.38}" ry="${s * 0.32}" fill="${c}" stroke="rgba(0,0,0,.3)" stroke-width="${s * 0.03}"/>
    <circle cx="${x - s * 0.12}" cy="${y - s * 0.58}" r="${s * 0.08}" fill="#fff"/><circle cx="${x + s * 0.12}" cy="${y - s * 0.58}" r="${s * 0.08}" fill="#fff"/>
    <circle cx="${x - s * 0.1}" cy="${y - s * 0.57}" r="${s * 0.04}" fill="#111"/><circle cx="${x + s * 0.14}" cy="${y - s * 0.57}" r="${s * 0.04}" fill="#111"/>
    <path d="M${x - s * 0.1} ${y - s * 0.43}Q${x} ${y - s * 0.36} ${x + s * 0.1} ${y - s * 0.43}" stroke="#111" stroke-width="${s * 0.03}" fill="none"/>
    ${extra === "tie" ? `<path d="M${x} ${y - s * 0.34}l${s * 0.05} ${s * 0.12}l${-s * 0.05} ${s * 0.06}l${-s * 0.05} ${-s * 0.06}z" fill="${c2}"/>` : ""}
    ${extra === "crown" ? `<path d="M${x - s * 0.16} ${y - s * 0.82}l${s * 0.08} ${-s * 0.14}l${s * 0.08} ${s * 0.08}l${s * 0.08} ${-s * 0.14}l${s * 0.08} ${s * 0.14}z" fill="#facc15"/>` : ""}
    ${extra === "glasses" ? `<rect x="${x - s * 0.22}" y="${y - s * 0.63}" width="${s * 0.18}" height="${s * 0.1}" fill="#111"/><rect x="${x + s * 0.04}" y="${y - s * 0.63}" width="${s * 0.18}" height="${s * 0.1}" fill="#111"/>` : ""}</g>`;
}
function building(x, groundY, w, h, c, lit = 0.5, r = Math.random) {
  let s = `<rect x="${x}" y="${groundY - h}" width="${w}" height="${h}" fill="${c}"/><rect x="${x}" y="${groundY - h}" width="${w}" height="4" fill="#fff" opacity=".12"/>`;
  for (let wy = groundY - h + 12; wy < groundY - 12; wy += 16) for (let wx = x + 8; wx < x + w - 10; wx += 14) s += `<rect x="${wx}" y="${wy}" width="7" height="9" fill="${r() < lit ? "#fde68a" : "#1e293b"}" opacity=".9"/>`;
  return s;
}

// ---------------- the scenes ----------------
const SCENES = {
  obby(d) {
    return sky(d, "#ff9a5a", "#ffd27a", "#ffb56b") + sun(d, 380, 70, 26) + cloud(40, 60, 1.1) + cloud(280, 40, 0.8)
      + `<path d="M150 270L170 120L230 120L250 270Z" fill="#7c2d12" opacity=".35"/>`
      + block(26, 200, 70, 16, 16, "#4ade80", true) + block(118, 172, 56, 14, 14, "#60a5fa", true) + block(196, 146, 52, 14, 14, "#a78bfa", true)
      + block(276, 120, 56, 14, 14, "#f472b6", true) + block(360, 96, 74, 16, 16, "#facc15", true)
      + `<rect x="420" y="40" width="4" height="56" fill="#374151"/><path d="M424 42L452 52L424 62Z" fill="#ef4444"/>`
      + glow(d, 240, 300, 240, "#ff3d00", 0.7) + `<path d="M0 236Q40 222 80 236T160 236T240 236T320 236T400 236T480 236V270H0Z" fill="#ff5a1f"/><path d="M0 248Q40 238 80 248T160 248T240 248T320 248T400 248T480 248V270H0Z" fill="#ffb21a"/>`
      + fig(232, 140, 62, { shirt: "#ef4444", pants: "#1e3a8a", pose: "jump" }) + fig(390, 96, 54, { shirt: "#22c55e", pose: "wave" });
  },
  tycoon(d) {
    let s = sky(d, "#5ec8ff", "#d6f2ff") + sun(d, 64, 54, 22) + cloud(330, 44) + cloud(170, 30, 0.7);
    s += `<rect x="0" y="210" width="480" height="60" fill="#65a30d"/><rect x="0" y="210" width="480" height="8" fill="#84cc16"/>`;
    s += block(250, 92, 150, 120, 40, "#b45309") + `<rect x="270" y="40" width="22" height="58" fill="#78350f"/><rect x="340" y="56" width="18" height="42" fill="#78350f"/>`;
    s += [0, 1, 2].map(i => `<circle cx="${282 + i * 14}" cy="${30 - i * 14}" r="${12 + i * 4}" fill="#e5e7eb" opacity="${0.8 - i * 0.2}"/>`).join("");
    for (let i = 0; i < 3; i++) s += `<rect x="${272 + i * 40}" y="${130}" width="26" height="30" fill="#fde68a"/>`;
    s += `<rect x="40" y="194" width="230" height="16" fill="#334155"/>` + [60, 110, 160, 210].map(x => block(x, 178, 22, 14, 10, ["#ef4444", "#3b82f6", "#22c55e", "#facc15"][x % 4])).join("");
    s += fig(110, 248, 64, { shirt: "#16a34a", pants: "#1f2937", hat: "#facc15", pose: "wave" });
    s += [0, 1, 2, 3].map(i => `<rect x="${410 + i * 6}" y="${232 - i * 10}" width="40" height="9" rx="2" fill="#22c55e" stroke="#14532d" stroke-width="2"/>`).join("") + coin(440, 190, 12) + coin(410, 176, 9);
    return s;
  },
  rain(d) {
    const r = rng("rain");
    let s = sky(d, "#3b0764", "#7c3aed", "#5b21b6") + `<rect x="0" y="222" width="480" height="48" fill="#1e1b4b"/><rect x="0" y="222" width="480" height="6" fill="#6366f1"/>`;
    for (let i = 0; i < 14; i++) { const x = r() * 470, y = r() * 190, sz = 14 + r() * 22, c = ["#f43f5e", "#22d3ee", "#facc15", "#4ade80", "#fb923c"][i % 5]; s += `<rect x="${x + sz * 0.3}" y="${y - 30}" width="${sz * 0.4}" height="30" fill="${c}" opacity=".25"/>` + block(x, y, sz, sz, sz * 0.6, c); }
    s += coin(120, 200, 9) + coin(330, 196, 9) + fig(240, 222, 70, { shirt: "#f97316", pants: "#0f172a", pose: "run", face: "focus" });
    return s;
  },
  colorfloor(d) {
    let s = sky(d, "#0ea5e9", "#bae6fd");
    const C = ["#ef4444", "#3b82f6", "#22c55e", "#facc15", "#a855f7", "#f97316"], r = rng("cf");
    for (let row = 0; row < 6; row++) for (let col = -2; col < 10; col++) {
      const y0 = 130 + row * row * 4.2 + row * 6, y1 = 130 + (row + 1) * (row + 1) * 4.2 + (row + 1) * 6, sc0 = 0.55 + row * 0.12, sc1 = 0.55 + (row + 1) * 0.12;
      const x0 = 240 + (col - 4) * 60 * sc0, x1 = 240 + (col - 3) * 60 * sc0, x2 = 240 + (col - 3) * 60 * sc1, x3 = 240 + (col - 4) * 60 * sc1;
      s += `<path d="M${x0} ${y0}L${x1} ${y0}L${x2} ${y1}L${x3} ${y1}Z" fill="${C[Math.floor(r() * 6)]}" stroke="#0f172a" stroke-width="2"/>`;
    }
    s += fig(150, 236, 62, { shirt: "#fff", pants: "#334155", pose: "run" }) + fig(330, 224, 56, { shirt: "#ec4899", pose: "jump", flip: true }) + fig(250, 196, 44, { shirt: "#14b8a6", pose: "wave" });
    return s;
  },
  candy(d) {
    let s = sky(d, "#ff9ad5", "#ffe4f3", "#ffc0e6") + cloud(40, 50) + cloud(330, 36, 0.9);
    s += `<path d="M0 220Q120 190 240 220T480 220V270H0Z" fill="#f9a8d4"/><path d="M0 238Q120 214 240 238T480 238V270H0Z" fill="#f472b6"/>`;
    for (const [x, h] of [[44, 120], [430, 140]]) { s += `<rect x="${x}" y="${230 - h}" width="12" height="${h}" fill="#fff"/>`; for (let k = 0; k < h; k += 18) s += `<path d="M${x} ${230 - h + k}l12 -8v8l-12 8z" fill="#ef4444"/>`; }
    s += `<rect x="372" y="150" width="6" height="80" fill="#fff"/><circle cx="375" cy="138" r="26" fill="#22d3ee"/><path d="M375 138m-18 0a18 18 0 1 1 36 0" stroke="#fff" stroke-width="6" fill="none"/>`;
    s += block(120, 186, 90, 18, 18, "#fde047", true) + block(230, 150, 80, 18, 18, "#a78bfa", true) + `<rect x="124" y="204" width="90" height="10" fill="#fff" opacity=".7"/>`;
    s += fig(170, 186, 58, { shirt: "#f43f5e", pants: "#7c3aed", pose: "run" });
    return s;
  },
  spiral(d) {
    let s = sky(d, "#1e3a8a", "#60a5fa", "#3b82f6") + sun(d, 400, 60, 18, "#fef9c3");
    for (let i = 0; i < 4; i++) s += cloud(i * 130 - 20, 230 + (i % 2) * 10, 1.4, 0.95);
    s += `<rect x="226" y="60" width="28" height="200" fill="#94a3b8"/><rect x="226" y="60" width="8" height="200" fill="#cbd5e1"/>`;
    for (let i = 0; i < 9; i++) { const a = i * 0.8, x = 240 + Math.cos(a) * 70, y = 230 - i * 20, front = Math.sin(a) > 0; s += front ? "" : block(x - 22, y, 44, 10, 10, ["#38bdf8", "#a78bfa", "#f472b6", "#34d399"][i % 4]); }
    for (let i = 0; i < 9; i++) { const a = i * 0.8, x = 240 + Math.cos(a) * 70, y = 230 - i * 20, front = Math.sin(a) > 0; s += front ? block(x - 22, y, 44, 10, 10, ["#38bdf8", "#a78bfa", "#f472b6", "#34d399"][i % 4]) : ""; }
    s += fig(240 + Math.cos(5.6) * 70, 230 - 7 * 20, 42, { shirt: "#facc15", pose: "jump" });
    return s;
  },
  lava(d) {
    let s = sky(d, "#450a0a", "#ea580c", "#991b1b");
    for (let i = 0; i < 6; i++) s += block(40 + i * 72, 190 - i * 26 + (i % 2) * 10, 56, 12, 14, ["#78716c", "#57534e"][i % 2]);
    s += glow(d, 240, 290, 300, "#ffb703", 0.9) + `<path d="M0 222Q30 210 60 222T120 222T180 222T240 222T300 222T360 222T420 222T480 222V270H0Z" fill="#ff6a00"/>`;
    for (let i = 0; i < 10; i++) s += `<circle cx="${i * 50 + 20}" cy="${240 + (i % 3) * 8}" r="${4 + (i % 3) * 2}" fill="#fde047" opacity=".8"/>`;
    s += fig(330, 128, 56, { shirt: "#3b82f6", pose: "jump" }) + fig(120, 168, 50, { shirt: "#e11d48", pose: "run", flip: true });
    return s;
  },
  arena(d) {
    const r = rng("arena");
    let s = sky(d, "#1e1b4b", "#f97316", "#7c3aed");
    for (let i = 0; i < 12; i++) s += building(i * 42 - 10, 210, 38 + r() * 14, 60 + r() * 110, ["#1f2937", "#312e81", "#1e293b"][i % 3], 0.35, r);
    s += `<rect x="0" y="210" width="480" height="60" fill="#334155"/><rect x="0" y="236" width="480" height="4" fill="#facc15" opacity=".7"/>`;
    s += block(200, 182, 80, 28, 18, "#b45309") + block(40, 190, 50, 20, 14, "#0f766e");
    s += fig(120, 250, 84, { shirt: "#2563eb", pants: "#0f172a", pose: "aim", gun: "#111827", face: "focus" });
    s += fig(370, 246, 80, { shirt: "#dc2626", pants: "#1f2937", pose: "aim", gun: "#374151", flip: true, face: "focus", hat: "#111827" });
    s += glow(d, 178, 148, 22, "#fde047", 1) + `<path d="M178 140l26 6l-26 6z" fill="#fef08a"/><line x1="200" y1="146" x2="320" y2="140" stroke="#fde68a" stroke-width="2" opacity=".8"/>`;
    return s;
  },
  jet(d) {
    let s = sky(d, "#0ea5e9", "#e0f2fe") + cloud(30, 70, 1.2) + cloud(300, 180, 1) + cloud(380, 50, 0.7);
    s += `<rect x="360" y="0" width="46" height="90" fill="#16a34a"/><rect x="354" y="80" width="58" height="16" fill="#22c55e"/><rect x="360" y="190" width="46" height="80" fill="#16a34a"/><rect x="354" y="182" width="58" height="16" fill="#22c55e"/>`;
    for (let i = 0; i < 5; i++) s += coin(120 + i * 44, 120 - Math.sin(i) * 20, 9);
    s += fig(140, 180, 72, { shirt: "#f59e0b", pants: "#1e293b", pose: "jump", jet: true });
    return s;
  },
  garden(d) {
    let s = sky(d, "#7dd3fc", "#f0fdf4") + sun(d, 400, 56, 24) + cloud(60, 50);
    s += `<rect x="0" y="150" width="480" height="120" fill="#65a30d"/>`;
    for (let row = 0; row < 3; row++) for (let col = 0; col < 5; col++) {
      const x = 40 + col * 82 + row * 10, y = 170 + row * 30;
      s += `<rect x="${x}" y="${y}" width="66" height="22" rx="4" fill="#78350f"/>`;
      const c = ["#ef4444", "#f97316", "#facc15", "#a855f7", "#22c55e"][(col + row) % 5];
      for (let k = 0; k < 3; k++) s += `<rect x="${x + 10 + k * 20}" y="${y - 12}" width="4" height="14" fill="#15803d"/><circle cx="${x + 12 + k * 20}" cy="${y - 14}" r="6" fill="${c}"/>`;
    }
    s += fig(250, 250, 60, { shirt: "#22c55e", pants: "#78350f", hat: "#facc15", pose: "wave" }) + `<path d="M200 220l20 -8l6 14l-20 6z" fill="#38bdf8"/>`;
    return s;
  },
  brainrot(d) {
    let s = sky(d, "#22c55e", "#bbf7d0") + `<rect x="0" y="160" width="480" height="110" fill="#4b9a45"/>`;
    s += `<path d="M190 270L215 120H265L290 270Z" fill="#b91c1c"/><path d="M190 270L215 120" stroke="#facc15" stroke-width="5"/><path d="M290 270L265 120" stroke="#facc15" stroke-width="5"/>`;
    s += creature(240, 160, 46, "#f6d365", "#e74c3c", "tie") + creature(250, 220, 56, "#a855f7", "#f472b6", "crown") + creature(222, 196, 40, "#38bdf8", "#111", "glasses");
    s += fig(110, 240, 70, { shirt: "#111827", pants: "#374151", pose: "run", face: "focus" }) + creature(110, 160, 40, "#fde047", "#111", "glasses");
    s += `<rect x="360" y="170" width="100" height="70" fill="#93c5fd" opacity=".9"/><rect x="360" y="190" width="8" height="30" fill="#ef4444"/>` + creature(410, 226, 38, "#ef4444", "#fff", "crown");
    return s;
  },
  zombies(d) {
    let s = sky(d, "#020617", "#14532d", "#0f172a") + `<circle cx="390" cy="60" r="30" fill="#fef9c3"/>` + glow(d, 390, 60, 90, "#fef9c3", 0.25);
    const r = rng("z");
    for (let i = 0; i < 9; i++) s += building(i * 56 - 10, 210, 46, 50 + r() * 80, "#111827", 0.15, r);
    s += `<rect x="0" y="210" width="480" height="60" fill="#1c1917"/>`;
    s += fig(300, 246, 70, { skin: "#65a30d", shirt: "#57534e", pants: "#1e3a8a", pose: "zombie", flip: true }) + fig(380, 236, 62, { skin: "#4d7c0f", shirt: "#7f1d1d", pants: "#292524", pose: "zombie", flip: true }) + fig(440, 228, 54, { skin: "#84cc16", shirt: "#44403c", pose: "zombie", flip: true });
    s += fig(110, 250, 80, { shirt: "#b45309", pants: "#1f2937", pose: "aim", gun: "#111827", face: "focus", hat: "#365314" });
    s += `<rect x="30" y="214" width="26" height="36" fill="#7c2d12"/>` + glow(d, 43, 205, 30, "#f97316", 0.9) + `<path d="M34 214q9 -24 18 0z" fill="#fbbf24"/>`;
    return s;
  },
  pets(d) {
    let s = sky(d, "#fbcfe8", "#e0f2fe") + cloud(40, 40, 1) + cloud(320, 30, 0.8) + `<rect x="0" y="180" width="480" height="90" fill="#86efac"/>`;
    s += block(320, 110, 110, 70, 30, "#fde68a") + `<path d="M314 110L375 64L440 110Z" fill="#db2777"/><rect x="362" y="140" width="24" height="40" fill="#92400e"/>`;
    s += fig(170, 240, 70, { shirt: "#f472b6", pants: "#1d4ed8", pose: "wave", hair: "#92400e" });
    s += pet(240, 244, 52, "#c08552", "#f5deb3", "dog") + pet(100, 246, 44, "#f59e0b", "#fde68a", "cat") + pet(300, 236, 34, "#f5f5f4", "#f9a8d4", "bunny");
    s += [0, 1, 2].map(i => `<path d="M${200 + i * 30} ${150 - i * 14}c-6 -8 -16 0 0 12c16 -12 6 -20 0 -12z" fill="#ef4444"/>`).join("");
    return s;
  },
  casino(d) {
    // a dark velvet room, spotlights, a gold slot machine, chips and flying coins
    let s = sky(d, "#1e0b3a", "#4c0d3b", "#2e1065") + glow(d, 120, 40, 140, "#a855f7", 0.45) + glow(d, 380, 30, 140, "#f43f5e", 0.4);
    for (let i = 0; i < 14; i++) s += `<circle cx="${18 + i * 34}" cy="14" r="4" fill="${i % 2 ? "#fde047" : "#fb7185"}"/>`;
    s += `<rect x="0" y="200" width="480" height="70" fill="#14532d"/><rect x="0" y="200" width="480" height="6" fill="#facc15"/>`;
    // slot machine
    s += block(300, 112, 100, 92, 30, "#eab308") + `<rect x="312" y="126" width="76" height="38" rx="4" fill="#fff"/>`
      + ["7", "7", "7"].map((t, i) => `<text x="${325 + i * 25}" y="155" text-anchor="middle" font-family="Nunito, 'Arial Black', sans-serif" font-weight="900" font-size="28" fill="#dc2626">${t}</text>`).join("")
      + `<rect x="312" y="172" width="76" height="20" rx="4" fill="#7c2d12"/><rect x="408" y="120" width="6" height="40" fill="#9ca3af"/><circle cx="411" cy="116" r="9" fill="#ef4444"/>`;
    // chip stacks
    const chips = (x, y, n, c) => { let t = ""; for (let i = 0; i < n; i++) t += `<ellipse cx="${x}" cy="${y - i * 6}" rx="16" ry="6" fill="${shade(c, -0.25)}"/><ellipse cx="${x}" cy="${y - i * 6 - 2}" rx="16" ry="6" fill="${c}" stroke="#fff" stroke-width="1.5" stroke-dasharray="4 4"/>`; return t; };
    s += chips(60, 246, 6, "#ef4444") + chips(96, 250, 4, "#3b82f6") + chips(440, 250, 5, "#22c55e");
    // a card fan
    s += [-18, 0, 18].map((r, i) => `<g transform="rotate(${r} 250 250)"><rect x="232" y="196" width="36" height="52" rx="4" fill="#fff" stroke="#111" stroke-width="1"/><text x="250" y="230" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="900" font-size="20" fill="${i === 1 ? "#111" : "#dc2626"}">${["A", "K", "♥"][i]}</text></g>`).join("");
    s += fig(170, 244, 72, { shirt: "#111827", pants: "#111827", pose: "jump", hat: "#facc15" });
    s += coin(120, 120, 10) + coin(210, 100, 8) + coin(270, 140, 7) + coin(40, 160, 9) + sparkle(150, 90, 7, "#fde047") + sparkle(440, 80, 6, "#fde047");
    return s;
  },
  draw(d) {
    // a sketchbook page with doodles, crayons and a player holding a giant pencil
    let s = sky(d, "#fdf4ff", "#fae8ff");
    for (let y = 30; y < 270; y += 22) s += `<line x1="0" y1="${y}" x2="480" y2="${y}" stroke="#93c5fd" stroke-width="1" opacity=".6"/>`;
    s += `<line x1="44" y1="0" x2="44" y2="270" stroke="#f87171" stroke-width="2" opacity=".7"/>`;
    // doodles: a house, a sun, a cat face, a squiggle
    s += `<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="5">
      <path d="M300 214V160L344 126L388 160V214Z" stroke="#2563eb"/><path d="M332 214V186H356V214" stroke="#2563eb"/>
      <circle cx="420" cy="58" r="18" stroke="#f59e0b"/><path d="M420 28V18M420 98V88M390 58H380M460 58H450M399 37L392 30M441 79L448 86M441 37L448 30M399 79L392 86" stroke="#f59e0b"/>
      <path d="M78 150C96 120 118 176 140 146S180 118 198 150" stroke="#22c55e"/>
      <circle cx="110" cy="214" r="24" stroke="#ec4899"/><path d="M90 196L92 176L104 190M130 196L128 176L116 190" stroke="#ec4899"/>
      <path d="M102 212h1M118 212h1M104 224q6 6 12 0" stroke="#ec4899"/></g>`;
    // crayons
    s += ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7"].map((c, i) => `<g transform="rotate(${-20 + i * 9} ${240 + i * 20} 250)"><rect x="${232 + i * 20}" y="214" width="14" height="44" rx="3" fill="${c}"/><path d="M${232 + i * 20} 214L${239 + i * 20} 200L${246 + i * 20} 214Z" fill="${shade(c, 0.2)}"/><rect x="${232 + i * 20}" y="228" width="14" height="6" fill="#fff" opacity=".5"/></g>`).join("");
    // player with a giant pencil
    s += fig(214, 250, 74, { shirt: "#a855f7", pants: "#1e3a8a", pose: "wave", hair: "#422006" });
    s += `<g transform="rotate(-38 250 150)"><rect x="244" y="96" width="14" height="78" fill="#facc15"/><rect x="244" y="96" width="14" height="10" fill="#f472b6"/><rect x="244" y="104" width="14" height="4" fill="#9ca3af"/><path d="M244 174L251 192L258 174Z" fill="#fde68a"/><path d="M248.5 186L251 192L253.5 186Z" fill="#111"/></g>`;
    s += sparkle(280, 110, 7, "#f0abfc") + sparkle(60, 60, 6, "#93c5fd");
    return s;
  },
};
const TITLES = {
  obby: ["LAVA", "OBBY"], tycoon: ["BRICK", "TYCOON"], rain: ["BLOCK", "RAIN"], colorfloor: ["COLOR", "FLOOR"], candy: ["CANDY", "SPEEDWAY"],
  spiral: ["SKY", "SPIRAL"], lava: ["LAVA", "RISING"], arena: ["BLITZ", "ARENA"], jet: ["JET", "BRICK"], garden: ["GARDEN", "GROW"],
  brainrot: ["BRAINROT", "HEIST"], zombies: ["ZOMBIE", "APOCALYPSE"], pets: ["PET", "HAVEN"],
  casino: ["BRICK", "CASINO"], donate: ["PLS", "DONATE"], boat: ["BUILD A", "BOAT"], orbit: ["ORBIT", "IDLE"], coins: ["COLLECT", "1M COINS"],
  shred: ["SHRED", "1B DOLLARS"], draw: ["DRAW", "ME"], beat: ["BEAT", "BATTLE"], night: ["NIGHT SHIFT", "AT BRICKY'S"], tax: ["TAX EVASION", "TYCOON"],
  spin: ["SPIN", "CLASH"],
};
const LOGO_STYLE = {
  obby: { bottom: "#ffb703", stroke: "#7f1d1d" }, tycoon: { bottom: "#fde047", stroke: "#14532d" }, rain: { bottom: "#67e8f9", stroke: "#1e1b4b" },
  colorfloor: { bottom: "#fef08a", stroke: "#0f172a" }, candy: { bottom: "#f9a8d4", stroke: "#831843", sizes: [44, 34] }, spiral: { bottom: "#bae6fd", stroke: "#1e3a8a" },
  lava: { bottom: "#fb923c", stroke: "#450a0a" }, arena: { bottom: "#fde047", stroke: "#111827", italic: true, rot: -6 }, jet: { bottom: "#fde047", stroke: "#0c4a6e" },
  garden: { bottom: "#bbf7d0", stroke: "#14532d" }, brainrot: { bottom: "#fef08a", stroke: "#7f1d1d", sizes: [40, 40] }, zombies: { bottom: "#a3e635", stroke: "#052e16", sizes: [42, 30] },
  pets: { bottom: "#fbcfe8", stroke: "#831843" },
  casino: { bottom: "#fde047", stroke: "#3f0d12", sizes: [40, 46] }, donate: { bottom: "#86efac", stroke: "#064e3b", sizes: [36, 46] },
  boat: { bottom: "#7dd3fc", stroke: "#0c4a6e", sizes: [34, 48] }, orbit: { bottom: "#c4b5fd", stroke: "#1e1b4b" },
  coins: { bottom: "#fde047", stroke: "#713f12", sizes: [36, 40] }, shred: { bottom: "#bbf7d0", stroke: "#14532d", sizes: [46, 32] },
  draw: { bottom: "#f0abfc", stroke: "#4a044e", sizes: [48, 48] }, beat: { bottom: "#f0abfc", stroke: "#2e1065", italic: true },
  night: { bottom: "#fca5a5", stroke: "#1c0505", sizes: [34, 30], rot: -2 }, tax: { bottom: "#bbf7d0", stroke: "#14532d", sizes: [34, 40] },
  spin: { bottom: "#93c5fd", stroke: "#172554", italic: true, rot: -6 },
};
/** Only the logo, on a see-through 480 x 270 picture (for putting over a screenshot of the game). */
export function logoArt(kind) {
  const d = [];
  const body = logo(d, TITLES[kind] || [String(kind).toUpperCase()], LOGO_STYLE[kind] || {});
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 270" width="480" height="270"><defs>${d.join("")}</defs>${body}</svg>`;
}
export const LOGO_KINDS = Object.keys(TITLES);
/** A generic scene for Studio projects and templates (different colors for every title). */
function generic(d, title, seed) {
  const r = rng(seed || title), hue = Math.floor(r() * 360), c = (h, s, l) => `hsl(${(hue + h) % 360},${s}%,${l}%)`;
  let s = sky(d, c(0, 70, 55), c(30, 80, 85)) + cloud(30 + r() * 100, 40 + r() * 30, 0.9) + cloud(300 + r() * 80, 30 + r() * 30, 0.7);
  s += `<rect x="0" y="200" width="480" height="70" fill="#4ade80"/><rect x="0" y="200" width="480" height="8" fill="#86efac"/>`;
  for (let i = 0; i < 5; i++) s += block(30 + i * 90 + r() * 20, 180 - r() * 80, 40 + r() * 30, 14, 14, `hsl(${(hue + i * 60) % 360},75%,60%)`, true);
  s += fig(240, 236, 64, { shirt: c(180, 70, 50), pants: "#1f2937", pose: "wave" });
  const words = String(title || "My Game").toUpperCase().split(/\s+/).filter(Boolean);
  const lines = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : words.length === 2 && words.join(" ").length > 12 ? words : [words.join(" ")];
  const longest = Math.max(...lines.map(l => l.length), 1);
  s += logo(d, lines, { size: Math.min(48, Math.max(20, 360 / longest)), stroke: c(200, 60, 20), bottom: c(40, 90, 75) });
  return s;
}

/** The artwork for a game ("obby", "arena"...) or a Studio project ("studio" / "template" with a title). */
export function gameArt(kind, o = {}) {
  const d = [];
  let body;
  if (SCENES[kind]) body = SCENES[kind](d) + logo(d, TITLES[kind], LOGO_STYLE[kind] || {});
  else body = generic(d, o.title, o.seed);
  const vb = o.square ? "105 0 270 270" : "0 0 480 270";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(o.title || TITLES[kind]?.join(" ") || "")}"><defs>${d.join("")}</defs>${body}</svg>`;
}
export const ART_KINDS = Object.keys(SCENES);

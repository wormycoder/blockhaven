// Blocky avatar: SVG for the website and canvas drawing for 2D games.
// Worn items live on the avatar as { hat: {id, art}, face: {id, art}, shirt: {id, art, back, base, sleeves}, skin: {id, art} }.
// Plain avatars are drawn with simple rectangles. Avatars with body paint or see-through clothes
// use the per-side pictures from bodypaint.js instead, so they look the same in 2D and 3D.
import { PALETTE, ITEM_PALETTE, ITEM_TYPES, cleanEquip, artSVG, drawArt, hatBox, isHex, allowInvisible, invisAllowed } from "./assets.js";
import { usesSides, hiddenParts, sideURL, sideCanvas } from "./bodypaint.js";
import { animPackOk } from "./animpacks.js";
import { cleanGear } from "./gear.js";

export { PALETTE, ITEM_PALETTE, ITEM_TYPES, allowInvisible, invisAllowed };
export const DEFAULT_AVATAR = { head: "#ffcf9e", torso: "#4f7cff", arms: "#ffcf9e", legs: "#2f3542" };

/** Cleans an avatar object (from the database or anywhere) so it is always safe to draw. */
export function fixA(a) {
  a = a || {};
  const out = {};
  for (const k of ["head", "torso", "arms", "legs"]) out[k] = isHex(a[k]) ? a[k].toLowerCase() : DEFAULT_AVATAR[k];
  for (const k of Object.keys(ITEM_TYPES)) {
    if (ITEM_TYPES[k].gear) continue;   // (accessories are worn in the gear list below)
    const it = cleanEquip(a[k], k);
    if (it) out[k] = it;
  }
  if (animPackOk(a.anim) || /^m:[\w-]{4,40}$/.test(a.anim || "")) out.anim = a.anim; // the animation pack you're using (Marketplace → Animations; "m:{id}" = one a player made)
  // 3D gear: backpacks, shoulder pets, uploaded models (see gear.js)
  const gear = cleanGear(a.gear);
  if (gear.length) out.gear = gear;
  // body parts you switched off in the Avatar editor (only hidden in games that allow invisible avatars)
  if (a.hide && typeof a.hide === "object") {
    const h = {};
    for (const k of ["head", "torso", "rarm", "larm", "rleg", "lleg"]) if (a.hide[k] === true) h[k] = true;
    if (Object.keys(h).length) out.hide = h;
  }
  return out;
}

const sleeveFrac = s => (s === "long" ? 1 : s === "short" ? 0.42 : 0);

const defaultFace = (x, y, w) => {
  const ex = w * 0.27, ey = w * 0.38, r = w * 0.075;
  return `<rect x="${x + ex - r}" y="${y + ey - r * 1.4}" width="${r * 2}" height="${r * 2.8}" rx="${r}" fill="#1b1d22"/>
  <rect x="${x + w - ex - r}" y="${y + ey - r * 1.4}" width="${r * 2}" height="${r * 2.8}" rx="${r}" fill="#1b1d22"/>
  <path d="M${x + w * 0.3} ${y + w * 0.64} Q${x + w / 2} ${y + w * 0.8} ${x + w * 0.7} ${y + w * 0.64}" stroke="#1b1d22" stroke-width="${w * 0.07}" fill="none" stroke-linecap="round"/>`;
};

function hatSVG(a, hx, hy, hs) {
  if (!a.hat) return "";
  const b = hatBox(a.hat.art, hx, hy, hs);
  return artSVG(a.hat.art, "hat", b.x, b.y, b.w, b.h);
}

// front-view boxes for each body part in the two SVG layouts (the avatar's right side is on your left)
const FULL = { head: [34, 4, 32, 32], rarm: [11, 38, 15, 44], larm: [74, 38, 15, 44], torso: [27, 38, 46, 44], rleg: [27, 84, 22.5, 50], lleg: [50.5, 84, 22.5, 50] };
const HEADSHOT = { torso: [14, 74, 72, 44], head: [32, 34, 36, 36] };
const sideImg = (a, part, [x, y, w, h]) =>
  `<image href="${sideURL(a, part, "f")}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`;

/** mode: "full" (whole body) or "head" (headshot for circles) */
export function avatarSVG(a, mode = "full") {
  a = fixA(a);
  if (usesSides(a)) {
    const hide = hiddenParts(a), boxes = mode === "head" ? HEADSHOT : FULL;
    const order = mode === "head" ? ["torso", "head"] : ["rarm", "larm", "torso", "rleg", "lleg", "head"];
    const hs = boxes.head;
    return `<svg viewBox="${mode === "head" ? "0 0 100 100" : "0 -26 100 176"}" class="av-svg" aria-hidden="true">
      ${order.filter(p => !hide[p]).map(p => sideImg(a, p, boxes[p])).join("")}
      ${hatSVG(a, hs[0], hs[1], hs[2])}</svg>`;
  }
  const shade = "rgba(0,0,0,.14)";
  const torso = a.shirt?.base || a.torso;
  if (mode === "head") {
    const hx = 32, hy = 34, hs = 36;
    return `<svg viewBox="0 0 100 100" class="av-svg" aria-hidden="true">
      <rect x="14" y="74" width="72" height="44" rx="8" fill="${torso}"/>
      ${a.shirt?.art ? artSVG(a.shirt.art, "shirt", 14, 74, 72, 44) : ""}
      <rect x="14" y="74" width="72" height="6" rx="3" fill="${shade}"/>
      <rect x="${hx}" y="${hy}" width="${hs}" height="${hs}" rx="7" fill="${a.head}"/>
      <rect x="${hx}" y="${hy + hs - 6}" width="${hs}" height="6" rx="3" fill="${shade}"/>
      ${a.face ? artSVG(a.face.art, "face", hx, hy, hs, hs) : defaultFace(hx, hy, hs)}
      ${hatSVG(a, hx, hy, hs)}
    </svg>`;
  }
  const hx = 34, hy = 4, hs = 32;
  const sl = a.shirt ? sleeveFrac(a.shirt.sleeves) : 0;
  const arm = x => `<rect x="${x}" y="38" width="15" height="44" rx="4" fill="${a.arms}"/>` +
    (sl ? `<rect x="${x}" y="38" width="15" height="${44 * sl}" rx="4" fill="${torso}"/>` + (sl < 1 ? `<rect x="${x}" y="${38 + 44 * sl - 4}" width="15" height="4" fill="${torso}"/>` : "") : "");
  return `<svg viewBox="0 -26 100 176" class="av-svg" aria-hidden="true">
    <rect x="${hx}" y="${hy}" width="${hs}" height="${hs}" rx="6" fill="${a.head}"/>
    ${a.face ? artSVG(a.face.art, "face", hx, hy, hs, hs) : defaultFace(hx, hy, hs)}
    ${arm(11)}${arm(74)}
    <rect x="27" y="38" width="46" height="44" rx="4" fill="${torso}"/>
    ${a.shirt?.art ? artSVG(a.shirt.art, "shirt", 27, 38, 46, 44) : ""}
    <rect x="27" y="76" width="46" height="6" rx="3" fill="${shade}"/>
    <rect x="27" y="84" width="22.5" height="50" rx="4" fill="${a.legs}"/>
    <rect x="50.5" y="84" width="22.5" height="50" rx="4" fill="${a.legs}"/>
    ${hatSVG(a, hx, hy, hs)}
  </svg>`;
}

/** Draws the front picture of a body part into a box on a 2D canvas. */
function drawPart(ctx, a, part, x, y, w, h) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sideCanvas(a, part, "f"), x, y, w, h);
  ctx.restore();
}

/** Draw a side-on blocky figure on a 2D canvas. (x, y) = feet centre, h = total height. */
export function drawAvatar(ctx, a, x, y, h, opts = {}) {
  a = fixA(a);
  const u = h / 10;
  const swing = opts.swing || 0;
  const hs = 2.8 * u, hx = -1.4 * u, hy = -10.2 * u;
  ctx.save();
  ctx.translate(x, y);
  if (usesSides(a)) {
    const hide = hiddenParts(a);
    const box = {
      rleg: [-2 * u, -4 * u + swing * u * 0.5, 1.9 * u, 4 * u - swing * u * 0.5],
      lleg: [0.1 * u, -4 * u - swing * u * 0.5, 1.9 * u, 4 * u + swing * u * 0.5],
      rarm: [-3.6 * u, -7.6 * u, 1.5 * u, 3.6 * u], larm: [2.1 * u, -7.6 * u, 1.5 * u, 3.6 * u],
      torso: [-2 * u, -7.8 * u, 4 * u, 3.9 * u], head: [hx, hy, hs, hs],
    };
    for (const p of ["rleg", "lleg", "rarm", "larm", "torso", "head"]) if (!hide[p]) drawPart(ctx, a, p, ...box[p]);
  } else {
    const torso = a.shirt?.base || a.torso;
    const sl = a.shirt ? sleeveFrac(a.shirt.sleeves) : 0;
    const r = (cx, cy, w, hh, c) => { ctx.fillStyle = c; ctx.fillRect(cx, cy, w, hh); };
    r(-2 * u, -4 * u + swing * u * 0.5, 1.9 * u, 4 * u - swing * u * 0.5, a.legs);
    r(0.1 * u, -4 * u - swing * u * 0.5, 1.9 * u, 4 * u + swing * u * 0.5, a.legs);
    for (const ax of [-3.6, 2.1]) {
      r(ax * u, -7.6 * u, 1.5 * u, 3.6 * u, a.arms);
      if (sl) r(ax * u, -7.6 * u, 1.5 * u, 3.6 * u * sl, torso);
    }
    r(-2 * u, -7.8 * u, 4 * u, 3.9 * u, torso);
    if (a.shirt?.art) drawArt(ctx, a.shirt.art, "shirt", -2 * u, -7.8 * u, 4 * u, 3.9 * u);
    ctx.fillStyle = "rgba(0,0,0,.15)";
    ctx.fillRect(-2 * u, -4.3 * u, 4 * u, 0.4 * u);
    r(hx, hy, hs, hs, a.head);
    if (a.face) drawArt(ctx, a.face.art, "face", hx, hy, hs, hs);
    else {
      ctx.fillStyle = "#1b1d22";
      ctx.fillRect(-0.75 * u, -9.3 * u, 0.35 * u, 0.6 * u);
      ctx.fillRect(0.4 * u, -9.3 * u, 0.35 * u, 0.6 * u);
      ctx.fillRect(-0.6 * u, -8.3 * u, 1.2 * u, 0.25 * u);
    }
  }
  if (a.hat) { const b = hatBox(a.hat.art, hx, hy, hs); drawArt(ctx, a.hat.art, "hat", b.x, b.y, b.w, b.h); }
  ctx.restore();
}

/** Small top-down-ish figure (used in Color Floor). (x, y) = centre of the body. */
export function drawMini(ctx, a, x, y) {
  a = fixA(a);
  const hs = 14, hx = x - 7, hy = y - 21;
  if (usesSides(a)) {
    const hide = hiddenParts(a);
    const box = { rarm: [x - 15, y - 6, 6, 14], larm: [x + 9, y - 6, 6, 14], torso: [x - 9, y - 7, 18, 16], head: [hx, hy, hs, hs] };
    for (const p of ["rarm", "larm", "torso", "head"]) if (!hide[p]) drawPart(ctx, a, p, ...box[p]);
  } else {
    const torso = a.shirt?.base || a.torso;
    const sl = a.shirt ? sleeveFrac(a.shirt.sleeves) : 0;
    ctx.fillStyle = a.arms; ctx.fillRect(x - 15, y - 6, 6, 14); ctx.fillRect(x + 9, y - 6, 6, 14);
    if (sl) { ctx.fillStyle = torso; ctx.fillRect(x - 15, y - 6, 6, 14 * sl); ctx.fillRect(x + 9, y - 6, 6, 14 * sl); }
    ctx.fillStyle = torso; ctx.fillRect(x - 9, y - 7, 18, 16);
    if (a.shirt?.art) drawArt(ctx, a.shirt.art, "shirt", x - 9, y - 7, 18, 16);
    ctx.fillStyle = a.head; ctx.fillRect(hx, hy, hs, hs);
    if (a.face) drawArt(ctx, a.face.art, "face", hx, hy, hs, hs);
    else { ctx.fillStyle = "#1b1d22"; ctx.fillRect(x - 4, y - 17, 2, 4); ctx.fillRect(x + 2, y - 17, 2, 4); }
  }
  if (a.hat) { const b = hatBox(a.hat.art, hx, hy, hs); drawArt(ctx, a.hat.art, "hat", b.x, b.y, b.w, b.h); }
}

export function randomAvatar() {
  const pick = () => PALETTE[Math.floor(Math.random() * PALETTE.length)];
  const skin = PALETTE[Math.floor(Math.random() * 5)];
  return { head: skin, arms: Math.random() < 0.7 ? skin : pick(), torso: pick(), legs: pick() };
}

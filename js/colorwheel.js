// Color wheel + palette used by every art editor.
// The wheel uses HSV: going round the circle changes the hue (red -> yellow -> green -> blue...),
// going from the middle to the edge changes how strong the color is (saturation),
// and the slider underneath changes how bright it is (value).
import { ITEM_PALETTE } from "./assets.js";

const RECENT_KEY = "bh-recent-colors";
export function recentColors() {
  try { const l = JSON.parse(localStorage.getItem(RECENT_KEY)); return Array.isArray(l) ? l.filter(c => /^#[0-9a-f]{6}$/.test(c)).slice(0, 12) : []; }
  catch { return []; }
}
export function addRecent(c) {
  if (!/^#[0-9a-f]{6}$/i.test(c)) return;
  c = c.toLowerCase();
  const l = [c, ...recentColors().filter(x => x !== c)].slice(0, 12);
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(l)); } catch { /* private mode */ }
}

export function hsvToHex(h, s, v) {
  const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return "#" + [f(5), f(3), f(1)].map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join("");
}
export function hexToHsv(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

let open = null;
/** Opens the wheel next to an element. onPick(hex) runs while you drag; the wheel closes when you click away. */
export function openColorWheel(anchor, start, onPick, onClose) {
  open?.close();
  let { h, s, v } = hexToHsv(/^#[0-9a-f]{6}$/i.test(start) ? start : "#ef4444");
  const pop = document.createElement("div");
  pop.className = "cw-pop";
  pop.innerHTML = `<canvas class="cw-wheel" width="180" height="180"></canvas>
    <input class="cw-val" type="range" min="0" max="100" aria-label="Brightness">
    <div class="cw-row"><span class="cw-now"></span><input class="cw-hex" maxlength="7" spellcheck="false" aria-label="Hex color"><button class="tab cw-done" type="button">Done</button></div>
    <div class="cw-recent"></div>`;
  document.body.appendChild(pop);
  const wheel = pop.querySelector(".cw-wheel"), wx = wheel.getContext("2d");
  const val = pop.querySelector(".cw-val"), hexIn = pop.querySelector(".cw-hex"), now = pop.querySelector(".cw-now");
  const R = 90;
  const drawWheel = () => {
    const img = wx.createImageData(180, 180);
    for (let y = 0; y < 180; y++) for (let x = 0; x < 180; x++) {
      const dx = x - R + 0.5, dy = y - R + 0.5, d = Math.hypot(dx, dy), i = (y * 180 + x) * 4;
      if (d > R) continue;
      const hex = hsvToHex((Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360, d / R, v);
      img.data[i] = parseInt(hex.slice(1, 3), 16); img.data[i + 1] = parseInt(hex.slice(3, 5), 16); img.data[i + 2] = parseInt(hex.slice(5, 7), 16);
      img.data[i + 3] = d > R - 1 ? Math.round((R - d) * 255) : 255;
    }
    wx.putImageData(img, 0, 0);
    // marker for the picked color
    const a = (h * Math.PI) / 180;
    wx.lineWidth = 3; wx.strokeStyle = v > 0.5 ? "#000" : "#fff";
    wx.beginPath(); wx.arc(R + Math.cos(a) * s * R, R + Math.sin(a) * s * R, 6, 0, Math.PI * 2); wx.stroke();
  };
  const hex = () => hsvToHex(h, s, v);
  const show = (fromHex) => {
    drawWheel();
    val.value = Math.round(v * 100);
    val.style.background = `linear-gradient(90deg, #000, ${hsvToHex(h, s, 1)})`;
    now.style.background = hex();
    if (!fromHex) hexIn.value = hex();
  };
  const pick = () => { show(); onPick(hex()); };
  const fromWheel = e => {
    const r = wheel.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width) * 180 - R, dy = ((e.clientY - r.top) / r.height) * 180 - R;
    h = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    s = Math.min(1, Math.hypot(dx, dy) / R);
    if (v < 0.15) v = 1; // picking on a black wheel would do nothing
    pick();
  };
  let down = false;
  wheel.addEventListener("pointerdown", e => { down = true; wheel.setPointerCapture(e.pointerId); fromWheel(e); });
  wheel.addEventListener("pointermove", e => { if (down) fromWheel(e); });
  wheel.addEventListener("pointerup", () => { down = false; });
  val.addEventListener("input", () => { v = val.value / 100; pick(); });
  hexIn.addEventListener("input", () => {
    let t = hexIn.value.trim();
    if (!t.startsWith("#")) t = "#" + t;
    if (/^#[0-9a-f]{6}$/i.test(t)) { ({ h, s, v } = hexToHsv(t.toLowerCase())); show(true); onPick(hex()); }
  });
  const rec = pop.querySelector(".cw-recent");
  const recents = recentColors();
  rec.innerHTML = recents.length ? `<span>Recent</span>${recents.map(c => `<button class="sw" style="background:${c}" data-cwr="${c}" aria-label="${c}"></button>`).join("")}` : "";
  rec.querySelectorAll("[data-cwr]").forEach(b => (b.onclick = () => { ({ h, s, v } = hexToHsv(b.dataset.cwr)); pick(); }));

  // place it under the button, kept on screen
  const r = anchor.getBoundingClientRect();
  const pw = 212, ph = pop.offsetHeight || 300;
  pop.style.left = Math.max(8, Math.min(innerWidth - pw - 8, r.left)) + "px";
  pop.style.top = (r.bottom + ph + 8 > innerHeight ? Math.max(8, r.top - ph - 6) : r.bottom + 6) + "px";
  show();

  const outside = e => { if (!pop.contains(e.target) && e.target !== anchor) close(); };
  const esc = e => { if (e.key === "Escape") close(); };
  setTimeout(() => document.addEventListener("pointerdown", outside, true));
  document.addEventListener("keydown", esc);
  function close() {
    if (!pop.isConnected) return;
    addRecent(hex());
    pop.remove();
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("keydown", esc);
    open = null;
    onClose?.();
  }
  pop.querySelector(".cw-done").onclick = close;
  open = { close };
  return open;
}
export const closeColorWheel = () => open?.close();

/**
 * A palette: the standard colors, recent and in-use colors, an invisible swatch (optional) and a color wheel button.
 * onPick(color) gets "#rrggbb" or "~" (invisible). Returns { set(color), used(list of colors) }.
 */
export function palette(el, { color, invisible = false, onPick }) {
  let cur = color, inUse = [];
  const draw = () => {
    const extra = [...new Set([...inUse, ...recentColors()])].filter(c => !ITEM_PALETTE.includes(c)).slice(0, 14);
    el.innerHTML = `<div class="pal">
      ${ITEM_PALETTE.map(c => `<button class="sw ${cur === c ? "sel" : ""}" style="background:${c}" data-pal="${c}" aria-label="${c}"></button>`).join("")}
      ${invisible ? `<button class="sw sw-invis ${cur === "~" ? "sel" : ""}" data-pal="~" title="Invisible: makes these pixels see-through"></button>` : ""}
      <button class="sw sw-wheel" data-wheel title="Color wheel: pick any color"></button>
    </div>
    <div class="pal pal-extra">${extra.length ? `<span>Yours</span>` : ""}${extra.map(c => `<button class="sw ${cur === c ? "sel" : ""}" style="background:${c}" data-pal="${c}" aria-label="${c}"></button>`).join("")}
      <span class="pal-now" title="Current color" style="${cur === "~" ? "" : `background:${cur}`}" ${cur === "~" ? 'data-invis="1"' : ""}></span></div>`;
    el.querySelectorAll("[data-pal]").forEach(b => (b.onclick = () => { cur = b.dataset.pal; onPick(cur); draw(); }));
    el.querySelector("[data-wheel]").onclick = e => openColorWheel(e.currentTarget, cur === "~" ? "#ef4444" : cur, c => {
      cur = c; onPick(c);
      el.querySelectorAll(".sel").forEach(x => x.classList.remove("sel"));
      const nowEl = el.querySelector(".pal-now"); nowEl.style.background = c; nowEl.removeAttribute("data-invis");
    }, () => { if (el.isConnected) draw(); });
  };
  draw();
  return {
    set(c) { if (c !== cur) { cur = c; draw(); } },
    used(list) { const n = [...new Set(list)].filter(c => c && c[0] === "#").slice(0, 36); if (n.join() !== inUse.join()) { inUse = n; draw(); } },
    refresh: draw,
  };
}

// The Rivals-style loadout picker, shared by the Blitz Arena lobby and the match menu.
//
// createLoadout(root, opts) draws it into `root`:
//   opts.get()          -> the loadout array, e.g. ["rifle", "handgun", "knife", "grenade"]
//   opts.set(slot, key) -> called when you equip a weapon (save it there)
//   opts.level()        -> your level (weapons above it are locked)
//   opts.sound?(name)   -> optional click sounds
// It returns { draw }: call draw() again whenever the level or loadout changes from outside.
import { W, CHOICES, SLOT_NAMES, unlockLevel } from "./arena-data.js";
import { weaponThumb } from "./arena-guns.js";

const SLOT_COLORS = ["#4f7cff", "#a855f7", "#f97316", "#22c55e"];
const SLOT_ICONS = ["🔫", "🔫", "🗡️", "💣"];

// the styles are added to the page once, the first time a loadout is made
const CSS = `
.rv-lo { --rv-bg: #121726; --rv-card: linear-gradient(160deg, #2a3352, #171c2e); color: #fff; font-weight: 800; }
.rv-lo * { box-sizing: border-box; }
.rv-ttl { font-style: italic; text-transform: uppercase; font-weight: 900; letter-spacing: .02em; }
.rv-slots { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.rv-slot { position: relative; cursor: pointer; border: 0; padding: 0; background: none; color: inherit; font: inherit; text-align: left; transition: transform .12s; }
.rv-slot:hover { transform: translateY(-2px); }
.rv-slot .in { background: var(--rv-card); clip-path: polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%); padding: 6px 16px 10px; position: relative; }
.rv-slot .in::after { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: var(--sc); box-shadow: 0 0 14px var(--sc); }
.rv-slot.on .in { background: linear-gradient(160deg, color-mix(in srgb, var(--sc) 55%, #1b2135), #151a2b); }
.rv-slot small { display: block; font-size: 12px; color: var(--sc); font-style: italic; text-transform: uppercase; font-weight: 900; }
.rv-slot.on small { color: #fff; }
.rv-slot img { display: block; width: 100%; aspect-ratio: 12 / 6; object-fit: contain; filter: drop-shadow(0 6px 6px rgba(0,0,0,.45)); }
.rv-slot b { display: block; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-style: italic; text-transform: uppercase; }
.rv-slot kbd { position: absolute; right: 18px; top: 6px; font: inherit; font-size: 11px; color: rgba(255,255,255,.55); }
.rv-body { display: flex; gap: 14px; margin-top: 14px; align-items: stretch; }
.rv-grid { flex: 1; display: grid; grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 8px; align-content: start; }
.rv-w { position: relative; cursor: pointer; border: 2px solid transparent; border-radius: 10px; background: var(--rv-card); color: inherit; font: inherit; padding: 6px 8px 8px; text-align: left; overflow: hidden; transition: transform .1s, border-color .1s; }
.rv-w:hover { transform: translateY(-2px); border-color: rgba(255,255,255,.25); }
.rv-w.on { border-color: var(--sc); box-shadow: 0 0 0 2px color-mix(in srgb, var(--sc) 40%, transparent), 0 0 18px color-mix(in srgb, var(--sc) 45%, transparent); }
.rv-w::before { content: ""; position: absolute; left: 0; right: 0; bottom: 0; height: 45%; background: linear-gradient(transparent, color-mix(in srgb, var(--sc) 30%, transparent)); pointer-events: none; }
.rv-w img { display: block; width: 100%; aspect-ratio: 12 / 7; object-fit: contain; position: relative; filter: drop-shadow(0 5px 5px rgba(0,0,0,.5)); }
.rv-w b { display: block; font-size: 13px; font-style: italic; text-transform: uppercase; position: relative; }
.rv-w .tag { position: absolute; top: 6px; right: 6px; z-index: 1; font-size: 10px; font-weight: 900; font-style: italic; padding: 2px 7px; border-radius: 4px; background: var(--sc); }
.rv-w.locked img { filter: grayscale(1) brightness(.45); }
.rv-w.locked b { color: rgba(255,255,255,.5); }
.rv-w.locked .tag { background: #111827; color: #fde047; }
.rv-show { width: 270px; flex: none; background: radial-gradient(circle at 50% 22%, color-mix(in srgb, var(--sc) 35%, transparent), transparent 60%), var(--rv-bg); border-radius: 12px; padding: 12px 14px; border: 1px solid rgba(255,255,255,.08); }
.rv-show img { display: block; width: 100%; aspect-ratio: 12 / 7; object-fit: contain; filter: drop-shadow(0 10px 10px rgba(0,0,0,.55)); animation: rvfloat 3s ease-in-out infinite; }
@keyframes rvfloat { 50% { transform: translateY(-5px) rotate(-1deg); } }
.rv-show h3 { margin: 4px 0 0; font-size: 24px; font-style: italic; text-transform: uppercase; font-weight: 900; line-height: 1.05; }
.rv-show .cls { font-size: 11px; color: var(--sc); font-style: italic; text-transform: uppercase; font-weight: 900; }
.rv-show p { color: #b9c0d6; font-size: 13px; font-weight: 700; margin: 4px 0 10px; }
.rv-stat { display: flex; align-items: center; gap: 8px; font-size: 11px; font-weight: 900; color: #b9c0d6; margin-top: 6px; font-style: italic; text-transform: uppercase; }
.rv-stat span { width: 82px; }
.rv-stat i { flex: 1; height: 8px; background: rgba(255,255,255,.1); transform: skewX(-20deg); overflow: hidden; }
.rv-stat i::after { content: ""; display: block; height: 100%; width: var(--v); background: var(--sc); }
.rv-nums { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-top: 10px; }
.rv-nums div { background: rgba(0,0,0,.28); border-radius: 6px; padding: 5px 8px; font-weight: 900; font-size: 15px; font-style: italic; }
.rv-nums small { display: block; font-size: 10px; color: #8f97b0; text-transform: uppercase; }
.rv-eq { margin-top: 10px; width: 100%; border: 0; cursor: pointer; font: inherit; font-weight: 900; font-style: italic; text-transform: uppercase; font-size: 16px; color: #fff; padding: 9px; background: var(--sc); clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%); }
.rv-eq[disabled] { background: #374151; color: #cbd5e1; cursor: default; }
@media (max-width: 760px) { .rv-slots { grid-template-columns: repeat(2, 1fr); } .rv-body { flex-direction: column; } .rv-show { width: 100%; } }
`;
function addCss() {
  if (document.getElementById("rv-lo-css")) return;
  const st = document.createElement("style"); st.id = "rv-lo-css"; st.textContent = CSS; document.head.appendChild(st);
}

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function statBars(w) {
  if (!w.stats) return "";
  const [dmg, rate, range] = w.stats;
  return `<div class="rv-stat"><span>Damage</span><i style="--v:${dmg}%"></i></div><div class="rv-stat"><span>${w.melee ? "Swing speed" : "Fire rate"}</span><i style="--v:${rate}%"></i></div><div class="rv-stat"><span>Range</span><i style="--v:${range}%"></i></div>`;
}
function weaponNums(w) {
  const out = [];
  if (w.dmg) out.push(["Damage", w.pellets ? `${w.dmg}×${w.pellets}` : w.dmg]);
  if (w.head) out.push(["Headshot", `×${w.head}`]);
  if (w.mag) out.push(["Magazine", w.mag]);
  if (w.reload) out.push(["Reload", w.reload + "s"]);
  if (w.rate && !w.util) out.push([w.melee ? "Swings/min" : "Shots/min", Math.round(60 / (w.burst ? (w.rate + w.burstGap * (w.burst - 1)) / w.burst : w.rate))]);
  if (w.speed) out.push(["Run speed", `+${Math.round((w.speed - 1) * 100)}%`]);
  if (w.count) out.push(["Per life", w.count]);
  if (w.splash) out.push(["Blast size", w.splash + " studs"]);
  if (w.recharge) out.push(["Recharge", `${w.recharge}/s`]);
  if (w.spin) out.push(["Spin-up", w.spin + "s"]);
  return out.map(([a, b]) => `<div><small>${a}</small>${b}</div>`).join("");
}

export function createLoadout(root, opts) {
  addCss();
  let slot = 0, pick = null;          // which slot is open, and which weapon is shown on the right
  const lv = () => opts.level();
  root.classList.add("rv-lo");
  root.innerHTML = `<div class="rv-slots"></div><div class="rv-body"><div class="rv-grid"></div><div class="rv-show"></div></div>`;
  const elSlots = root.querySelector(".rv-slots"), elGrid = root.querySelector(".rv-grid"), elShow = root.querySelector(".rv-show");

  function drawShow() {
    const lo = opts.get(), k = pick || lo[slot], w = W[k], sc = SLOT_COLORS[slot];
    const lock = unlockLevel(k) > lv(), on = lo[slot] === k;
    elShow.style.setProperty("--sc", sc);
    elShow.innerHTML = `<img src="${weaponThumb(k)}" alt=""><div class="cls">${SLOT_NAMES[slot]}</div><h3>${esc(w.name)}</h3><p>${esc(w.desc || "")}</p>${statBars(w)}<div class="rv-nums">${weaponNums(w)}</div>
      <button class="rv-eq" data-eq="${k}" ${on || lock ? "disabled" : ""}>${on ? "✔ Equipped" : lock ? `🔒 Unlocks at level ${unlockLevel(k)}` : "Equip"}</button>`;
  }
  function draw() {
    const lo = opts.get(), sc = SLOT_COLORS[slot];
    elSlots.innerHTML = SLOT_NAMES.map((n, i) => `<button class="rv-slot ${i === slot ? "on" : ""}" data-slot="${i}" style="--sc:${SLOT_COLORS[i]}"><div class="in"><small>${SLOT_ICONS[i]} ${n}</small><kbd>${i + 1}</kbd><img src="${weaponThumb(lo[i])}" alt=""><b>${esc(W[lo[i]].name)}</b></div></button>`).join("");
    elGrid.innerHTML = CHOICES[slot].map(k => {
      const lock = unlockLevel(k) > lv(), on = lo[slot] === k;
      return `<button class="rv-w ${on ? "on" : ""} ${lock ? "locked" : ""}" data-w="${k}" style="--sc:${sc}">${on ? `<span class="tag">EQUIPPED</span>` : lock ? `<span class="tag">🔒 LV ${unlockLevel(k)}</span>` : ""}<img src="${weaponThumb(k)}" alt=""><b>${esc(W[k].name)}</b></button>`;
    }).join("");
    drawShow();
  }
  function equip(k) {
    if (unlockLevel(k) > lv()) { opts.sound?.("error"); opts.locked?.(k); return; }
    opts.set(slot, k); pick = null; opts.sound?.("click"); draw();
  }
  elSlots.addEventListener("click", e => { const b = e.target.closest("[data-slot]"); if (!b) return; slot = +b.dataset.slot; pick = null; opts.sound?.("click"); draw(); });
  // click a weapon to equip it (or, if it's locked, just to look at it)
  elGrid.addEventListener("click", e => { const b = e.target.closest("[data-w]"); if (!b) return; pick = b.dataset.w; if (unlockLevel(pick) > lv()) { drawShow(); opts.locked?.(pick); return; } equip(pick); });
  elGrid.addEventListener("mouseover", e => { const b = e.target.closest("[data-w]"); if (b && b.dataset.w !== pick) { pick = b.dataset.w; drawShow(); } });
  elGrid.addEventListener("mouseleave", () => { pick = null; drawShow(); });
  elShow.addEventListener("click", e => { const b = e.target.closest("[data-eq]"); if (b && !b.disabled) equip(b.dataset.eq); });
  draw();
  return { draw, setSlot(i) { slot = i; pick = null; draw(); } };
}

// Gamepass editor used by both Studio modes. Creators sell passes for Bricks:
// they get their share of each sale (the owner sets it in 💰 Payouts, economy.js) and the site gets the rest.
import { esc } from "./ui.js";
import { getSplit } from "./economy.js";

export const PERKS = {
  none: "No built-in perk (supporter badge, or check it in a script)",
  speed: "Run 30% faster",
  jump: "Double jump",
};
const COLORS = ["#4f7cff", "#22c55e", "#f97316", "#ef4444", "#a855f7", "#eab308", "#14b8a6", "#ec4899"];
export const MAX_PASSES = 6;

export function cleanPasses(list) {
  if (list && !Array.isArray(list)) list = Object.values(list);
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_PASSES).map(p => ({
    id: String(p.id || "").replace(/[^a-z0-9]/gi, "").slice(0, 12) || "p" + Math.random().toString(36).slice(2, 8),
    name: String(p.name || "Gamepass").slice(0, 30),
    desc: String(p.desc || "").slice(0, 80),
    price: Math.max(1, Math.min(Number.MAX_SAFE_INTEGER, Math.floor(Number(p.price) || 50))), // no price cap
    perk: PERKS[p.perk] ? p.perk : "none",
    color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : COLORS[0],
  }));
}

/** Draws the editor into `el`. onChange(newList) is called on every edit. */
export function passEditor(el, passes, onChange, { showIds = false } = {}) {
  let list = cleanPasses(passes);
  const draw = () => {
    el.innerHTML = `<div class="pe-list">${list.map((p, i) => `<div class="pe-item">
        <div class="pe-row">
          <input class="pe-name" data-i="${i}" data-k="name" value="${esc(p.name)}" maxlength="30" placeholder="Pass name">
          <span class="pe-price">🧱<input type="number" data-i="${i}" data-k="price" value="${p.price}" min="1"></span>
        </div>
        <input class="pe-desc" data-i="${i}" data-k="desc" value="${esc(p.desc)}" maxlength="80" placeholder="What does it give?">
        <select data-i="${i}" data-k="perk">${Object.entries(PERKS).map(([k, l]) => `<option value="${k}" ${p.perk === k ? "selected" : ""}>${l}</option>`).join("")}</select>
        <div class="pe-row">
          <div class="pe-colors">${COLORS.map(c => `<button class="sw ${p.color === c ? "sel" : ""}" style="background:${c}" data-i="${i}" data-color="${c}"></button>`).join("")}</div>
          <button class="st-btn st-danger" data-del="${i}">Remove</button>
        </div>
        ${showIds ? `<code class="pe-id">Pass ID: "${p.id}"</code>` : ""}
      </div>`).join("")}</div>
      ${list.length < MAX_PASSES ? `<button class="st-btn" data-add>+ Add gamepass</button>` : ""}
      ${list.length ? `<p class="pe-note">You get ${getSplit().creator}% of every sale. Passes go live when you publish.</p>` : ""}`;
    el.querySelectorAll("[data-k]").forEach(inp => (inp.onchange = () => {
      const p = list[+inp.dataset.i];
      p[inp.dataset.k] = inp.dataset.k === "price" ? Number(inp.value) : inp.value;
      list = cleanPasses(list);
      onChange(list);
      if (inp.dataset.k === "price") draw();
    }));
    el.querySelectorAll("[data-color]").forEach(b => (b.onclick = () => { list[+b.dataset.i].color = b.dataset.color; onChange(list); draw(); }));
    el.querySelectorAll("[data-del]").forEach(b => (b.onclick = () => { list.splice(+b.dataset.del, 1); onChange(list); draw(); }));
    const add = el.querySelector("[data-add]");
    if (add) add.onclick = () => {
      list.push({ id: "p" + Math.random().toString(36).slice(2, 8), name: "VIP", desc: "", price: 50, perk: "none", color: COLORS[list.length % COLORS.length] });
      list = cleanPasses(list); onChange(list); draw();
    };
  };
  draw();
}

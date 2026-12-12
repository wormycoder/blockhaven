// ❤️ The default health bar, like Roblox's: a bar in the top bar that goes from green to red as you lose health.
// game-common.js puts it into every game where you play a character (not the casino, Draw Me and so on,
// and not uploaded HTML / Scratch games). Everything here does nothing if the bar isn't on the page,
// so the engine and Studio's Test mode can call it safely.
//
//   setHealth(hp, max)   show this much health (max is remembered, so setHealth(50) means 50 / max)
//   damage(n), heal(n)   take away / give back health
//   hpDie(), hpFull()    the engine calls these when you die and when you respawn
// Lua scripts change it through Humanoid.Health / MaxHealth / TakeDamage (luau-prelude.js -> H.health).

let el = null, hp = 100, max = 100, flashT = 0;

export function mountHealthBar(bar = document.getElementById("gamebar")) {
  if (el || !bar) return;
  el = document.createElement("div");
  el.className = "hp-wrap";
  el.setAttribute("role", "meter");
  el.setAttribute("aria-label", "Health");
  el.innerHTML = `<span class="hp-heart" aria-hidden="true">❤</span><div class="hp-track"><i class="hp-fill"></i></div>`;
  const right = bar.querySelector(".gb-right");
  bar.insertBefore(el, right || null);
  draw();
  window.bhHealth = { set: setHealth, damage, heal, get: () => ({ hp, max }) };   // for games and scripts
}

function draw() {
  if (!el) return;
  const pct = max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0;
  const fill = el.querySelector(".hp-fill");
  fill.style.width = (pct * 100).toFixed(1) + "%";
  // green at full, yellow in the middle, red when low (hue 120 -> 0)
  fill.style.background = `hsl(${Math.round(120 * pct)}, 78%, ${pct > 0.5 ? 45 : 50}%)`;
  el.title = `Health: ${Math.ceil(hp)} / ${Math.round(max)}`;
  el.setAttribute("aria-valuenow", String(Math.ceil(hp)));
  el.setAttribute("aria-valuemax", String(Math.round(max)));
  el.classList.toggle("low", pct > 0 && pct <= 0.25);
  el.classList.toggle("dead", pct <= 0);
}

export function setHealth(v, newMax) {
  if (Number.isFinite(newMax) && newMax > 0) max = newMax;
  const was = hp;
  hp = Math.max(0, Math.min(max, Number(v) || 0));
  if (el && hp < was - 0.01) {
    // a quick red flash when you get hurt
    el.classList.remove("hurt"); void el.offsetWidth; el.classList.add("hurt");
    clearTimeout(flashT); flashT = setTimeout(() => el?.classList.remove("hurt"), 400);
  }
  draw();
}
export const damage = n => setHealth(hp - (Number(n) || 0));
export const heal = n => setHealth(hp + (Number(n) || 0));
let diedAt = 0, fillT = 0;
export const hpDie = () => { diedAt = Date.now(); clearTimeout(fillT); setHealth(0); dispatchEvent(new CustomEvent("bh:event", { detail: { type: "died" } })); };   // (AI friends react to this: aifriends.js)
// (right after a death the bar stays empty for a moment, so you can see it happen, then fills up)
export const hpFull = () => { clearTimeout(fillT); const wait = 450 - (Date.now() - diedAt); if (wait > 0) fillT = setTimeout(() => setHealth(max), wait); else setHealth(max); };
export const getHealth = () => ({ hp, max });

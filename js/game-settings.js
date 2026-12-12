// In-game Settings: the gear button in the game bar opens a small panel.
// Other files add their own part of it with addSettingsSection (graphics from gfx.js, shift lock from shiftlock.js),
// so a game only shows the settings it actually uses.
const sections = new Map(); // id -> { order, title, render(el, refresh) }
let panel = null, onOpenCb = [];

/** Adds (or replaces) a part of the Settings panel. render(el, refresh) fills el; call refresh() to redraw. */
export function addSettingsSection(id, order, title, render) {
  sections.set(id, { order, title, render });
  addButton();
  if (panel) openPanel();
}
/** Runs when the panel opens (shift lock uses it to free the mouse so you can click). */
export function onSettingsOpen(fn) { onOpenCb.push(fn); }
export const refreshSettings = () => { if (panel) openPanel(); };

function addButton() {
  const right = document.querySelector("#gamebar .gb-right");
  if (!right || right.querySelector(".gb-settings")) return;
  const b = document.createElement("button");
  b.className = "gb-settings"; b.type = "button"; b.title = "Settings"; b.setAttribute("aria-label", "Settings");
  b.innerHTML = GEAR_SVG;
  b.onclick = () => (panel ? closePanel() : openPanel());
  right.prepend(b);
}
// the game bar is made by startGame, which may run after a section was added
addEventListener("DOMContentLoaded", addButton);
setTimeout(addButton, 0); setTimeout(addButton, 1500);

function closePanel() { panel?.remove(); panel = null; }
export function openPanel() {
  const fresh = !panel;
  closePanel();
  if (fresh) onOpenCb.forEach(f => f());
  panel = document.createElement("div");
  panel.className = "sl-panel";
  panel.innerHTML = `<div class="sl-head"><b>Settings</b><button class="sl-x" type="button" aria-label="Close">×</button></div>`;
  [...sections.values()].sort((a, b) => a.order - b.order).forEach(s => {
    const box = document.createElement("div");
    box.className = "gs-section";
    box.innerHTML = `<h4>${s.title}</h4>`;
    const body = document.createElement("div");
    box.appendChild(body);
    panel.appendChild(box);
    s.render(body, () => openPanel());
  });
  document.body.appendChild(panel);
  panel.querySelector(".sl-x").onclick = closePanel;
}

const GEAR_SVG = `<svg viewBox="0 0 24 24" class="ic"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5L19.4 13zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>`;

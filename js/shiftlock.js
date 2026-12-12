// Shift lock, like Roblox: press the shift lock key and the mouse locks to the middle of the screen.
// Moving the mouse turns the camera, your character always faces where the camera looks,
// and the camera slides over your right shoulder so you can see past yourself.
//
// Players choose in Settings (the gear in the game bar) whether shift lock is on, and whether you
// tap the key to switch it on and off or hold the key down. Each game picks the key (Shift by default),
// or turns shift lock off: built-in games with shiftLockKey in js/catalog.js, Studio games in Game settings.
//
// A game uses it like this:
//   const sl = shiftLock(canvas, { key: "Shift" });
//   ...every frame: if (sl.active) { face the camera direction, move the camera over the shoulder }
// Mouse movement while the mouse is locked arrives as e.movementX / e.movementY in pointermove.

import { lockPointer } from "./gfx.js";
import { addSettingsSection, onSettingsOpen, refreshSettings } from "./game-settings.js";

const STORE = "bh-shiftlock";
/** Keys a game can use for shift lock ("off" = no shift lock). */
export const SHIFT_KEYS = {
  Shift: "Shift", Control: "Ctrl", KeyC: "C", KeyF: "F", KeyG: "G", KeyT: "T", KeyV: "V", KeyX: "X", KeyZ: "Z", Tab: "Tab", off: "Off (no shift lock)",
};
export const keyName = k => (k === "off" ? "Off" : SHIFT_KEYS[k] || "Shift");
export const cleanShiftKey = k => (SHIFT_KEYS[k] ? k : "Shift");

export function loadPrefs() {
  try { return { on: true, hold: false, ...JSON.parse(localStorage.getItem(STORE) || "{}") }; }
  catch { return { on: true, hold: false }; }
}
function savePrefs(p) { try { localStorage.setItem(STORE, JSON.stringify(p)); } catch { /* private mode */ } }

// "Shift" and "Control" match the left and right keys
const matches = (key, code) => (key === "Shift" || key === "Control" ? code.startsWith(key) : code === key);
const touchDevice = () => matchMedia("(pointer: coarse)").matches;

let current = null; // the shift lock on this page (the settings panel talks to it)

export function shiftLock(canvas, { key = "Shift", onChange } = {}) {
  let k = cleanShiftKey(key), active = false, prefs = loadPrefs(), allowed = true, alive = true;
  const usable = () => alive && allowed && k !== "off" && prefs.on;

  // the little lock icon in the middle of the screen (where the mouse is locked)
  const icon = document.createElement("div");
  icon.className = "sl-icon"; icon.hidden = true;
  document.body.appendChild(icon);
  // phones and tablets get a button instead of a key
  const btn = document.createElement("button");
  btn.className = "sl-touch"; btn.type = "button"; btn.title = "Shift lock";
  btn.innerHTML = LOCK_SVG;
  btn.hidden = true;
  document.body.appendChild(btn);

  const place = () => {
    const r = canvas.getBoundingClientRect();
    icon.style.left = r.left + r.width / 2 + "px";
    icon.style.top = r.top + r.height / 2 + "px";
  };
  const ui = () => {
    icon.hidden = !active;
    if (active) place();
    btn.hidden = !(touchDevice() && usable());
    btn.classList.toggle("on", active);
  };
  const set = v => {
    v = !!v && usable();
    if (v === active) return;
    active = v;
    if (!touchDevice()) {
      if (active && document.pointerLockElement !== canvas) lockPointer(canvas).catch(() => {});
      if (!active && document.pointerLockElement === canvas) document.exitPointerLock?.();
    }
    ui();
    onChange?.(active);
  };
  const typing = e => e.target.closest?.("input, textarea, select, [contenteditable]");
  const down = e => {
    if (!usable() || typing(e) || !matches(k, e.code)) return;
    if (k === "Tab") e.preventDefault();
    if (e.repeat) return;
    set(prefs.hold ? true : !active);
  };
  const up = e => { if (prefs.hold && matches(k, e.code)) set(false); };
  // pressing Esc unlocks the mouse: that turns shift lock off too
  const lockChange = () => { if (active && !touchDevice() && document.pointerLockElement !== canvas) { active = false; ui(); onChange?.(false); } };
  addEventListener("keydown", down);
  addEventListener("keyup", up);
  addEventListener("blur", () => { if (prefs.hold) set(false); });
  document.addEventListener("pointerlockchange", lockChange);
  addEventListener("resize", () => active && place());
  btn.onclick = () => set(!active);

  const api = {
    get active() { return active; },
    get key() { return k; },
    get prefs() { return prefs; },
    /** Change the key (or "off"). */
    setKey(nk) { k = cleanShiftKey(nk); if (!usable()) set(false); ui(); refreshPanel(); },
    /** Scripts can switch shift lock off for their game (StarterPlayer.EnableMouseLockOption). */
    setAllowed(v) { allowed = !!v; if (!usable()) set(false); ui(); refreshPanel(); },
    get allowed() { return allowed && k !== "off"; },
    setPrefs(p) { prefs = { ...prefs, ...p }; savePrefs(prefs); if (!usable()) set(false); ui(); },
    off() { set(false); },
    destroy() {
      alive = false; set(false);
      removeEventListener("keydown", down); removeEventListener("keyup", up);
      document.removeEventListener("pointerlockchange", lockChange);
      icon.remove(); btn.remove();
      if (current === api) current = null;
    },
  };
  current = api;
  addSettingsButton();
  ui();
  return api;
}

// ---------- its part of the in-game Settings panel (gear button, see game-settings.js) ----------
function addSettingsButton() {
  addSettingsSection("shiftlock", 2, "Shift lock", (el, refresh) => {
    const sl = current;
    if (!sl) return;
    const p = sl.prefs, key = keyName(sl.key);
    if (!sl.allowed) { el.innerHTML = `<p class="sl-note">This game turned shift lock off.</p>`; return; }
    el.innerHTML = `<label class="sl-row"><input type="checkbox" data-sl="on" ${p.on ? "checked" : ""}>
        <span><b>Shift lock</b><small>Locks your mouse to the middle and puts the camera over your shoulder. Your character faces wherever you look.</small></span></label>
      <div class="sl-group ${p.on ? "" : "off"}">
        <label class="sl-row"><input type="radio" name="sl-mode" data-sl="tap" ${!p.hold ? "checked" : ""}><span><b>Tap ${key}</b><small>Press once to turn it on, again to turn it off.</small></span></label>
        <label class="sl-row"><input type="radio" name="sl-mode" data-sl="hold" ${p.hold ? "checked" : ""}><span><b>Hold ${key}</b><small>Only on while you hold the key down.</small></span></label>
      </div>
      <p class="sl-note">This game uses <kbd>${key}</kbd> for shift lock.${touchDevice() ? " On a touch screen, use the lock button." : ""} Press Esc to get your mouse back.</p>`;
    el.querySelector('[data-sl="on"]').addEventListener("change", e => { sl.setPrefs({ on: e.target.checked }); refresh(); });
    el.querySelector('[data-sl="tap"]').addEventListener("change", () => sl.setPrefs({ hold: false }));
    el.querySelector('[data-sl="hold"]').addEventListener("change", () => sl.setPrefs({ hold: true }));
  });
}
onSettingsOpen(() => current?.off()); // free the mouse so you can click the settings
const refreshPanel = refreshSettings;

const LOCK_SVG = `<svg viewBox="0 0 24 24" class="ic"><path fill="currentColor" d="M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5zm-3 5a3 3 0 0 1 6 0v3H9V7zm3 7a2 2 0 0 1 1 3.7V19h-2v-1.3A2 2 0 0 1 12 14z"/></svg>`;

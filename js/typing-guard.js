// ⌨️ Typing guard: keys you type into a text box (DMs, chat, the admin panel, any search box...) never reach
// the game's keyboard shortcuts. Before, a game listening for E (use), Q, WASD, Space... could also react while
// you were typing a message, and that could swallow letters.
//
// How: games listen for keys on the whole page (window.addEventListener("keydown", ...)). This file wraps that
// function, so every key listener added to window or document afterwards first checks where the key went.
// If it went into a text box, the game's listener is simply skipped. Escape and Ctrl/⌘ shortcuts (like Ctrl+S in
// Studio Code) still get through, since those aren't typing.
// The text box's own listeners (like the chat's Enter) aren't on window, so they keep working.
// firebase.js imports it on its very first line, and every page loads firebase.js, so it's in place before any
// game adds its listeners.
const KEY_EVENTS = new Set(["keydown", "keyup", "keypress"]);
const TEXT_TYPES = new Set(["text", "search", "email", "password", "number", "url", "tel", ""]);
/** Is this element somewhere you type? */
export function isTypingTarget(el) {
  if (!el || el.nodeType !== 1) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  return el.tagName === "INPUT" && TEXT_TYPES.has((el.getAttribute("type") || "").toLowerCase());
}

if (!window.__bhTypingGuard) {
  window.__bhTypingGuard = true;
  const wrapped = new WeakMap();   // the game's listener → our wrapper (so removeEventListener still finds it)
  const wrap = fn => {
    if (typeof fn !== "function") return fn;   // (listener objects with handleEvent are left alone)
    let w = wrapped.get(fn);
    if (!w) {
      w = function (e) {
        if (e && e.key !== "Escape" && !e.ctrlKey && !e.metaKey && isTypingTarget(e.target)) return;
        return fn.apply(this, arguments);
      };
      wrapped.set(fn, w);
    }
    return w;
  };
  for (const target of [window, document]) {
    const add = target.addEventListener, remove = target.removeEventListener;
    target.addEventListener = function (type, fn, opts) { return add.call(this, type, KEY_EVENTS.has(type) ? wrap(fn) : fn, opts); };
    target.removeEventListener = function (type, fn, opts) { return remove.call(this, type, KEY_EVENTS.has(type) && typeof fn === "function" ? wrapped.get(fn) || fn : fn, opts); };
  }
}

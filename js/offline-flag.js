// 🔌 Offline mode switch. When it's on, Blockhaven never talks to Firebase at all: js/firebase.js loads a small local
// database (js/firebase-offline.js) that keeps everything on this device instead.
// Turn it on:  the "Play offline" button on the sign-in page, or open the site with ?offline=1.
// Turn it off: "Go online" in the menu, or open the site with ?offline=0.
// This file has no imports on purpose: shutdown.js, firebase.js and the pages all read it first.
const KEY = "bh.offline";
const q = new URLSearchParams(location.search).get("offline");
try { if (q === "1") localStorage.setItem(KEY, "1"); else if (q === "0") localStorage.removeItem(KEY); } catch { /* private mode */ }
export const OFFLINE = (() => { try { return localStorage.getItem(KEY) === "1"; } catch { return q === "1"; } })();
/** Switch offline mode on or off (the page reloads itself afterwards, so every module starts fresh). */
export function setOffline(on) {
  try { on ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch { /* ignore */ }
  location.href = new URL(location.pathname.includes("/games/") ? "../index.html" : "index.html", location.href).href;
}

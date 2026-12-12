// 📢 Announcements from the owner to everyone on Blockhaven (home page and every game).
//
// Stored in one place: announce = { id, m: the message, t: when, until: when it stops showing, n: who sent it }.
// Everyone can read it; only the owner can write it (database.rules.json). The owner writes it from
// 👑 Admin → 📢 Announce (owner-tools.js).
// Each page listens to it. A new announcement slides in at the top: on the home page it stays until you close it,
// in games it tucks itself away after 15 seconds so it doesn't block the game. Closing one remembers its id
// (localStorage), so it doesn't come back on every page.
import { db, ref, onValue } from "./firebase.js";
import { esc } from "./ui.js";
import { devTag } from "./owner.js";

let started = false, el = null, timer = 0;
const seenKey = "bh-announce-closed";
const closed = () => { try { return localStorage.getItem(seenKey) || ""; } catch { return ""; } };

/** Start listening. inGame = true makes it tuck away by itself. */
export function initAnnouncements(inGame = false) {
  if (started) return;
  started = true;
  css();
  onValue(ref(db, "announce"), s => show(s.val(), inGame), () => {});
}

function show(a, inGame) {
  clearTimeout(timer);
  if (!a || typeof a.m !== "string" || !a.m.trim() || (a.until && a.until < Date.now()) || closed() === String(a.id)) { el?.remove(); el = null; return; }
  if (!el) { el = document.createElement("div"); el.id = "bh-announce"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  const when = new Date(+a.t || Date.now());
  el.className = "";
  el.innerHTML = `<span class="ba-ic">📢</span>
    <div class="ba-txt"><p>${esc(a.m)}</p><small>${esc(a.n || "Worm")}${devTag()} · ${when.toLocaleDateString([], { month: "short", day: "numeric" })} ${when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small></div>
    <button class="ba-x" title="Close" aria-label="Close">✕</button>`;
  el.querySelector(".ba-x").onclick = () => { try { localStorage.setItem(seenKey, String(a.id)); } catch {} el.remove(); el = null; };
  el.onclick = e => { if (e.target.closest(".ba-x")) return; el.classList.remove("tucked"); tuck(); };
  // stop showing it when it runs out
  if (a.until) setTimeout(() => { if (el && Date.now() >= a.until) { el.remove(); el = null; } }, Math.max(0, Math.min(2 ** 31 - 1, a.until - Date.now() + 500)));
  function tuck() { if (inGame) { clearTimeout(timer); timer = setTimeout(() => el?.classList.add("tucked"), 15000); } }
  tuck();
}

function css() {
  const st = document.createElement("style");
  st.textContent = `
  #bh-announce { position: fixed; top: 62px; left: 50%; transform: translateX(-50%); z-index: 9300;   /* (under the admin panel and Messages, over the game) */
    width: min(620px, calc(100vw - 24px));
    display: flex; gap: 12px; align-items: flex-start; padding: 12px 14px; border-radius: 14px; cursor: default;
    background: #172033; color: #e5e7eb; border: 1px solid #334155; box-shadow: 0 18px 50px rgba(0,0,0,.5);
    animation: baIn .35s cubic-bezier(.2,1.2,.4,1); font: 600 14px/1.45 Nunito, system-ui, sans-serif; transition: max-width .3s, padding .3s; }
  @keyframes baIn { from { opacity: 0; transform: translate(-50%, -14px); } }
  .ba-ic { font-size: 20px; line-height: 24px; }
  .ba-txt { flex: 1; min-width: 0; } .ba-txt p { margin: 0; white-space: pre-wrap; word-wrap: break-word; font-weight: 700; }
  .ba-txt small { display: flex; align-items: center; margin-top: 4px; color: #94a3b8; font-weight: 700; font-size: 12px; }
  .ba-x { background: rgba(255,255,255,.08); color: #cbd5e1; border: 0; border-radius: 8px; width: 28px; height: 28px; cursor: pointer; font-weight: 900; flex: none; }
  #bh-announce.tucked { width: auto; max-width: 340px; padding: 6px 10px; cursor: pointer; opacity: .92; }
  #bh-announce.tucked .ba-txt p { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 13px; }
  #bh-announce.tucked small { display: none; }
  @media (prefers-reduced-motion: reduce) { #bh-announce { animation: none; } }`;
  document.head.appendChild(st);
}

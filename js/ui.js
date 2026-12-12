// Shared UI helpers: site name, icons, formatting, toasts. No Firebase in here.
import "./emoji-art.js";   // swaps emojis on every page for Blockhaven's own drawings (see emoji-art.js)

export const SITE = {
  name: "Blockhaven",     // change your site name here
  currency: "Bricks",     // name of the in-game currency
  // Accounts that receive the Marketplace cut and all gamepass sales (split evenly).
  // Lowercase usernames. If you change these, change them in database.rules.json too.
  owners: ["worm", "ilvoeeli"],
  marketCut: 0.30,        // 30% of every Marketplace sale goes to the owners, 70% to the creator
  // Accounts that can put Marketplace items on discount. If you change this, change the "disc" rules in database.rules.json too.
  discounters: ["worm"],
};

const s = (paths, fill = false) =>
  `<svg viewBox="0 0 24 24" class="ic" fill="${fill ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const ICON = {
  brick: `<svg viewBox="0 0 24 24" class="ic brick-ic" aria-hidden="true"><rect x="5" y="4" width="5" height="5" rx="1.5" fill="#ffd25e"/><rect x="14" y="4" width="5" height="5" rx="1.5" fill="#ffd25e"/><rect x="2" y="8" width="20" height="12" rx="2.5" fill="#ffc83d"/><rect x="2" y="16" width="20" height="4" rx="2" fill="#e0a419"/></svg>`,
  home: s(`<path d="M3 10l9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>`),
  chart: s(`<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>`),
  friends: s(`<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`),
  avatar: s(`<rect x="8" y="2" width="8" height="7" rx="1.5"/><rect x="5" y="11" width="14" height="11" rx="1.5"/>`),
  store: s(`<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/>`),
  create: s(`<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>`),
  logout: s(`<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>`),
  search: s(`<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>`),
  menu: s(`<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>`),
  close: s(`<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>`),
  plus: s(`<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>`),
  play: s(`<polygon points="7 4 20 12 7 20 7 4"/>`, true),
  user: s(`<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>`),
  eye: s(`<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`),
  up: s(`<path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>`),
  down: s(`<path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"/>`),
  trophy: s(`<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>`),
  back: s(`<polyline points="15 18 9 12 15 6"/>`),
  gear: s(`<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`),
};

// Logo: a stack of two blocks. Original mark, swap it for your own art any time.
export const LOGO = `<svg viewBox="0 0 32 32" class="logo-mark" aria-hidden="true">
  <rect x="9" y="3" width="14" height="12" rx="3" fill="#7da2ff"/>
  <rect x="9" y="11" width="14" height="4" rx="2" fill="#5b80ee"/>
  <rect x="3" y="15" width="26" height="14" rx="3.5" fill="#4f7cff"/>
  <rect x="3" y="24" width="26" height="5" rx="2.5" fill="#3a5fd9"/>
  <rect x="7" y="18" width="5" height="3" rx="1.5" fill="#fff" opacity=".35"/>
</svg>`;

export function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function fmtNum(n) {
  n = Number(n) || 0;
  const a = Math.abs(n);
  const units = [[1e15, "Qa"], [1e12, "T"], [1e9, "B"], [1e6, "M"], [1e3, "K"]];
  for (const [v, u] of units) {
    if (a >= v) {
      const x = n / v;
      return x.toFixed(x < 10 ? 2 : x < 100 ? 1 : 0).replace(/\.0+$/, "").replace(/(\.\d*[1-9])0+$/, "$1") + u;
    }
  }
  return Math.floor(n).toLocaleString();
}

export function toast(html, kind = "") {
  let wrap = document.getElementById("toasts");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "toasts";
    wrap.className = "toast-wrap";
    document.body.appendChild(wrap);
  }
  const t = document.createElement("div");
  t.className = "toast " + kind;
  t.innerHTML = html;
  wrap.appendChild(t);
  setTimeout(() => {
    t.classList.add("out");
    setTimeout(() => t.remove(), 300);
  }, 2800);
}

export function svgImg(svg, alt = "") {
  return `<img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}" alt="${esc(alt)}" draggable="false">`;
}

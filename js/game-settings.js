// 🧭 The in-game menu: the ☰ Menu button at the top left of the game bar opens one pop-up with tabs
//   People   everyone who is in this game with you
//   Settings every setting the game has (graphics from gfx.js, shift lock from shiftlock.js ...)
//   Help     what the game is about and a button to see its walkthrough again
// and two buttons at the bottom: Leave (back to the site) and Resume (close the menu).
// Other files add their own part of Settings with addSettingsSection, so a game only shows the settings it actually uses.
// startGame (game-common.js) tells the menu about the game with setMenuInfo.
import { db, ref, get, set, onValue } from "./firebase.js";
import { sendDM } from "./dms.js";

const sections = new Map(); // id -> { order, title, render(el, refresh) }
let menu = null, tab = "people", onOpenCb = [], info = { gameId: null, title: "", desc: "", tutorial: null }, offPeople = null;

/** Adds (or replaces) a part of the Settings tab. render(el, refresh) fills el; call refresh() to redraw. */
export function addSettingsSection(id, order, title, render) {
  sections.set(id, { order, title, render });
  addButton();
  if (menu && tab === "settings") drawTab();
}
/** Runs when the menu opens (shift lock uses it to free the mouse so you can click). */
export function onSettingsOpen(fn) { onOpenCb.push(fn); }
export const refreshSettings = () => { if (menu && tab === "settings") drawTab(); };
/** What the Help tab shows: { gameId, title, desc, tutorial: fn | null } (any part can be left out). */
export function setMenuInfo(next) { info = { ...info, ...next }; if (menu && tab === "help") drawTab(); }
export const closeMenu = () => { closeAll(); };
export const openMenu = (which = "people") => { if (!menu) open(which); else showTab(which); };
/** Old name: opens the menu on its Settings tab. */
export const openPanel = () => openMenu("settings");

const ICONS = {
  people: `<svg viewBox="0 0 24 24" class="ic"><path fill="currentColor" d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM9 13c-3.3 0-6 1.8-6 4v2h12v-2c0-2.2-2.7-4-6-4zm8 0c-.5 0-1 .1-1.5.2 1.5 1 2.5 2.4 2.5 3.8v2h4v-2c0-2-2.2-4-5-4z"/></svg>`,
  settings: `<svg viewBox="0 0 24 24" class="ic"><path fill="currentColor" d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.9a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.9a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5L19.4 13zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg>`,
  help: `<svg viewBox="0 0 24 24" class="ic"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 16h-2v-2h2v2zm1.8-7.7c-.8.8-1.3 1.1-1.3 2.2V13h-2v-.6c0-1.4.6-2 1.3-2.7.5-.5.9-.8.9-1.4 0-.7-.5-1.2-1.4-1.2-.8 0-1.4.4-1.5 1.3l-2-.3C8.1 6.9 9.4 6 11.1 6c1.9 0 3.3 1.1 3.3 2.7 0 .7-.3 1.2-.6 1.6z"/></svg>`,
};
const TABS = [["people", "People"], ["settings", "Settings"], ["help", "Help"]];

// the ☰ button lives in the game bar, which is made by startGame (it may run after a section was added)
function addButton() {
  const b = document.getElementById("gb-menu");
  if (!b || b.dataset.wired) return;
  b.dataset.wired = "1";
  b.onclick = () => (menu ? closeAll() : open(tab));
}
addEventListener("DOMContentLoaded", addButton);
setTimeout(addButton, 0); setTimeout(addButton, 800); setTimeout(addButton, 2500);

function open(which) {
  closeAll();
  onOpenCb.forEach(f => f());
  tab = which;
  menu = document.createElement("div");
  menu.className = "mn-back";
  menu.innerHTML = `<div class="mn" role="dialog" aria-label="Menu">
      <div class="mn-tabs">${TABS.map(([k, l]) => `<button type="button" class="mn-tab" data-tab="${k}">${ICONS[k]}<span>${l}</span></button>`).join("")}</div>
      <div class="mn-body" id="mn-body"></div>
      <div class="mn-foot"><button type="button" class="mn-btn leave" data-act="leave"><kbd>L</kbd>Leave</button><button type="button" class="mn-btn resume" data-act="resume"><kbd>Esc</kbd>Resume</button></div>
    </div>`;
  document.body.appendChild(menu);
  document.getElementById("gb-menu")?.classList.add("on");
  menu.addEventListener("pointerdown", e => { if (e.target === menu) closeAll(); });
  menu.querySelectorAll("[data-tab]").forEach(b => (b.onclick = () => showTab(b.dataset.tab)));
  menu.querySelector("[data-act=resume]").onclick = closeAll;
  menu.querySelector("[data-act=leave]").onclick = leave;
  showTab(which);
}
function leave() {
  // a game can stop the leave (and do its own thing first, like saving) by calling preventDefault on bh:leave
  const ev = new CustomEvent("bh:leave", { cancelable: true });
  if (document.dispatchEvent(ev)) location.href = "../index.html";
}
function closeAll() {
  menu?.remove(); menu = null;
  offPeople?.(); offPeople = null;
  document.getElementById("gb-menu")?.classList.remove("on");
}
function showTab(which) { tab = which; menu?.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("on", b.dataset.tab === which)); drawTab(); }
function drawTab() {
  const body = menu?.querySelector("#mn-body"); if (!body) return;
  offPeople?.(); offPeople = null;
  body.innerHTML = "";
  if (tab === "people") drawPeople(body);
  else if (tab === "settings") drawSettings(body);
  else drawHelp(body);
}

function drawSettings(body) {
  const list = [...sections.values()].sort((a, b) => a.order - b.order);
  if (!list.length) { body.innerHTML = `<p class="mn-empty">This game has no settings.</p>`; return; }
  for (const s of list) {
    const box = document.createElement("div");
    box.className = "gs-section";
    box.innerHTML = `<h4>${s.title}</h4>`;
    const inner = document.createElement("div");
    box.appendChild(inner); body.appendChild(box);
    s.render(inner, () => { if (menu && tab === "settings") drawTab(); });
  }
}

function drawHelp(body) {
  const d = document.createElement("div");
  d.className = "mn-help";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  d.innerHTML = `<h3>${esc(info.title || "This game")}</h3>${info.desc ? `<p>${esc(info.desc)}</p>` : ""}
    ${info.tutorial ? `<button type="button" class="mn-btn go" id="mn-tut">📘 Show the walkthrough</button>` : ""}
    <p class="mn-note">Tip: you can change graphics and controls in the Settings tab.</p>`;
  body.appendChild(d);
  d.querySelector("#mn-tut")?.addEventListener("click", () => { closeAll(); info.tutorial(); });
}

// People: everyone in this game right now (each player writes playing/{game}/{uid}; their name is in online/{uid})
// Each person you aren't friends with has an Add friend button, and below the list you can invite your friends who are online elsewhere.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hex = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#c9a27a");
function drawPeople(body) {
  const wrap = document.createElement("div");
  wrap.innerHTML = `<div class="mn-count" id="mn-count">Players</div><div class="mn-list" id="mn-list"><p class="mn-empty">Loading…</p></div><div class="mn-invite" id="mn-invite" hidden></div>`;
  body.appendChild(wrap);
  const mine = window.__bhUid || "";
  let live = true, seq = 0, friends = {};
  const list = wrap.querySelector("#mn-list");
  list.addEventListener("click", async e => {
    const b = e.target.closest("[data-addfr]"); if (!b || !mine) return;
    b.disabled = true; b.textContent = "Sending…";
    try {
      const nm = (await get(ref(db, `online/${mine}`))).val()?.name || "Player";
      await set(ref(db, `friendRequests/${b.dataset.addfr}/${mine}`), { name: String(nm).slice(0, 20), t: Date.now() });
      b.textContent = "Requested";
    } catch { b.textContent = "Already asked"; }
  });
  let lastRows = null, lastCount = 0;
  if (mine) get(ref(db, `friends/${mine}`)).then(s => { friends = s.val() || {}; paint(); drawInvite(); }).catch(() => {});
  // 📨 invite friends who are online but not in this game
  async function drawInvite() {
    const box = wrap.querySelector("#mn-invite"); if (!box || !live) return;
    const ids = Object.keys(friends).slice(0, 40);
    const rows = (await Promise.all(ids.map(async uid => { try { const o = (await get(ref(db, `online/${uid}`))).val(); return o && o.game !== info.gameId ? { uid, name: o.name || friends[uid]?.name || "Friend", head: o.avatar?.head, torso: o.avatar?.torso, at: o.game } : null; } catch { return null; } }))).filter(Boolean);
    if (!live || !rows.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<h4>Invite a friend</h4><div class="mn-list">${rows.map(r => `<div class="mn-person"><i style="background:${hex(r.head)}"><b style="background:${hex(r.torso)}"></b></i><span>${esc(r.name)}<small>${r.at ? "Playing something else" : "On Blockhaven"}</small></span><button type="button" class="mn-add" data-inv="${esc(r.uid)}">Invite</button></div>`).join("")}</div>`;
    box.querySelectorAll("[data-inv]").forEach(b => (b.onclick = async () => {
      b.disabled = true; b.textContent = "Sending…";
      const link = location.href.split("#")[0].replace(/([?&])(ghost)=[^&]*&?/g, "$1").replace(/[?&]$/, "");
      await sendDM(b.dataset.inv, `🎮 Join me in ${info.title || "this game"}! ${link}`);
      b.textContent = "Invited ✓";
    }));
  }
  const off = onValue(ref(db, `playing/${info.gameId}`), async snap => {
    if (!info.gameId) return;
    const n = ++seq, uids = Object.keys(snap.val() || {});
    const rows = await Promise.all(uids.slice(0, 60).map(async uid => {
      try { const v = (await get(ref(db, `online/${uid}`))).val(); return { uid, name: v?.name || "Player", head: v?.avatar?.head || "#c9a27a", torso: v?.avatar?.torso || "#4f7cff" }; }
      catch { return { uid, name: "Player", head: "#c9a27a", torso: "#4f7cff" }; }
    }));
    if (!live || n !== seq) return;
    lastRows = rows; lastCount = uids.length; paint();
  }, () => {});
  function paint() {
    const rows = lastRows, cnt = wrap.querySelector("#mn-count"); if (!rows || !cnt || !live) return;
    cnt.textContent = `${lastCount} ${lastCount === 1 ? "player" : "players"} in this game`;
    list.innerHTML = rows.length ? rows.sort((a, b) => a.name.localeCompare(b.name)).map(r =>
      `<div class="mn-person"><i style="background:${hex(r.head)}"><b style="background:${hex(r.torso)}"></b></i><span>${esc(r.name)}</span>${r.uid === mine ? `<em>you</em>` : friends[r.uid] ? `<em class="fr">friend</em>` : `<button type="button" class="mn-add" data-addfr="${esc(r.uid)}">Add friend</button>`}</div>`).join("")
      : `<p class="mn-empty">Nobody else is here yet.</p>`;
  }
  if (!info.gameId) list.innerHTML = `<p class="mn-empty">Nobody else is here yet.</p>`;
  offPeople = () => { live = false; try { off(); } catch { /* already gone */ } };
}

addEventListener("keydown", e => {
  if (e.code === "Escape" && menu) { e.preventDefault(); closeAll(); }
  else if (e.code === "KeyL" && menu && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); leave(); }
}, true);

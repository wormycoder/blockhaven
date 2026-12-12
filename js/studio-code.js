// Blockhaven Studio: edit the code of Blockhaven's own games (the ones in the games/ folder).
//
// Built-in games aren't made of Studio parts: each one is a whole web page (HTML + JavaScript). This page opens
// that code in an editor. The files on Neocities can't be changed from a browser, so edits are kept in the database:
//  - gameDrafts/{name} = { html, t, by }: your work in progress. Only you (the owner) and full admins can see it.
//  - gameCode/{name} = { html, v, by }: the published version everyone plays. gameCode/_index = { name: version }
//    lists which games are edited. js/rescue.js (on every page) swaps the edited version in when a game opens.
//  - "Back to the original" deletes the published version, so everyone gets the file from Neocities again.
// ▶ Test opens your code in a new tab without publishing (as a blob: page with <base> pointing at games/,
// so all the game's files still load).
import { db, ref, get, set, remove, onValue, watchUser } from "./firebase.js";
import { GAMES } from "./catalog.js";
import { LOGO, esc, toast } from "./ui.js";
import { initVoice } from "./voice.js";

const $ = id => document.getElementById(id);
$("st-logo").innerHTML = LOGO;
const OWNER = "worm";

// every page in games/ that's a game (from the catalog), plus Blitz Arena's lobby and match pages
const LIST = [...GAMES.filter(g => /^games\/[\w-]+\.html$/.test(g.url || "") && !g.ugc).map(g => ({ key: g.url.slice(6, -5), title: g.url.endsWith("arena-lobby.html") ? "Blitz Arena (lobby)" : g.title, url: g.url })),
  { key: "arena-lobby", title: "Blitz Arena (lobby)", url: "games/arena-lobby.html" }, { key: "arena", title: "Blitz Arena (matches)", url: "games/arena.html" }]
  .filter((g, i, a) => a.findIndex(x => x.key === g.key) === i)
  .sort((a, b) => a.title.localeCompare(b.title));

let user = null, profile = null, allowed = false, live = {}, drafts = {}, cur = null, editor = null, area = null, dirty = false, loadedFrom = "";
const status = msg => { $("st-status").textContent = msg || (dirty ? "Unsaved changes" : cur ? `Showing: ${loadedFrom}` : ""); };

watchUser(async (u, p) => {
  if (!u) { location.href = "index.html?login=1&next=studio-code.html"; return; }
  if (user) return;
  user = u; profile = p;
  if (u) initVoice(u, p, null);   // 📞 calls keep going on this page too (voice.js)
  const isOwner = String(u.email || "").split("@")[0].toLowerCase() === OWNER;
  let full = false;
  try { full = !!(await get(ref(db, `admins/${u.uid}/full`))).val(); } catch {}
  allowed = isOwner || full;
  if (!allowed) {
    $("sc-empty").innerHTML = `🔒 Only the owner (and full admins) can edit Blockhaven's own games.<br><br>You can make your own game in <a href="studio.html">Beginner</a> or <a href="studio-advanced.html">Advanced</a> Studio.`;
    $("sc-list").innerHTML = "";
    return;
  }
  onValue(ref(db, "gameCode/_index"), s => { live = s.val() || {}; drawList(); fillSources(); }, () => {});
  onValue(ref(db, "gameDrafts/_index"), s => { drafts = s.val() || {}; drawList(); fillSources(); }, () => {});
  $("sc-empty").textContent = "Pick a game on the left to edit its code.";
  const want = new URLSearchParams(location.search).get("game");
  if (want && LIST.some(g => g.key === want)) openGame(want);
});

function drawList() {
  const q = $("sc-search").value.trim().toLowerCase();
  $("sc-list").innerHTML = LIST.filter(g => !q || g.title.toLowerCase().includes(q) || g.key.includes(q)).map(g => `<button class="sc-game ${cur?.key === g.key ? "on" : ""}" data-g="${esc(g.key)}">
    <b>${esc(g.title)}<small>${esc(g.url)}</small></b>${live[g.key] ? `<span class="sc-tag" title="Players get your edited version">✏️ Edited</span>` : ""}${drafts[g.key] ? `<span class="sc-tag draft" title="You have a saved draft">📝 Draft</span>` : ""}</button>`).join("");
}
$("sc-search").oninput = drawList;
$("sc-list").onclick = e => { const b = e.target.closest("[data-g]"); if (b) openGame(b.dataset.g); };

// ---------------- the code editor (CodeMirror 5 from a CDN, or a plain text box if that can't load) ----------------
const CM = "https://cdn.jsdelivr.net/npm/codemirror@5.65.16/";
let cmReady = null;
function loadCodeMirror() {
  if (cmReady) return cmReady;
  const css = href => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; document.head.appendChild(l); };
  const js = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  css(CM + "lib/codemirror.css"); css(CM + "theme/material-darker.css"); css(CM + "addon/dialog/dialog.css");
  cmReady = js(CM + "lib/codemirror.js")
    .then(() => Promise.all(["mode/xml/xml.js", "mode/javascript/javascript.js", "mode/css/css.js", "addon/edit/matchbrackets.js", "addon/edit/closebrackets.js",
      "addon/dialog/dialog.js", "addon/search/searchcursor.js", "addon/search/jump-to-line.js"].map(f => js(CM + f))))
    .then(() => Promise.all(["mode/htmlmixed/htmlmixed.js", "addon/search/search.js"].map(f => js(CM + f))))
    .then(() => window.CodeMirror).catch(() => null);
  return cmReady;
}
async function showCode(text) {
  const host = $("sc-edit");
  const CodeMirror = await loadCodeMirror();
  if (CodeMirror) {
    if (!editor) {
      host.innerHTML = "";
      editor = CodeMirror(host, { mode: "htmlmixed", theme: "material-darker", lineNumbers: true, indentUnit: 2, tabSize: 2, matchBrackets: true, autoCloseBrackets: true, lineWrapping: false,
        extraKeys: { "Ctrl-S": () => saveDraft(), "Cmd-S": () => saveDraft() } });
      editor.on("change", () => { if (!dirty) { dirty = true; status(); } });
    }
    editor.setValue(text); editor.clearHistory(); editor.refresh();
  } else {
    if (!area) { host.innerHTML = ""; area = document.createElement("textarea"); area.spellcheck = false; host.appendChild(area); area.oninput = () => { dirty = true; status(); }; }
    area.value = text;
  }
  dirty = false; status();
}
const code = () => (editor ? editor.getValue() : area ? area.value : "");

// ---------------- opening a game ----------------
async function fetchOriginal(g) {
  const r = await fetch(g.url + "?t=" + Date.now(), { cache: "reload" });
  if (!r.ok) throw new Error(`Couldn't download ${g.url} (${r.status})`);
  return r.text();
}
function fillSources() {
  if (!cur) return;
  const o = [["original", "Original file (from Neocities)"]];
  if (live[cur.key]) o.unshift(["live", `Published edit (${new Date(live[cur.key]).toLocaleString()})`]);
  if (drafts[cur.key]) o.unshift(["draft", `Draft (${new Date(drafts[cur.key]).toLocaleString()})`]);
  $("sc-src").innerHTML = o.map(([v, l]) => `<option value="${v}" ${v === loadedFrom ? "selected" : ""}>${esc(l)}</option>`).join("");
  $("sc-reset").hidden = $("sc-livenote").hidden = !live[cur.key];
}
async function openGame(key, from) {
  if (dirty && cur && !confirm("You have unsaved changes. Open another game anyway?")) return;
  cur = LIST.find(g => g.key === key);
  history.replaceState(null, "", "?game=" + encodeURIComponent(key));
  $("sc-title").textContent = cur.title;
  $("sc-tools").hidden = false;
  drawList();
  from ||= drafts[key] ? "draft" : live[key] ? "live" : "original";
  status("Loading…");
  try {
    let text;
    if (from === "draft") text = (await get(ref(db, `gameDrafts/${key}/html`))).val();
    else if (from === "live") text = (await get(ref(db, `gameCode/${key}/html`))).val();
    if (typeof text !== "string") { from = "original"; text = await fetchOriginal(cur); }
    loadedFrom = from;
    await showCode(text);
    fillSources();
  } catch (e) { toast(esc(e.message || "Couldn't open it"), "err"); status(""); }
}
$("sc-src").onchange = () => { if (!dirty || confirm("Load a different version? Your unsaved changes will be lost.")) { dirty = false; openGame(cur.key, $("sc-src").value); } else fillSources(); };

// ---------------- saving, testing, publishing ----------------
const who = () => String(profile?.username || "worm").slice(0, 20);
async function saveDraft() {
  if (!cur) return;
  const t = Date.now();
  try {
    await set(ref(db, `gameDrafts/${cur.key}`), { html: code(), t, by: who() });
    await set(ref(db, `gameDrafts/_index/${cur.key}`), t);
    dirty = false; loadedFrom = "draft"; status(); toast("📝 Draft saved. Players still get the published version.");
  } catch (e) { toast(/permission/i.test(e?.message || "") ? "Not allowed. Re-paste database.rules.json in Firebase." : esc(e?.message || "Couldn't save"), "err"); }
}
$("sc-save").onclick = saveDraft;
$("sc-test").onclick = () => {
  if (!cur) return toast("Pick a game first.", "err");
  // a page made from your code, with <base> so "../js/..." and "rescue.js" still point at the real files
  const base = `<base href="${new URL("games/", location.href).href}">`;
  let html = code();
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + base) : base + html;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};
$("sc-pub").onclick = async () => {
  if (!cur) return toast("Pick a game first.", "err");
  if (!confirm(`Publish your code for ${cur.title}? Everyone who opens it gets this version.`)) return;
  const v = Date.now(), html = code();
  try {
    await set(ref(db, `gameCode/${cur.key}`), { html, v, by: who() });
    await set(ref(db, `gameCode/_index/${cur.key}`), v);
    // this browser gets it straight away (others pick it up the next time they open a page)
    try {
      const idx = JSON.parse(localStorage.getItem("bh-code-idx") || "{}"); idx[cur.key] = v;
      localStorage.setItem("bh-code-idx", JSON.stringify(idx));
      localStorage.setItem("bh-code:" + cur.key, JSON.stringify({ v, html }));
    } catch {}
    dirty = false; loadedFrom = "live"; status();
    toast(`🚀 Published! Everyone gets your version of ${esc(cur.title)}.`, "gold");
  } catch (e) { toast(/permission/i.test(e?.message || "") ? "Not allowed. Re-paste database.rules.json in Firebase." : esc(e?.message || "Couldn't publish"), "err"); }
};
$("sc-reset").onclick = async () => {
  if (!cur || !confirm(`Give everyone the original ${cur.title} again? (Your draft is kept.)`)) return;
  try {
    await remove(ref(db, `gameCode/_index/${cur.key}`));
    await remove(ref(db, `gameCode/${cur.key}`));
    try { const idx = JSON.parse(localStorage.getItem("bh-code-idx") || "{}"); delete idx[cur.key]; localStorage.setItem("bh-code-idx", JSON.stringify(idx)); localStorage.removeItem("bh-code:" + cur.key); } catch {}
    toast(`↩ ${esc(cur.title)} is back to the original.`);
  } catch (e) { toast(esc(e?.message || "Couldn't do that"), "err"); }
};
$("sc-dl").onclick = () => {
  if (!cur) return toast("Pick a game first.", "err");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([code()], { type: "text/html" }));
  a.download = cur.key + ".html";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(`⬇ Downloaded ${esc(a.download)}. You can upload it to Neocities to make it the real file.`);
};
$("sc-bb").onclick = () => {
  if (!cur) return toast("Pick a game first.", "err");
  window.open(`${cur.url}?bbexport=1`, "_blank");
  toast("🧊 The game opens in a new tab and downloads its world as a .bbmodel after a few seconds.");
};
addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveDraft(); } });
addEventListener("beforeunload", e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__sc = { openGame, saveDraft, code, get cur() { return cur; }, get live() { return live; }, get drafts() { return drafts; }, LIST, setCode: t => (editor ? editor.setValue(t) : (area.value = t)) };

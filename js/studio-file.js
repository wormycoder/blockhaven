// Studio for uploaded games (studio-file.html): an HTML page, a zipped HTML game or a Scratch .sb3.
// You can test-play it, replace the file, write a description, make a thumbnail, and publish it.
// Publishing works like the other Studios: the game's card goes to ugc/games/{id} and the game itself to
// ugc/maps/{id} ({ kind, name, html | sb3 }), and games/play.html plays it with mountFileGame (filegame.js).
import { db, ref, get, update, watchUser, dbProblem, auth } from "./firebase.js";
import { readUpload, mountFileGame, KIND_LABEL, fetchHosted } from "./filegame.js";
import { thumbEditor, finalThumb } from "./thumb-editor.js";
import { SITE, LOGO, esc, toast } from "./ui.js";

// Deploy the separate Blockhaven Publisher Worker and paste its URL here.
// Do NOT put your Neocities API key in this file; it belongs in the Worker secret.
const PUBLISHER_WORKER_URL = "PASTE_BLOCKHAVEN_WORKER_URL_HERE";
const $ = id => document.getElementById(id);

async function publisher(action, data = {}) {
  if (!PUBLISHER_WORKER_URL.startsWith("https://")) throw new Error("Set PUBLISHER_WORKER_URL in js/studio-file.js first.");
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Please log in again before publishing.");
  const response = await fetch(PUBLISHER_WORKER_URL.replace(/\/$/, "") + "/" + action, {
    method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
    body: JSON.stringify(data)
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.ok) throw new Error(result.error || `Publisher error (${response.status}).`);
  return result;
}
$("st-logo").innerHTML = LOGO;
const S = { id: null, owner: null, title: "", desc: "", kind: "html", file: null, thumb: null, pub: false, dirty: false, snap: null, hostedUrl: null };
let user = null, profile = null, game = null;

const status = () => { $("st-status").textContent = S.dirty ? "Unsaved changes" : "Saved"; };
const fmtSize = n => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");
const mark = () => { S.dirty = true; status(); };

function drawInfo() {
  const f = S.file, sb3 = f.kind === "sb3";
  $("sf-info").innerHTML = `<span class="ic">${sb3 ? "🐱" : "🌐"}</span><div><b>${esc(f.name || "game")}</b>
    <small>${KIND_LABEL[f.kind]} · ${fmtSize(f.size || 0)}${f.files > 1 ? ` · ${f.files} files packed into one page` : ""}</small></div>`;
  $("sf-hint").textContent = sb3 ? "Scratch projects play with TurboWarp. Click the stage, then use the keys." : "This is a test play. Your saves here stay in this browser.";
}
// (re)start the test play
function play() {
  game?.destroy();
  $("sf-errors").hidden = true; $("sf-errors").textContent = "";
  game = mountFileGame($("sf-stage"), S.file, {
    saveKey: `bh-filesave-${S.id}`, studio: true,
    onError: text => { const e = $("sf-errors"); e.hidden = false; e.textContent = (e.textContent + "\n⚠ " + text).trim().split("\n").slice(-6).join("\n"); },
  });
  // take a picture a few seconds in, for the automatic thumbnail
  setTimeout(async () => { const p = await game?.snap(); if (p) S.snap = p; }, 4000);
}
// a stand-in picture when the game can't be photographed (a colored card with an icon)
function fallbackArt() {
  const c = document.createElement("canvas"); c.width = c.height = 320;
  const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 320, 320);
  const sb3 = S.file?.kind === "sb3";
  g.addColorStop(0, sb3 ? "#f59e0b" : "#4f7cff"); g.addColorStop(1, sb3 ? "#ea580c" : "#7c3aed");
  x.fillStyle = g; x.fillRect(0, 0, 320, 320);
  x.font = "120px serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(sb3 ? "🐱" : "🌐", 160, 150);
  x.fillStyle = "rgba(255,255,255,.9)"; x.font = "900 26px Nunito, Arial, sans-serif"; x.fillText(KIND_LABEL[S.file?.kind] || "Game", 160, 250);
  return c.toDataURL("image/jpeg", 0.85);
}
const snapshot = () => S.snap || fallbackArt();

async function load(id, data, owner) {
  Object.assign(S, { id, owner, title: data.title || "", desc: data.desc || "", kind: data.kind, file: data.file || null, hostedUrl: data.hostedUrl || null, thumb: data.thumb || null, pub: !!data.pub, dirty: false });
  if (!S.file && S.hostedUrl) {
    try { const html = await fetchHosted(S.hostedUrl); if (html == null) throw new Error("download failed"); S.file = { kind: "html", name: data.fileName || "game.html", html, size: 0 }; }
    catch { toast("Couldn't load the published game file. Try replacing it with the original HTML or ZIP.", "err"); }
  }
  if (!S.file || !(S.file.html || S.file.sb3)) { toast("This game's file is missing. Upload it again with “Replace the file”.", "err"); S.file = { kind: "html", name: "empty.html", html: "<p style='font:20px sans-serif;color:#fff'>No game file yet.</p>", size: 0 }; }
  $("st-title").value = S.title;
  $("sf-desc").value = S.desc;
  $("st-publish").textContent = S.pub ? "Update game" : "Publish";
  drawInfo(); play(); status();
  // the thumbnail tool from the other Studios; "Use current view" asks the game for a picture first
  thumbEditor($("st-thumb"), S.thumb, { snapshot, onChange: st => { if (!S.thumb && st.auto && !st.base && !st.title?.text) return; if (JSON.stringify(st) !== JSON.stringify(S.thumb)) { S.thumb = st; mark(); } } });
}
// "Use current view": ask the game for a fresh picture first, then let the thumbnail tool use it.
// (Listening on the box in the capture phase runs before the button's own click, even after the tool redraws.)
$("st-thumb").addEventListener("click", async e => {
  const b = e.target.closest('[data-tm="snap"]');
  if (!b || b.dataset.fresh) { if (b) delete b.dataset.fresh; return; }
  e.stopPropagation(); e.preventDefault();
  const p = await game?.snap();
  if (p) S.snap = p; else toast("This game can't be photographed (it may draw in 3D). Upload a picture instead.", "err");
  b.dataset.fresh = "1"; b.click();
}, true);

async function save(quiet) {
  if (!user || !S.id) return;
  S.title = $("st-title").value.trim(); S.desc = $("sf-desc").value.trim();
  try {
    if (S.file.kind === "html" && !S.hostedUrl) {
      const staged = await publisher("stage", { id: S.id, creatorUid: user.uid, html: S.file.html });
      S.hostedUrl = staged.url;
    }
    const record = { mode: "file", kind: S.file.kind, title: S.title, desc: S.desc, thumb: S.thumb, t: Date.now(), hostedUrl: S.hostedUrl || null, fileName: S.file.name || "game.html" };
    // HTML is stored on Neocities, not copied into Firebase. Scratch stays in Firebase.
    if (S.file.kind === "sb3") record.file = S.file;
    await update(ref(db, `studio/${S.owner}/${S.id}`), record);
    S.dirty = false; status();
    if (!quiet) toast("Saved!");
  } catch (e) { dbProblem(e); toast("Couldn't save. The file may be too big for the database.", "err"); }
}

async function replaceFile(file) {
  if (!file) return;
  try {
    const g = await readUpload(file);
    S.file = g; S.kind = g.kind; S.hostedUrl = null; S.snap = null;
    drawInfo(); play(); mark();
    toast(`Loaded ${esc(file.name)}${g.files > 1 ? ` (${g.files} files packed)` : ""}. Press Save to keep it.`);
  } catch (e) { toast(esc(e.message || "Couldn't read that file."), "err"); }
}

async function publish() {
  S.title = $("st-title").value.trim();
  if (!S.title) { $("st-title").focus(); return toast("Give your game a title first.", "err"); }
  if (profile?.guest) return toast("Save your account (on the home page) before publishing games.", "err");
  if (S.owner !== user.uid) return toast("Only the game's owner can publish it.", "err");
  const thumb = await finalThumb(S.thumb, snapshot);
  const f = S.file;
  const meta = { title: S.title, desc: S.desc || "", creator: user.uid, creatorName: profile.username, t: Date.now(), kind: f.kind, hasFinish: false, thumb };
  let map;
  try {
    const old = (await get(ref(db, `ugc/games/${S.id}`))).val();
    if (old) meta.t = old.t || meta.t, meta.updated = Date.now();
    if (f.kind === "html") {
      // Keep a private-by-unlisted draft copy so the creator can still edit after unpublishing.
      const staged = await publisher("stage", { id: S.id, creatorUid: user.uid, html: f.html });
      S.hostedUrl = staged.url;
      const published = await publisher("publish", { id: S.id, title: S.title, desc: S.desc || "", creatorUid: user.uid, creatorName: profile.username || "Player", thumb, html: f.html });
      S.hostedUrl = published.url;
      meta.hostedUrl = published.url;
      map = { kind: "html", name: f.name || "game.html", hostedUrl: published.url };
      await update(ref(db, `studio/${user.uid}/${S.id}`), { mode: "file", kind: "html", title: S.title, desc: S.desc, thumb: S.thumb, hostedUrl: S.hostedUrl, fileName: f.name || "game.html", t: Date.now(), file: null });
    } else {
      map = { kind: "sb3", name: f.name || "game.sb3", sb3: f.sb3 };
      await update(ref(db, `studio/${user.uid}/${S.id}`), { mode: "file", kind: "sb3", title: S.title, desc: S.desc, file: f, thumb: S.thumb, t: Date.now() });
    }
    await update(ref(db), { [`ugc/games/${S.id}`]: meta, [`ugc/maps/${S.id}`]: map, [`studio/${user.uid}/${S.id}/pub`]: true });
    S.pub = true; S.dirty = false; status(); $("st-publish").textContent = "Update game";
    showModal(`<h2 class="st-mh">${old ? "Game updated!" : "Published!"}</h2>
      <p class="muted" style="font-weight:700">${esc(S.title)} is live on ${esc(SITE.name)}. Anyone can find it on the home page.</p>
      <img src="${thumb}" alt="" style="width:100%;border-radius:12px;margin:14px 0">
      <div class="st-btns"><a class="btn btn-green" href="games/play.html?id=${encodeURIComponent(S.id)}">Play it</a>
      <a class="btn btn-ghost" href="index.html">Go home</a><button class="btn btn-ghost" data-close>Keep editing</button>
      <button class="btn btn-ghost st-danger" data-unpub>Unpublish</button></div>`);
  } catch (e) { dbProblem(e); toast("Couldn't publish. Check your database rules (see README).", "err"); }
}
async function unpublish() {
  try {
    if (S.hostedUrl && S.file?.kind === "html") {
      const result = await publisher("unpublish", { id: S.id });
      S.hostedUrl = result.draftUrl || S.hostedUrl;
      await update(ref(db, `studio/${user.uid}/${S.id}`), { hostedUrl: S.hostedUrl, fileName: S.file.name || "game.html" });
    }
    await update(ref(db), { [`ugc/games/${S.id}`]: null, [`ugc/maps/${S.id}`]: null, [`studio/${user.uid}/${S.id}/pub`]: null });
    S.pub = false; $("st-publish").textContent = "Publish"; hideModal(); toast("Your game is no longer public.");
  } catch (e) { dbProblem(e); }
}

// ---------- buttons ----------
function showModal(html) { $("modal").innerHTML = html; $("modal-back").classList.add("open"); }
function hideModal() { $("modal-back").classList.remove("open"); }
$("modal-back").addEventListener("click", e => {
  if (e.target.id === "modal-back" || e.target.closest("[data-close]")) return hideModal();
  if (e.target.closest("[data-unpub]")) unpublish();
});
$("st-save").onclick = () => save();
$("st-publish").onclick = publish;
$("sf-restart").onclick = () => play();
$("st-title").oninput = mark;
$("sf-desc").oninput = mark;
$("sf-file").onchange = e => { replaceFile(e.target.files[0]); e.target.value = ""; };
addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(); } });
addEventListener("beforeunload", e => { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });
// drag a file onto the page to replace the game
let dragN = 0;
addEventListener("dragenter", e => { if (e.dataTransfer?.types?.includes("Files")) { dragN++; $("sf-drop").classList.add("on"); } });
addEventListener("dragleave", () => { if (--dragN <= 0) { dragN = 0; $("sf-drop").classList.remove("on"); } });
addEventListener("dragover", e => e.preventDefault());
addEventListener("drop", e => { e.preventDefault(); dragN = 0; $("sf-drop").classList.remove("on"); replaceFile(e.dataTransfer.files[0]); });

watchUser((u, p) => {
  if (!u) { location.href = "index.html?login=1"; return; }
  const first = !user;
  user = u; profile = p;
  if (!first) return;
  const q = new URLSearchParams(location.search), want = q.get("open"), owner = q.get("owner") || u.uid;
  if (!want || !/^[A-Za-z0-9_-]+$/.test(want) || !/^[A-Za-z0-9_-]+$/.test(owner)) { location.replace("create.html"); return; }
  get(ref(db, `studio/${owner}/${want}`)).then(async snap => {
    const data = snap.val();
    $("loading").style.display = "none";
    if (!data) { toast("That game doesn't exist, or you're not one of its collaborators.", "err"); setTimeout(() => location.replace("create.html"), 1500); return; }
    if (data.mode !== "file") { location.replace(`${data.mode === "advanced" ? "studio-advanced.html" : "studio.html"}?open=${encodeURIComponent(want)}`); return; }
    await load(want, data, owner);
    if (q.get("publish") === "1") setTimeout(publish, 4500);   // from the Creator Hub's Publish button (after the thumbnail picture)
  }).catch(e => { dbProblem(e); $("loading").textContent = "Couldn't open the game."; });
});

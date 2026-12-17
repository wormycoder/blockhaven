// "My Games" tools shared by both Studios: download a game as a file, upload a game file, and delete a game.
//
// A game file is plain JSON (name.blockhaven.json):
//   { "blockhaven": "game", "v": 1, "mode": "beginner" | "advanced", "title": ..., "desc": ...,
//     "parts": [...] (Beginner) or "tree": {...} (Advanced), "settings": {...}, "passes": [...], "thumb": {...} }
// Uploading makes a NEW project in your account, so it never overwrites anything.
// You can also upload a game made somewhere else: an .html file, a .zip of an HTML game, or a Scratch .sb3.
// Those become "file" projects ({ mode: "file", kind, file }) that open in studio-file.html (see filegame.js).
// Each Studio cleans the data again when it opens a project, so a broken or edited file can't break the editor.
import { db, ref, set, update, remove, push, auth } from "./firebase.js";
import { esc, toast } from "./ui.js";
import { readUpload } from "./filegame.js";

/** The editor page for a project: Beginner, Advanced or an uploaded file game. */
export function editorUrl(p, id, owner) {
  const page = p?.mode === "file" ? "studio-file.html" : p?.mode === "advanced" ? "studio-advanced.html" : "studio.html";
  return `${page}?open=${encodeURIComponent(id)}${owner ? `&owner=${encodeURIComponent(owner)}` : ""}`;
}
const isGameFile = f => /\.(html?|zip|sb3|sb2)$/i.test(f.name);
/** An uploaded HTML / zip / Scratch file -> a new "file" project. */
async function fileProject(file) {
  const g = await readUpload(file);
  return { mode: "file", kind: g.kind, title: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 50) || "My game", desc: "", file: g, passes: [], t: Date.now() };
}

const MAX_FILE = 80 * 1024 * 1024;  // Input ZIP/file size; packed HTML is separately capped in filegame.js.
const PUBLISHER_WORKER_URL = "PASTE_BLOCKHAVEN_WORKER_URL_HERE";
async function unpublishHosted(p, id, uid) {
  if (p?.kind !== "html" || !p?.hostedUrl) return;
  if (!PUBLISHER_WORKER_URL.startsWith("https://")) throw new Error("Set PUBLISHER_WORKER_URL in js/studio-files.js first.");
  const token = await auth.currentUser?.getIdToken();
  const r = await fetch(PUBLISHER_WORKER_URL.replace(/\/$/, "") + "/unpublish", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token }, body: JSON.stringify({ id, creatorUid: uid }) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.ok) throw new Error(data.error || "Could not remove the hosted game.");
}

/** The list rows in "My Games": open, download and delete buttons for each project. */
export function projectRows(list, describe) {
  return `<div class="st-projects">${list.map(([id, p]) => `<div class="st-proj-row">
    <button class="st-proj" data-openp="${esc(id)}"><b>${esc(p.title || "Untitled game")}</b><span>${describe(p)}</span></button>
    <button class="st-pbtn" data-dl="${esc(id)}" title="Download this game as a file">⬇</button>
    <button class="st-pbtn st-pdel" data-del="${esc(id)}" title="Delete this game">🗑</button></div>`).join("")}</div>`;
}
/** The "upload a game file" button for the top of "My Games". */
export const uploadButton = `<button class="st-tpl st-upload" data-upload><b>⬆ Upload a game</b><span>Open a game file</span></button>`;

/** Turns a saved project into the downloadable file. */
function toFile(p) {
  const adv = p.mode === "advanced";
  return {
    blockhaven: "game", v: 1, mode: adv ? "advanced" : "beginner",
    title: p.title || "", desc: p.desc || "",
    ...(adv ? { tree: p.tree, assets: p.assets || null } : { parts: p.parts || [] }),
    settings: p.settings || {}, passes: p.passes || [], thumb: p.thumb || null,
    exported: new Date().toISOString(),
  };
}
/** Saves the project to the computer as name.blockhaven.json */
export function downloadProject(p) {
  const name = String(p.title || "game").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "game";
  if (p.mode === "file" && p.file) {
    // an uploaded game downloads as itself: one .html page (zips come back packed into one page) or the .sb3
    const f = p.file, sb3 = f.kind === "sb3";
    const blob = sb3 ? new Blob([Uint8Array.from(atob(f.sb3), c => c.charCodeAt(0))], { type: "application/x.scratch.sb3" }) : new Blob([f.html], { type: "text/html" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = `${name}.${sb3 ? "sb3" : "html"}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return toast(`Downloaded ${esc(a.download)}`);
  }
  const blob = new Blob([JSON.stringify(toFile(p), null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = `${name}.blockhaven.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(`Downloaded ${esc(a.download)}`);
}
/** Asks for a file and returns what's inside it (or null if they cancelled). */
function pickFile() {
  return new Promise(resolve => {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = ".json,application/json,.html,.htm,.zip,.sb3";
    inp.onchange = () => resolve(inp.files[0] || null);
    inp.click();
  });
}
/** Reads a game file and checks that it looks like a Blockhaven game. Throws a friendly message if not. */
async function readGameFile(file) {
  if (file.size > MAX_FILE) throw new Error("That file is too big to be a Blockhaven game.");
  let f;
  try { f = JSON.parse(await file.text()); } catch { throw new Error("That file isn't a Blockhaven game file."); }
  if (!f || typeof f !== "object") throw new Error("That file isn't a Blockhaven game file.");
  const adv = f.mode === "advanced" || (!f.parts && f.tree && typeof f.tree === "object");
  if (adv ? !f.tree || typeof f.tree !== "object" : !Array.isArray(f.parts)) throw new Error("That file doesn't have a game in it.");
  // JSON round trip drops anything Firebase can't store (like undefined)
  return JSON.parse(JSON.stringify({
    mode: adv ? "advanced" : "beginner",
    title: String(f.title || "Uploaded game").slice(0, 50), desc: String(f.desc || "").slice(0, 400),
    ...(adv ? { tree: f.tree, assets: f.assets && typeof f.assets === "object" ? f.assets : null } : { parts: f.parts }),
    settings: f.settings && typeof f.settings === "object" ? f.settings : {},
    passes: Array.isArray(f.passes) ? f.passes : [],
    thumb: f.thumb && typeof f.thumb === "object" ? f.thumb : null,
    t: Date.now(),
  }));
}

/**
 * Handles clicks on the download / delete / upload buttons in "My Games".
 * ctx = { uid, projects, currentId, live() (the open game with unsaved changes), mode ("beginner" | "advanced"),
 *         open(id, project), deleted(id), refresh() }
 * Returns true if it handled the click.
 */
export async function projectClick(e, ctx) {
  const dl = e.target.closest("[data-dl]");
  if (dl) {
    const id = dl.dataset.dl;
    downloadProject(id === ctx.currentId ? { ...ctx.projects[id], ...ctx.live() } : ctx.projects[id]);
    return true;
  }
  const del = e.target.closest("[data-del]");
  if (del) {
    const id = del.dataset.del, p = ctx.projects[id];
    if (!p) return true;
    if (!confirm(`Delete "${p.title || "Untitled game"}"?\n\n${p.pub ? "It will also be taken off the home page. " : ""}This can't be undone. Tip: download it first if you want a backup.`)) return true;
    try {
      if (p.pub) {
        await unpublishHosted(p, id, ctx.uid);
        try { await update(ref(db), { [`ugc/games/${id}`]: null, [`ugc/maps/${id}`]: null, [`studio/${ctx.uid}/${id}`]: null }); }
        catch { await remove(ref(db, `studio/${ctx.uid}/${id}`)); }   // the public copy was already gone
      } else await remove(ref(db, `studio/${ctx.uid}/${id}`));
      delete ctx.projects[id];
      ctx.deleted(id);
      toast(`Deleted ${esc(p.title || "your game")}`);
      ctx.refresh();
    } catch (err) { console.error(err); toast("Couldn't delete it. Check your internet connection.", "err"); }
    return true;
  }
  if (e.target.closest("[data-upload]")) {
    const file = await pickFile();
    if (!file) return true;
    try {
      const p = isGameFile(file) ? await fileProject(file) : await readGameFile(file);
      const id = push(ref(db, `studio/${ctx.uid}`)).key;
      await set(ref(db, `studio/${ctx.uid}/${id}`), p);
      ctx.projects[id] = p;
      toast(`Uploaded ${esc(p.title)}`);
      if (p.mode === ctx.mode) ctx.open(id, p);
      else location.href = editorUrl(p, id);
    } catch (err) { toast(esc(err.message || "Couldn't upload that file."), "err"); }
    return true;
  }
  return false;
}

/** Asks for a game file and saves it as a new project. Returns { id, project } (or null if they cancelled). */
export async function uploadGameFile(uid) {
  const file = await pickFile();
  if (!file) return null;
  const p = isGameFile(file) ? await fileProject(file) : await readGameFile(file);
  const id = push(ref(db, `studio/${uid}`)).key;
  await set(ref(db, `studio/${uid}/${id}`), p);
  return { id, project: p };
}

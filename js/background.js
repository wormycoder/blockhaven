// 🎨 A custom background for the home page (the "dashboard"): a color, a gradient, or your own photo.
// It's saved on this device (localStorage), so your photo never has to be uploaded anywhere.
//   bh.bg      = { mode: "default" | "color" | "gradient" | "photo", color, grad, dim, blur }
//   bh.bgphoto = the photo, shrunk to fit and saved as a data URL
import { toast, esc } from "./ui.js";

const KEY = "bh.bg", PKEY = "bh.bgphoto";
const COLORS = ["#1b1c1f", "#0f2a4a", "#1f3b2b", "#3b1f3f", "#4a1f1f", "#3a3320", "#2b2f3a", "#0b0b0d"];
const GRADS = [
  ["Sunset", "linear-gradient(135deg,#ff7e5f,#6a3093)"],
  ["Ocean", "linear-gradient(135deg,#0f3b6b,#1fa2c9)"],
  ["Forest", "linear-gradient(135deg,#0f3b24,#4c9a52)"],
  ["Night", "linear-gradient(160deg,#0a0e2a,#3a1c71)"],
  ["Candy", "linear-gradient(135deg,#f093fb,#4f7cff)"],
  ["Ember", "linear-gradient(135deg,#2b0a0a,#c0392b)"],
];
const DEF = { mode: "default", color: COLORS[0], grad: 0, dim: 35, blur: 0 };

export const getBg = () => { try { return { ...DEF, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch { return { ...DEF }; } };
const saveBg = b => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* full or private mode */ } };
const getPhoto = () => { try { return localStorage.getItem(PKEY) || ""; } catch { return ""; } };

/** Paints the saved background (call on load, and after every change). */
export function applyBackground() {
  const b = getBg(), photo = b.mode === "photo" ? getPhoto() : "";
  let el = document.getElementById("bgcustom");
  const on = b.mode === "color" || b.mode === "gradient" || (b.mode === "photo" && photo);
  document.documentElement.classList.toggle("has-bg", !!on);
  if (!on) { el?.remove(); return; }
  if (!el) { el = document.createElement("div"); el.id = "bgcustom"; el.innerHTML = `<div class="bgimg"></div><div class="bgdim"></div>`; document.body.prepend(el); }
  const img = el.querySelector(".bgimg"), dim = el.querySelector(".bgdim");
  img.style.background = b.mode === "color" ? b.color : b.mode === "gradient" ? GRADS[b.grad]?.[1] || GRADS[0][1] : `center / cover no-repeat url("${photo}")`;
  img.style.filter = b.mode === "photo" && b.blur ? `blur(${+b.blur}px)` : "";
  img.style.transform = b.mode === "photo" && b.blur ? "scale(1.08)" : "";
  dim.style.background = `rgba(0,0,0,${Math.max(0, Math.min(80, +b.dim || 0)) / 100})`;
}

// shrink a chosen photo so it fits in storage (max 1920 wide, JPEG)
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      URL.revokeObjectURL(url);
      for (const [w, q] of [[1920, .82], [1440, .75], [1024, .7]]) {
        const k = Math.min(1, w / Math.max(im.width, im.height)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        const data = c.toDataURL("image/jpeg", q);
        try { localStorage.setItem(PKEY, data); resolve(data); return; } catch { /* too big: try smaller */ }
      }
      reject(new Error("full"));
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad")); };
    im.src = url;
  });
}

/** The pop-up where you pick it. ctx = { showModal }. */
export function openBackgroundPicker(ctx) {
  const b = getBg();
  const sw = (cls, style, attr, label, on) => `<button type="button" class="bg-sw ${cls} ${on ? "on" : ""}" style="${style}" ${attr} title="${esc(label)}" aria-label="${esc(label)}"></button>`;
  ctx.showModal(`<div class="bgp"><h2>🎨 Home background</h2>
    <p class="bgp-note">Pick a color, a gradient, or your own photo. It's saved on this device.</p>
    <h4>Photo</h4>
    <div class="bgp-row"><label class="btn btn-primary bgp-file">📷 Choose a photo<input type="file" accept="image/*" hidden id="bgp-file"></label>
      <button type="button" class="btn btn-ghost" id="bgp-nophoto" ${getPhoto() ? "" : "disabled"}>Remove photo</button></div>
    <div class="bgp-sliders">
      <label>Darken <input type="range" id="bgp-dim" min="0" max="80" value="${+b.dim}"></label>
      <label>Blur <input type="range" id="bgp-blur" min="0" max="14" value="${+b.blur}"></label></div>
    <h4>Colors</h4>
    <div class="bgp-sws">${COLORS.map(c => sw("", `background:${c}`, `data-bgc="${c}"`, c, b.mode === "color" && b.color === c)).join("")}
      <label class="bg-sw custom" title="Pick any color"><input type="color" id="bgp-color" value="${/^#[0-9a-f]{6}$/i.test(b.color) ? b.color : "#1b1c1f"}">＋</label></div>
    <h4>Gradients</h4>
    <div class="bgp-sws">${GRADS.map(([n, g], i) => sw("wide", `background:${g}`, `data-bgg="${i}"`, n, b.mode === "gradient" && b.grad === i)).join("")}</div>
    <div class="bgp-row end"><button type="button" class="btn btn-ghost" id="bgp-reset">Back to normal</button></div></div>`, true);
  const root = document.querySelector("#modal .bgp");
  const set = patch => { Object.assign(b, patch); saveBg(b); applyBackground(); root.querySelectorAll(".bg-sw").forEach(x => x.classList.remove("on")); };
  root.querySelectorAll("[data-bgc]").forEach(x => (x.onclick = () => { set({ mode: "color", color: x.dataset.bgc }); x.classList.add("on"); }));
  root.querySelectorAll("[data-bgg]").forEach(x => (x.onclick = () => { set({ mode: "gradient", grad: +x.dataset.bgg }); x.classList.add("on"); }));
  root.querySelector("#bgp-color").oninput = e => { set({ mode: "color", color: e.target.value }); root.querySelector(".bg-sw.custom").classList.add("on"); };
  root.querySelector("#bgp-dim").oninput = e => { b.dim = +e.target.value; saveBg(b); applyBackground(); };
  root.querySelector("#bgp-blur").oninput = e => { b.blur = +e.target.value; saveBg(b); applyBackground(); };
  root.querySelector("#bgp-file").onchange = async e => {
    const f = e.target.files?.[0]; if (!f) return;
    if (!/^image\//.test(f.type)) { toast("That isn't a picture.", "err"); return; }
    try { await shrink(f); set({ mode: "photo" }); root.querySelector("#bgp-nophoto").disabled = false; toast("Background set!"); }
    catch (err) { toast(err.message === "full" ? "That photo is too big to save here. Try a smaller one." : "Couldn't read that picture.", "err"); }
  };
  root.querySelector("#bgp-nophoto").onclick = () => { try { localStorage.removeItem(PKEY); } catch { /* ignore */ } if (b.mode === "photo") set({ mode: "default" }); root.querySelector("#bgp-nophoto").disabled = true; applyBackground(); };
  root.querySelector("#bgp-reset").onclick = () => { try { localStorage.removeItem(PKEY); } catch { /* ignore */ } Object.assign(b, DEF); saveBg(b); applyBackground(); document.querySelector("#modal [data-act=close]")?.click(); };
}

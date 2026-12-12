// Thumbnail maker for Studio games: take a picture of your world (or upload one) and add a title.
import { esc, toast } from "./ui.js";

const SIZE = 320, MAX_CHARS = 75000;
const TEXT_COLORS = ["#ffffff", "#111111", "#facc15", "#ef4444", "#4ade80", "#38bdf8", "#f472b6"];

function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

/** Squeeze a canvas into a JPEG small enough to store. */
function toJpeg(c) {
  for (let q = 0.85; q >= 0.35; q -= 0.1) {
    const url = c.toDataURL("image/jpeg", q);
    if (url.length <= MAX_CHARS) return url;
  }
  return c.toDataURL("image/jpeg", 0.3);
}

/** Make the final thumbnail from a base picture plus optional title text. */
export async function composeThumb(base, title) {
  const c = document.createElement("canvas"); c.width = c.height = SIZE;
  const x = c.getContext("2d");
  x.fillStyle = "#2a2d35"; x.fillRect(0, 0, SIZE, SIZE);
  if (base) {
    const img = await loadImg(base);
    const s = Math.max(SIZE / img.width, SIZE / img.height); // cover
    const w = img.width * s, h = img.height * s;
    x.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
  }
  if (title && title.text) {
    const pos = title.pos || "bottom";
    let size = 42;
    x.font = `900 ${size}px Nunito, Arial Black, Arial, sans-serif`;
    while (x.measureText(title.text).width > SIZE - 28 && size > 16) { size -= 2; x.font = `900 ${size}px Nunito, Arial Black, Arial, sans-serif`; }
    const y = pos === "top" ? 22 + size * 0.8 : pos === "middle" ? SIZE / 2 + size * 0.35 : SIZE - 24;
    if (title.band) {
      x.fillStyle = "rgba(0,0,0,.45)";
      x.fillRect(0, y - size * 0.95, SIZE, size * 1.35);
    }
    x.textAlign = "center";
    x.lineJoin = "round";
    x.lineWidth = Math.max(4, size / 6);
    x.strokeStyle = title.color === "#111111" ? "#ffffff" : "rgba(0,0,0,.85)";
    x.strokeText(title.text, SIZE / 2, y);
    x.fillStyle = title.color || "#ffffff";
    x.fillText(title.text, SIZE / 2, y);
  }
  return toJpeg(c);
}

/**
 * Draws the thumbnail tool into `el`.
 * state: { base, title: {text, color, pos, band}, auto } (saved with the project)
 * snapshot(): returns a data URL picture of the editor view right now.
 * onChange(state, finalUrl) is called after every change.
 */
export function thumbEditor(el, state, { snapshot, onChange }) {
  state = { auto: true, base: null, title: { text: "", color: "#ffffff", pos: "bottom", band: false }, ...(state || {}) };
  state.title = { text: "", color: "#ffffff", pos: "bottom", band: false, ...(state.title || {}) };
  let preview = null;
  const refresh = async () => {
    preview = state.auto && !state.base ? null : await composeThumb(state.base, state.title);
    const img = el.querySelector(".tm-img");
    if (img) img.innerHTML = preview ? `<img src="${preview}" alt="">` : `<span>Automatic<br><small>A picture is taken when you publish</small></span>`;
    onChange(state, preview);
  };
  const draw = () => {
    const t = state.title;
    el.innerHTML = `
      <div class="tm-img"></div>
      <div class="tm-btns">
        <button class="st-btn" data-tm="snap">📷 Use current view</button>
        <label class="st-btn tm-upload">⬆ Upload image<input type="file" accept="image/*" hidden></label>
        ${state.base ? `<button class="st-btn" data-tm="auto">Reset</button>` : ""}
      </div>
      <label class="st-f wide"><span>Title on thumbnail</span><input type="text" maxlength="28" data-tm="text" value="${esc(t.text)}" placeholder="Optional"></label>
      <div class="tm-row">
        <div class="st-colors tm-colors">${TEXT_COLORS.map(c => `<button class="sw ${t.color === c ? "sel" : ""}" style="background:${c}" data-tmc="${c}"></button>`).join("")}</div>
      </div>
      <div class="tm-row">
        <select data-tm="pos">${["top", "middle", "bottom"].map(p => `<option ${t.pos === p ? "selected" : ""}>${p}</option>`).join("")}</select>
        <label class="st-check" style="margin:0"><input type="checkbox" data-tm="band" ${t.band ? "checked" : ""}> Dark band</label>
      </div>
      <p class="pe-note">Tip: move the camera to a cool angle first, then press “Use current view”.</p>`;
    el.querySelector('[data-tm="snap"]').onclick = async () => {
      try { state.base = snapshot(); state.auto = false; draw(); await refresh(); toast("Picture taken!"); }
      catch (e) { console.error(e); toast("Couldn't take a picture.", "err"); }
    };
    const reset = el.querySelector('[data-tm="auto"]');
    if (reset) reset.onclick = async () => { state.base = null; state.auto = true; draw(); await refresh(); };
    el.querySelector('input[type=file]').onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.size > 15e6) return toast("That image is too big.", "err");
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
      try {
        // shrink it straight away so the saved project stays small
        const img = await loadImg(url);
        const c = document.createElement("canvas"); c.width = c.height = SIZE;
        const s = Math.max(SIZE / img.width, SIZE / img.height);
        c.getContext("2d").drawImage(img, (SIZE - img.width * s) / 2, (SIZE - img.height * s) / 2, img.width * s, img.height * s);
        state.base = toJpeg(c); state.auto = false;
        draw(); await refresh();
      } catch { toast("That file isn't an image we can use.", "err"); }
    };
    el.querySelector('[data-tm="text"]').oninput = e => { state.title.text = e.target.value; if (state.auto && e.target.value) { state.auto = false; } refresh(); };
    el.querySelectorAll("[data-tmc]").forEach(b => (b.onclick = () => { state.title.color = b.dataset.tmc; el.querySelectorAll("[data-tmc]").forEach(x => x.classList.toggle("sel", x === b)); refresh(); }));
    el.querySelector('[data-tm="pos"]').onchange = e => { state.title.pos = e.target.value; refresh(); };
    el.querySelector('[data-tm="band"]').onchange = e => { state.title.band = e.target.checked; refresh(); };
    refresh();
  };
  draw();
}

/** The picture to publish: the custom one, or an automatic snapshot (with the title if there is one). */
export async function finalThumb(state, snapshot) {
  if (state && (state.base || (state.title && state.title.text))) return composeThumb(state.base || snapshot(), state.title);
  return composeThumb(snapshot(), null);
}

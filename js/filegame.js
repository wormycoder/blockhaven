// 📦 Games made somewhere else, uploaded to Studio: an HTML file, a .zip of an HTML game, or a Scratch .sb3.
//
// How each kind is kept (in the Studio project, and in ugc/maps/{id} once it's published):
//   { kind: "html", name, size, html }   html = ONE web page with everything inside it
//   { kind: "sb3",  name, size, sb3 }    sb3  = the Scratch project file, as base64 text
//
// Zips: a website is usually many files (index.html, style.css, game.js, pictures...). We can't host loose
// files, so when you upload a zip we pack it into one page: every file the game points to ("img/cat.png",
// url(...) in CSS, import "./x.js", fetch("level.json")...) is swapped for a "data URL", which is the file
// itself written as text (data:image/png;base64,...). Files that point at other files are packed first.
//
// Playing: the game runs inside a sandboxed <iframe> WITHOUT "allow-same-origin". That makes the game a
// stranger to Blockhaven: it can't read your login, your Bricks or anything else on the site. (Without the
// sandbox, any uploaded game could steal accounts.) Because of that, the game has no real localStorage of its
// own, so we give it a stand-in that sends its saves to us (postMessage) and we keep them for it.
// Scratch projects play with TurboWarp's player (vendor/scaffolding-min.js, MPL-2.0).
import { unzipSync } from "../vendor/fflate.js";

export const MAX_CHARS = 25_000_000;         // Conservative Worker-memory cap; much larger than the old 9 MB limit
const SCAFFOLD = new URL("../vendor/scaffolding-min.js", import.meta.url).href;
export const KIND_LABEL = { html: "HTML game", sb3: "Scratch game" };

// ---------------- reading an uploaded file ----------------
const MIME = {
  html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", json: "application/json",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", ico: "image/x-icon", bmp: "image/bmp",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", aac: "audio/aac", mp4: "video/mp4", webm: "video/webm",
  woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", txt: "text/plain", csv: "text/csv", xml: "application/xml",
  glb: "model/gltf-binary", gltf: "model/gltf+json", obj: "text/plain", wasm: "application/wasm", glsl: "text/plain", frag: "text/plain", vert: "text/plain",
};
const TEXT = new Set(["html", "htm", "css", "js", "mjs", "json", "svg"]);   // files that can point at other files
const ext = p => (p.match(/\.([a-z0-9]+)$/i)?.[1] || "").toLowerCase();

export function toBase64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromBase64 = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
const utf8 = bytes => new TextDecoder("utf-8").decode(bytes);
const fmtMB = n => (n / 1048576).toFixed(n < 1048576 ? 2 : 1) + " MB";

/**
 * Turns an uploaded File into a game: { kind, name, size, html | sb3, files (how many were packed) }.
 * Throws an Error with a friendly message if it can't.
 */
export async function readUpload(file) {
  const e = ext(file.name), bytes = new Uint8Array(await file.arrayBuffer());
  if (e === "html" || e === "htm") return finish({ kind: "html", name: file.name, size: file.size, html: utf8(bytes), files: 1 });
  if (e === "sb3" || e === "sb2" || e === "sb") return finish({ kind: "sb3", name: file.name, size: file.size, sb3: toBase64(bytes), files: 1 });
  if (e !== "zip") throw new Error("Upload an .html file, a .zip of an HTML game, or a Scratch .sb3 file.");
  let files;
  try { files = unzipSync(bytes); } catch { throw new Error("That zip file is broken or uses a kind of zip we can't open."); }
  // ignore folders and Mac junk ("__MACOSX/...", ".DS_Store")
  const map = new Map(Object.entries(files).filter(([p, d]) => !p.endsWith("/") && !/(^|\/)(__MACOSX|\.DS_Store)/.test(p)).map(([p, d]) => [p.replace(/\\/g, "/"), d]));
  if (map.has("project.json")) return finish({ kind: "sb3", name: file.name.replace(/\.zip$/i, ".sb3"), size: file.size, sb3: toBase64(bytes), files: 1 });   // a renamed .sb3
  const depth = p => p.split("/").length;
  const htmls = [...map.keys()].filter(p => /\.html?$/i.test(p)).sort((a, b) => depth(a) - depth(b) || (/index\.html?$/i.test(b) - /index\.html?$/i.test(a)));
  const sb3 = [...map.keys()].find(p => ext(p) === "sb3");
  if (!htmls.length && sb3) return finish({ kind: "sb3", name: sb3.split("/").pop(), size: map.get(sb3).length, sb3: toBase64(map.get(sb3)), files: 1 });
  if (!htmls.length) throw new Error("There's no .html file in that zip, so there's nothing to play.");
  const main = htmls.find(p => /index\.html?$/i.test(p) && depth(p) === depth(htmls[0])) || htmls[0];
  const { html, used } = bundle(map, main);
  return finish({ kind: "html", name: main.split("/").pop(), size: file.size, html, files: used });
}
function finish(g) {
  const n = (g.html || g.sb3).length;
  if (n > MAX_CHARS) throw new Error(`That game is too big: it needs ${fmtMB(n)} and the limit is ${fmtMB(MAX_CHARS)}. Try smaller pictures and sounds.`);
  return g;
}

/** Packs a zip's files into one page, starting from the main .html file. */
export function bundle(files, main) {
  const memo = new Map(), used = new Set([main]);
  const dir = p => p.slice(0, p.lastIndexOf("/") + 1);
  // where "ref" (written inside file "from") points, as a path inside the zip, or null.
  // In a script, import "./x.js" is relative to the script, but fetch("x.json") or img.src = "x.png" is
  // relative to the page, so we try the file's own folder first and then the main page's folder.
  const resolve = (from, ref) => look(dir(from), ref) || (dir(from) !== dir(main) ? look(dir(main), ref) : null);
  const look = (base, ref) => {
    if (!ref || ref.length > 300 || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) return null;   // http:, data:, //cdn..., #top
    const clean = ref.split(/[?#]/)[0];
    if (!clean) return null;
    let parts = (clean.startsWith("/") ? clean.slice(1) : base + clean).split("/"), out = [];
    for (const s of parts) { if (s === "..") out.pop(); else if (s && s !== ".") out.push(s); }
    let p = out.join("/");
    try { p = decodeURIComponent(p); } catch {}
    if (files.has(p)) return p;
    // some games use paths from the zip's top folder
    const top = main.includes("/") ? main.slice(0, main.indexOf("/") + 1) : "";
    return top && files.has(top + p) ? top + p : null;
  };
  // a file written as a data URL (text files have their own links packed first)
  const dataUrl = (path, stack) => {
    if (memo.has(path)) return memo.get(path);
    if (stack.includes(path)) return null;            // two files pointing at each other: leave that link alone
    used.add(path);
    const e = ext(path), type = MIME[e] || "application/octet-stream";
    let url;
    if (TEXT.has(e)) {
      const text = rewrite(utf8(files.get(path)), path, [...stack, path]);
      url = `data:${type};charset=utf-8;base64,` + toBase64(new TextEncoder().encode(text));
    } else url = `data:${type};base64,` + toBase64(files.get(path));
    memo.set(path, url);
    return url;
  };
  const swap = (from, ref, stack) => { const p = resolve(from, ref); return p ? dataUrl(p, stack) : null; };
  function rewrite(text, from, stack) {
    // url(...) in CSS (also inside <style> and style="...")
    text = text.replace(/url\(\s*(['"]?)([^'")]+?)\1\s*\)/g, (m, q, ref) => { const d = swap(from, ref.trim(), stack); return d ? `url("${d}")` : m; });
    // any "quoted" or 'quoted' text that is the path of a file in the zip: src="a.png", import "./b.js", fetch('c.json')...
    text = text.replace(/(["'`])([^"'`\n\\]{1,300})\1/g, (m, q, ref) => { if (q === "`" && ref.includes("${")) return m; const d = swap(from, ref.trim(), stack); return d ? q + d + q : m; });
    // unquoted HTML attributes: <img src=a.png>
    if (/\.html?$/i.test(from)) text = text.replace(/(\s(?:src|href|poster)=)([^\s"'`>]+)/gi, (m, a, ref) => { const d = swap(from, ref, stack); return d ? `${a}"${d}"` : m; });
    return text;
  }
  const html = rewrite(utf8(files.get(main)), main, [main]);
  return { html, used: used.size };
}

// ---------------- playing ----------------
// The stand-in localStorage / sessionStorage the game gets, plus "take a picture" for thumbnails.
// (Written into the very top of the game's page, so it's ready before the game's own scripts run.)
function helperScript(saved) {
  return `<script>(function(){
  var post = function (m) { try { parent.postMessage(Object.assign({ bh: 1 }, m), "*"); } catch (e) {} };
  function store(init, name, keep) {
    var d = {}; for (var k in (init || {})) d[k] = String(init[k]);
    var t = 0, save = function () { if (!keep) return; clearTimeout(t); t = setTimeout(function () { post({ type: "store", data: d }); }, 300); };
    var s = {
      getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(d, k) ? d[k] : null; },
      setItem: function (k, v) { d[String(k)] = String(v); save(); },
      removeItem: function (k) { delete d[String(k)]; save(); },
      clear: function () { d = {}; save(); },
      key: function (i) { var ks = Object.keys(d); return i < ks.length ? ks[i] : null; },
      get length() { return Object.keys(d).length; }
    };
    return new Proxy(s, {
      get: function (o, k) { return k in o ? o[k] : (Object.prototype.hasOwnProperty.call(d, k) ? d[k] : undefined); },
      set: function (o, k, v) { o.setItem(k, v); return true; },
      deleteProperty: function (o, k) { o.removeItem(k); return true; },
      ownKeys: function () { return Object.keys(d); },
      getOwnPropertyDescriptor: function (o, k) { return Object.prototype.hasOwnProperty.call(d, k) ? { value: d[k], enumerable: true, configurable: true, writable: true } : undefined; }
    });
  }
  try { Object.defineProperty(window, "localStorage", { value: store(${JSON.stringify(saved || {}).replace(/</g, "\\u003c")}, "localStorage", true), configurable: true }); } catch (e) {}
  try { Object.defineProperty(window, "sessionStorage", { value: store({}, "sessionStorage", false), configurable: true }); } catch (e) {}
  // a picture of the game (the biggest canvas) for Studio's thumbnail.
  // 3D (WebGL) games: ask the browser to keep each frame's picture, or a copy can come out black on a real graphics chip
  // (see js/snapshot3d.js). This runs before the game's own code, so the game's canvases get it.
  try {
    var gc = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, opts) {
      if (/^(webgl2?|experimental-webgl)$/.test(type)) opts = Object.assign({}, opts || {}, { preserveDrawingBuffer: true });
      return gc.call(this, type, opts);
    };
  } catch (e) {}
  window.__bhSnap = function () {
    var best = null; document.querySelectorAll("canvas").forEach(function (c) { if (!best || c.width * c.height > best.width * best.height) best = c; });
    if (!best || best.width < 40) return null;
    try { var o = document.createElement("canvas"), s = Math.min(1, 480 / best.width); o.width = best.width * s; o.height = best.height * s; var x = o.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, o.width, o.height); x.drawImage(best, 0, 0, o.width, o.height); return o.toDataURL("image/jpeg", 0.85); } catch (e) { return null; }
  };
  // (copied inside the next animation frame, right after the game has drawn it, just in case)
  addEventListener("message", function (e) { if (e.data && e.data.bh === "snap") requestAnimationFrame(function () { post({ type: "snap", url: window.__bhSnap() }); }); });
  window.addEventListener("error", function (e) { post({ type: "error", text: String(e.message || e).slice(0, 200) }); });
})();<\/script>`;
}

/** The page the iframe shows for a Scratch project. */
function scratchPage(b64) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;height:100%;background:#111;overflow:hidden;font:800 14px system-ui,sans-serif;color:#ddd}
  #p{position:absolute;inset:0 0 46px 0} #bar{position:absolute;left:0;right:0;bottom:0;height:46px;display:flex;gap:8px;align-items:center;padding:0 10px;background:#1b1d24}
  button{border:0;border-radius:9px;padding:7px 14px;font:inherit;cursor:pointer;background:#2d3140;color:#fff} #go{background:#22c55e;color:#062} #st{opacity:.8} #fs{margin-left:auto}
  </style></head><body><div id="p"></div><div id="bar"><button id="go">🏁 Green flag</button><button id="stop">⏹ Stop</button><span id="st">Loading the Scratch project…</span><button id="fs" title="Full screen">⛶</button></div>
  <script src="${SCAFFOLD}"><\/script>
  <script>
  (async function () {
    var st = document.getElementById("st");
    try {
      var s = new Scaffolding.Scaffolding();
      s.width = 480; s.height = 360; s.resizeMode = "preserve-ratio";
      s.setup(); s.appendTo(document.getElementById("p"));
      var b = atob("${b64}"), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      await s.loadProject(u);
      st.textContent = ""; s.start(); s.greenFlag();
      document.getElementById("go").onclick = function () { s.greenFlag(); };
      document.getElementById("stop").onclick = function () { s.stopAll(); };
      window.__bhSnap = function () { return null; };
      addEventListener("message", function (e) {
        if (!e.data || e.data.bh !== "snap") return;
        try { s.vm.renderer.requestSnapshot(function (url) { parent.postMessage({ bh: 1, type: "snap", url: url }, "*"); }); } catch (er) { parent.postMessage({ bh: 1, type: "snap", url: null }, "*"); }
      });
      parent.postMessage({ bh: 1, type: "ready" }, "*");
    } catch (e) { st.textContent = "This Scratch project couldn't be loaded: " + (e && e.message || e); parent.postMessage({ bh: 1, type: "error", text: String(e && e.message || e) }, "*"); }
    document.getElementById("fs").onclick = function () { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); };
  })();
  <\/script></body></html>`;
}

/** The whole page for a game (what goes into the iframe's srcdoc). */
// A game published to Neocities by the Publisher Worker is saved as a small safe wrapper page with the real game
// inside it as JSON text (see cloudflare-publisher/worker.js). This gets the real game back out. Older files are
// plain HTML and come back as they are.
export function unwrapHosted(text) {
  const m = String(text || "").match(/<script type="application\/json" id="bh-game-src">([\s\S]*?)<\/script>/);
  if (m) { try { const html = JSON.parse(m[1]); if (typeof html === "string") return html; } catch {} }
  return String(text || "");
}
// download a published game and get its HTML (or null if it can't be fetched)
export async function fetchHosted(url) {
  try { const r = await fetch(url, { cache: "no-store" }); return r.ok ? unwrapHosted(await r.text()) : null; } catch { return null; }
}
export function gamePage(g, saved, studio = false) {
  if (g.kind === "sb3") return scratchPage(g.sb3).replace("<head>", "<head>" + helperScript(saved));
  const html = String(g.html || ""), helper = helperScript(saved);
  // put our helper first thing in <head> (or at the very start if there's no <head>)
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, m => m + helper);
  if (/<html[^>]*>/i.test(html)) return html.replace(/<html[^>]*>/i, m => m + "<head>" + helper + "</head>");
  return "<!DOCTYPE html>" + helper + html;
}

/**
 * Plays a game inside `host`. saveKey = where its saves are kept in this browser.
 * Returns { iframe, snap() -> Promise<dataURL|null>, reload(), destroy() }.
 */
export function mountFileGame(host, g, { saveKey, studio = false, onError } = {}) {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(saveKey) || "{}") || {}; } catch {}
  const frame = document.createElement("iframe");
  frame.className = "fg-frame";
  frame.title = g.name || "Game";
  // HTML games: allow-scripts but NOT allow-same-origin, so the game runs as a stranger to the site (see the top).
  // Scratch projects need same-origin (the player draws vector costumes with a hidden helper frame, which a
  // stranger page isn't allowed to look inside). That's safe because a Scratch project can't run its own
  // JavaScript: only blocks, and the player refuses custom extensions from projects (canLoadExtensionFromProject).
  frame.setAttribute("sandbox", (g.kind === "sb3" ? "allow-same-origin " : "") + "allow-scripts allow-pointer-lock allow-popups allow-modals allow-forms allow-downloads allow-orientation-lock");
  frame.setAttribute("allow", "fullscreen; autoplay; gamepad; clipboard-write");
  host.appendChild(frame);
  const load = () => { frame.srcdoc = gamePage(g, saved, studio); };
  let waiting = [];
  const onMsg = e => {
    if (e.source !== frame.contentWindow || !e.data || e.data.bh !== 1) return;
    const m = e.data;
    if (m.type === "store" && m.data && typeof m.data === "object") {
      const text = JSON.stringify(m.data);
      if (text.length < 3_000_000) { saved = m.data; try { localStorage.setItem(saveKey, text); } catch {} }
    } else if (m.type === "snap") { const w = waiting; waiting = []; w.forEach(f => f(typeof m.url === "string" && m.url.startsWith("data:image/") ? m.url : null)); }
    else if (m.type === "error") onError?.(String(m.text || "").slice(0, 200));
  };
  addEventListener("message", onMsg);
  frame.addEventListener("load", () => { try { frame.focus(); frame.contentWindow.focus(); } catch {} });
  load();
  return {
    iframe: frame,
    snap: () => new Promise(res => { waiting.push(res); frame.contentWindow?.postMessage({ bh: "snap" }, "*"); setTimeout(() => res(null), 2500); }),
    reload: load,
    destroy() { removeEventListener("message", onMsg); frame.remove(); },
  };
}

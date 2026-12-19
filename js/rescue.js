// 🛟 Rescue: gets a page going again when it gets stuck after an update.
//
// Why pages get stuck: browsers keep copies of files they've downloaded (the "cache") so pages open faster.
// After an update, a page can end up with some NEW files and some OLD saved copies. If a new file needs
// something only the new version of another file has, the whole page stops before it starts (a blank page
// or a spinner forever).
//
// The fix: download every file again, telling the browser to skip its saved copies ({ cache: "reload" }), then reload.
// This file is a normal (non-module) script, so it still runs when the page's modules are broken. It's added
// near the top of every page, before the modules, so it can catch their errors.
// 🛠 Games edited in Studio (studio-code.html): the owner can change a built-in game's code and publish it.
// The edited page is kept in the database (gameCode/{name} = { html, v }), with a list of which games are edited
// (gameCode/_index = { name: version }). When you open games/name.html and there's an edited version, this swaps
// it in before the original starts: it writes the edited page into this one, then a <plaintext> tag that turns
// the rest of the original page into hidden text, so none of the original's code runs.
// The list is remembered in this browser and refreshed in the background, and each edited page is saved here too,
// so it only downloads again when it changes. Add ?original=1 to the address to see the original page.
(function () {
  if (window.__bhCode) return;
  window.__bhCode = true;
  var m = /\/games\/([\w-]+)\.html$/.exec(location.pathname);
  if (!m || /[?&]original=1/.test(location.search)) return;
  var name = m[1], DB = "https://roblox-b3883-default-rtdb.firebaseio.com/gameCode/";
  var idx = null, off = /[?&]offline=1/.test(location.search);   // 🔌 offline mode never touches Firebase (offline-flag.js): only what is already saved here is used
  try { off = off || localStorage.getItem("bh.offline") === "1"; } catch (e) {}
  try { idx = JSON.parse(localStorage.getItem("bh-code-idx") || "null"); } catch (e) {}
  function getSync(url) { try { var x = new XMLHttpRequest(); x.open("GET", url, false); x.send(); return x.status === 200 ? JSON.parse(x.responseText) : null; } catch (e) { return null; } }
  if (!idx) { idx = off ? {} : getSync(DB + "_index.json") || {}; if (!off) try { localStorage.setItem("bh-code-idx", JSON.stringify(idx)); } catch (e) {} }
  else if (!off) fetch(DB + "_index.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (x) { try { localStorage.setItem("bh-code-idx", JSON.stringify(x || {})); } catch (e) {} }).catch(function () {});
  var v = idx && idx[name];
  if (!v) return;
  var html = null;
  try { var c = JSON.parse(localStorage.getItem("bh-code:" + name) || "null"); if (c && c.v === v) html = c.html; } catch (e) {}
  if (!html) {
    html = off ? null : getSync(DB + name + "/html.json");
    if (typeof html !== "string") return;
    try { localStorage.setItem("bh-code:" + name, JSON.stringify({ v: v, html: html })); } catch (e) {}
  }
  document.write(html + '<plaintext style="display:none">');
})();

(function () {
  if (window.bhFreshReload) return;
  var base = (document.currentScript && document.currentScript.src) || location.href;
  var shown = false;

  // every file this page used (plus the main ones, in case they didn't get far enough to load)
  function files() {
    var list = [];
    try { list = performance.getEntriesByType("resource").map(function (e) { return e.name; }); } catch (e) {}
    ["home.js", "game-common.js", "ui.js", "firebase.js", "firebase-online.js", "firebase-offline.js", "offline-flag.js", "shutdown.js", "updates.js", "avatar.js", "avatar3d.js", "gear.js", "customanim.js", "emotes.js", "economy.js", "catalog.js", "rescue.js"].forEach(function (f) { list.push(new URL(f, base).href); });
    list.push(new URL("../css/style.css", base).href, location.href.split("#")[0]);
    return list.filter(function (u, i) { return u.indexOf(location.origin) === 0 && /\.(js|css|json|html?)(\?|$)|\/(\?|$)/.test(u) && list.indexOf(u) === i; });
  }
  // download everything again (skipping saved copies), then reload
  window.bhFreshReload = function () {
    var urls = files();
    return Promise.all(urls.map(function (u) { return fetch(u, { cache: "reload" }).catch(function () {}); }))
      .then(function () { location.reload(); }, function () { location.reload(); });
  };

  // which files are missing (404)? Shown on the rescue screen, so you know what to upload again.
  function missing() {
    return Promise.all(files().filter(function (u) { return /\.js(\?|$)/.test(u); }).map(function (u) {
      return fetch(u, { cache: "reload" }).then(function (r) { return r.ok ? null : u.replace(location.origin, ""); }, function () { return null; });
    })).then(function (l) { return l.filter(Boolean); });
  }

  function show(why) {
    if (shown || !document.body) { if (!document.body) document.addEventListener("DOMContentLoaded", function () { show(why); }); return; }
    shown = true;
    var d = document.createElement("div");
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(10,12,20,.94);display:grid;place-items:center;font-family:system-ui,sans-serif;color:#fff;padding:20px;text-align:center";
    d.innerHTML = '<div style="max-width:460px"><div style="font-size:54px">🛟</div><h2 style="margin:6px 0">This page didn\'t load right</h2>' +
      '<p style="color:#cbd5e1;font-weight:600;line-height:1.5">This usually happens right after an update: your browser mixed old saved files with new ones. Tap the button to download everything fresh.</p>' +
      '<button id="bh-fix" style="border:0;border-radius:12px;padding:14px 26px;font-size:18px;font-weight:800;background:#22c55e;color:#fff;cursor:pointer">Fix &amp; reload</button>' +
      '<p id="bh-miss" style="color:#fca5a5;font-weight:700;font-size:13px;margin-top:14px"></p>' +
      '<details style="color:#94a3b8;font-size:12px;margin-top:8px;text-align:left"><summary style="cursor:pointer">Details</summary><code style="white-space:pre-wrap;word-break:break-all"></code></details></div>';
    d.querySelector("code").textContent = why || "The page took too long to start.";
    document.body.appendChild(d);
    var b = d.querySelector("#bh-fix");
    b.onclick = function () { b.disabled = true; b.textContent = "Downloading fresh files…"; window.bhFreshReload(); };
    missing().then(function (m) { if (m.length) d.querySelector("#bh-miss").textContent = "⚠️ These files are missing from the website (upload them again): " + m.join(", "); });
  }

  // a module (the page's code) failed to load or link
  var BROKEN = /does not provide an export|Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unexpected token 'export'|Cannot use import statement/i;
  window.addEventListener("error", function (e) {
    var t = e.target;
    if (t && t.tagName === "SCRIPT" && t.type === "module") return show("Couldn't load " + (t.src || "the page's code").replace(location.origin, ""));
    if (BROKEN.test(String(e.message || ""))) show(e.message);
  }, true);
  window.addEventListener("unhandledrejection", function (e) {
    var m = String((e.reason && e.reason.message) || e.reason || "");
    if (BROKEN.test(m) && !/gear|customanim|bodypaint/.test(m)) show(m);   // (those load later and are optional)
  });
  // the update log, 📰 button and "new version" banner on every page (updates.js; home and games set it up themselves)
  function updatesLater() { setTimeout(function () { import(new URL("updates.js", base).href).then(function (m) { if (m.autoUpdates) m.autoUpdates(); }).catch(function () {}); }, 1500); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", updatesLater); else updatesLater();
  // still on the loading screen after 20 seconds: offer the fix (without covering a game that's just slow)
  setTimeout(function () {
    if (window.__bhReady || shown) return;
    var l = document.querySelector("#main > .loading, .loading-overlay");
    if (!l || l.offsetParent === null || getComputedStyle(l).display === "none") return;
    var b = document.createElement("button");
    b.textContent = "Stuck? Tap to fix & reload";
    b.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;border:0;border-radius:999px;padding:12px 20px;font:800 15px system-ui,sans-serif;background:#f59e0b;color:#1c1917;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.4)";
    b.onclick = function () { b.textContent = "Downloading fresh files…"; window.bhFreshReload(); };
    document.body.appendChild(b);
  }, 20000);
})();

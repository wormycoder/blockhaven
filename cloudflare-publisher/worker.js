// Blockhaven Neocities Publisher Worker
// A SEPARATE Worker from the Ko-fi one. Deployed by .github/workflows/publisher-worker.yml.
// Secret: NEOCITIES_API_KEY (from the GitHub secret "neoapi", never in browser code).
// Vars (wrangler.toml): FIREBASE_WEB_API_KEY, ALLOWED_ORIGIN, NEOCITIES_SITE_URL, SITE_PATH.
//
// SITE_PATH is the folder Blockhaven lives in on the Neocities site ("other/roblox"): every file this
// Worker writes goes inside it, so games land in other/roblox/games/ next to play.html and the home page.
//
// 🔒 Published games are saved as a tiny wrapper page: the player's HTML sits inside it as text and runs in a
// sandboxed frame WITHOUT same-origin. So even if someone opens the game's link directly, the game can't read
// Blockhaven's logins or saves (everything on the site shares one origin). The site unwraps it (unwrapHosted in
// js/filegame.js) and plays it in its own sandboxed player.
const API = "https://neocities.org/api";
const PROJECT_ID = "roblox-b3883";

function cors(env) {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Vary": "Origin"
  };
}
function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: { "Content-Type": "application/json", ...headers } });
}
async function verifyUser(request, env) {
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("Sign in is required.");
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(env.FIREBASE_WEB_API_KEY || "")}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token })
  });
  const data = await response.json().catch(() => ({}));
  const user = data.users?.[0];
  if (!response.ok || !user?.localId) throw new Error("Your login expired. Please sign in again.");
  if (!user.providerUserInfo?.length) throw new Error("Guest accounts cannot publish games. Save your account first.");
  return user.localId;
}
const root = env => String(env.SITE_PATH ?? "other/roblox").replace(/^\/+|\/+$/g, "");
const sitePath = (p, env) => (root(env) ? root(env) + "/" : "") + p;   // (a path inside Blockhaven's folder)
const attr = s => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// the safe page we actually store: the game is JSON text (every "<" escaped, so it can't end the script early)
function wrap(html, title) {
  const data = JSON.stringify(html).replace(/</g, "\\u003c");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${attr(title || "Game")}</title>`
    + `<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style></head><body>`
    + `<iframe id="g" title="${attr(title || "Game")}" sandbox="allow-scripts allow-pointer-lock allow-popups allow-modals allow-forms allow-downloads allow-orientation-lock" allow="fullscreen; autoplay; gamepad"></iframe>`
    + `<script type="application/json" id="bh-game-src">${data}</script>`
    + `<script>document.getElementById("g").srcdoc=JSON.parse(document.getElementById("bh-game-src").textContent);</script></body></html>`;
}
async function neo(path, init, env) {
  const headers = new Headers(init?.headers || {});
  headers.set("Authorization", `Bearer ${env.NEOCITIES_API_KEY}`);
  return fetch(API + path, { ...init, headers });
}
async function readCatalog(env) {
  const r = await neo("/download?path=" + encodeURIComponent(sitePath("games/catalog.json", env)), {}, env);
  if (r.status === 404) return [];
  if (!r.ok) throw new Error(`Couldn't read games/catalog.json (${r.status}).`);
  const raw = await r.text();
  try { const data = JSON.parse(raw); return Array.isArray(data) ? data : []; } catch { return []; }
}
async function upload(files, env) {
  const form = new FormData();
  for (const [path, value, type] of files) { const full = sitePath(path, env); form.append(full, new Blob([value], { type }), full.split("/").pop()); }
  const r = await neo("/upload", { method: "POST", body: form }, env);
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.result !== "success") throw new Error(data.message || `Neocities upload failed (${r.status}).`);
}
async function stage(body, uid, env) {
  const id = String(body.id || "");
  if (!/^[A-Za-z0-9_-]{5,80}$/.test(id)) throw new Error("Invalid game ID.");
  if (body.creatorUid !== uid) throw new Error("You can only save your own game.");
  const html = body.html;
  if (typeof html !== "string" || !html.trim()) throw new Error("The HTML game file is empty.");
  if (html.length > 40_000_000) throw new Error("This game is too large for the publisher. Keep it under 40 MB.");
  const base = String(env.NEOCITIES_SITE_URL || "").replace(/\/$/, "");
  if (!/^https:\/\//.test(base)) throw new Error("Set NEOCITIES_SITE_URL to your https Neocities site URL.");
  const path = `games/drafts/${uid}/${id}.html`;
  await upload([[path, wrap(html, body.title), "text/html"]], env);
  return { ok: true, url: `${base}/${sitePath(path, env)}` };
}
async function publish(body, uid, env) {
  const id = String(body.id || "");
  if (!/^[A-Za-z0-9_-]{5,80}$/.test(id)) throw new Error("Invalid game ID.");
  if (body.creatorUid !== uid) throw new Error("You can only publish your own game.");
  const html = body.html;
  if (typeof html !== "string" || !html.trim()) throw new Error("The HTML game file is empty.");
  if (html.length > 40_000_000) throw new Error("This game is too large for the publisher. Keep it under 40 MB.");
  const title = String(body.title || "Untitled game").replace(/[<>\u0000-\u001f]/g, "").slice(0, 50);
  const desc = String(body.desc || "").replace(/[<>\u0000-\u001f]/g, "").slice(0, 400);
  const creatorName = String(body.creatorName || "Player").replace(/[<>\u0000-\u001f]/g, "").slice(0, 20);
  const base = String(env.NEOCITIES_SITE_URL || "").replace(/\/$/, "");
  if (!/^https:\/\//.test(base)) throw new Error("Set NEOCITIES_SITE_URL to your https Neocities site URL.");
  const path = `games/${id}.html`;
  const url = `${base}/${sitePath(path, env)}`;
  const catalog = await readCatalog(env);
  const existing = catalog.find(x => x && x.id === id);
  if (existing && existing.creatorUid !== uid) throw new Error("That game ID already belongs to another creator.");
  const entry = { id, title, desc, creatorName, creatorUid: uid, hostedUrl: url, url: `games/play.html?id=${encodeURIComponent(id)}`, kind: "html", added: Date.now(), updated: Date.now(), thumb: typeof body.thumb === "string" && body.thumb.startsWith("data:image/") && body.thumb.length < 200_000 ? body.thumb : null };   // (a picture, and a small one: it goes in catalog.json, which every visitor downloads)
  const next = catalog.filter(x => x && x.id !== id);
  next.push(entry);
  // Upload game first; only expose it in catalog after the HTML upload succeeds.
  await upload([[path, wrap(html, title), "text/html"], ["games/catalog.json", JSON.stringify(next), "application/json"]], env);
  return { ok: true, url, entry };
}
async function unpublish(body, uid, env) {
  const id = String(body.id || "");
  if (!/^[A-Za-z0-9_-]{5,80}$/.test(id)) throw new Error("Invalid game ID.");
  const catalog = await readCatalog(env);
  const entry = catalog.find(x => x && x.id === id);
  if (!entry || entry.creatorUid !== uid) throw new Error("That game was not found, or you do not own it.");
  const next = catalog.filter(x => x && x.id !== id);
  const form = new URLSearchParams();
  form.append("filenames[]", sitePath(`games/${id}.html`, env));
  const del = await neo("/delete", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form }, env);
  const result = await del.json().catch(() => ({}));
  // A missing file is okay; still remove it from the public catalog.
  if (!del.ok && !/not found|missing/i.test(result.message || "")) throw new Error(result.message || "Could not remove the hosted game file.");
  await upload([["games/catalog.json", JSON.stringify(next), "application/json"]], env);
  const base = String(env.NEOCITIES_SITE_URL || "").replace(/\/$/, "");
  return { ok: true, draftUrl: `${base}/${sitePath(`games/drafts/${uid}/${id}.html`, env)}` };
}
export default {
  async fetch(request, env) {
    const headers = cors(env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const origin = request.headers.get("Origin");
    if (env.ALLOWED_ORIGIN && origin !== env.ALLOWED_ORIGIN) return json({ ok: false, error: "Origin not allowed." }, 403, headers);
    if (request.method !== "POST") return json({ ok: false, error: "Use POST." }, 405, headers);
    try {
      if (!env.NEOCITIES_API_KEY || !env.FIREBASE_WEB_API_KEY) throw new Error("Publisher Worker is missing required environment variables.");
      const uid = await verifyUser(request, env);
      const body = await request.json();
      const route = new URL(request.url).pathname.replace(/\/$/, "");
      const result = route.endsWith("/stage") ? await stage(body, uid, env) : route.endsWith("/publish") ? await publish(body, uid, env) : route.endsWith("/unpublish") ? await unpublish(body, uid, env) : null;
      if (!result) return json({ ok: false, error: "Unknown action." }, 404, headers);
      return json(result, 200, headers);
    } catch (e) { return json({ ok: false, error: String(e.message || "Publisher failed.") }, 400, headers); }
  }
};

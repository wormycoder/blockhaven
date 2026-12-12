// 💙 Ko-fi → Blockhaven. A Cloudflare Worker that Ko-fi calls ("webhook") every time someone buys from your Ko-fi shop.
//
//  1. Ko-fi POSTs the order here. We check Ko-fi's secret token (so nobody can fake a purchase).
//  2. We save the order in Firebase at orders/{transaction id}. (Ko-fi may send the same order twice: we ignore repeats.)
//  3. We look for the buyer's Blockhaven username in the order message (or their Ko-fi name). If it's a real account,
//     we give them the pass(es) right away: passes/{uid}/{pass} and, for "supporter", a 💙 Supporter tag.
//  4. If there's no matching username, the order waits in Admin → 🧾 Orders, and you can give the pass there.
//
// Secrets (set by the GitHub Action, see .github/workflows/kofi-worker.yml):
//   KOFI_TOKEN            Ko-fi → Settings → API → Webhooks → "Verification Token"
//   FIREBASE_SERVICE_ACCOUNT   the service account JSON (the same one the Firebase rules deploy uses)

const DB = "https://roblox-b3883-default-rtdb.firebaseio.com";

// Which pass does each product give? Ko-fi tells us a product's "direct link code" (the end of its link:
// ko-fi.com/s/ABC123 → ABC123). Anything not listed gives the default pass, so with one product you don't need this.
export const PASSES = {
  default: "supporter",
  items: {
    // "ABC123": "supporter",
  },
};
const TAGS = { supporter: { t: "💙 Supporter", c: "#60a5fa" } };

const NAME_RE = /^[a-z0-9_]{3,20}$/;
const enc = new TextEncoder();
const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64urlStr = s => b64url(enc.encode(s));

function safeEqual(a, b) {   // compare two secrets without leaking where they differ
  a = enc.encode(String(a)); b = enc.encode(String(b));
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

// ---- Firebase: sign in as the service account, then use the database's REST address
let cached = { tok: "", exp: 0 };
async function accessToken(env) {
  if (cached.tok && Date.now() < cached.exp - 60000) return cached.tok;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const now = Math.floor(Date.now() / 1000);
  const head = b64urlStr(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64urlStr(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/userinfo.email", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[A-Z ]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(`${head}.${claim}`));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `grant_type=${encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer")}&assertion=${head}.${claim}.${b64url(sig)}` });
  const j = await r.json();
  if (!j.access_token) throw new Error("Firebase sign-in failed");
  cached = { tok: j.access_token, exp: Date.now() + (j.expires_in || 3600) * 1000 };
  return cached.tok;
}
async function db(env, path, method = "GET", body) {
  const r = await fetch(`${DB}/${path}.json`, { method, headers: { authorization: `Bearer ${await accessToken(env)}`, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`Firebase ${method} ${path}: ${r.status}`);
  return r.json();
}

// the first word in the message (or the Ko-fi name) that is a real Blockhaven username
async function findUser(env, texts) {
  const seen = new Set();
  for (const text of texts) for (const w of String(text || "").toLowerCase().split(/[^a-z0-9_]+/)) {
    if (!NAME_RE.test(w) || seen.has(w) || seen.size >= 10) continue;
    seen.add(w);
    const uid = await db(env, `usernames/${w}`);
    if (typeof uid === "string" && uid) return { uid, username: w };
  }
  return null;
}

export async function grant(env, uid, name, passes, orderId) {
  const t = Date.now();
  for (const p of passes) {
    await db(env, `passes/${uid}/${p}`, "PUT", t);
    if (TAGS[p] && (await db(env, `tags/${uid}`)) === null) await db(env, `tags/${uid}`, "PUT", { ...TAGS[p], n: String(name || "").slice(0, 40) });
  }
  if (orderId) await db(env, `orders/${orderId}/s`, "PUT", "done");
}

export async function handle(req, env) {
  if (req.method !== "POST") return new Response("Blockhaven Ko-fi webhook is running.", { status: 200 });
  let d;
  try { d = JSON.parse((await req.formData()).get("data")); } catch { return new Response("Bad request", { status: 400 }); }
  if (!env.KOFI_TOKEN || !d || !safeEqual(d.verification_token ?? "", env.KOFI_TOKEN)) return new Response("Unauthorized", { status: 401 });
  if (d.type !== "Shop Order") return new Response("ignored", { status: 200 });   // donations etc. aren't passes
  const id = String(d.kofi_transaction_id || d.message_id || "").replace(/[^A-Za-z0-9-]/g, "").slice(0, 60);
  if (!id) return new Response("No order id", { status: 400 });
  if ((await db(env, `orders/${id}`)) !== null) return new Response("already saved", { status: 200 });   // Ko-fi sent it twice
  const items = (Array.isArray(d.shop_items) ? d.shop_items : []).slice(0, 20).map(i => ({ c: String(i.direct_link_code || "").slice(0, 40), v: String(i.variation_name || "").slice(0, 60), q: Math.max(1, Math.min(99, +i.quantity || 1)) }));
  const passes = [...new Set((items.length ? items : [{ c: "" }]).map(i => PASSES.items[i.c] || PASSES.default).filter(Boolean))];
  const who = await findUser(env, [d.message, d.from_name]);
  const order = { n: String(d.from_name || "").slice(0, 40), m: String(d.message || "").slice(0, 500), a: String(d.amount || "").slice(0, 12), cur: String(d.currency || "").slice(0, 5), it: items, p: passes, t: Date.now(), s: who ? "done" : "unmatched" };
  if (who) { order.u = who.uid; order.un = who.username; }
  await db(env, `orders/${id}`, "PUT", order);
  if (who) await grant(env, who.uid, who.username, passes, null);
  return new Response(who ? "granted" : "saved, waiting for a username", { status: 200 });
}

export default { fetch: (req, env) => handle(req, env).catch(e => new Response(`Error: ${e.message}`, { status: 500 })) };

// 🛠 Who made Blockhaven: a small, quiet "owner" tag next to the owner's name, so people know it's really Worm.
//
// The owner is the account that was made with the username "worm" (usernames/worm in the database holds its uid).
// The tag goes by uid, never by the name someone typed: chat messages, rooms and DMs are saved under the sender's
// uid, and the database rules make sure you can only write as yourself. So nobody can fake the tag by calling
// themselves "Worm".
//
// Where it shows: game chat, the name tag over the owner's head in 3D games, DMs, announcements and the profile.
//
// 🏷️ Custom tags: the owner can give anyone a tag with his own words and color (Admin → 🏷️ Tags, owner-tools.js).
// They're saved in tags/{uid} = { t: the words, c: the color like "#ff4040", n: their name (for the list) }.
// Only the owner can write there (database.rules.json), everyone can read it. A custom tag shows instead of the
// owner / co-owner tag, everywhere those show.
import { db, ref, get, query, orderByChild, startAt, endAt, onValue } from "./firebase.js";
import { setNameTagSub } from "./avatar3d.js";

export const OWNER_NAME = "worm";
let uid = null;
try { uid = localStorage.getItem("bh-owner-uid") || null; } catch {}   // (remembered, so the tag shows straight away)
let loading = null;
/** Look up the owner's uid (needs you to be logged in; tries again later if not). */
export function loadOwner() {
  if (!loading) loading = get(ref(db, `usernames/${OWNER_NAME}`)).then(s => {
    const v = s.val();
    if (typeof v === "string") { uid = v; try { localStorage.setItem("bh-owner-uid", v); } catch {} }
    return uid;
  }).catch(() => { loading = null; return uid; });
  return loading;
}
export const ownerUid = () => uid;

// 🤝 The co-owner: the account named "RealHumanName" (found by its username, or by its display name if there's no
// username like that). Same idea as the owner: the tag goes by uid, so nobody can fake it by changing their name.
export const COOWNER_NAME = "RealHumanName";
let coUid = null;
try { coUid = localStorage.getItem("bh-coowner-uid") || null; } catch {}
let coLoading = null;
export function loadCoOwner() {
  if (!coLoading) coLoading = get(ref(db, `usernames/${COOWNER_NAME.toLowerCase()}`)).then(s => {
    const v = s.val();
    if (typeof v === "string") return v;
    return get(query(ref(db, "users"), orderByChild("displayName"), startAt(COOWNER_NAME), endAt(COOWNER_NAME))).then(q => { const o = q.val(); return o ? Object.keys(o)[0] : null; });
  }).then(v => { if (v) { coUid = v; try { localStorage.setItem("bh-coowner-uid", v); } catch {} } return coUid; })
    .catch(() => { coLoading = null; return coUid; });
  return coLoading;
}
export const isCoOwnerUid = u => !!u && !!coUid && u === coUid;
export const isOwnerUid = u => !!u && !!uid && u === uid;
/** Is this signed-in account the owner? (By the name the account was made with, like admin.js.) */
export const isOwnerAccount = user => !!user && !user.isAnonymous && String(user.email || "").split("@")[0].toLowerCase() === OWNER_NAME;

/** The little tag (HTML). It's plain on purpose: a small grey "owner" with a crown, and the tooltip explains it. */
export const OWNER_TIP = "Worm made Blockhaven";
export const devTag = (cls = "") => `<span class="dev-tag ${cls}" title="${OWNER_TIP}">👑 owner</span>`;
/** The same, as plain text (for 3D name tags drawn on a canvas). */
export const DEV_SUB = "👑 Blockhaven owner";
export const CO_TIP = "Blockhaven's co-owner";
export const coTag = (cls = "") => `<span class="dev-tag co ${cls}" title="${CO_TIP}">🤝 co-owner</span>`;
export const CO_SUB = "🤝 Blockhaven co-owner";
// ---------- 🏷️ custom tags ----------
let TAGS = {};
try { TAGS = JSON.parse(localStorage.getItem("bh-tags") || "{}") || {}; } catch {}   // (remembered, so tags show straight away)
const tagFns = new Set();
/** Run fn whenever the tags change (returns a function that stops it). */
export const onTags = fn => { tagFns.add(fn); return () => tagFns.delete(fn); };
export const getTags = () => TAGS;
export const TAG_MAX = 24;
export const okColor = c => /^#[0-9a-f]{6}$/i.test(String(c || ""));
/** Someone's custom tag as { t, c }, or null. */
export const customTag = u => {
  const v = u && TAGS[u];
  return v && typeof v.t === "string" && v.t.trim() ? { t: v.t.trim().slice(0, TAG_MAX), c: okColor(v.c) ? v.c : "#cbd5e1" } : null;
};
const escT = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
/** A custom tag as HTML: the words in the chosen color, on a faint background of the same color. */
export const customTagHtml = (v, cls = "") => `<span class="dev-tag custom ${cls}" style="color:${v.c};background:${v.c}26;border-color:${v.c}66" title="Tag from the owner">${escT(v.t)}</span>`;
onValue(ref(db, "tags"), s => {
  TAGS = s.val() || {};
  try { localStorage.setItem("bh-tags", JSON.stringify(TAGS)); } catch {}
  tagFns.forEach(f => f(TAGS));
}, () => {});

/** The right tag for anyone: their custom tag, else owner, co-owner, or nothing. */
export const staffTag = (u, cls = "") => { const v = customTag(u); return v ? customTagHtml(v, cls) : isOwnerUid(u) ? devTag(cls) : isCoOwnerUid(u) ? coTag(cls) : ""; };
export const staffLabel = u => customTag(u)?.t || (isOwnerUid(u) ? "👑 owner" : isCoOwnerUid(u) ? "🤝 co-owner" : "");

// the tag's look (one copy for every page)
if (!document.getElementById("dev-tag-css")) {
  const st = document.createElement("style");
  st.id = "dev-tag-css";
  st.textContent = `.dev-tag { display: inline-flex; align-items: center; gap: 3px; margin: 0 4px; padding: 0 6px; border-radius: 6px; font: 800 10.5px/17px Nunito, system-ui, sans-serif;
    color: #cbd5e1; background: rgba(148,163,184,.16); border: 1px solid rgba(148,163,184,.28); vertical-align: 1px; white-space: nowrap; cursor: help; }
  .dev-tag.big { font-size: 12px; line-height: 20px; padding: 0 8px; }
  .dev-tag.custom { cursor: default; }`;
  document.head.appendChild(st);
}
// the line under the name over someone's head in 3D games (a custom tag comes with its color)
setNameTagSub(id => customTag(id) || (isOwnerUid(id) ? DEV_SUB : isCoOwnerUid(id) ? CO_SUB : ""));
loadOwner();
loadCoOwner();

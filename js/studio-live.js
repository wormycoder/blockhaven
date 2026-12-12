// Team Create: edit a game together, live, like Roblox Studio's collaborators.
//
// How it's stored:
//   studio/{owner}/{game}                  the project (only the owner and its members can read or change it)
//   studio/{owner}/{game}/members/{uid}    a collaborator: { n: name, t }
//   collabInvites/{uid}/{owner:game}       an invite waiting for someone: { from, fromName, pid, title, t }
//   collabOf/{uid}/{owner:game}            the games you've joined (so the Creator Hub can list them)
//   rooms/st_{owner}_{game}/{uid}          who has the game open right now, and what they've selected
// When someone changes something, their Studio sends just that piece (parts, settings, tree...) after a moment,
// and everyone else's Studio swaps it in. If two people change the same piece at once, the last one wins.
import { db, ref, get, set, update, remove, onValue, onDisconnect } from "./firebase.js";
import { findByName } from "./friends.js";
import { esc, toast } from "./ui.js";

export const PEOPLE_COLORS = ["#f472b6", "#34d399", "#60a5fa", "#fbbf24", "#a78bfa", "#fb7185", "#22d3ee", "#a3e635"];
export const inviteKey = (owner, id) => `${owner}:${id}`;

/**
 * Starts live editing for one open game.
 * opts = { owner, id, me, name, fields: [...], get(field), apply(field, value), onPeople(list), onMembers(members), onActive(on) }
 * Returns { push(field), select(info), stop(), get active() }
 */
export function startLive(opts) {
  const { owner, id, me, name, fields } = opts;
  const path = `studio/${owner}/${id}`;
  const lastSent = {}, timers = {}, offs = [];
  let active = owner !== me, members = {}, stopped = false;
  const setActive = on => { if (on !== active) { active = on; opts.onActive?.(on); } };
  opts.onActive?.(active);

  offs.push(onValue(ref(db, `${path}/members`), s => {
    members = s.val() || {};
    setActive(owner !== me || Object.keys(members).length > 0);
    opts.onMembers?.(members);
  }, () => {}));

  for (const f of fields) offs.push(onValue(ref(db, `${path}/${f}`), s => {
    if (!active || stopped) return;
    const v = s.val(), json = JSON.stringify(v ?? null);
    if (json === lastSent[f] || timers[f]) return;                  // our own change coming back, or we're about to send one
    if (json === JSON.stringify(opts.get(f) ?? null)) return;       // nothing new
    opts.apply(f, v);
  }, () => {}));

  // who's here (and what they have selected)
  const roomPath = `rooms/st_${owner}_${id}`;
  const myRef = ref(db, `${roomPath}/${me}`);
  let mine = { n: name, sel: null, t: Date.now() };
  set(myRef, mine).catch(() => {});
  onDisconnect(myRef).remove().catch(() => {});
  const beat = setInterval(() => { mine.t = Date.now(); set(myRef, mine).catch(() => {}); }, 10000);
  offs.push(onValue(ref(db, roomPath), s => {
    const all = s.val() || {};
    const list = Object.entries(all).filter(([u, p]) => u !== me && p && Date.now() - (p.t || 0) < 40000)
      .map(([u, p], i) => ({ uid: u, n: p.n || "Someone", sel: p.sel ?? null, color: PEOPLE_COLORS[[...u].reduce((a, c) => a + c.charCodeAt(0), 0) % PEOPLE_COLORS.length] }));
    opts.onPeople?.(list);
  }, () => {}));

  return {
    get active() { return active; },
    get members() { return members; },
    /** Send a changed piece of the game (waits a moment so dragging doesn't send hundreds of updates). */
    push(f) {
      if (!active || stopped) return;
      clearTimeout(timers[f]);
      timers[f] = setTimeout(() => {
        timers[f] = 0;
        const v = opts.get(f) ?? null, json = JSON.stringify(v);
        if (json === lastSent[f]) return;
        lastSent[f] = json;
        update(ref(db, path), { [f]: v, t: Date.now() }).catch(e => console.warn("live save failed", e));
      }, 350);
    },
    /** Tell the others what you've selected (shown as a colored outline in their Studio). */
    select(info) {
      if (JSON.stringify(info ?? null) === JSON.stringify(mine.sel ?? null)) return;
      mine = { ...mine, sel: info ?? null, t: Date.now() };
      set(myRef, mine).catch(() => {});
    },
    stop() { stopped = true; offs.forEach(o => o()); clearInterval(beat); remove(myRef).catch(() => {}); },
  };
}

// ---------------- invites ----------------
/** Owner: invite someone by username to edit this game. */
export async function inviteCollaborator({ owner, ownerName, id, title }, username) {
  const who = await findByName(username);
  if (!who) throw new Error(`Couldn't find a player called "${username}". (They need a saved account.)`);
  if (who.uid === owner) throw new Error("That's you!");
  await update(ref(db), {
    [`collabInvites/${who.uid}/${inviteKey(owner, id)}`]: { from: owner, fromName: ownerName, pid: id, title: title || "Untitled game", t: Date.now() },
    [`studio/${owner}/${id}/invited/${who.uid}`]: { n: who.name, t: Date.now() },   // so the owner can see who hasn't answered yet
  });
  return who;
}
/** Owner: remove a collaborator (or cancel their invite). */
export async function removeCollaborator(owner, id, uid) {
  await update(ref(db, `studio/${owner}/${id}`), { [`members/${uid}`]: null, [`invited/${uid}`]: null });
  await remove(ref(db, `collabInvites/${uid}/${inviteKey(owner, id)}`)).catch(() => {});   // (already gone if they accepted)
}
/** Invitee: accept. You become a member of the game and it shows up under "Shared with me". */
export async function acceptInvite(me, myName, key, inv) {
  await set(ref(db, `studio/${inv.from}/${inv.pid}/members/${me}`), { n: myName, t: Date.now() });
  await set(ref(db, `collabOf/${me}/${key}`), { owner: inv.from, ownerName: inv.fromName, pid: inv.pid, title: inv.title, t: Date.now() });
  await remove(ref(db, `studio/${inv.from}/${inv.pid}/invited/${me}`)).catch(() => {});
  await remove(ref(db, `collabInvites/${me}/${key}`));
}
export const declineInvite = (me, key) => remove(ref(db, `collabInvites/${me}/${key}`));
/** Collaborator: leave a game you were invited to. */
export async function leaveCollab(me, owner, id) {
  await remove(ref(db, `studio/${owner}/${id}/members/${me}`)).catch(() => {});
  await remove(ref(db, `collabOf/${me}/${inviteKey(owner, id)}`));
}
export async function readProject(owner, id) { return (await get(ref(db, `studio/${owner}/${id}`))).val(); }

// ---------------- the Share window (both Studios and the Creator Hub use it) ----------------
/** ctx = { showModal(html), owner, id, me, myName, title(), members() } */
export async function shareDialog(ctx) {
  const own = ctx.owner === ctx.me;
  const invited = own ? ((await get(ref(db, `studio/${ctx.owner}/${ctx.id}/invited`)).catch(() => null))?.val() || {}) : {};
  const members = (typeof ctx.members === "function" ? ctx.members() : null) || ((await get(ref(db, `studio/${ctx.owner}/${ctx.id}/members`)).catch(() => null))?.val() || {});
  ctx.showModal(`<h2 class="st-mh">👥 Team Create</h2>
    <p class="muted" style="font-weight:700">Collaborators see this game in their Creator Hub and can build with you at the same time: everyone sees everyone's changes live. Only the owner can publish.</p>
    ${own ? `<form class="st-invite" id="st-invite"><input name="u" placeholder="Their username" maxlength="20" autocomplete="off" required><button class="btn btn-primary">Invite</button></form>` : ""}
    <h3 style="margin:14px 0 6px">Collaborators</h3>
    <div class="st-members">${Object.entries(members).map(([u, m]) => `<div class="st-member"><b>${esc(m.n || "Player")}</b><span class="muted">can edit</span>${own ? `<button class="st-btn small st-danger" data-rmc="${esc(u)}">Remove</button>` : ""}</div>`).join("") || `<p class="muted" style="font-weight:700">Nobody yet.</p>`}
    ${Object.entries(invited).map(([u, m]) => `<div class="st-member"><b>${esc(m.n || "Player")}</b><span class="muted">invited (waiting)</span><button class="st-btn small" data-rmc="${esc(u)}">Cancel</button></div>`).join("")}</div>
    <div class="st-btns">${own ? "" : `<button class="btn btn-ghost st-danger" data-leave>Leave this game</button>`}<button class="btn btn-ghost" data-close>Done</button></div>`);
  const m = document.getElementById("modal"), f = m.querySelector("#st-invite");
  if (f) f.onsubmit = async e => {
    e.preventDefault();
    try { const who = await inviteCollaborator({ owner: ctx.owner, ownerName: ctx.myName, id: ctx.id, title: ctx.title() }, f.u.value); toast(`Invited ${esc(who.name)}! They'll see it in their Creator Hub.`); shareDialog(ctx); }
    catch (err) { toast(esc(err.message), "err"); }
  };
  m.querySelectorAll("[data-rmc]").forEach(b => (b.onclick = async () => { await removeCollaborator(ctx.owner, ctx.id, b.dataset.rmc); if (typeof ctx.members === "function") delete ctx.members()?.[b.dataset.rmc]; shareDialog(ctx); }));
  const lv = m.querySelector("[data-leave]");
  if (lv) lv.onclick = async () => { if (!confirm("Leave this game? You won't be able to edit it any more.")) return; await leaveCollab(ctx.me, ctx.owner, ctx.id); location.href = "create.html"; };
}

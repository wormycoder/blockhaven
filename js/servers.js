// Private servers (like Roblox's): your own copy of a game's server that only you, your friends (if you allow it)
// and people with the link can join.
//   privateServers/{gameId}/{serverId} = { owner, ownerName, name, friends: true/false, link: true/false, t }
// A game opened with ?ps=serverId in its address uses separate rooms for everything (players, chat, bots...),
// so nobody from the public servers shows up. roomName() adds the server to a room's name.
import { db, ref, get } from "./firebase.js";

const q = new URLSearchParams(location.search);
/** The private server this page was opened in (or null for the normal public servers). */
export const PS = /^[A-Za-z0-9_-]{6,30}$/.test(q.get("ps") || "") ? q.get("ps") : null;
export const roomName = base => (PS && !String(base).includes("__ps_") ? `${base}__ps_${PS}` : base);
/** Adds the private server to a game's address. */
export const withServer = (url, ps) => url + (url.includes("?") ? "&" : "?") + "ps=" + encodeURIComponent(ps);

/** Can this player join? Returns { ok, server, why }. */
export async function canJoinServer(gameId, uid) {
  if (!PS) return { ok: true };
  let s = null;
  try { s = (await get(ref(db, `privateServers/${gameId}/${PS}`))).val(); } catch { return { ok: false, why: "Couldn't check the private server. Check your connection." }; }
  if (!s) return { ok: false, why: "That private server was deleted." };
  if (s.owner === uid || s.link !== false) return { ok: true, server: s };
  if (s.friends) {
    const f = (await get(ref(db, `friends/${uid}/${s.owner}`)).catch(() => null))?.exists();
    if (f) return { ok: true, server: s };
    return { ok: false, why: `Only ${s.ownerName || "the owner"}'s friends can join this private server.` };
  }
  return { ok: false, why: `${s.ownerName || "The owner"}'s private server is closed to other players right now.` };
}

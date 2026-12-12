// 📣 Promote your game: pay Bricks to put your game in the big spot at the top of the home page.
//
// How it works:
//  - There's one spot. It's saved in the database as  promo = { game, by, name, bid, t }.
//  - The first promotion costs at least 5,000 Bricks. After that, to take the spot you have to pay at least 500 more
//    than whoever has it now. It stays until someone does (no time limit). The Bricks are spent, not given back.
//  - 🗓️ The price resets every week: every Monday at midnight (Pacific time), the spot costs 5,000 again, even
//    though the game that's in it stays there until someone takes it. ("This week" = promo.t is after the last reset.)
//  - If the promoted game gets deleted or hidden, the spot is free again (back to 5,000).
//  - Where the Bricks go: nowhere (they disappear), unless the owner turned on "promotions" in 💰 Payouts
//    (economy.js): then they're shared out to the people in the split.
//  - Paying and taking the spot happen in ONE save (a multi-path update), and the database rules check all of it:
//    it's your own game, the bid is high enough, and exactly that many Bricks came out of your wallet.
//    So nobody can take the spot without paying, even from the browser console.
import { db, ref, get, update } from "./firebase.js";
import { promoEntries } from "./economy.js";   // (💰 Payouts: promotions can pay the owners)
import { esc, toast, SITE } from "./ui.js";
const fmtNum = n => Math.floor(+n || 0).toLocaleString("en-US");   // (exact amounts when paying: "5,000", not "5K")

export const PROMO_MIN = 5000, PROMO_STEP = 500;

// 🗓️ The weekly reset. Times are milliseconds since 1 Jan 1970 (a Thursday), UTC.
// WEEK_OFF = the first Monday (5 Jan 1970) at midnight Pacific time = 4 days + 8 hours after that.
// So (t - WEEK_OFF) % WEEK = how long since the last reset, and weekStart(t) = t minus that.
// (It's always 8 hours behind UTC, so in summer (daylight saving) the reset is at 1 AM.)
// database.rules.json does the very same sum with its own clock (now), so the price can't be cheated.
export const WEEK = 7 * 24 * 3600 * 1000, WEEK_OFF = 4 * 24 * 3600 * 1000 + 8 * 3600 * 1000;
export const weekStart = (t = Date.now()) => t - ((t - WEEK_OFF) % WEEK);
/** Is this promotion from this week (bought after the last Monday reset)? */
export const thisWeek = promo => !!promo && +promo.t >= weekStart();
/** The least someone has to pay right now, given the current promotion (and whether its game still exists). */
export const minBid = (promo, gameStillThere) => promo && gameStillThere && thisWeek(promo) ? Math.floor(promo.bid) + PROMO_STEP : PROMO_MIN;
/** "3 days" / "5 hours" / "20 minutes" until the next reset. */
export function untilReset(t = Date.now()) {
  const ms = weekStart(t) + WEEK - t, h = ms / 3600000;
  return h >= 48 ? `${Math.floor(h / 24)} days` : h >= 2 ? `${Math.floor(h)} hours` : `${Math.max(1, Math.ceil(ms / 60000))} minutes`;
}

/**
 * The "Promote your game" window. ctx = { state, showModal, closeModal, openAuth, gameById, myGames }.
 */
export function openPromote(ctx) {
  const { state } = ctx;
  if (!state.user || state.profile?.guest) return ctx.openAuth(state.user ? "upgrade" : "login", "Log in to promote your game.");
  const mine = ctx.myGames();
  const cur = state.promo, curGame = cur && ctx.gameById(cur.game);
  const min = minBid(cur, !!curGame), have = state.profile?.bricks || 0;
  ctx.showModal(`<div class="promo-box">
    <h2>📣 Promote your game</h2>
    <p class="muted">Your game goes in the big spot at the top of the home page, where everyone sees it first. It stays there until someone pays at least ${fmtNum(PROMO_STEP)} ${SITE.currency} more than you.</p>
    <p class="muted">🗓️ Every Monday the price goes back to ${fmtNum(PROMO_MIN)} ${SITE.currency} (next reset in ${untilReset()}). The game in the spot stays there until someone takes it.</p>
    <div class="promo-now">${curGame ? `<span>In the spot now</span><b>${esc(curGame.title)}</b><small>by ${esc(cur.name || "someone")} · paid ${fmtNum(cur.bid)} ${SITE.currency}${thisWeek(cur) ? "" : " last week, so the price has reset"}</small>` : `<span>The spot is free</span><b>Nobody has promoted a game yet</b><small>The first promotion costs ${fmtNum(PROMO_MIN)} ${SITE.currency}.</small>`}</div>
    ${mine.length ? `
      <label class="promo-f"><span>Your game</span><select id="promo-game">${mine.map(g => `<option value="${esc(g.id)}">${esc(g.title)}</option>`).join("")}</select></label>
      <label class="promo-f"><span>You pay</span><input id="promo-bid" type="number" min="${min}" step="100" value="${min}"><small>at least ${fmtNum(min)}</small></label>
      <p class="promo-have">You have ${fmtNum(have)} ${SITE.currency}.${have < min ? ` You need ${fmtNum(min - have)} more.` : ""}</p>
      <div class="promo-btns"><button class="btn btn-ghost" data-promo="cancel">Cancel</button><button class="btn btn-primary" data-promo="pay" ${have < min ? "disabled" : ""}>Promote for ${fmtNum(min)} ${SITE.currency}</button></div>
      <p class="promo-fine">The ${SITE.currency} are spent and don't come back, even when someone else takes the spot.</p>`
    : `<p class="promo-have">You haven't published a game yet. Make one in Studio, publish it, then come back here.</p>
      <div class="promo-btns"><button class="btn btn-ghost" data-promo="cancel">Close</button><a class="btn btn-primary" href="create.html">Open Studio</a></div>`}
  </div>`, true);
  const box = document.querySelector(".promo-box");
  box.querySelector('[data-promo="cancel"]').onclick = () => ctx.closeModal();
  const bidIn = box.querySelector("#promo-bid"), pay = box.querySelector('[data-promo="pay"]');
  if (!bidIn) return;
  bidIn.oninput = () => { const v = Math.floor(+bidIn.value || 0); pay.textContent = `Promote for ${fmtNum(v)} ${SITE.currency}`; pay.disabled = v < min || v > have; };
  pay.onclick = async () => {
    const bid = Math.floor(+bidIn.value || 0), game = box.querySelector("#promo-game").value, uid = state.user.uid;
    pay.disabled = true;
    try {
      // read everything fresh: someone may have bid in the meantime
      const [pSnap, bSnap] = await Promise.all([get(ref(db, "promo")), get(ref(db, `users/${uid}/bricks`))]);
      const now = pSnap.val(), bricks = bSnap.val() || 0, need = minBid(now, !!(now && ctx.gameById(now.game)));
      if (bid < need) { toast(`Someone just promoted their game. It now takes at least ${fmtNum(need)} ${SITE.currency}.`, "err"); state.promo = now; return openPromote(ctx); }
      if (bricks < bid) { pay.disabled = false; return toast(`You need ${fmtNum(bid - bricks)} more ${SITE.currency}.`, "err"); }
      await update(ref(db), {
        [`users/${uid}/bricks`]: bricks - bid,
        promo: { game, by: uid, name: state.profile?.username || "Player", bid, t: Date.now() },
        ...promoEntries(bid, uid, state.profile?.username || "Player"),   // (only if the owner turned that on)
      });
      if (state.profile) state.profile.bricks = bricks - bid;
      ctx.closeModal();
      toast(`📣 Your game is at the top of the home page!`, "gold");
    } catch (e) {
      pay.disabled = false;
      toast(/permission/i.test(e?.message || "") ? "Couldn't promote it. Someone may have just paid more, or database.rules.json needs re-pasting in Firebase." : esc(e?.message || "Couldn't promote it."), "err");
    }
  };
}

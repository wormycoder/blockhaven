// Money rules: Marketplace cut, gamepasses, and collecting earnings.
import { db, ref, get, update, push, onValue, dbProblem } from "./firebase.js";
import { SITE, ICON, esc, fmtNum, toast } from "./ui.js";
import { OFFLINE } from "./offline-flag.js";

export const OWNERS = SITE.owners.map(n => n.toLowerCase());

// ---------- 💰 the money split ----------
// Who gets the Bricks when someone buys something. The owner sets it in the admin panel (💰 Payouts, in
// owner-tools.js); it's saved in the database at config/split, and everyone's game reads it from there:
//   creator  % of the price that goes to whoever made the thing (a Marketplace item, a gamepass, a game where
//            Bricks are spent). For the built-in games the creator is worm.
//   to       { username: % } the people who get the rest (the site's cut). creator + all of these = 100.
//   promo    true = Bricks paid for promoting a game are shared out to `to` too (false = they just disappear)
// For things with no creator (the site's shop, promotions), the people in `to` share ALL of it, in the same
// proportions (so with worm 15 and ilvoeeli 15, each gets half).
// The database rules (earnings) only accept payouts to the people in config/split/to (and the two owners).
export const NAME_RE = /^[a-z0-9_]{3,20}$/;
export const DEFAULT_SPLIT = { creator: Math.round((1 - SITE.marketCut) * 100), to: Object.fromEntries(OWNERS.map(o => [o, Math.round((SITE.marketCut * 100) / OWNERS.length)])), promo: false };
/** A split from the database, checked (anything odd falls back to the default). */
export function cleanSplit(v) {
  if (!v || typeof v !== "object") return DEFAULT_SPLIT;
  const creator = Math.round(+v.creator), to = {};
  for (const [k, n] of Object.entries(v.to || {})) if (NAME_RE.test(k) && +n > 0) to[k] = Math.round(+n * 100) / 100;
  if (!(creator >= 0 && creator <= 100) || !Object.keys(to).length) return DEFAULT_SPLIT;
  return { creator, to, promo: v.promo === true };
}
let SPLIT = DEFAULT_SPLIT;
const splitFns = new Set();
export const getSplit = () => SPLIT;
/** Run fn whenever the split changes (returns a function that stops it). */
export const onSplit = fn => { splitFns.add(fn); return () => splitFns.delete(fn); };
onValue(ref(db, "config/split"), s => { SPLIT = cleanSplit(s.val()); splitFns.forEach(f => f(SPLIT)); }, () => {});

/** How a sale is split: the creator's part, and the cut that's left for the people in `to`. */
export function splitSale(price) {
  const creator = Math.floor((price * SPLIT.creator) / 100);
  return { creator, cut: price - creator };
}

/** Earnings entries that share `amount` between the people in the split, by their % (the last one gets any odd Brick). */
function cutEntries(amount, info) {
  const out = {}, list = Object.entries(SPLIT.to), total = list.reduce((a, [, n]) => a + n, 0) || 1;
  let given = 0;
  list.forEach(([name, n], i) => {
    const amt = i === list.length - 1 ? amount - given : Math.floor((amount * n) / total);
    given += amt;
    if (amt > 0) out[`earnings/@${name}/${push(ref(db, `earnings/@${name}`)).key}`] = { ...info, amount: amt };
  });
  return out;
}
/** Bricks paid to promote a game (promote.js): shared out if the owner turned that on, otherwise nothing. */
export const promoEntries = (bid, uid, name) => (SPLIT.promo ? cutEntries(bid, { promo: true, from: uid, name, t: Date.now() }) : {});

// ---------- discounts ----------
// An owner (SITE.discounters) can put an item on discount: disc = percent off (1-100), discEnd = when it ends (optional).
/** The discount on an item right now (0 if none, or if it ran out). */
export function discountOf(item, now = Date.now()) {
  const d = Number(item?.disc) || 0;
  if (d <= 0 || (item.discEnd && now >= item.discEnd)) return 0;
  return Math.min(100, Math.max(0, Math.round(d)));
}
/** What a buyer pays right now. */
export function salePrice(item, now = Date.now()) {
  const price = item?.price || 0, d = discountOf(item, now);
  return d ? Math.round((price * (100 - d)) / 100) : price;
}

/**
 * Market purchase: creator gets their share, the people in the split get the cut. Returns update paths.
 * With a discount the buyer pays less, but the creator still gets their share of the FULL price.
 * The cut comes out of what the buyer actually paid, so the people in the split take the hit
 * (if the discount is bigger than their cut, the site tops up the creator with new Bricks).
 */
export function saleEntries(item, itemId, buyerUid, buyerName) {
  const price = item.price || 0, paid = salePrice(item), now = Date.now(), out = {};
  if (price <= 0) return out;
  const { creator } = splitSale(price);
  const toCreator = item.creator !== buyerUid ? creator : 0;
  if (toCreator > 0) {
    out[`earnings/${item.creator}/${push(ref(db, `earnings/${item.creator}`)).key}`] = { amount: toCreator, item: itemId, from: buyerUid, name: buyerName, t: now };
  }
  // the people in the split share whatever is left of the payment (the whole cut when there's no discount)
  const left = paid < price ? Math.max(0, paid - creator) : price - creator;
  Object.assign(out, cutEntries(left, { item: itemId, from: buyerUid, name: buyerName, t: now }));
  return out;
}

// Built-in games (the .html files in games/) are made by worm, so worm is their creator.
export const BUILTIN_CREATOR = "worm";
/**
 * Where Bricks spent in a game go: the game's creator gets their share (worm for built-in games), and the
 * people in the split get the rest. Built-in game creators are paid in earnings/@worm, player-made game creators
 * in earnings/{their uid}.
 */
function gameEntries(game, amount, info, payerUid) {
  const out = {}, { creator, cut } = splitSale(amount);
  const to = game?.ugc && game.creatorUid ? game.creatorUid : "@" + BUILTIN_CREATOR;
  if (creator > 0 && to !== payerUid) out[`earnings/${to}/${push(ref(db, `earnings/${to}`)).key}`] = { ...info, amount: creator };
  Object.assign(out, cutEntries(cut, info));
  return out;
}

/**
 * Spend Bricks on something inside a built-in game (like opening 50 eggs). Takes them from the player
 * and pays the creator and the people in the split (💰 Payouts), all in one database write. Resolves to the new balance.
 */
export async function spendBricks(user, profile, game, amount, what) {
  amount = Math.floor(amount);
  if (!user) throw new Error("Log in first.");
  if (!(amount > 0)) throw new Error("Nothing to pay.");
  const bricks = (await get(ref(db, `users/${user.uid}/bricks`))).val() || 0;
  if (bricks < amount) throw new Error(`You need ${fmtNum(amount - bricks)} more ${SITE.currency}.`);
  const info = { spend: `${game?.id || "game"}/${String(what || "buy").slice(0, 40)}`, game: game?.id || "", from: user.uid, name: profile?.username || "Player", t: Date.now() };
  const upd = { [`users/${user.uid}/bricks`]: bricks - amount, ...gameEntries(game, amount, info, user.uid) };
  try { await update(ref(db), upd); }
  catch (e) { dbProblem(e); throw new Error("Couldn't spend the Bricks. Try again (and make sure database.rules.json is up to date)."); }
  if (profile) profile.bricks = bricks - amount;
  return bricks - amount;
}

// (offline mode: every gamepass is unlocked, since there is no shop or other players to pay)
export const ownsPass = (profile, gameId, passId) => OFFLINE || !!profile?.passes?.[gameId]?.[passId];

/** Buy a gamepass. The game's creator gets their share (worm for built-in games), the people in the split the rest. */
export async function buyPass(user, profile, game, pass) {
  if (!user) throw new Error("Log in first.");
  if (ownsPass(profile, game.id, pass.id)) throw new Error("You already own this pass.");
  const bricks = (await get(ref(db, `users/${user.uid}/bricks`))).val() || 0;
  if (bricks < pass.price) throw new Error(`You need ${fmtNum(pass.price - bricks)} more ${SITE.currency}.`);
  const info = { pass: `${game.id}/${pass.id}`, game: game.id, pid: pass.id, from: user.uid, name: profile.username, t: Date.now() };
  // the creator gets their share (worm for built-in games), the people in the split the rest. The site's own shop
  // (_shop) has no creator, so they share all of it.
  const money = game.id === "_shop" ? cutEntries(pass.price, info) : gameEntries(game, pass.price, info, user.uid);
  const upd = {
    [`users/${user.uid}/bricks`]: bricks - pass.price,
    [`users/${user.uid}/passes/${game.id}/${pass.id}`]: true,
    ...money,
  };
  try { await update(ref(db), upd); }
  catch (e) { dbProblem(e); throw new Error("Purchase failed. Try again."); }
  toast(game.id === "_shop" ? `${ICON.brick} You got ${esc(pass.name)}!` : `${ICON.brick} You got the ${esc(pass.name)} pass!`, "gold");
}

// ---------- collecting earnings ----------
// Buyers can't add Bricks to someone else's account directly, so sales wait in earnings/{uid}
// (and earnings/@{owner name} for the owners) until that person's browser collects them.
let paths = [], unsubs = [], busy = false, again = false, me = null;

export function watchEarnings(user, profile) {
  unsubs.forEach(u => u()); unsubs = []; paths = []; me = user;
  if (!user) return;
  paths.push(`earnings/${user.uid}`);
  // anyone can be in the money split, so every account also collects earnings/@{the name they signed up with}
  // (the rules only let you read your own; it's usually empty)
  const name = String(String(user.email || "").split("@")[0] || profile?.handle || profile?.username || "").toLowerCase();   // (sign-up name: renaming doesn't change it)
  if (!user.isAnonymous && NAME_RE.test(name)) paths.push(`earnings/@${name}`);
  paths.forEach(p => unsubs.push(onValue(ref(db, p), s => { if (s.exists()) collect(); }, dbProblem)));
}

async function collect() {
  if (busy) { again = true; return; }
  busy = true;
  try {
    do {
      again = false;
      const snaps = await Promise.all(paths.map(p => get(ref(db, p))));
      const upd = {};
      let sum = 0, sales = 0, passes = 0, promos = 0;
      snaps.forEach((s, i) => {
        const v = s.val() || {};
        for (const [k, e] of Object.entries(v)) {
          sum += Number(e.amount) || 0;
          e.pass ? passes++ : e.promo ? promos++ : sales++;
          upd[`${paths[i]}/${k}`] = null;
        }
      });
      if (!Object.keys(upd).length) break;
      const bricks = (await get(ref(db, `users/${me.uid}/bricks`))).val() || 0;
      upd[`users/${me.uid}/bricks`] = bricks + sum;
      await update(ref(db), upd);
      if (sum > 0) {
        const what = [sales && `${sales} sale${sales === 1 ? "" : "s"}`, passes && `${passes} gamepass${passes === 1 ? "" : "es"}`, promos && `${promos} promotion${promos === 1 ? "" : "s"}`].filter(Boolean).join(" + ");
        toast(`${ICON.brick} +${fmtNum(sum)} ${SITE.currency} from ${what}`, "gold");
      }
    } while (again);
  } catch (e) { dbProblem(e); }
  busy = false;
}

// 🎰 Brick Casino house games: Blackjack, Roulette, Slots and Crash (Coinflip, against players, is in casino.html).
//
// "House" games are you against the casino. Every game works the same way with your Bricks:
//   1. pay(bet): the bet comes off your Bricks FIRST, with increment(-bet). The database refuses to let Bricks go
//      below 0 (database.rules.json, users/$uid/bricks), so you can never bet Bricks you don't have.
//   2. The game plays out.
//   3. give(winnings): what you won (including your bet back) is added with increment(+n).
// increment() adds or takes away on the server itself, so it's correct even if your Bricks change at the same time.
//
// Randomness: crypto.getRandomValues (the browser's best random numbers) — except Slots, where each spin is decided
// by the SERVER's clock (like Coinflip), because Slots has a shared jackpot that real players' Bricks pay into.
import { db, ref, get, set, update, push, onValue, query, orderByChild, limitToLast, increment, serverTimestamp } from "./firebase.js";
import { esc, toast, fmtNum } from "./ui.js";

let uid = null, myName = "Player", bricks = 0, onWin = () => {};
const listeners = new Set();
/** Called once by casino.html when you're logged in. onWin(amount) gets every win (for the Biggest wins board). */
export function initHouse(o) {
  uid = o.uid; myName = o.name || "Player"; onWin = o.onWin || onWin;
  onValue(ref(db, `users/${uid}/bricks`), s => { bricks = +s.val() || 0; listeners.forEach(f => f(bricks)); }, () => {});
}
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;   // 0 ≤ n < 1
async function pay(bet) {
  bet = Math.floor(bet);
  if (!(bet >= 1)) throw new Error("Bet at least 1 Brick.");
  if (bet > bricks) throw new Error(`You only have ${fmtNum(bricks)} Bricks.`);
  await set(ref(db, `users/${uid}/bricks`), increment(-bet));
  return bet;
}
async function give(n) {
  n = Math.floor(n);
  if (n > 0) { await set(ref(db, `users/${uid}/bricks`), increment(n)); onWin(n); }
}
// read-then-write steps can lose a race with another player; the database refuses, so we just try again
async function retry(fn, n = 4) { for (let i = 0; ; i++) { try { return await fn(); } catch (e) { if (i >= n - 1 || !/permission/i.test(e.message || "")) throw e; } } }
const oops = e => toast(esc(e?.message || "That didn't work"), "err");

// a bet box with quick buttons (½, ×2, max). Any whole number works.
function betBox(id, def = 10) {
  return `<div class="cs-bet"><span>🧱</span><input id="${id}" type="number" min="1" step="1" value="${def}" inputmode="numeric" aria-label="Bet"></div>
    <div class="cs-quick" data-for="${id}"><button data-bq="10">10</button><button data-bq="50">50</button><button data-bq="100">100</button><button data-bq="half">½</button><button data-bq="dbl">×2</button><button data-bq="max">Max</button></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-bq]"); if (!b) return;
  const inp = document.getElementById(b.parentElement.dataset.for); if (!inp) return;
  const v = Math.max(1, Math.floor(+inp.value || 1)), q = b.dataset.bq;
  inp.value = q === "half" ? Math.max(1, Math.floor(v / 2)) : q === "dbl" ? v * 2 : q === "max" ? Math.max(1, bricks) : q;
});
const betOf = id => Math.floor(+document.getElementById(id).value || 0);

// ====================================================================== 🃏 BLACKJACK
// Get closer to 21 than the dealer without going over. Blackjack (an ace + a 10-card) pays 3 to 2.
// The dealer draws to 16 and stands on every 17. You can Double (one more card, twice the bet) and Split pairs.
const SUITS = ["♠", "♥", "♦", "♣"], RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const cardVal = c => (c.r === "A" ? 11 : ["J", "Q", "K"].includes(c.r) ? 10 : +c.r);
function total(cards) {
  let t = 0, aces = 0;
  for (const c of cards) { t += cardVal(c); if (c.r === "A") aces++; }
  while (t > 21 && aces) { t -= 10; aces--; }   // an ace counts 1 instead of 11 if 11 would bust you
  return { t, soft: aces > 0 };
}
const isBJ = cards => cards.length === 2 && total(cards).t === 21;
const cardHTML = (c, hidden) => hidden ? `<div class="pc back"></div>` : `<div class="pc ${c.s === "♥" || c.s === "♦" ? "rd" : ""}"><b>${c.r}</b><span class="su">${c.s}</span><span class="bg">${c.s}</span></div>`;

export function mountBlackjack(el) {
  let shoe = [], hands = [], dealer = [], act = 0, phase = "bet", msg = "Place your bet and press Deal.";
  const newShoe = () => { shoe = []; for (let d = 0; d < 6; d++) for (const s of SUITS) for (const r of RANKS) shoe.push({ r, s }); for (let i = shoe.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [shoe[i], shoe[j]] = [shoe[j], shoe[i]]; } };
  const draw = () => { if (shoe.length < 60) newShoe(); return shoe.pop(); };
  el.innerHTML = `<div class="hg-grid"><div class="cs-card"><h2>🃏 Blackjack</h2>${betBox("bj-bet")}
      <button class="btn btn-green btn-block" id="bj-deal">Deal</button>
      <p class="cs-warn">Get closer to 21 than the dealer without going over. Picture cards are 10, aces are 1 or 11. <b>Blackjack pays 3:2</b>, a win pays 1:1, a tie gives your bet back. The dealer stands on 17.</p></div>
    <div class="cs-card felt"><div class="bj-row"><small>Dealer</small><div class="bj-cards" id="bj-dealer"></div><b id="bj-dt"></b></div>
      <div id="bj-hands"></div><div class="bj-msg" id="bj-msg"></div>
      <div class="bj-acts" id="bj-acts"><button class="btn" data-bj="hit">Hit</button><button class="btn" data-bj="stand">Stand</button><button class="btn" data-bj="double">Double</button><button class="btn" data-bj="split">Split</button></div></div></div>`;
  const $ = s => el.querySelector(s);
  function render() {
    const hide = phase === "play";
    $("#bj-dealer").innerHTML = dealer.map((c, i) => cardHTML(c, hide && i === 1)).join("");
    $("#bj-dt").textContent = dealer.length ? (hide ? cardVal(dealer[0]) : total(dealer).t) : "";
    $("#bj-hands").innerHTML = hands.map((h, i) => `<div class="bj-row ${phase === "play" && i === act ? "on" : ""}"><small>${hands.length > 1 ? `Hand ${i + 1}` : "You"} · 🧱 ${fmtNum(h.bet)}</small>
      <div class="bj-cards">${h.cards.map(c => cardHTML(c)).join("")}</div><b>${total(h.cards).t}${h.res ? ` · ${h.res}` : ""}</b></div>`).join("");
    $("#bj-msg").textContent = msg;
    const h = hands[act], can = phase === "play" && h;
    el.querySelectorAll("[data-bj]").forEach(b => (b.disabled = !can));
    if (can) {
      $('[data-bj="double"]').disabled = h.cards.length !== 2 || bricks < h.bet;
      $('[data-bj="split"]').disabled = !(h.cards.length === 2 && cardVal(h.cards[0]) === cardVal(h.cards[1]) && hands.length < 4 && bricks >= h.bet);
    }
    $("#bj-deal").disabled = phase === "play";
  }
  async function deal() {
    try {
      const bet = await pay(betOf("bj-bet"));
      hands = [{ cards: [draw(), draw()], bet }]; dealer = [draw(), draw()]; act = 0; phase = "play"; msg = "Hit or stand?";
      // naturals: if you or the dealer has blackjack, the round is over straight away
      if (isBJ(hands[0].cards) || isBJ(dealer)) return finish();
      render();
    } catch (e) { oops(e); }
  }
  async function next() {
    while (act < hands.length && hands[act].done) act++;
    if (act >= hands.length) return finish();
    render();
  }
  async function action(a) {
    const h = hands[act]; if (!h || phase !== "play") return;
    try {
      if (a === "hit") { h.cards.push(draw()); if (total(h.cards).t >= 21) h.done = true; }
      if (a === "stand") h.done = true;
      if (a === "double") { await pay(h.bet); h.bet *= 2; h.cards.push(draw()); h.done = true; }
      if (a === "split") {
        await pay(h.bet);
        const b = { cards: [h.cards.pop(), draw()], bet: h.bet, split: true };
        h.cards.push(draw()); h.split = true;
        hands.splice(act + 1, 0, b);
        if (h.cards[0].r === "A") { h.done = true; b.done = true; }   // split aces get one card each
      }
      next();
    } catch (e) { oops(e); }
  }
  async function finish() {
    phase = "done";
    const allBust = hands.every(h => total(h.cards).t > 21);
    const natural = hands.length === 1 && isBJ(hands[0].cards) && !hands[0].split;
    // the dealer draws to 16 and stands on 17 (only if one of your hands is still in the game)
    if (!allBust && !natural) while (total(dealer).t < 17) dealer.push(draw());
    const d = total(dealer).t, dBJ = isBJ(dealer);
    let back = 0;
    for (const h of hands) {
      const p = total(h.cards).t, bj = isBJ(h.cards) && !h.split;
      if (p > 21) h.res = "Bust";
      else if (bj && !dBJ) { h.res = "Blackjack!"; back += h.bet * 2.5; }
      else if (dBJ && !bj) h.res = "Dealer blackjack";
      else if (bj && dBJ) { h.res = "Push"; back += h.bet; }
      else if (d > 21 || p > d) { h.res = "Win"; back += h.bet * 2; }
      else if (p === d) { h.res = "Push"; back += h.bet; }
      else h.res = "Lose";
    }
    const staked = hands.reduce((n, h) => n + h.bet, 0);
    msg = back > staked ? `You win ${fmtNum(Math.floor(back - staked))} Bricks! 🎉` : back === staked ? "Push: your bet is back." : `You lose ${fmtNum(staked - Math.floor(back))} Bricks.`;
    render();
    try { await give(back); } catch (e) { oops(e); }
  }
  $("#bj-deal").onclick = deal;
  el.querySelectorAll("[data-bj]").forEach(b => (b.onclick = () => action(b.dataset.bj)));
  render();
}

// ====================================================================== 🎡 ROULETTE (European: one zero)
// Put chips on numbers or groups, then spin. A single number pays 35:1, dozens and columns 2:1, red/black,
// odd/even and low/high 1:1. The 0 is green, so every outside bet loses when it comes up (that's the house edge).
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorOf = n => (n === 0 ? "green" : REDS.has(n) ? "red" : "black");
/** Does bet `k` win on number n? Returns what it pays back per chip (0 = loses). */
function rouletteReturn(k, n) {
  if (k.startsWith("n")) return +k.slice(1) === n ? 36 : 0;
  if (n === 0) return 0;
  const tests = { red: REDS.has(n), black: !REDS.has(n), odd: n % 2 === 1, even: n % 2 === 0, low: n <= 18, high: n >= 19,
    d1: n <= 12, d2: n > 12 && n <= 24, d3: n > 24, c1: n % 3 === 1, c2: n % 3 === 2, c3: n % 3 === 0 };
  return tests[k] ? (k[0] === "d" || k[0] === "c" ? 3 : 2) : 0;
}
function wheelSVG() {
  const n = WHEEL.length, R = 140, a = 360 / n;
  let s = "";
  WHEEL.forEach((num, i) => {
    const a0 = (i * a - a / 2 - 90) * Math.PI / 180, a1 = (i * a + a / 2 - 90) * Math.PI / 180;
    const col = { green: "#16a34a", red: "#dc2626", black: "#111827" }[colorOf(num)];
    s += `<path d="M150 150 L${150 + R * Math.cos(a0)} ${150 + R * Math.sin(a0)} A${R} ${R} 0 0 1 ${150 + R * Math.cos(a1)} ${150 + R * Math.sin(a1)} Z" fill="${col}" stroke="#d4a64a" stroke-width="1"/>`;
    s += `<text x="150" y="${150 - R + 18}" transform="rotate(${i * a} 150 150)" text-anchor="middle" font-size="12" font-weight="900" fill="#fff" font-family="system-ui">${num}</text>`;
  });
  return `<svg viewBox="0 0 300 300" class="rl-wheel"><circle cx="150" cy="150" r="148" fill="#7c4a1e"/><g id="rl-spin">${s}<circle cx="150" cy="150" r="88" fill="#3f2a13" stroke="#d4a64a" stroke-width="3"/><circle cx="150" cy="150" r="22" fill="#d4a64a"/></g>
    <path d="M150 4 L142 -10 L158 -10Z" transform="translate(0 14)" fill="#facc15" stroke="#111827" stroke-width="2"/></svg>`;
}
export function mountRoulette(el) {
  let chip = 10, bets = {}, last = {}, rot = 0, spinning = false, history = [];
  const cell = (k, label, cls = "") => `<button class="rl-c ${cls}" data-rl="${k}">${label}<span class="chip-on" data-chip="${k}"></span></button>`;
  let board = cell("n0", "0", "green zero");
  for (let row = 0; row < 3; row++) for (let col = 0; col < 12; col++) { const n = col * 3 + 3 - row; board += cell("n" + n, n, colorOf(n)).replace('class="rl-c', `style="grid-row:${row + 1};grid-column:${col + 2}" class="rl-c`); }
  for (let row = 0; row < 3; row++) board += cell("c" + (3 - row), "2:1", "out").replace('class="rl-c', `style="grid-row:${row + 1};grid-column:14" class="rl-c`);
  el.innerHTML = `<div class="hg-grid"><div class="cs-card"><h2>🎡 Roulette</h2>
      <div class="rl-wheelbox">${wheelSVG()}<div class="rl-result" id="rl-res"></div></div>
      <div class="rl-hist" id="rl-hist"></div></div>
    <div class="cs-card felt">
      <div class="rl-board">${board}</div>
      <div class="rl-out">${cell("d1", "1st 12", "out")}${cell("d2", "2nd 12", "out")}${cell("d3", "3rd 12", "out")}</div>
      <div class="rl-out six">${cell("low", "1–18", "out")}${cell("even", "Even", "out")}${cell("red", "Red", "red out")}${cell("black", "Black", "black out")}${cell("odd", "Odd", "out")}${cell("high", "19–36", "out")}</div>
      <div class="rl-chips"><span>Chip</span>${[1, 5, 10, 25, 100, 500].map(v => `<button class="rl-chip ${v === chip ? "on" : ""}" data-chipv="${v}">${v}</button>`).join("")}<input id="rl-custom" type="number" min="1" step="1" placeholder="Any" title="Any chip size"></div>
      <div class="bj-acts"><button class="btn btn-green" id="rl-spin-btn">Spin</button><button class="btn" id="rl-clear">Clear</button><button class="btn" id="rl-redo">Repeat last</button><button class="btn" id="rl-x2">×2</button><b id="rl-total" style="margin-left:auto"></b></div>
      <p class="cs-warn">Click a spot to put a chip on it (right-click takes one off). One number pays 35:1, a dozen or column (2:1) pays 2:1, red/black, odd/even and 1–18/19–36 pay 1:1.</p></div></div>`;
  const $ = s => el.querySelector(s);
  const draw = () => {
    el.querySelectorAll("[data-chip]").forEach(i => { const v = bets[i.dataset.chip]; i.textContent = v ? fmtNum(v) : ""; i.hidden = !v; });
    const tot = Object.values(bets).reduce((a, b) => a + b, 0);
    $("#rl-total").textContent = tot ? `Total bet: 🧱 ${fmtNum(tot)}` : "";
    $("#rl-hist").innerHTML = history.map(n => `<span class="rl-num ${colorOf(n)}">${n}</span>`).join("");
  };
  el.querySelectorAll("[data-rl]").forEach(b => {
    b.onclick = () => { if (spinning) return; bets[b.dataset.rl] = (bets[b.dataset.rl] || 0) + chip; draw(); };
    b.oncontextmenu = e => { e.preventDefault(); if (spinning) return; const k = b.dataset.rl; bets[k] = Math.max(0, (bets[k] || 0) - chip); if (!bets[k]) delete bets[k]; draw(); };
  });
  el.querySelectorAll("[data-chipv]").forEach(b => (b.onclick = () => { chip = +b.dataset.chipv; $("#rl-custom").value = ""; el.querySelectorAll("[data-chipv]").forEach(x => x.classList.toggle("on", x === b)); }));
  $("#rl-custom").oninput = () => { const v = Math.floor(+$("#rl-custom").value); if (v >= 1) { chip = v; el.querySelectorAll("[data-chipv]").forEach(x => x.classList.remove("on")); } };
  $("#rl-clear").onclick = () => { if (!spinning) { bets = {}; draw(); } };
  $("#rl-redo").onclick = () => { if (!spinning) { bets = { ...last }; draw(); } };
  $("#rl-x2").onclick = () => { if (!spinning) { for (const k in bets) bets[k] *= 2; draw(); } };
  $("#rl-spin-btn").onclick = async () => {
    if (spinning) return;
    const tot = Object.values(bets).reduce((a, b) => a + b, 0);
    if (!tot) return toast("Put some chips on the table first.", "err");
    try { await pay(tot); } catch (e) { return oops(e); }
    spinning = true; last = { ...bets }; $("#rl-res").textContent = "";
    const n = WHEEL[Math.floor(rnd() * WHEEL.length)], idx = WHEEL.indexOf(n);
    // spin the wheel forward 5+ turns so the winning pocket stops under the pointer at the top
    const want = -(idx * 360 / WHEEL.length), now = ((rot % 360) + 360) % 360;
    rot += 360 * 5 + ((want - now + 720) % 360);
    const g = $("#rl-spin");
    g.style.transition = "transform 4.5s cubic-bezier(.12,.6,.15,1)"; g.style.transform = `rotate(${rot}deg)`; g.style.transformOrigin = "150px 150px";
    setTimeout(async () => {
      let back = 0;
      for (const [k, v] of Object.entries(bets)) back += v * rouletteReturn(k, n);
      history = [n, ...history].slice(0, 14);
      const r = $("#rl-res");
      r.innerHTML = `<span class="rl-num ${colorOf(n)}">${n}</span>${back > tot ? `You win ${fmtNum(back - tot)}! 🎉` : back ? `Back: ${fmtNum(back)}` : "No win"}`;
      bets = {}; spinning = false; draw();
      try { await give(back); } catch (e) { oops(e); }
    }, 4600);
  };
  draw();
}

// ====================================================================== 🎰 SLOTS (with a shared jackpot)
// Three in a row pays (× your bet): 🍒 5 · 🍋 8 · 🍉 12 · 🔔 20 · 💎 40 · 👑 80 · 🧱 150. Two 🍒 pay 2×, one 🍒 gives half back.
// 10% of every bet goes into the JACKPOT that every player shares. 💰💰💰 wins all of it (bets of 10+ only).
// Each spin is decided by the server's clock: the time your spin reaches the database picks the symbols,
// and a time ending in 077 out of every 500 milliseconds is the jackpot. The rules check that before paying it.
const SYMS = [["🍒", 26, 5], ["🍋", 22, 8], ["🍉", 18, 12], ["🔔", 14, 20], ["💎", 9, 40], ["👑", 6, 80], ["🧱", 5, 150]];
const SYM_W = SYMS.reduce((a, s) => a + s[1], 0), JP_EVERY = 500, JP_HIT = 77;
// a tiny random-number maker that always gives the same numbers for the same starting value (the server time)
function seeded(n) { let a = n >>> 0 ^ 0x9e3779b9; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function pickSym(r) { let x = r * SYM_W; for (const s of SYMS) { if ((x -= s[1]) < 0) return s[0]; } return SYMS[0][0]; }
function slotPays(reels, bet) {
  if (reels[0] === reels[1] && reels[1] === reels[2]) { const s = SYMS.find(s => s[0] === reels[0]); if (s) return bet * s[2]; }
  const cherries = reels.filter(r => r === "🍒").length;
  return cherries === 2 ? bet * 2 : cherries === 1 ? Math.floor(bet / 2) : 0;
}
export function mountSlots(el) {
  let pot = 0, lastJP = null, spinning = false;
  el.innerHTML = `<div class="hg-grid"><div class="cs-card"><h2>🎰 Slots</h2>${betBox("sl-bet")}
      <button class="btn btn-green btn-block" id="sl-spin" style="font-size:17px;padding:12px">Spin</button>
      <div class="sl-pay">${SYMS.map(s => `<div class="pr"><span>${s[0]}${s[0]}${s[0]}</span><b>×${s[2]}</b></div>`).join("")}<div class="pr"><span>🍒🍒</span><b>×2</b></div><div class="pr"><span>🍒</span><b>½ back</b></div></div>
      <p class="cs-warn">10% of every spin goes into the jackpot, shared by everyone. Spin with 10+ Bricks for a chance at 💰💰💰 and win the whole thing.</p></div>
    <div class="cs-card felt sl-machine"><div class="sl-jp"><small>JACKPOT</small><b id="sl-pot">🧱 0</b><div class="lw" id="sl-last"></div></div>
      <div class="sl-reels"><div class="sl-reel"><div></div></div><div class="sl-reel"><div></div></div><div class="sl-reel"><div></div></div></div>
      <div class="bj-msg" id="sl-msg">Good luck!</div></div></div>`;
  const $ = s => el.querySelector(s), reels = [...el.querySelectorAll(".sl-reel > div")];
  const H = 96;   // height of one symbol on a reel (px)
  reels.forEach(r => (r.innerHTML = `<div class="sy">🍒</div>`));
  onValue(ref(db, "casino/jackpot"), s => {
    const j = s.val() || {}; pot = +j.pot || 0; lastJP = j.last || null;
    $("#sl-pot").textContent = `🧱 ${fmtNum(pot)}`;
    $("#sl-last").textContent = lastJP ? `Last won by ${lastJP.name}: ${fmtNum(lastJP.amt)}` : "";
  }, () => {});
  $("#sl-spin").onclick = async () => {
    if (spinning) return;
    const bet = betOf("sl-bet");
    if (!(bet >= 1)) return toast("Bet at least 1 Brick.", "err");
    spinning = true; $("#sl-spin").disabled = true; $("#sl-msg").textContent = "";
    let t;
    try {
      // pay the bet, add 10% to the jackpot and let the server stamp the time — all in one write
      // (if someone else's spin changes the jackpot between our read and our write, the database says no: try again)
      await retry(async () => {
        const b = (await get(ref(db, `users/${uid}/bricks`))).val() || 0;
        if (b < bet) throw new Error(`You only have ${fmtNum(b)} Bricks.`);
        const p = (await get(ref(db, "casino/jackpot/pot"))).val() || 0;
        await update(ref(db), { [`casino/spins/${uid}`]: { bet, t: serverTimestamp() }, [`users/${uid}/bricks`]: b - bet, "casino/jackpot/pot": p + Math.floor(bet / 10) });
      });
      t = (await get(ref(db, `casino/spins/${uid}/t`))).val();
    } catch (e) { spinning = false; $("#sl-spin").disabled = false; return oops(/permission/i.test(e.message || "") ? { message: "The casino is busy, try again!" } : e); }
    const jackpot = bet >= 10 && t % JP_EVERY === JP_HIT;
    const R = seeded(t), result = jackpot ? ["💰", "💰", "💰"] : [pickSym(R()), pickSym(R()), pickSym(R())];
    // spin the reels: each one is a strip of random symbols ending on the result; they stop one after another
    reels.forEach((r, i) => {
      const strip = Array.from({ length: 18 + i * 6 }, () => pickSym(rnd()));
      strip.push(result[i]);
      r.style.transition = "none"; r.style.transform = "translateY(0)";
      r.innerHTML = strip.map(s => `<div class="sy">${s}</div>`).join("");
      r.offsetHeight;   // (makes the browser notice the jump back to the top before animating)
      r.style.transition = `transform ${1.1 + i * 0.45}s cubic-bezier(.2,.7,.25,1)`;
      r.style.transform = `translateY(${-(strip.length - 1) * H}px)`;
    });
    setTimeout(async () => {
      spinning = false; $("#sl-spin").disabled = false;
      if (jackpot) {
        try {
          let won = 0;
          await retry(async () => {
            const b = (await get(ref(db, `users/${uid}/bricks`))).val() || 0;
            won = (await get(ref(db, "casino/jackpot/pot"))).val() || 0;
            await update(ref(db), { [`casino/spins/${uid}/claimed`]: true, "casino/jackpot/pot": 0, [`users/${uid}/bricks`]: b + won, "casino/jackpot/last": { name: myName.slice(0, 20), amt: won, t: serverTimestamp() } });
          }, 6);
          onWin(won);
          $("#sl-msg").innerHTML = `<span class="win">💰 JACKPOT! You won ${fmtNum(won)} Bricks! 💰</span>`;
        } catch (e) { oops(e); }
        return;
      }
      const win = slotPays(result, bet);
      $("#sl-msg").innerHTML = win > bet ? `<span class="win">You win ${fmtNum(win)} Bricks!</span>` : win ? `Half back: ${fmtNum(win)}` : "No win this time.";
      try { await give(win); } catch (e) { oops(e); }
    }, 1100 + 2 * 450 + 150);
  };
}

// ====================================================================== 🚀 CRASH
// The rocket's multiplier climbs from 1.00× … cash out before it crashes to win your bet × the multiplier.
// Wait too long and it's gone. Where it crashes is random: just under half the rounds reach 2×, about 1 in 10 reach 10×.
export function mountCrash(el) {
  let round = null, history = [];
  el.innerHTML = `<div class="hg-grid"><div class="cs-card"><h2>🚀 Crash</h2>${betBox("cr-bet")}
      <label class="cs-bet" style="margin-bottom:12px"><span style="font-weight:900;color:#a7c4b0;font-size:13px;white-space:nowrap">Auto cash out at</span><input id="cr-auto" type="number" min="1.01" step="0.01" placeholder="off" title="Cash out by itself at this multiplier (leave empty for off)"><span>×</span></label>
      <button class="btn btn-green btn-block" id="cr-go" style="font-size:17px;padding:12px">Launch</button>
      <p class="cs-warn">The multiplier climbs until the rocket crashes. Press <b>Cash out</b> before it does to win your bet × the multiplier. Crash first and you lose your bet.</p></div>
    <div class="cs-card felt cr-box"><canvas id="cr-canvas"></canvas><div class="cr-mult" id="cr-mult">1.00×</div><div class="cr-rocket" id="cr-rocket">🚀</div><div class="rl-hist" id="cr-hist"></div></div></div>`;
  const $ = s => el.querySelector(s), cv = $("#cr-canvas"), g = cv.getContext("2d");
  const mAt = s => Math.exp(0.11 * s);                    // multiplier after s seconds (2× ≈ 6.3 s, 10× ≈ 21 s)
  function drawRound(m, s, crashed) {
    const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== w * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const sMax = Math.max(8, s * 1.15), mMax = Math.max(2, m * 1.2);
    const X = v => 30 + (v / sMax) * (w - 50), Y = v => h - 24 - ((v - 1) / (mMax - 1)) * (h - 50);
    g.strokeStyle = "rgba(255,255,255,.08)"; g.lineWidth = 1;
    for (let k = 1; k <= mMax; k += mMax > 6 ? 2 : 0.5) { g.beginPath(); g.moveTo(30, Y(k)); g.lineTo(w, Y(k)); g.stroke(); }
    g.beginPath(); g.moveTo(X(0), Y(1));
    for (let q = 0; q <= s; q += s / 60 || 1) g.lineTo(X(q), Y(mAt(q)));
    g.lineTo(X(s), Y(m));
    g.strokeStyle = crashed ? "#ef4444" : "#4ade80"; g.lineWidth = 4; g.stroke();
    const rk = $("#cr-rocket"); rk.style.left = X(s) + "px"; rk.style.top = Y(m) + "px"; rk.textContent = crashed ? "💥" : "🚀";
  }
  function tick() {
    if (!round) return;
    const s = (performance.now() - round.start) / 1000, m = Math.min(mAt(s), round.crash);
    $("#cr-mult").textContent = m.toFixed(2) + "×";
    if (round.auto && !round.out && m >= round.auto) cashOut(round.auto);
    if (m >= round.crash) {
      drawRound(round.crash, s, true);
      $("#cr-mult").innerHTML = `<span class="lose">Crashed at ${round.crash.toFixed(2)}×</span>${round.out ? `<small>You cashed out at ${round.out.toFixed(2)}×</small>` : ""}`;
      history = [round.crash, ...history].slice(0, 12);
      $("#cr-hist").innerHTML = history.map(c => `<span class="rl-num ${c >= 2 ? "green" : "red"}">${c.toFixed(2)}×</span>`).join("");
      round = null; $("#cr-go").textContent = "Launch"; $("#cr-go").disabled = false;
      return;
    }
    drawRound(m, s, false);
    requestAnimationFrame(tick);
  }
  async function cashOut(at) {
    if (!round || round.out) return;
    const s = (performance.now() - round.start) / 1000, m = at || Math.min(mAt(s), round.crash);
    if (m >= round.crash) return;
    round.out = m;
    const win = Math.floor(round.bet * m);
    $("#cr-go").disabled = true; $("#cr-go").textContent = `Cashed out: 🧱 ${fmtNum(win)}`;
    toast(`🚀 Cashed out at ${m.toFixed(2)}×: +${fmtNum(win)} Bricks`);
    try { await give(win); } catch (e) { oops(e); }
  }
  $("#cr-go").onclick = async () => {
    if (round) return cashOut();
    let bet;
    try { bet = await pay(betOf("cr-bet")); } catch (e) { return oops(e); }
    // where it crashes: 0.995 / (1 − random), so about 1.5% of rounds crash right away and 2× happens just under half the time.
    // Cashing out at ANY multiplier pays back 99.5% on average (a tiny house edge): fair enough that it doesn't feel rigged, but never a profit, so it can't be farmed.
    const r = rnd(), crash = Math.min(1000, Math.max(1, Math.floor((0.995 / (1 - r)) * 100) / 100));
    const auto = parseFloat($("#cr-auto").value);
    round = { bet, crash, start: performance.now(), out: 0, auto: auto >= 1.01 ? auto : 0 };
    $("#cr-go").textContent = "Cash out";
    requestAnimationFrame(tick);
  };
  drawRound(1, 0, false);
  addEventListener("resize", () => { if (!round) drawRound(1, 0, false); });
}

// ====================================================================== 🪙 COINFLIP VS THE HOUSE (no other player needed)
// A fair 50/50 flip against the casino: win and you get double your bet back.
export async function houseFlip(bet, side) {
  bet = await pay(bet);
  const land = rnd() < 0.5 ? "h" : "t", won = land === side;
  return { land, won, done: () => give(won ? bet * 2 : 0) };
}

// ====================================================================== 👥 GROUP POT (2 to 8 players)
// Everyone puts in the same bet; one player wins the whole pot. The host can start it once 2+ people are in,
// it starts by itself when every seat is full, and after 2 minutes anyone in it can start it (so nobody gets stuck).
// The winner: the server stamps the start time (rollT), and seat number rollT % players wins. The rules check
// that only that seat's player can collect, and only exactly bet × players. (database.rules.json, casino/pots)
const potAt = (p, k) => p.seats?.[k] || p.seats?.[String(k)];
const potWinner = p => potAt(p, p.rollT % p.n);
export function mountPots(el) {
  let pots = {}, shown = new Set(), claiming = new Set(), first = true;
  el.innerHTML = `<div class="hg-grid"><div class="cs-card"><h2>👥 Group Pot</h2>${betBox("gp-bet")}
      <div class="cs-bet" style="margin-bottom:12px"><span style="font-weight:900;color:#a7c4b0;font-size:13px">Players</span>
        <input id="gp-max" type="range" min="2" max="8" value="4" style="flex:1"><b id="gp-maxv" style="min-width:20px;text-align:right">4</b></div>
      <button class="btn btn-green btn-block" id="gp-make" style="font-size:17px;padding:12px">Open a pot</button>
      <p class="cs-warn">Everyone pays the same bet and <b>one player wins it all</b>. It starts when every seat is full, or when the host presses Start (2+ players). More players = bigger pot, smaller chance. The server's clock picks the winner.</p>
      <div class="cs-hist" id="gp-hist"></div></div>
    <div class="cs-card"><h2>🎲 Open pots</h2><div class="cs-list" id="gp-list"><div class="cs-empty">Loading…</div></div></div></div>`;
  const $ = s => el.querySelector(s);
  $("#gp-max").oninput = () => ($("#gp-maxv").textContent = $("#gp-max").value);
  const seatsOf = p => Array.from({ length: p.n }, (_, k) => potAt(p, k)).filter(Boolean);
  const inPot = p => seatsOf(p).some(x => x.uid === uid);
  function draw() {
    const list = Object.entries(pots).map(([id, p]) => ({ id, ...p }));
    const open = list.filter(p => !p.rollT).sort((a, b) => inPot(b) - inPot(a) || b.bet * b.max - a.bet * a.max);
    $("#gp-list").innerHTML = open.map(p => {
      const seats = Array.from({ length: p.max }, (_, k) => potAt(p, k));
      const mine = inPot(p), host = p.host === uid, waitedLong = Date.now() - p.t > 120000;
      const btn = host ? (p.n >= 2 ? `<button class="btn btn-sm btn-green" data-gp-roll="${esc(p.id)}">Start</button>` : `<button class="btn btn-sm" data-gp-cancel="${esc(p.id)}">Cancel</button>`)
        : mine ? (p.n >= 2 && waitedLong ? `<button class="btn btn-sm btn-green" data-gp-roll="${esc(p.id)}">Start</button>` : `<small style="color:#8fb39a;font-weight:800">You're in</small>`)
        : `<button class="btn btn-sm btn-green" data-gp-join="${esc(p.id)}">Join · 🧱 ${fmtNum(p.bet)}</button>`;
      return `<div class="gp-pot ${mine ? "mine" : ""}"><div class="gp-top"><b>${esc(p.hostName)}'s pot</b><span class="amt">🧱 ${fmtNum(p.bet)} each · pot ${fmtNum(p.bet * p.n)}</span>${btn}</div>
        <div class="gp-seats">${seats.map(x => `<span class="${x ? "full" : ""} ${x?.uid === uid ? "me" : ""}">${x ? esc(x.name) : "empty"}</span>`).join("")}</div></div>`;
    }).join("") || `<div class="cs-empty">No open pots. Open one on the left!</div>`;
    const done = list.filter(p => p.rollT).sort((a, b) => b.rollT - a.rollT).slice(0, 8);
    $("#gp-hist").innerHTML = done.length ? `<h2>🏆 Recent pots</h2>` + done.map(p => `<div class="row"><span><b>${esc(potWinner(p)?.name || "?")}</b> beat ${p.n - 1} player${p.n > 2 ? "s" : ""}</span><b>🧱 ${fmtNum(p.bet * p.n)}</b></div>`).join("") : "";
  }
  async function make() {
    const bet = betOf("gp-bet"), max = +$("#gp-max").value;
    if (!(bet >= 1)) return toast("Bet at least 1 Brick.", "err");
    try {
      await retry(async () => {
        const b = (await get(ref(db, `users/${uid}/bricks`))).val() || 0;
        if (b < bet) throw new Error(`You only have ${fmtNum(b)} Bricks.`);
        const id = push(ref(db, "casino/pots")).key;
        await update(ref(db), { [`casino/pots/${id}`]: { host: uid, hostName: myName.slice(0, 20), bet, max, n: 1, t: serverTimestamp(), seats: { 0: { uid, name: myName.slice(0, 20) } } }, [`users/${uid}/bricks`]: b - bet });
      });
      toast(`Pot opened: ${max} seats, ${fmtNum(bet)} Bricks each`);
    } catch (e) { oops(e); }
  }
  async function join(id) {
    try {
      await retry(async () => {
        const p = (await get(ref(db, `casino/pots/${id}`))).val();
        if (!p || p.rollT || p.n >= p.max) throw new Error("That pot is full or already started.");
        const b = (await get(ref(db, `users/${uid}/bricks`))).val() || 0;
        if (b < p.bet) throw new Error(`You need ${fmtNum(p.bet)} Bricks (you have ${fmtNum(b)}).`);
        const up = { [`casino/pots/${id}/seats/${p.n}`]: { uid, name: myName.slice(0, 20) }, [`casino/pots/${id}/n`]: p.n + 1, [`users/${uid}/bricks`]: b - p.bet };
        if (p.n + 1 === p.max) up[`casino/pots/${id}/rollT`] = serverTimestamp();   // last seat: start straight away
        await update(ref(db), up);
      });
    } catch (e) { oops(/permission/i.test(e.message || "") ? { message: "Someone grabbed that seat first. Try again!" } : e); }
  }
  const roll = id => update(ref(db), { [`casino/pots/${id}/rollT`]: serverTimestamp() }).catch(oops);
  async function cancel(id) {
    try { await retry(async () => { const p = pots[id], b = (await get(ref(db, `users/${uid}/bricks`))).val() || 0; await update(ref(db), { [`casino/pots/${id}`]: null, [`users/${uid}/bricks`]: b + p.bet }); }); toast("Pot cancelled, your Bricks are back"); }
    catch { toast("Couldn't cancel (someone may have just joined).", "err"); }
  }
  async function claim(id) {
    const p = pots[id];
    if (!p || p.paid || potWinner(p)?.uid !== uid || claiming.has(id)) return;
    claiming.add(id);
    try { await retry(async () => { const b = (await get(ref(db, `users/${uid}/bricks`))).val() || 0; await update(ref(db), { [`casino/pots/${id}/paid`]: true, [`users/${uid}/bricks`]: b + p.bet * p.n }); }); onWin(p.bet * p.n); }
    catch { claiming.delete(id); }
  }
  // the spinner: everyone's name slides past and stops on the winner
  function showRoll(p) {
    const seats = seatsOf(p), w = p.rollT % p.n, won = seats[w]?.uid === uid;
    const st = document.createElement("div"); st.className = "cs-stage";
    const strip = []; for (let i = 0; i < 40; i++) strip.push(seats[i % seats.length]);
    const L = seats.length, stop = 32 + ((w - (32 % L)) % L + L) % L;   // a spot near the end of the strip that holds the winner
    st.innerHTML = `<div class="box" style="width:min(640px,94vw)"><div style="font-weight:900;font-size:22px;margin-bottom:12px">👥 ${fmtNum(p.bet * p.n)} Bricks · ${p.n} players</div>
      <div class="gp-reel"><div class="gp-strip">${strip.map(x => `<span class="${x.uid === uid ? "me" : ""}">${esc(x.name)}</span>`).join("")}</div><i></i></div>
      <div class="cs-result" id="gp-res"></div></div>`;
    document.body.appendChild(st);
    const s = st.querySelector(".gp-strip"), W = 140;
    requestAnimationFrame(() => requestAnimationFrame(() => { s.style.transform = `translateX(${-(stop * W) + st.querySelector(".gp-reel").clientWidth / 2 - W / 2}px)`; }));
    setTimeout(() => { const r = st.querySelector("#gp-res"); r.className = "cs-result " + (won ? "win" : "lose"); r.textContent = won ? `You won ${fmtNum(p.bet * p.n)} Bricks! 🎉` : `${seats[w].name} wins! You lost ${fmtNum(p.bet)} Bricks.`; }, 4200);
    const close = () => st.remove();
    setTimeout(close, 7500); st.onclick = () => { if (st.querySelector("#gp-res").textContent) close(); };
  }
  el.addEventListener("click", e => {
    const j = e.target.closest("[data-gp-join]"), r = e.target.closest("[data-gp-roll]"), c = e.target.closest("[data-gp-cancel]");
    if (j) join(j.dataset.gpJoin); if (r) roll(r.dataset.gpRoll); if (c) cancel(c.dataset.gpCancel);
  });
  $("#gp-make").onclick = make;
  onValue(query(ref(db, "casino/pots"), orderByChild("t"), limitToLast(60)), s => {
    pots = s.val() || {};
    for (const [id, p] of Object.entries(pots)) {
      if (p.rollT && !shown.has(id)) { shown.add(id); if (!first && inPot(p)) showRoll(p); }
      if (p.rollT && !p.paid && potWinner(p)?.uid === uid) claim(id);   // (also collects wins from while you were away)
      if (p.paid && p.rollT < Date.now() - 660000 && Math.random() < 0.2) update(ref(db), { [`casino/pots/${id}`]: null }).catch(() => {});
    }
    first = false; draw();
  }, () => { $("#gp-list").innerHTML = `<div class="cs-empty">Couldn't load. Re-paste database.rules.json in Firebase.</div>`; });
  setInterval(draw, 15000);   // (so the Start button appears for everyone once a pot is 2 minutes old)
}

// ====================================================================== 📈 CRYPTO EXCHANGE
// Buy made-up coins with Bricks and sell them later, hopefully for more. 1% fee each way.
// The prices aren't stored anywhere: they're a formula of the SERVER's time (a few slow and fast waves plus
// some wiggle), so every player sees exactly the same price at the same moment, and the chart can show any
// time in the past. Your coins are saved in users/{you}/crypto.
const COINS = [
  { id: "BRK", name: "BrickCoin", base: 100, vol: 1, c: "#f59e0b", icon: "🧱" },
  { id: "WRM", name: "WormCoin", base: 2.5, vol: 1.6, c: "#ec4899", icon: "🪱" },
  { id: "NOOB", name: "NoobToken", base: 0.08, vol: 2.4, c: "#22c55e", icon: "😀" },
  { id: "GEM", name: "GemChain", base: 1500, vol: 0.6, c: "#38bdf8", icon: "💎" },
  { id: "ROBO", name: "RoboDollar", base: 1, vol: 0.03, c: "#a78bfa", icon: "🤖" },
];
const FEE = 0.01;
const WAVES = [[300, 0.015], [1800, 0.04], [7200, 0.08], [43200, 0.14], [259200, 0.25]];   // [seconds per wave, how big]
function hash(a, b) { let h = Math.imul(a ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(b + 0x165667b1, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 13; return ((h >>> 0) / 4294967296) * 2 - 1; }
function noise(k, s, step) { const i = Math.floor(s / step), f = s / step - i, u = f * f * (3 - 2 * f); return hash(k, i) * (1 - u) + hash(k, i + 1) * u; }
/** The price of a coin at a time (milliseconds since 1970, server clock). */
export function coinPrice(coin, ms) {
  const s = ms / 1000, k = coin.id.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) | 0;
  let lp = 0;
  WAVES.forEach(([T, A], i) => { lp += A * Math.sin((2 * Math.PI * s) / T + ((k >>> (i * 3)) % 628) / 100); });
  lp += 0.004 * noise(k, s, 4) + 0.012 * noise(k + 1, s, 30) + 0.03 * noise(k + 2, s, 600);
  return coin.base * Math.exp(lp * coin.vol);
}
const fmtP = p => (p >= 1000 ? p.toFixed(0) : p >= 10 ? p.toFixed(2) : p >= 1 ? p.toFixed(3) : p.toPrecision(3));
const fmtQ = q => (q >= 1000 ? q.toFixed(0) : q >= 1 ? q.toFixed(3) : q.toPrecision(3));
export function mountCrypto(el) {
  let clockOff = 0, sel = COINS[0], range = 3600, wallet = {}, mode = "buy";
  const now = () => Date.now() + clockOff;
  onValue(ref(db, ".info/serverTimeOffset"), s => (clockOff = +s.val() || 0), () => {});
  const RANGES = [[600, "10m"], [3600, "1h"], [86400, "1d"], [604800, "1w"]];
  el.innerHTML = `<div class="hg-grid"><div class="cs-card"><h2>📈 Crypto Exchange</h2>
      <div class="cx-coins" id="cx-coins"></div>
      <div class="cx-wallet"><h3>Your wallet <span id="cx-total"></span></h3><div id="cx-wallet"></div></div>
      <p class="cs-warn">Prices move all the time and are the same for every player. Buy low, sell high! There's a 1% fee when you buy and when you sell. Coins aren't real money (neither are Bricks).</p></div>
    <div class="cs-card cx-main"><div class="cx-head"><div><b id="cx-name"></b><small id="cx-sym"></small></div><div class="cx-price"><b id="cx-price"></b><span id="cx-chg"></span></div></div>
      <div class="cx-ranges">${RANGES.map(([s, l]) => `<button data-cxr="${s}" class="${s === range ? "on" : ""}">${l}</button>`).join("")}</div>
      <div class="cx-chart"><canvas id="cx-canvas"></canvas></div>
      <div class="cx-trade"><div class="cx-mode"><button data-cxm="buy" class="on">Buy</button><button data-cxm="sell">Sell</button></div>
        <div class="cs-bet"><span id="cx-unit">🧱</span><input id="cx-amt" type="number" min="0" step="any" value="10" inputmode="decimal"><button class="btn btn-sm" id="cx-max">Max</button></div>
        <div class="cx-preview" id="cx-prev"></div>
        <button class="btn btn-green btn-block" id="cx-go" style="font-size:17px;padding:12px">Buy</button></div></div></div>`;
  const $ = q => el.querySelector(q), cv = $("#cx-canvas"), g = cv.getContext("2d");
  onValue(ref(db, `users/${uid}/crypto`), s => { wallet = s.val() || {}; drawSide(); }, () => {});
  function drawSide() {
    const t = now();
    $("#cx-coins").innerHTML = COINS.map(c => {
      const p = coinPrice(c, t), p0 = coinPrice(c, t - 86400000), ch = (p / p0 - 1) * 100;
      return `<button class="cx-coin ${c === sel ? "on" : ""}" data-cxc="${c.id}"><span class="ic" style="background:${c.c}">${c.icon}</span><span><b>${c.id}</b><small>${c.name}</small></span><span class="r"><b>${fmtP(p)}</b><small class="${ch >= 0 ? "up" : "dn"}">${ch >= 0 ? "▲" : "▼"} ${Math.abs(ch).toFixed(1)}%</small></span></button>`;
    }).join("");
    let total = 0;
    const rows = COINS.filter(c => wallet[c.id] > 1e-9).map(c => { const v = wallet[c.id] * coinPrice(c, t); total += v; return `<div class="row"><span>${c.icon} <b>${fmtQ(wallet[c.id])}</b> ${c.id}</span><b>🧱 ${fmtNum(Math.floor(v))}</b></div>`; });
    $("#cx-wallet").innerHTML = rows.join("") || `<div class="cs-empty" style="padding:12px">No coins yet.</div>`;
    $("#cx-total").textContent = total ? `· worth 🧱 ${fmtNum(Math.floor(total))}` : "";
  }
  function drawChart() {
    const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (!w) return;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const t1 = now(), t0 = t1 - range * 1000, N = 240, pts = [];
    for (let i = 0; i <= N; i++) pts.push(coinPrice(sel, t0 + (i / N) * (t1 - t0)));
    let lo = Math.min(...pts), hi = Math.max(...pts); const pad = (hi - lo) * 0.12 || hi * 0.01; lo -= pad; hi += pad;
    const X = i => 8 + (i / N) * (w - 70), Y = v => 10 + (1 - (v - lo) / (hi - lo)) * (h - 28);
    g.font = "bold 11px system-ui"; g.fillStyle = "#8fb39a"; g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = 1;
    for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4; g.beginPath(); g.moveTo(8, Y(v)); g.lineTo(w - 62, Y(v)); g.stroke(); g.fillText(fmtP(v), w - 56, Y(v) + 4); }
    const up = pts[N] >= pts[0], col = up ? "#4ade80" : "#f87171";
    g.beginPath(); pts.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
    g.strokeStyle = col; g.lineWidth = 2.5; g.stroke();
    g.lineTo(X(N), h - 18); g.lineTo(X(0), h - 18); g.closePath();
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, up ? "rgba(74,222,128,.28)" : "rgba(248,113,113,.28)"); grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad; g.fill();
    g.beginPath(); g.arc(X(N), Y(pts[N]), 4, 0, 7); g.fillStyle = col; g.fill();
    const ch = (pts[N] / pts[0] - 1) * 100;
    $("#cx-name").textContent = `${sel.icon} ${sel.name}`; $("#cx-sym").textContent = sel.id;
    $("#cx-price").textContent = `🧱 ${fmtP(pts[N])}`;
    $("#cx-chg").className = up ? "up" : "dn"; $("#cx-chg").textContent = `${up ? "▲" : "▼"} ${Math.abs(ch).toFixed(2)}% (${RANGES.find(r => r[0] === range)[1]})`;
    preview();
  }
  function preview() {
    const p = coinPrice(sel, now()), a = +$("#cx-amt").value || 0;
    $("#cx-unit").textContent = mode === "buy" ? "🧱" : sel.id;
    $("#cx-go").textContent = mode === "buy" ? `Buy ${sel.id}` : `Sell ${sel.id}`;
    $("#cx-prev").textContent = mode === "buy" ? `≈ ${fmtQ((Math.floor(a) * (1 - FEE)) / p)} ${sel.id}` : `≈ 🧱 ${fmtNum(Math.floor(a * p * (1 - FEE)))} (you have ${fmtQ(wallet[sel.id] || 0)} ${sel.id})`;
  }
  async function trade() {
    const p = coinPrice(sel, now()), a = +$("#cx-amt").value || 0, have = +wallet[sel.id] || 0;
    try {
      if (mode === "buy") {
        const cost = Math.floor(a);
        if (cost < 1) throw new Error("Spend at least 1 Brick.");
        if (cost > bricks) throw new Error(`You only have ${fmtNum(bricks)} Bricks.`);
        const q = (cost * (1 - FEE)) / p;
        // both in one write: Bricks go down, coins go up (the rules stop Bricks going below 0)
        await update(ref(db, `users/${uid}`), { bricks: increment(-cost), [`crypto/${sel.id}`]: increment(q) });
        toast(`Bought ${fmtQ(q)} ${sel.id} for ${fmtNum(cost)} Bricks`);
      } else {
        if (!(a > 0)) throw new Error("Sell more than 0.");
        if (a > have * 1.000001) throw new Error(`You only have ${fmtQ(have)} ${sel.id}.`);
        const all = a >= have * 0.999999, q = all ? have : a, back = Math.floor(q * p * (1 - FEE));
        // selling everything sets the wallet to exactly 0 (taking away a tiny bit too much would make it go below 0)
        await update(ref(db, `users/${uid}`), { [`crypto/${sel.id}`]: all ? null : increment(-q), bricks: increment(back) });
        toast(`Sold ${fmtQ(q)} ${sel.id} for ${fmtNum(back)} Bricks`);
      }
    } catch (e) { oops(e); }
  }
  el.addEventListener("click", e => {
    const c = e.target.closest("[data-cxc]"), r = e.target.closest("[data-cxr]"), m = e.target.closest("[data-cxm]");
    if (c) { sel = COINS.find(x => x.id === c.dataset.cxc); drawSide(); drawChart(); }
    if (r) { range = +r.dataset.cxr; el.querySelectorAll("[data-cxr]").forEach(b => b.classList.toggle("on", b === r)); drawChart(); }
    if (m) { mode = m.dataset.cxm; el.querySelectorAll("[data-cxm]").forEach(b => b.classList.toggle("on", b === m)); $("#cx-amt").value = mode === "buy" ? 10 : fmtQ(wallet[sel.id] || 0); preview(); }
  });
  $("#cx-max").onclick = () => { $("#cx-amt").value = mode === "buy" ? bricks : (wallet[sel.id] || 0); preview(); };
  $("#cx-amt").oninput = preview;
  $("#cx-go").onclick = trade;
  drawSide(); drawChart();
  setInterval(() => { if (el.offsetParent) { drawChart(); drawSide(); } }, 1000);
  addEventListener("resize", drawChart);
}

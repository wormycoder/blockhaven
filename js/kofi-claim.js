// 🧾 "I bought something" (home page → Support Blockhaven): a buyer tells the staff about a Ko-fi purchase.
//
// How it works (nothing is automatic, people do the giving by hand):
//  - The buyer buys on Ko-fi, comes back, presses "I bought something" and sends their Blockhaven username and
//    what they bought. That writes orders/{id} = { n, hint, m, t, s: "new", bu: your uid }, and in the SAME save
//    orderLast/{your uid} = t. The database rules only let it through if your last claim was over a minute ago.
//  - Every admin, mod and the owner gets an alert (the 👑 badge + a toast, see owner-tools.js → startOrderAlerts).
//    They check the payment on Ko-fi, then press Give pass in Admin → 🧾 Orders.
//  - Only staff can read orders. Everyone else can only send one.
import { db, ref, push, update, get } from "./firebase.js";
import { esc, toast } from "./ui.js";

const WAIT = 60 * 1000;   // (one claim a minute: the rules check the same)
const NAME_RE = /^[A-Za-z0-9_]{3,20}$/;

export function openClaim(state, showModal, closeModal) {
  if (!state.user) return toast("Log in first, so we know who to give it to.", "err");
  const me = String(state.profile?.username || "");
  showModal(`<h2 style="font-size:24px;font-weight:900;margin-bottom:6px">🧾 I bought something</h2>
    <p class="muted" style="font-weight:700;margin-bottom:12px">Bought from the Ko-fi shop? Tell us who to give it to. An admin or mod checks the payment on Ko-fi and gives it to you by hand, usually soon.</p>
    <form id="claim-form">
      <label class="muted" style="font-weight:800;font-size:13px">Your Blockhaven username</label>
      <input id="claim-user" maxlength="20" value="${esc(me)}" style="width:100%;padding:10px;border-radius:10px;background:var(--bg2,#14161c);color:inherit;border:1px solid var(--line,#2a2d36);font:inherit;margin:4px 0 10px">
      <label class="muted" style="font-weight:800;font-size:13px">What you bought, and the name you used on Ko-fi</label>
      <textarea id="claim-what" maxlength="300" rows="4" placeholder="Supporter pass, paid as Sam" style="width:100%;resize:vertical;padding:10px;border-radius:10px;background:var(--bg2,#14161c);color:inherit;border:1px solid var(--line,#2a2d36);font:inherit"></textarea>
      <div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn btn-primary" type="submit">Send to the team</button></div>
      <p class="err" id="claim-err"></p>
    </form>`);
  document.getElementById("claim-form").onsubmit = async e => {
    e.preventDefault();
    const hint = document.getElementById("claim-user").value.trim(), m = document.getElementById("claim-what").value.trim().slice(0, 300);
    const err = document.getElementById("claim-err"), btn = e.target.querySelector("button");
    if (!NAME_RE.test(hint)) { err.textContent = "Type your username: 3 to 20 letters, numbers or _."; return; }
    if (m.length < 3) { err.textContent = "Say what you bought."; return; }
    btn.disabled = true; err.textContent = "";
    try {
      const uid = state.user.uid, last = (await get(ref(db, `orderLast/${uid}`))).val() || 0, t = Date.now();
      if (t - last < WAIT) { err.textContent = `You just sent one. Try again in ${Math.ceil((WAIT - (t - last)) / 1000)} seconds.`; btn.disabled = false; return; }
      const id = push(ref(db, "orders")).key;
      await update(ref(db), {
        [`orders/${id}`]: { n: hint, hint: hint.toLowerCase(), m, t, s: "new", bu: uid },
        [`orderLast/${uid}`]: t,
      });
      closeModal();
      toast("🧾 Sent! The team will check your payment and give it to you.");
    } catch (ex) {
      err.textContent = /permission/i.test(ex?.message || "") ? "Couldn't send (wait a minute between messages)." : esc(ex?.message || "Couldn't send.");
      btn.disabled = false;
    }
  };
}

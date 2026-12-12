// 💡 The suggestion box (home page → "Suggestion box"): anyone with an account can send the owner an idea.
//
// How it works:
//  - Sending writes suggestions/{id} = { by: your uid, n: your name, m: the message, t: the time }, and in the SAME
//    save suggestLast/{your uid} = that time. The database rules (database.rules.json) only let it through if your
//    last suggestion was more than a minute ago, so nobody can flood the box.
//  - Only the owner can read the box: Admin → 💡 Suggestions (owner-tools.js shows the list, and deletes the ones
//    that are done). Everyone else can only send.
import { db, ref, push, update, get } from "./firebase.js";
import { esc, toast } from "./ui.js";

export const SUGGEST_MAX = 500;
const WAIT = 60 * 1000;   // (one suggestion a minute: the rules check the same)

/** Open the "send a suggestion" window. state = home.js state (user + profile). */
export function openSuggest(state, showModal, closeModal) {
  if (!state.user) return toast("Log in to send a suggestion.", "err");
  showModal(`<h2 style="font-size:24px;font-weight:900;margin-bottom:6px">💡 Suggestion box</h2>
    <p class="muted" style="font-weight:700;margin-bottom:12px">What should be added or changed on Blockhaven? The owner reads every suggestion and uses them to plan updates.</p>
    <form id="sug-form">
      <textarea id="sug-text" maxlength="${SUGGEST_MAX}" rows="6" placeholder="A new game, a block for Build a Boat, a fix…" style="width:100%;resize:vertical;padding:10px;border-radius:10px;background:var(--bg2,#14161c);color:inherit;border:1px solid var(--line,#2a2d36);font:inherit"></textarea>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:10px">
        <small class="muted" id="sug-count">0 / ${SUGGEST_MAX}</small>
        <button class="btn btn-primary" type="submit">Send suggestion</button>
      </div>
      <p class="err" id="sug-err"></p>
    </form>`);
  const box = document.getElementById("sug-text"), count = document.getElementById("sug-count");
  box.focus();
  box.oninput = () => { count.textContent = `${box.value.length} / ${SUGGEST_MAX}`; };
  document.getElementById("sug-form").onsubmit = async e => {
    e.preventDefault();
    const m = box.value.trim().slice(0, SUGGEST_MAX), err = document.getElementById("sug-err"), btn = e.target.querySelector("button");
    if (m.length < 3) { err.textContent = "Write a little more first."; return; }
    btn.disabled = true; err.textContent = "";
    try {
      const uid = state.user.uid, last = (await get(ref(db, `suggestLast/${uid}`))).val() || 0, t = Date.now();
      if (t - last < WAIT) { err.textContent = `You just sent one. Try again in ${Math.ceil((WAIT - (t - last)) / 1000)} seconds.`; btn.disabled = false; return; }
      const id = push(ref(db, "suggestions")).key;
      await update(ref(db), {
        [`suggestions/${id}`]: { by: uid, n: String(state.profile?.username || "Player").slice(0, 20), m, t },
        [`suggestLast/${uid}`]: t,
      });
      closeModal();
      toast("💡 Thanks! Your suggestion was sent to the owner.");
    } catch (ex) {
      err.textContent = /permission/i.test(ex?.message || "") ? "Couldn't send (wait a minute between suggestions)." : esc(ex?.message || "Couldn't send.");
      btn.disabled = false;
    }
  };
}

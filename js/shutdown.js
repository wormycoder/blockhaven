// 🛑 Shutdown switch. While SHUTDOWN is true, every page that loads js/firebase.js (the home page and all the games)
// shows a full-screen notice and stops right there: nothing else runs, so nobody can click, play or open a database connection.
// To open the site again: set SHUTDOWN to false, commit and push (it deploys by itself).
export const SHUTDOWN = true;

if (SHUTDOWN) {
  const draw = () => {
    if (document.getElementById("bh-shutdown")) return;
    const root = document.createElement("div");
    root.id = "bh-shutdown";
    root.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:radial-gradient(1200px 700px at 50% 0%,#1d2a4d 0%,#0e1118 60%,#08090d 100%);color:#e8ecf5;display:flex;align-items:center;justify-content:center;padding:24px;overflow:auto;font-family:'Nunito',system-ui,-apple-system,Segoe UI,sans-serif;-webkit-font-smoothing:antialiased";
    root.innerHTML = `
      <div style="max-width:620px;width:100%;text-align:center">
        <div style="width:72px;height:72px;margin:0 auto 18px;border-radius:20px;background:linear-gradient(135deg,#7da2ff,#4f7cff);box-shadow:0 12px 40px rgba(79,124,255,.4);display:grid;place-items:center;font-size:38px">🧱</div>
        <h1 style="margin:0 0 14px;font-size:clamp(28px,6vw,40px);font-weight:900;letter-spacing:-.5px">Blockhaven is taking a break</h1>
        <p style="margin:0 0 14px;font-size:clamp(16px,3.6vw,19px);line-height:1.55;color:#c9d1e6;font-weight:600">Blockhaven is made and paid for by one person: Worm (Eli). The service that keeps the games running has hit its free limit, and keeping it online costs about $30, which Worm can't cover right now. So the site is paused for the moment instead of breaking in the middle of your games.</p>
        <p style="margin:0 0 22px;font-size:clamp(15px,3.4vw,17px);line-height:1.55;color:#aab4cc;font-weight:600">Nothing is being deleted, so your accounts, Bricks and creations should still be here if Blockhaven comes back. Thank you for playing, building and being part of it. It truly means a lot.</p>
        <a href="https://ko-fi.com/blockhavendonations" target="_blank" rel="noopener noreferrer" style="display:inline-block;background:#4f7cff;color:#fff;text-decoration:none;font-weight:900;font-size:16px;padding:13px 26px;border-radius:14px;box-shadow:0 8px 24px rgba(79,124,255,.35)">💙 Help bring it back</a>
        <p style="margin:16px 0 0;font-size:13px;color:#7f8aa6;font-weight:700">Tips go to Worm through Ko-fi. Totally optional.</p>
      </div>`;
    // nothing behind the notice can be reached with the keyboard either
    addEventListener("keydown", e => { if (!e.target.closest?.("#bh-shutdown")) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
    (document.body || document.documentElement).appendChild(root);
    document.documentElement.style.overflow = "hidden";
  };
  if (document.body) draw(); else addEventListener("DOMContentLoaded", draw);
  // stop here: the rest of the site (and its Firebase connection) never starts
  throw new Error("Blockhaven is paused (js/shutdown.js: SHUTDOWN = true)");
}

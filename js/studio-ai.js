// 🤖 Studio AI helper (optional): an AI that writes code for you, builds parts, and tests your game with you.
//
// It uses the same AI service and key as AI friends (aifriends.js; set up in Account menu → 🤖 AI friends, or ⚙ here).
// Turn it off there ("Show the AI helper in Studio") and the button disappears.
//
// How it works:
//   1. When you send a message, the helper gets: how Blockhaven Studio works (parts of ai-guide.txt), a short
//      description of YOUR game (its parts, scripts and recent Output), and the chat so far.
//   2. The AI answers in words, plus changes written in a format this file can read:
//        ```lua Script ServerScriptService/Coins          ← a whole script: its kind and where it goes
//        ...code...
//        ```
//        ```changes                                       ← other changes, as a JSON list
//        [ { "add": { ...a node... }, "to": "Workspace" }, { "set": "Workspace/Baseplate", "p": { "Color": "#22c55e" } },
//          { "delete": "Workspace/OldPart" }, { "test": 8 } ]
//        ```
//   3. You press ✅ Apply (or turn on "change my game right away") and the Studio page makes the changes. It's one
//      step of Undo, so Ctrl+Z takes it all back.
//   4. Testing: 🧪 "Test it for me" checks every script for mistakes, plays your game for a few seconds, and collects
//      what the Output says (prints and errors). Then it checks whether the spawn, checkpoints, coins and finish can be
//      reached by jumping. The results go to the AI, which explains them and offers fixes. If the AI asks for a test
//      ({ "test": 8 }), the same happens after its changes are applied: up to 3 rounds in a row, so it can fix its own bugs.
//      🎮 "Play with me" starts a normal test with your AI friend walking next to you; any errors while you play go to
//      the helper so it can tell you what broke.
//
// Each Studio page gives this file an "adapter": the few things that are different in Beginner and Advanced mode
// (how to describe the game, how to make changes, how to run a test). See the bottom of studio.js / studio-advanced.js.
import { callAI, useAI, aiKeyReady, aiSettings, saveAISettings, aiLabel, aiFreeMode, openAISettings, startCompanions, companionSay, companionName } from "./aifriends.js";
import { esc, toast } from "./ui.js";

const KEEP = 40, SEND = 12, MAX_ROUNDS = 3;
let A = null, btn = null, panel = null, chat = [], busy = false, testingNow = false, rounds = 0, playing = false, lastErr = 0, guide = null;
const storeKey = () => `bh-studio-ai-${A.uid}-${A.adapter.projectId() || "new"}`;
const loadChat = () => { try { chat = JSON.parse(localStorage.getItem(storeKey())) || []; } catch { chat = []; } };
const saveChat = () => { if (chat.length > KEEP) chat.splice(0, chat.length - KEEP); try { localStorage.setItem(storeKey(), JSON.stringify(chat)); } catch {} };

// the parts of ai-guide.txt this mode needs (numbered sections: 2 = sizes, 3 = Beginner file, 4 = Advanced tree, 5 = Lua)
async function guideText() {
  if (guide != null) return guide;
  try {
    const txt = await (await fetch(new URL("../ai-guide.txt", import.meta.url))).text();
    const parts = txt.split(/\n-{20,}\n(?=\d+\. )/).map(s => s.trim());
    const want = A.adapter.mode === "beginner" ? ["2.", "3."] : ["2.", "4.", "5."];
    guide = parts.filter(p => want.some(w => p.startsWith(w))).map(p => p.replace(/\n-{20,}$/, "")).join("\n\n").slice(0, 16000);
  } catch { guide = ""; }
  return aiFreeMode() ? guide.slice(0, 9000) : guide;   // (Pollinations' free no-key mode does better with shorter messages)
}

async function systemPrompt() {
  const ad = A.adapter, beginner = ad.mode === "beginner";
  return [
    `You are the AI helper inside Blockhaven Studio, a Roblox-Studio-style game maker in the browser. You're helping ${A.name}, a self-taught young developer, build their game "${ad.title() || "Untitled"}" in ${beginner ? "Beginner mode (no code: a list of parts with behaviours)" : "Advanced mode (an Explorer tree with real Luau scripts)"}.`,
    `Be friendly and short. ${A.name} is learning, so after you change something, explain in 1 to 3 plain sentences what it does and how it works. Keep everything kid-safe. Don't ask for personal info.`,
    ``,
    `HOW TO CHANGE THE GAME (the Studio applies these for you, so never tell them to copy and paste):`,
    beginner ? [
      `Use ONE fenced block marked changes, holding a JSON list. Operations:`,
      `  { "addParts": [ {part}, ... ] }      parts like in the Beginner file format below (t, x, y, z, w, h, d, c, ...)`,
      `  { "setPart": 3, "x": 10, "c": "#ff0000" }   change part #3 (numbers from the parts list below)`,
      `  { "deleteParts": [3, 4] }`,
      `  { "settings": { "sky": "#8fd2ff", "light": "night", "lava": true, "lavaY": -5 } }`,
      `  { "test": 6 }                        run a test afterwards and send yourself the results (seconds)`,
      `Beginner mode has no scripts. If they want code, tell them to switch to Advanced mode (the button at the top).`,
    ].join("\n") : [
      `1) A whole script: a fenced block whose first line is \`\`\`lua followed by the kind and the path, then the FULL source:`,
      "   ```lua Script ServerScriptService/CoinSpawner",
      `   Kinds: Script, LocalScript, ModuleScript. The path is where it goes, ending with the script's name. Same path = replace that script.`,
      `   Paths use the Explorer names: Workspace/Lobby/Door/DoorScript, StarterPlayer/StarterPlayerScripts/Controls, StarterGui/HUD/Updater.`,
      `   Always write the whole script, never part of one. Code you only want to SHOW (not add) goes in a plain \`\`\`lua block with nothing after lua.`,
      `2) Other changes: ONE fenced block marked changes, holding a JSON list. Operations:`,
      `  { "add": {node}, "to": "Workspace" }               a node in the tree format below (with "c", "n", "p", "k"; ids are made for you)`,
      `  { "set": "Workspace/Baseplate", "p": { "Color": "#22c55e" }, "n": "NewName" }   change properties (and/or rename)`,
      `  { "delete": "Workspace/OldPart" }`,
      `  { "settings": { "sky": "#8fd2ff", "cam": "both" } }`,
      `  { "test": 8 }    after the changes, play the game for that many seconds and send yourself the Output and any errors`,
      `Ask for a test whenever you add or change scripts, so you can catch your own mistakes.`,
    ].join("\n"),
    `Only change what they asked for. If something is unclear, ask one short question instead of guessing.`,
    `When you get [Test results], explain them simply. If something is broken, fix it with new changes (and another test).`,
    ``,
    `THE GAME RIGHT NOW:`,
    ad.describe(),
    ``,
    `REFERENCE: HOW BLOCKHAVEN GAMES WORK`,
    await guideText(),
  ].join("\n");
}

// ---------------- reading the AI's answer ----------------
const FENCE = /```([^\n`]*)\n([\s\S]*?)(?:```|$)/g;
function looseJSON(t) {
  t = t.trim();
  try { return JSON.parse(t); } catch {}
  try { return JSON.parse(t.replace(/,\s*([\]}])/g, "$1").replace(/\/\/[^\n"]*$/gm, "")); } catch (e) { throw new Error("The changes weren't written correctly (" + e.message.slice(0, 80) + ")"); }
}
export function parseReply(text) {
  const scripts = [], ops = [], errors = [];
  for (const m of text.matchAll(FENCE)) {
    const info = m[1].trim(), body = m[2].replace(/\s+$/, "") + "\n";
    const sm = info.match(/^(?:lua|luau)\s+(Script|LocalScript|ModuleScript)\s+(\S.*)$/i);
    if (sm) { scripts.push({ cls: sm[1][0].toUpperCase() + sm[1].slice(1).replace(/script$/i, "Script"), path: sm[2].trim().replace(/^game\//i, ""), source: body }); continue; }
    if (/^changes\b/i.test(info) || (/^json\b/i.test(info) && /"(add|set|delete|addParts|setPart|deleteParts|test|settings)"/.test(body))) {
      try { const v = looseJSON(body); ops.push(...(Array.isArray(v) ? v : [v])); } catch (e) { errors.push(e.message); }
    }
  }
  return { scripts, ops, errors };
}
const hasChanges = r => r.scripts.length || r.ops.some(o => !("test" in o) || Object.keys(o).length > 1);

// ---------------- talking ----------------
async function ask() {
  if (busy) return;
  busy = true; draw();
  try {
    const sys = await systemPrompt();
    const history = chat.filter(m => !m.note).slice(-SEND).map(m => ({ role: m.me ? "user" : "assistant", content: String(m.t).slice(0, 9000) }));
    const reply = await callAI(sys, history, { maxTokens: 6000, timeout: 120_000, onWait: secs => { const el = panel?.querySelector(".sai-wait"); if (el) el.textContent = secs ? `· free mode: one message every 30 seconds, your turn in ${secs}s` : ""; } });
    const r = parseReply(reply);
    const msg = { t: reply };
    chat.push(msg); saveChat();
    if (playing) companionSay(reply.replace(FENCE, "").replace(/[`*]/g, "").replace(/\s+/g, " ").trim().slice(0, 140));
    busy = false; draw();
    if (r.errors.length) addNote("⚠ " + r.errors.join(" "));
    if ((hasChanges(r) || r.ops.some(o => "test" in o)) && aiSettings().studioAuto) await applyMsg(msg);
  } catch (e) {
    chat.push({ t: e.message, err: true }); saveChat();
  }
  busy = false; draw();
}
function send(text) {
  if (!text.trim() || busy) return;
  rounds = 0;
  chat.push({ me: true, t: text.trim().slice(0, 4000) }); saveChat();
  ask();
}
const addNote = t => { chat.push({ note: true, t }); saveChat(); draw(); };

async function applyMsg(msg) {
  if (msg.applied) return;
  const r = parseReply(msg.t);
  let res = { done: [], errors: [] };
  if (hasChanges(r)) {
    try { res = A.adapter.apply(r); } catch (e) { console.error(e); res.errors.push(e.message); }
  }
  msg.applied = true;
  msg.result = [...res.done.map(x => "✓ " + x), ...res.errors.map(x => "✗ " + x)].join("\n");
  saveChat(); draw();
  if (res.done.length) toast(`🤖 Made ${res.done.length} change${res.done.length > 1 ? "s" : ""} (Ctrl+Z to undo)`);
  const t = r.ops.find(o => "test" in o);
  if (res.errors.length && !t && rounds < MAX_ROUNDS) {   // tell the AI what didn't work, so it can try again
    rounds++;
    chat.push({ me: true, auto: true, t: `[Apply results] Some changes couldn't be made:\n${res.errors.join("\n")}\nFix them.` }); saveChat();
    return ask();
  }
  if (t) {
    if (rounds >= MAX_ROUNDS) return addNote(`The helper asked for another test, but it has tested ${MAX_ROUNDS} times in a row. Press 🧪 Test it for me when you're ready.`);
    rounds++;
    await runTest(Math.min(20, Math.max(3, +t.test || 8)), true, res.errors);
  }
}

// 🧪 test the game, then send what happened to the AI
async function runTest(seconds = 8, fromAI = false, applyErrors = []) {
  if (busy) return;
  busy = testingNow = true; addNote(`🧪 Testing your game for ${seconds} seconds…`);
  let out;
  try { out = await A.adapter.test(seconds); }
  catch (e) { out = { problems: ["The test couldn't start: " + e.message], lines: [] }; }
  busy = testingNow = false;
  const report = [
    `[Test results] ${out.ran ? `Played the game for ${seconds} seconds (the character stood still at the spawn).` : "The game didn't run."}`,
    applyErrors.length ? `Changes that couldn't be made: ${applyErrors.join("; ")}` : "",
    out.problems?.length ? `Problems found:\n${out.problems.map(p => "- " + p).join("\n")}` : "No script errors.",
    out.lines?.length ? `Output:\n${out.lines.slice(-40).join("\n")}` : "Output: (nothing was printed)",
    out.stats ? `Leaderboard stats: ${out.stats}` : "",
    out.reach?.length ? `Jump check (can a player get there from the spawn?):\n${out.reach.map(p => "- " + p).join("\n")}` : "",
  ].filter(Boolean).join("\n");
  chat.push({ me: true, auto: true, t: report }); saveChat();
  if (!fromAI) rounds = 0;
  await ask();
}

// 🎮 play the game yourself, with your AI friend and the helper watching the Output
async function play() {
  playing = true;
  await A.adapter.play();
  startCompanions({ title: A.adapter.title() || "a game being made in Studio", desc: "They're play-testing the game they're making in Blockhaven Studio." });
  setTimeout(() => { const n = companionName(); addNote(n ? `🎮 ${n} joined your test. Errors show up here, and the helper will look at them.` : "🎮 Playing. If something breaks, the helper will look at the error. (Make an AI friend with “Comes into games” to have someone walk with you.)"); }, 2500);
}
/** The Studio page calls this for every Output line, so errors while you play reach the helper. */
export function aiOutput(kind, text) {
  if (!A || !playing || kind !== "error" || !aiKeyReady() || busy || Date.now() - lastErr < 20_000) return;
  if (!A.adapter.testing()) { playing = false; return; }
  lastErr = Date.now();
  chat.push({ me: true, auto: true, t: `[While playing] This error showed up in Output: ${text}\nExplain what went wrong in 1-2 sentences and offer a fix (as changes they can apply).` }); saveChat();
  if (!panel) togglePanel(true);
  ask();
}
export const aiPlayStopped = () => { playing = false; };

// ---------------- the panel ----------------
function md(t) {   // a tiny bit of formatting: code blocks, `code` and **bold**
  let out = "", last = 0;
  for (const m of t.matchAll(FENCE)) {
    out += inline(t.slice(last, m.index));
    const info = m[1].trim(), sm = info.match(/^(?:lua|luau)\s+(\S+)\s+(\S.*)$/i);
    const label = sm ? `📜 ${sm[1]} → ${sm[2]}` : /^changes|^json/i.test(info) ? "🧱 Changes" : info || "code";
    const lines = m[2].replace(/\s+$/, "").split("\n").length;
    out += `<details class="sai-code" ${lines <= 14 ? "open" : ""}><summary>${esc(label)} <small>${lines} line${lines > 1 ? "s" : ""}</small></summary><pre>${esc(m[2].replace(/\s+$/, ""))}</pre></details>`;
    last = m.index + m[0].length;
  }
  return out + inline(t.slice(last));
}
const inline = s => esc(s.trim() ? s : "").replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/\n{2,}/g, "<br><br>").replace(/\n/g, "<br>");

function draw() {
  if (!panel) return;
  const ready = aiKeyReady(), S = aiSettings();
  const body = !ready ? `<div class="sai-empty"><p><b>Your AI coding buddy</b></p>
      <p class="muted">Ask it to add a coin system, fix an error, build an obby, or test your game. It uses the same free Pollinations key (or your own key) as AI friends.</p>
      <button class="btn btn-primary" data-x="settings">Set up an AI key</button>
      <p class="muted sai-small">Rather use ChatGPT, Claude or Gemini on their own sites? Send them the <a href="ai-guide.txt" target="_blank">AI guide</a>.</p></div>`
    : `<div class="sai-msgs">${chat.length ? "" : `<div class="sai-hint"><p>Try:</p>${(A.adapter.mode === "beginner"
        ? ["Build a 10-stage obby with a checkpoint every 3 stages", "Make my game night time with lava", "Can players reach the finish?"]
        : ["Add coins that give points on a leaderboard", "Make a door that opens when you click it", "Why doesn't my script work?"]).map(x => `<button class="sai-try">${esc(x)}</button>`).join("")}</div>`}
      ${chat.map((m, i) => m.note ? `<div class="sai-note">${esc(m.t)}</div>`
        : m.auto ? `<details class="sai-auto"><summary>${esc(m.t.split("\n")[0].slice(0, 80))}</summary><pre>${esc(m.t)}</pre></details>`
        : `<div class="sai-msg ${m.me ? "me" : ""} ${m.err ? "err" : ""}">${m.me || m.err ? esc(m.t) : md(m.t)}${!m.me && !m.err ? actions(m, i) : ""}</div>`).join("")}
      ${busy ? `<div class="sai-msg"><span class="ai-dots"><i></i><i></i><i></i></span> <small class="muted">${testingNow ? "testing…" : "thinking…"} <span class="sai-wait"></span></small></div>` : ""}</div>
    <div class="sai-tools"><button class="btn btn-ghost btn-sm" data-x="test" ${busy ? "disabled" : ""}>🧪 Test it for me</button><button class="btn btn-ghost btn-sm" data-x="play" ${busy ? "disabled" : ""}>🎮 Play with me</button>
      <label class="sai-auto-t" title="Changes happen as soon as the AI answers. Ctrl+Z still undoes them."><input type="checkbox" data-x="auto" ${S.studioAuto ? "checked" : ""}> Apply right away</label></div>
    <form class="sai-form"><textarea rows="2" maxlength="4000" placeholder="Ask for code, a fix, or a test…"></textarea><button class="btn btn-primary" type="submit" ${busy ? "disabled" : ""}>Send</button></form>`;
  panel.innerHTML = `<div class="sai-head"><b>🤖 AI helper<small>${ready ? esc(aiLabel()) : "Optional · off until you add a key"}</small></b>
      ${chat.length ? `<button class="ai-x" data-x="clear" title="Start a new chat">🧹</button>` : ""}<button class="ai-x" data-x="settings" title="AI settings">⚙</button><button class="ai-x" data-x="close" title="Close">×</button></div>${body}`;
  const box = panel.querySelector(".sai-msgs"); if (box) box.scrollTop = box.scrollHeight;
  panel.querySelectorAll("[data-x]").forEach(b => (b.onclick = b.onchange = e => {
    const x = b.dataset.x;
    if (x === "close") togglePanel(false);
    else if (x === "settings") openAISettings();
    else if (x === "clear") { if (confirm("Start a new chat? (Your game stays the same.)")) { chat = []; saveChat(); draw(); } }
    else if (x === "test" && e.type === "click") runTest(8);
    else if (x === "play" && e.type === "click") play();
    else if (x === "auto") { S.studioAuto = b.checked; saveAISettings(); }
  }));
  panel.querySelectorAll(".sai-try").forEach(b => (b.onclick = () => send(b.textContent)));
  panel.querySelectorAll("[data-apply]").forEach(b => (b.onclick = () => applyMsg(chat[+b.dataset.apply])));
  const form = panel.querySelector(".sai-form");
  if (form) {
    const ta = form.querySelector("textarea");
    form.onsubmit = e => { e.preventDefault(); const t = ta.value; ta.value = ""; send(t); };
    ta.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } e.stopPropagation(); };
  }
}
function actions(m, i) {
  const r = parseReply(m.t);
  const n = r.scripts.length + r.ops.filter(o => !("test" in o) || Object.keys(o).length > 1).length, test = r.ops.some(o => "test" in o);
  if (!n && !test) return "";
  if (m.applied) return `<div class="sai-done">${m.result ? esc(m.result).replace(/\n/g, "<br>") : "✓ Done"}<small>Undo (top bar or Ctrl+Z) takes it back.</small></div>`;
  return `<div class="sai-act"><button class="btn btn-primary btn-sm" data-apply="${i}" ${busy ? "disabled" : ""}>✅ ${n ? `Apply ${n} change${n > 1 ? "s" : ""}` : "Run the test"}${n && test ? " + test" : ""}</button></div>`;
}
function togglePanel(force) {
  const open = force ?? !panel;
  if (!open) { panel?.remove(); panel = null; return; }
  if (panel) return;
  panel = document.createElement("div");
  panel.id = "sai-panel";
  document.body.appendChild(panel);
  loadChat(); draw();
  panel.querySelector("textarea")?.focus();
}
function showButton() { if (btn) btn.hidden = aiSettings().studio === false; if (btn?.hidden) togglePanel(false); draw(); }

/**
 * Start the helper on a Studio page. adapter = {
 *   mode: "beginner" | "advanced", projectId(), title(), describe() → text,
 *   apply({ scripts, ops }) → { done: [text], errors: [text] },  test(seconds) → { ran, problems, lines, stats, reach },
 *   play(), testing() → bool }
 */
export function initStudioAI(user, profile, adapter) {
  if (A) return;
  useAI(user, profile);
  A = { uid: user.uid, name: profile?.displayName || profile?.username || "the player", adapter };
  btn = document.createElement("button");
  btn.className = "st-btn st-aihelp"; btn.id = "st-aihelp"; btn.title = "AI helper: writes code, builds and tests your game (optional)";
  btn.textContent = "🤖 AI helper";
  btn.onclick = () => togglePanel();
  const old = document.querySelector("a.st-ai");   // (the old "AI guide" link moves into the panel)
  if (old) old.replaceWith(btn); else document.querySelector(".st-actions")?.prepend(btn);
  addEventListener("bh:aisettings", showButton);
  showButton();
}
/** The page opened another game: load that game's chat. */
export function aiProjectChanged() { if (panel) { loadChat(); draw(); } }

// ---------------- the jump check (used by both modes' tests) ----------------
// Can a player get from the spawn to each checkpoint / coin / finish by walking and jumping? Boxes = [{ x, y, z, w, h, d, kind, ch, label }].
// Rough rules (from ai-guide.txt section 2): a jump goes ~2.5 up and ~5.5 across; falling lets you go a bit further;
// bounce pads throw ~7 up; ladders climb; teleporters link by channel. Not perfect, but it catches most "impossible jump" mistakes.
export function jumpCheck(boxes) {
  const stand = boxes.filter(b => b.kind !== "kill" && b.kind !== "zone" && b.w >= 0.4 && b.d >= 0.4);
  const spawn = stand.filter(b => b.kind === "spawn");
  if (!spawn.length) return ["There's no spawn, so players start in the middle of the world."];
  const top = b => b.y + b.h / 2;
  const gap = (a, b) => Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) / 2), Math.max(0, Math.abs(a.z - b.z) - (a.d + b.d) / 2));
  const reach = (a, b) => {
    if (b.kind === "ladder" || a.kind === "ladder") return gap(a, b) < 2 && top(b) <= top(a) + (a.kind === "ladder" ? 2.5 : b.h);
    const up = top(b) - top(a), g = gap(a, b), maxUp = a.kind === "bounce" ? 7 : 2.5;
    if (up > maxUp) return false;
    return g <= (up < 0 ? 5.5 + Math.min(4, -up * 0.5) : a.kind === "bounce" ? 7 : 5.5);
  };
  const seen = new Set(spawn), q = [...spawn];
  while (q.length) {
    const a = q.shift();
    for (const b of stand) {
      if (seen.has(b)) continue;
      if (reach(a, b) || (a.kind === "teleport" && b.kind === "teleport" && a.ch === b.ch)) { seen.add(b); q.push(b); }
    }
  }
  // coins float in the air: one counts if you can stand near it and it's within a jump's height
  const got = b => seen.has(b) || (b.kind === "coin" && [...seen].some(a => gap(a, b) <= 2 && b.y - top(a) <= 3.5 && b.y - top(a) >= -1));
  const out = [], goals = boxes.filter(b => ["checkpoint", "finish", "coin"].includes(b.kind));
  for (const b of goals) if (!got(b)) out.push(`${b.label} at (${Math.round(b.x)}, ${Math.round(b.y)}, ${Math.round(b.z)}) looks impossible to reach by jumping from the spawn.`);
  if (out.length > 8) out.splice(8, out.length, `…and ${out.length - 8} more like that.`);
  if (!out.length && goals.length) out.push(`Every checkpoint, coin and finish (${goals.length}) looks reachable.`);
  return out;
}

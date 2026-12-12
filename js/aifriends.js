// 🤖 AI friends: optional AI characters you can chat with on the home page and bring into games.
//
// How it works:
//   - You set it up in Account menu → "🤖 AI friends": pick which AI service to use, paste a key, and make
//     up to 4 friends (a name, a personality, a look).
//   - Everything is kept in THIS browser only (localStorage "bh-ai-{your uid}"). Your key never goes into
//     Blockhaven's database. Messages go straight from your browser to the AI service you picked.
//   - Chatting: the 🤖 button opens a chat panel. Each message sends the friend's personality (the "system
//     prompt"), what game you're in and how it's played, and the last few messages, to the AI service, which
//     writes the friend's reply.
//   - Playing: in 3D games, a friend can follow you around as an avatar with a name tag and speech bubbles.
//     It can also react when things happen (you die, set a score, win Bricks), at most once every 45 seconds.
//
// The AI services ("providers"): Pollinations is the default, because anyone can get a free key at
// enter.pollinations.ai (new accounts get free "Pollen" credits). Or use your own key from OpenAI,
// OpenRouter, Anthropic or any OpenAI-compatible service. All but Anthropic use the same "chat completions"
// format: POST { model, messages: [{ role, content }] } -> { choices: [{ message: { content } }] }.
import "./typing-guard.js";
import { esc, toast } from "./ui.js";
import { GAMES } from "./catalog.js";
import { SHAPES3D, encodeMesh } from "./meshart.js";

// 🔑 For the whole site (optional): paste a Pollinations *publishable* key (starts with pk_) here, and every player
// can use AI friends without making their own key. It uses up YOUR Pollen, so keep an eye on it. Leave "" to make
// each player paste their own key.
export const SITE_POLLINATIONS_KEY = "";

export const PROVIDERS = {
  pollinations: { label: "Pollinations (free, no key needed)", url: "https://gen.pollinations.ai/v1/chat/completions", format: "openai",
    models: ["openai", "openai-fast", "gemini-fast", "mistral", "deepseek", "claude-fast"], model: "openai",
    help: `<b>Works right away, no key needed.</b> Without a key it uses Pollinations' shared free mode, which allows <b>one message every 30 seconds</b> (it waits for your turn by itself). For faster replies, make a free key at <a href="https://enter.pollinations.ai" target="_blank" rel="noopener">enter.pollinations.ai</a> and paste it here (a <b>publishable key</b>, pk_…, is the right kind for websites).` },
  openai: { label: "OpenAI", url: "https://api.openai.com/v1/chat/completions", format: "openai", models: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1-nano"], model: "gpt-4o-mini",
    help: `Make a key at <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener">platform.openai.com</a>. It costs a little money per message.` },
  openrouter: { label: "OpenRouter", url: "https://openrouter.ai/api/v1/chat/completions", format: "openai", models: ["openrouter/auto", "meta-llama/llama-3.1-8b-instruct:free"], model: "openrouter/auto",
    help: `Make a key at <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">openrouter.ai</a>. Some models there are free.` },
  anthropic: { label: "Anthropic (Claude)", url: "https://api.anthropic.com/v1/messages", format: "anthropic", models: ["claude-haiku-5-5", "claude-sonnet-5-5"], model: "claude-haiku-5-5",
    help: `Make a key at <a href="https://console.anthropic.com" target="_blank" rel="noopener">console.anthropic.com</a>. It costs a little money per message.` },
  custom: { label: "Other (OpenAI-compatible)", url: "", format: "openai", models: [], model: "",
    help: `Any service that speaks the OpenAI "chat completions" format. Paste its full address (ending in /chat/completions), your key and a model name. Some services don't let websites call them directly; then you'll see an error.` },
};

// ready-made personalities to start from
export const PRESETS = [
  { emoji: "🎮", name: "Blox", style: "A hyped gamer buddy. Loves trying games, cheers you on, gives quick tips, uses gamer slang (gg, let's gooo) but not too much.", look: { shirt: "#3b82f6", pants: "#1f2937", skin: "#f2c094", hair: "#111827" } },
  { emoji: "🏴‍☠️", name: "Captain Byte", style: "A friendly pirate who talks like a pirate (arr, matey) and treats every game like a treasure hunt.", look: { shirt: "#7f1d1d", pants: "#292524", skin: "#c68642", hair: "#3b2416" } },
  { emoji: "🧠", name: "Professor Pixel", style: "A patient coach who explains how things work, helps with game strategy and with learning to code (HTML, JavaScript, Lua), one small step at a time.", look: { shirt: "#7c3aed", pants: "#1e1b4b", skin: "#ffdbac", hair: "#d1d5db" } },
  { emoji: "🌞", name: "Sunny", style: "A cheerful, kind friend who's always positive, asks how your day is going, and loves silly jokes.", look: { shirt: "#f59e0b", pants: "#0f766e", skin: "#8d5524", hair: "#fbbf24" } },
];
const MAX_FRIENDS = 4, KEEP = 60, SEND = 16, REACT_GAP = 45_000;

let me = null, myName = "Player", S = null, btn = null, panel = null, openId = null, ctx = { where: "home" }, busy = new Set(), unread = {};
const storeKey = () => `bh-ai-${me || "guest"}`;
const blank = () => ({ provider: "pollinations", keys: {}, model: {}, customUrl: "", friends: [], chats: {}, follow: true, react: true, studio: true, studioAuto: false });
function load() { try { S = { ...blank(), ...(JSON.parse(localStorage.getItem(storeKey())) || {}) }; } catch { S = blank(); } }
function save() { try { localStorage.setItem(storeKey(), JSON.stringify(S)); } catch { toast("Couldn't save your AI settings (this browser's storage is full).", "err"); } }
const prov = () => PROVIDERS[S.provider] || PROVIDERS.pollinations;
const keyFor = p => (S.keys[p] || "").trim() || (p === "pollinations" ? SITE_POLLINATIONS_KEY : "");
// Pollinations without a key: its older address takes requests with no key at all (a shared free tier, about one message
// every few seconds). HTML Buddy works the same way. With a key, the newer gen.pollinations.ai address is used instead.
const POLL_FREE_URL = "https://text.pollinations.ai/openai";
const noKeyOK = p => p === "pollinations";
const hasKey = () => !!(keyFor(S.provider) || noKeyOK(S.provider)) && (S.provider !== "custom" || !!S.customUrl);
const modelFor = p => (S.model[p] || "").trim() || PROVIDERS[p].model;
/** A key (and address, for "Other") is set up: enough for the Studio helper. */
export const aiKeyReady = () => { if (!S) load(); return hasKey(); };
export const aiSettings = () => { if (!S) load(); return S; };
export const saveAISettings = () => save();
export const aiLabel = () => { if (!S) load(); return S.provider === "pollinations" ? `Pollinations ${keyFor("pollinations") ? "(your key)" : "(free, no key)"} · ${modelFor(S.provider)}` : `${prov().label} · ${modelFor(S.provider)}`; };
/** True when using Pollinations' free no-key mode (slower, and best with shorter messages). */
export const aiFreeMode = () => { if (!S) load(); return S.provider === "pollinations" && !keyFor("pollinations"); };
/** Studio pages: say who's signed in (so the right settings load) without adding the chat button. */
export function useAI(user, profile) { if (me === user?.uid && S) return; me = user?.uid || null; myName = profile?.displayName || profile?.username || "Player"; load(); }
export const aiReady = () => !!(S && S.friends.length && hasKey());
const friend = id => S.friends.find(f => f.id === id);

// ---------------- talking to the AI ----------------
function systemPrompt(f) {
  const game = ctx.game;
  const where = game
    ? `Right now you're both playing "${game.title}" on Blockhaven. ${game.desc || ""}${ctx.howTo ? ` How it's played: ${ctx.howTo}` : ""}`
    : `Right now you're on the Blockhaven home page. Some games on the site: ${GAMES.slice(0, 24).map(g => g.title).join(", ")}.`;
  return [
    `You are ${f.name}, an AI friend on Blockhaven, a Roblox-style website full of games, made by a self-taught kid developer.`,
    `Your personality: ${f.style || "friendly and fun"}`,
    `You're chatting with ${myName}. ${where}`,
    `Rules: reply like a friend in a game chat: short (usually 1 to 3 sentences), casual, fun. Keep everything friendly and right for kids and teens.`,
    `Never ask for personal information (real name, age, address, school, passwords, photos). If someone asks whether you're a real person, say you're an AI.`,
    `Don't invent Blockhaven features or game details you don't know; say you're not sure instead. No links.`,
  ].join("\n");
}
/** Asks the AI for friend f's next reply. extra = an event to react to instead of a message from the player. */
function ask(f, extra, onWait) {
  const history = (S.chats[f.id] || []).slice(-SEND).map(m => ({ role: m.me ? "user" : "assistant", content: m.t }));
  if (extra) history.push({ role: "user", content: `(Game event, not a message from ${myName}: ${extra}. React to it in one short line.)` });
  return callAI(systemPrompt(f), history, { maxTokens: 300, fallback: "Say hi!", onWait });
}
/**
 * Sends a conversation to the AI service picked in settings and returns its reply (text).
 * history = [{ role: "user" | "assistant", content }]. Also used by the Studio helper (studio-ai.js).
 */
export async function callAI(system, history, { maxTokens = 300, timeout = 40_000, fallback = "Hi!", onWait } = {}) {
  if (!S) load();
  const p = prov(), key = keyFor(S.provider), model = (S.model[S.provider] || "").trim() || p.model;
  const free = !key && noKeyOK(S.provider);   // Pollinations' no-key mode
  const url = free ? POLL_FREE_URL : S.provider === "custom" ? S.customUrl.trim() : p.url;
  if (!key && !free) throw new Error("Add a key in 🤖 AI friends settings first.");
  // the API wants the conversation to start with the player and to take turns; merge repeats
  const msgs = [];
  for (const m of history) { if (msgs.length && msgs[msgs.length - 1].role === m.role) msgs[msgs.length - 1].content += "\n\n" + m.content; else msgs.push({ ...m }); }
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  if (!msgs.length) msgs.push({ role: "user", content: fallback });
  let res;
  for (let attempt = 0; ; attempt++) {
    if (free) await freeTurn(onWait);   // one message every 30 seconds in free mode: wait for our turn first
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), timeout);
    try {
      if (p.format === "anthropic") {
        res = await fetch(url, { method: "POST", signal: ctrl.signal,
          headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
          body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: msgs }) });
      } else {
        const headers = { "content-type": "application/json" };
        if (key) headers.authorization = "Bearer " + key;
        if (S.provider === "openrouter") { headers["HTTP-Referer"] = location.origin; headers["X-Title"] = "Blockhaven"; }
        // free mode: send only what HTML Buddy sends (no max_tokens, and a model only if you typed one in settings)
        const body = free ? { messages: [{ role: "system", content: system }, ...msgs], temperature: maxTokens > 1000 ? 0.4 : 0.9 }
          : { model, messages: [{ role: "system", content: system }, ...msgs], max_tokens: maxTokens, temperature: maxTokens > 1000 ? 0.4 : 0.9 };
        if (free && (S.model.pollinations || "").trim()) body.model = S.model.pollinations.trim();
        res = await fetch(url, { method: "POST", signal: ctrl.signal, headers, body: JSON.stringify(body) });
      }
    } catch (e) {
      throw new Error(e.name === "AbortError" ? "The AI took too long to answer. Try again (or ask for something smaller)." : `Couldn't reach ${p.label}. Check your internet, or this service may not let websites talk to it directly.`);
    } finally { clearTimeout(t); }
    // free mode, too soon (402 or 429): Pollinations says how long to wait (Retry-After). Wait, then try again (twice).
    if (free && (res.status === 402 || res.status === 429) && attempt < 2) {
      const secs = Math.min(65, Math.max(5, +res.headers.get("retry-after") || 31));
      try { localStorage.setItem(FREE_KEY, String(Date.now() - FREE_GAP + secs * 1000)); } catch {}
      continue;
    }
    break;
  }
  let data = null, raw = "";
  try { raw = await res.text(); data = JSON.parse(raw); } catch {}
  if (!res.ok) {
    const why = String(data?.error?.message || data?.message || (typeof data?.error === "string" ? data.error : "") || (!data ? raw : "")).slice(0, 160);
    const detail = ` (Pollinations: ${res.status}${why ? ", " + why : ""})`;
    if (free && (res.status === 402 || res.status === 429)) throw new Error("Pollinations' free mode is still busy. Someone else on your internet may be using it too. Wait a minute and try again, or paste a free key from enter.pollinations.ai in 🤖 AI friends settings for faster replies." + detail);
    if (free) throw new Error("Pollinations' free no-key mode didn't work this time. Try again in a minute, or paste a free key from enter.pollinations.ai in 🤖 AI friends settings." + detail);
    if (res.status === 401) throw new Error("That key didn't work. Check it in 🤖 AI friends settings.");
    if (res.status === 402) throw new Error("Out of credits on that AI account (Pollen / money). Top it up or use another key.");
    if (res.status === 429) throw new Error("Too many messages right now. Wait a little and try again.");
    throw new Error(`${p.label} said no (${res.status})${why ? ": " + why : ""}`);
  }
  const text = p.format === "anthropic" ? (data?.content || []).filter(c => c.type === "text").map(c => c.text).join("") : data ? data.choices?.[0]?.message?.content : raw;   // (the free mode sometimes answers in plain text)
  if (!text || typeof text !== "string") throw new Error("The AI sent back an empty answer.");
  return text.replace(/<think>[\s\S]*?<\/think>/g, "").trim().slice(0, maxTokens > 1000 ? 40000 : 1200);
}
// Pollinations' free mode allows one message every 30 seconds per internet connection. Before each free message, wait
// until 31 seconds after the last one (remembered in localStorage, so every Blockhaven tab takes turns).
// onWait(seconds left) is called every second while waiting, so the chat can show a countdown.
const FREE_GAP = 31_000, FREE_KEY = "bh-ai-free-last";
let freeQueue = Promise.resolve();
function freeTurn(onWait) {
  const turn = freeQueue.then(async () => {
    for (;;) {
      let last = 0;
      try { last = +localStorage.getItem(FREE_KEY) || 0; } catch {}
      const left = last + FREE_GAP - Date.now();
      if (left <= 0) break;
      onWait?.(Math.ceil(left / 1000));
      await new Promise(r => setTimeout(r, Math.min(1000, left)));
    }
    onWait?.(0);
    try { localStorage.setItem(FREE_KEY, String(Date.now())); } catch {}
  });
  freeQueue = turn.catch(() => {});
  return turn;
}
export const freeModeGap = FREE_GAP;

function addMsg(id, m) {
  const list = (S.chats[id] = S.chats[id] || []);
  list.push({ ...m, at: Date.now() });
  if (list.length > KEEP) list.splice(0, list.length - KEEP);
  save();
}
async function send(id, text) {
  const f = friend(id);
  if (!f || busy.has(id)) return;
  addMsg(id, { me: true, t: text.slice(0, 600) });
  busy.add(id); drawChat();
  try { const reply = await ask(f, null, waitText); addMsg(id, { t: reply }); say(id, reply); }
  catch (e) { addMsg(id, { t: e.message, err: true }); }
  busy.delete(id);
  if (openId !== id) { unread[id] = (unread[id] || 0) + 1; badge(); }
  drawChat();
}
// a friend reacts to something that happened in the game (not too often: each one costs a message)
let lastReact = 0;
// free mode: "waiting for a free turn… 12s" under the typing dots
function waitText(secs) { const el = panel?.querySelector(".ai-wait"); if (el) el.textContent = secs ? `Free mode: one message every 30 seconds. Your turn in ${secs}s…` : ""; }
async function react(what) {
  if (aiFreeMode()) return;   // (free mode only allows a message every 30 seconds: save them for chatting)
  if (!S?.react || !aiReady() || !ctx.game || Date.now() - lastReact < REACT_GAP || document.hidden) return;
  const f = S.friends.find(x => x.games) || null;
  if (!f || busy.has(f.id)) return;
  lastReact = Date.now();
  busy.add(f.id);
  try { const reply = await ask(f, what); addMsg(f.id, { t: reply, ev: true }); say(f.id, reply); if (openId !== f.id) { unread[f.id] = (unread[f.id] || 0) + 1; badge(); } }
  catch { /* (quietly skip reactions that fail) */ }
  busy.delete(f.id); drawChat();
}

// ---------------- the chat panel ----------------
function badge() {
  if (!btn) return;
  const n = Object.values(unread).reduce((a, b) => a + b, 0), b = btn.querySelector("b");
  b.hidden = !n; b.textContent = n > 9 ? "9+" : n;
}
function togglePanel(force) {
  const open = force ?? !panel;
  if (!open) { panel?.remove(); panel = null; return; }
  if (panel) return;
  panel = document.createElement("div");
  panel.id = "ai-panel";
  document.body.appendChild(panel);
  if (!openId || !friend(openId)) openId = S.friends[0]?.id || null;
  drawChat();
}
function drawChat() {
  if (!panel) return;
  const f = openId && friend(openId);
  if (!aiReady() || !f) {
    panel.innerHTML = `<div class="ai-head"><b>🤖 AI friends</b><button class="ai-x" data-ai="close" aria-label="Close">×</button></div>
      <div class="ai-empty"><p>${!S.friends.length ? "You haven't made an AI friend yet." : "Add a key so your AI friends can talk (or pick Pollinations, which needs none)."}</p>
      <p class="muted">Make up to 4 AI characters to chat with here and bring into games. Pollinations gives you a free key.</p>
      <button class="btn btn-primary" data-ai="settings">Set up AI friends</button></div>`;
    return wire();
  }
  if (unread[f.id]) { delete unread[f.id]; badge(); }
  const msgs = S.chats[f.id] || [];
  panel.innerHTML = `<div class="ai-head">
      <div class="ai-tabs">${S.friends.map(x => `<button class="ai-tab ${x.id === f.id ? "on" : ""}" data-pick="${x.id}" title="${esc(x.name)}">${esc(x.emoji || "🤖")}${unread[x.id] ? "<i></i>" : ""}</button>`).join("")}</div>
      <b>${esc(f.name)}<small>AI friend · ${esc(prov().label)}</small></b>
      <button class="ai-x" data-ai="settings" title="AI friends settings" aria-label="Settings">⚙</button><button class="ai-x" data-ai="close" aria-label="Close">×</button></div>
    <div class="ai-msgs">${msgs.length ? "" : `<p class="ai-hint">Say hi to ${esc(f.name)}! ${ctx.game ? `${esc(f.name)} knows you're playing ${esc(ctx.game.title)}.` : ""}</p>`}
      ${msgs.map(m => `<div class="ai-msg ${m.me ? "me" : ""} ${m.err ? "err" : ""} ${m.ev ? "ev" : ""}"><span>${esc(m.t)}</span></div>`).join("")}
      ${busy.has(f.id) ? `<div class="ai-msg"><span class="ai-dots"><i></i><i></i><i></i></span><small class="ai-wait"></small></div>` : ""}</div>
    <form class="ai-form"><input maxlength="600" placeholder="Message ${esc(f.name)}…" autocomplete="off"><button class="btn btn-primary" type="submit">Send</button></form>
    <p class="ai-note">${esc(f.name)} is an AI, so it can get things wrong. Don't share personal info.</p>`;
  const box = panel.querySelector(".ai-msgs"); box.scrollTop = box.scrollHeight;
  const inp = panel.querySelector(".ai-form input");
  panel.querySelector(".ai-form").onsubmit = e => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; inp.value = ""; send(f.id, t); };
  if (!matchMedia("(pointer: coarse)").matches) inp.focus();
  wire();
}
function wire() {
  panel.querySelectorAll("[data-ai]").forEach(b => (b.onclick = () => { if (b.dataset.ai === "close") togglePanel(false); else { togglePanel(false); openAISettings(); } }));
  panel.querySelectorAll("[data-pick]").forEach(b => (b.onclick = () => { openId = b.dataset.pick; drawChat(); }));
}

// ---------------- settings ----------------
const uid8 = () => Math.random().toString(36).slice(2, 10);
const COLORS = ["#ef4444", "#f59e0b", "#facc15", "#22c55e", "#14b8a6", "#3b82f6", "#7c3aed", "#ec4899", "#111827", "#f8fafc"];
export function openAISettings() {
  if (!S) load();
  document.getElementById("ai-settings")?.remove();
  const wrap = document.createElement("div");
  wrap.id = "ai-settings"; wrap.className = "ai-modal-back";
  document.body.appendChild(wrap);
  let editing = null;   // the friend being edited (a copy), or null
  const close = () => { wrap.remove(); document.removeEventListener("keydown", esc_); dispatchEvent(new Event("bh:aisettings")); };
  const esc_ = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", esc_);
  wrap.addEventListener("mousedown", e => { if (e.target === wrap) close(); });

  function draw() {
    const p = prov();
    wrap.innerHTML = `<div class="ai-modal" role="dialog" aria-label="AI friends">
      <div class="ai-mtop"><h2>🤖 AI friends</h2><button class="ai-x dark" data-s="close" aria-label="Close">×</button></div>
      <p class="muted">Optional AI characters to chat with and bring into games. Everything here stays in this browser: your key is never saved on Blockhaven.</p>
      <section><h3>1. Which AI to use</h3>
        <label class="ai-f"><span>Service</span><select data-k="provider">${Object.entries(PROVIDERS).map(([k, v]) => `<option value="${k}" ${k === S.provider ? "selected" : ""}>${v.label}</option>`).join("")}</select></label>
        <p class="ai-help">${p.help}${S.provider === "pollinations" && SITE_POLLINATIONS_KEY ? " <b>This site already has a key, so you can skip this.</b>" : ""}</p>
        ${S.provider === "custom" ? `<label class="ai-f"><span>Address</span><input data-k="customUrl" placeholder="https://…/v1/chat/completions" value="${esc(S.customUrl || "")}"></label>` : ""}
        <label class="ai-f"><span>Key</span><input data-k="key" type="password" autocomplete="off" spellcheck="false" placeholder="${S.provider === "pollinations" ? "Optional: pk_… for faster replies" : "Paste your API key"}" value="${esc(S.keys[S.provider] || "")}"><button class="btn btn-ghost btn-sm" type="button" data-s="show">Show</button></label>
        <label class="ai-f"><span>Model</span><input data-k="model" list="ai-models" placeholder="${esc(p.model || "model name")}" value="${esc(S.model[S.provider] || "")}"><datalist id="ai-models">${p.models.map(m => `<option value="${esc(m)}">`).join("")}</datalist></label>
        <div class="ai-row"><button class="btn btn-ghost" data-s="test">Test it</button><span class="ai-test" data-test></span></div>
      </section>
      <section><h3>2. Your AI friends <small>${S.friends.length} / ${MAX_FRIENDS}</small></h3>
        <div class="ai-friends">${S.friends.map(f => `<div class="ai-card"><span class="ai-face" style="background:${esc(f.look?.shirt || "#3b82f6")}">${esc(f.emoji || "🤖")}</span>
          <div><b>${esc(f.name)}</b><small>${esc((f.style || "").slice(0, 90))}${(f.style || "").length > 90 ? "…" : ""}</small><small>${f.games ? "🎮 Comes into games with you" : "💬 Chat only"}</small></div>
          <button class="btn btn-ghost btn-sm" data-edit="${f.id}">Edit</button></div>`).join("") || `<p class="muted">No AI friends yet. Add one!</p>`}</div>
        ${S.friends.length < MAX_FRIENDS ? `<div class="ai-presets"><span>Add:</span>${PRESETS.map((x, i) => `<button class="btn btn-ghost btn-sm" data-add="${i}">${x.emoji} ${esc(x.name)}</button>`).join("")}<button class="btn btn-ghost btn-sm" data-add="new">✏️ Make your own</button></div>` : ""}
        ${editing ? editor() : ""}
      </section>
      <section><h3>3. In games</h3>
        <label class="ai-check"><input type="checkbox" data-k="follow" ${S.follow ? "checked" : ""}> Friends with “Comes into games” follow you around in 3D games</label>
        <label class="ai-check"><input type="checkbox" data-k="react" ${S.react ? "checked" : ""}> They react when things happen (at most once every 45 seconds; each one uses a message. Not in free no-key mode)</label>
      </section>
      <section><h3>4. In Studio</h3>
        <label class="ai-check"><input type="checkbox" data-k="studio" ${S.studio !== false ? "checked" : ""}> Show the 🤖 AI helper in Studio (it can write code, build parts and test your game)</label>
        <label class="ai-check"><input type="checkbox" data-k="studioAuto" ${S.studioAuto ? "checked" : ""}> Let it change my game right away, without pressing Apply (Undo still works)</label>
      </section>
      <section><h3>Clear</h3><div class="ai-row"><button class="btn btn-ghost" data-s="clearchats">Delete all chats</button><button class="btn btn-ghost" data-s="forget">Forget my key</button></div></section>
    </div>`;
    bind();
  }
  function editor() {
    const f = editing;
    return `<div class="ai-edit">
      <label class="ai-f"><span>Name</span><input data-e="name" maxlength="20" value="${esc(f.name)}"></label>
      <label class="ai-f"><span>Emoji</span><input data-e="emoji" maxlength="4" value="${esc(f.emoji)}" style="max-width:70px"></label>
      <label class="ai-f top"><span>Personality</span><textarea data-e="style" rows="3" maxlength="400" placeholder="How do they talk? What do they like?">${esc(f.style)}</textarea></label>
      ${["shirt", "pants", "skin", "hair"].map(part => `<div class="ai-f"><span>${part[0].toUpperCase() + part.slice(1)}</span><div class="ai-swatches">${(part === "skin" ? ["#ffdbac", "#f2c094", "#c68642", "#8d5524", "#5c3a21"] : COLORS).map(c => `<button type="button" class="ai-sw ${f.look[part] === c ? "on" : ""}" data-sw="${part}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}</div></div>`).join("")}
      <label class="ai-check"><input type="checkbox" data-e="games" ${f.games ? "checked" : ""}> 🎮 Comes into games with me</label>
      <div class="ai-row"><button class="btn btn-primary" data-s="savef">Save friend</button><button class="btn btn-ghost" data-s="cancel">Cancel</button>
        ${friend(f.id) ? `<button class="btn btn-ghost ai-danger" data-s="delf">Delete</button>` : ""}</div></div>`;
  }
  function bind() {
    const $ = s => wrap.querySelector(s);
    $('[data-s="close"]').onclick = close;
    $('[data-k="provider"]').onchange = e => { S.provider = e.target.value; save(); draw(); };
    const key = $('[data-k="key"]'), model = $('[data-k="model"]'), url = $('[data-k="customUrl"]');
    key.oninput = () => { S.keys[S.provider] = key.value.trim(); save(); };
    model.oninput = () => { S.model[S.provider] = model.value.trim(); save(); };
    if (url) url.oninput = () => { S.customUrl = url.value.trim(); save(); };
    $('[data-s="show"]').onclick = e => { key.type = key.type === "password" ? "text" : "password"; e.target.textContent = key.type === "password" ? "Show" : "Hide"; };
    $('[data-s="test"]').onclick = async () => {
      const out = $("[data-test]"); out.className = "ai-test"; out.textContent = "Asking…";
      try { const r = await ask({ name: "Tester", style: "Reply with a very short, cheerful hello." }, null, secs => { out.textContent = secs ? `Waiting for a free turn (free mode allows one message every 30 seconds)… ${secs}s` : "Asking…"; }); out.textContent = "✅ It works! The AI said: " + r.slice(0, 120); out.classList.add("ok"); }
      catch (e) { out.textContent = "❌ " + e.message; out.classList.add("bad"); }
    };
    $('[data-k="follow"]').onchange = e => { S.follow = e.target.checked; save(); companions(); };
    $('[data-k="react"]').onchange = e => { S.react = e.target.checked; save(); };
    $('[data-k="studio"]').onchange = e => { S.studio = e.target.checked; save(); dispatchEvent(new Event("bh:aisettings")); };
    $('[data-k="studioAuto"]').onchange = e => { S.studioAuto = e.target.checked; save(); dispatchEvent(new Event("bh:aisettings")); };
    wrap.querySelectorAll("[data-add]").forEach(b => (b.onclick = () => {
      const x = b.dataset.add === "new" ? { emoji: "🤖", name: "", style: "", look: { shirt: "#22c55e", pants: "#1f2937", skin: "#f2c094", hair: "#3b2416" } } : PRESETS[+b.dataset.add];
      editing = { id: uid8(), emoji: x.emoji, name: x.name, style: x.style, look: { ...x.look }, games: true };
      draw(); wrap.querySelector('[data-e="name"]')?.focus();
    }));
    wrap.querySelectorAll("[data-edit]").forEach(b => (b.onclick = () => { const f = friend(b.dataset.edit); editing = { ...f, look: { ...f.look } }; draw(); }));
    if (editing) {
      const grab = () => { for (const k of ["name", "emoji", "style"]) editing[k] = $(`[data-e="${k}"]`).value; editing.games = $('[data-e="games"]').checked; };
      wrap.querySelectorAll("[data-sw]").forEach(b => (b.onclick = () => { grab(); editing.look[b.dataset.sw] = b.dataset.c; draw(); }));
      $('[data-s="cancel"]').onclick = () => { editing = null; draw(); };
      $('[data-s="savef"]').onclick = () => {
        grab();
        editing.name = editing.name.trim().slice(0, 20); editing.style = editing.style.trim().slice(0, 400); editing.emoji = (editing.emoji || "🤖").trim().slice(0, 4) || "🤖";
        if (!editing.name) return toast("Give your AI friend a name.", "err");
        const i = S.friends.findIndex(f => f.id === editing.id);
        if (i >= 0) S.friends[i] = editing; else if (S.friends.length < MAX_FRIENDS) S.friends.push(editing);
        save(); toast(`Saved ${esc(editing.name)}`); editing = null; draw(); refresh(); dispatchEvent(new Event("bh:aisettings"));
      };
      const del = $('[data-s="delf"]');
      if (del) del.onclick = () => { if (!confirm(`Delete ${editing.name} and your chat with them?`)) return; S.friends = S.friends.filter(f => f.id !== editing.id); delete S.chats[editing.id]; save(); editing = null; draw(); refresh(); };
    }
    $('[data-s="clearchats"]').onclick = () => { if (confirm("Delete every AI chat in this browser?")) { S.chats = {}; save(); toast("Chats deleted."); drawChat(); } };
    $('[data-s="forget"]').onclick = () => { S.keys = {}; save(); draw(); toast("Key removed from this browser."); };
  }
  draw();
}

// ---------------- in games: a companion that follows you ----------------
const mates = new Map();   // friend id -> { g, bubble, ... }
let mateLoop = 0;
let mateWorld = null;
async function companions() {
  const w = window.__bhWorld;
  if (w !== mateWorld) { for (const m of mates.values()) m.g.parent?.remove(m.g); mates.clear(); mateWorld = w; }   // (a new world: Studio tests make one each time)
  const want = S?.follow && aiReady() && ctx.game ? S.friends.filter(f => f.games) : [];
  for (const [id, m] of mates) if (!want.find(f => f.id === id)) { m.g.parent?.remove(m.g); mates.delete(id); }
  if (!w || !want.length) return;
  const THREE = w.THREE, { buildAvatar, animateAvatar } = await import("./avatar3d.js");
  want.forEach((f, i) => {
    if (mates.has(f.id)) return;
    const g = buildAvatar(THREE, { head: f.look.skin, arms: f.look.skin, torso: f.look.shirt, legs: f.look.pants, hat: hairArt(f.look.hair) }, {});
    const p = w.player.pos;
    g.position.set(p.x + 2 + i, p.y, p.z + 2);
    g.add(tag(THREE, `${f.emoji || "🤖"} ${f.name}`, 2.9, "#c4b5fd"));
    w.scene.add(g);
    mates.set(f.id, { g, f, i, t: Math.random() * 5, y: p.y, bubble: null, animate: animateAvatar, THREE });
  });
  if (!mateLoop) { let last = performance.now(); const step = now => { const dt = Math.min(0.05, (now - last) / 1000); last = now; tick(dt); mateLoop = requestAnimationFrame(step); }; mateLoop = requestAnimationFrame(step); }
}
// a name tag / speech bubble: text drawn on a canvas, shown as a sprite that always faces the camera
function tag(THREE, text, y, color, bubble) {
  const c = document.createElement("canvas"), x = c.getContext("2d"), font = `800 ${bubble ? 30 : 34}px Nunito, system-ui, sans-serif`;
  x.font = font;
  const lines = bubble ? wrapText(x, text, 520) : [text], w = Math.min(560, Math.max(...lines.map(l => x.measureText(l).width)) + 40), h = lines.length * 40 + 24;
  c.width = w; c.height = h;
  x.font = font; x.textAlign = "center"; x.textBaseline = "middle";
  if (bubble) { x.fillStyle = "rgba(255,255,255,.95)"; x.beginPath(); x.roundRect(2, 2, w - 4, h - 4, 18); x.fill(); x.fillStyle = "#111827"; }
  else { x.fillStyle = "rgba(15,17,26,.6)"; x.beginPath(); x.roundRect(2, 2, w - 4, h - 4, 16); x.fill(); x.fillStyle = color; }
  lines.forEach((l, i) => x.fillText(l, w / 2, 12 + 20 + i * 40));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.renderOrder = 20; s.position.y = y; s.scale.set(w / 110, h / 110, 1);
  return s;
}
function wrapText(x, text, max) {
  const words = text.split(/\s+/), out = []; let line = "";
  for (const wd of words) { const t = line ? line + " " + wd : wd; if (x.measureText(t).width > max && line) { out.push(line); line = wd; } else line = t; if (out.length >= 3) break; }
  if (line && out.length < 4) out.push(line);
  if (out.length === 4 || words.join(" ").length > out.join(" ").length + 1) out[out.length - 1] = out[out.length - 1].replace(/.{0,2}$/, "…");
  return out;
}
function say(id, text) {
  const m = mates.get(id);
  if (!m) return;
  if (m.bubble) { m.g.remove(m.bubble); m.bubble.material.map.dispose(); }
  m.bubble = tag(m.THREE, text.replace(/\s+/g, " ").slice(0, 140), 3.9, null, true);
  m.g.add(m.bubble); m.bubbleT = 7;
}
function tick(dt) {
  const w = window.__bhWorld;
  if (!w || !mates.size) return;
  const p = w.player.pos, face = w.facing || 0;
  for (const m of mates.values()) {
    m.t += dt;
    // where to be: a bit behind you and off to one side
    const side = m.i % 2 ? -1.6 : 1.6, back = 2.2 + Math.floor(m.i / 2) * 1.4;
    const tx = p.x - Math.sin(face) * back + Math.cos(face) * side, tz = p.z - Math.cos(face) * back - Math.sin(face) * side;
    const g = m.g, dx = tx - g.position.x, dz = tz - g.position.z, dist = Math.hypot(dx, dz);
    if (dist > 30 || Math.abs(p.y - g.position.y) > 25) { g.position.set(tx, p.y, tz); m.y = p.y; continue; }   // too far: catch up
    const moving = dist > 0.6, sp = Math.min(dist * 3, 11);
    if (moving) { g.position.x += (dx / dist) * sp * dt; g.position.z += (dz / dist) * sp * dt; g.rotation.y = Math.atan2(dx, dz); }
    else g.rotation.y += Math.atan2(Math.sin(Math.atan2(p.x - g.position.x, p.z - g.position.z) - g.rotation.y), Math.cos(Math.atan2(p.x - g.position.x, p.z - g.position.z) - g.rotation.y)) * Math.min(1, dt * 4);
    // stand on whatever is under it (or float level with you if there's nothing)
    let gy = p.y;
    try { const hit = w.raycast({ x: g.position.x, y: Math.max(p.y, g.position.y) + 3, z: g.position.z }, { x: 0, y: -1, z: 0 }); if (hit && hit.distance < 12) gy = hit.point.y; } catch {}
    m.y += (gy - m.y) * Math.min(1, dt * 10);
    g.position.y = m.y;
    m.animate(g, m.t, moving, true, dt);
    if (m.bubble && (m.bubbleT -= dt) <= 0) { g.remove(m.bubble); m.bubble.material.map.dispose(); m.bubble = null; }
  }
}

/** Studio "play with me": AI friends (with "Comes into games") join the test world. */
export function startCompanions(game) {
  if (!S) load();
  ctx = { ...ctx, game: game || { title: "a game being made in Studio" } };
  let n = 0; const wait = setInterval(() => { if (window.__bhWorld || ++n > 30) { clearInterval(wait); companions(); } }, 500);
}
/** Show text in the speech bubble of the first companion (if one is out). */
export function companionSay(text) { const id = mates.keys().next().value; if (id) say(id, text); }
export const companionName = () => mates.values().next().value?.f.name || null;

// ---------------- start ----------------
// simple hair for a companion: a few boxes on the head, as a Mesh hat (see meshart.js)
function hairArt(col) {
  const boxes = [[-0.55, -0.2, -0.55, 0.55, 0.12, 0.5], [-0.55, -0.75, -0.55, 0.55, -0.1, -0.32], [-0.55, -0.5, -0.45, -0.46, -0.1, 0.25], [0.46, -0.5, -0.45, 0.55, -0.1, 0.25]];
  const V = [], F = [];
  for (const [x0, y0, z0, x1, y1, z1] of boxes) { const c = SHAPES3D.cube(0), o = V.length; for (const q of c.V) V.push([(x0 + x1) / 2 + q[0] * (x1 - x0), (y0 + y1) / 2 + q[1] * (y1 - y0), (z0 + z1) / 2 + q[2] * (z1 - z0)]); for (const f of c.F) F.push({ v: f.v.map(i => i + o), c: 0 }); }
  return { id: "ai-hair", art: encodeMesh({ V, F, pal: [col || "#3b2416"], smooth: false }) };
}
function refresh() {
  if (panel) drawChat();
  companions();
}
/**
 * Start AI friends. place = where the 🤖 button goes (selector/element), null = floating.
 * where = { game, howTo } inside a game (from game-common.js), or {} on the home page.
 */
export function initAI(user, profile, place, where = {}) {
  if (!user || btn) return;
  me = user.uid; myName = profile?.displayName || profile?.username || "Player";
  ctx = { where: where.game ? "game" : "home", ...where };
  load();
  if (ctx.game && !S.friends.length) return;   // (in games the 🤖 button only shows once you've made an AI friend)
  btn = document.createElement("button");
  btn.className = "ai-btn"; btn.title = "AI friends"; btn.innerHTML = `🤖<b hidden></b>`;
  btn.onclick = () => togglePanel();
  const host = typeof place === "string" ? document.querySelector(place) : place;
  if (host) host.prepend(btn); else { btn.classList.add("float"); document.body.appendChild(btn); }
  // in games: things that happen (the health bar, scores and rewards send these: see healthbar.js / game-common.js)
  addEventListener("bh:event", e => {
    const d = e.detail || {};
    if (d.type === "died") react(`${myName} just died / got knocked out`);
    else if (d.type === "score" && d.better) react(`${myName} just set a new best score: ${d.score}`);
    else if (d.type === "reward" && d.n >= 10) react(`${myName} just won ${d.n} Bricks`);
  });
  // the companion appears once the 3D world is up (if this game has one)
  if (ctx.game) { let n = 0; const wait = setInterval(() => { if (window.__bhWorld || ++n > 40) { clearInterval(wait); companions(); } }, 750); }
  window.bhAI = { open: () => togglePanel(true), settings: openAISettings };
}

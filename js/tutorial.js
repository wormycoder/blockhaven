// 📘 First-time walkthrough for every game.
// The first time you play a game, a small card at the top walks you through it, one step at a time.
// It doesn't pause the game: you play while you read. Some steps wait for you to try the thing
// (move, jump, look around, press a key); when you do, the step ticks green and the next one comes up.
// "Skip" ends it straight away, and the ⚙️ settings have a "How to play" button to see it again.
//
// How it knows you're new: you've never played this game before (your profile's "recent" list has no
// entry for it) and you haven't finished or skipped its walkthrough on this device. ?tutorial=1 forces it.
//
// Each step: { t: title, d: text (computer), m: text on phones (optional), do: what to try (optional) }
//   do: "move" | "jump" | "look" | "click" | "key:KeyE" (a key code) | "keys:Digit1,Digit2"

const MOVE = { t: "Walk around", d: "Use <b>W A S D</b> or the <b>arrow keys</b> to walk.", m: "Use the <b>joystick</b> in the bottom left to walk.", do: "move" };
const JUMP = { t: "Jump", d: "Press <b>Space</b> to jump.", m: "Tap the <b>jump button</b> to jump.", do: "jump" };
const LOOK = { t: "Look around", d: "<b>Drag</b> with the mouse (or right-drag) to turn the camera. <b>Scroll</b> to zoom.", m: "<b>Drag</b> on the screen to turn the camera. Pinch to zoom.", do: "look" };
const OBBY_END = { t: "Fell off?", d: "You go back to your last checkpoint. Press <b>R</b> any time to go back yourself." };

export const TUTORIALS = {
  obby: [
    { t: "Welcome to Tower of Lava Obby!", d: "Jump from block to block up the tower. Don't touch the lava." },
    MOVE, JUMP, LOOK,
    { t: "Checkpoints", d: "Touch a flag to save your stage. If you fall, you come back there.", m: "Touch a flag to save your stage. If you fall, you come back there." },
    OBBY_END,
  ],
  candy: [
    { t: "Welcome to Candy Speedway!", d: "Race across the candy course to the finish. Every flag saves your progress." },
    MOVE, JUMP, LOOK, OBBY_END,
  ],
  spiral: [
    { t: "Welcome to Sky Spiral!", d: "Climb the spiral up into the sky. Every flag saves your progress." },
    MOVE, JUMP, LOOK, OBBY_END,
  ],
  _studio: [
    { t: "Welcome!", d: "This game was made by a player in Studio. Explore and reach the finish." },
    MOVE, JUMP, LOOK,
    { t: "Stuck?", d: "Press <b>R</b> to go back to your last checkpoint." },
  ],
  lava: [
    { t: "Welcome to Lava Rising!", d: "The lava keeps rising. Climb as high as you can before it catches you." },
    MOVE, JUMP, LOOK,
    { t: "Orbs help", d: "Grab <b>❄️ orbs</b> to freeze the lava for a moment, and <b>🚀 orbs</b> to jump higher." },
  ],
  tycoon: [
    { t: "Welcome to Brick Factory Tycoon!", d: "Build a factory that makes money for you, then make it bigger." },
    { t: "Walk around", d: "<b>W A S D</b> to walk, <b>Space</b> to jump, drag to look around.", m: "Use the joystick to walk, and drag to look around.", do: "move" },
    { t: "Buy things", d: "Step on a <b>blue pad</b> in your factory and press <b>E</b> to buy what it shows. Droppers make bricks that turn into cash.", m: "Step on a <b>blue pad</b> in your factory and tap the button to buy what it shows." },
    { t: "Grow", d: "Build new floors, hatch eggs for pets that boost you, and come back later: your factory keeps earning." },
  ],
  rain: [
    { t: "Welcome to Block Rain!", d: "Blocks fall from the sky. Dodge them for as long as you can and grab coins." },
    { t: "Move", d: "<b>A / D</b> or the <b>arrow keys</b> move you left and right.", m: "Tap the left or right side of the screen to move.", do: "keys:KeyA,KeyD,ArrowLeft,ArrowRight" },
    { t: "Dash", d: "Press <b>Shift</b> (or double-tap a direction) to dash out of the way.", m: "Double-tap a side to dash.", do: "keys:ShiftLeft,ShiftRight" },
    { t: "Power-ups", d: "Grab power-ups for shields, slow motion and more. Coins add to your score." },
  ],
  colorfloor: [
    { t: "Welcome to Color Floor!", d: "Every round a color is called. Get onto a tile of that color before the others drop away." },
    MOVE, JUMP,
    { t: "Watch the top", d: "The color to stand on is shown at the top of the screen. Last one standing wins." },
  ],
  jet: [
    { t: "Welcome to Jet Brick!", d: "Fly through the gaps and grab coins. Don't crash." },
    { t: "Fly", d: "<b>Hold Space</b> (or hold the mouse button) to fly up. Let go to drop.", m: "<b>Hold</b> anywhere on the screen to fly up. Let go to drop.", do: "jump" },
    { t: "Coins", d: "Every coin you grab adds to your score. Buy a Shield in the Store to survive a crash." },
  ],
  arena: [
    { t: "Welcome to Blitz Arena!", d: "This is the lobby. Walk onto a pad to join a match." },
    MOVE,
    { t: "Pick a mode", d: "<b>Duels</b> are in front, <b>Ranked</b> at the back, and party modes on the sides." },
    { t: "In a match", d: "<b>Click</b> to lock the mouse and aim. Click to shoot, right-click to aim down sights, <b>1 2 3</b> switch weapons.", m: "Drag to aim and tap the fire button to shoot." },
  ],
  garden: [
    { t: "Welcome to Garden Grow!", d: "Plant seeds, let them grow, then harvest and sell for Sheckles." },
    { t: "Walk", d: "<b>W A S D</b> or the <b>arrow keys</b> to walk.", m: "Use the <b>joystick</b> to walk.", do: "move" },
    { t: "Buy seeds", d: "Walk to the <b>Seed shop</b> and buy a seed." },
    { t: "Plant", d: "Walk up to your garden and click a spot to plant the seed.", m: "Walk up to your garden and tap a spot to plant the seed." },
    { t: "Harvest and sell", d: "When a plant is ready, click it to harvest. Sell your crops at the shop. Weather can turn them Gold or Frozen, worth much more!", m: "When a plant is ready, tap it to harvest. Sell your crops at the shop." },
  ],
  brainrot: [
    { t: "Welcome to Brainrot Heist!", d: "Brainrots walk down the red carpet. Buy them, steal them, and keep them in your base to earn cash." },
    { t: "Walk", d: "<b>W A S D</b> or the <b>arrow keys</b> to walk.", m: "Use the <b>joystick</b> to walk.", do: "move" },
    { t: "Get a brainrot", d: "Walk up to a brainrot on the carpet to buy it. It follows you home to your base." },
    { t: "Steal", d: "You can sneak into other bases and carry their brainrots home. Lock your base to keep yours safe!" },
  ],
  pets: [
    { t: "Welcome to Pet Haven!", d: "Hatch a pet, look after it, and decorate your house." },
    { t: "Walk", d: "<b>W A S D</b> or the <b>arrow keys</b> to walk.", m: "Use the <b>joystick</b> to walk.", do: "move" },
    { t: "Get a pet", d: "Go to the <b>Nursery</b> and buy an egg. Look after your pets to hatch it." },
    { t: "Look after it", d: "Do your pet's tasks (food, sleep, play...) to earn Bucks and grow it up." },
    { t: "Your house", d: "Buy furniture and place it in your house. Got a vehicle? Press <b>V</b> to hop on.", m: "Buy furniture and place it in your house." },
  ],
  zombies: [
    { t: "Welcome to Zombie Apocalypse!", d: "Zombies come in waves. Survive as long as you can." },
    MOVE,
    { t: "Aim and shoot", d: "<b>Click</b> to lock the mouse, then move it to aim. Click or hold to shoot. <b>R</b> reloads.", m: "Drag to aim and hold the fire button to shoot.", do: "click" },
    { t: "Better guns", d: "Earn coins for every zombie. Press <b>B</b> for the shop, and <b>1-7</b> to switch guns. <b>Esc</b> frees the mouse.", m: "Earn coins for every zombie and buy better guns in the shop." },
  ],
  casino: [
    { t: "Welcome to Brick Casino!", d: "Bet real Bricks on Coinflip, Blackjack, Roulette, Slots and Crash." },
    { t: "Pick a game", d: "Use the tabs at the top to switch games." },
    { t: "Bet carefully", d: "You can lose Bricks here. Only bet what you're OK losing." },
  ],
  donate: [
    { t: "Welcome to PLS DONATE!", d: "Claim a booth, make a sign, and people can donate Bricks to you." },
    MOVE,
    { t: "Claim a booth", d: "Walk up to a free booth to claim it. Press <b>E</b> at your booth to change your sign.", m: "Walk up to a free booth to claim it, then tap it to change your sign." },
    { t: "Donate", d: "Walk up to other people's booths to donate to them." },
  ],
  boat: [
    { t: "Welcome to Build a Boat!", d: "Build a boat on your plot, launch it, and sail all 20 stages of the river to the treasure." },
    MOVE,
    { t: "Build", d: "<b>Click</b> to put down blocks. Keys <b>1</b>–<b>5</b> pick a tool, <b>B</b> opens the block menu and <b>R</b> turns the block.", m: "Tap to put down blocks. The ⟳ button turns them and 🧱 Blocks picks one." },
    { t: "Drive", d: "Your boat needs a <b>Seat</b> to steer and <b>Motors</b> to go. Press <b>⛵ Launch</b>, then drive with <b>W A S D</b>.", m: "Your boat needs a Seat to steer and Motors to go. Press ⛵ Launch, then drive with the joystick." },
    { t: "Tools", d: "🎨 Paint, 🖌️ Pixel, 📐 Scale, 🪛 Screwdriver, 🛠️ Trowel and 🔺 Vertex change blocks you've placed. <b>Shift+Click</b> or drag a box to pick lots at once." , m: "🎨 Paint, 🖌️ Pixel, 📐 Scale, 🪛 Screwdriver, 🛠️ Trowel and 🔺 Vertex change blocks you've placed. Turn on ▭ Box to drag a box over lots at once." },
    { t: "Shop", d: "Reach river stages for gold, then buy chests full of blocks (or single blocks) in the 🛒 Shop." },
  ],
  orbit: [
    { t: "Welcome to Orbit Idle!", d: "Buy planets that orbit the sun and earn money for you, even while you're away." },
    { t: "Solar flare", d: "Click the <b>sun</b> for a Solar Flare: a burst of extra money.", m: "Tap the <b>sun</b> for a Solar Flare: a burst of extra money.", do: "click" },
    { t: "Grow", d: "Buy new planets and upgrade them to earn faster." },
  ],
  coins: [
    { t: "Welcome to Collect 1M Coins!", d: "Run around and pick up coins. Can you get a million?" },
    MOVE, JUMP,
    { t: "Collect", d: "Walk into coins to pick them up. Buy upgrades to collect faster." },
  ],
  shred: [
    { t: "Welcome to Shred 1B Dollars!", d: "Money rolls into the shredder. Shred a billion dollars!" },
    { t: "Click bills", d: "Click bills on the belt to shred them faster.", m: "Tap bills on the belt to shred them faster.", do: "click" },
    { t: "Turbo and upgrades", d: "Click the shredder for <b>TURBO</b>. Upgrade to bigger bills, faster printing and more belts." },
  ],
  draw: [
    { t: "Welcome to Draw Me!", d: "Take turns drawing a secret word while everyone else guesses it in the chat." },
    { t: "Drawing", d: "When it's your turn, draw the word on the canvas. You score for every correct guess." },
    { t: "Guessing", d: "Type your guess in the chat. Faster guesses score more. You need at least 2 players." },
  ],
  beat: [
    { t: "Welcome to Beat Battle!", d: "Arrows scroll up to the top. Hit them in time with the music." },
    { t: "Hit the notes", d: "Press <b>← ↓ ↑ →</b> (or <b>D F J K</b>) as each arrow reaches the top.", m: "Tap the matching lane as each arrow reaches the top.", do: "keys:ArrowLeft,ArrowDown,ArrowUp,ArrowRight,KeyD,KeyF,KeyJ,KeyK" },
    { t: "Don't miss", d: "Misses cost you health. Beat your rival to win the battle." },
  ],
  night: [
    { t: "Welcome to Night Shift at Bricky's!", d: "Survive the night until 6 AM. The animatronics move when you're not looking." },
    { t: "Doors and lights", d: "<b>Q / E</b> close the doors, <b>A / D</b> turn on the hall lights.", m: "Tap the door and light buttons on each side.", do: "keys:KeyQ,KeyE,KeyA,KeyD" },
    { t: "Cameras", d: "Press <b>Space</b> to check the cameras. Move the mouse to the edges to look around.", m: "Tap the camera button to check the cameras.", do: "jump" },
    { t: "Save power", d: "Doors, lights and cameras use power. If it runs out, you're in trouble!" },
  ],
  tax: [
    { t: "Welcome to Tax Evasion Tycoon!", d: "Make money, buy businesses, and hide your cash from Agent Audit." },
    { t: "Make money", d: "Click your money pile for cash.", m: "Tap your money pile for cash.", do: "click" },
    { t: "Hide it", d: "Buy hiding spots for your money before Agent Audit shows up. Click him to make him trip and run off!", m: "Buy hiding spots before Agent Audit shows up. Tap him to make him run off!" },
  ],
  spin: [
    { t: "Welcome to Spin Clash!", d: "Launch your top into the arena and knock the other one out. First to 3 points wins." },
    { t: "Launch", d: "Press <b>Space</b> to launch (and to use your special).", m: "Tap the launch button.", do: "jump" },
    { t: "Steer", d: "Steer with <b>W A S D</b> or the <b>arrow keys</b>.", m: "Drag on the screen to steer.", do: "move" },
  ],
};

// games whose menus are along the top get the card at the bottom instead
const AT_BOTTOM = new Set(["casino"]);
const isTouch = () => matchMedia("(pointer: coarse)").matches;
const doneKey = id => "bh-tut-" + id;
const seen = id => { try { return localStorage.getItem(doneKey(id)) === "1"; } catch { return false; } };
const markSeen = id => { try { localStorage.setItem(doneKey(id), "1"); } catch {} };
export const tutorialFor = (gameId, isUgc) => TUTORIALS[gameId] || (isUgc ? TUTORIALS._studio : null);

let active = null;
/** Shows the walkthrough for a game if this player is new to it. */
export function maybeTutorial(gameId, profile, { isUgc = false, delay = 1800 } = {}) {
  const steps = tutorialFor(gameId, isUgc);
  if (!steps) return;
  const force = new URLSearchParams(location.search).get("tutorial") === "1";
  const playedBefore = !!profile?.recent?.[gameId];
  if (!force && (playedBefore || seen(gameId))) return;
  setTimeout(() => showTutorial(gameId, steps), delay);
}

/** Shows a walkthrough now (also used by the "How to play" button). */
export function showTutorial(gameId, steps = tutorialFor(gameId, true)) {
  if (!steps?.length) return;
  active?.close(null);
  const box = document.createElement("div");
  box.className = "tut" + (AT_BOTTOM.has(gameId) ? " tut-low" : "");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "How to play");
  document.body.appendChild(box);
  const touch = isTouch();
  // the walkthrough's buttons never take keyboard focus, so Space still jumps instead of pressing "Next"
  box.addEventListener("mousedown", e => { if (e.target.closest("button")) e.preventDefault(); });
  let i = 0, done = false, drag = null;
  const all = [...steps, { t: "You're ready!", d: "Have fun! The ⚙️ settings have a <b>How to play</b> button if you want to see this again.", last: true }];

  function draw() {
    const s = all[i];
    done = false;
    box.innerHTML = `<div class="tut-top"><span class="tut-count">${i + 1} / ${all.length}</span>
        ${s.last ? "" : `<button class="tut-skip" data-tut="skip">Skip tutorial</button>`}</div>
      <h3>${s.t}</h3><p>${(touch && s.m) || s.d}</p>
      ${s.do && !s.last ? `<div class="tut-try"><i></i><span>Try it!</span></div>` : ""}
      <div class="tut-nav">${i ? `<button class="tut-back" data-tut="back">Back</button>` : "<span></span>"}
        <div class="tut-dots">${all.map((_, k) => `<i class="${k === i ? "on" : k < i ? "past" : ""}"></i>`).join("")}</div>
        <button class="tut-next" data-tut="next">${s.last ? "Let's play" : "Next"}</button></div>`;
    box.classList.remove("tut-in"); void box.offsetWidth; box.classList.add("tut-in");
  }
  // the player did what this step asked: tick it, then move on by itself
  function did() {
    if (done) return;
    done = true;
    box.querySelector(".tut-try")?.classList.add("ok");
    const t = box.querySelector(".tut-try span"); if (t) t.textContent = "Nice!";
    const at = i;
    setTimeout(() => { if (active === api && i === at) next(); }, 900);
  }
  const want = () => (done ? null : all[i].do);
  function onKey(e) {
    const w = want(); if (!w || e.repeat) return;
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    const c = e.code;
    if (w === "move" && /^(Key[WASD]|Arrow(Up|Down|Left|Right))$/.test(c)) did();
    else if (w === "jump" && c === "Space") did();
    else if (w.startsWith("key:") && c === w.slice(4)) did();
    else if (w.startsWith("keys:") && w.slice(5).split(",").includes(c)) did();
  }
  function onDown(e) {
    if (box.contains(e.target) || e.target.closest?.("#gamebar, .modal, .modal-back")) return;
    const w = want(); if (!w) return;
    if (w === "click" || (touch && (w === "move" || w === "jump"))) { did(); return; }
    if (w === "jump" && e.button === 0 && /jet/.test(location.pathname)) did();   // (Jet Brick: holding the mouse flies too)
    if (w === "look") drag = { x: e.clientX, y: e.clientY, d: 0 };
  }
  function onMove(e) {
    if (want() === "look" && (drag || document.pointerLockElement)) {
      const dx = drag ? e.clientX - drag.x : e.movementX || 0, dy = drag ? e.clientY - drag.y : e.movementY || 0;
      if (drag) { drag.d += Math.hypot(dx, dy); drag.x = e.clientX; drag.y = e.clientY; if (drag.d > 90) did(); }
      else if (Math.hypot(dx, dy) > 6) did();
    }
  }
  const onUp = () => { drag = null; };
  addEventListener("keydown", onKey, true);
  addEventListener("pointerdown", onDown, true);
  addEventListener("pointermove", onMove, true);
  addEventListener("pointerup", onUp, true);
  function next() { if (i < all.length - 1) { i++; draw(); } else close(true); }
  function close(finished) {
    removeEventListener("keydown", onKey, true); removeEventListener("pointerdown", onDown, true);
    removeEventListener("pointermove", onMove, true); removeEventListener("pointerup", onUp, true);
    box.classList.add("tut-out"); setTimeout(() => box.remove(), 200);
    if (finished !== null) markSeen(gameId);
    if (active === api) active = null;
  }
  box.addEventListener("click", e => {
    const b = e.target.closest("[data-tut]"); if (!b) return;
    if (b.dataset.tut === "next") next();
    else if (b.dataset.tut === "back" && i > 0) { i--; draw(); }
    else if (b.dataset.tut === "skip") close(true);
  });
  const api = { close, next, get step() { return i; }, did };
  active = api;
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.__tut = api;   // (for the automated tests)
  draw();
  return api;
}

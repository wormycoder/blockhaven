// 📰 Updates: the version number, the changelog, the "What's new" pop-up and the "reload for the update" banner.
//
// HOW TO SHIP AN UPDATE: add a new entry at the TOP of UPDATES (bump the version), then upload the site.
//  - Everyone gets a "What's new" pop-up on the home page with every update they missed since they last looked
//    (users/{uid}/seenVersion remembers it; guests use the browser's storage).
//  - Pages that are already open notice by themselves: every minute (and when you come back to the tab) they
//    download this file again and compare its version with the one they started with. If it's newer, a banner
//    says "Update out! Reload to get it". In a game the banner is small and doesn't stop you playing.
import { db, ref, get, update } from "./firebase.js";
import { esc } from "./ui.js";

export const UPDATES = [
  { v: "3.99", date: "2026-12-18", title: "Play offline",
    changes: [
      "🔌 New \"Play offline\" button on the sign-in page. Offline mode never connects to Firebase: no account, and your progress stays on this device.",
      "🔄 Signed in? \"Go offline\" in the menu first copies your Bricks, saves, avatar and Studio projects to this device. When you sign in again, what you did offline is sent to your account.",
      "🎮 Every game works on its own, with every gamepass unlocked and a big pile of Bricks to try things. Games that need other players (Draw Me, PLS DONATE) switch off.",
      "👥 Friends, messages, the marketplace, charts and the richest list are off while you're offline. \"Go online\" in the menu brings you back to your normal account.",
    ] },
  { v: "3.98", date: "2026-12-17", title: "Fewer connections (keeps Blockhaven online)",
    changes: [
      "Tabs nobody is looking at now disconnect after 90 seconds and reconnect on their own when you come back.",
      "If you don't touch anything for 10 minutes, a bar says you went idle. Click it to jump back in.",
      "This keeps more room free for people who are actually playing." ] },
  { v: "3.97", date: "2026-12-17", title: "Customize your home background",
    changes: [
      "New 🎨 Background button on the home page: pick a color, a gradient, or your own photo.",
      "Photos can be darkened and blurred so the games stay easy to read. Your background is saved on the device you set it on." ] },
  { v: "3.96", date: "2026-12-17", title: "Friends, richest players, Winter Brick Fest",
    changes: [
      "Friends playing now: friends who are in a game show up at the top of the home page with a Join button (it takes you to their private server if they're in one).",
      "In-game menu, People tab: press Add friend on anyone you meet, and invite your online friends with one tap. They get a message with a link that takes them straight to you.",
      "Richest players: a top 10 list by Bricks on the home page (guests and staff aren't on it).",
      "Winter Brick Fest (Dec 17 to Jan 5): snow on the home page, a free 200 Brick gift you can claim once, and a shelf of picked games.",
      "New players get a welcome pop-up with three games to try first and a free 150 Brick starter pack." ] },
  { v: "3.95", date: "2026-12-17", title: "Build a Boat fixes, a little better Crash odds",
    changes: [
      "Build a Boat: the cliff cannons and falling rocks kept shooting at you on the end island and blew your boat up before you could reach the chest. Once you make it to the island, it's safe now.",
      "Build a Boat: a Seat with Collision turned off still sits you down when you touch it.",
      "Build a Boat: launching while sitting now finds your seat by its block id, so you stay seated even when hinges, servos or custom wheels split the build into parts.",
      "Build a Boat: in a Pilot Seat, W and S are swapped (W is nose up, S is nose down).",
      "Casino Crash: slightly better odds. The rocket crashes at 1.00x a bit less often (about 1.5% of rounds instead of 2%), and cashing out still pays back a little under what you bet on average, so it can't be farmed for bricks.",
      "The in-game menu is bigger, the button at the top left is just the three lines, and Settings now looks like the rest of the menu (cards with each setting on its own row).",
      "Checked that hinges stay attached, don't jitter and don't fly apart, including long arms, sideways door hinges and two hinges in a row." ] },
  { v: "3.94", date: "2026-12-17", title: "A Menu button in every game",
    changes: [
      "The Leave button is now a ☰ Menu button at the top left of every game. Click it to open a pop-up with tabs.",
      "People tab: see everyone who is in the game with you right now.",
      "Settings tab: all the settings (graphics, shift lock and more) are in here now, so the separate gear button is gone.",
      "Help tab: what the game is about, plus a button to see its walkthrough again.",
      "Leave and Resume buttons at the bottom. Esc closes the menu, and L leaves." ] },
  {
    v: "3.93", date: "2026-12-17", title: "Build a Boat: custom wheels",
    changes: [
      "🛞 Wheels are motors now: stick blocks on the far side of a Wheel (the side that isn't joined to your seat's body) and they spin with it when you press W / S. Build your own big or fancy wheels!",
      "↔️ The wheel's Screwdriver settings have Spin direction (Normal / Reversed) for rolling and custom wheels, and a new Steering option (Normal / Reversed).",
      "⚙️ The Servo looks like a real hobby servo, and Hinges are checked: they spin freely around their pin and stay attached.",
    ],
  },
  {
    v: "3.92", date: "2026-12-17", title: "Goober Grab 3D, new servo look",
    changes: [
      "🟣 New game: Goober Grab 3D! Goobers parade around a spinning belt in a round 3D plaza. Buy them, and they earn cash in your base.",
      "🥷 Sneak into an unlocked rival base, grab a goober and run it home. Bonk thieves with F, and shield your door with L.",
      "✨ Six rarities, upgrades (boots, hammer, stronger lock), and five rivals who buy, steal and chase.",
      "⚙️ Build a Boat: the Servo now looks like a real hobby servo, with a case, mounting tabs, a label, a cable and a white cross horn that turns.",
    ],
  },
  {
    v: "3.91", date: "2026-12-17", title: "The Studio: a full-screen item maker, Orbit Idle fix",
    changes: [
      "🎨 New Studio for Body Paint (Create → Body Paint → Studio): a full-screen editor with a live 3D preview of you.",
      "🖼️ Upload any picture (png, jpg, gif, webp, svg, bmp...) by button, drag and drop, or paste. Put it on any body part: head, torso, arms, legs.",
      "↔️ Move, resize, turn, flip, change opacity and blend mode of every picture. Type exact numbers or just drag the handles.",
      "🖌️ Also: brush, eraser, color picker, shapes, text with fonts and outlines, as many layers as you want, undo and redo, zoom and pan.",
      "🪞 Copy one arm or leg to the other side mirrored in one click, and pick the quality (Light to Ultra).",
      "🪐 Orbit Idle: stardust can no longer reach ∞ and break the game. Numbers stop at a huge cap, upgrades stop at level 600, and a save that already hit ∞ is repaired.",
    ],
  },
  {
    v: "3.90", date: "2026-12-17", title: "Tower of Lava gets the learning buddy, Build a Boat camera",
    changes: [
      "🤖 Tower of Lava Obby now has the learning buddy: click the 🤖 button. It sees the platforms, lava, bounce pads and spinning bars, and goes for the checkpoints in order, learning as it goes (everyone's lessons are shared).",
      "🖱️ Build a Boat: right-click and drag turns the camera like every other game, and your cursor stays visible (no more mouse lock). Shift lock still works if you want it.",
    ],
  },
  {
    v: "3.89", date: "2026-12-17", title: "Brick Tycoon and Orbit Idle: Brick glitches fixed, Orbit slowed down",
    changes: [
      "♻️ Brick Factory Tycoon: a rebirth used to pay 50 x your rebirth count in Bricks, with no end. It now pays 50, 100, 150, then 100 each up to rebirth 25, then 20.",
      "♻️ Brick Factory Tycoon: the Crank counted your rebirth bonus twice, so it paid far too much after rebirths. Fixed. Rebirthing can't fire twice from one click any more, and the Bricks are paid after the save.",
      "🪐 Orbit Idle is much slower now: planets are a bit slower, upgrades and unlocks cost more, Nova Stars give +10% (was +25%) and every Nova Star doubles what the next supernova needs. Solar Flare is x2 with a 25 second recharge, and offline earnings are a quarter speed for up to 4 hours.",
      "🪐 Orbit Idle: the outer-ring bonus now slows down as laps pile up (it used to grow forever), and Bricks from supernovas and milestones are limited so they can't be farmed.",
    ],
  },
  {
    v: "3.88", date: "2026-12-17", title: "Boat: jets that fly straight, motors in the air, admin marketplace removal",
    changes: [
      "🚀 Jet Engines and Thrusters now push dead straight the way they point: no more wobbling or circling. They are also a lot faster (Jet 3x, Super Jet about 3x, Thruster 3x, Super Thruster 3x).",
      "🎈 Motors keep pushing while balloons hold your boat in the air, and balloons no longer slow you down while something is pushing.",
      "🕹️ Pilot Seat: W/A/S/D always rotate it, on land, in water and in the air, with or without engines, even sitting still. Rotation is stronger in water.",
      "🛒 Admins can remove an item from the Marketplace. Everyone who owns it loses it and gets back what they paid (done the next time they are online). This needs the new database rules.",
      "📤 Packed games can now be up to 40 MB (a 23 MB zip becomes about 31 MB once packed, which was over the old limit).",
    ],
  },
  {
    v: "3.87", date: "2026-12-17", title: "Game publishing (getting ready) and bigger uploads",
    changes: [
      "📤 Studio can publish HTML and ZIP games straight onto the site (this turns on once the Publisher Worker is set up). Published games show on the home page.",
      "🔒 Published games always run in a locked frame, even if someone opens their link directly, so a game can never touch anyone's account.",
      "📦 Bigger uploads: up to 80 MB files, and games up to about 25 MB once packed.",
      "🏭 Tycoon: buy several floors at once, with the exact cost shown first.",
      "👑 Admin panel: clearer wording on the Economy reset card.",
    ],
  },
  {
    v: "3.86", date: "2026-12-12", title: "Round wheels and thin portals",
    changes: [
      "🛞 Wheels touch the ground with their round tire now, not a flat invisible box. A car with only one wheel left tips over like it should.",
      "🚙 Monster Wheels: their invisible box now matches the tire you see (4 thick, 8 tall), and they're hollow, so they weigh and float like big rubber tires instead of solid lumps.",
      "🌀 Portals: their invisible box is as thin as the ring (4 × 4 × 1), so they only connect to blocks they really touch.",
    ],
  },
  {
    v: "3.85", date: "2026-12-12", title: "Even bigger Monster Wheels",
    changes: [
      "🚙 Monster Wheels are twice as big again: 8 blocks tall and 6 thick, with bigger treads and spokes. (Monster Wheels on saved builds may need moving apart.)",
    ],
  },
  {
    v: "3.84", date: "2026-12-12", title: "Your own blocks don't hurt you",
    changes: [
      "🛞 Driving or sailing into other blocks of your own build (a loose piece, or bits that broke off) no longer damages anything. Only hitting someone else's boat (players, raiders, targets) does.",
    ],
  },
  {
    v: "3.83", date: "2026-12-12", title: "The White plot stays land",
    changes: [
      "🏝️ The plot at the far end of the river (White team, like the real game) no longer looks flooded when nobody has launched from it. It's grass until someone on that team launches.",
      "🌿 The land around the White team's spawn pads never turns into water.",
      "🤍 Joining a server puts you on the White team unless someone already has it.",
    ],
  },
  {
    v: "3.82", date: "2026-12-12", title: "Solid water really is solid",
    changes: [
      "🧱 Blocks set to \"Solid\" water in the Screwdriver now sit right ON the water like it's land. They no longer sink a little way in, so boats, cars and anything built on top line up properly.",
      "🛞 Wheels set to Solid water drive across the water like a road.",
    ],
  },
  {
    v: "3.81", date: "2026-12-12", title: "Shield bubbles grow",
    changes: [
      "🫧 Shield Generators: the bubble no longer pops out of nowhere. It grows out of the generator's base like a soap bubble (with a little wobble) and shrinks back in when it turns off.",
      "🛡 While it's still growing, it only smashes obstacles as far as it has reached.",
    ],
  },
  {
    v: "3.80", date: "2026-12-12", title: "Pilot seats, engines that stay on, and a physics check-up",
    changes: [
      "🕹️ Pilot Seat: W tips your whole build forward, S tips it back, A/D turn it left and right. While you steer, the build flies straight where the seat faces, whatever the engines are doing.",
      "🔥 Jets and thrusters stay on once you turn them on: press F in a seat (or their own key), click them, or flip a linked Switch. Press again to turn them off. A Button flips them.",
      "🔗 Bind tool: link engines to a Seat (only that seat's key works) as well as Buttons and Switches, and pick the key right after you link them.",
      "🚀 Launching never puts you in a seat or moves you: you stay on the same spot of your build (or in the same seat if you were sitting).",
      "📐 Stretching or moving a block onto yourself puts you on top of it (if it's 1 block high or less) or pushes you out of its nearest side.",
      "🖱️ Ctrl+Click picks more blocks, just like Shift+Click (handy with Shift lock).",
      "🛞 Wheels and Monster Wheels come as Front (turns the way you steer) and Back (turns the other way). Monster Wheels are twice as big and 1.5x thicker.",
      "🌊 The island's water is level with the grass now. Crashing into walls and the ground no longer damages your boat (other boats still do).",
      "🌀 Portals: you come out clear of the exit portal instead of bouncing back and forth, and a portal on your boat no longer sends you to your plot.",
      "⚙️ Physics check-up: motors only push when their propeller is in the water, paddling is slower, less bobbing, big boats collide properly, Bouncy bounces, Ice slides, and fast boats can't skip through walls.",
    ],
  },
  {
    v: "3.79", date: "2026-12-12", title: "Blockbench-style Vertex tool",
    changes: [
      "🔺 The Vertex tool is a real shape editor now. Click a corner to pick it, Shift+Click to pick more, then drag the arrows (or a dot) to move them all.",
      "✂ Split puts a new corner in the middle of each picked edge. Merge squashes picked corners into one. Copy and Paste duplicate corners and their faces.",
      "◼ Make a face through 3 to 8 picked corners, Extrude pulls faces out, Flip turns them inside out, and you can delete corners or faces.",
      "⌨ Keys: Ctrl+C / Ctrl+V, X split, E extrude, F face, M merge, Delete removes corners. Works on blocks, wedges, corners and cylinders.",
    ],
  },
  {
    v: "3.78", date: "2026-12-12", title: "Motor heads fixed",
    changes: [
      "🚤 The Boat Motor and Turbo Motor heads have straight sides and a flat bottom now, with just the top rounded off, like the real ones.",
    ],
  },
  {
    v: "3.77", date: "2026-12-12", title: "Real-looking boat motors",
    changes: [
      "🚤 The Boat Motor looks like Build a Boat's: a red head that fills the block, with a dark navy shaft and a grey 4-blade propeller hanging below it (about 1.3 times your height in all).",
      "🚤 The Turbo Motor too: a white head with a red stripe and red fins, a red and navy shaft, and two spiky propellers. Both propellers spin when you drive.",
    ],
  },
  {
    v: "3.76", date: "2026-12-11", title: "Bigger portals",
    changes: [
      "🌀 Portals are 4 blocks across now, about twice as tall as you, like the real ones.",
    ],
  },
  {
    v: "3.75", date: "2026-12-11", title: "Portals look like the real ones",
    changes: [
      "🌀 Portals are now a thick white octagon frame with dark corner brackets and little yellow lights, and a see-through middle with a glowing dot, like Build a Boat's. Paint the frame to choose which portal goes where.",
    ],
  },
  {
    v: "3.74", date: "2026-12-11", title: "Round portals",
    changes: [
      "🌀 Portals are round rings now, about 1.5 times as tall as you, with a swirling middle on a little stand.",
      "🎨 Use the Paint tool to choose which portal goes where: a portal sends you to another portal of the same color.",
    ],
  },
  {
    v: "3.73", date: "2026-12-11", title: "Build a Boat: real blocks, portals and the Bind tool",
    changes: [
      "🧱 Every material now has the real game's strength: Gold 9, Obsidian 8, Titanium 7, Marble 6, Brick, Coal, Concrete and Neon 5, Metal 4, Bouncy, Ice and Rusted Metal 3, Sand and Stone 2, and Wood, Plastic, Glass, Grass and Fabric 1.",
      "➕ New materials: Brick, Concrete, Coal, Marble, Sand (a heavy counterweight), Grass, Fabric, Rusted Metal and Toy Block. Diamond is now Titanium, and Rubber is now the Bouncy block (you bounce on it). Ice is slippery to walk on.",
      "🌀 Portals: walk or sail into one and come out of the other portal of the same color. Paint them to pair them up.",
      "🔗 New Bind tool (key 0): give cannons, motors, engines, thrusters, balloons, lamps and shield generators a key, or link them to a new Button (works while you hold it) or Switch (on/off).",
      "💡 New blocks: Lamp, Shield Generator (a bubble that smashes obstacles), Flag and Chair.",
      "✨ Blocks look better: metals, gold and glass shine, and each material has its own finish. The block menu shows a real 3D picture of every block.",
    ],
  },
  {
    v: "3.72", date: "2026-12-11", title: "Spawn pad tiles fixed",
    changes: [
      "🟦 Each spawn pad now has 8 bigger, flatter tiles in your team's color instead of 12 small raised ones, like the real game.",
    ],
  },
  {
    v: "3.71", date: "2026-12-11", title: "Real-looking spawn pads",
    changes: [
      "🟦 The spawn pads look like Build a Boat's now: a sandy middle ringed by 12 square tiles in your team's color, on a pale circle in the grass.",
    ],
  },
  {
    v: "3.70", date: "2026-12-11", title: "Thick trees at spawn, calmer colors",
    changes: [
      "🌳 Big thick trees with blocky leaf clumps stand round every team's spawn pads, like the real game. Their trunks are solid.",
      "🎨 The spawn island's colors are toned down to match Build a Boat: deeper greens, softer purples, a dusty path, and slightly softer lighting.",
    ],
  },
  {
    v: "3.69", date: "2026-12-11", title: "A fuller spawn island",
    changes: [
      "🌲 A thick forest of pines and round trees fills everything outside the team areas: behind the walls, round the edges and at the far end.",
      "🌿 Inside each team area: big pale ferns, purple bushes, flower patches, grass tufts, rocks and small trees along the walls.",
      "🟩 Patches of lighter and darker grass, so the ground isn't one flat green.",
    ],
  },
  {
    v: "3.68", date: "2026-12-11", title: "Giant trees by the stage gates",
    changes: [
      "🌳 The pines beside each stage gate are now huge, thick trees: striped bark, roots flaring at the bottom, vines with leaves, and big leaf clumps where they reach the roof.",
    ],
  },
  {
    v: "3.67", date: "2026-12-11", title: "Stage gates fit in",
    changes: [
      "⬛ The dark stage gate only covers the water now, not the whole canyon.",
      "🌲 Tall pines in each stage's colors stand on the cliffs on both sides of every gate, so it blends in.",
    ],
  },
  {
    v: "3.66", date: "2026-12-11", title: "Wider, longer stages and dark stage gates",
    changes: [
      "🌊 Every stage is twice as wide again (the water too) and 1.4x longer. The river by the plots is twice as wide as well.",
      "⬛ The colored arch and sign at the start of each stage are gone. Instead there's a dark grey wall from the water all the way up to the roof. You sail straight through it (no collision).",
      "🪨 More obstacles, mines, geysers and roof supports, spread out to fill the bigger stages.",
    ],
  },
  {
    v: "3.65", date: "2026-12-11", title: "Themed roof supports, and roofs you can pass through",
    changes: [
      "🏛️ Every stage's roof is held up by supports that fit its theme: giant trees with hanging vines, huge pines, stacked boulders, ice pillars with icicles, steel girders, coral, glowing lava columns with magma drips, ship masts with sails, and giant crystals. Each one has a brace reaching out over the river.",
      "🎨 The roof's colors and the forest on top match the stage too (snowy, ashy, crystal...).",
      "👻 Roofs have no collision now: you can fly through them. Flying above them still means you skipped the stage.",
    ],
  },
  {
    v: "3.64", date: "2026-12-11", title: "Bigger river stages, roofs, and no gold for flying over",
    changes: [
      "📏 Every river stage is twice as big: twice as wide, twice as long and with cliffs twice as tall. Obstacles, mines, geysers and decorations spread out to fill them.",
      "🌲 Each stage has a floating forest roof high above it, like the real game. It's solid and casts no shadow, so the river stays bright.",
      "🚫 Flying over a stage doesn't pay any more. A stage only counts if you go through most of it in the river channel, under the roof. Skipped stages say so, don't give gold, and don't count for the leaderboard.",
      "🔒 The treasure chest only opens if you went through at least 15 of the 20 stages.",
    ],
  },
  {
    v: "3.63", date: "2026-12-11", title: "Build a Boat's spawn island, rebuilt from real screenshots",
    changes: [
      "🏝️ The spawn island now floats in the sky like the real one: no sea, clouds below, a dark underside, and falling off the edge drops you into the void.",
      "🌊 The river runs down the middle with 3 plots on each side touching it and the 7th at the river's end.",
      "🧱 Each team's area has tall dark red walls with blocky green tops, and the island's edge is a ring of red-brown cliffs covered in pine trees.",
      "🟦 Behind your plot a sandy path splits into 3 round spawn pads in your team's color, with blocky bushes and little lanterns around them. You spawn on the middle pad.",
      "🌲 Hundreds of low-poly pine trees and purple bushes, drawn in a way that costs almost no extra lag.",
      "🏟️ Sandbox and Raider Battle moved further away (each has its own sea), so they don't show on the horizon.",
    ],
  },
  {
    v: "3.62", date: "2026-12-11", title: "Build a Boat has a blue sky again",
    changes: [
      "☀️ The sky was black for most people (it was further away than the view distance, so it got cut off). It's blue now on every graphics setting, with the sun and bright white clouds.",
      "🌳 Removed the made-up team marker (the trunk with two orbs) and the blank sign behind each plot. Your team color is on the plot's rim and the flag.",
    ],
  },
  {
    v: "3.61", date: "2026-12-11", title: "The spawn island, redone from the real one",
    changes: [
      "🧱 The made-up stepped hills are gone. The scenery now follows the real Build a Boat spawn: rocky cliffs between the plot rows and along the edges, a temple on a cliff, a pillar ringed by trees, and small sand islands with flowers out in the water.",
      "🚩 Each team has a tall flagpole, the paths to the plots are cobblestone, and there's a forest, flowers and boulders on the open ground.",
    ],
  },
  {
    v: "3.60", date: "2026-12-11", title: "A spawn island that isn't flat",
    changes: [
      "⛰️ The spawn island has real hills now: two big grassy hills with ramps up and trees on top, rocky ridges at the edges, little dunes you can run over between the plots, boulders and palm trees everywhere.",
      "🟨 The isolation wall is yellow.",
    ],
  },
  {
    v: "3.59", date: "2026-12-11", title: "Build a Boat: huge plots, jetpack, shift lock and way less lag",
    changes: [
      "📐 Every plot is twice as big each way: 96 wide and 200 long. The island grew to fit, with palm trees, beach umbrellas and a tent in each team's color.",
      "💧 Screwdriver: every block now has a Water setting. Normal (floats and sinks, with a Floatiness slider up to 1000%), Solid (water is like land, the block can't go under) or Ignore (no floating, no drag: the block acts like water isn't there).",
      "🧍 You're slimmer (0.7 blocks wide) so you fit through 1-block gaps, and you crouch by yourself under a 1-block ceiling (or hold C). You jump 3 blocks high now.",
      "🚀 Jetpack in the Shop (400 coins): jump, then hold Space to fly up. About 5 seconds of fuel, and it refills on the ground. Good for tall builds.",
      "🔒 Shift lock: tap Shift. The mouse hides and the camera moves without right click, over your shoulder. On foot it turns you the way you look. In any seat (boat, plane or car) it never turns anything.",
      "🛡️ Isolation is a wall now. Nobody gets hurt or sent to their plot: anyone inside who isn't on your team is moved just outside, and a boat keeps its turn, speed and passengers.",
      "⚡ Much less lag with lots of cannons and blocks: cannonballs and explosions only check the blocks next to them, big volleys make one bang instead of a hundred, and cannons and seats draw with far fewer parts.",
    ],
  },
  {
    v: "3.58", date: "2026-12-11", title: "Spectating tells the truth",
    changes: [
      "🎥 The Online tab only shows 🎥 Spectate for games that can be spectated. Other games say \"no spectating here\".",
      "👻 If you open a spectate link in a game that can't show other players, the bar now says so instead of waiting forever.",
    ],
  },
  {
    v: "3.57", date: "2026-12-11", title: "The buddy now teaches itself",
    changes: [
      "🤖 The AI friends are gone. In 3D games you now get a Buddy that learns to play by itself: it tries, falls, and tries again, using a small brain that improves with practice",
      "🌐 Every player's Buddy shares one brain per game, so everything it learns on anyone's screen makes everyone's Buddy better",
      "🧠 Press the 🤖 button in a game to watch what your Buddy sees (its eyes are drawn in the world), the odds of each move and what it's thinking. It only works that out while you're watching",
      "🎮 Works in games that use Blockhaven's 3D engine (Lava Rising, Coins, Tycoon, Zombies, Donate and games made in Studio). Account menu → Learning buddy renames it or turns it off",
    ],
  },
  {
    v: "3.56", date: "2026-12-11", title: "Ko-fi purchases",
    changes: [
      "🧱 Brick packs on Ko-fi: 20,000 for $1, 50,000 for $2 and 100,000 for $3. Bought it? Press \"I bought something\" on the home page and pick it. An admin or mod checks the payment and adds the Bricks to your account",
    ],
  },
  {
    v: "3.55", date: "2026-12-11", title: "Support Blockhaven",
    changes: [
      "💙 New Support Blockhaven card on the home page, with a link to the Ko-fi page. Totally optional, and thank you if you do!",
    ],
  },
  {
    v: "3.54", date: "2026-12-11", title: "Vehicle blocks + a suggestion box",
    changes: [
      "🌊 Build a Boat, Screwdriver: \"Stands on water\" lets blocks sit on top of the water like it's solid ground, and Floatiness (0% to 500%) changes how much a block floats",
      "🔥 New engines: Jet Engine and Super Jet Engine (faster than any motor), Thruster and Super Thruster (the fastest things in the game, but they wobble all over the place)",
      "🕹️ Pilot Seat: steer anywhere, even in the air (A/D turn, E nose up, Q nose down). Without one, engines can't be steered in the air",
      "🛞 Wheels: Classic Wheel, Wheel and Monster Wheel roll the way they point when they touch the ground. Wheels and Monster Wheels steer from the new Car Seat. The Screwdriver sets torque, speed and spin direction",
      "⚙️ Servo: whatever is on its plate turns with A/D from any seat, up to its max turn. The Screwdriver sets torque, speed, max turn and direction",
      "🔩 Hinge: whatever is on its pin spins freely",
      "🌀 Suspension: place the bottom end, then the top end, and a real spring joins them. The Screwdriver sets its power and max length",
      "💡 Suggestion box on the home page: tell the owner what you'd like added next",
    ],
  },
  {
    v: "3.53", date: "2026-12-11", title: "Bigger balloons",
    changes: [
      "🎈 Build a Boat: use the Scale tool on balloons. A bigger balloon is bigger in the sky and pulls your boat up harder",
      "A balloon lifts by its size: twice as big in every direction lifts 8 times as much (and uses 8 balloon blocks)",
    ],
  },
  {
    v: "3.52", date: "2026-12-11", title: "3D Accessories for any body part",
    changes: [
      "🧊 New in the Marketplace: 3D Accessories. Make them with 3D Blocks or 3D Mesh and wear them anywhere: back, shoulders, neck, chest, torso, waist, hands, feet, face or head",
      "Pick where it goes and how big it is while you make it, and see it on your avatar in 3D right away",
      "Wear several at once: they're in Avatar → 3D Gear → Accessories, and show in every 3D game",
    ],
  },
  {
    v: "3.51", date: "2026-12-11", title: "Loop part of an animation",
    changes: [
      "🔁 Animation Editor: an animation can loop just a part of itself. It plays from the start once, then repeats the part forever (like raising an arm, then waving it over and over)",
      "Pick keyframes and press 🔁 Loop picked, or choose Loops → A part and drag the green handles on the timeline",
    ],
  },
  {
    v: "3.50", date: "2026-12-11", title: "Chest and torso 3D gear",
    changes: [
      "🧊 3D gear has two new spots: Chest (on the front of your chest) and Torso (replaces just your torso, instead of your whole body)",
    ],
  },
  {
    v: "3.49", date: "2026-12-11", title: "Custom tags",
    changes: [
      "🏷️ The owner can give anyone a tag next to their name, in any words and any color (Admin → Tags)",
      "Tags show in chat, DMs, friends, profiles, the Players lists and over people's heads in games",
    ],
  },
  {
    v: "3.48", date: "2026-12-11", title: "Weekly promotion price, owner payouts",
    changes: [
      "📣 The price to promote a game goes back to 5,000 Bricks every Monday at midnight (Pacific time). The game in the spot stays until someone takes it",
      "💰 The owner can now choose who gets the Bricks when someone buys something: the creator's % and a % for each person (Admin → Payouts)",
      "Promotions can pay the owners too, if the owner turns that on",
    ],
  },
  {
    v: "3.47", date: "2026-12-11", title: "Build a Boat: no more lag",
    changes: [
      "⚡ Build a Boat stays smooth with thousands of blocks: each boat's blocks are drawn as a few big pieces instead of one piece per block (a 3000-block boat went from about 9000 draws per frame to under 200)",
      "The treasure ruin is drawn in far fewer pieces too",
      "Building, deleting, painting and moving blocks work the same as before",
    ],
  },
  {
    v: "3.46", date: "2026-12-11", title: "Lost treasure, isolation and co-owner",
    changes: [
      "🏴‍☠️ Build a Boat: the end of the river is a lost treasure ruin: a broken gate, old pillars with torches, a shipwreck, gold piles, gems, a waterfall and light from the sky",
      "The treasure chest has a rounded lid and floats on an altar. Opening it shakes the chest, bursts the lid open and shoots a gold beam into the sky with a fountain of coins",
      "🔒 Isolation: turn it on and nobody outside your team can come onto your plot. Anyone already on it is sent back to their own plot",
      "💥 Cannon hits on other players' sailing boats always count now, and every block that takes damage flashes red",
      "🪑 Other players now see you sitting when you sit on a seat on your plot",
      "💾 Save / Load: Update saves your plot over a save you already have",
      "⚙️ Build a Boat has the same Graphics settings as the other games: resolution, frame rate, FPS, shadows, detail, view distance, textures and more",
      "🤝 RealHumanName has a co-owner tag",
    ],
  },
  {
    v: "3.45", date: "2026-12-11", title: "Balloons sit in the middle",
    changes: [
      "🎈 Build a Boat: balloons (and other small blocks) go in the middle of the spot you point at, not on its corner",
      "The block menu stops above the chat box (it scrolls) instead of going behind it",
    ],
  },
  {
    v: "3.44", date: "2026-12-11", title: "Vertex arrows, safer saves, owner tag",
    changes: [
      "🔺 Vertex tool: click a corner dot to pick it, then drag the Trowel-style arrows to move it",
      "💾 Build a Boat keeps a backup of your save. If your save ever goes missing or breaks, your boat comes back from the backup",
      "Boats from the old Build a Boat (before 3.36) are brought over if you haven't played the new one yet: the first on your plot, all of them in Save / Load",
      "👑 Worm's tag says \"owner\" now",
    ],
  },
  {
    v: "3.43", date: "2026-12-11", title: "Vertex tool, pixel art and clickable balloons",
    changes: [
      "🔺 Vertex tool: drag a block's corners to reshape it, like in Blockbench",
      "🖌️ Pixel tool: paint pixel art right onto any side of a block, with pen, eraser, fill and color pick, and choose 4, 8, 16 or 32 pixels per side",
      "🎈 Balloons are small white blocks now. Click one to let its balloon out on a string (or back in). F in a seat still does all of them",
      "The block menu opens by itself with the Build tool and closes when you pick another tool or open another menu",
      "Gold only comes from reaching stages now (more for later stages), not from smashing obstacles",
      "Stage arches don't block boats anymore",
    ],
  },
  {
    v: "3.42", date: "2026-12-11", title: "A much more dangerous river",
    changes: [
      "⛵ Build a Boat: rocks fall from the cliffs from stage 2 (a red ring shows where)",
      "💣 Floating mines from stage 4, 🌀 whirlpools from stage 8 that pull you in and chew up blocks",
      "🎯 Cannons on the cliffs shoot at you from stage 10, and 🌋 lava geysers blast up in the lava canyon",
      "The current gets faster every stage, and obstacles hit harder further down",
    ],
  },
  {
    v: "3.41", date: "2026-12-11", title: "Camera passes through your own blocks",
    changes: [
      "⛵ Build a Boat: the camera goes through your own plot and boat, so standing inside your boat doesn't pull the camera in. It still stops at walls, rocks and other players' boats",
    ],
  },
  {
    v: "3.40", date: "2026-12-11", title: "Bigger blocks cost more and are stronger",
    changes: [
      "⛵ Build a Boat: a block uses as many blocks as its size holds (width × height × length, rounded up, at least 1)",
      "Stretching a block takes the extra blocks from your inventory, and shrinking it gives them back",
      "Bigger blocks are stronger by the same amount (a 2×2×2 wood block has 8× the health)",
      "Press = to zoom the camera in one step and - to zoom out",
    ],
  },
  {
    v: "3.39", date: "2026-12-11", title: "Drag handles for the Trowel and Scale tool",
    changes: [
      "🛠️ Trowel: drag the arrows sticking out of your selection to move it. In ⟳ Rotate, drag a ring to turn it around that axis",
      "Blocks can now be turned to any angle (15° steps with Snap on, any angle with Snap off)",
      "📐 Scale: drag a ball on any side of a block to stretch it that way",
      "✋ Hand: drag with the left mouse button to look around. Holding the right mouse button still turns the camera with any tool",
    ],
  },
  {
    v: "3.38", date: "2026-12-11", title: "Bigger Build a Boat plots, no grid",
    changes: [
      "⛵ Build a Boat plots are bigger again: 48 × 100, still with no height limit",
      "The grid lines on your plot are gone. Blocks you place still snap to the grid",
      "🛠️ Trowel has a Snap to grid switch: turn it off to drag blocks anywhere, not just onto grid spots",
      "Scale tool and block sizes now go up to 100",
    ],
  },
  {
    v: "3.37", date: "2026-12-10", title: "Build a Boat's real start island",
    changes: [
      "⛵ Build a Boat's start island now looks like the real one: a river down the middle with 3 plots on each side and 1 at the far end",
      "Plots are much bigger (32 × 80) and you can build as high as you want",
      "Launching turns your plot's grass into flowing water that carries your boat into the river (no teleporting)",
      "Team trees and banners at each plot, brown paths, bushes and purple flowers",
      "🎧 The headphones (like Grandpa Gamer's) now go over the head ear to ear instead of sideways",
    ],
  },
  {
    v: "3.36", date: "2026-12-10", title: "Build a Boat rebuilt: real physics, a long river and Build a Boat tools",
    changes: [
      "⛵ Build a Boat is now Worm's Block Boat: every block floats or sinks by its weight, motors push, balloons lift, and broken pieces fall off",
      "One long straight river: 20 stages through 10 themes (meadow, log jam, frozen river, scrap yard, coral reef, lava canyon, pirate cove, crystal caves…)",
      "Obstacles everywhere (bushes, logs, ice, crates, magma, TNT barrels, boulders, crystals, gold rocks), and walls across the river to smash through. Breaking them pays gold",
      "Cannons break obstacles and other players' boats (not your teammates')",
      "Everyone gets their own colored team plot, side by side",
      "New tools: 🎨 Paint, 📐 Scale (any size, decimals too), 🪛 Screwdriver (see-through, collision, anchored, shadow, glow) and 🛠️ Trowel (move, turn, copy)",
      "Select lots of blocks with Shift+Click, or drag a box across the screen (hold Shift to add more boxes)",
      "New blocks: Ice, Rubber, Pontoon, Spike, Obsidian, Turbo motor and Diamond, a Mythic Chest, and buying single blocks",
      "Your Blockhaven avatar, textures, sparkly water, sounds, and touch controls on phones. Saves go to your account; old Build a Boat gold comes with you (up to 10,000)",
    ],
  },
  {
    v: "3.35", date: "2026-12-10", title: "A simpler home page, and promote your game to the top",
    changes: [
      "The home page shows Continue playing (one row) and then Popular: every game, the most played first",
      "📣 Promote your game: pay 5,000 Bricks to put it in the big spot at the top of the home page",
      "It stays there until someone pays at least 500 Bricks more than the last person",
    ],
  },
  {
    v: "3.34", date: "2026-12-10", title: "Studio thumbnails aren't black anymore",
    changes: [
      "📷 “Use current view” in Studio takes a real picture on every computer. On some (like Chromebooks) it used to come out completely black",
      "Uploaded 3D HTML games get proper thumbnails too",
    ],
  },
  {
    v: "3.33", date: "2026-12-10", title: "12 ready-made characters, and a hand crank that really cranks",
    changes: [
      "Avatar → Characters: 12 whole looks you can put on in one tap, 6 cool and 6 funny (Lawn Boss, Code Wizard, Banana Buddy, Traffic Cone...)",
      "New 3D gear: Worm Buddy, Monocle, Bow Tie, Leaf Blower, Watering Can, Laptop and a Rubber Chicken",
      "Brick Factory Tycoon: the Hand Crank is a real machine now. The handle turns, gears spin, the flywheel spins, steam puffs out, and your character turns it with their arm",
      "Long names in the Avatar editor wrap instead of being cut off, and the upload button in Create Experience reads properly",
    ],
  },
  {
    v: "3.32", date: "2026-12-10", title: "Announcements, and a small tag for the person who made Blockhaven",
    changes: [
      "📢 Announcements from Worm now show at the top of the screen, on the home page and in games. Close one and it stays closed",
      "Worm's name has a small 🛠 dev tag in chat, DMs, profiles and over his head in games, so you know it's really him",
      "Worm can message anyone (not just friends), and you can reply to him",
      "Game chat and DMs are saved, and Worm can check them to keep Blockhaven safe",
    ],
  },
  {
    v: "3.31", date: "2026-12-10", title: "AI friends and an AI helper in Studio (optional)",
    changes: [
      "Make up to 4 AI friends in the account menu (🤖 AI friends): pick a personality and a look, then chat with them from the 🤖 button",
      "In 3D games your AI friends walk next to you, talk in speech bubbles, and react when you die, win Bricks or set a best score",
      "Studio has a 🤖 AI helper that can write scripts, build parts, change settings and explain how it all works",
      "🧪 Test it for me: it plays your game, reads the Output, checks every jump can be reached, and fixes what's broken",
      "🎮 Play with me: test your game with your AI friend, and the helper looks at any errors that show up",
      "No key needed: it uses Pollinations' free mode right away. Paste a free Pollinations key (or your own OpenAI, OpenRouter or Claude key) for faster replies. Keys stay in your browser",
    ],
  },
  {
    v: "3.30", date: "2026-12-10", title: "A health bar, like Roblox",
    changes: [
      "Every game where you play a character has a health bar at the top, like Roblox's: green when you're healthy, red when you're not",
      "It empties when you die and fills up again when you respawn",
      "Studio games with Lua scripts: Humanoid.Health, MaxHealth and TakeDamage move the bar",
      "Zombie Apocalypse now uses it for your health",
    ],
  },
  {
    v: "3.29", date: "2026-12-07", title: "Upload HTML and Scratch games to Studio",
    changes: [
      "Upload a game you made somewhere else: an .html file, a .zip of an HTML game, or a Scratch .sb3 project",
      "Zips are packed into one page (pictures, sounds, scripts and all), so multi-file games just work",
      "Scratch games play with TurboWarp's player, with a green flag and a stop button",
      "Test it, give it a description and a thumbnail, then publish it to the home page like any Studio game",
      "Uploaded games run in a locked box, so they can't touch anyone's account or Bricks. Their saves still work",
    ],
  },
  {
    v: "3.28", date: "2026-12-06", title: "A walkthrough for every game",
    changes: [
      "The first time you play a game, a short walkthrough shows you how it works, one step at a time",
      "Some steps wait for you to try it (walk, jump, look around, press a key) and tick green when you do",
      "Skip it any time. Want it again? ⚙️ Settings → How to play",
    ],
  },
  {
    v: "3.27", date: "2026-12-06", title: "Faster Body Paint, make-your-own 3D gear, new thumbnails",
    changes: [
      "Body Paint is much lighter: it only redraws when something changes, and painting updates just the pixels you touch",
      "Body Paint has a 3D brush outline in your color, a Grid, a Swap color tool, Shift-click lines, Alt-click to pick a color, brush size 5 and [ ] keys",
      "Avatar → 3D Gear → My uploads → Make one with points: build your own backpack, hat or pet out of points and faces. No Blockbench needed",
      "Every game has a new thumbnail: real scenes with players doing the thing the game is about, and no big title text",
    ],
  },
  {
    v: "3.26", date: "2026-12-06", title: "Studio: one game, two modes, and Mesh art",
    changes: [
      "Switch any game between Beginner and Advanced at the top of Studio. Your parts, scripts and GUIs come with you",
      "Mesh art: build your own 3D models out of points and faces (extrude, cut up, soften, mirror, paint), in Studio and as 3D Mesh hats in the Marketplace",
      "Shift-click to pick lots of parts, then move, copy, group or delete them together",
      "Ctrl+C and Ctrl+V copy and paste, even between games and modes. Copies land in the same spot and stay picked",
      "Middle-drag pans the camera in every direction",
      "The numbers on the right update while you drag, and typing in them moves the part straight away",
    ],
  },
  {
    v: "3.25", date: "2026-12-06", title: "A cleaner home page",
    changes: [
      "The newest updated game is shown big at the top, with a Play button",
      "Games are sorted onto shelves by what you do in them",
      "Game tiles only show real numbers (players and rating) instead of dashes and zeros",
      "What's new is a short list now, and the site uses the same rounded font as the game logos",
    ],
  },
  {
    v: "3.24", date: "2026-12-06", title: "Build a Boat: smash everything + a new harbour",
    // (feature: the game shown big at the top of the dashboard, with one plain line about what changed)
    feature: { game: "boat", line: "The river is full of obstacles to smash now, and the new harbour has a shop, upgrades, quests and a daily chest." },
    changes: [
      "💥 No more dodging: the river is now packed with obstacles that break your boat when you hit them, and they take damage too. They shrink and show a health bar until they break, and every one drops gold",
      "🪨 Each stage has its own obstacles: bushes, rocks, log walls, ice, scrap, coral, magma (burns wood!), crates, TNT barrels that blow up their neighbours, boulders and crystals, plus rare gold rocks worth a lot",
      "🏘️ The spawn is now a harbour: a brick plaza with a fountain, a lighthouse, stalls, lamps, flowers, a welcome arch and a little sailboat, with hills and snowy mountains behind",
      "🛒 4 stalls (walk up and press F): Block Shop, ⚙️ Upgrades (hull, ram power, engine, treasure hunter, coin magnet: 5 levels each), 📜 Quests (3 at a time, they get harder and pay more) and a 🎁 Daily Chest with a streak bonus",
      "🧱 New blocks: Spike (a ram: hits 7× harder), Pontoon (a tough float) and Diamond (the toughest block)",
      "🪙 Rows of gold coins float down the river to steer through",
      "⚖️ New boat physics: heavy boats speed up and turn slowly but hit harder, and your boat sits lower in the water the closer it is to sinking",
      "🧍 You don't glitch on your boat any more: the engine now carries you with whatever moving part you stand on, and jumping off keeps the boat's speed so you land back on it",
      "🎬 Animation editor: with several keyframes picked, the sliders and buttons now change all of them together (each keeps its own pose), even if you change them while it's playing",
    ],
  },
  {
    v: "3.23", date: "2026-12-05", title: "Build a Boat: 10 wild stages",
    changes: [
      "⛵ The river is now 10 themed stages: Meadow Creek, Rocky Rapids (the current pushes you!), Log Jam, Frozen River, Hammer Falls, Whirlpool Bay, Lava Canyon, Cannon Cove, Boulder Pass and The Gauntlet",
      "🔨 New moving hazards: drifting logs and icebergs, giant swinging hammers, whirlpools that pull you in, lava geysers that burn wood (stone and metal are fireproof), pirate cannons with red target rings, and boulders that fall where the shadows grow",
      "🧱 5 new blocks: Rubber (bounces, half damage), Balloon (floats a LOT, pops in one hit), Helm (steer 60% faster), Turbo (+3 speed) and Obsidian (super tough)",
      "🪞 Building tools: Mirror mode (M), Undo (Ctrl+Z), 3 saved boats, 8 layers tall, and a panel that shows if your boat floats, its speed and health",
      "👀 You can see other players' boats: see-through on the dock, solid when they sail",
      "💥 Crashing hurts more the faster you hit, and your boat slides round rocks instead of grinding on them. A life ring saves you once per run if you fall in",
      "🎁 The treasure chest now also gives 2 random bonus block packs. Stage banners, a river map and a run summary (time and blocks lost)",
    ],
  },
  {
    v: "3.22", date: "2026-12-05", title: "New thumbnails",
    changes: [
      "🖼️ Every game has a new thumbnail: a real 3D shot from inside the game (players, droppers, zombies, spinners...) with its logo on top",
      "🎨 Brick Casino and Draw Me got their own drawn pictures (a casino room with a 777 slot machine, and a sketchbook full of doodles)",
      "🖼️ Garden Grow, Brainrot Heist and Pet Haven use their drawn pictures as full-size images, so they look sharp too",
    ],
  },
  {
    v: "3.21", date: "2026-12-04", title: "Frame rate setting",
    changes: [
      "🎞️ New in ⚙️ Settings → Graphics: Frame rate. Synced to screen (vsync, the default), Uncapped (as many frames as your computer can draw), or a limit of 30 / 60 / 120 / 144 to save battery",
    ],
  },
  {
    v: "3.20", date: "2026-12-04", title: "Emotes on top of your animation",
    changes: [
      "🎬 Emotes you make in the Animation Editor now play on top of your animation pack: parts the emote doesn't move keep doing what your pack does, and its whole-body moves are added to the pack's (an upside-down pack stays upside down)",
      "🎬 When an emote ends, your animation eases back in instead of snapping you upright for a moment",
    ],
  },
  {
    v: "3.19", date: "2026-12-04", title: "Smoother steps",
    changes: [
      "🚶 Walking down small ledges and stairs keeps your walk animation instead of flashing the jump pose. Only real jumps and falls use it now",
    ],
  },
  {
    v: "3.18", date: "2026-12-04", title: "Calls follow you everywhere",
    changes: [
      "📞 Calls keep going when you change page: from a game to the dashboard, Studio, the Creator Hub, the Animation Editor or another game. It reconnects by itself in a second or two",
      "🔔 A call that's still ringing keeps ringing on the next page too, for both of you",
      "📞 Calls now work on the Studio pages as well",
    ],
  },
  {
    v: "3.17", date: "2026-12-04", title: "Way better animations",
    changes: [
      "🕺 Every animation pack was redone: the whole body now leans, bounces, twists and tilts, the head moves, and there are separate jump, fall and landing poses",
      "🚶 The normal walk everyone uses got the same upgrade",
      "🆕 5 new packs in the Marketplace: Astronaut, Sneaky, Old Timer, Werewolf and Bubbly",
      "🦶 Feet stay on the ground when you lean or take big steps",
      "🐛 Fixed: stopping an emote could leave your head stuck sideways",
    ],
  },
  {
    v: "3.16", date: "2026-12-04", title: "Endless floors with random droppers",
    changes: [
      "🏢 Dropper Tycoon: floors 5 and up are built with pads on your top floor. Step on 12 dropper pads, 2 forge pads, then the Build Next Floor pad, forever",
      "🎲 Every dropper up there is random, and the higher the floor the luckier you are. 20 droppers, each with its own 3D model (lava cracks, ice, wings, a black hole, a galaxy...)",
      "🛗 The blue pads on every floor take you straight to your top floor (and the one up there takes you back down)",
      "🧱 Finished floors are now one coloured block each, and one calculator works out what every floor makes",
      "📦 Crates and the roof are gone: old lucky droppers were sold for cash and stay in your Dropper Index",
      "⚡ Less lag: every dropper with the same model is drawn in one go, merged parts leave the scene, other people's bricks are halved and the HUD only redraws when it changes",
    ],
  },
  {
    v: "3.15", date: "2026-12-04", title: "New droppers",
    changes: [
      "🏭 Dropper Tycoon: every dropper is now a real 3D model made in Blockbench, with hazard stripes, a control panel, a hopper full of bricks and a glowing nozzle",
      "✨ Neon droppers and better (and the droppers on floors 5+) get the deluxe model: a raised rim, a warning beacon, a copper feed pipe and a chrome nozzle ring",
    ],
  },
  {
    v: "3.14", date: "2026-12-04", title: "Typing fix",
    changes: [
      "⌨️ Every key works when you type in DMs, chat and any text box, in every game. Game keys (E, Q, WASD, Space...) no longer get in the way while you type",
    ],
  },
  {
    v: "3.13", date: "2026-12-04", title: "Edit every game in Studio + Blockbench",
    changes: [
      "🧩 Studio: the owner can open the code of every Blockhaven game, test it, save drafts and publish changes for everyone (Creator Hub → Blockhaven's games)",
      "🧊 Export to Blockbench: Studio games (🧊 Blockbench button), the 3D world of any game (⚙️ Settings in the game) and your avatar with its gear (🧊 in the Avatar editor)",
    ],
  },
  {
    v: "3.12", date: "2026-12-04", title: "Admin powers",
    changes: [
      "👑 A player's admin powers now have their own tab (🛠 Player | 👑 Admin powers) on their card in Manage, so they're out of the way",
      "🎚️ Pick exactly what someone can use: single hacks, giving, game data, Bricks, single control actions (just Kick, just Message...), bans, admins",
      "📏 Limits: the most Bricks they can give or take at once, the longest ban they can give, and which games their panel works in",
    ],
  },
  {
    v: "3.11", date: "2026-12-04", title: "Admins can change anything",
    changes: [
      "🧬 New Game data tab in the admin panel: change any value in anyone's save for the game you're in (for you, or someone you find in Manage)",
      "⚙️ Game settings for one player or everyone. Brick Factory Tycoon: pet storage, pets equipped at once, lucky dropper storage and roof slots, and a cash multiplier",
    ],
  },
  {
    v: "3.10", date: "2026-12-04", title: "Clearer floors",
    changes: [
      "⚡ Brick Factory Tycoon: Instant Hatch now skips the animation completely. You just see what you got",
      "🏢 The Floors menu shows the 3 steps for every floor (12 droppers → 2 forges → next floor), which step you're on, and what each buy gives you",
      "⏱️ It also says how many things you can buy right now and how long until you can afford the next one. Click \"🏢 Open Floors\" at the top to open it",
    ],
  },
  {
    v: "3.9", date: "2026-12-04", title: "Voice chat, calls & spectating",
    changes: [
      "🎙️ Voice chat in every game: press the mic button in the top bar to join. Mute yourself, mute anyone, or only talk with friends",
      "📞 Call your friends from Messages: voice calls or video calls, with a ringtone and a window you can drag around",
      "📺 Blitz Arena: a Spectate board in the lobby. Watch any friend's match in first person, third person or free cam",
      "⚡ Brick Factory Tycoon: new Instant Hatch gamepass (500 Bricks) opens eggs and dropper crates instantly",
      "🥚 The egg menu stays open after you hatch, so you can keep going (click outside to close it)",
      "💰 Sell a whole stack of pets (or lucky droppers) with one button",
    ],
  },
  {
    v: "3.8", date: "2026-12-04", title: "Endless towers & lucky droppers",
    changes: [
      "🏢 Brick Factory Tycoon: floors never end! Floor 5 and up are bought in the new 🏢 Floors menu, and their droppers are just counted and paid into your Bank every second",
      "🛗 Elevators: step on a blue pad (or use the Floors menu) to jump between floors",
      "🎰 Lucky Droppers: open crates for 20 special droppers, from Pebble to the secret Big Bang. They stand on your roof and combine into Golden, Rainbow, Cosmic and Galactic",
      "🌌 New Galactic grade for pets: combine 5 Cosmic pets for 16x",
      "🏭 More detailed factories: brick pillars, a door awning, window sills, pipes, crates, hedges and a path",
    ],
  },
  {
    v: "3.7", date: "2026-12-04", title: "Admin powers & animation speed",
    changes: [
      "👑 Admins can control other players in games: bring them to you, freeze, launch, kick out, or send them a message",
      "🎚️ Admin powers can be given one by one: just Speed, only Bricks for yourself, giving stuff to others, and more",
      "🎬 Animation Editor: type any speed (like 0.37 or 1.5). It's saved with the animation and used in games",
    ],
  },
  {
    v: "3.6", date: "2026-12-04", title: "Smoother timeline",
    changes: [
      "🎬 Animation Editor: the timeline always shows 1 second past the end, and it doesn't jump when you grab the end handle. Push it to the right edge to make the animation longer",
    ],
  },
  {
    v: "3.5", date: "2026-12-04", title: "Updates everywhere",
    changes: [
      "📰 The update log, the What's new button and the Reload button now show on every page: games, the Animation Editor, Studio and Create",
      "🎉 When a new version comes out while you're playing, the banner shows what changed before you reload",
    ],
  },
  {
    v: "3.4", date: "2026-12-04", title: "Animation Editor: pick many keyframes",
    changes: [
      "🎬 Shift+click keyframes to pick everything in between, Ctrl+click to pick one more. Picked keyframes move, change and delete together",
      "📋 Ctrl+C / Ctrl+V copies and pastes keyframes, Ctrl+A picks them all",
      "🧲 The playhead and the end handle snap right onto keyframes, so the end can sit exactly on the last one",
    ],
  },
  {
    v: "3.3", date: "2026-12-04", title: "Research Tree & a bigger Rebirth shop",
    changes: [
      "🔬 Brick Factory Tycoon: Research is now a full upgrade tree: 42 upgrades in 7 branches, ending in Omega Tech (drag and zoom around it)",
      "♻️ 11 new Rebirth shop upgrades: Token Printer, Savings Account, Momentum, Rebirth Power, Lab Grant and more",
      "🥚 Auto-sell: tap a pet in the egg shop and it's sold the moment it hatches",
      "⛏️ Rocks grow back in a few seconds now (every miner has their own rocks)",
      "👑 Admins can change other players' cash, pets, ore, rebirths and research from the admin panel",
      "🛟 Pages that get stuck after an update fix themselves (Fix & reload)",
    ],
  },
  {
    v: "3.2", date: "2026-12-04", title: "3D gear, Spin Clash & a smarter Animation Editor",
    changes: [
      "🎒 3D Gear on the Avatar page: backpacks, shoulder pets, hiking gear, wings, capes, headlamps and more (plus one-tap kits)",
      "🧊 Upload your own 3D models from Blockbench (.bbmodel) or .obj: wear them anywhere, or as a whole new avatar",
      "🌀 New game: Spin Clash. Build a battle top, launch it and knock out 6 rivals",
      "🎬 Animation Editor: snapping (pick how many snap points), move any body part anywhere (even off the body), and turn or move the whole body",
      "📰 The update log is on the home page and in every game (the 📰 button)",
      "🏭 Brick Factory Tycoon: fixed rebirth getting stuck at \"Infinity\" with huge amounts of money",
      "🧱 Bricks spent inside games now go 70% to the game's creator and 15% to each owner",
    ],
  },
  {
    v: "3.1", date: "2026-12-04", title: "Tax Evasion Tycoon & pet selling",
    changes: [
      "🕶️ New game: Tax Evasion Tycoon. Build businesses, hide your cash and chase off Agent Audit",
      "🐾 Brick Factory Tycoon: sell pets for Bricks (one tap, no \"are you sure\"), plus a Multi-sell button",
      "🥚 Hatch 10 eggs at once with cash, or Buy max: fill your whole pet storage for 100 Bricks",
      "🌈 7 new Divine and Celestial pets, way stronger than anything else... and insanely rare (up to 1 in 100,000)",
      "🎬 Animation Editor: interpolation (smooth, linear, snap, bounce, elastic and more) and a handle to drag the timeline longer or shorter",
    ],
  },
  {
    v: "3.0", date: "2026-12-04", title: "Updates, passes & new games",
    changes: [
      "📰 This changelog! You'll see what's new every time Blockhaven updates, plus a banner if an update comes out while you're playing",
      "🎟️ New gamepasses in Lava Rising, Block Rain, Color Floor, Build a Boat, PLS DONATE, Candy Speedway and Sky Spiral",
      "🏷️ Marketplace sales have ended: everything is back to its normal price",
      "🪐 New game: Orbit Idle. Spin up 10 rings around a sun, upgrade them, then go Supernova",
      "🪙 New game: Collect 1M Coins. Run through 5 zones grabbing coins, then rebirth",
      "💵 New game: Shred 1B Dollars. Print money, send it down the belts and shred it",
      "🎨 New game: Draw Me. Take turns drawing a secret word while everyone guesses",
      "🎤 New game: Beat Battle. Your opponent sings a pattern of arrows, you sing it back on the beat",
      "🌙 New game: Night Shift at Bricky's. Guard the toy factory for 5 nights (a little spooky!)",
      "👑 Owner tools: reset everyone's Bricks, end every sale",
    ],
  },
  {
    v: "2.6", date: "2026-12-03", title: "Admin tools",
    changes: ["👑 Admins can find anyone on Blockhaven (not just in their server), and ban people from the Bans tab or from their profile", "🐛 Lots of bug checks across every game"],
  },
  {
    v: "2.5", date: "2026-12-03", title: "Game upgrades",
    changes: [
      "🌋 Lava Rising: a new tower every day (the same for everyone), 5 zones, freeze and super-jump orbs, a climb meter",
      "🧱 Block Rain: waves, bombs, shadows, power-ups, dashing and coin streaks",
      "🍬 Candy Speedway part 2 \"Sugar Rush\" and a twice-as-tall Sky Spiral (new leaderboards)",
      "🟥 Color Floor bots are smarter",
    ],
  },
  {
    v: "2.4", date: "2026-12-03", title: "Account settings",
    changes: ["⚙️ Change your display name and password any time, and your username once a week (avatar menu → Account settings)"],
  },
  {
    v: "2.3", date: "2026-12-03", title: "Fair play",
    changes: ["⛔ Banned players get kicked out of games straight away", "🛠️ Admin panel fixes"],
  },
  {
    v: "2.2", date: "2026-12-03", title: "Build a Boat",
    changes: ["⛵ New game: Build a Boat. Build on your dock, launch down the river, dodge rocks and find the treasure"],
  },
  {
    v: "2.1", date: "2026-12-03", title: "Casino & PLS DONATE",
    changes: ["🎰 Brick Casino: Blackjack, Roulette, Slots with a shared jackpot, Crash, Group Pots and a Crypto Exchange", "🙏 New game: PLS DONATE. Claim a booth and get donations"],
  },
  {
    v: "2.0", date: "2026-12-02", title: "The big one",
    changes: ["✉️ Messages with friends", "🎨 Drawn art everywhere instead of emojis", "🕺 Animation Editor: make your own animation packs and emotes", "🪙 Brick Casino opens with Coinflip"],
  },
];
export const VERSION = UPDATES[0].v;

/** Compare versions like "2.10" > "2.9". */
export function newer(a, b) {
  const x = String(a || "0").split(".").map(Number), y = String(b || "0").split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}

const css = `
.upd-back { position: fixed; inset: 0; z-index: 9000; background: rgba(4,6,10,.6); display: grid; place-items: center; padding: 16px; }
.upd-box { width: min(520px, 100%); max-height: 84vh; overflow: auto; background: #15181f; color: #fff; border: 1px solid #2a2f3a; border-radius: 20px; padding: 22px; box-shadow: 0 30px 80px rgba(0,0,0,.6); font-family: inherit; }
.upd-box h2 { font-size: 26px; font-weight: 900; margin: 0 0 4px; }
.upd-box .sub { color: #9aa3b5; font-weight: 700; margin-bottom: 14px; }
.upd-v { border-top: 1px solid #2a2f3a; padding: 12px 0 4px; }
.upd-v h3 { font-size: 17px; font-weight: 900; margin: 0 0 6px; display: flex; gap: 8px; align-items: baseline; flex-wrap: wrap; }
.upd-v h3 span { background: #facc15; color: #111827; border-radius: 999px; padding: 1px 9px; font-size: 13px; }
.upd-v h3 small { color: #9aa3b5; font-weight: 700; font-size: 12px; }
.upd-v ul { margin: 0; padding-left: 4px; list-style: none; } .upd-v li { font-weight: 700; margin: 5px 0; line-height: 1.4; }
.upd-box .go { margin-top: 14px; width: 100%; padding: 12px; border-radius: 12px; background: #22c55e; color: #052e16; font-weight: 900; font-size: 16px; border: 0; cursor: pointer; }
.upd-bar { position: fixed; left: 50%; top: 12px; transform: translateX(-50%); z-index: 9500; display: flex; gap: 10px; align-items: center; background: #1d4ed8; color: #fff; border-radius: 14px; padding: 10px 12px 10px 16px; font-weight: 900; box-shadow: 0 10px 30px rgba(0,0,0,.45); max-width: calc(100vw - 24px); animation: updIn .4s ease-out; }
.upd-bar.small { top: auto; bottom: 12px; font-size: 13px; padding: 7px 8px 7px 12px; }
.upd-bar button { border: 0; border-radius: 10px; padding: 7px 12px; font-weight: 900; cursor: pointer; white-space: nowrap; }
.upd-bar .r { background: #fff; color: #1d4ed8; } .upd-bar .x { background: transparent; color: #bfdbfe; padding: 7px 6px; }
.upd-bar .w { background: #1e3a8a; color: #fff; }
.upd-bar ul { margin: 4px 0 0; padding-left: 18px; font-weight: 700; font-size: 13px; color: #dbeafe; max-width: 520px; }
.upd-bar.small ul { display: none; }
.upd-pagebtn { border: 0; border-radius: 10px; padding: 7px 11px; font-weight: 900; font-size: 13px; background: #1d4ed8; color: #fff; cursor: pointer; white-space: nowrap; }
.upd-pagebtn.float { position: fixed; left: 12px; bottom: 12px; z-index: 9400; box-shadow: 0 6px 18px rgba(0,0,0,.4); }
@keyframes updIn { from { transform: translate(-50%, -20px); opacity: 0; } }`;
let styled = false;
const style = () => { if (styled) return; styled = true; const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s); };

/** The changelog window. Shows the updates in `list` (default: all of them). */
export function openChangelog(list = UPDATES, heading = "📰 What's new") {
  style();
  document.querySelector(".upd-back")?.remove();
  const el = document.createElement("div"); el.className = "upd-back";
  el.innerHTML = `<div class="upd-box" role="dialog" aria-label="What's new"><h2>${esc(heading)}</h2>
    <div class="sub">Blockhaven is on version ${esc(VERSION)}${list.length > 1 && list !== UPDATES ? ` · you missed ${list.length} updates` : ""}</div>
    ${list.map(u => `<div class="upd-v"><h3><span>v${esc(u.v)}</span>${esc(u.title)}<small>${esc(new Date(u.date + "T12:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }))}</small></h3>
      <ul>${u.changes.map(c => `<li>${esc(c)}</li>`).join("")}</ul></div>`).join("")}
    <button class="go">${list === UPDATES ? "Close" : "Let's go!"}</button></div>`;
  const close = () => el.remove();
  el.onclick = e => { if (e.target === el || e.target.closest(".go")) close(); };
  document.body.appendChild(el);
}

/**
 * Call once when someone is logged in. home = true on the home page (shows the "What's new" pop-up there;
 * games only get the small reload banner so nobody gets interrupted mid-game).
 */
let inited = false;
/** A 📰 button in a game's top bar that opens the changelog (and shows a dot if there's an update you haven't read). */
function addGameButton() {
  const bar = document.querySelector("#gamebar .gb-right");
  if (!bar || bar.querySelector(".gb-news")) return;
  const b = document.createElement("button");
  b.className = "gb-chat gb-news"; b.type = "button"; b.title = `What's new (v${VERSION})`; b.textContent = "📰";
  b.onclick = () => openChangelog(UPDATES, "📰 Update log");
  bar.prepend(b);
}

/**
 * For every other page (Animation Editor, Studio, Create...): watch for new versions, add a 📰 button, and show
 * the updates you missed. rescue.js (which is on every page) calls this. The home page and games do their own.
 */
export function autoUpdates() {
  if (document.getElementById("gamebar") || document.getElementById("landing")) return;   // (games and the home page do this themselves)
  watchForNewVersion(false);
  style();
  if (!document.querySelector(".upd-pagebtn")) {
    const b = document.createElement("button"), head = document.querySelector("header");
    b.className = "upd-pagebtn" + (head ? "" : " float"); b.type = "button"; b.title = "What's new on Blockhaven"; b.textContent = `📰 v${VERSION}`;
    b.onclick = () => openChangelog(UPDATES, "📰 Update log");
    (head || document.body).appendChild(b);
  }
  let seen = null; try { seen = localStorage.getItem("bh-seen-version"); } catch {}
  if (seen && newer(VERSION, seen)) {
    try { localStorage.setItem("bh-seen-version", VERSION); } catch {}
    const missed = UPDATES.filter(u => newer(u.v, seen));
    openChangelog(missed, missed.length > 1 ? "📰 While you were gone…" : "📰 Blockhaven updated!");
  }
}

export async function initUpdates(user, profile, home) {
  watchForNewVersion(!home);
  if (!home) addGameButton();   // (📰 in the game bar: the changelog, any time)
  if (!user || inited) return;
  inited = true;
  let seen = profile?.seenVersion;
  try { seen = seen || localStorage.getItem("bh-seen-version"); } catch {}
  const mark = () => {
    try { localStorage.setItem("bh-seen-version", VERSION); } catch {}
    update(ref(db, `users/${user.uid}`), { seenVersion: VERSION }).catch(() => {});
  };
  if (!seen) {
    // first time this changelog shows up for you (or you're new): just the newest update, not the whole history
    mark();
    openChangelog([UPDATES[0]], "📰 Blockhaven updated!");
    return;
  }
  if (!newer(VERSION, seen)) return;
  const missed = UPDATES.filter(u => newer(u.v, seen));
  mark();
  openChangelog(missed, missed.length > 1 ? "📰 While you were gone…" : "📰 Blockhaven updated!");
}

// every minute: download this file again (skipping the browser's cache) and read the version at the top
let watching = false, shown = false;
function watchForNewVersion(small) {
  if (watching) return; watching = true;
  const url = new URL("./updates.js", import.meta.url);
  const check = async () => {
    if (shown) return;
    try {
      const txt = await (await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" })).text();
      const m = txt.match(/v:\s*"([\d.]+)"/);
      if (m && newer(m[1], VERSION)) showReload(m[1], small, url);
    } catch {}
  };
  setInterval(check, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
}
// read the NEW updates.js (skipping the saved copy) to find out what changed, so the banner can show it
async function newEntries(url) {
  try { const m = await import(`${url}?t=${Date.now()}`); return (m.UPDATES || []).filter(u => newer(u.v, VERSION)); }
  catch { return []; }
}
function showReload(v, small, url) {
  shown = true; style();
  const bar = document.createElement("div"); bar.className = "upd-bar" + (small ? " small" : "");
  bar.innerHTML = `<div><span>🎉 Blockhaven v${esc(v)} is out!${small ? "" : " Reload to get the update."}</span><ul></ul></div><button class="w" hidden>📰 What's new</button><button class="r">Reload</button><button class="x" title="Later">✕</button>`;
  // download every file fresh before reloading (see rescue.js): a plain reload can mix old saved files with new ones
  bar.querySelector(".r").onclick = () => { bar.querySelector(".r").textContent = "Updating…"; (window.bhFreshReload || (() => location.reload()))(); };
  bar.querySelector(".x").onclick = () => bar.remove();
  document.body.appendChild(bar);
  // then fill in what changed: the first few changes right in the banner, and the full list behind "What's new"
  newEntries(url).then(list => {
    if (!list.length) return;
    const changes = list.flatMap(u => u.changes);
    bar.querySelector("ul").innerHTML = changes.slice(0, 3).map(c => `<li>${esc(c)}</li>`).join("") + (changes.length > 3 ? `<li>…and ${changes.length - 3} more</li>` : "");
    const w = bar.querySelector(".w"); w.hidden = false;
    w.onclick = () => openChangelog(list, `🎉 New in v${list[0].v} (reload to get it)`);
  });
}

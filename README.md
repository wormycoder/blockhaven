# Blockhaven: setup

A game hub with accounts, avatars, live player counts, votes, leaderboards and a bunch of games (obby, tycoon, Block Rain, Color Floor, Lava Rising, Jet Brick, Blitz Arena, Garden Grow…).
Everything is plain HTML/CSS/JS, so it runs on Neocities with no build step.

## 1. Firebase console (one time, ~3 minutes)

Project: **roblox-b3883** at https://console.firebase.google.com

1. **Authentication → Sign-in method**
   - Turn on **Email/Password** (players log in with a username; it's turned into a private placeholder email behind the scenes, and no emails are ever sent).
   - Turn on **Anonymous** (this powers "Play as Guest").
2. **Authentication → Settings → Authorized domains**: add `YOURNAME.neocities.org`.
3. **Realtime Database → Rules**: delete what's there, paste everything from `database.rules.json`, then click **Publish**.
   (If you skip this, the site shows "Database permission denied".)

## 2. Upload to Neocities

Keep the folder structure exactly like this:

```
index.html  studio.html  studio-advanced.html  ai-guide.txt  llms.txt  ai-examples/
css/style.css  css/studio.css
js/ui.js  js/assets.js  js/avatar.js  js/avatar3d.js  js/editors.js  js/economy.js
js/bodypaint.js  js/paint3d.js  js/colorwheel.js  js/shiftlock.js  js/gfx.js  js/game-settings.js
js/firebase.js  js/catalog.js  js/home.js  js/market.js  js/game-common.js
js/engine.js  js/maps.js  js/studio.js  js/friends.js
js/studio-advanced.js  js/studio-tree.js  js/studio-files.js  js/studio-assets.js  js/studio-tools.js  js/studio-toolbox.js
js/luau.js  js/luau-prelude.js  js/luau-prelude-more.js  js/luau-transpile.js
js/gui-render.js  js/sound.js  js/emotes.js  js/topdown.js  js/animpacks.js  js/ingame.js  js/fx.js
js/pass-editor.js  js/thumb-editor.js
games/obby.html  games/tycoon.html  games/rain.html  games/colorfloor.html
create.html  games/play.html  games/lava.html  games/jet.html  games/arena-lobby.html  games/arena.html  games/garden.html
games/brainrot.html  games/pets.html
```

In the Neocities dashboard you can drag the whole folder in, or create the `css`, `js` and `games` folders first and upload into each.
You don't need to upload `README.md` or `database.rules.json` (they're harmless if you do).

## 3. Test it

Open your site, sign up, open a game. Open the site in a second browser (or a private window) as a guest:
you'll see each other under "Online Now", the player counts go up, and in **Tower of Lava** you'll see each other's avatars running around.

## Customizing

- **Site name / currency name**: `js/ui.js` → `SITE`.
- **Logo**: `js/ui.js` → `LOGO` (an SVG).
- **Add a game**: make `games/yourgame.html` (copy `rain.html` as a starting point), then add an entry to `GAMES` in `js/catalog.js`.
  `startGame("id", ...)`, `submitScore(n)`, `reward(n)` and `mountLeaderboard(el)` from `js/game-common.js` give you login, presence, leaderboards and Bricks for free.

## Where data lives (Realtime Database)

| Path | What |
|---|---|
| `users/{uid}` | username, bricks, avatar colors, recent games, game saves |
| `online/{uid}` | who's online and which game they're in (auto-removed on disconnect) |
| `playing/{game}/{uid}` | live player counts |
| `rooms/obby/{uid}` | live positions for multiplayer in the obby |
| `rooms/jet/{uid}` | Jet Brick: who's waiting / flying / out, which round, height and score |
| `stats/{game}` | visit counter + like/dislike votes |
| `scores/{game}/{uid}` | each player's best score |
| `market/items/{id}` | Marketplace items (hats, faces, shirts, avatar bundles) |
| `inventory/{uid}/{id}` | what each player owns |
| `earnings/{uid}` and `earnings/@{owner}` | Bricks from sales and gamepasses, waiting to be collected |
| `users/{uid}/passes` | gamepasses each player owns |
| `usernames/{name}` | lets people find each other by username |
| `friends/{uid}`, `friendRequests/{uid}` | friends lists and pending requests |
| `studio/{uid}` | Studio projects (private) |
| `ugc/games`, `ugc/maps` | published player-made games |
| `cf/...` | the live Color Floor server (players, host, match state, bots) |
| `gag/...` | Garden Grow: saves, servers, chat, trades, steals, admin (see below) |
| `chat/{room}` | in-game chat (room = the game id, or e.g. `tycoon-s2` for a tycoon server). Messages older than an hour get cleaned up by whoever joins next |
| `users/{uid}/passes/_shop` | Animation packs and emotes bought in the Marketplace (`anim_ninja`, `emote_floss`, …) |

## Marketplace

- Players make hats, faces and shirts in three styles: **Pixel** (grid drawing), **Vector** (shapes you drag, resize, rotate and color) and **3D Blocks** (hats only: build in 3D right on your avatar's head).
- **Switching styles keeps your drawing.** Draw in Pixel, click Vector and it turns into shapes; click 3D Blocks and it becomes a block hat (and back). Whatever you edited last is what carries over.
- **Any color:** every editor has a color wheel (the rainbow swatch) plus a "Yours" row of recent colors. One item can use up to 36 different colors.
- **Pixel tools:** pen, line, box, filled box, fill, eraser, eyedropper (or Alt+click), mirror, undo/redo. Keys: B L R F G E I M, Ctrl+Z / Ctrl+Y.
- **Vector tools:** 8 shapes (square, circle, triangle, star, heart, diamond, hexagon, plus), see-through slider, rotate handle (green dot, Shift snaps to 15°), resize handle (blue dot, Shift keeps the shape),
  snapping to the middle and to other shapes (hold Alt to turn it off), a layers list, and keys (Delete, Ctrl+D, arrows, `[` `]`, Ctrl+Z).
- **3D Blocks tools:** build, erase (or right-click), paint, fill, eyedropper, mirror, Front/Back/Left/Right/Top view buttons (or keys 1-5).
- **Invisible pixels:** faces and shirts have a checkered "invisible" swatch (and vector shapes have an Invisible button). Those spots become see-through holes in your head or body.
- **Body Paint** (new item type): a 3D model of your avatar you spin around and paint on. Every side of every body part is its own pixel grid, so you can paint pants, shoes, sleeves, a back design, anything.
  Tools: paint, erase, invisible, fill side, fill part, eyedropper, brush size 1-3, mirror (paints both sides of the body). The eye buttons hide a whole body part (make it invisible).
  "Show face, shirt & hat" (on by default) shows your clothes on top while you paint; untick it to paint under your shirt. Clothes are drawn over body paint, the same as Roblox.
- **Everything you're working on shows together.** A face, shirt or hat you've drawn in Create (even before publishing) shows up on the model in Body Paint and in every preview, and your Body Paint shows up while you make the others.
- **First person:** the 3D previews have a First person button that shows your arms the way shooters show them. Blitz Arena uses your painted arms for its first-person arms.
- **Edit:** creators can change the design of an item they already published (Edit button on the item). People who own it get the new look next time they put it on.
- **Pixel detail:** in Body Paint, pick "Whole body" or one part (or click a part's name) and slide from Chunky to Fine. Each part saves its own detail (`pr` in the art), so a fine face and chunky pants is fine. Reset to default puts the picked part(s) back to normal.
- **No price cap:** items and Studio gamepasses can cost any whole number of Bricks (items can still be free).
- **Discounts (the `worm` account only):** open any item and use the red Discount box: pick a % off (1-100) and how long it lasts. Buyers pay less, but the creator
  still gets their 70% of the full price. The owners' 30% comes out of what the buyer paid, so a discount over 30% means the site adds the missing Bricks for the creator.
  Sale items show the old price crossed out and a red -% tag, and there's an **On sale** tab. To let another account discount, add it to `SITE.discounters` in `js/ui.js`
  and to the `disc` / `discEnd` rules in `database.rules.json`.
- **Re-paste `database.rules.json`** into Firebase (Realtime Database → Rules → Publish) for Body Paint and Edit to work: the rules now allow the `skin` type and let creators change `art`, `back`, `base` and `sleeves` on their own items.
- **Exact copies are blocked.** Every item gets a fingerprint of how it looks (`itemPrint` in `js/assets.js`). If you draw something that looks exactly like another creator's item,
  the Create window shows a warning and won't publish until you change it (or delete the drawing). If a copy was published before this check existed, the newer one is marked **Copy**:
  it disappears from the shop, nobody can buy it, and its creator can't wear it until they edit it or delete it. (This check runs in the browser, so it stops normal players, not hackers.)
- Shirts have a color, sleeves (none / short / long) and separate front and back designs, so they look right from every side in 3D.
- Every item shows a live 2D and 3D preview before publishing. Publishing costs 10 Bricks (`PUBLISH_FEE` in `js/market.js`).
- **Sales split:** the creator gets 70%, and 30% is split evenly between the owner accounts `worm` and `ilvoeeli` (set in `js/ui.js` → `SITE.owners` / `SITE.marketCut`).
  If you change the owner names, also change `@worm` / `@ilvoeeli` in `database.rules.json`.
- Earnings wait in the database until that person next opens the site or a game, then get added automatically.
- There's no automatic moderation. To remove something, delete it under `market/items` in the Firebase console.

### Animations and Emotes (made by Blockhaven)
- Two Marketplace tabs that players **can't** create items for: they're hard-coded in `js/animpacks.js`.
- **Animation packs** (Ninja, Zombie, Robot, Superhero, Cartoony, Levitation, Stylish, Toy) change how your avatar stands, walks and jumps in every 3D game, and everyone else sees it. Buy one, then press **Use this animation** (it's saved on your avatar as `avatar.anim`). The item page plays the animation on your own avatar.
- **Emotes:** Wave, Point, Cheer, Laugh and Dance are free. Dance 2, Dance 3, Floss, Robot Dance, Flex, Salute, Shrug, Clap, Jumping Jacks, Sit, Bow and Headbang are sold. In a 3D game press **.** (or the 😀 button) for the emote menu (number keys pick one), or type `/e floss` in chat. Walking stops an emote. Other players see your emotes.
- Buying works like a gamepass of a pretend game called `_shop`, so all the Bricks go to the owners. To add a pack or emote, add it to `ANIM_PACKS` / `SHOP_EMOTES` in `js/animpacks.js` (emote poses live in `js/emotes.js`).

### In-game chat
- Every game gets a chat box (bottom left) from `startGame`: press **/** to type, **Enter** to send, **Esc** to stop typing. The 💬 button shows or hides it. It fades when nobody's using it.
- In 3D games built on the engine (Studio games, Brick Factory Tycoon, Lava Rising) messages also pop up as speech bubbles over the player's head.
- A simple word filter turns bad words into ####. Each tycoon server has its own chat; Garden Grow keeps its own chat. The code is in `js/ingame.js`.

### Invisible avatars and games
Hidden body parts and see-through pixels work everywhere by default. A game can turn them off:
- Built-in games: add `invis: false` to the game's entry in `js/catalog.js` (Blitz Arena has this, so nobody can hide in a shooter).
- Studio games: untick **Allow invisible avatars** in Game settings (Beginner or Advanced).
When it's off, hidden parts and invisible pixels just show the normal body color. Games call `allowInvisible(...)` from `js/assets.js` (done for you by `startGame` and `startWorld`).

## Tower of Lava Obby
- **8 stages** now (stages 5-8 added): zig-zag steps, **bounce pads** (pink-purple, they throw you up to the next level), a reverse spinner, a thin beam and a final climb.
  Add or change platforms in the `COURSE` list in `games/obby.html`: `[x, top, z, width, depth, type, options]`, where type is `spawn`, `cp` (checkpoint = new stage), `lava`, `move`, `fade`, `bounce` or `finish`.
- **R** puts you back at the start of the stage you're on (your last checkpoint), facing the next platform. After you finish, R starts a new run.
- **Jumping is more forgiving:** you can still jump for a moment after running off an edge (so a late jump doesn't use up your Double Jump), and a quick tap or a press just before landing still counts.
- Because the tower is twice as long, times go on a new leaderboard (`scoreBoard: "obby8"` in `js/catalog.js`, saved at `scores/obby8`). The old 4-stage times stay in `scores/obby`.
- **💎 Lava gems:** 8 gems float over tricky platforms (jump to grab them). The first time you ever get each one pays 3 Bricks, and all 8 pays 25 more (saved in `users/{uid}/saves/obby`).
- **Split times:** every checkpoint shows your time and how it compares to your best there (green = faster), kept in your browser.
- Glowing embers over the lava, bursts of cubes at checkpoints and the finish, sound effects (`js/fx.js`), emotes (press .) and chat bubbles.

## Candy Speedway, Sky Spiral and Studio games (games/play.html)
- Candy Speedway got lollipops, candy canes, gumdrops and 3 bonus coins in risky spots; Sky Spiral got clouds, floating rocks, a glowing beacon and bonus coins over the spinners (the routes are the same, so old times still count). The maps are in `js/maps.js`.
- Every Studio game now has sound effects, bursts of cubes at checkpoints, coins and the finish, and split times at each checkpoint.

## Graphics settings and performance (js/perf.js)
Every 3D game's ⚙️ Settings → Graphics now has these (saved per computer, applied instantly):
- **Shadows** High / Low / Off. High = 2048px soft shadows, Low = 1024px plain ones. The shadow range is 120 studs on High and 72 on Low; the sharp **near shadows cover the first half**.
- **Far shadows** High / Low / Off: a second, cheaper shadow map for the **second half** of the range. It's redrawn every 3 frames (High) or every 10 (Low), not every frame. The sunlight is split between the near and far lights (half each), so nothing is lit twice and a spot never gets a double shadow.
- **Detail (LOD)** High / Medium / Low: a thing is drawn while (distance − its size) < size × k (k = 95 / 55 / 34), with a minimum distance so nothing pops right in front of you. Hidden things go on layer 30, which the camera doesn't draw. That doesn't touch `visible`, collisions, raycasts or scripts, so games keep working exactly the same. Players' avatars are never hidden.
- **View distance** Far / Medium / Short: nothing past it is drawn (never further than the game's own camera limit), and fog fades things out before the edge.
- **Mipmaps** on/off: smaller copies of every texture, from full size down to 1/8 (`TEXTURE_MAX_LEVEL` 3), for far surfaces. Less shimmer and usually faster.
- **Textures** on/off: off = plain colours instead of bricks, wood, grass and so on. Faces, signs, decals and see-through pictures keep theirs. It only changes the look.
- **Skip what you can't see**: things outside your view don't draw shadows (the camera already skips drawing them), and forest groups behind you are skipped too.
- Chromebooks start on Low shadows, Far shadows off, Low detail and Medium view distance.

How the engine got faster (startWorld games: the tycoon, Studio games, Tower of Lava, Zombies, the Arena lobby):
- **Part batching** (`createBatcher`): parts that haven't changed for 2 seconds and can't move are glued into one mesh per look + 64-stud area + size group. That's one draw call instead of hundreds, and textures are kept by baking each part's texture repeat into the merged UVs. Anything that changes a part (`updatePart`, `movePart`, removing it, movers, velocity, highlights, decals) takes it back out first. Moving, spinning, fading, coin, checkpoint, finish, conveyor and ladder parts are never merged.
- `attachPerf` keeps the shadows centred on you and snaps them to the shadow map's pixel grid so edges don't crawl.
- The tycoon's cave decoration, rocks, eggs and pets are glued together with `mergeStatic`. Pet boxes of the same colour now share a material (legs, wings, slime bodies and orbiting stars stay separate so they still move).
- Forests (`createForest`): 230 trees around the tycoon. Near trees are real low-poly 3D (all drawn with a few instanced meshes); far ones are flat pictures, all of one kind in a single draw call.
- Tycoon test with a full factory: about 1,300 draw calls before; about 100–600 now depending on settings, and 1,756 shadow-casting meshes down to 25–774.
- Blitz Arena, the Obby, Jet Brick, Color Floor and Rain use the same settings (`attachPerf` with `moveSun: false`, so their own sun and shadow area stay as they were). Blitz Arena keeps small things visible longer (`lodScale: 1.8`).

## First person, graphics and Chromebooks
- **First person:** in Tower of Lava Obby, Lava Rising and every Studio game, scroll the mouse wheel all the way in (or press **I**) to go into first person, and scroll out (or **O**) to leave. In first person, click to lock the mouse and look around; Esc frees it.
  Studio games use **First + third person** by default. A creator can force **Third person only** or **First person only** in Game settings (older games that never picked one get the new default).
- **Settings gear** in the game bar of every 3D game: **Resolution** (Auto, High 100%, Medium 75%, Low 50%, Very low 35%) and **Show FPS**, plus shift lock options in games that have it. Blitz Arena also has Resolution in its own Settings tab. Saved on your device.
- **Chromebook fixes** (`js/gfx.js`, used by every 3D game):
  - Auto resolution: starts a bit lower on Chromebooks and drops the resolution when the frame rate falls under 45 FPS, then raises it again once it's smooth for a while.
  - No antialiasing and plainer shadows on Chromebooks (both cost a lot on weak graphics chips).
  - If Chrome throws the 3D away because memory ran out ("WebGL context lost"), the game shows a message and reloads instead of freezing on a black screen.
  - Mouse look ignores Chrome's random huge mouse jumps (the camera snapping sideways), and Chromebooks ask for raw mouse input when locking the mouse.

## Shift lock
Works in Tower of Lava Obby, Lava Rising and every Studio game (anything with a third-person camera). Press **Shift**: the mouse locks to the middle of the screen,
moving it turns the camera, your character faces wherever you look and the camera slides over your right shoulder. Press Esc to get the mouse back.
- **Settings** (gear button in the game bar): turn shift lock on/off, and pick **Tap** (press to switch on and off) or **Hold** (only while the key is held).
  Saved in the browser (`localStorage` key `bh-shiftlock`), so it carries over to every game.
- **Games choose the key.** Built-in games: add `shiftLockKey: "KeyC"` (or any key in `SHIFT_KEYS` in `js/shiftlock.js`, or `"off"`) to the game in `js/catalog.js`.
  Studio games: **Shift lock key** in Game settings (Beginner and Advanced). Lua scripts can turn it off with `game.StarterPlayer.EnableMouseLockOption = false`.
- Phones and tablets get a round lock button instead.
- To add shift lock to another game: `const sl = shiftLock(canvas, { key })`, then each frame, when `sl.active`, face the camera direction and offset the camera (see `games/obby.html`).

## Making games with an AI (ai-guide.txt)
- `ai-guide.txt` explains Blockhaven Studio to any AI assistant (ChatGPT, Claude, Gemini…): the `.blockhaven.json` game file for both modes, every part type and setting, the Advanced tree and its classes and properties, which Roblox Lua features work, the `.bhmodel.json` object file, player sizes and jump distances, and a checklist.
- Send an AI the link to `ai-guide.txt` (or to the Studio, which links to it), ask for a game, then upload the file it gives you in **My Games → ⬆ Upload a game** (or **⬆ Insert file** in Advanced mode for objects and scripts).
- `llms.txt` is a short index for AI tools that look for one, and `ai-examples/` has two working example games. The home page and both Studio pages link to the guide (the "🤖 AI guide" button).
- If you change the file format, update `ai-guide.txt` too.

## Creator Hub (create.html) and Team Create
- **Create** (top bar) opens the Creator Hub instead of throwing you straight into Studio. Three tabs:
  - **My Experiences**: every game you've made, with its picture, Public / Private, Beginner / Advanced and when you last edited it. **Edit** opens it in Studio; **⋯** opens Manage: Overview (rename, description), Publishing (publish / update / make private), Collaborators, Files (download, duplicate, delete) and Stats (visits, likes, favorites).
  - **Shared with me**: invites from other people (Accept / Decline) and the games you can edit with them.
  - **Templates**: Beginner (Baseplate, Candy Speedway, Sky Spiral) and Advanced (Lua) starting points. Plus **Create Experience** and **Upload a game file**.
- Studio always opens one game (`studio.html?open=ID`, plus `&owner=UID` for someone else's). Opening Studio without one goes to the hub.
- **Team Create** (👥 Share in either Studio): invite people by username. They accept in their hub, then everyone with the game open sees everyone else's changes live (and colored outlines around what each person has selected). Only the owner can publish. How it works (`js/studio-live.js`): collaborators are listed in `studio/{owner}/{game}/members`, the database rules let them read the game and change its pieces (parts, tree, settings...) but not the member list or the published flag, and each Studio sends just the piece that changed after a third of a second. Who's online in the game is kept in `rooms/st_{owner}_{game}`.

## Materials, textures and 3D models (js/media.js)
- **Materials**: Plastic, Smooth Plastic, Wood, Wood Planks, Brick, Cobblestone, Concrete, Slate, Grass, Sand, Metal, Diamond Plate, Marble, Ice, Fabric, Foil. They're drawn in the browser (no image files) and tinted by the part's color. Beginner: the Material grid in a part's properties. Advanced: the Material property (Roblox names).
- **Uploads** (Beginner: "My uploads" on the left; Advanced: 📁 Assets): pictures (.png .jpg .webp .gif) and 3D models: **.glb / .gltf** (export from Blender or Blockbench), **.obj**, or a Blockbench project **.bbmodel**. Up to 3 MB a model and about 9 MB per game. They're saved with the game, so they need no other hosting.
  - A picture can go **on a part** (a texture that repeats every few studs) or **stand up in the world** as a 2D model (optionally always facing the camera, like old-game trees).
  - A model becomes a part that shows the model stretched to the part's size (like a Roblox MeshPart). Advanced: put a **MeshPart** in and pick your model as its MeshId; any part can take a picture as its TextureID.
- Parts store these as `mat`, `tex` + `ts` (tile size), `model` and `sprite` (+ `bb`). Uploaded files live in the game's `assets` and are published with it (`ugc/maps/{id}/assets`).

## Game pages, favorites and private servers
- Clicking a game opens its page (`index.html#game/{id}`), laid out like Roblox: big picture, creator, the green ▶ Play button, ★ Favorite, likes, Share, and **About / Store / Servers** tabs. About has the description, stats (Active, Favorites, Visits, Created, Updated, Server Size, Genre), the leaderboard and recommended games.
- **Private servers** (Servers tab, `js/servers.js`): make up to 3 per game, name them, and choose **Friends can join** and **Anyone with the link can join**. Joining adds `?ps=ID` to the game's address; every room, chat and lobby in the game then gets its own copy, so you only see the people in your server. Games check who's allowed in before starting. Stored in `privateServers/{game}/{id}`.
- Favorites are `stats/{game}/favs/{uid}`.

## Avatar editor (index.html#avatar) and Marketplace
- The Avatar editor is a full page like Roblox's: a big 3D preview you can turn, and Characters (ready-made looks and color themes), Clothing, Accessories, Body (skin tone, body colors and **Body Parts**: switch any part on or off), Animations and Outfits (save looks and switch with one tap: `users/{uid}/outfits`). Switched-off parts are saved as `avatar.hide` and only disappear in games that allow invisible avatars.
- The Marketplace has categories down the left, its own search box, **⚙ Filter** (price: any / free / paid / a min–max range, creator: anyone / Blockhaven / players, only things you don't own), sort, filter chips you can click to remove, and "Recommended" items on every item page.

## Artwork (js/art.js)
- Every built-in game's picture is drawn in code: skies, blocky characters, 3D-looking blocks and a chunky logo. Square icons for the cards, wide pictures for game pages. Studio games without a thumbnail get a colorful picture with their name on it.

## Studio

Open **Create** in the top bar (or `studio.html`). There are two tabs at the top:

### Building tools (both modes)
A toolbar at the top of the 3D view, like Roblox Studio (`js/studio-tools.js`):
- **Select (1):** click a part. **Drag any part** to slide it around: it sits on top of (or against the side of) whatever part is under the mouse, snapped to the Snap size.
- **Move (2):** drag the red / green / blue arrows to slide along X / Y / Z.
- **Scale (3):** drag the ball on a face to make that side bigger or smaller (the opposite side stays put).
- **Rotate (4):** drag a ring to turn the part. **Turn** sets the step (5°, 15°, 45°, 90° or free).
- **🧰 Toolbox (T):** ready-made models in Obby, Buildings, Nature, Props and Fun (stairs, lava jumps, houses, a castle tower, trees, rocks, benches, lamp posts, a car, teleporters, trampolines…). Click one to add it in the middle of the view, or drag it onto the spot you want. **My Models** keeps models you saved (select something, then "Save selection as a model"); they're stored in your browser, so they work in all your games on that computer. Models are in `js/studio-toolbox.js`.
- A Toolbox model comes in as a group (Beginner) or a **Model** (Advanced): clicking any of its parts picks the whole thing so it moves together. **Alt-click** picks just one part. Beginner groups can be ungrouped, and become Models when you open a copy in Advanced mode.

### Beginner (no code)
- Start from a blank Baseplate or remix Candy Speedway / Sky Spiral.
- **Insert:** blocks, spawn, checkpoints, finish, kill bricks, bounce pads, speed pads, moving blocks, spinning bars, vanishing blocks, coins, teleporters, conveyors, ladders, message pads and low-gravity zones.
- **Ready-made:** the 🧰 Toolbox (see above). Parts can also be turned (Turn X / Y / Z) and shaped (block, ball, cylinder, wedge, corner wedge) in the properties panel.
- **Game settings:** sky, lighting (day / sunset / night), how players win (finish part or collect every coin), camera, lava floor, thumbnail and gamepasses.
- **Controls:** click to select, drag to move, 1–4 pick a tool, T opens the Toolbox, Q/E raise/lower, R turns 90°, Ctrl+D duplicate, Del delete, Ctrl+Z undo, drag empty space or right-drag to look, Shift-drag to pan.
- "Open a copy in Advanced mode" turns a Beginner game into an Advanced project (the original stays as it was).

### Advanced (Luau scripting)
- A Roblox Studio–style layout: **Explorer** tree (Workspace, Players, Lighting, ReplicatedStorage, ServerScriptService, ServerStorage, StarterGui, StarterPlayer), **Properties**, script tabs with a code editor, and an **Output** window.
- Insert Parts, Models, Folders, Scripts, ModuleScripts, values and more with **+ Insert** or the + on any row. Drag rows to re-parent them. Double-click a script to open it.
- Scripts are Luau/Lua: `game:GetService`, `Instance.new`, `.Touched`, `PlayerAdded`, `leaderstats`, `task.wait/spawn/delay`, `TweenService`, `RunService.Heartbeat`, `UserInputService`, `Debris`, `MarketplaceService:UserOwnsGamePassAsync`, `require` for ModuleScripts, `+=`, `continue`, backtick strings and type annotations.
- Scripts run in Workspace, ServerScriptService, StarterPlayerScripts, PlayerGui (copied from StarterGui), the Backpack and the character. Errors show the script name and line in Output (and press **F9** in a published game).
- Templates: Baseplate with leaderboard, Coin Collector, Scripted Obby.
- Luau extras: if-expressions (`local x = if a then 1 else 2`), `+=`, `continue`, backtick strings, types.
- **GUIs:** ScreenGui, BillboardGui, Frame, ScrollingFrame, TextLabel, TextButton, TextBox, ImageLabel, ImageButton, with UICorner, UIStroke, UIPadding, UIListLayout, UIGridLayout, UIGradient, UIScale, size constraints, RichText and TextScaled. StarterGui is shown over the 3D view while you edit, and copied into each player's PlayerGui (ResetOnSpawn works). `StarterGui:SetCore("SendNotification", {...})` shows a popup.
- **Remotes:** RemoteEvent, UnreliableRemoteEvent, RemoteFunction, BindableEvent, BindableFunction. Everything runs in the player's browser, so "server" and "client" scripts are in the same place; messages still arrive a moment later like on Roblox.
- **Parts:** full CFrame rotation (`CFrame.Angles`, `lookAt`, `ToObjectSpace`...), Orientation X/Y/Z, Ball / Cylinder / Wedge shapes (also WedgePart and SpecialMesh), with real collisions and raycasts on turned parts and slopes. MeshPart shows as a block.
- **Physics:** unanchored parts fall, slide, get pushed by players, float in water, and follow `AssemblyLinearVelocity`, `ApplyImpulse`, BodyVelocity, BodyPosition, BodyForce, BodyGyro, BodyAngularVelocity, LinearVelocity, AlignPosition, VectorForce, AngularVelocity and AlignOrientation. WeldConstraint / Weld glue parts together. Setting the HumanoidRootPart's velocity launches the player. Explosions push and kill.
- **Terrain:** `workspace.Terrain:FillBlock / FillBall / FillCylinder / FillWedge / Clear`. Water can be swum in (hold Space to rise).
- **Sound:** Sound objects with built-in sounds (`blockhaven://coin`, jump, hit, explosion, laser, win, lose, music...), uploaded ones (`asset://Name`) or https .mp3 links. Sounds inside parts get quieter with distance.
- **Animations:** `humanoid:LoadAnimation(anim):Play()` with built-in emotes (`blockhaven://wave`, dance, dance2, dance3, cheer, point, laugh, clap, salute, shrug, sit, punch, swing, jumpingjacks). Roblox's default emote ids also work.
- **Mouse and camera:** `player:GetMouse()` (Hit, Target, X/Y, Button1Down...), UserInputService mouse input and MouseBehavior, ContextActionService, `workspace.CurrentCamera` (CFrame with CameraType Scriptable, FieldOfView, CameraSubject, WorldToScreenPoint, ScreenPointToRay).
- **More:** Tools with a Handle (put them in StarterPack; number keys or the bar at the bottom equip them, click to use), ClickDetector, ProximityPrompt (press E / hold), Highlight, PointLight / SpotLight, ParticleEmitter, Fire, Smoke, Sparkles, Decal / Texture, CollectionService tags, PathfindingService (straight paths), NPC `humanoid:MoveTo()`.
- **Assets (📁):** upload pictures and sounds into a game and use them as `asset://Name`. They're saved with the game.
- **⬇ Save to file / ⬆ Insert file:** download any object (or a script as a .lua file) and insert it into another game. Insert also takes .lua scripts (`name.client.lua` becomes a LocalScript), pictures, sounds and Roblox **.rbxmx** models (in Roblox Studio: right-click → Save to File → .rbxmx). Binary .rbxm files can't be read.
- Not possible in a browser: the `io` library and most of `os` (there are no files or programs to reach), Roblox asset ids for meshes, images, audio and animations (they only download inside Roblox), SurfaceGui drawing, and real servers (each player runs their own copy of the scripts).

### Both modes
- **▶ Test/Play** runs your game inside Studio. **Publish** puts it on the home page under "Made by Players" with player counts, likes, visits and (if it has a Finish) a leaderboard.
- **Thumbnail:** snap the current view or upload an image, then add a title.
- **Camera:** Third person only, Third + first person (scroll all the way in), or First person only. First person is only possible if you allow it here.
- **My Games** lists every game you've made (both modes). Each one has:
  - **⬇ Download:** saves it to your computer as `name.blockhaven.json` (includes unsaved changes if it's the game you have open). Good for backups or sharing a game with a friend.
  - **🗑 Delete:** removes it for good. If it was published, it's taken off the home page too.
  - **⬆ Upload a game** (at the top) opens a `.blockhaven.json` file as a new game in your account; it never overwrites anything. Advanced games open in Advanced mode. The code is in `js/studio-files.js`.
- Projects save to your account. Creators can re-publish updates or unpublish any time. Owner accounts (`worm`, `ilvoeeli`) get a **Hide this game** button on any player-made game.

## Friends

- **Friends → Find people:** shows everyone right away (online people first), and you can type part of a name, so you don't need the exact username. People show up even when they're offline.
- See friends (online ones first, with a **Join** button when they're in a game), and accept or decline requests.
- Click anyone's head to see their profile and add or remove them.
- Only accounts can be searched; guests appear only while they're online.

## Gamepasses

- Built-in games have passes in `js/catalog.js` (`passes: [...]`). Players buy them from the game's page or the **Store** button inside the game. Built-in gamepass Bricks are split evenly between the owner accounts.
- **Your own games:** add up to 6 passes in Game Settings. A pass can give a perk automatically (speed or double jump) in Beginner games. In Advanced games, check it with `MarketplaceService:UserOwnsGamePassAsync(player.UserId, "PASS_ID")` (the IDs are shown in Game Settings).
- Player-made pass sales: the creator gets 70%, and 15% goes to each owner account.

## 3D

Every game with a character uses the same 3D avatar (hats, faces, shirts and all). Color Floor and Block Rain keep a fixed camera and simple controls. The tycoon has no character, so it stays 2D.

## Garden Grow (games/garden.html)
- New seeds: Sugar Apple, Moon Melon, Crystal Rose and Starfruit (new seeds must always be added to the END of `SEEDS`, because saves remember seeds by position). New Cosmic Sprinkler.
- New weathers with their own effects: 🥵 Heatwave (Burnt), 🌌 Aurora (Heavenly, rarely Celestial), 🟣 Plasma Storm (Plasma, rarely Shocked).
- **📋 Daily Quests** (side menu): 3 a day like "Harvest 50 fruits" or "Hatch 2 eggs". Each pays Bricks and a free seed (up to the best kind you've grown).

- The Grow a Garden fan remake, now inside Blockhaven: it uses your Blockhaven login, shows on the home page with player counts, visits and a "Most Sheckles" leaderboard, and pays **Bricks** for selling milestones (🪙 1K, 10K, 100K … 1T lifetime = +5 Bricks each, 50 max).
- Everything from the standalone version is here: free planting, weather mutations, pets and eggs, gear, servers (public + private with invites), chat, trading, stealing with 💎 Gems, and the 👑 admin panel.
- **Admin:** the `worm` account. To add another admin, add the name to `ADMIN_NAMES` near the top of the script in `games/garden.html`, and add their email to every admin check in `database.rules.json` (search for `worm@roblox-b3883`).
- Garden data lives under `gag/` in this project's database, so **progress from the old standalone page (other/gag, Firebase project grow-a-garden-e8cf5) doesn't carry over**. That page still works on its own if you want to keep it.
- **You must re-paste `database.rules.json`** into Firebase (Realtime Database → Rules → Publish), or the garden shows "permission_denied".

## Jet Brick online

- Everyone flies the **same course at the same time**. A round is named by its start time, and the walls and coins are made from that number, so every player in the round sees exactly the same course.
- Press **Fly**: you join the next round that's counting down, or start a short countdown (1.5 s alone, 4.5 s when other people are online) that others can join.
- The people in your round fly next to you as see-through ghosts with their name and score. The **last one still flying** wins +5 Bricks (only when 2+ people started the round). After you crash you watch the others until you fly again.
- There's no host: each player writes only their own `rooms/jet/{uid}`, which the existing rules already allow. The course moves at one steady speed the whole run (it doesn't speed up). Tweak `GAP`, `SPEED`, `WAIT_GROUP` and `WIN_BRICKS` at the top of `games/jet.html`.

## Blitz Arena (first-person shooter)

### Rivals-style look, movement and maps
- **Loadout** (`js/arena-loadout.js`): the same Rivals-style picker in the lobby and in the match menu. Four slanted slot cards on top, weapon tiles with pictures, and a big showcase on the right with stats and an Equip button. Weapon pictures come from `js/arena-guns.js`, which builds every gun out of boxes and renders it once into an image.
- **HUD:** health bar with a white "damage you just took" bar, a hotbar with weapon pictures (the one you're holding is bigger), big ammo count, a top bar with every player's head (grey when they're out), team scores and the timer, and a kill feed with the gun used.
- **Movement:** you keep your speed in the air and can steer (air strafing). Slide (C or Shift while running) is faster and longer, jumping out of a slide keeps the speed, holding slide when you land starts a slide, and holding it while slow crouches. Coyote time (you can still jump just after running off a ledge) and jump buffering (a jump pressed just before landing counts). The camera glides up steps, dips when you land, bobs a little while walking and leans into strafes and slides; the view widens when you're going fast. Other players move more smoothly too: between network updates the game guesses where they are from how fast they were going.
- **Maps** (`MAPS` in arena.html, `MAP_LIST` in arena-data.js): **Crossroads** (city streets, cars, a bus and four buildings: walk in through the doors, take the stairs inside up to the roofs), **Docks** (shipping containers you can climb, a warehouse with a roof, cranes and water) and the **Classic Arena**. The lobby picks a random map for each match (`&map=` in the link). `building()` makes a building with doors, windows you can shoot through, stairs and a roof; `wallRun()` makes a wall with holes in it.

### The lobby (games/arena-lobby.html), like the Rivals lobby
- Opening Blitz Arena puts you in a 3D lobby. **Walk onto a glowing pad to queue**, step off to cancel. Pads: 1v1–5v5 duels (blue, in front), Ranked 1v1 / 2v2 (gold, at the back, unlock at level 5), and Free For All, Team Deathmatch, Gun Game, Snipers, Shotguns, Melee (purple, on the sides). The green kiosk (or L) opens your loadout.
- **Parties:** press Invite next to someone in the "In the lobby" list. They get a popup and press Accept. Up to 5 per party; only the leader (👑) can queue, and the whole party goes into the match together on the same team. The leader can disband, members can leave.
- **Queue:** after 5 seconds, or as soon as the teams are full of real players, you're put in a match. Empty spots get bots. Ranked only matches you with people near your rating (the range grows while you wait).
- **How matchmaking works:** everything is in `arenaLobby/` in the database: `players/{uid}` (name, level, rating, party leader + party code), `invites/{them}/{you}`, `queue/{pad}/{leader}` and `go/{uid}`. The leader who has waited longest in a queue splits the queued parties into teams, writes a `go/` message for each player and removes them from the queue. Each player then opens `arena.html?match=ID&mode=duel2&tm=0&ranked=0&n=2`.
- **Every match has its own place in the database** (`arena/m/{matchId}`), so a busy match doesn't slow down anyone else, and the host deletes it when the match ends. After the results you go back to the lobby automatically. Opening `arena.html` without a match id sends you to the lobby.
- **Less lag:** player updates use child events (only the player who moved is downloaded, not everyone), and when you're alone with bots your browser sends 3 updates a second instead of 12 and saves the bots once a second.

### Levels, unlocks and ranks (js/arena-data.js)
- XP: 25 per elimination (+10 for a headshot), 150 for a win, 50 for a loss. Level n → n+1 needs 100 + 50·(n−1) XP.
- Weapons unlock by level: Burst 2, Uzi 3, Shotgun 4, Fists 5, Revolver + Medkit 6, Bat 7, Sniper 8, **LMG 10**, **Sawed-Off 12**, **Katana 14**, **Marksman Rifle 16**, **Crossbow 18**. Locked ones show a 🔒 in both loadout screens.
- Ranked rating starts at 1000: about +25 for a win, −18 for a loss (half when bots are in the match). Bronze → Silver 1100 → Gold 1250 → Platinum 1400 → Diamond 1550 → Champion 1700.
- Saved with the daily challenges in `users/{uid}/saves/arena` as `{ xp, rating, rw, rl, daily }`.
- Weapon stats (`W`), loadout choices, unlock levels, ranks and the pad list all live in `js/arena-data.js`, shared by the lobby and the match page.

### Inside a match
- New modes: **Shotgun Frenzy** (shotgun, revolver, bat) and **Melee Mayhem** (knife, bat, fists).
- **Daily challenges:** 3 a day on the Play tab (the same 3 for everyone), like "Get 5 headshot eliminations" or "Deal 2,000 damage". Each pays Bricks when done. Saved in `users/{uid}/saves/arena`.

- Free-for-all: first to 25 eliminations, or the most after 5 minutes. Up to 6 fighters; bots fill the empty spots and leave as real players join.
- **Game modes:** Free For All (first to 25), Team Deathmatch (Blue vs Red, first team to 40, no friendly fire, bots fill the teams evenly), Gun Game (every elimination gives you the next weapon: rifle → burst → uzi → shotgun → revolver → handgun → sniper → bat → knife, win with the knife) and Snipers Only (first to 20). Players vote in the menu's Play tab or press 1–4 on the results screen; the host starts the next match with the most-voted mode. If you're the only person there, your pick starts right away. Votes travel in each player's own `arena/players/{uid}` (`vo`), and the mode and team scores live in `arena/match`, so the database rules didn't change.
- **Duels (1v1, 2v2, 3v3, 4v4, 5v5):** like Rivals. Two teams of that size; bots fill empty spots. One life per round: the last team standing wins the round (or the team with more people / more health left when the 90-second round timer runs out), first team to 5 rounds wins. You can still join a round until the first elimination; after that you wait for the next round. If both teams are full of real players, extra people watch until a spot opens. Round state (`rd`, `rs`, round winner) is kept in `arena/match` by the host.
- **Menu tabs:** 🎮 Play (modes), 🔫 Loadout (Rivals-style: pick a slot, then a weapon card; each gun's picture is rendered once by three.js; the side panel shows stats), ⚙️ Settings (sensitivity, field of view, crosshair color and **rebindable controls** with two keys per action, saved on your device).
- Loadout: Primary (Assault Rifle / Burst Rifle / Shotgun / Sniper), Secondary (Handgun / Revolver / Uzi), Melee (Knife / Bat / Fists), Utility (Grenade / Medkit). Headshots do extra damage. The Bat knocks people flying.
- **Quick melee (F):** one swing with your melee weapon, then straight back to the gun you were holding. Rebind it in Settings.
- **Fists:** fast punches (alternating hands). While your fists are out, or during a quick melee with fists, press jump in the air to **double jump**. Quick melee + jump works in either order.
- Map: four **jump pads** launch you over the walls onto the middle platform, **health packs** (+50 HP) sit in the four corner rooms, and a **supply crate** (full health + utility refill) sits on top of the middle. Pickups come back after 20 / 35 seconds, and everyone sees when one is taken. Bots use them too.
- **Radar** (top left): walls, pads, pickups, and enemies for a moment after they shoot.
- **Medals and killstreaks:** First Blood, Double/Triple/Multi Kill, Revenge, and streaks at 3 / 5 / 8 / 12 / 20 (5+ pays bonus Bricks and is announced in the kill feed). Streaks show as 🔥 on the Tab scoreboard.
- End of match shows your accuracy, damage, headshots, best streak and K/D. The death screen shows how much health your killer had left.
- **Settings** (saved on your device):
  - Camera, like Rivals: sensitivity, sensitivity while aiming, sensitivity while scoped, field of view for non-scoped weapons (70-120), field of view for scoped weapons (how far the sniper zooms), camera shake and gameplay effects (FOV kick when you slide, fly off a jump pad or double jump). Reset camera puts them back.
  - Crosshair: style (cross, T, dot, circle, X, circle + cross), any color (color wheel), line length, thickness, center gap, center dot, opacity, outline + outline thickness, dynamic (spreads with your accuracy), show while aiming, hit markers, with a live preview and Reset crosshair.
- When a match ends, your mouse is let go (no pointer lock) so you can see the results and vote. When the next match starts, the menu comes back: click Play to jump in.
- Controls: WASD, Space jump, C slide, click shoot, right-click aim, R reload, F quick melee, 1–4 or scroll to switch, Q last weapon, G grenade, Tab scores, Esc menu. Phones get on-screen buttons.
- Rewards: 2 Bricks per elimination, bonus Bricks for 5+ killstreaks, plus 25 / 15 / 8 for finishing 1st / 2nd / 3rd. The leaderboard tracks the most eliminations in one match.
- Passes are cosmetic only (Golden Arsenal, Firework Finisher), so nobody can pay to win.
- Like Color Floor, one player's browser runs the bots and match timer. Each player's browser applies the damage it receives. Change the numbers at the top of `games/arena.html` (`KILL_GOAL`, `MATCH_MS`, `BOT_FILL`, weapon stats in `W`).

## Color Floor online

- Everyone shares one server. A match starts 8 seconds after someone joins; bots fill the match up to 8 players (`LOBBY_SIZE`).
- One player's browser quietly "hosts" the rounds and bots. If they leave, another player takes over within a few seconds.

## Brick Factory Tycoon (games/tycoon.html)
- A 3D Roblox-style tycoon on the Blockhaven engine. Walk onto the green buttons in your plot to buy the next thing: 94 builds including 16 dropper tiers (Starter up to Eternal), 9 conveyors with 6 dropper spots each, 18 glowing upgraders (x1.5 up to x100), walls, windows, lamps, a garden, fountain, statues, an Auto Collector, a glass roof and a Rainbow Sky Statue. Decorations add income bonuses.
- 4 floors: floor 1 has conveyors A, B, C; floors 2, 3 and 4 have two conveyors each (D/E, F/G, H/I). Ramps zig-zag up the right side of the factory, with a walkway beside each ramp hole. Walls, windows and the roof grow with the building.
- Bricks melt into your Bank; step on the blue Collector pad to cash it in. Turn the red Hand Crank (E) for early cash.
- Pets: the striped egg tent west of the spawn sells 10 eggs: Common, Farm, Rare, Jungle, Epic, Ice, Legendary, Candy, Mythic and Space. Hatch 1 or 3 with cash. There are 47 blocky pets in 6 rarities (Common → Exotic), including secret ones (Brick Titan, Void King). They follow you and boost cash, mining power, golden-brick chance, dropper speed or the crank. 5 of the same pet combine into Golden (2x), and 5 Golden into Rainbow (4x). **Combine all** does every group at once, and stored pets of the same kind stack into one card with a count.
  - **Brick hatch**: every egg has a "🧱 Hatch 50 · 50 Bricks" button (`BRICK_ROLL`). Tap once to arm it and again to spend. `brickHatch()` reads `users/{uid}/bricks`, writes the new total, and only hatches after that write works. It then shows a summary of what you got, grouped by pet. An egg's Brick hatch unlocks once your lifetime earnings (`S.total`) reach that egg's cash price (`brickUnlocked`), so 50 Bricks can't skip you straight to Space pets.
  - **Rebirths grow your pets**: you start with 2 pets out and get +1 at rebirth 1, 3 and 6, up to 5 (`SLOT_REBIRTHS`, `MAX_SLOTS`). The Rebirth-shop "Early Pet Slot" unlocks the next one sooner. Storage is 100 + 50 per rebirth (`petMax()`).
  - **Pet art**: `petArt(k, g, secret)` draws an SVG portrait of each pet from the same `look` object the 3D `petMesh` uses (ears, snout, stripes, spots, mask, horns, antlers, spikes, crown, halo, orbiting stars, helmet, shades, jelly slimes, coiled snakes…). Golden pets are recoloured on a gold ramp, Rainbow pets spin through colours, and secret pets you haven't found show as a black shadow. The 3D pets get the same parts; slimes squish and orbit stars spin. `S.seen` records every pet you've found, for the Pet Index.
- The plaza: the Mine (hold E on rocks for Coal, Iron, Gold, Crystal and Starstone; better pickaxes reach rarer rocks), the Research Lab (cash + ore for permanent boosts), the Contract board (jobs for rewards; every 5 pay 10 Bricks), a Treasure Tower obby with a chest every 15 minutes, a Daily chest with streaks, meteor showers and Rush Hours.
- Rebirth at the purple pad (+50% income, a Rebirth Token for the Rebirth shop). Research, ore, pickaxes and pets stay. Goals pay Bricks.
- **The Mine** (`buildCave`, `spawnRock`, `strike`, `breakRock` in tycoon.html): a rock mountain with a cave inside, drawn with three.js. It has low-poly boulders, a roof that fades away when you walk under it, stalactites, glowing crystals (amber near the door, blue further in, pink at the back), wooden supports with flickering lanterns, and a minecart rolling on a track. The walls and floor are still engine parts (slate and cobblestone materials) because they're what you bump into; each rock also has an invisible ball inside it for the same reason.
  - **Rocks** are lumpy low-poly shapes (`rockGeo` pushes each corner of an icosahedron in or out) with ore sticking out: coal lumps, shiny iron, gold gems, glowing crystal and Starstone spikes. Deeper rocks are darker.
  - **Mining:** each hit squashes and shakes the rock, makes it a bit smaller, sends chips flying, shows the damage and fills a health bar over it. When it breaks, it bursts, the ore jumps out and flies into you, and "+3 Coal" pops up. Rocks grow back out of the ground. Short sounds are made with WebAudio (`sfx`).
  - **Pickaxe in hand:** in the mine your pickaxe (`pickModel`, 6 looks) hangs from your right hand. Holding E swings it: up behind your head, then down, and the hit lands when it comes down (`swingCurve`). Other players hold their pickaxes too and swing while they mine (`pk` / `mn` in the plots room). The pickaxe shop is a stall with every pickaxe hanging on the wall; ones you don't own are dark shapes.
- **Animations everywhere:** panels pop in and their cards slide in, buttons lift and press, cash counts up and flashes green, "+$" floats over the crank, collector and meteors, ore counts bump, things you build grow out of the floor with a ring and sparkles (`growNew`), eggs bob and spin, the lab orb floats with rings around it, the daily chest's lid peeks open and the fountain ripples. Switching on "reduce motion" on your computer turns the screen animations off.
- **🙈 Hide pets** (menu button) cycles through: everyone's pets → only yours → none. Hidden pets still give their boosts. The setting is remembered on that device.
- **Keeps earning in another tab:** browsers stop the 3D world when you switch tabs. `onBackgroundTime` (game-common.js) adds that time back: your income goes into the Bank (or straight to cash with the Auto Collector), and you get a message saying how much you made.
- Servers: up to 4 players per server, 10 servers. You join the first one with space (or `?server=N`); the 🌍 Servers button shows how full each is and lets you switch. Each server has its own rooms: `rooms/ty<N>` for avatars and `rooms/typ<N>` for plots (`{ n, plot, b: built ids, pt: pets out }`), so you see the factories and pets of the people in your server. Uses the existing database rules.
- Old 2D saves keep their rebirths, tokens and Rebirth-shop perks.

## Brainrot Heist (games/brainrot.html)
- Top-down 2D. Brainrots walk down the red carpet: press E next to one to buy it. It walks to your base and earns cash; walk over its stand to collect.
- Steal from other bases (E next to a brainrot), carry it home, slap thieves with F, lock your base with the red button. Lucky Hour (3 minutes of every 20) brings rarer brainrots. Gear shop, Index, rebirth (+50% cash, +2 slots).
- Online: everyone shares one server under `rooms/brainrot`. Empty bases are bots that lock up, chase you and try to rob you. Uses the existing database rules.
- **⚗️ Fusion Machine** (next to the Gear Shop): put in 3 brainrots of the same rarity and, after a short wait, get a random brainrot of the next rarity (sometimes Gold, Diamond or Rainbow). Sound effects for buying, stealing, slapping and new finds.
- **More brainrots:** 13 new ones, including Tim Cheese, Brr Brr Patapim, Chimpanzini Bananini, Ballerina Cappuccina, Cappuccino Assassino, Bombardiro Crocodilo, Tung Tung Tung Sahur, Tralalero Tralala, Odin Din Din Dun, La Vacca Saturno Saturnita and Garama and Madundung.
- **New mutations:** Candy x2, Galaxy x4, Lava x6 (on top of Gold x1.25, Diamond x1.5, Rainbow x10). `rollMut()` picks them.
- **Server events** (`EVENTS`): every 8 minutes a 2-minute event: Lucky Hour, Rainbow Rain, Lava Storm, Candy Party, Brainrot God Rush, Galaxy Night. They're worked out from the server clock, so everyone gets the same event and the same carpet. The banner shows the event or the countdown to the next one, and the carpet glows in the event's colour.
- **🎡 Spin the Wheel:** a free spin every 4 hours (`S.spinAt`). Prizes: cash, Epic / Legendary / Mythic brainrots, a 2x cash boost for 15 minutes (`S.boost`), 25 Bricks, or a rare Rainbow Legendary.

## Zombie Apocalypse (games/zombies.html)
- 3D wave survival on the Blockhaven engine, in a little town (houses, wrecked cars, crates, trees, street lamps, a wall all around).
- Click to lock the mouse and aim with the crosshair (Esc frees it; Shift lock puts the camera over your shoulder). Click or hold to shoot, R reloads, 1-7 switch guns, B opens the gun shop. Phones get a FIRE button.
- Waves get bigger and tougher: walkers, fast runners (wave 3+), big tanks (wave 4+) and a boss every 5 waves. Zombies use the Zombie animation pack and slide around houses instead of walking through them.
- Coins from kills and cleared waves buy guns (Pistol, SMG, Shotgun, Assault Rifle, Sniper, Minigun, Ray Gun), upgrades (health, damage, speed, healing) and medkits. Headshots do double damage; the sniper and ray gun shoot through several zombies.
- When you're eaten: Bricks for every wave you survived, and your best wave goes on the leaderboard. Gamepasses: 2x Coins, Medic (+50 health), Sprinter.
- Each player fights their own horde (zombies aren't shared online), but everyone in the game can see and chat with each other (`rooms/zombies`).

### Zombie Apocalypse: aiming, the gun in your hand, shooting (fixed)

While a run is on, the game switches the engine into **aim mode** (`world.setAimMode(true)` in js/engine.js): click once and the mouse locks, moving it turns the camera, the camera sits over your right shoulder at chest height, and your character always faces where you aim — like Roblox shift lock. The shop and the game-over screen switch it off so you get your mouse back (Esc also frees it).

Your gun is a small 3D model (`makeGun` — a different shape for each of the 7 guns) held in your right hand. Every frame `holdGun` points both arms where the camera aims, up and down too, and the gun kicks up when you shoot. Bullets go where the crosshair is (a ray from the camera), with a flash and a tracer coming out of the gun's barrel.

What was broken: the engine let go of the mouse lock every frame in third person (unless Shift Lock was on), so the lock never stuck; and clicking while locked crashed the click handler before the game heard the click.

## Pet Haven (games/pets.html)
- Hatch eggs at the Nursery, then look after your pet: its needs (hungry, sleepy, school, camping…) send you around town. Tasks pay Bucks, hatch eggs and grow pets from Newborn to Full Grown.
- Neon Cave: 4 Full Grown of a kind → Neon, 4 Full Grown Neons → Mega Neon. Ride / Fly potions, Age-Up potions, furniture for your house (beds, bowls and baths also look after your pet), a daily reward, and trading with other players.
- Online under `rooms/pets`. Uses the existing database rules.
- New pets: Hamster, Parrot, Koala, Lion, Pegasus, Shadow Dragon and Nine-Tailed Fox, plus a **Golden Egg** ($12K, only Ultra-Rare and Legendary pets). Sound effects for tasks, growing up and hatching.
- **Ocean Egg** ($3,000 at the Nursery): Crab, Clownfish, Dolphin, Sea Turtle, Shark and Kraken. They only come from this egg (`only: "ocean"`).
- **Gifts** at the Pet Shop: Small, Big and Massive Gifts with Bucks, eggs or (rarely) a Legendary pet.
- **Vehicles** at the Pet Shop: Scooter, Go-Kart, Hoverboard (30/60/90% faster). Press **V** to hop on and off; other players see your ride.
- **Pet tricks (T):** your pet learns a new trick at every age (Sit, Jump, Spin, Dance, Backflip, Rainbow Loop). A trick pays $10 once a minute.
- **Paycheck** every 10 minutes you play, and a **day and night cycle** (12 minutes) with a warm light around you at night.

## Blitz Arena: dying and the menu
- When you die, the mouse is let go so you can click the death card. **▶ Respawn** (or Space, or clicking around the card) locks the mouse again; browsers only allow that right after a click or key press, so once the timer runs out you respawn on that click. **Change loadout** opens the loadout tab on top.
- The menu always sits above the death card (`#menu` z-index 12, and `showMenu()` hides the card). Before, tabbing out while dead left the card on top of the menu, swallowing every click, so you couldn't get back in. Coming back respawns you straight away if the timer has run out.
- Canvas text (lobby signs, name tags, Color Floor messages, Brainrot's wheel) now shrinks or squeezes to fit instead of running off the edge.

## Blitz Arena: more Rivals weapons, blast jumping, bots that fit you
- **New weapons** (js/arena-data.js; models in arena-guns.js), unlocked by level:
  - **Primary:** Energy Rifle (9), Flamethrower (11), RPG (15), Minigun (20), Grenade Launcher (22).
  - **Secondary:** Energy Pistols (13).
  - **Melee:** Scythe (17), Chainsaw (19), Battle Axe (21).
  - **Utility:** Flashbang (3), Smoke Grenade (8), Molotov (12).
- **Weapon fields:**
  - `proj` fires a real projectile (rocket or grenade), with `splash` for the blast radius and `pspeed` for how fast it flies. `speed` stays the run-speed bonus.
  - `spin` is the Minigun's spin-up time before it fires; `firingSlow` slows you while it fires.
  - `recharge` (Energy Rifle and Pistols) refills the battery by itself after a short pause, so there's no reloading.
  - `tracer` sets the bullet colour.
- **Projectiles** (`spawnGrenade` type 0–5: grenade, rocket, launcher grenade, flashbang, smoke, molotov):
  - Every player simulates them, so everyone sees them, but only the thrower works out damage. They're sent as `[x,y,z,vx,vy,vz,type,fuse]`.
  - Rockets and launcher grenades pop when they touch someone; rockets and molotovs go off when they hit anything.
  - Flashbangs whiten the screen of anyone looking towards them (each player checks for themselves). Smoke makes a cloud for 9 s. A molotov leaves fire for 5 s.
- **Blast jumping:** an explosion pushes you away (`blastPush`), always partly upward, so a grenade or rocket at your feet launches you. Each player works this out for themselves, so other people's blasts push you too. Your own blasts only do a quarter of their damage to you (a rocket jump costs about 23 HP).
- **Cooking:** with a throwable selected, **hold** left-click (or hold the quick-grenade key) to aim. A white arc and a ring show where it will land, and the arc turns red when a grenade is about to go off. Let go to throw. Holding a real grenade shortens its fuse, and it leaves your hand by itself just before it would explode.
- **Crosshair while aiming:** "Show while aiming" is now on by default (existing settings were switched on once).
- **Bots fit your skill** (`botSkill`): their skill comes from your level, your recent K/D (an average kept on this computer as `arena-kd`) and how the current match is going. Every kill or death retunes them, so if you keep dying they ease off, and if you're winning easily they sharpen up. Each bot gets a small random offset.

## Admin panel "Worm Admin" (js/admin.js) — only for the account named "worm" (and people you give it to)

Open it with **Insert** (you can change the key in ⚙️ Settings) or the 👑 button. Drag it by the title bar, resize it from the corner, and search every hack from the search box. Every hack has an on/off switch and a **"+ key"** button: click it, press a key, and that key turns the hack on and off from now on. Every number has a slider **and** a box where you can type any number — no limit, even past the end of the slider. **Everything is remembered** — which hacks are on, every number, key binds, emote loop, spawn options, the last tab and where the panel was — in this browser *and* in your account (`adminCfg/{your uid}`, which only you can read), so it carries over between games, reloads, leaving, other tabs and other computers. Whichever copy was changed last wins. **End** = panic key (everything off). The hacks that are on show in a list on the side of the screen.

- 🏃 **Movement** — Fly (W flies where you look, E up, Q down, speed setting), Noclip, Speed, Jump power, Infinite jump, Gravity (below 1 floaty, below 0 you fall up), Wall climb, Anti-void, Click teleport (Ctrl + click).
- ⚔️ **Combat** — God mode, Aimbot (FOV + snap speed), Silent aim (FOV), Triggerbot, Hitbox expander, Infinite ammo, Rapid fire, Insta fire (no wait between shots or swings), Instant reload, Full auto (every gun), Wallbang (bullets and melee through walls), Melee reach (hit from any distance; with Wallbang, across the whole map — Silent aim also steers melee swings), No recoil & spread, Damage multiplier, Kill aura (range), Freeze enemies, Kill all. (Which ones show depends on the game: Blitz Arena has nearly all of them, Zombie Apocalypse has the gun ones plus kill aura, freeze and "Kill all zombies".)
- 👁 **Visuals** — ESP (boxes, names, distance, health bars, drawn on a see-through layer over the game; zombies too), Tracers, Fullbright, No fog, Field of view, Freecam (WASD/E/Q, Shift = fast; you stay still).
- 🌍 **World** — Spawn physics bricks, boxes and balls (any size, any amount, random or picked colour; only you see them) and an emote picker with **Loop** (keeps going forever, even while you walk; other players see it loop too).
- 🎯 **Players** — pick someone from the dropdown, then Teleport, Stay behind, Orbit (radius and speed), Headsit or Spectate.
- 🎁 **Give** — each game's stuff. Brick Factory Tycoon: cash, rebirths, best pickaxe, **pet picker** (any pet, any grade, any amount), **Max pets** (5 pet slots filled with Cosmic copies of the best pet), **Max factory** (builds everything), ore.
- 🛠 **Manage** — find someone: give Bricks, ban (1 hour … forever, or a custom number of hours), unban, give them the panel with **Full** control or only the parts you tick.
- 👑 **Admins** and ⛔ **Bans** lists, ⚙️ **Settings**.

How it's built: each game tells admin.js what it supports (`registerHacks`) and hands over its camera and players (`ctx`). The game asks `hack("fly")`, `mul("speed")`, `val("flySpeed")` while it runs its physics, and calls `adminFrame(dt)` right before drawing — that's where ESP, tracers, freecam, spectate, FOV, fullbright and following happen, the same way in every game.

How it's protected: the panel is just JavaScript, so anyone could *open* it with devtools — but everything that touches other people (Bricks, bans, admins) is checked by **database.rules.json** on Google's servers. Only the signed-in account `worm` (or someone you gave that permission) can write to `admins/`, `bans/` or someone else's Bricks. Nobody can ban `worm` or remove your admin. A banned player sees a ban screen, and the rules also refuse their chat, rooms, matches and messages until the ban ends.

## Blitz Arena: hits that didn't count when lagging (fixed)

Your browser decides you hit someone and sends it to them; their browser takes the health off. Three things could quietly throw a real hit away:
1. Their game ignored hits more than 3 seconds old (lag easily does that). Now a hit only doesn't count if it was meant for their previous life (before they respawned) or is really old.
2. The anti-cheat measured speed between two updates. When someone lags, their updates stop and then arrive in a burst, which looked like speed hacking, so that player was flagged and their hits ignored for a minute. Now speed is measured over at least 0.75 s, so lag bursts look like normal running (real speed hacks are still caught).
3. The database refuses hits over 200 damage, so huge hits (Kill all, damage multiplier) silently failed. Hits are now capped at 200, which is still two full health bars.

## Messages with friends (js/dms.js)

The ✉️ button (bottom-right on the home page, in the top bar in every game) opens your Messages: your friends with a green dot when they're online and which game they're playing, newest chats first, with unread counts. Click a friend to chat. When a friend messages you, you get a pop-up with a little ding **wherever you are on the site — even in the middle of a game** — plus a red number on the ✉️ button and in the tab title. Click the pop-up to reply. Typing in a chat never moves your character.

Stored as `dms/{a_b}` (the two uids sorted and joined with `_`) and `dmInbox/{you}/{friend}` (last message + unread count). The rules only let the two people read a chat, only friends can message each other, messages can't be edited or faked, and banned players can't send.

## Anti-cheat (js/anticheat.js)

Each player's browser watches everyone else's movement. Moving faster than the game allows for 1.5 s, or hovering in the air for too long without falling, flags that player for 60 s: they get a "⚠" by their name, a toast says who, and in Blitz Arena their hits stop counting. Big jumps (respawns, teleports) are ignored. Admins are never flagged. The `__game` test hooks only exist on `localhost` now, so typing them into the console on the real site does nothing.

Honest limits: the code of any website can always be read in devtools — that's normal, and why the rules do the real protecting. Someone can still change *their own* save (like their own Bricks) from devtools, because their profile belongs to them; fully stopping that needs a game server.

## Online status and avatar fixes

- Presence now puts you back online by itself if your "online" entry gets wiped (e.g. after your Wi-Fi blipped) while you're still connected, so friends playing a game no longer show as offline.
- The "Textures off" performance setting no longer removes shirt/pants/face pictures from avatars (that was making bodies plain white).

## Camera: look all the way up and down

The camera can now tilt almost straight up and straight down (about 85°) in every game. Before, the third-person camera could barely go below your head, so you couldn't look up. Like Roblox, the camera now bumps into things: a ray is shot from your head back toward where the camera wants to be, and if it hits the floor (when you look up) or a wall, the camera sits just in front of it. When it gets squeezed right up to you, your character is hidden so it doesn't block the view. Blitz Arena's first-person view goes a little further up and down too.

## Brick Factory Tycoon: Cosmic pets

After Rainbow comes **Cosmic**: put 5 Rainbow pets together (or use "Combine all") to make a Cosmic pet with an **8x** boost. In the pet menu it gets deep-space colours, a nebula behind it and twinkling stars. In the world it glows with a slow purple pulse and has little stars circling it. There's a new goal for making one, and the admin panel can give Cosmic pets directly.

## Blockhaven's own art instead of emojis (js/emoji-art.js)

Every emoji the site uses (326 of them) has its own drawing: a small 32×32 SVG in one chunky sticker style, bright flat colours with a dark outline. `ui.js` loads emoji-art.js on every page, and it watches the page (a MutationObserver): whenever text with an emoji appears — menus, buttons, game HUDs, chat, DMs — the emoji is swapped for its drawing. The real emoji stays inside, invisible, so copying text still copies the emoji. Things drawn on a `<canvas>` (3D name tags, some 2D games) keep normal emojis.

Most drawings come from small "generators": one function draws any animal face from a recipe (ears, snout, colours…), others draw faces, hands, fruit, flowers and blocky people, so 300+ drawings stay small. To add one, add a line to `ART` with the emoji as the key. A page can opt out with `<html data-no-art>`, and an element with `class="no-art"`.

## Animation Editor (animator.html, js/animator.js, js/customanim.js)

Make your own **emotes** and **animation packs** and sell them in the Marketplace (Marketplace → "🎬 Make an animation or emote").

- Pick a body part (click it on the avatar, or the buttons) and turn it with the sliders (forward/back, twist, out to the side; the boxes take any number). That saves a **keyframe** — a pose at that moment on the timeline. Add a few, press Play, and the avatar blends smoothly between them. Drag the diamonds to move keyframes; Space plays, K adds a keyframe, Delete removes one.
- An animation pack has three parts: Idle, Walk (one step cycle, it repeats) and Jump. Emotes can loop.
- "Start from" copies a built-in emote into keyframes so you can change it. Mirror, copy/paste pose and reset help.
- Save draft keeps it in your browser; **Publish** puts it in the Marketplace (10 Bricks, creators keep 70% of sales, like other items). "Edit in the Animation Editor" on your item saves changes to it.
- In games, custom emotes appear in your emote menu (the . key) and packs can be worn from the item page or the Avatar editor. They're called `m:{itemId}`; other players' games load the same item, so everyone sees them.

## Game upgrades (Dec 2026)
- **Lava Rising** (games/lava.html): today's tower is made from the date (`buildTower(day)`), so everyone in the server climbs the same one and it changes daily. 5 zones every 60m (Grassy Base, Crystal Caves, Candy Clouds, Storm Peaks, Outer Space) with their own colours, sky and tricks (vanishing, elevators, bounce pads, spinning bars on wide plates, kill strips to hop, low gravity in space). Rest platforms with coins every 25m (+3 Bricks). ❄️ orbs freeze the lava for 6 s, 🚀 orbs give super jump for 10 s. The lava speeds up over time and "rubber-bands" (much faster if you're 35m+ ahead). Climb meter on the right with everyone's heights, your best and the lava; red glow when it's close; end screen with zone, time and coins.
- **Block Rain** (games/rain.html): shadows show where blocks land; block kinds (normal, big, speedy, zigzag, bombs with a blast circle); a new wave every 20 s with a pattern (wall with a gap, bomb storm, speedy rain, barrage, zigzag, giants), repeating harder; power-ups (slow-mo, shield, magnet, double points, shrink, smash); dash with Shift / double-tap / swipe (can't be hit mid-dash); +25 for close dodges; coin streaks up to ×5; floating score pops, screen shake and sounds.
- **Candy Speedway** got part 2 "Sugar Rush" (backwards conveyor, ladder, low-gravity cloud jump, sliding gumdrops, bounce steps, spinner gauntlet, 20 coins). **Sky Spiral** is two laps (44 platforms, five spinners, smaller platforms on lap 2). Both use new leaderboards (`scoreBoard: "candy2"` / `"spiral2"`) because the courses are longer.

## Account settings (avatar menu → ⚙️ Account settings)
- **Display name** (`users/{uid}/displayName`, 2–20 characters, any time): shown instead of your username everywhere. `watchUser` hands games `profile.username` = the name to show and `profile.handle` = the real @username, so every game shows display names without changing.
- **Password** (any time): Firebase wants proof it's you, so it re-checks your current password (`reauthenticateWithCredential`) and then `updatePassword`.
- **Username** (once a week): your account's hidden login email never changes, so:
  - `aliases/{new name}` = the name you signed up with. Logging in looks there first (it's readable before logging in), so your new name logs you in. Your sign-up name still works too and stays yours (`usernames/{sign-up name}` is never deleted, so nobody else can take it).
  - It's one write: `nameChanges/{uid}` (server time), `usernames/{new}`, `aliases/{new}`, your `username`, and removing the previous name + alias. The rules only accept `nameChanges` if the last one was 7+ days ago, and a new `usernames` entry only in that same write. Changing just capital letters is free.
  - Owner/admin checks use the sign-up name (the login email), so renaming never loses your powers.

## Color Floor: admin hacks and smarter bots
- Hacks (registered in colorfloor.html): **God mode** (you never fall), **Speed**, **Autopilot** (walks you to the middle of the nearest right tile), **ESP** (wrong tiles go dark and sink while everyone is picking, plus boxes/names on players and bots), **Freeze** (bots stand still), teleport to players, and actions: Run the match (become the host), Knock out every bot, Skip to the drop, Start the match now. Bots are simulated by whoever hosts the match, so the bot actions and Freeze only work while you're the host.
- Bots: each has a skill. They react after a human-like delay (faster for good bots and in later rounds), only pick tiles they can reach in time, prefer bigger groups of the right colour and spots other bots aren't heading for, aim near the middle of the tile, make "near miss" mistakes (a wrong tile next door) more often as rounds go on, and good bots often notice the mistake and run to a right tile.

## Admin hacks in Jet Brick
Jet Brick doesn't use the 3D engine, so it registers its own hacks with `registerHacks`:
- **God mode** (the floor and walls can't crash you), **Noclip** (fly through walls), **Fly** (no falling: hold to go up, S / ↓ / Shift to go down, let go to hover), **Speed** (your course scrolls faster, only for you), **Jump power** (stronger jetpack), **Gravity**.
- New: **Autopilot** (aims for the middle of the next gap) and **Coin magnet** (any range). They're in `FEATURES` in admin.js and only show in games that list them.
- Give tab: Score, Coins and Shields with Give / Take / Set to.
- Visuals (ESP on the other flyers, FOV, freecam, fullbright) work too: Jet hands the panel its camera and calls `adminFrame(dt)` every frame.

## Admin: finding and banning people
- **Find anyone, anywhere** (`searchUsers` in admin.js): Manage tab Find and the Bans tab search look up usernames (exact, or how they start), display names (how they start) and everyone online, so the person doesn't have to be in your server. Several matches → "Who did you mean?". Display-name search needs `users/.indexOn` and read access on `users` (in database.rules.json).
- **Bans tab**: one ban length + reason at the top, then **In this game**, **Online on Blockhaven** and **Banned** lists, each person with ⛔ Ban / Unban and 🛠 (open in Manage). The search box filters the lists and also finds everyone on Blockhaven.
- **Home page**: click anyone (friends, Find People...) and admins with the Ban permission get a ban box on their profile (length, reason, Ban / Unban).
- All three use the same `banUser` / `unbanUser` / `canBanUid` (never the owner, never yourself, only the owner bans other admins).

## Bans kick you out
Every game page runs admin.js, which listens to `bans/{you}`. The moment you're banned (or if you open a game while banned) you see "You've been banned" for 2.5 s, the game stops hearing your keys and mouse, and the page goes back to the home page (which shows the ban screen until it runs out). Leaving the page closes the game's connection, so the server removes you from the room (`onDisconnect`) and other players stop seeing you. `rooms/$game/$uid` now lets a banned player delete their own entry (but still not write a new one).

## Admin: give, take or set
- **Bricks** (Manage tab, needs "Give Bricks"): Give adds, **Take** removes (reads what they have first, so it stops at 0), **Set to** makes it exactly that number.
- **Game money** (Give tab): a give row can have `get()` and `set(v)` instead of `run(v)`; then the panel shows the current amount and Give / Take / Set to buttons. Used for Cash (tycoon, Brainrot Heist), Bucks (Pet Haven), Coins (Zombie Apocalypse), XP (Blitz Arena), Rebirths (tycoon) and Gold (Build a Boat). Garden Grow already had its own Give/Take/Set.

## Brick Casino (games/casino.html)

Player-vs-player coinflips for real Bricks. Pick Crowns or Bricks and a bet; when someone matches it the coin flips and the winner takes the pot. With no game server, the database rules (`casino` in database.rules.json) keep it fair:
1. Making a flip takes your bet out of your Bricks in the same write — no payment, no flip. Joining does the same for the other player.
2. Joining stamps the flip with the **server's** clock; nobody controls that millisecond. Even = Crowns, odd = Bricks.
3. Only the winner can mark it paid, and only by adding exactly both bets. Wins are collected automatically (even if you were away).
4. The maker can cancel and get exactly their bet back until someone joins. Old finished flips get tidied up.

### House games (js/casino-games.js)
Tabs along the top: Coinflip, Blackjack, Roulette, Slots, Crash. Each tab's game is only built the first time you open it, and the page remembers your last tab (also `casino.html#slots` etc.).
- Every house game takes the bet first with `increment(-bet)`, then pays winnings (bet included) with `increment(+n)`. The `>= 0` rule on Bricks stops anyone betting more than they have.
- **Blackjack:** 6-deck shoe, dealer stands on 17, blackjack pays 3:2, double and split (up to 4 hands, split aces get one card).
- **Roulette:** European wheel (one green 0). Numbers 35:1, dozens/columns 2:1, red/black, odd/even, 1–18/19–36 1:1. Right-click takes a chip off.
- **Slots:** paytable tuned to return about 88%, plus 10% of every bet goes into the shared **jackpot** (`casino/jackpot`). Each spin is stamped with the server's clock (`casino/spins/{uid}`); the clock picks the symbols, and a time where `t % 500 === 77` (bets of 10+) is the jackpot. The rules check the bet was paid, that only up to 10% goes into the pot, and that a jackpot claim is a real, unclaimed winning spin that adds exactly the pot to your Bricks.
- **Crash:** crash point = 0.99 / (1 − random), so it reaches 2× half the time and 10× one time in ten. Auto cash-out optional.
- Leaving mid-round (Blackjack hand, Crash rocket) loses that bet, like walking away from the table.
- **Coinflip vs the house:** "Flip the house" flips straight away with no other player (fair 50/50, win double).
- **Group Pot** (`casino/pots`): 2–8 players each pay the same bet; one wins everything. Seats are `seats/0..7` and `n` counts them. It starts when the last seat fills, when the host presses Start (2+ players), or when anyone in it presses Start after 2 minutes. The server stamps `rollT`; seat `rollT % n` wins. The rules check joins pay exactly the bet, nobody sits twice or moves other seats, only the winning seat can collect, and only `bet × n`.
- **Crypto Exchange:** five made-up coins. Prices are a formula of the server's time (waves + wiggle), so everyone sees the same price and the chart can show any past time without storing anything. Buying/selling is one write: `bricks` and `crypto/{coin}` (in `users/{uid}`) change together. 1% fee each way.

## PLS DONATE (games/donate.html)
12 booths in a ring (`donate/booths/0..11`). Walk up, press E (or tap the prompt) to claim one, edit your sign, colour and donation buttons, or donate to someone else's.
- Your game stamps your booth with the server time every 25 s and frees it if you disconnect (`onDisconnect`). A booth not stamped for 90 s can be claimed by anyone.
- **Donating:** one write puts a gift in `donate/gifts/{receiver}/{id}` and takes exactly that many Bricks off you. The receiver's game collects it (deletes the gift + adds exactly the amount), even if they were offline when you gave it. Only the receiver can collect.
- A line in `donate/feed` shows everyone the donation (+ a floating "+50 🧱" over the booth). The rules only accept a feed line written together with a real gift of the same amount.
- `donate/stats/{uid}` keeps your raised/donated totals (Top donators board); "Most raised" is the game's leaderboard.

## Build a Boat (games/boat.html)
Since v3.36 this is Worm's Block Boat with real boat physics. See the v3.36 section below for how it works.
(The older v3.x notes further down about the dock grid, `makeObstacles()` and harbour stalls are for the old version.)

## Saving, tabs and connection problems (all games)
- **One copy of a game at a time:** each open game writes a random id to `users/{uid}/sessions/{gameId}`. If you open the same game in a second tab or on another device, the first one shows "Open somewhere else", stops saving and offers "Play here instead". Before this, an old tab could overwrite a newer save; that's how someone could rebirth and "keep" their money.
- **Safer saves:** `writeSave` removes anything Firebase would refuse (undefined, NaN, Infinity) before saving, and tells you if a save fails instead of failing silently.
- **Background tabs:** `onBackgroundTime(fn)` gives games the seconds they missed while in a background tab. Brick Factory Tycoon, Brainrot Heist and Pet Haven (paychecks) use it; Garden Grow already works from real time.
- **Seeing other players:** the 3D engine now uses the server's clock to decide whether a player's entry is too old (someone whose computer clock was a few minutes off used to be invisible). After a Wi-Fi drop, games write your whole entry (name, look, position) back into the room, not just your position (engine.js and topdown.js `joinRoom`). A broken avatar falls back to the default look instead of making that player disappear.
- **Chat errors** now say why a message didn't send. "(permission denied: the database rules need updating)" means the rules in the Firebase console are older than `database.rules.json`, so re-paste them.
- **Emotes:** the face and hat/hair sit on a holder that follows the head (`syncHead` in avatar3d.js), so bowing or headbanging takes them along.

## Updates and the changelog (js/updates.js)
- To ship an update, add an entry at the TOP of `UPDATES` in `js/updates.js` with a higher version, then upload.
- The home page shows a "What's new" pop-up with every update a player missed (their last seen version is kept in `users/{uid}/seenVersion`). The menu has "📰 What's new" to open it again.
- Open pages re-download `updates.js` every minute and when you come back to the tab. If its version is newer than the one the page started with, a banner says "Update out! Reload". In games it's a small banner so it doesn't stop the game.

## New games (v3.0)
- **Orbit Idle** (`games/orbit.html`): rings around a sun earn stardust per lap. Every lap of an outer ring gives the ring inside it +1%. Supernova at 10M stardust gives stars (+25% each, forever). Offline earnings at half speed for up to 8 h.
- **Collect 1M Coins** (`games/coins.html`): a 3D world with 5 zones behind gates. Upgrades: speed, magnet, coin value, more coins. Rebirth at 1M.
- **Shred 1B Dollars** (`games/shred.html`): printer → belts → shredder. Upgrade the bill type, print speed, clicks and belts. Meltdown at 1B for double money forever.
- **Draw Me** (`games/draw.html`, database `draw/`): online draw-and-guess. The host (whoever joined first) runs the rounds. The secret word is never stored, only a hash of it, and guesses are checked against the hash, so nobody can read the answer from the database. Drawer gets +60 per correct guesser.
- **Beat Battle** (`games/beat.html`): a rhythm battle. Songs are made from a seed number, so they're the same every time. Music is synthesized live with Web Audio, and the arrows use the audio clock so they always match the beat. Timing windows: SICK 0.045 s, GOOD 0.09 s, BAD 0.135 s.
- **Night Shift at Bricky's** (`games/night.html`): every room is a box in one 3D world and each security camera is a three.js camera in that room. Each robot gets a "move chance" every few seconds: a random 1–20 that must be ≤ its level. Boltz freezes while watched; Mopsy only moves while cameras are down, then runs to the left door. Power drains faster the more you use.
- New gamepasses in these games too (see `js/catalog.js`).

## v3.1
- **Tax Evasion Tycoon** (`games/tax.html`): businesses earn $/s (each costs 15% more than the last). Hiding spots add up to your "safe" amount; anything above it is exposed. Agent Audit walks in every 35–65 s: click him enough times and he runs (you get 10 s of income); if he reaches the vault he takes 35% of exposed cash (10% with the Fancy Lawyer pass). New identity at $1B this run: +50% money per disguise. Offline earnings at half speed for 8 h.
- **Pets in Brick Factory Tycoon** (`games/tycoon.html`):
  - Sell pets for Bricks: `SELL_RARITY` × `GRADE_SELL`. Small amounts build up in `S.sellBits` until they make a whole Brick. Max `SELL_CAP` (150) Bricks a day from selling.
  - Pets from a Brick hatch are marked `fb` and sell for 0, so you can't turn Bricks into more Bricks. Combining keeps the mark.
  - Hatch 10 (cash) and Buy max (`FILL_PRICE` = 100 Bricks fills every empty storage space).
  - Divine (r 6) and Celestial (r 7) pets have tiny egg weights. Weights are out of about 100, so 0.01 = 1 in 10,000.
- **Animation Editor**: each keyframe has an interpolation (`EASES` in `js/customanim.js`): how it blends into the next keyframe. Drag the blue handle at the end of the timeline to change the length (keyframes keep their times). The Length box still stretches everything.

## v3.74: round portals

- The portal is 4 blocks across (`fsize: 4`, since 3.76; the model is built 3 across and scaled by 4/3), still `ghost`. Since 3.75 it matches a screenshot of the real one: an octagon frame in the paint color (white by default), 4 dark corner brackets with yellow lights, and a clear middle with a glowing dot. Pairing is by paint color (`partnerOf`). Teleport reach is a bit bigger to match.
- `database.rules.json` did not change.

## v3.99: Play offline

- **What it is:** a mode where the site never touches Firebase. `js/firebase.js` is now just a switch: it loads `js/firebase-online.js` (the real Firebase code, the old `firebase.js`) or, in offline mode, `js/firebase-offline.js` (a small database kept in this browser's storage). Everything else imports `js/firebase.js` exactly as before.
- **Turn it on:** the "🔌 Play offline" button on the sign-in page, or open the site with `?offline=1`. **Turn it off:** "Go online" in the menu, or `?offline=0`. The choice is remembered in `localStorage` (`bh.offline`, see `js/offline-flag.js`).
- **What you get:** one local player, every gamepass unlocked (`ownsPass` in `js/economy.js`), 1,000,000 starting Bricks (`OFFLINE_START_BRICKS` in `js/firebase-offline.js`), game saves, avatar and Studio projects kept in the browser.
- **Progress sync (`js/offline-sync.js`):** "Go offline" in the account menu (signed in) first copies `users/{uid}`, `inventory/{uid}`, `studio/{uid}` and `gear/{uid}` into the offline storage and keeps a "baseline" fingerprint of it. The offline player then *is* that account (same uid, Bricks and saves, no free Bricks). When the same account signs in online, `firebase-online.js` calls `pushFromOffline`: only things that changed offline are sent. Bricks go as `increment(+earned offline)` so Bricks earned elsewhere meanwhile aren't lost; saves, avatar and Studio projects from the offline copy win. Parts that fail are kept and retried at the next sign-in. A player who never copied an account (a fresh offline player with 1,000,000 Bricks) has no baseline, so nothing of theirs is ever sent.
- **What is switched off:** friends, messages, announcements, admin tools, charts, the marketplace, the richest list, events, and games marked `online: true` in `js/catalog.js` (Draw Me, PLS DONATE).
- **While the site is paused** (`SHUTDOWN = true`), offline mode still opens: it never connects to Firebase, so it doesn't use up any of the 100 connections.
- **Note:** games still load their libraries (like Three.js) from a CDN, so the first visit needs a normal internet connection even though no Firebase is involved.

## Cheap anti-cheat fixes (rules + engage.js)

- **Gift claims can't be repeated.** The Winter Fest gift and the welcome pack now write a mark to `claims/{uid}/{name}` in the same update as the Bricks. The rules only allow that mark to be created once and never erased, so a second claim is refused as a whole (the old marks in `users/{uid}` still count for gifts claimed earlier).
- **Leaderboard times can't be 0 or negative.** Scores must be 0 or more; the time boards (obby, candy, spiral and player-made games) also need a minimum time (2 s built-in, 0.5 s player-made).
- **Still true:** a player's own `users/{uid}` (Bricks, gamepasses) is writable by them, so Bricks can still be edited from browser dev tools. Only a server (or a rate limit in the rules) fixes that.

## SHUTDOWN (temporary)

- `js/shutdown.js` has `SHUTDOWN = true`. `js/firebase.js` imports it first, so every page (home, games, Studio) shows a full-screen notice and stops before it can connect to Firebase.
- **To open the site again:** set `SHUTDOWN = false` in `js/shutdown.js`, commit and push (it deploys by itself).

## v3.98 - Fewer Firebase connections

- `js/firebase.js`: a tab hidden for 90 s calls `goOffline(db)` and `goOnline(db)` when it's visible again; 10 minutes without input shows a "You went idle" bar (click = `goOnline`). Reason: the free (Spark) plan allows only 100 simultaneous connections, one per open tab.
- `database.rules.json` did not change.

## v3.97 - Home background

- `js/background.js` (new): saved in localStorage (`bh.bg` settings, `bh.bgphoto` the shrunk photo as a data URL, so it stays on that device). `applyBackground()` paints a fixed `#bgcustom` layer behind the page and makes `html`/`body` transparent (`html.has-bg`). The picker opens from the 🎨 Background button on the home page (`data-act="bgcustom"` in `js/home.js`).
- `database.rules.json` did not change.

## v3.96 - Friends, richest players, Winter Brick Fest, welcome

- `js/engage.js` (new): `ensureRichest` / `richestHTML` (top 10 by `users/*/bricks`, query `orderByChild("bricks")`), `EVENTS` + `activeEvent` + `eventBanner` + `claimEventGift` + `setSnow` (to add an event, copy an entry in `EVENTS`), and the welcome pop-up (`shouldWelcome`, `welcomeHTML`, `claimWelcome`; new accounts under 7 days old, 150 Bricks once, flag `users/{uid}/welcomed`; event gifts flag `users/{uid}/ev/{eventId}`).
- `js/home.js`: "Friends playing now" row (Join keeps the friend's private server via `data-ps`), event banner and picks shelf, richest list, welcome trigger.
- `js/game-settings.js`: People tab has Add friend (writes `friendRequests`) and Invite a friend (sends a DM with the game link via `sendDM` in `js/dms.js`; links to Blockhaven in DMs are clickable).
- **`database.rules.json` changed**: `users` `.indexOn` now includes `"bricks"` (needed for the richest list). Re-paste the rules in Firebase (the GitHub workflow also deploys them).

## v3.95 - Build a Boat fixes, Crash odds

- Boat: `HZ.turrets` and the falling-rock drops stop (and in-flight shots are cleared) once the boat passes `RIVER_END-4`, so the end island is safe.
- Boat: `touchNcSeat()` seats you when you touch a seat whose Collision is off; launch finds the seat by `nid` (works with hinge/servo/wheel splits); Pilot Seat W/S swapped.
- Casino Crash: crash point is `0.995 / (1 - r)` (was 0.99), about 99.5% return at any cash-out (simulated: 0.9957 at 2x, 0.9952 at 5x), 1.5% crash at 1.00x.
- Menu: bigger pop-up, icon-only button, Settings restyled as cards/rows (`.mn .gs-section`, `.mn .sl-row` in css/style.css).
- `database.rules.json` did not change.

## v3.94 - The in-game Menu

The "Leave" link and the settings gear in the game bar are replaced by one **Menu** button at the top left.
- `js/game-settings.js` now owns the pop-up (tabs People / Settings / Help, buttons Leave and Resume). Other files still add settings with `addSettingsSection`; `setMenuInfo` tells the menu the game's title, description and walkthrough.
- People reads `playing/{game}` and each player's name from `online/{uid}`.
- Leave fires a cancelable `bh:leave` event first, so a game (the garden) can go home its own way.
- `database.rules.json` did not change.

## v3.93: Custom wheels in Build a Boat

- **`games/boat.html`**: in `makeJoints`, a wheel with blocks on both sides gets a `wheelj` joint. The side joined to the seat's body is the mount; blocks on the other side (not part of the body) become their own body that the wheel turns like a motor (W / S, torque and speed from the Screwdriver). With no throttle it free-spins. The wheel's own ground push is switched off for that wheel (`b.wJ`).
- Screwdriver: wheels get a "Steering" Normal / Reversed option next to "Spin direction".
- `database.rules.json` did not change.

## v3.92: Goober Grab 3D, servo look

- **`games/goober.html`** (new, catalog id `goober`): a single-file Three.js game. Six bases sit on a circle around a belt; each base has its own local coordinate system (`toLocal` / `toWorld`) so walls are simple boxes. Goobers are built from three.js shapes by `makeGoober()`. Rivals are bots (shop -> steal -> run home, plus chase and bonk). Saves cash, slots and upgrades.
- **`js/catalog.js`**: the Goober Grab entry, its passes and thumbnail.
- **`games/boat.html`**: the Servo block's 3D model (case, tabs, label, cable, turning cross horn). Physics did not change.
- `database.rules.json` did not change.

## v3.91: The Studio, Orbit Idle overflow fix

- **`js/skin-studio.js`** (new): the full-screen Body Paint editor. Each body part is a flat "net" (cross shape: top, then left/front/right/back, then bottom). Layers (picture, shape, text, drawing) are flattened per part, shrunk to the chosen quality and saved as a small webp/png. A part's layers live in a "session" that the Create window keeps while it is open.
- **`js/assets.js`**: new art style `tex` (`{style:"tex", k, parts:{part:dataURL}, hide}`), `netSize`/`netRect`, and `cleanArt` checks (png/webp data URLs only, size caps) for it.
- **`js/bodypaint.js`, `js/avatar3d.js`**: draw the slice of a part's net onto each side; textures decode asynchronously and repaint when ready (`bh:texready`).
- **`js/market.js`**: "Studio" tab for Body Paint with a launcher that opens the Studio.
- **`games/orbit.html`**: `CAP` (1e300) and `MAXL` (600 levels) stop stardust turning into Infinity; saves already at Infinity/NaN are repaired on load.
- `database.rules.json` did not change.

## v3.90: Buddy in Tower of Lava, boat camera

- **Tower of Lava** (`games/obby.html`): sets `window.__bhWorld = { THREE, scene, parts, lavaY: 0.1 }` so `js/rl-buddy.js` attaches. Platforms are the parts themselves (type from `PART_T`: spawn / checkpoint / finish / kill for lava / bounce / plat); each spinning bar is a row of small `spin` boxes moved by `moveSpinParts`.
- **`js/rl-env.js`:** new part type `bounce` (landing throws you up at 26, like the game), and a world option `ordered: true`: the buddy goes for the checkpoints in course order and the finish last (the obby sets it). Without it the buddy heads for the finish first, which is a bad guide on a course that winds back and forth. In an offline training test it reached 2 checkpoints and climbed to y 10; the later stages need more shared learning.
- **Boat camera** (`games/boat.html`): right-drag no longer requests pointer lock.
- `database.rules.json`: not changed.

## v3.89: Brick glitches, slower Orbit Idle

- **Brick Factory Tycoon** (`games/tycoon.html`): `rebirthBricks(n)` replaces `50 * rebirths` (50 / 100 / 150, then 100 up to rebirth 25, then 20). `crankValue()` no longer multiplies by the rebirth bonus again (`income()` already has it). A rebirth click is locked for 1.5 s, and the Bricks are paid after `save()`.
- **Orbit Idle** (`games/orbit.html`): `baseSpeed` 0.4, `unlockCost` 120 x 45^(k-1), speed cost x1.8 per level, value cost x2.3, speed +15% per level, value x1.9, outer-ring bonus `1 + 0.1*log10(1+laps)`, `NOVA_BONUS` 0.1, `novaNeed()` doubles per Nova Star, flare x2 / 25 s recharge, offline 25% for 4 h. Supernova Bricks only for the first 25 Nova Stars (max 20 each); milestone Bricks up to 1e24. A perfect-play simulation: first supernova about 4 min before, about 22 min now.
- `database.rules.json`: not changed.

## v3.88: Straight jets, air motors, admin marketplace removal

- **Engines** (`forces()` in `games/boat.html`): jets and thrusters push along their own facing with no wobble and no spin from being off-centre, and the boat's velocity is swung round to that direction so it flies straight. Power raised (`pow` 12 / 20 / 28 / 45; `MOTOR_F` is 75). Air drag is quadratic (top speed). Turning engines on in a Pilot Seat while steering still sends all the push along the seat's front.
- **Motors** push when their propeller is in water **or** balloons are out. The balloon air brake only works when nothing is pushing.
- **Pilot Seat** rotation torque is stronger and water damping is reduced while you steer, so W/A/S/D rotate in any situation.
- **Marketplace removal** (`js/market.js`): the admin button on an item sets `removed`, `deleted`, `offsale`. Each owner's browser then (`takeBackRemoved`) deletes its own inventory entry, adds back the price paid (items that came inside a bundle are refunded with the bundle), and takes the item off the avatar. Creators keep what they already earned.
- **`database.rules.json` CHANGED:** new `market/items/$item/removed` (only worm / ilvoeeli), and an owner may delete their own `inventory` entry when the item is `removed`. Re-deploy the rules (the GitHub deploy does it; if you paste by hand, paste the whole file).
- Packed game limit raised from 25 MB to 40 MB (`MAX_CHARS` in `js/filegame.js`, and in `cloudflare-publisher/worker.js`).

## v3.87: Publisher Worker (set up, not live yet), bigger uploads, Tycoon floor batches

Worm's own changes, brought in from his upload:
- **Publishing:** Studio's Save / Publish for HTML and ZIP games goes through the Publisher Worker (`PUBLISHER_WORKER_URL` in `js/studio-file.js`, `js/create.js`, `js/studio-files.js`; still the placeholder, so publishing stays off until it's set). Drafts go to `games/drafts/{uid}/{id}.html`, published games to `games/{id}.html`, listed in `games/catalog.json`, which `js/home.js` and `games/play.html` read (`setHostedGames` in `js/catalog.js`).
- Size limits: uploads up to 80 MB (`studio-files.js`), packed games up to 25 MB (`MAX_CHARS` in `filegame.js`).
- Tycoon: buy a batch of floors with the exact cost worked out first (`floorBatchPlan`).
- Admin: reworded Economy reset card (his copy had been uploaded to the site root instead of `js/`).

Fixed on the way in:
- The Worker now lives in `cloudflare-publisher/` (kept out of the Neocities upload). Its files go inside `SITE_PATH` (`other/roblox`): before, it wrote `games/...` at the top of the Neocities site, where Blockhaven's pages never look.
- 🔒 Published files are a wrapper page: the game is JSON text inside it and runs in a sandboxed frame without same-origin, so opening the link directly can't reach Blockhaven's logins (every page on the site shares one origin). `unwrapHosted` / `fetchHosted` in `js/filegame.js` take the game back out.
- `play.html` (and Studio when reloading) now download a hosted game before playing it: the player needs the HTML itself, and before it only got the link, so published games wouldn't have loaded.
- Thumbnails over 200 KB aren't put in `catalog.json` (every visitor downloads it).

Deploying the Worker: Actions → "Deploy Publisher Worker" → Run workflow (uses the GitHub secrets `CLOUDFLARE_API_TOKEN` and `neoapi`; site settings are in `cloudflare-publisher/wrangler.toml`). Then put its `https://blockhaven-publisher.….workers.dev` address in the three `PUBLISHER_WORKER_URL` lines.

## v3.86: Round wheels and thin portals

- Wheel blocks get contact samples on their tire (rings around the axle at three points across the tire width, `WHEEL_W`) instead of a box grid, so the ground holds them up along a line, like a real wheel. With one wheel left, a car tips onto its body.
- Monster Wheel: `fdim:[4,8,8]` (the box matches the 3.9-wide tire) and `hollow:.08`: `b.vol` (used for mass, buoyancy and drag) is multiplied by a block's `hollow`, so a giant tire no longer weighs 15× the car (which had kept a one-wheeled car balanced on the axle).
- Portal: `fdim:[4,4,1]` (the ring is under 1 deep), so it only joins blocks it really touches. You still come out 2.4 in front of the exit portal.

## v3.85: Even bigger Monster Wheels

- Monster Wheel: `fsize:8`, `fdim:[6,8,8]` (was 4 / [3,4,4]); the model's tire width is 3.9, with 40 treads and thicker spokes. Grip and drive already scale with the car's weight and the wheel's radius.

## v3.84: Your own blocks don't hurt you

- Crash damage in `resolveContact` now also skips hits where both structures are yours (`OWNS`: owner `player` or `debris`, not remote). Loose, unconnected blocks of your build become separate `debris` structures at launch, so ramming one used to count as a boat-vs-boat hit.

## v3.83: The White plot stays land

- The lagoon's water surface used to run from the island's far edge, under the far plot. That was hidden while the water was below the grass; once the water was raised to grass level (3.80) it showed over the far plot and its spawn area. It now starts at `LAGOON_Z0`, and the far plot's own water (`WATERS[6]`) only shows when that plot launches.
- `waterInfo` only counts the far plot's own 96×200 area as water (the spawn area behind it is always land).
- Team colors 5 and 6 swapped: the far plot is White (like the real game), Black moves to the side plot.
- `netInit` tries the White plot (slot 6) first when you join, then the others.

## v3.82: Solid water really is solid

- Blocks with `x.sk` (Screwdriver → water: Solid) used to be held up by a stiff spring force, so they always sank about 0.2 into the water. Now `staticContacts` treats the water surface as a floor for them: every sample point below the water level gets the same `resolveContact` as land (no sinking, land friction, no crash damage).

## v3.81: Shield bubbles grow

- `shieldAnim(b,dt)` runs from `shieldStep` for every shield: `b.shA` goes 0→1 in 0.75s when on (ease-out with a small wobble) and back to 0 in 0.35s when off. While it grows, the bubble's bottom stays on the generator's base, then it settles centered on it; it starts a bit brighter and fades to the normal see-through look.
- The smash radius is `9 × how far it has grown`, so a half-grown bubble only breaks what it actually touches.

## v3.80: Pilot seats, engines that stay on, physics check-up

- **Pilot Seat:** W/S pitch the whole build forward/back and A/D yaw it, around the seat's own axes (medium speed). While any of W/A/S/D is held and engines are on, all engine push goes along the seat's front: the build's speed is turned toward where the seat faces, gravity is cancelled and the engines' own direction, wobble and turning are ignored (`pOv` in `forces`). E/Q no longer pitch.
- **Engines stay on:** jets, super jets, thrusters and super thrusters run from `b.eon` (on/off), not from W. `engKey(root,code,seat)` flips them: F by default, or the block's bound key (`x.key`), only from the linked seat if `x.st` is set. Clicking one (`clickBlock`) flips it. A linked Switch sets it on/off, a Button flips it (`SWID` tells them apart). Motors: W/S in a normal seat as before; from a Pilot Seat, or when bound, they use the same on/off. Teammates' presses reach the captain as `inp[4]` (a counter) and `inp[5]` (the key). Flames follow `b.eon` (`PL.eng`).
- **Bind tool:** Seats count as inputs (`x.st`), and Link asks for the key straight away (Esc keeps F). W/A/S/D/Space/Shift can't be bound.
- **Launch:** never seats you and never moves you. Your plot-local spot is mapped onto the boat (or your world spot is kept on the river); if you were sitting, you're put in the matching seat on the boat. If you were far from the plot you land on top of the boat.
- **Scale/move onto yourself:** `unstick(list)` after `editBlocks` and gizmo drags: 1 block high or less → stand on top, otherwise pushed out of the nearest side.
- **Ctrl/Cmd+Click** multi-selects like Shift+Click (blocks, box select, vertex corners).
- **Wheels:** Wheel and Monster Wheel cards come in Front (`x.wf`, steers with you) and Back (`x.bk`, steers the other way). Older wheels without either still go by position. Monster Wheel is `fdim:[3,4,4]` (new: fixed blocks can have a non-cube size).
- **Water:** `WL=1` — island and river water is level with the grass (sandbox and battle stay at 0). Only boat-vs-boat hits damage blocks now; walls, rocks and ground don't.
- **Portals:** you come out `fsize/2+PR+.8` in front and the exit portal ignores you until you step 2.6 away (`player.ptIn`). Hidden structures (your plot while the boat is out) are skipped by `scanSpecial`.
- **Physics audit fixes:** motors push only when their propeller point is under water; paddle force is `mass*1.2`; vertical water damping grows with floatiness; `pairContacts` uses the block grid and the 60000-pair skip is gone; Bouncy/soft blocks bounce harder, Ice slips, Rusted grips; fast structures take up to 6 substeps (`NS`) so they can't tunnel through thin walls.

## v3.79: Blockbench-style Vertex tool

- A block can carry a mesh, `b.m = {v:[x,y,z...], f:[[i,j,k,...],...]}`, in its own units (-0.5..0.5 = its size). It's saved with the block (`blockData`, `serialize`, `addBlock` via `cleanMesh`, max 300 corners / 400 faces). `meshGeo()` draws it (flat shading, planar UVs). Collision is still the block's box.
- `meshOf(b)` turns any block (box, wedge, corner, cylinder, old 8-corner moves in `b.v`) into a mesh the first time you change it.
- Editor: `vS` = picked corners. Gizmo arrows and dragging a dot move them all (`vtxShift`). `vtxAct()` does pick all/none, split, copy, paste, merge, face, extrude, flip, delete corners, delete faces and reset; keyboard shortcuts while the Vertex tool is out.
- `database.rules.json` did not change.

## v3.77: real-looking boat motors

- Built from Worm's reference pictures: `motor` (Boat Motor) and `turbo` (Turbo Motor) models in `makeSpecialRaw`, using the shared low-poly shapes in `MOTOR_G` (since 3.78 the head is `body` + `chamf`: straight sides, flat bottom, rounded top). The head sits in the block (collision is still 1 block); the shaft and propeller hang about 1.7 blocks below it. The Turbo has `userData.props` (two propellers) and the spin animation turns each one.
- Default colors are now red (Boat Motor) and white (Turbo); motors already placed keep their color.
- `database.rules.json` did not change.

## v3.73: real blocks, portals and the Bind tool

- Researched the real game (fandom wiki, bloxodes, buildaboatfortreasure.online). Material `hp` values now match its hitpoints; keys are unchanged so old saves load (`diamond` is shown as Titanium, `rubber` as Bouncy).
- New `BLOCKS`: brick, concrete, coal, marble, sand, grass, fabric, rusted, toy, portal (`ghost`: no collision), button / switch (`input`), lamp, shield, flag, chair.
- Bind tool (`tool === 'bind'`, key 0): `x.key` = a key code (works while seated on that boat), inputs get `x.id`, outputs get `x.src`. `bindStep()` sets `b.act`; the force loop uses it for bound engines and motors; cannons refire every 0.9 s while active; balloons and shields toggle on the rising edge. `clickBlock()` handles clicks on buttons, switches, lamps and shields.
- `portalStep()` teleports players and boats to the next portal of the same color, out of its front. `shieldStep()` breaks obstacles within 9 blocks (6 per charge).
- Looks: `ENVMAP` (a small sky/ground reflection map) and `MATLOOK` per-material roughness, metalness and reflection. `blockThumb()` renders each block once in a separate tiny renderer (with its own copy of the reflection map) for the menu and shop.
- Not done yet from the real game: Piston, Magnet, Harpoon, Delay, Gate, Display, Sensor, Remote Controller, Mega and Ultra Thrusters, Big Cannon, Mini Gun, Parachute, Window, Mast, Sign, rods, trusses and the other decorations.
- `database.rules.json` did not change.

## v3.71: real-looking spawn pads

- Pads are instanced: `padH` (pale circle), `padC` (sandy middle) and 8 flat `tile<team>` tiles (2.7 x 1.9, 0.14 thick) each; the build loop gives any `tile<n>` kind the team's color from `TEAM_COLS`.
- `database.rules.json` did not change.

## v3.70: thick trees at spawn, calmer colors

- Six thick trees per team round the pads (`thickTrunk`, `rootCone`, `leafA`/`leafB` instanced kinds; trunks get an invisible `addBox` for collision).
- Muted palette: `GROUND`, `PLOTG`, `MAROON`, `TAN` and the instanced scenery colors; pads no longer glow; the hemisphere light (1.35 → 1.1) and sun (2.1 → 1.75) are a bit softer in the whole game.
- `database.rules.json` did not change.

## v3.69: a fuller spawn island

- Scenery helpers next to the rim code: `fern()`, `flowers()`, `tuft()`, `roundTree()`, `stone()`, all through `put()` (instanced). `inArea()` = inside any team's walls (in the plot's own coordinates).
- Forest: 3200 tries outside the team areas. Per team: ferns, bushes, flowers, tufts, rocks in the strips beside the plot (local |x| 51-72), trees along the walls, extras round the spawn. 700 grass patches.
- Tiny kinds (patches, tufts, stems, flowers, lanterns) don't cast shadows.
- `database.rules.json` did not change.

## v3.68: giant trees by the stage gates

- Three trunks per side per gate (radius 5.5 to 7), from the cliff top to the roof, built with `sup()`: trunk, flared root cone, 10 bark stripes, 3 vines with leaves, 3 canopy clumps in the theme's `ROOF_LOOK` colors.
- `database.rules.json` did not change.

## v3.67: stage gates fit in

- The gate is `RIVER_HALF*2` wide (just the water). Six pines per side go through `sup()` with the theme's `ROOF_LOOK` canopy colors; `buildSup()` now runs after the stage loop so they're included.
- `database.rules.json` did not change.

## v3.66: wider, longer stages and stage gates

- `RW = 2` and `RLEN = 1.4` on top of `RS`: `RIVER_HALF` 80, `STAGE_LEN` 308, `CANYON` 136. Obstacle, hazard and decoration counts scale with the area.
- `LAG_HALF = 40` is the spawn lagoon's half width; `SLOTS` sit at x = ±(LAG_HALF + 100) so the plots still touch it; `IX` 302.
- The stage arch and sign are replaced by a gate: one dark grey box per stage start (`STAGE_GATE_MAT`), from the river bed to `ROOF_Y`, added straight to the scene (not `addBox`) so it has no collision and the camera's terrain check ignores it.
- `database.rules.json` did not change.

## v3.65: themed roof supports

- `ROOF_LOOK[theme.deco]`: roof underside color, canopy colors and canopy shape per theme. Roof slabs are `noCollide`.
- `roofSupports()` builds 5 supports per side per stage from the cliff top to `ROOF_Y`, plus a brace to the roof edge, one design per `deco`. Everything goes through `sup()` / `supBeam()` and `buildSup()` makes one `InstancedMesh` per shape + color, with no shadows.
- `database.rules.json` did not change.

## v3.64: bigger stages, roofs, no gold for flying over

- `RS = 2` scales the river: `RIVER_HALF` 40, `STAGE_LEN` 220, `CANYON` (outer cliff edge) 96, `CLIFF_H` 28. Obstacle, mine, geyser, decoration and cannon numbers are multiplied by `RS`.
- Roof per stage: a solid slab from `ROOF_Y` (70) to 80 above the water, `shadow:false`, with dodecahedron "tree canopies" in one `InstancedMesh` (`ROOF_TREES`).
- Fly-over rule: `run.thru[stage]` = a Set of the stage's tenths you passed while within the river channel (|x| < RIVER_HALF + 2) and under the roof. `wentThrough(s)` needs 8 of 10. A stage's gold (paid on entering the next one) needs `wentThrough` of the stage you just finished; `run.legit` feeds the leaderboard; `claimChest` needs 15 of 20.
- `database.rules.json` did not change.

## v3.63: the spawn island, from real screenshots

- Rebuilt from screenshots Worm found (top-down, close-up of a team area, the river exit). Replaces 3.60/3.61's guesses.
- Layout: `SLOTS` 150 apart (z = -25, -175, -325 each side, the 7th at z = -473), `LAGOON_Z0=-373`, `IX=282`, `IZ0=-650`, `PLOT_SPAWN` on the middle pad (local z -131).
- No sea: `waterInfo` returns level -1e4 (no water) outside the river, the lagoon, the plots and the two arenas. `SANDBOX` (x 1600) and `BATTLE` (x -1500) have their own water patches and sit beyond the view distance.
- Per team: tall `wall()`s (6 high, 3 thick, solid even on diagonals), the Y path and 3 pads (`PADS`), bushes and lanterns. Rim: `rimSeg()` cliffs 6-13 high. Underside: 4 shrinking dark layers.
- Trees, bushes, wall tops and lanterns go through `put()` into one `InstancedMesh` per kind (`userData.noLod` so perf.js never hides them).
- `database.rules.json` did not change.

## v3.62: blue sky in Build a Boat

- The sky sphere was 1600 away but `js/perf.js` caps `camera.far` at the View distance setting (900, or 500 on Chromebooks), so it was never drawn and the background showed black. Now the sky is a unit sphere scaled to `camera.far*.9` every frame, and the sun follows the camera at `camera.far*.8`. Any other game with a big sky sphere and perf.js has the same problem.
- Clouds use an unlit white material; the team marker tree and its sign are gone.
- `database.rules.json` did not change.

## v3.61: the spawn island, redone from the real one

- Replaced 3.60's stepped hills (they were invented). The scenery block in `games/boat.html` (next to the palm code) now builds `cliff()` rows of rock columns, a `temple()`, a pillar with trees, sand islands, a forest and flowers, following what the Build A Boat For Treasure wiki says about the spawn area.
- Plots stay flat, like the real ones. Cliff columns start low so you can jump up them.
- `database.rules.json` did not change.

## v3.60: a spawn island that isn't flat

- `hill()` in `games/boat.html` (next to the palm code) builds a stepped hill: terraces that shrink as they rise, a ramp up each one, trees and boulders on top. Hills sit in the free ground south of the plots; the dunes (`addBox` + two `addRamp`) sit in the gaps between plot rows. Keep new terrain away from the plots, the lagoon and the spawn spots at the outer end of each plot.
- The isolation wall color is `0xfacc15` in `isoWallFor`.
- `database.rules.json` did not change.

## v3.59: Build a Boat, bigger and smoother

- **Plots are 96 x 200** (`ZONE_MIN/ZONE_MAX`, `SLOTS`, `IX`, `IZ0`, `LAGOON_Z0` in `games/boat.html`). The island, paths, rims, tents and the isolation walls all follow these numbers. `database.rules.json` does not limit block positions, so it did not change.
- **Water setting per block** (Screwdriver, `prWm`): `x.sk` = solid, `x.nw` = ignore water, `x.bu` = floatiness (0 to 10).
- **Player body:** `PR` 0.35, `STAND_H` 2.05, `CROUCH_H` 0.95, `JUMP_V` 13.7 (3.35 blocks). `crouchUpdate` crouches when the head would hit something (it looks ahead too).
- **Jetpack:** `profile.jet`, bought in the Shop (`renderGear`). `jetStep` handles the climb, fuel and flame. It needs a second Space press after the jump (`jpReady`).
- **Shift lock:** `slOn`, `slSet`. Pointer lock plus a camera offset. `P.face` only follows the camera when you're on foot.
- **Isolation wall:** `isoCheck` runs every frame. `isoPush` finds the nearest way out (on foot: the nearest dry land). Boats move as a family (`s.subs`) with their rotation untouched.
- **Lag:** `blocksNear` (a grid per structure, cleared whenever blocks change), `mergeSpecial` (cannon, seat and other plain special blocks become 1 to 2 meshes), and budgets for flashes, particles and sounds in big volleys.
- `games/boat.html` is edited by hand now: the original Block Boat source that `make_boat.py` needed is gone.

## v3.58: spectating tells the truth

- The 🟢 Online tab only offers 🎥 Spectate for games that share their players with the admin tools (Lava, Coins, Donate, Zombies, Arena, Obby, Jet Brick, Color Floor and player-made games). `SPECTATE_OK` in `js/owner-tools.js` is that list.
- Other games (Build a Boat, Tycoon, Pets, Brainrot and the small solo games) show "no spectating here". If you open a spectate link in one anyway, the ghost bar now says the game doesn't show players to spectators, instead of "Waiting for X…" forever.
- To add a game: make it pass `players` (and the camera hook) to `registerHacks`, then add its file name to `SPECTATE_OK`.
- `database.rules.json` did not change.

## v3.57: the learning buddy (replaces AI friends and the Studio AI helper)

**Rules change** (new `rl/v1/{game}` branch): the Firebase workflow publishes it when this is pushed.

**Removed:** `js/aifriends.js` (the chat AI friends, keys, Pollinations/OpenAI/Anthropic calls) and the Studio AI helper. `js/studio-ai.js` is now just `jumpCheck` (the "can every jump be made?" test Studio still uses) plus empty functions so `studio.js` and `studio-advanced.js` import fine. Old players' `bh-ai-*` browser data is just ignored. The v3.31 section further down is history.

**New: a buddy that learns by reinforcement learning.**
- `js/rl-brain.js`: a tiny neural network (25 inputs, 24 hidden, 6 action odds + a value guess, 799 numbers) trained with actor-critic ("A2C", with Adam). All the weights are one flat `Float32Array`, so they're easy to save and average.
- `js/rl-env.js`: the buddy's world, in plain JS (no 3D library; it's tested in Node). **What it sees:** where its target is, its own speed/on-ground/height above lava, the floor at 5 angles x 2 distances, walls at 5 angles, and the nearest danger. **What it does:** walk, jump, steer left or right (6 actions, one every 0.1 s). **Body:** same speed, jump and gravity as you, can't walk through blocks, dies on kill bricks, spinning bars, lava or the void and restarts at its last checkpoint. It never cheats or teleports. **Reward:** getting closer to its target, a bonus for reaching it, a penalty for dying and a tiny one for dawdling. **Target:** a finish, else the next checkpoint, else "the next step up" (a platform just above it that it can reach, which is what makes climbing games learnable), else the nearest coin, else just climbing. If it's stuck for 30 s it starts over.
- `js/rl-buddy.js`: two copies run. **Practice** is invisible and fast: it plays the game's real blocks over and over for a few milliseconds of every frame (about 15,000 steps a second) and learns. **The one you see** walks in real time using the brain as it is now. Account menu → Learning buddy: on/off, name, practice Off/Light/Fast.
- **🧠 Watch it think:** the 🤖 button opens a panel: what it sees (bars), the odds of each action, what it's "thinking" in words, and it draws its eyes in the world (green floor, yellow drop, red hole, blue walls, cyan target). None of that is worked out while the panel is closed.
- `js/rl-shared.js`: **one shared brain per game** at `rl/v1/{game}` (`w/0..798`, `steps`, `last/{uid}`). About every 45 s a buddy compares its weights with the shared ones it last downloaded, adds its difference (each number capped at +/-0.2) to the newest shared copy and saves it, and it also adds what other people's buddies taught the shared copy. So every player's practice adds up. The starting numbers come from the game's name, so every browser starts from the same ones.
- **Rules:** each number can move at most 0.25 per save, stay between -8 and 8, and you can only save once every 18 s (`last/{uid}` must equal the server time in the same save). To wipe a game's shared brain, delete `rl/v1/{game}` in the Firebase console (the owner can also write there).
- **Which games:** only the ones built on the shared 3D engine (`startWorld` in `js/engine.js`: Lava Rising, Coins, Tycoon, Zombies, Donate, Arena Lobby, and every game made in Studio or uploaded as a Studio game). The 🤖 button only appears when `window.__bhWorld` exists. Obby, Build a Boat, Rain and the other games with their own code don't have a buddy yet. To add one, a game needs to tell the buddy its blocks and goals (see `worldAdapter` in `rl-buddy.js`).
- **Not done / honest limits:** it learns slowly at first (on Lava Rising it takes about 1.5 million practice steps before it starts to climb, a couple of minutes), and only the games' own block types are goals, so scripted goals like "collect 1M coins" aren't seen yet. Other players don't see your buddy (it lives on your screen). It doesn't carry you or touch the game state.

## v3.56: "I bought something" alerts every admin and mod

**Rules change** (`orders`, new `orderLast`, `passes`, `tags`): the Firebase workflow publishes them when this is pushed.

Nothing is given automatically. A buyer says they bought something, staff get an alert, and a person checks Ko-fi and gives the pass by hand.

- **Home → 💙 Support Blockhaven → "I bought something"** (`js/kofi-claim.js`): a logged-in buyer sends their username and what they bought. It writes `orders/{id}` = `{ n, hint, m, t, s: "new", bu }` and `orderLast/{uid}` in one save. The rules allow one a minute, and only with `s: "new"` and `bu` = your own uid.
- **Alert:** `startOrderAlerts` (`js/owner-tools.js`) watches `orders` for owner, admins and mods. A new order shows a toast, and the 👑 button gets a red count of waiting orders.
- **Admin → 🧾 Orders** lists orders. A waiting order has the username box pre-filled and *Give pass*, which writes `passes/{uid}/{pass}`, adds the 💙 Supporter tag if the player has none, and marks the order done with who did it (`by`). Check the payment on Ko-fi first.
- **Brick packs `bricks20k` ($1), `bricks50k` ($2), `bricks100k` ($3):** `PRODUCTS` in `js/kofi-claim.js` is the shop (add new passes there). The form has a product picker and saves `pr` on the order. Give pass for it adds the pack's Bricks to `users/{uid}/bricks`, writes `passes/{uid}/bricks20k` and finishes the order in ONE save. The rules only let a mod add exactly that pack's amount, and only if `brickGrant/{uid}` names an order that was `new` and becomes `done` in that same save with a matching `pr`. The amounts are in the rules too, so a new pack needs a rules line as well as a `PRODUCTS` line. So one order = one grant.
- **Rules:** staff read `orders` and can set only `s`, `u`, `un` and `by`. Staff write `passes` and can create only the exact 💙 Supporter tag on a player with no tag. Everyone else can only create their own new order.
- **Optional, not needed:** `cloudflare/worker.js` is a Ko-fi webhook receiver that saves orders automatically (secrets `CLOUDFLARE_API_TOKEN`, `KOFI_VERIFICATION_TOKEN`). It isn't set up.
- Nothing in the game *uses* `passes/` yet except the Supporter tag.

## v3.55: Support Blockhaven card

- `js/home.js`: a second card under the Suggestion box, linking to https://ko-fi.com/blockhavendonations (opens in a new tab, `rel="noopener noreferrer"`). It reuses the `.suggest-card` styles.
- No database rules change.

## v3.54: vehicle blocks, joints and a suggestion box

**Re-paste `database.rules.json` in Firebase** (new `suggestions` and `suggestLast`).

### 💡 Suggestion box
- **Home page:** a "💡 Suggestion box" card; "Send a suggestion" opens a box (`js/suggest.js`, up to 500 letters). Sending writes `suggestions/{id} = {by, n, m, t}` and `suggestLast/{uid} = t` in one update.
- **Spam limit:** the rules only accept a new suggestion if your `suggestLast` is more than 55 seconds old and changes in the same update (the page also waits 60 s).
- **Owner only:** only the owner can read `suggestions`. Admin → 💡 Suggestions lists them, newest first, with Reply (opens a DM), ✓ Done (deletes it) and Clear all (`js/owner-tools.js`).

### 🌊 Screwdriver: stands on water, floatiness (PART 24)
- `x.sk` ("Stands on water"): when the block's bottom reaches the water surface, a stiff spring pushes it up, so the boat sits on the water like a floor. The push is shared by every stands-on-water block of the boat (`nSk`), so it holds the whole boat's weight.
- `x.bu` (Floatiness, 0–5): multiplies the block's buoyancy. 0 sinks, 1 is normal (not stored), 5 floats 5× as hard.

### 🔥 Engines, ✈️ pilot seat, 🚗 car seat (PART 25)
- Engines (`eng`) push the way they point while you hold W, from any seat. Jet 4, Super Jet 7, Thruster 9, Super Thruster 15 (a Motor is 1). Thrusters add a smooth random wobble (`wob`), so they're fast but hard to control. Air drag gives them a top speed. The flame shows while they fire.
- Off-centre engines only turn the boat a little (35% of the torque), so it stays drivable.
- A normal seat only steers in water. The **Pilot Seat** steers anywhere: A/D turn, E/Q nose up/down, and it keeps the wings level. Teammates send pitch too (`inp[3]`).
- All seats have `seat: 1`, and `isSeat(b)` is used everywhere the game asks "is this a seat?".

### 🛞 Wheels (PART 26, settings PART 27)
- `wheelForce()` runs for each wheel each step. If a point just below it is inside the ground (or it stands on water and is at the surface), W/S push it toward its speed, grip stops it sliding sideways, and with no throttle it rolls to a stop. Wheels hardly rub on the ground (friction 0.03), so they roll instead of dragging.
- **Steering:** Wheels and Monster Wheels steer with A/D from a **Car Seat**. Wheels in front of the car turn the way you steer, and wheels behind turn a little the other way. Classic Wheels never steer.
- **Screwdriver (`PROP_DEFS`):** torque `wt`, speed `ws`, spin direction `wd`. A setting at its default isn't stored, and a change only affects the selected blocks of that kind.
- **Cars stay on their wheels (PART 29):** when you drive from a Car Seat with 2+ wheels on the ground, the car leans back up (as strong as it is heavy) and stops rocking, so tall cars don't roll over in turns.

### 🔩⚙️🌀 Joints: hinge, servo, suspension (PART 28)
- **At launch, `makeJoints()` cuts the boat into bodies.** Blocks are glued if they share part of a face, except across a hinge/servo pin (its local "up" face) and between the two ends of a suspension (same link id `x.lk`). Every part in a joint (except the one with the seat) becomes its own `Structure`. They're a family: `fam` = the main body, `subs` = the others.
- **`solveJoints()`** runs every physics step before the bodies move. It goes round every joint 8 times and fixes the bodies' speeds so they stay together (impulses), plus a small push to undo drift:
  - **Hinge:** the pin point stays together, the axes stay lined up, and it spins freely (a tiny bit of friction).
  - **Servo:** the same, plus a motor that turns toward (A/D) × max turn, no faster than its speed and no harder than its torque (`st`, `ss`, `sa`, `sd`). An upside-down servo still turns right on D.
  - **Suspension:** the top stays on the line through the two ends and can't twist. The spring pushes `power × (max length − length) − damping × speed`. At power 1 it holds its share of the boat's weight at the length you built it. It can't stretch past max length (`sm` × built length) or squash below 30%. The spring is capped so a very light end can't explode.
- **Placing a suspension:** the first click places the bottom end (`susp`, a new link id), the next click places the top end (`suspTop`, hidden from the block list, free). Deleting one end deletes both, copies get new link ids, and the Screwdriver changes both ends together.
- **Family rules:** bodies of one boat don't bump into each other. The driver's W/A/S/D reach every body, wheels share the whole boat's weight (`_fm`, `_fw`), and stands-on-water blocks share it too (`_fs`).
- **On screen:** a coil (`drawSprings()`) is stretched between each suspension's two ends. Servo plates and hinge pins turn (`userData.turn`).
- **Multiplayer:** each block sent at launch carries its body number `j`. Ten times a second you send `jp`: each extra body's position and rotation compared to the main one. Other players move those blocks to match (`remoteJoints()`). Hits, broken blocks, balloons and seats look through every body (`famBlocks()`).

## v3.53: scalable balloons (Build a Boat)

- **PART 23** in the generator: the balloon block has `scal: 1`, so the Scale tool works on it (handles, typed sizes, ×2 / ½).
- **Power:** `balPow(b)` = the balloon's volume ÷ a normal balloon's volume (1/3 × 1/3 × 1/3). A boat's lift is `BALLOON_CAP` (3) × the power of every balloon that's out (`s.lift`, worked out in `recompute` / `countOn`). In `forces()`, each balloon pulls up with its own share (`balF × balPow(b)`) where it is, so a big balloon on one side lifts that side more.
- **Cost:** `blockCost` = one balloon block per normal balloon's worth of size, like any other block made bigger.
- **Looks:** the balloon's object (block, string and ball) is stretched by how much bigger it is. Scaled balloons keep their size when boats are saved, loaded or sent to other players (`d.z`).
- The weight text and balloon messages show the real lift.
- No database rules change.

## v3.52: 3D Accessories (any body part)

**Re-paste `database.rules.json` in Firebase** (new item type `acc`, and item fields `slot` and `sz`).

- **New item type** `acc` (`js/assets.js` ITEM_TYPES): styles 3D Blocks (`voxel`) and 3D Mesh (`mesh`). It is saved like a hat's art, plus `slot` (any gear spot except "Whole avatar") and `sz` (size, 0.2–4).
- **Worn as 3D gear**, not as `avatar.acc`: the avatar's gear list gets `"m:{itemId}"`, so you can wear several (up to 10 pieces of gear). `gear.js`:
  - `loadGear("m:…")` reads the Marketplace item.
  - `buildAcc()` builds it like a hat (`buildHat(…, free = true)` keeps every block), centers it, pushes it out of the body by half its thickness (`ACC_OUT`: back = backwards, chest = forwards, head and shoulders = up, hands = down), and scales it.
- **Create window** (`js/market.js`): the Accessory tab has *Where it goes* and *Size*. The 3D preview shows it on you, using temporary gear `t:accdraft`. 3D Blocks has a free mode (`voxelEditor(…, { free: true })`): no avatar, a floor grid to build on, and blocks can go anywhere in the 12×12×12 space.
- **Item page:** the 2D picture is the accessory itself; View in 3D shows it on you. Wear / Take off add or remove `m:{id}` in your gear.
- **Avatar editor → 3D Gear → Accessories** lists the ones you own.
- **Marketplace:** a new "3D Accessories" category.

## v3.51: loop sections in the Animation Editor

- **A clip can have a loop section** `ls`–`le` (seconds, `js/customanim.js`). It plays from 0 once; whenever the time reaches `le`, it goes back to `ls`, forever.
  - `samplePose` folds the time into the section and blends just the keyframes inside it, with the last one blending back into the first (like a whole looping clip). Keyframes after `le` never play.
  - `cleanClip` keeps `ls`/`le` only when they're inside the clip and at least 0.05 s apart.
  - An emote with a loop section gets `len: Infinity`, so games keep passing the real time since it started (`t % Infinity = t`) and it never ends.
- **Editor (`animator.html`, `js/animator.js`):**
  - **Loops** dropdown: Plays once / Everything / A part (animation-pack parts can't be "once").
  - **🔁 Loop picked:** loops from the first picked keyframe to the last one plus one more step (the same spacing), so it blends back in rhythm. With one keyframe picked, it loops from there to the end.
  - The section shows as a green band with drag handles, plus "from / to" boxes. Changing the Length stretches the section too.
- No database rules change.

## v3.50: chest and torso gear spots

- **`js/gear.js` SLOTS:** two new spots for uploaded 3D gear.
  - `chest`: on the front of the chest, at `[0, 1.4, 0.27]`, sized to about 0.6 across.
  - `torso`: replaces only the torso. It's centered on the torso and sized to fit it (0.95 × 0.85). `hide: ["torso"]` hides the normal torso (with `userData.hidden`, so first person and invisible-avatar code keep it hidden). The head, arms and legs stay.
  - "Neck / chest" is now just "Neck" (saved gear in that spot is unchanged).
- **`js/gear-editor.js`:** tips for the new spots. `defaultPlace()` sizes them.
- No database rules change.

## v3.49: custom tags

**Re-paste `database.rules.json` in Firebase** (new: `tags`).

- **Admin → 🏷️ Tags (owner only, `js/owner-tools.js`):** find a player, type their tag (up to 24 characters), pick a color (10 quick colors, or any color with the picker) and save. A preview shows it next to their name. "Tags you've given" lists them all, with Edit and Remove.
- **Saved in** `tags/{uid} = { t: the words, c: "#rrggbb", n: their name }`. Everyone can read it; only worm can write it.
- **`js/owner.js`** keeps the tags live (and remembered in `localStorage`, so they show straight away). `staffTag(uid)` and `staffLabel(uid)` give the custom tag first, then owner / co-owner. So it shows everywhere those already showed: chat, DMs, friends, profiles and the owner tools.
- **Over heads in games:** `nameTagSub(uid)` returns `{ t, c }` for a custom tag. `nameTag()` (`avatar3d.js`), Obby and Build a Boat draw it as a second line in that color. Engine games and Build a Boat redraw it when the tag changes, without rejoining.
- **Players lists:** Lava Rising, Obby, player-made games (`onPlayers(names, uids)`) and Build a Boat.

## v3.48: weekly promotion price, owner payouts

**Re-paste `database.rules.json` in Firebase.** New: `config/split`; changed: `promo/t` and `earnings`.

- **Weekly promotion reset** (`js/promote.js`): every Monday at midnight Pacific time (8:00 UTC), the price to take the promoted spot goes back to 5,000 Bricks. The game in the spot stays until someone takes it.
  - `weekStart(t)` = `t - ((t - WEEK_OFF) % WEEK)`. `WEEK_OFF` is 5 Jan 1970 08:00 UTC, the first Monday at midnight Pacific.
  - A promotion counts as "this week" if its `t` is after `weekStart()`. The database rules do the same sum with `now`, so the price can't be cheated.
  - `promo/t` must be within a minute of the real time.
  - In summer (daylight saving time) the reset happens at 1 AM, because the sum always uses UTC-8.
- **Payouts** (Admin → 💰 Payouts, owner only, `js/owner-tools.js`): set the creator's % and a % for each person (by sign-up name). Together they must make 100%. The setting is saved in `config/split = { creator, to: { name: % }, promo }`.
  - `js/economy.js` reads it live: `splitSale`, `cutEntries`, `promoEntries`.
  - Things with no creator (the site shop, and promotions if turned on) are shared between the people in the same proportions.
  - Every account now collects `earnings/@{its sign-up name}`, so anyone you add gets their Bricks the next time they're on the site.
  - Rules: only worm can write `config/split`. Payouts to `earnings/@name` are allowed for anyone in `config/split/to` (and worm and ilvoeeli). Promotion payouts are only allowed in the same save as a new promotion, and never more than its price.
- The "creators keep 70%" texts in the Marketplace and the gamepass editor show the real number now.

## v3.47: Build a Boat lag fix (block batching)

- **Why it lagged:** every block was its own 3D object plus its own outline, so a 3000-block boat meant about 6000 separate draw calls per frame (plus about 3000 more for shadows). The number of draw calls was the problem, not the number of triangles.
- **The fix (PART 21 in the generator):** each boat or plot glues its plain blocks into one mesh per material, plus one outline mesh (`rebuildBatch`).
  - A glued block's own object is taken out of the scene, so three.js doesn't update it every frame.
  - One picker object per boat checks the glued blocks when the mouse ray needs them (`batchRaycast`).
  - **Removing a block** (breaking or deleting) is instant: its triangles are squashed to a point (`unbatch`).
  - **Adding or changing blocks:** new or changed blocks are drawn on their own until you stop for 1/4 s (`batchStep`), then everything is glued again. A full re-glue of 6000 blocks takes a few ms.
  - **Not glued:** special blocks (seats, motors, cannons, balloons...), pixel art, see-through or glowing blocks, selected blocks, and blocks that are flashing red.
- **Treasure ruin:** its non-moving decoration is glued with `mergeStatic` (perf.js). Near the chest, about 470 draw calls became about 150.
- No database rules change.

## v3.46: lost treasure, isolation, co-owner

- **Co-owner tag** (`js/owner.js`): the account named RealHumanName gets a "🤝 co-owner" tag, the same way Worm gets "👑 owner". Its uid is found from `usernames/realhumanname`, or from the display name if no username matches. The tag goes by uid, so nobody can fake it by changing their name. `staffTag(uid)` returns the right tag, and chat, DMs, friends, profiles, owner tools and 3D name tags use it.
- **Isolation** (Build a Boat, the 🔓 Open / 🔒 Isolated button): your player data gets `iso: 1`. Each player's game checks every 0.25 s whether its own player is standing on an isolated plot that isn't their team's. If so, it moves them back to their own plot. Each game only moves its own player.
- **Sitting shows for everyone**: a seat on your plot isn't on a launched boat, so other games couldn't find it. Now your game also sends `sq` (the seat's rotation), and theirs draws you sitting there.
- **Update a save**: each saved creation has 💾 Update, which saves your plot over it (same name, new date).
- **Lost treasure**: `buildTreasure()` draws the ruin and `treasureStep()` animates it every frame (it skips the work when you're far away). `openTreasure()` starts the opening: shake, lid opens (it's on a hinge at the back), beam, shockwave ring, coin fountain and a gold flash.
- **Cannon hits count on sailing boats**: the game that fired now decides the hit. It sends `hx` (block number and spot) and the boat owner's game applies the damage. Their own copy of your ball only makes a harmless puff, so a hit never counts twice. Every damaged block flashes red for 0.22 s.
- **Graphics settings**: Build a Boat now uses `tuneRenderer` (gfx.js) and `attachPerf` (perf.js) like the other 3D games. Pixel-art faces are marked `keepMap` so turning Textures off doesn't erase them.
- No database rules change.

## v3.45: small blocks centered
No database rules change.

- Placing: normal blocks line up their corner with the grid (`snap(point − half) + half`). Small blocks (`fsize` under 1,
  like balloons) now go in the middle of the grid square under the mouse instead
  (`floor(point / cell) × cell + cell / 2`), so a balloon on a 1×1 block sits right in the middle of its top.
- Fixed a CSS line that had a stray `\n` in it, which stopped the block menu's height limit from working.

## v3.44: Vertex arrows, save backup, old boats, owner tag
No database rules change.

- **Vertex**: clicking a corner dot sets `vSel` (yellow). The Trowel's 6 arrows (`gizmo`) then sit on that corner;
  `gzStart`/`gzMove` see `tool === 'vertex'` and move just that corner along the arrow (`vtxSetWorld` turns the world
  spot back into the block's own directions and size units). Corner step / Snap from the panel.
- **Saves through updates**: everything (gold, blocks, plot, saved creations, best stage) is in
  `users/{uid}/saves/boat`, and every version reads the same format (`v: 2`, plus `ver` for the version that wrote it).
  - New backup: `users/{uid}/saves/boatBackup = { t, data }`, refreshed when you load the game (at most every 6 hours).
    If the main save is missing or broken (`okSave`), the backup is used and you get a message.
  - Saving also happens when the tab is hidden (`visibilitychange`), because phones often close tabs without `pagehide`.
- **Old Build a Boat boats**: if your save is still in the old format, its `slots` (grids of `"i_j_k": type`) become
  boats (helm → seat, everything facing the river). Boat 1 goes on your plot, all of them go in Save / Load as
  "Old boat N", and your old inventory plus the blocks of the other boats are added to your blocks.
  Saves already switched to the new format by v3.36–3.43 don't have the old boats anymore.
- **Owner tag**: `devTag()` and `DEV_SUB` in js/owner.js say "👑 owner" / "👑 Blockhaven owner" (also the friend list in home.js).

## v3.43: Vertex, Pixel, balloons, block menu
No database rules change.

- **🔺 Vertex** (`vtxG`, `vtxStart/Move/End`): with one plain block selected, its 8 corners get white dots. Dragging one
  slides it on a flat sheet facing the camera. Stored as `b.v`, 24 numbers (x, y, z for each corner, in the block's own size
  units). `deformGeo()` copies the block's shape and moves every point with the corner it belongs to (`cornerIdx` = which
  side of the middle it's on). Collisions still use the block's box.
- **🖌️ Pixel** (`pxDown/Move/Up`): the mouse ray hits a side of a block and gives its `uv` (where on the side, 0 to 1), which
  becomes a pixel. Each painted side gets its own small canvas texture (`NearestFilter` keeps pixels sharp). Saved as
  `b.px = { r, p, f }`: `r` pixels per side, `p` the colors, `f` one text per side where each letter is a pixel ("." = not
  painted, the block's color shows). That's `pxEncode`/`pxDecode`. Changing the quality rescales the picture (`pxSetRes`).
  Only plain cube blocks.
- **🎈 Balloons**: 1/3-size block (`fsize`), white. `b.on` = its balloon is out (shown by `userData.balG`). Only balloons
  that are out lift (`nOn`). Clicking one calls `toggleOne`, and F calls `toggleBalloons` (all out, or all in if any are out). Other
  players see which ones are out (`bl` in your player data). Balloons let out on your plot stay out when you launch.
- Hidden objects (balloons that are in) can't be clicked or block the camera (`shown()`).
- Block menu: `setTool` opens it when you switch to Build (`openBlocks`) and closes it for any other tool. Other menus
  close it too.
- Gold: `STAGE_GOLD + stage × 5` per stage reached, nothing for smashing obstacles.
- Stage arch beams are `noCollide`.

## v3.42: river hazards
No database rules change.

All in games/boat.html: `buildHazards()` places them while the world is built, `hazardsStep()` runs them every frame,
`clearHazards()` resets them when the run ends. They only hurt your own boat on your own screen (every player's game
runs its own), using the same explosion queue as cannons and TNT (`boomQ` → `explode()`).
- Falling rocks (stage 2+): every few seconds (faster later) a red ring appears where your boat is heading, and 1.5 s
  later a rock lands there.
- Floating mines (stage 4+, more each 3 stages): explode when any block touches them, come back after 25 s.
- Whirlpools (stage 8+): part of `waterInfo()`, so the water itself swirls (`sp`) and pulls in (`pull`). Blocks in the
  middle third take 1 damage every half second.
- Cliff cannons (stage 10+): turn toward you and fire a cannonball in an arc at where you'll be in 1.2 s.
- Lava geysers (lava canyon): glow for 1.2 s, then blast up for 1.2 s.
- The current is `3 + stage × 0.12`, and obstacles do `1 + floor(stage / 7)` times their damage.

## v3.41: camera through your own blocks
No database rules change.

- `updateCamera` moves the camera closer when something is between it and you (a ray from you back to the camera).
  That ray now only checks the world (walls, rocks, ground) and other players' structures (`s.remote`). Your plot, your
  boat, its anchored part and its broken pieces are skipped, so you can stand inside your boat and still see it from outside.

## v3.40: block size costs blocks, = / - zoom
No database rules change.

- `blockCost(type, size)` = width × height × length rounded up, at least 1 (special blocks like seats and motors are
  always 1). `costOf(b)` is that for a placed block.
- Everything that adds or removes blocks uses it: placing, loading a creation, copying, deleting, clearing, leaving a team,
  and a teammate removing your block.
- Resizing (typing a size or dragging a Scale ball): `resizeCost()` adds up how many more blocks each type needs. If you
  don't have them, the block stops growing and a message says how many more you need. `payResize()` takes them (or gives
  them back when it shrinks).
- Health: `maxHp` = the block type's health × `costOf(b)`.
- Boats built before this update had big blocks that only cost 1. The first time you load, the difference is taken from
  your inventory once (down to 0, never below). `profile.costv` remembers that it's done.
- Camera: = zooms in one step (× 0.8), - zooms out one step. Holding I / O still zooms smoothly.

## v3.39: drag handles + camera dragging
No database rules change.

- **Handles** (`gizmo` in games/boat.html, drawn on top of everything with `depthTest: false`). Colors: red = x,
  green = y (up), blue = z, in the plot's directions. The one under the mouse turns yellow.
  - Trowel ✥ Move: 6 arrows. Trowel ⟳ Rotate: 3 rings. Scale: 6 balls. Each has a fatter invisible twin to make clicking easy.
  - Arrows and balls: `axisT()` finds the point on the handle's line closest to the mouse's ray (closest points between two
    lines). How far that point moved since you grabbed it = how far to move / stretch (rounded to "Move by" with Snap on).
  - Rings: `ringAngle()` finds where the mouse's ray hits the ring's flat plane and measures its angle around the middle.
    The change in angle (in "Turn by" steps with Snap on) turns every block around the selection's middle.
  - Stretching picks whichever of the block's own sides points most along the dragged direction, and moves the block by
    half the growth so the opposite side stays put.
  - While dragging, only your screen updates (`gzMove`). When you let go, `gzEnd` sends everything to the other players
    once and saves.
- **Any angle**: block turns are still `[x, y, z]` quarter turns, but they can be fractions now (0.5 = 45°). `quatToRot`
  reads them back from a rotation with `Euler.setFromQuaternion`. Collisions use each block's straight-up-and-down box
  (`rotHalf`), so a block turned 45° bumps into things as a slightly bigger box.
- **Camera**: Hand + left drag turns the camera (`lcam`); a click without dragging still does what it did (sit, fire cannons).
  Right drag turns it with any tool (`rmb`).

## v3.38: bigger plots, no grid, free Trowel moves
No database rules change.

- Plots are 48 × 100 (`ZONE_MIN = (-24, 1, -50)`, `ZONE_MAX = (24, 1000, 50)`). `SLOTS` moved out to fit them
  (side plots at x = ±70, rows at z = 30 / −42 / −114, the end plot at z = −200), and the island grew (`IX = 146`, `IZ0 = −286`).
- The grid picture on the plot is gone. The floor your clicks land on (`plates`) is still there, just invisible
  (`MeshBasicMaterial({ visible: false })` isn't drawn, but the raycaster still hits it). The plot's white outline box is hidden.
- Placing still snaps to the grid (the grid size in 🧱 Blocks). The Trowel's **Snap to grid** checkbox (`freeMove`):
  on = dragging moves the selection in whole "Move by" steps, off = it follows the mouse exactly (rounded to 0.01).
  The arrow buttons always move by "Move by", which can be any number, like 0.37.
- Scale / block size limit is 100.

## v3.37: Build a Boat start island + headphones
No database rules change (if you pasted them for v3.36 you're done).

- **The island** (`buildWorld` in games/boat.html): a lagoon (x −20…20) flows straight into the river canyon at z = 60.
  `SLOTS` lists the 7 plots: 3 on each side of the lagoon and 1 at the far end. Each has a middle (`x`, `z`) and a turn (`a`).
- **Every plot is the same build area in its own directions**: 32 wide, 80 long, from y = 1 up to 1000 (`ZONE_MIN`/`ZONE_MAX`).
  Plot "+z" always points at the water. `PLOT_OFF` + `PLOT_Q` place your plot in the world, and `toWorld()` / `toLocalP()`
  convert between the plot's directions and the world (used by building, the ghost block, selection outlines, box select and
  Trowel dragging). Because blocks are saved in the plot's directions, any saved boat fits any plot, and old boats still fit.
- **The ground** is made by `fillGround()`: it splits the island into columns at every hole edge (lagoon and plots) and fills
  the gaps with boxes, so only the light green build areas and the lagoon are left open.
- **Launching** (river): your plot's ground box is switched off (`setPlotWater`) and a flowing water plane (`WATERS`) is shown,
  so the boat stays where you built it and floats. Currents in `waterInfo()` push water out of side plots into the lagoon (5)
  and down the lagoon (4.5) into the river.
- Team colors: rim on the build area, a team tree with colored orbs and a banner next to where you spawn.
- Scale tool and block size now go up to 80.
- **Headphones** (`js/gear.js`): the band's ring is no longer turned 90°, and torus parts can have an `arc` (11th value, in
  degrees), so the band is a half ring over the head that reaches down to the ear cups.

## v3.36: Build a Boat is now Block Boat (`games/boat.html`)
**Re-paste `database.rules.json` in Firebase** (new: `bb2`).

The old grid-based Build a Boat was replaced with Worm's **Block Boat** (one big HTML file with real boat physics), then
plugged into Blockhaven and improved. The old page is gone; the catalog id is still `boat`, so links, the leaderboard
("Furthest stage") and the gamepasses still work. `tools/make_boat.py` (not uploaded) did the conversion as a list of exact
find-and-replace steps on the original file.

### How the physics works
- Every boat is a rigid body (`class Structure`): position, rotation, speed and spin, mass and a center of mass worked out
  from its blocks. Each block has a density (`dens`): under 1 floats, the lower the floatier.
- Every 1/60 s (`fixedStep`, 2 sub-steps): each block pushes up by how much of it is under water (buoyancy), water drags
  on it, motors push the way they face (`fwd`), balloons lift. Those forces turn into speed and spin (`forces`).
- Collisions: each block has sample points on its edges. Points inside a wall or rock (`staticContacts`) or another boat
  (`pairContacts`) get pushed back out with an impulse (`resolveContact`). Hard hits damage both blocks.
- When blocks break, `splitStructure` finds which pieces still touch; the biggest piece (or the one with your seat) stays
  your boat and the rest float off as wrecks.

### What changed when it moved into Blockhaven
- Logging in, the gamebar, chat (press /), the admin panel (give gold / every block ×100), DMs, voice and the tutorial
  come from `startGame`. The old name/shirt start screen is gone; your real avatar (`buildAvatar`) is used, shrunk to fit.
- Saves: `users/{uid}/saves/boat = { v: 2, prof, plot, slots, best }` (JSON text, because creation names can contain
  characters database keys can't). First time: a Block Boat save in the same browser is brought over, and old Build a Boat
  gold carries over (up to 10,000).
- Multiplayer: `bb2/{room}/players|plots|boats|slots|rocks|invites|chat` (room `main`, or `ps_{id}` in a private server).
  `players/{uid}.av` is your avatar (written once). Teammates may write blocks into the captain's `plots/{uid}/b`.
- Bricks: 1 per new river stage, 15 for the treasure, 1 to 10 per raider wave cleared. 🎟️ 2x Gold doubles gold;
  Builder's Pack gives +50 of every block once.
- The game draws its own health bar, so the site's one is hidden here (`NO_HEALTH` in game-common.js).
- All the game's CSS is scoped to `#bb` (an id beats the site's `.btn`/`.panel`/`.modal` classes). `#bb` has
  `transform: translateZ(0)`, which makes the game's `position: fixed` menus sit inside the game area under the gamebar.

### The river (what Worm's friends asked for)
- One long straight river like the first Build a Boat: `STAGES = 20`, `STAGE_LEN = 110`, no waterfalls (`FALLS = []`).
  Two stages per theme (`THEMES[s] = THEME_LIST[ceil(s / 2)]`).
- Obstacles (`OBK`): bush, rock, logs, ice, scrap, coral, magma (burns blocks 2× faster), crate, TNT barrel (explodes
  when it breaks), boulder, crystal and gold rock. Each theme has its list (`ob`) and, from stage 3, a wall across the river
  (`owall`) in 5 parts, one of them weaker. More and tougher obstacles every stage (`hpM = 1 + s × 0.12`).
- They're still breakable statics (`makeRock`): rocks/{id} shares their health with everyone, and they come back 15–40 s
  after breaking. Breaking one yourself in the river gives its gold (× 1 + stage × 0.1, × 2 with the 2x Gold pass).
- Cannonballs do 4 damage to obstacles. `PVP` now includes `river`, so other players' cannonballs hurt your boat there
  (teammates can't hurt each other).
- Leaderboard: 21 = Treasure! (`fmt` in catalog.js).

### Team plots
- The 8 plots stay side by side (`SLOT_X`) and each has a team color (`TEAM_COLS`): a glowing rim and a banner.

### Tools (hotbar 1–7: Build, Paint, Scale, Screwdriver, Trowel, Delete, Hand)
- **Selecting** (Scale, Screwdriver, Trowel): click = just that block, Shift+Click = add/remove, click empty space = clear.
  Drag a box on the screen (`boxSelect`): every one of your blocks whose middle is inside the box is picked, even behind
  other blocks (each block's middle is projected onto the screen with `Vector3.project`). Shift+drag adds another box.
  Phones: the ▭ Box button makes one-finger drags draw a box.
- **Paint**: click paints one block, a box paints all of them, Alt+Click (or 💧) copies a block's color.
- **Scale**: type X / Y / Z, any number from 0.05 to 30 (the plot size). ×2 and ½ buttons. The bottom of the block stays where it was.
- **Screwdriver**: block properties in `b.x` (saved and sent to others): `tr` see-through 0–1, `nc` no collision (skipped
  by `staticContacts`, `pairContacts` and the player), `an` anchored (in the river it stays where you built it as its own
  non-moving structure, so you can make ramps; it isn't part of the boat), `ns` no shadow, `gl` glow. `applyLook` copies
  the block's materials to show them.
- **Trowel**: move by any step with the buttons or by dragging a selected block (snaps to the step), turn / tilt / roll
  (R / T / Y) around the middle of the selection (`rotSel`, `quatToRot` finds the matching quarter turns), copy
  (Ctrl+D: placed next to the selection, uses blocks from your inventory) and remove (Delete).
- Every multi-block change goes to the other players as one `update` (`editBlocks` → `netBatch`).

### Improvements (look and feel)
- 7 new blocks: Ice, Rubber (bounces, half damage), Pontoon (very floaty), Spike (rams 4×), Obsidian, Turbo (2.2× motor)
  and Diamond. New 5th chest (Mythic, 2,500 gold) and a "Buy blocks" list in the shop.
- `THEMES`: each river stage has its own walls, grass, river bed, water color, rocks (magma and crystals glow), scenery
  (`decorate`: trees, pines, snowmen, scrap, palms, lava pools with embers, pirate flags, boulders, crystals), fog color
  and a colored arch with a two-line sign. Lava water hurts twice as much.
- Textures from `media.js` on blocks and terrain. `uvBox()` makes the picture repeat with the box's size instead of
  stretching; wedges and corners got texture coordinates too.
- Water has a generated normal map (sine-wave ripples), so the sun glints off it.
- Sounds (`fx.js`): placing, breaking, cannons, explosions, coins, chests.
- Phones: joystick, Jump / 🎈 / ⟳ buttons, drag to look, tap to use your tool, pinch to zoom.

## v3.35: home page order, and promoting games (`js/promote.js`)
**Re-paste `database.rules.json` in Firebase** (new: `promo`).

### Home page
- After Friends / Online now: **Continue playing** (your recent games, one row only) then **Popular** (every game, built-in
  and player-made, sorted by people playing right now, then total visits; games nobody has played are at the end).
- One row: `.shelf.one-row` gives only the first grid row any height (`grid-auto-rows: 0`), so it always fits the width
  exactly. On phones it scrolls sideways; Popular becomes a 2-wide grid there.
- The old category rows ("Jump, dodge and race"...) and "Made by players" are gone; those games are all in Popular.

### 📣 Promoting
- One spot: the big picture at the top of the home page. `promo = { game, by, name, bid, t }`.
- The first promotion costs at least **5,000 Bricks**. To take the spot from someone you pay at least **500 more** than
  their bid. No time limit. The Bricks are spent (not refunded). Labelled "📣 Promoted by NAME" so it's clear it's paid.
- If the promoted game is deleted or hidden, the normal featured game comes back and the next promotion costs 5,000 again.
- Paying is one multi-path update: your wallet goes down by the bid and `promo` changes together. The rules check that it's
  your own published game, the bid is high enough, and your Bricks went down by exactly the bid. The owner account can
  remove a promotion (`remove(ref(db, "promo"))`).
- Open it from "📣 Put your game here" under the big spot.

## v3.34: Studio thumbnails were black on some computers (`js/snapshot3d.js`)
- The thumbnail used to be copied straight off the 3D view (`canvas.toDataURL`). On a real graphics chip the browser may wipe
  that picture right after showing it (unless `preserveDrawingBuffer` is on), so the copy came out black. It worked in some
  browsers and not others.
- Now `snapshotScene()` draws the scene into a hidden render target, reads the pixels back with `readRenderTargetPixels`,
  flips them onto a 2D canvas and saves that as a JPEG. Both Studios use it (`thumbnail()` in studio.js, `snapshotView()`
  in studio-advanced.js). The view on screen no longer resizes while the picture is taken.
- Uploaded HTML games: the page Studio runs them in turns on `preserveDrawingBuffer` for their WebGL canvases, and copies
  the picture right after the game draws a frame (`filegame.js`).

## v3.33: ready-made characters, new gear, and the hand crank

### ✨ Characters (`js/characters.js`, Avatar → Characters → Characters)
- 12 whole looks: body colors + a 3D block hat (voxel) + a pixel face + a pixel shirt + built-in 3D gear.
  Cool: Lawn Boss, Code Wizard, Neon Runner, Penguin Pilot, Garden Grower, Shadow Ninja.
  Funny: Banana Buddy, Traffic Cone, Bait Shop Bob, Sir Fancy Pants, Grandpa Gamer, Chicken Commander.
- `js/characters.js` is generated: the hats, faces and shirts are drawn in code by `make_chars.py` (in my tools folder, not in
  the site). Each character is just an avatar object, so it goes through `fixA()` like any other look.
- Putting one on replaces your colors, hat, face, shirt and gear (it's free, like loading an outfit). The old color-only
  looks moved to the "Color looks" tab.
- New built-in gear in `js/gear.js`: Worm Buddy (head), Monocle (face), Bow Tie (neck), Leaf Blower, Watering Can, Laptop,
  Rubber Chicken (hands). Anyone can wear them from 3D Gear.

### 🔧 Brick Factory Tycoon's Hand Crank (`games/tycoon.html`, `crankRig` / `crankTurn` / `stepCrank`)
- The crank was 3 blocks that never moved. Now it's a machine made of three.js meshes: a red panel with rivets, a gauge, a
  lamp, a crank handle, two meshing gears, a flywheel and a steam piston. A solid block underneath still stops you walking through it.
- Each turn (E, or Auto Crank) adds one full turn to a queue (at most 2 waiting). Every frame the handle eases toward the
  waiting turns, so it speeds up when you mash E and always stops on a whole turn. The small gear turns the other way and
  faster (by the size ratio), the piston puffs steam once per turn, the gauge needle jumps and the lamp flashes.
- The machine is built once and kept when the plot rebuilds after a purchase, so it never resets mid-turn.
- Your character faces the machine (new engine API `faceToward(x, z)`) and turns it with the new `crank` emote in
  `js/emotes.js` (not in the emote menu).

## v3.32: owner tools (announcements, chat logs, spectate from anywhere, DM anyone) and the "dev" tag

Everything here is for the **owner account only** (the one made with the username `worm`). The database rules check the
account's login email (`worm@roblox-b3883.firebaseapp.com`), so nobody else can use these, even from the browser console.
**Re-paste `database.rules.json` in Firebase** (new: `chatLog`, `announce`; changed: `dms`, `dmInbox`).

### 🛠 The "dev" tag (`js/owner.js`)
- A small grey **🛠 dev** chip next to the owner's name (tooltip: "Worm made Blockhaven"): game chat, DMs, announcements,
  friend lists, and "🛠 Made Blockhaven" on the profile. In 3D games the name tag gets a small second line, "🛠 Blockhaven dev".
- It goes by **uid** (`usernames/worm`), never by name. Chat messages, rooms and DMs are saved under the sender's uid and the
  rules only let you write as yourself, so calling yourself "Worm" doesn't get you the tag.
- It's plain on purpose: same size as the text, grey, no crown or glow.

### New tabs in 👑 Admin (`js/owner-tools.js`)
- **🟢 Online:** everyone online and what they're playing. **🎥 Spectate**, **✉️ Message**, **📜 Chat log** on each person.
  Their profile (home page) also has ✉️ Message and 🎥 Spectate for you.
- **📜 Chat logs:** find a player, then read their game chat and every DM conversation they have.
  - Game chat is cleaned up after an hour, so each message now also goes into `chatLog/{uid}` (written by the sender,
    can't be changed or deleted by them, readable only by the owner). Only messages sent **from now on** are in it.
  - DMs: the rules now let the owner read `dms` and `dmInbox`.
  - Players are told: the game chat says "Chats are saved so they can be checked if someone breaks the rules", and the
    Messages window says "Messages are saved, and the site owner can check them to keep everyone safe."
- **📢 Announce:** a message for everyone, for 1 hour to 1 week (`announce` in the database, `js/announce.js` shows it).
  On the home page it stays until closed; in games it shrinks after 15 seconds. **Take it down** removes it early.

### 👻 Spectating from anywhere (ghost mode)
- 🎥 Spectate opens their game in a new tab with `?ghost={their uid}` (plus `?ps=` for private servers).
- `js/firebase.js` makes that tab **read-only**: every save is skipped except owner tools (`adminCmds`, `bans`, `announce`,
  `dms`, `dmInbox`, `admins`, `adminCfg`, `gameTweaks`). So you never join the room, never show as playing, can't chat,
  and don't change anyone's game. Because it's done in `firebase.js`, every game works this way automatically.
- The camera follows them (admin.js spectate). The bar at the bottom says who you're watching, lets you switch to anyone else
  in the server, offers **Follow them** if they go to another game, and **🙈 hides the game's own menus** (start screens) so
  they don't block the view. Your own body is hidden (engine.js).
- Limits: games that split players into numbered servers on their own (like Tycoon) may open a different server; the bar then
  says "Waiting for them to show up". Games without a 3D world (casino, Draw Me) can be watched but the camera can't follow.

### ✉️ Message anyone
- The owner can DM people who aren't friends; they can reply to the owner (rules: `dms` and `dmInbox` allow it when the
  other person is `usernames/worm` and the owner messaged you first). They can't call the owner unless they're friends.

## v3.31: AI friends and the Studio AI helper (optional)

Both are optional (nothing happens until a player makes an AI friend or opens the Studio helper), and both use the same settings: Account menu → **🤖 AI friends** (or ⚙ in either AI panel). **No key is needed** (see below).

### Keys and AI services (`js/aifriends.js`)
- **Pollinations** is the default and **works with no key**: without one, messages go to Pollinations' older address `https://text.pollinations.ai/openai` with no key at all (their shared free mode: **one message every 30 seconds per internet connection**; HTML Buddy does the same). `freeTurn()` makes every message wait for its turn (31 s after the last one, remembered in localStorage so all tabs share it) and shows a countdown. If Pollinations still answers 402/429 ("too soon"), it waits as long as Pollinations' `Retry-After` says and tries again, twice. In free mode only the messages and temperature are sent, like HTML Buddy, and AI friends don't react to game events (that would use up the turns).
- **Faster (optional):** a player pastes a free key from https://enter.pollinations.ai (a **publishable key**, `pk_…`). Then messages go to the newer `https://gen.pollinations.ai/v1/chat/completions` with the key.
- Or their own key from **OpenAI**, **OpenRouter**, **Anthropic (Claude)**, or any **OpenAI-compatible** service (paste its address).
- **Keys never leave the browser.** Settings, friends and chats live in `localStorage` under `bh-ai-{uid}` (Studio chats under `bh-studio-ai-{uid}-{gameId}`). Nothing goes into Firebase, so **`database.rules.json` didn't change**.
- **A key for everyone (optional):** paste your own Pollinations `pk_` key into `SITE_POLLINATIONS_KEY` at the top of `js/aifriends.js`. Then players don't need their own key, but every message uses up **your** Pollen, so watch it on enter.pollinations.ai. Leave it `""` to make each player bring a key.
- Messages go straight from the player's browser to the AI service (`callAI()` in aifriends.js). The OpenAI-style services all take `{ model, messages }` and answer `{ choices: [{ message: { content } }] }`; Anthropic uses its own `/v1/messages` format.

### AI friends
- Up to 4 friends: a name, emoji, personality (from presets like Blox, Captain Byte, Professor Pixel and Sunny, or your own) and avatar colours.
- **🤖 button:** floating next to ✉️ on the home page, and in the game bar in games (only once you've made a friend). Tabs at the top of the chat switch friends.
- Each message sends the friend's personality, a few safety rules (short, kid-safe, never asks for personal info, says it's an AI), which game you're in plus its walkthrough steps (`js/tutorial.js`), and the last 16 messages.
- **In 3D games** (any game that sets `window.__bhWorld`): friends with "Comes into games" follow you as an avatar with a name tag, stand on whatever's under them (a raycast), teleport to you if they fall behind, and say their replies in speech bubbles.
- **Reactions:** games send a `bh:event` (`died` from the health bar, `score` from `submitScore()`, `reward` from `reward()` in game-common.js). A friend reacts at most once every 45 seconds, because each reaction is one AI message.

### Studio AI helper (`js/studio-ai.js`)
- The **🤖 AI helper** button in both Studio modes (it replaced the old "AI guide" link, which is now inside the panel). Turn it off in AI settings → "In Studio".
- The AI gets the important parts of `ai-guide.txt`, a summary of the open game (the Explorer tree with part positions and every script's code, or the Beginner parts list with numbers), the recent Output and the chat.
- It answers with changes in a format the page reads: a ` ```lua Script ServerScriptService/Coins ` block is a whole script (same path = replace it), and a ` ```changes ` block is a JSON list (`add`, `set`, `delete`, `settings`; Beginner: `addParts`, `setPart`, `deleteParts`). **✅ Apply** makes them all as one Undo step. "Apply right away" skips the button.
- **🧪 Test it for me:** checks every script for syntax errors, plays the game for a few seconds (the character stands still), collects the Output and leaderboard stats, and runs a **jump check** (`jumpCheck()`: can the spawn reach each checkpoint, coin and finish with jumps of about 2.5 up and 5.5 across, bounce pads, ladders and teleporters?). The results go back to the AI. If the AI asks for a test (`{ "test": 8 }`), it runs after its changes, up to 3 rounds in a row, so it can fix its own mistakes.
- **🎮 Play with me:** a normal test with your AI friend walking next to you. Errors in Output during the test go to the helper (at most one every 20 seconds), and its answer shows in the friend's speech bubble too.
- Each Studio page gives the helper an "adapter" (`aiAdapter` near the end of `studio.js` and `studio-advanced.js`) with `describe()`, `apply()`, `test()` and `play()`.

## v3.30: the default health bar (`js/healthbar.js`)
- `startGame()` in game-common.js calls `mountHealthBar()`, which puts a Roblox-style bar into the top bar. It's skipped for games without a character (`NO_HEALTH`: casino, Draw Me, Orbit, Shred, Tax, Beat Battle, Night Shift, Spin Clash), Blitz Arena matches (they have their own HUD, but the lobby gets the bar) and uploaded HTML / Scratch games.
- **API**: `setHealth(hp, max)`, `damage(n)`, `heal(n)`, `hpDie()`, `hpFull()`, also on `window.bhHealth`. All of them do nothing if the bar isn't on the page.
- **Colour**: hue 120 → 0 (green → red) as health drops. It flashes red when you're hurt, and the heart beats under 25%.
- **Engine games** (`engine.js`): `die()` calls `hpDie()` and `respawn()` calls `hpFull()`. Right after a death the bar stays empty for a moment so you see it.
- **Lua** (`luau-prelude.js`): setting Humanoid `Health` or `MaxHealth` (and so `TakeDamage`) on your own character calls the host function `H.health(hp, max)` (`luau.js`). Respawning sends full health.
- **Other games**: Obby, Block Rain, Jet Brick and Color Floor empty it when you lose and fill it when you start again. Zombie Apocalypse sends its HP every HUD update; its old bottom-left bar is hidden.

## v3.29: uploading HTML and Scratch games (`js/filegame.js`, `studio-file.html`)
- **Uploading**: Creator Hub → "⬆ Upload a game" (or the 📦 button in Create Experience) takes a `.blockhaven.json`, `.html`, `.zip` or `.sb3`. HTML / zip / sb3 become a "file" project: `studio/{uid}/{id} = { mode: "file", kind: "html" | "sb3", file: { name, size, html | sb3 } }`. These open in `studio-file.html`, where you can test-play, replace the file (or drag it onto the page), and set the description and thumbnail.
- **Zips** (`readUpload` / `bundle` in filegame.js): the zip is opened with fflate (`vendor/fflate.js`, MIT). The main page (the shallowest `index.html`) gets every file it points to swapped for a data URL. That covers `src="…"`, `url(…)` in CSS, `import "./x.js"`, `fetch("level.json")` and so on. Files that point at other files are packed first. A zip with a `project.json` (a renamed .sb3), or with only an .sb3 inside, counts as Scratch.
- **Limit**: about 9 MB after packing (`MAX_CHARS`). Firebase keeps text up to 10 MB.
- **Playing** (`mountFileGame`): an `<iframe srcdoc>`.
  - HTML games get `sandbox="allow-scripts …"` with **no** `allow-same-origin`, so they can't read Blockhaven's login or data.
  - A helper script at the top of the page gives them a stand-in `localStorage` that posts saves to the parent page, which keeps them under `bh-filesave-{id}`.
  - Scratch projects play with TurboWarp scaffolding (`vendor/scaffolding-min.js`, MPL-2.0, license in `vendor/`). They need `allow-same-origin` to draw vector costumes. That's safe because a project can only run blocks: custom extensions from projects are refused (`canLoadExtensionFromProject` is false).
- **Publishing**: `ugc/games/{id}` gets `kind`, and `ugc/maps/{id} = { kind, name, html | sb3 }`. `games/play.html` sees `map.kind` and plays it with `mountFileGame` instead of the 3D engine.
- No database rules change.

## v3.28: first-time walkthroughs (`js/tutorial.js`)
- `startGame()` in `js/game-common.js` calls `maybeTutorial(gameId, profile)` once the game is ready. It shows the walkthrough if you've never played that game (no `profile.recent[gameId]`) and haven't finished or skipped it on this device (`localStorage["bh-tut-<game>"]`). Add `?tutorial=1` to a game's address to force it on, for testing.
- **The steps** are in `TUTORIALS` in tutorial.js, one list per game id: `{ t: title, d: text, m: phone text, do: "move" | "jump" | "look" | "click" | "key:KeyE" | "keys:KeyQ,KeyE" }`. Player-made Studio games use `_studio`. To give a new game a walkthrough, add a list with its id.
- **Steps with `do`** listen for that action (keys use `e.code`, like `KeyE` or `ArrowLeft`). When you do it, the step ticks green and moves on by itself. Listeners use the capture phase and never stop the event, so the game still gets every key and click.
- **The card never takes keyboard focus** (its buttons cancel `mousedown`), so pressing Space jumps instead of pressing Next.
- ⚙️ Settings gets a "📘 How to play" section that shows it again. Games with menus along the top (`AT_BOTTOM`, e.g. the casino) get the card at the bottom.

## v3.27: Body Paint speed, mesh 3D gear, thumbnails
- **Body Paint (`js/paint3d.js`)**:
  - The editor only draws a new frame when something changed (`need()` sets `dirty`). Before, it drew 60 frames a second even when you did nothing. A test counted about 9,500 draw calls in 2 idle seconds before, and 0 now.
  - Mouse moves are saved and handled once per frame in the loop (`moveEv`).
  - A painted pixel is drawn straight into its side's canvas (`flush()`), and each changed canvas is sent to the graphics card once per frame. Sides with something drawn on top (shirt, sleeves, the face) are redrawn whole, still once per frame.
  - The brush outline is a 3D square on the body (`setCursor`). `sideMap()` works out how a spot on a side's picture (u, v) maps to a 3D point, from one of that side's triangles. The Grid uses the same map to draw thin 3D lines.
  - The Marketplace no longer shows a second 3D preview next to Body Paint, because the editor is already 3D.
  - New: Swap color, Grid, Shift-click lines, Alt-click eyedropper, brush size 5, [ ] keys, middle-drag pan.
- **Mesh 3D gear (`js/gear-editor.js`)**: "Make one with points" opens the Mesh editor (meshedit.js). `meshToGear()` turns the mesh into the gear model format: one colored mesh per color, flat or smooth. The mesh itself is kept in `data.mesh`, so "Change its shape" can open it again. It's saved at `gear/{uid}/{id}` like uploads, with `k: "mesh"`.
- **Thumbnails (`img/thumbs/`)**: no title text, because the card already shows the name. 3D games were shot in the real game with posed players (hair, gear). 2D games got small staged 3D scenes made with the same avatars. Every picture gets the same light finish (a little contrast, a soft vignette). `catalog.js` loads them with `?v=3.27`, so browsers fetch the new ones.

## v3.26: Studio modes, multi-select, copy/paste, live props + Mesh art
- **One game, both modes** (`js/studio-tree.js`, `js/studio.js`, `js/studio-advanced.js`): a project keeps `parts` (Beginner) and `tree` (Advanced), and `mode` says which one is newest. Switching converts the newest one: `treeToParts(tree)` flattens the tree (each part keeps its node id as `p.id`, parts in a Model get `g = "Name#modelId"`), and `mergeParts(tree, parts)` puts Beginner's changes back into the tree by id, so scripts, GUIs and lighting are never lost. Opening a project in either editor "claims" the mode. `watchMode()` follows a teammate who switches.
- **Camera**: middle-drag pans across the screen (left/right and up/down from where you're looking), using the camera's own right and up directions (`camera.matrixWorld` columns 0 and 1).
- **Shift-click** adds or removes parts from the pick (`S.picked` in Beginner, `A.picks` in Advanced). Picked parts move, copy, group and delete together.
- **Copy / paste**: Ctrl+C saves the picked parts to `localStorage["bh-studio-clip"]` as `{ parts, nodes? }`, so you can paste into another game or the other mode. Ctrl+V and Ctrl+D put copies in the same spot and pick them.
- **Live properties**: the number boxes change the part on every keypress (`input` event, one undo step per box), and dragging a part updates the boxes while you drag.
- **Mesh art** (`js/meshart.js` = the data, `js/meshedit.js` = the editor, `js/studio-mesh.js` = Studio glue):
  - A mesh is points `V` and faces `F` (3 or 4 point numbers each, listed counter-clockwise from outside, plus a color number into `pal`). Saved as `{ style: "mesh", v, f, pal, s }`: `v` and `f` are the numbers packed into bytes and written as base64 text, so a big mesh is still small.
  - The editor rebuilds the three.js mesh from the data after every change. Points mode finds the nearest point on screen (skipping points hidden behind the model). Faces mode raycasts. Move slides on a flat sheet facing the camera; X/Y/Z locks it. Mirror finds each point's twin at -x and copies the move. Extrude copies the picked faces' points, joins the outline to the copy with new 4-point walls, and pushes the copy out along the faces' average direction.
  - **Studio**: 🔷 Make mesh art (Beginner) / 🔷 Mesh art (Advanced) saves the mesh as a model asset `{ t: "model", f: "mesh", d: JSON }`, so model parts and MeshParts show it like any upload (`parseModel` in media.js builds it). Edit it from the part's ✏ Edit mesh art button. Parts using it grow or shrink with it.
  - **Marketplace**: hats have a "3D Mesh" style (up to 1200 points / 2400 faces). The 3D hat is built from the faces (`buildHat` in avatar3d.js). The 2D picture is drawn by `meshCanvas`, a tiny software renderer with a depth buffer. Switching from another style builds the mesh from that hat's boxes (`meshFromBoxes`).
  - No database rules change: art rules only check that `style` is text.

## v3.25: the dashboard (`js/home.js`, `css/style.css`, `fonts/`)
- **Featured game**: `featured()` shows the game from the newest entry in `UPDATES` (js/updates.js) that has `feature: { game, line }`. To feature a game, add that to its update. If no update has one, it shows the most played game.
- **Shelves**: `SHELVES` in home.js lists which games go on which shelf. A built-in game that isn't listed goes on the last shelf. On phones (under 700px wide) each shelf scrolls sideways: `scroll-snap-type` makes it stop on a game, and `scroll-padding-inline` keeps the first one off the screen edge.
- **Cards**: `card()` shows "N playing" only when someone is playing, and the rating only once people have voted. Otherwise it shows the game's genre.
- **Font**: Nunito (the font in the game logos) is in `fonts/` as woff2 files with `@font-face` at the top of style.css, so it works without Google Fonts. Its licence is in `fonts/OFL-LICENSE.txt`.
- **What's new**: `updateLog()` shows the date and title of the last 5 updates. Clicking one opens the full update log.

## v3.24: Build a Boat obstacles, harbour, upgrades + engine "carry" parts
- **Carry parts (`js/engine.js`)**: set `part.carry = true` on any part you move with `world.movePart`. If the player is standing on it, `movePart` moves them by the same amount straight away (and the avatar too, so it never lags a frame). It also adds up how far the part moved (`cdx/cdy/cdz`). In the next physics step that becomes `airCarry`: jump off a moving carry part and you keep its speed until you land. `teleport()` and respawning clear it.
  - Why the boat used to glitch: the game moved you after the physics step and never moved you down, so every time the boat dipped you fell a tiny bit and lost your footing.
- **Obstacles (`makeObstacles()` in `games/boat.html`)**: seeded per stage. Each obstacle has `kind`, position, size, `max` health, `dmg` and `gold`; health and damage grow 15% and 8% per stage. Every stage gets random obstacles from its theme's list (`THEMES[k].ob`), a gold rock, and from stage 3 on a `wall` right across the river. They're normal engine parts, so you can stand on them.
- **Ramming (`ram()`)**: when a boat block overlaps an obstacle, the boat is pushed back out. The block then hits the obstacle (block `atk` × force, up to 4 times a second), and the obstacle hurts the block (`dmg` × force, about every 0.6 s). Force = `0.6 + speed/9 × √(weight/40)`, between 0.6 and 2. `hitOb()` shrinks the obstacle (`world.updatePart`, only every 12% of health), draws its health bar (a canvas sprite) and breaks it at 0: gold, a "+N" pop-up and quest progress. TNT damages blocks and obstacles within 6 studs. Obstacles come back at the start of each run (`resetObstacles()`).
- **Physics**: `boatStats()` adds up `fl` (float), `kg` (weight, you count as 3), `spd`, `atk`. Speed-up = `60 / (20 + kg)` per second. Steering is scaled by `45 / (15 + kg)` (×1.6 with a Helm). How low the boat sits depends on its spare float. The boat moves in steps of 0.05 s or less, so it can't skip through an obstacle on a slow frame.
- **Harbour**: `harbour()` builds the plaza, fountain, lighthouse, stalls, lamps and hills. `CYL()` makes upright cylinders: the engine's cylinders lie along X like Roblox's, so they're turned with `rz: 90`. `STALLS` lists the 4 stalls; `checkStalls()` shows the "Press F" prompt (G if F is your shift-lock key) and `openPanel()` draws the tabs.
- **Save**: new fields `up` (upgrade levels), `quests` (3 × `{ id, n, p, r }`), `qdone`, `daily` (time of the last chest), `streak` and `stats`. Quests use `quest(id, value)`: "max" quests (`stage`, `rungold`, `big`) keep your best, the others count up. The tier is `qdone / 4`.
- **Animation editor (`js/animator.js`)**: `setAxis()` with several keyframes picked now changes every one of them by the same amount (relative), wherever the playhead is. It pauses playback first and always writes fresh arrays. `editKeys()` makes the panel buttons (reset, put back, mirror, paste, stand straight) work on every picked keyframe.

## v3.23: Build a Boat (`games/boat.html`)
- **Stages**: `STAGES = 10`, each `STAGE_LEN = 60` long, starting at `stageZ(k)`. `THEMES[k]` sets the stage's water colour, banks (`tall` = cliffs) and decorations. `mapParts()` builds one water piece and two bank pieces per stage.
- **Hazards** (`makeHazards()`): a list of objects, each with a hit box (`x y z w h d`). They're made from `rng(stage × 7919)`, so everyone gets the same river. Rocks are static. Every frame `moveHazards(T)` moves the rest using `T = serverNow() / 1000`, the server clock, so every player sees the same hammer swing at the same moment:
  - drifting logs and icebergs: `x = cx + A·sin(ω·T + φ)`
  - hammers: a pendulum, angle `a = 1.05·sin(ω·T + φ)`, head at `(L·sin a, py − L·cos a)`
  - geysers: a 3.6 s cycle (warn ring → eruption)
  - cannons and boulders: shot number `s = floor((T + off) / period)`. `hash(s, idx)` picks the landing spot, so it's random but the same for everyone. When a shot lands, `impact()` hurts blocks within 2.9 studs.
  - Only hazards within 170 studs of you are drawn.
- **Hitting things** (`bump()`): the boat is pushed out along the shorter direction (at most 1.2 studs a frame). Damage = `dmg × speed / 9` (from 0.25× to 1.5×), so ramming hurts and scraping doesn't. Head-on, the boat backs off and "glides" sideways round the shorter side that fits between the banks (`glideV`/`glideT`), unless you're steering the other way.
- **Blocks**: new flags `fire` (fireproof), `melts` (ice: double lava damage), `bounce` (rubber: half damage), `steer` (helm: ×1.6 steering), `spd`. Add new block types at the END of `BLOCKS` only: shared boats store each block's type as its number in that list.
- **Building**: `undo` holds lists of `{ k, from, to }`. Mirror places at column `COLS − 1 − i`. The save is `slots: [boat, boat, boat]` + `slot`. Firebase turns arrays into objects and drops empty ones, so loading reads `raw.slots[i] || {}`. An old single `boat` moves into slot 1.
- **Other players' boats**: `joinRoom("bbs")` (from `topdown.js`, writes `rooms/bbs/<uid>`, which the existing rules already allow). `b` = the boat as text, 4 base-36 characters per block (column, row, layer, type). `x y z` = where the boat has moved. `dead` = numbers of broken blocks. `sail` = 0/1. Each boat is drawn as one `InstancedMesh`.
- **Life ring**: the first time you fall in on a run, you're teleported back onto your boat after 1.2 s.

## v3.22: thumbnails (`img/thumbs/`, `js/catalog.js`, `js/art.js`)
- Each built-in game has a 960 × 540 JPEG in `img/thumbs/<game id>.jpg`. Cards (square) show the middle of it with `object-fit: cover`, and the game page shows all of it. That's why the logo sits in the top middle.
- 19 of them are real screenshots from the game. A headless Chrome opened each game, hid every bit of UI, moved the camera, and added a few posed avatars with `buildAvatar` + `animateAvatar` (the same code the games use). Then the logo from `logoArt(id)` in `art.js` (Nunito 900 font) went on top.
- Garden Grow, Brainrot Heist, Pet Haven, Brick Casino and Draw Me use their drawn scene from `art.js` instead (their real view is mostly menus). `casino` and `draw` scenes are new.
- `catalog.js`: `photoImg()` makes the `<img>`. The path uses `new URL("../img/thumbs/...", import.meta.url)`, so it works from the home page and from pages in `games/`. If the picture fails to load, `onerror` swaps in the drawn SVG. `?v=3.22` on the end makes browsers fetch the new pictures instead of old cached ones (change it if you replace a picture).
- To swap a thumbnail for your own: save a 960 × 540 (16:9) JPEG over `img/thumbs/<id>.jpg`. Keep the important stuff in the middle third so the square card crop still shows it.

## v3.21: frame rate setting (`js/framerate.js`, `js/gfx.js`)
- A web page can't turn the browser's vsync off, so `framerate.js` (imported first by `firebase.js`) replaces `window.requestAnimationFrame`, which every game and three.js uses to ask for the next frame.
- "vsync" uses the browser's own. "uncapped" runs the next frame straight away with a `MessageChannel` message (faster than `setTimeout`). A number skips screen refreshes until it's time (`limitTick`).
- It only applies on pages in `games/`, and a hidden tab always uses the browser's own (which pauses). Saved in `localStorage["bh-fpsmode"]`. The select is in the Graphics settings (`graphicsSettingsHTML`).
- The screen still shows its refresh rate. Truly unlimited needs Chrome started with `--disable-frame-rate-limit --disable-gpu-vsync`.

## v3.20: emotes layer on animation packs (`js/customanim.js`, `js/emotes.js`, `js/avatar3d.js`)
- An Animation Editor emote only poses the joints that it really moves (any keyframe not 0). Its "Whole body" turn and move are **added** to the pack's (`animateAvatar` saves the pack's body pose in `userData._packTorso`).
- `clearEmote` does nothing on models that `animateAvatar` runs every frame (`userData._animated`): they ease back to the pack by themselves.

## v3.18: calls that follow you between pages (`js/voice.js`)
- A web page can't keep a connection open after it closes, so on `pagehide` mid-call `saveCall()` writes the call into `sessionStorage` (`bh-call`, this tab only) instead of hanging up. A ringing call goes in `bh-ring`.
- On the next page `initCalls()` → `resumeCall()`: it sets the call up again (`callChannel` first, so nothing gets thrown away), turns the mic back on and sends an `ok` call message with `r: 1` ("I'm back"). That fits the existing database rules (extra fields are allowed), so no re-paste.
- Whoever's uid comes first makes the new offer; the other side answers `r: 2` ("you do it"). While it's reconnecting, `reconnecting()` shows "Reconnecting…". Every 2.5 s, if nothing is happening, the first side re-offers and the other side says "I'm back" again. After 30 s the call ends (the other person closed the tab).
- The timer, mute, camera and the call window's position carry over. Signaling messages are handled once each (by key), and the call listener also hears messages written over an old one (`onChildChanged`).
- Studio, Studio (Advanced), the Creator Hub, the Animation Editor and Studio Code now start calls too (`initVoice`).

## v3.17: animation packs (`js/animpacks.js`, `js/avatar3d.js`)
- A pack is 5 poses: `idle(t)`, `walk(p)` (one stride every 2π), `jump(t)`, `fall(t)` and `land(k)` (k goes 1 → 0 just after landing). It can also have `cadence` (steps per second × 2π) and `plant` (0 = floating).
- A pose: `b` = whole body [lean, turn, tilt, move x, move up, move z], `h` = head [nod, turn, tilt], `rA`/`lA` = arms and `rL`/`lL` = legs [swing back (negative = forward), out to the side, twist]. Angles are in degrees.
- `animateAvatar` keeps a little state per model (`userData._an`): the stride timer, how much you're walking / in the air / going up (worked out from the model's own height change, so every game gets jump vs fall for free), and a landing timer. It blends the poses with `mixPose` / `addPose`. It turns the legs back against the body's lean, lowers the body when legs swing out (so feet stay planted), then eases every joint there with `poseJoint`.
- "In the air" only counts for a real jump or fall (v3.19): going up fast, or off the ground for 0.25 s, or more than 1.1 below where you left the ground. So small ledges and stairs keep the walk, and the landing squash only plays after a real jump or fall.
- `DEFAULT_ANIM` is the normal animation. 5 new packs: astronaut, sneaky, oldtimer, werewolf, bubbly.
- Fix: `clearEmote` now resets the head on all 3 axes (it only reset the nod before, so a turned head stayed stuck).

## v3.16: endless floors with random droppers (`games/tycoon.html`, `models/droppers/`)
- **Pads instead of menus.** On your top floor `buildTop()` puts one pad for the next thing to buy (`vNext()`): a dropper pad in front of the next empty spot, then 2 forge pads, then a "Build Floor N" pad. Stepping on one calls `padTouch()` → `vBuyOne()`. Floor 5's pad stands on floor 4.
- **Random droppers.** `rollDrop(floor)` picks from `LDROP` (20 droppers). Each rarity has a base weight `LD_W[r]`, multiplied by `floorLuck(n)^(r × 0.35)`. `floorLuck` = 1 + 0.2 per floor past 5 (× Lucky Eggs research × admin tweak `luckMul`). A dropper is worth `m` normal droppers.
- **One calculator.** `floorBricks(n)` = (droppers' worth added up) × `floorV(n)` × forges. The top floor uses `S.vfK` (its droppers) and `S.vfU`. Finished floors use `S.vfM` (each floor's worth, newest 40 only, because older floors make 40× less per floor). `countedV()` adds them up, `floorIncome(n)` turns one floor into $/s, and the 🏢 Floors menu lists them.
- **Only the top floor is drawn.** Finished floors 5+ are one block each (40 blocks at most). The top floor lives in `rec.top`, so buying up there only redraws the top (`rebuildTop()`), not the whole plot.
- **Elevator.** The blue pads on floors 1–4 (`rec.elev`) teleport you to your top floor once you have floor 5. The one on the top floor goes to floor 1. `goFloor` puts you 5 studs off the pad so you can step back on.
- **Crates and the roof are gone.** On load, old `S.ld` lucky droppers are sold for 2 minutes of what they made, and they stay in `S.ldSeen` (Dropper Index).
- **Instanced droppers.** Every dropper model loads once (`needTpl`). Each copy is a `{key, x, y, z}` in `allInst`, owned by a plot or its top floor (`instAdd` / `instClear`). `flushInst()` writes them into one `THREE.InstancedMesh` per model, so 100 droppers = 1 draw call. Variants that are still loading show the normal dropper.
- **The 20 dropper models** (`models/droppers/<id>.bbmodel`) all come from the template dropper, each with its own palette, a surface pattern and small accessories. Mythic and up have 32 texels per block.
- **Less lag.** `js/perf.js`'s batcher now takes merged parts' meshes out of the scene (and puts them back when touched). The HUD only writes text that changed (`setText` / `setHTML`). Other people's bricks drop at half speed. Their factories only draw the top floor.

## v3.15: Blockbench droppers (`models/`, `games/tycoon.html`)
- `models/dropper.bbmodel` (16 texels per block) and `models/dropper-deluxe.bbmodel` (32 per block, extra parts). Both open in Blockbench.
- `loadDropModels()` fetches both, reads them with `parseBBModel` + `buildModel` from `js/gear.js` (the same reader as uploaded avatar models), merges each into one mesh and scales it by `DROP_MODEL.scale` (0.14 studs per Blockbench unit).
- `dropper()` inside `plotParts` places a `clone()` (clones share the shape and texture) turned a quarter turn so the arm points at the belt, moved back by `DROP_MODEL.reach` so the nozzle is over the belt. It also adds a glowing band in the tier colour and invisible collision boxes (`tr: 1`), because the model has no collisions.
- Tier `DROP_MODEL.deluxeTier` (Neon) and up, and floors 5+, use the deluxe model. Until the models load (or if they fail), the old box droppers are drawn.
- Bricks now start just under the nozzle (`32 × scale − 0.3`).
- To change the look: edit the .bbmodel in Blockbench (keep the arm along +x, the nozzle at x = 27, and the dark slot at y 45–46 for the tier band) and upload it over the old file.

## v3.14: typing guard (`js/typing-guard.js`)
- Games listen for keys on the whole page. If one of them blocked a key (for example E for "use"), that letter could go missing while you typed a DM.
- `typing-guard.js` wraps `window.addEventListener` and `document.addEventListener`. Every key listener added after it first checks whether the key went into a text box (input, textarea, select, contenteditable). If it did, the game's listener is skipped. Escape and Ctrl/⌘ shortcuts still get through.
- `firebase.js` imports it on its first line, so it's in place on every page before any game adds listeners. `removeEventListener` still works because the wrapper for each listener is remembered in a `WeakMap`.

## v3.13: edit every game in Studio, export to Blockbench
- **Studio → Blockhaven's games** (`studio-code.html`, `js/studio-code.js`): the owner and full admins can open the code of every page in `games/` (CodeMirror editor). Save draft → `gameDrafts/{name}`. ▶ Test opens your code in a new tab as a `blob:` page with `<base href=".../games/">`, so its files still load. Publish → `gameCode/{name} = { html, v }` plus `gameCode/_index/{name} = v`. "Back to the original" deletes it. ⬇ .html downloads the code, so you can upload it to Neocities and make it the real file.
- **How published edits reach players**: `js/rescue.js` runs first on every page. On `games/name.html` it checks the index (kept in localStorage and refreshed in the background). If there's an edited version, it writes it into the page, followed by `<plaintext>`, which turns the rest of the original page into hidden text so none of the original's code runs. The edited page is saved in localStorage too, so it only downloads again when it changes. `?original=1` shows the original.
- ⚠️ A published edit wins over the file on Neocities. After uploading a new version of a game you edited, press "Back to the original" (or edit and publish again).
- **Blockbench** (`js/bbexport.js`): `partsToBB(parts)` makes blocks into cubes and balls / cylinders / wedges into meshes, with Toolbox models as folders. `objectToBB(object)` turns anything three.js draws (avatars, or any game's scene) into cubes and meshes. Colours come from one small palette texture. 1 stud = 4 pixels. In games, `exportToBlockbench()` (game-common, in ⚙️ Settings) uses the engine's `window.__bhWorld.parts`, or catches the scene three.js draws (Blitz Arena). `?bbexport=1` exports automatically (Studio's 🧊 button uses that).

## v3.12: admin powers (`js/admin.js`)
- A found player's card in Manage has two sub-tabs: 🛠 Player (Bricks, game stuff, control, ban) and 👑 Admin powers (`permEditor`), with quick picks (Helper, Moderator, Giver, All but admins).
- `admins/{uid}` = `{ name, full, p: { perm: true }, lim: { bricks, banH }, games: { gameId: true } }`. New perms: `data` / `dataOthers` (🧬 Game data, no longer part of give / giveOthers), and single control actions `c_bring`, `c_freeze`, `c_launch`, `c_msg`, `c_kick` (`control` = all of them).
- `can(p)` says no for game things in games not in `games` (bans, admins and Bricks work everywhere). The database rules check the same: adminCmds (per action, per game, `~save` needs dataOthers), gameTweaks (dataOthers / data, per game), `users/{uid}/bricks` (`lim.bricks` = most change at once), `bans` (`lim.banH` = longest ban). Full admins have no limits.

## v3.11: admins can change anything (🧬 Game data tab, `js/admin.js`)
- **Game settings ("tweaks")**: a game lists numbers admins may change with `registerHacks({ tweaks: [{ id, label, def(), min, max, int, hint }] })` and reads them with `tweak(id, normalValue)`. Values live in `gameTweaks/{gameId}/{uid}` (one player) or `gameTweaks/{gameId}/_all` (everyone); the player's own wins. Everyone's game listens to them, so they work live, and `tweaksReady()` lets a game wait for them before loading (the tycoon does, so your pet slots are right from the start). Rules: owner, full admins and "Give stuff to others" can set anyone's; "Give stuff to yourself" only your own.
- **Save editor**: reads `users/{uid}/saves/{gameId}` and shows every value as a path (`pets/3/k`) you can edit, or the whole thing as JSON text. Your own: `saveIO.apply` in game-common stops the game saving from memory (`adminLock`), writes the new save and reloads. Someone else's: sent as an `adminCmds` command with op `~save`; their game-common does the same when it gets it (right away, or next time they open that game). Needs "Give stuff to others".
- Tycoon tweaks: `petMax`, `petSlots`, `ldMax`, `ldSlots`, `cashMul`.

## v3.10: clearer floors
- **Instant Hatch** (`instantHatch()`): no egg / crate step at all; `reveal()` runs straight away and `.ty-hatch.instant` turns off the pop-in animations.
- **Floors menu**: 3 step cards (droppers → forges → next floor) with the current one highlighted, the newest floor's 12 dropper spots and 2 forges drawn as boxes, one big button for the next buy, and what it gives (`vGain`). `vNextAt(N, D, U)` works out the next buy for any state; `vAfford()` uses it to count how many buys "Buy as much as I can" would do. The menu updates those numbers in place every 0.4 s. "🏢 Open Floors" in the Next label at the top opens it.

## v3.9: voice chat, calls, spectating
- **`js/voice.js`** does both voice chat and calls with WebRTC: the sound and video go straight between browsers, and Firebase only carries the set-up messages ("signaling"). Each player reads and deletes their own messages at `rtc/{uid}` (`{ f: from, c: channel, k: offer | answer | ice | bye, d }`). Channels: `v:{room}` = a game's voice chat, `c:{a_b}` = a call. There's no TURN server (they cost money), so a few very strict networks (some schools) can't connect.
- **Voice chat**: `initVoice()` is called by `startGame` (🎙️ button in the game bar). The room follows the chat room (`setChatRoom` → `setVoiceRoom`), so each tycoon server talks on its own; Blitz Arena uses one room per match. Who's in it: `voice/{room}/{uid}`. Everyone connects to everyone (up to 10). In each pair, the smaller uid sends the offer. Mute me / mute someone / "only friends" are saved in the browser.
- **Calls**: 📞 and 📹 buttons in a DM chat. `calls/{to}/{from}` carries ring → ok / no / busy → end. Only friends can ring each other (rules). The call starts when the friend answers: the caller sends the WebRTC offer then.
- **Spectating** (`games/arena.html?match=ID&spectate=UID&cam=fp|tp|free`): a spectator writes nothing to the match and never becomes host. `specCam()` sets the camera: first person = the player's eyes, third person = behind them (pulled in by `rayMap` so it doesn't go through walls), free cam = WASD flying. Players in a match add `spec: { m, map, mode, n, ps }` to `online/{uid}` (`setPresenceExtra` in firebase.js). The lobby's 📺 board (step on the pad, or the button) lists friends and their matches.
- **Tycoon**: `instant` pass (500 Bricks, in `js/catalog.js`) skips the hatch wobble (`instantHatch()`); the egg / crate menu stays open under the results (`hatchDone`). "Sell all" buttons on stacks.

## v3.8: endless floors + lucky droppers (`games/tycoon.html`)
- **Counted floors**: floors 1-4 simulate every brick. From floor 5 up nothing is simulated: `countedV()` adds up droppers × brick value (`floorV(n)`, 40x more per floor) × forges (`VFORGE`, x100 and x200), and `frame()` pays `countedIncome()` into the Bank once a second using the real clock. You must fill a floor (12 droppers + 2 forges) before the next, so the save only needs `S.vfN` (floors past 4) plus the newest floor's `S.vfD` / `S.vfU`. Prices (`vBase`) grow 60x a floor but stop at 1e298, so there's always another floor to buy.
- **Drawing a tall tower**: the newest 6 floors get walls, windows, belts and droppers. Older ones are one coloured block each (grouped into up to 40 blocks). Parts can't go above y 2000, so past 150 floors `vLevel()` squashes the old floors together. Other players see 2 detailed floors + blocks.
- **Elevator**: blue pads at `ELEV` on every drawn floor; `goFloor(n)` moves you there.
- **Lucky droppers**: `LDROP` (20 kinds, rarities like pets) from `CRATES` (cost = seconds of your income). Each is worth `m` × your best dropper (`bestDropV()`), times its grade. They stand on the roof deck (`ldSlots()`: 3 + more with floors, 12 max) and are synced to other players as `lk`. Saved as `S.ld`, `S.ldEq`, `S.ldAuto`.
- **Galactic grade**: `GRADE[4]` (16x) for pets and lucky droppers (`galacticOf`, `spaceBits` for the picture, a ring in 3D).
- Admin: "Floors past 4" and "Lucky dropper picker" (yourself), plus floors / give / take lucky droppers for other players.

## v3.7: admin permissions + animation speed
- **Permissions** (`PERMS` in `js/admin.js`): `give` = in-game stuff for yourself only, `giveOthers` = other players' game stuff, `bricksSelf` = only your own Bricks, `bricks` = anyone's Bricks, `control` = bring / freeze / launch / kick / message other players. Single hacks can be given on their own (saved as `p.f_{hack id}`, e.g. `p.f_speed`); `canFeat()` checks the group OR the single hack.
- **Controlling players**: commands whose `op` starts with `_` go to `adminCmds/{uid}`. Every game listens (`listenAdminCmds` in game-common) and runs them with `handleControl` in admin.js, using the game's `setPos` / `me`. They're ignored if older than 30 s. Nobody but the owner can control the owner (`database.rules.json`).
- **Animation speed**: `clip.speed` (0.01–20, saved only when it isn't 1). Emotes last `len / speed` real seconds and sample the clip at `t × speed`. Packs do the same for idle, walk and air.

## v3.5: updates on every page
- `js/rescue.js` (on every page) imports `js/updates.js` and calls `autoUpdates()`: a 📰 button (in the page's header, or bottom-left), the updates you missed (remembered in this browser), and the new-version watcher. The home page and games still use `initUpdates()` (which also saves what you've seen to your account).
- The new-version banner imports the NEW `updates.js` (`?t=...` skips the saved copy) to list what changed, with a "What's new" button for the full list.

## v3.3
- **Research tree** (`games/tycoon.html`): `RESEARCH` lists every node with its branch (`br`), spot on the board (`at: [column, row]`), what it needs first (`req`) and max level. Costs come from the row: `ROW_CASH` and `ROW_ORE` (deeper = more cash, rarer ore). The tree screen (`openTree` / `drawTree`) is a board you drag and zoom (transform: translate + scale). It only updates what changed, so a click can't get swallowed by a redraw. Old saves keep their research, and get the first node for free.
- **Rebirth shop**: `RSHOP` items have a `cat` (group). New: Token Printer, Savings Account, Rebirth Power, Momentum, Crank Legend, Born Lucky, Egg Coupons, Pet Bond, Miner's Instinct, Lab Grant, Overnight Boost.
- **Auto-sell**: `S.autoSell[petKind]`. Hatched pets of those kinds never go into storage; they're paid for with `payForPets` (same daily limit as selling).
- **Rocks**: every player's game makes its own rocks (nothing is shared, so nobody can take yours). They grow back in 5–9 s (faster with Fast Regrowth).
- **Admin → other players' game stuff**: a game lists what can be changed with `registerHacks({ remote: { id, title, ops } })`. The admin panel's Manage tab shows those controls for the player you found. The change is sent as a command to `adminCmds/{uid}`; the game picks it up with `onAdminCmd(handler)` (right away, or next time they play) and deletes it. Only the owner and admins with "Give stuff in games" can send them (`database.rules.json`).
- **Rescue** (`js/rescue.js`): a plain script on every page. If the page's code fails (a missing file, or old saved files mixed with new ones after an update), it shows a "Fix & reload" screen that downloads every file fresh and lists missing files.

## v3.2
- **3D gear** (`js/gear.js`, `js/gear-editor.js`): `avatar.gear` is a list like `["b:hikepack", "u:{uid}/{id}"]`. Built-in gear (`GEAR`) is made of simple shapes; each has a slot (back, shoulders, head, face, neck, waist, hands, feet). `buildAvatar` attaches gear to the right body part, so it moves with animations. `poseFirstPerson` hides gear near your eyes.
- **Uploads**: Blockbench `.bbmodel` (cubes, mesh elements, groups, textures) and `.obj` (+ `.mtl` colors + texture pictures) become a small JSON model saved in `gear/{uid}/{id}` (max 1 MB). The "Whole avatar" slot hides your body and sticks groups named head / arm / leg onto the real joints (arms and legs go to the side they're on).
- **Animation Editor**: snapping (snap points per second, or off; turns and moves can snap too). Every joint has 3 moves as well as 3 turns, and there's a "Whole body" joint that turns around the hips. Saved as `[turnX, turnY, turnZ, moveX, moveY, moveZ]`; `poseJoint` / `relaxPose` in `avatar3d.js` apply them in games. All the body parts now live in a `rig` group.
- **Spin Clash** (`games/spin.html`): top = ring + disc + tip. The bowl's slope pulls tops to the middle, grippy tips drift around, and crashes trade spin and knockback. Spin Finish 1 point, Ring Out / Burst 2. Parts unlock with Spin Coins.
- **Bricks spent in games**: `spendBricks()` (game-common → economy) pays the creator 70% (worm, `@worm`, for built-in games) and each owner 15%, in one write. `database.rules.json` checks the player's Bricks really went down by at least each payout. Built-in gamepasses use the same split.
- **Tycoon**: money is capped at 1e300 and the rebirth goal never goes past it, so it can't become Infinity. Numbers past "Dc" show like 1.23e40.
- **Update log**: home page section + 📰 button in every game's top bar. Missed updates now pop up in games too.

## Owner tools
- Admin panel → Settings → "Reset everyone's Bricks" (type RESET to confirm). Guests go to 0.
- Marketplace → Deals → "End every sale". Old sales were ended automatically the first time the owner opened the Marketplace.

## Good to know

- Passwords can't be reset (there's no real email). Tell players to remember them.
- The Firebase `apiKey` in `js/firebase.js` is meant to be public. The rules file is what protects your data.
- This is a hobby setup: because scores and Bricks are written by the browser, a determined player could edit their own numbers. Firebase Cloud Functions are the way to make that cheat-proof.
- Advanced-mode scripts run on each player's own computer (there is no game server), so every player runs their own copy of the scripts. CFrame rotation is turn-only (yaw), and collisions use boxes that ignore rotation.

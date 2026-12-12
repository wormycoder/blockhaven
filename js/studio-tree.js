// Advanced-mode game data: an explorer tree of instances, like a real engine's file tree.
// Node: { i: id, c: ClassName, n: Name, p: {properties}, a: {attributes}, s: script source, k: [children] }
import { PART_TYPES } from "./engine.js";

import { ROBLOX_MATERIAL } from "./media.js";
const MATERIAL_OF = Object.fromEntries(Object.entries(ROBLOX_MATERIAL).map(([k, v]) => [v, k]));   // "wood" -> "Wood"
export const uid = () => Math.random().toString(36).slice(2, 10);

export const SERVICES = ["Workspace", "Players", "Lighting", "ReplicatedStorage", "ServerScriptService", "ServerStorage", "StarterGui", "StarterPack", "StarterPlayer", "SoundService"];
export const BEHAVIORS = ["None", "Spawn", "Checkpoint", "Finish", "Kill", "Bounce", "Speed", "Moving", "Spinning", "Vanishing", "Coin", "Teleporter", "Conveyor", "Ladder", "MessagePad", "LowGravity"];
const BEHAVIOR_TYPE = { None: "normal", Spawn: "spawn", Checkpoint: "checkpoint", Finish: "finish", Kill: "kill", Bounce: "bounce", Speed: "speed", Moving: "move",
  Spinning: "spin", Vanishing: "fade", Coin: "coin", Teleporter: "teleport", Conveyor: "conveyor", Ladder: "ladder", MessagePad: "sign", LowGravity: "lowgrav" };
const TYPE_BEHAVIOR = Object.fromEntries(Object.entries(BEHAVIOR_TYPE).map(([k, v]) => [v, k]));
export const MATERIALS = ["Plastic", "SmoothPlastic", "Neon", "Glass", "Wood", "WoodPlanks", "Brick", "Cobblestone", "Concrete", "Slate", "Grass", "Sand", "Metal", "DiamondPlate", "Marble", "Ice", "Fabric", "Foil"];

// what you can insert, grouped for the menu
export const INSERTABLE = {
  Parts: ["Part", "SpawnLocation", "TrussPart", "WedgePart", "CornerWedgePart", "MeshPart", "Seat"],
  Containers: ["Model", "Folder", "Configuration"],
  Scripts: ["Script", "LocalScript", "ModuleScript"],
  GUI: ["ScreenGui", "BillboardGui", "Frame", "ScrollingFrame", "TextLabel", "TextButton", "TextBox", "ImageLabel", "ImageButton"],
  "GUI style & layout": ["UICorner", "UIStroke", "UIPadding", "UIListLayout", "UIGridLayout", "UIGradient", "UIScale", "UIAspectRatioConstraint"],
  "Remotes & events": ["RemoteEvent", "RemoteFunction", "BindableEvent", "BindableFunction"],
  "Sound & animation": ["Sound", "Animation"],
  Effects: ["PointLight", "SpotLight", "ParticleEmitter", "Fire", "Smoke", "Sparkles", "Decal", "Texture", "Highlight"],
  Physics: ["Attachment", "WeldConstraint", "Weld", "AlignPosition", "LinearVelocity", "VectorForce", "AngularVelocity", "BodyVelocity", "BodyPosition", "SpecialMesh"],
  Interaction: ["Tool", "ClickDetector", "ProximityPrompt", "Humanoid", "Team"],
  Values: ["IntValue", "NumberValue", "StringValue", "BoolValue", "ObjectValue", "Color3Value", "Vector3Value"],
  Other: ["Message", "Hint"],
};
export const PART_CLASSES = new Set(["Part", "SpawnLocation", "TrussPart", "WedgePart", "CornerWedgePart", "MeshPart", "Seat"]);
export const GUI_CLASSES = new Set([...INSERTABLE.GUI, ...INSERTABLE["GUI style & layout"], "UISizeConstraint", "UITextSizeConstraint"]);

// Properties shown in the Properties panel for each kind of object (name, editor type, default).
// Types: num, str, text (several lines), bool, color, v3, v2, udim2 ([scale, offset, scale, offset]), udim, enum:A|B,
// seq (two colours), range ([min, max]), ref:Class (another object in the game), sound, image, anim.
const E = (...xs) => "enum:" + xs.join("|");
const FACES = E("Front", "Back", "Top", "Bottom", "Left", "Right");
export const FONT_NAMES = ["SourceSans", "SourceSansBold", "SourceSansSemibold", "Gotham", "GothamMedium", "GothamBold", "GothamBlack", "Arial", "ArialBold", "Roboto", "RobotoMono", "Code",
  "FredokaOne", "Cartoon", "LuckiestGuy", "Bangers", "Creepster", "PermanentMarker", "IndieFlower", "Arcade", "SciFi", "Oswald", "Nunito", "Fantasy", "Antique", "Legacy"];
const ALIGN_X = E("Left", "Center", "Right"), ALIGN_Y = E("Top", "Center", "Bottom");
const GUI_OBJ = [["Size", "udim2", [0, 100, 0, 100]], ["Position", "udim2", [0, 0, 0, 0]], ["AnchorPoint", "v2", [0, 0]], ["BackgroundColor3", "color", "#ffffff"],
  ["BackgroundTransparency", "num", 0], ["BorderSizePixel", "num", 0], ["BorderColor3", "color", "#1b2a35"], ["Rotation", "num", 0], ["ZIndex", "num", 1], ["LayoutOrder", "num", 0],
  ["Visible", "bool", true], ["ClipsDescendants", "bool", false], ["Active", "bool", false], ["AutomaticSize", E("None", "X", "Y", "XY"), "None"]];
const TEXT = [["Text", "text", ""], ["TextColor3", "color", "#000000"], ["TextSize", "num", 14], ["TextScaled", "bool", false], ["TextWrapped", "bool", false],
  ["Font", "enum:" + FONT_NAMES.join("|"), "SourceSans"], ["TextXAlignment", ALIGN_X, "Center"], ["TextYAlignment", ALIGN_Y, "Center"], ["TextTransparency", "num", 0],
  ["TextStrokeTransparency", "num", 1], ["TextStrokeColor3", "color", "#000000"], ["RichText", "bool", false]];
const IMAGE = [["Image", "image", ""], ["ImageColor3", "color", "#ffffff"], ["ImageTransparency", "num", 0], ["ScaleType", E("Stretch", "Fit", "Crop", "Tile"), "Stretch"]];
const LIGHT = [["Color", "color", "#ffffff"], ["Brightness", "num", 1], ["Range", "num", 8], ["Enabled", "bool", true]];
const DECAL = [["Texture", "image", ""], ["Face", FACES, "Front"], ["Transparency", "num", 0], ["Color3", "color", "#ffffff"]];
const SORT = ["SortOrder", E("LayoutOrder", "Name"), "LayoutOrder"];
export const CLASS_PROPS = {
  ScreenGui: [["Enabled", "bool", true], ["DisplayOrder", "num", 0], ["ResetOnSpawn", "bool", true]],
  BillboardGui: [["Enabled", "bool", true], ["Size", "udim2", [0, 200, 0, 50]], ["StudsOffset", "v3", [0, 2, 0]], ["AlwaysOnTop", "bool", false], ["MaxDistance", "num", 100], ["Adornee", "ref:BasePart", null]],
  Frame: GUI_OBJ,
  ScrollingFrame: [["CanvasSize", "udim2", [0, 0, 2, 0]], ["ScrollBarThickness", "num", 12], ["ScrollingDirection", E("XY", "X", "Y"), "XY"], ["AutomaticCanvasSize", E("None", "X", "Y", "XY"), "None"], ...GUI_OBJ],
  TextLabel: [...TEXT, ...GUI_OBJ],
  TextButton: [...TEXT, ["AutoButtonColor", "bool", true], ...GUI_OBJ],
  TextBox: [...TEXT, ["PlaceholderText", "str", ""], ["ClearTextOnFocus", "bool", true], ["MultiLine", "bool", false], ...GUI_OBJ],
  ImageLabel: [...IMAGE, ...GUI_OBJ],
  ImageButton: [...IMAGE, ["AutoButtonColor", "bool", true], ...GUI_OBJ],
  UICorner: [["CornerRadius", "udim", [0, 8]]],
  UIStroke: [["Color", "color", "#000000"], ["Thickness", "num", 1], ["Transparency", "num", 0], ["ApplyStrokeMode", E("Contextual", "Border"), "Contextual"]],
  UIPadding: [["PaddingTop", "udim", [0, 0]], ["PaddingBottom", "udim", [0, 0]], ["PaddingLeft", "udim", [0, 0]], ["PaddingRight", "udim", [0, 0]]],
  UIListLayout: [["FillDirection", E("Vertical", "Horizontal"), "Vertical"], ["Padding", "udim", [0, 0]], ["HorizontalAlignment", ALIGN_X, "Left"], ["VerticalAlignment", ALIGN_Y, "Top"], SORT, ["Wraps", "bool", false]],
  UIGridLayout: [["CellSize", "udim2", [0, 100, 0, 100]], ["CellPadding", "udim2", [0, 5, 0, 5]], ["FillDirection", E("Horizontal", "Vertical"), "Horizontal"], ["HorizontalAlignment", ALIGN_X, "Left"],
    ["VerticalAlignment", ALIGN_Y, "Top"], SORT, ["FillDirectionMaxCells", "num", 0]],
  UIGradient: [["Color", "seq", ["#ffffff", "#000000"]], ["Rotation", "num", 0]],
  UIScale: [["Scale", "num", 1]],
  UIAspectRatioConstraint: [["AspectRatio", "num", 1]],
  Sound: [["SoundId", "sound", "blockhaven://coin"], ["Volume", "num", 0.5], ["Looped", "bool", false], ["Playing", "bool", false], ["PlaybackSpeed", "num", 1]],
  Animation: [["AnimationId", "anim", "blockhaven://wave"]],
  PointLight: LIGHT,
  SpotLight: [...LIGHT, ["Angle", "num", 90], ["Face", FACES, "Front"]],
  ParticleEmitter: [["Rate", "num", 20], ["Lifetime", "range", [1, 2]], ["Speed", "range", [5, 5]], ["SpreadAngle", "v2", [0, 0]], ["Color", "seq", ["#ffffff", "#ffffff"]], ["Size", "num", 1],
    ["Transparency", "num", 0], ["Acceleration", "v3", [0, 0, 0]], ["LightEmission", "num", 0], ["EmissionDirection", FACES, "Top"], ["Enabled", "bool", true]],
  Fire: [["Color", "color", "#ec8b46"], ["SecondaryColor", "color", "#8b5037"], ["Heat", "num", 9], ["Size", "num", 5], ["Enabled", "bool", true]],
  Smoke: [["Color", "color", "#ffffff"], ["Opacity", "num", 0.5], ["RiseVelocity", "num", 1], ["Size", "num", 1], ["Enabled", "bool", true]],
  Sparkles: [["SparkleColor", "color", "#9019ff"], ["Enabled", "bool", true]],
  Decal: DECAL,
  Texture: [...DECAL, ["StudsPerTileU", "num", 2], ["StudsPerTileV", "num", 2]],
  Highlight: [["FillColor", "color", "#ff0000"], ["FillTransparency", "num", 0.5], ["OutlineColor", "color", "#ffffff"], ["OutlineTransparency", "num", 0], ["DepthMode", E("AlwaysOnTop", "Occluded"), "AlwaysOnTop"], ["Enabled", "bool", true], ["Adornee", "ref:any", null]],
  Attachment: [["Position", "v3", [0, 0, 0]], ["Orientation", "v3", [0, 0, 0]]],
  WeldConstraint: [["Part0", "ref:BasePart", null], ["Part1", "ref:BasePart", null], ["Enabled", "bool", true]],
  Weld: [["Part0", "ref:BasePart", null], ["Part1", "ref:BasePart", null]],
  AlignPosition: [["Attachment0", "ref:Attachment", null], ["Attachment1", "ref:Attachment", null], ["Mode", E("TwoAttachment", "OneAttachment"), "TwoAttachment"], ["Position", "v3", [0, 0, 0]],
    ["MaxForce", "num", 10000], ["Responsiveness", "num", 10], ["RigidityEnabled", "bool", false]],
  LinearVelocity: [["Attachment0", "ref:Attachment", null], ["VectorVelocity", "v3", [0, 0, 0]], ["MaxForce", "num", 1000], ["RelativeTo", E("World", "Attachment0"), "World"]],
  VectorForce: [["Attachment0", "ref:Attachment", null], ["Force", "v3", [0, 0, 0]], ["RelativeTo", E("Attachment0", "World"), "Attachment0"]],
  AngularVelocity: [["Attachment0", "ref:Attachment", null], ["AngularVelocity", "v3", [0, 0, 0]], ["RelativeTo", E("World", "Attachment0"), "World"]],
  BodyVelocity: [["Velocity", "v3", [0, 2, 0]], ["MaxForce", "v3", [4000, 4000, 4000]]],
  BodyPosition: [["Position", "v3", [0, 50, 0]], ["MaxForce", "v3", [4000, 4000, 4000]], ["P", "num", 10000]],
  SpecialMesh: [["MeshType", E("Brick", "Sphere", "Cylinder", "Wedge"), "Sphere"]],
  Tool: [["ToolTip", "str", ""], ["Enabled", "bool", true], ["RequiresHandle", "bool", true], ["ManualActivationOnly", "bool", false]],
  ClickDetector: [["MaxActivationDistance", "num", 32]],
  ProximityPrompt: [["ActionText", "str", "Interact"], ["ObjectText", "str", ""], ["KeyboardKeyCode", E("E", "F", "Q", "R", "G", "T", "X", "Z", "C", "V"), "E"], ["HoldDuration", "num", 0],
    ["MaxActivationDistance", "num", 10], ["Enabled", "bool", true]],
  Humanoid: [["Health", "num", 100], ["MaxHealth", "num", 100], ["WalkSpeed", "num", 16], ["JumpPower", "num", 50]],
  Team: [["AutoAssignable", "bool", true]],
};
// one line about what each kind of object is for
export const CLASS_HELP = {
  ScreenGui: "Put GUI objects (Frame, TextLabel, TextButton...) inside. ScreenGuis in StarterGui are copied to each player's PlayerGui.",
  BillboardGui: "A GUI that floats above its parent part (or its Adornee). Size scale is in studs.",
  Frame: "A box. Size and Position use {scale, offset}: scale is a fraction of the parent, offset is pixels.",
  ScrollingFrame: "A box you can scroll. CanvasSize is how big the inside is.",
  TextLabel: "Shows text.", TextButton: "A button. Scripts listen with button.MouseButton1Click:Connect(...).", TextBox: "Players type in it. Read box.Text after FocusLost.",
  ImageLabel: "Shows a picture: an https:// link or asset://Name (upload it in Assets).", ImageButton: "A clickable picture.",
  UICorner: "Rounds its parent's corners.", UIStroke: "Outlines its parent (or its text).", UIPadding: "Adds space inside its parent.", UIListLayout: "Lines up its siblings in a row or column.",
  UIGridLayout: "Lines up its siblings in a grid.", UIGradient: "Colour fade on its parent.", UIScale: "Scales its parent.", UIAspectRatioConstraint: "Keeps its parent's width/height ratio.",
  RemoteEvent: "Send messages between Scripts and LocalScripts: FireServer / OnServerEvent, FireClient / OnClientEvent.", RemoteFunction: "Like a RemoteEvent that returns an answer (InvokeServer / OnServerInvoke).",
  BindableEvent: "Send messages between scripts on the same side: Fire / Event.", BindableFunction: "Call a function in another script: Invoke / OnInvoke.",
  Sound: "SoundId: a built-in sound (blockhaven://...), an uploaded one (asset://Name) or an https:// .mp3 link. Inside a part it gets quieter with distance.",
  Animation: "Load it on a Humanoid (humanoid:LoadAnimation(anim)) and :Play() it. Use a built-in one: blockhaven://wave, dance...",
  PointLight: "Lights up the area around its parent part.", SpotLight: "Shines one way from its parent part.", ParticleEmitter: "Shoots particles from its parent part.",
  Fire: "Flames on its parent part.", Smoke: "Smoke from its parent part.", Sparkles: "Sparkles around its parent part.", Decal: "A picture on one face of its parent part.", Texture: "A repeating picture on one face of its parent part.",
  Highlight: "Outlines its parent (a part or model).", Attachment: "A point on a part, used by physics constraints.", WeldConstraint: "Glues Part1 to Part0 so they move together.",
  Weld: "Glues Part1 to Part0 (with C0/C1 offsets from scripts).", AlignPosition: "Pulls Attachment0's part to Attachment1 (or to Position).", LinearVelocity: "Keeps its part moving at a speed.",
  VectorForce: "Pushes its part with a force.", AngularVelocity: "Spins its part.", BodyVelocity: "Keeps its parent part moving at Velocity (older style).", BodyPosition: "Pulls its parent part to Position (older style).",
  SpecialMesh: "Changes its parent part's shape (Sphere, Cylinder, Wedge).", Tool: "Put a part named Handle inside, then put the Tool in StarterPack. Players hold it and click to use it.",
  ClickDetector: "Lets players click its parent part: clickDetector.MouseClick:Connect(function(player) ... end).", ProximityPrompt: "Shows 'Press E' when players are close to its parent part. Listen to .Triggered.",
  Humanoid: "Makes a Model a character (an NPC). Scripts can call humanoid:MoveTo(position).", Team: "A team. Put it in Teams.",
};
export const SCRIPT_CLASSES = new Set(["Script", "LocalScript", "ModuleScript"]);
export const VALUE_CLASSES = new Set(INSERTABLE.Values);
export const CLASS_ICON = {
  Workspace: "🌍", Players: "👥", Lighting: "💡", ReplicatedStorage: "📦", ServerScriptService: "⚙️", ServerStorage: "🗄️", StarterGui: "🖼️",
  StarterPlayer: "🧍", StarterPlayerScripts: "📜", StarterCharacterScripts: "📜", Part: "🧱", SpawnLocation: "🏁", TrussPart: "🪜", WedgePart: "🔺",
  Model: "🧩", Folder: "📁", Configuration: "🔧", Script: "📄", LocalScript: "📃", ModuleScript: "📘", Message: "💬", Hint: "💬",
  StarterPack: "🎒", SoundService: "🔊", CornerWedgePart: "🔻", MeshPart: "🗿", Seat: "🪑",
  ScreenGui: "🖥️", BillboardGui: "🪧", Frame: "⬜", ScrollingFrame: "📜", TextLabel: "🔤", TextButton: "🔘", TextBox: "⌨️", ImageLabel: "🖼️", ImageButton: "🖲️",
  UICorner: "◜", UIStroke: "▭", UIPadding: "⬚", UIListLayout: "☰", UIGridLayout: "▦", UIGradient: "🌈", UIScale: "⤢", UIAspectRatioConstraint: "📐",
  RemoteEvent: "📡", RemoteFunction: "📞", BindableEvent: "🔔", BindableFunction: "☎️", Sound: "🔊", Animation: "💃",
  PointLight: "💡", SpotLight: "🔦", ParticleEmitter: "✨", Fire: "🔥", Smoke: "💨", Sparkles: "🌟", Decal: "🏷️", Texture: "🧱", Highlight: "🔆",
  Attachment: "📍", WeldConstraint: "🔗", Weld: "🔗", AlignPosition: "🧲", LinearVelocity: "➡️", VectorForce: "💪", AngularVelocity: "🔄", BodyVelocity: "➡️", BodyPosition: "🧲",
  SpecialMesh: "🔵", Tool: "🗡️", ClickDetector: "👆", ProximityPrompt: "🅴", Humanoid: "🧍", Team: "🚩",
};
export const iconFor = c => CLASS_ICON[c] || (VALUE_CLASSES.has(c) ? "🔢" : "▫️");

const SAMPLE_SCRIPT = `-- Scripts in ServerScriptService run when the game starts.
-- This one gives every player a "Coins" counter on the leaderboard.
local Players = game:GetService("Players")

Players.PlayerAdded:Connect(function(player)
	local leaderstats = Instance.new("Folder")
	leaderstats.Name = "leaderstats"
	leaderstats.Parent = player

	local coins = Instance.new("IntValue")
	coins.Name = "Coins"
	coins.Value = 0
	coins.Parent = leaderstats
end)

print("Hello from your first script!")
`;

export function newPart(name = "Part", props = {}) {
  return { i: uid(), c: "Part", n: name, p: { Position: [0, 0.5, 0], Size: [4, 1, 2], Color: "#a3a8b3", Transparency: 0, Anchored: true, CanCollide: true, Material: "Plastic", Orientation: [0, 0, 0], Behavior: "None", ...props } };
}
function services(workspaceKids = [], sssKids = [], extra = {}) {
  return {
    c: "DataModel", i: "root", n: "Game", k: SERVICES.map(c => {
      const n = { i: uid(), c, n: c, k: [] };
      if (c === "Workspace") { n.k = workspaceKids; n.p = { Gravity: 196.2 }; }
      if (c === "ServerScriptService") n.k = sssKids;
      if (c === "Lighting") n.p = { ClockTime: 14 };
      if (c === "StarterPlayer") n.k = [{ i: uid(), c: "StarterPlayerScripts", n: "StarterPlayerScripts", k: [] }, { i: uid(), c: "StarterCharacterScripts", n: "StarterCharacterScripts", k: [] }];
      if (extra[c]) n.k.push(...extra[c]);
      return n;
    }),
  };
}

export const TEMPLATES = {
  baseplate: {
    label: "Baseplate", desc: "Empty world with a starter script",
    make: () => services(
      [newPart("Baseplate", { Position: [0, -0.5, 0], Size: [120, 1, 120], Color: "#5fb85f" }),
        { ...newPart("SpawnLocation", { Position: [0, 0.25, 0], Size: [6, 0.5, 6], Color: "#9ca3af", Behavior: "Spawn" }), c: "SpawnLocation" }],
      [{ i: uid(), c: "Script", n: "Leaderboard", s: SAMPLE_SCRIPT }]),
  },
  coins: {
    label: "Coin Collector", desc: "Scripted coins, a leaderboard and a timer",
    make: () => services(
      [newPart("Baseplate", { Position: [0, -0.5, 0], Size: [120, 1, 120], Color: "#86efac" }),
        { ...newPart("SpawnLocation", { Position: [0, 0.25, 0], Size: [6, 0.5, 6], Behavior: "Spawn" }), c: "SpawnLocation" },
        { i: uid(), c: "Folder", n: "Coins", k: [] }],
      [{ i: uid(), c: "Script", n: "CoinGame", s: `local Players = game:GetService("Players")
local TweenService = game:GetService("TweenService")
local coinsFolder = workspace:WaitForChild("Coins")

-- leaderboard
Players.PlayerAdded:Connect(function(player)
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	stats.Parent = player
	local coins = Instance.new("IntValue")
	coins.Name = "Coins"
	coins.Parent = stats
end)

-- make a coin somewhere random
local function spawnCoin()
	local coin = Instance.new("Part")
	coin.Name = "Coin"
	coin.Size = Vector3.new(1.5, 1.5, 0.4)
	coin.Color = Color3.fromRGB(255, 205, 40)
	coin.Material = Enum.Material.Neon
	coin.CanCollide = false
	coin.Position = Vector3.new(math.random(-40, 40), 1.5, math.random(-40, 40))
	coin.Parent = coinsFolder

	-- bob up and down forever
	local info = TweenInfo.new(0.8, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true)
	TweenService:Create(coin, info, { Position = coin.Position + Vector3.new(0, 1, 0) }):Play()

	coin.Touched:Connect(function(hit)
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if player and coin.Parent then
			coin:Destroy()
			player.leaderstats.Coins.Value += 1
			spawnCoin()
		end
	end)
end

for i = 1, 12 do
	spawnCoin()
end

-- a hint that counts down
local hint = Instance.new("Hint")
hint.Parent = workspace
for t = 60, 1, -1 do
	hint.Text = \`Grab as many coins as you can! {t}s left\`
	task.wait(1)
end
hint.Text = "Time's up!"
` }]),
  },
  obby: {
    label: "Scripted Obby", desc: "Kill bricks, a disappearing bridge and day/night, all in Lua",
    make: () => services(
      [{ ...newPart("SpawnLocation", { Position: [0, 0.5, 0], Size: [8, 1, 8], Behavior: "Spawn" }), c: "SpawnLocation" },
        { i: uid(), c: "Model", n: "Obby", k: [
          newPart("Step1", { Position: [0, 0.5, 9], Size: [4, 1, 4], Color: "#60a5fa" }),
          newPart("Step2", { Position: [0, 1.5, 15], Size: [4, 1, 4], Color: "#a78bfa" }),
          newPart("KillBrick", { Position: [0, 1.6, 21], Size: [6, 0.2, 4], Color: "#ff3d1a", Material: "Neon" }),
          newPart("Step3", { Position: [0, 1.5, 21], Size: [6, 1, 4], Color: "#f472b6" }),
          { i: uid(), c: "Folder", n: "Bridge", k: [0, 1, 2, 3, 4].map(i => newPart("Plank" + (i + 1), { Position: [0, 1.5, 26 + i * 3], Size: [3, 0.5, 2.6], Color: "#d6a76b", Material: "Wood" })) },
          newPart("Finish", { Position: [0, 1.5, 44], Size: [8, 1, 8], Color: "#ffc83d", Behavior: "Finish" }),
        ] },
        newPart("Lava", { Position: [0, -2, 25], Size: [80, 1, 80], Color: "#ff5014", Material: "Neon", Behavior: "Kill" })],
      [{ i: uid(), c: "Script", n: "ObbyScripts", s: `-- Any part named "KillBrick" resets the player who touches it
local obby = workspace:WaitForChild("Obby")

for _, part in ipairs(obby:GetDescendants()) do
	if part:IsA("BasePart") and part.Name == "KillBrick" then
		part.Touched:Connect(function(hit)
			local humanoid = hit.Parent:FindFirstChild("Humanoid")
			if humanoid then
				humanoid.Health = 0
			end
		end)
	end
end

-- planks fall away one second after you step on them, then come back
for _, plank in ipairs(obby.Bridge:GetChildren()) do
	local busy = false
	plank.Touched:Connect(function()
		if busy then return end
		busy = true
		task.wait(1)
		plank.Transparency = 0.8
		plank.CanCollide = false
		task.wait(3)
		plank.Transparency = 0
		plank.CanCollide = true
		busy = false
	end)
end

-- slow day/night cycle
local Lighting = game:GetService("Lighting")
while true do
	Lighting.ClockTime += 0.05
	task.wait(0.1)
end
` }]),
  },
};

/** Convert a Beginner game (flat list of parts) into an Advanced tree. */
/** One Beginner-style part ({ t, x, y, z, w, h, d, c, ... }) as an Advanced-mode part node. */
export function partToNode(p, name) {
  const beh = TYPE_BEHAVIOR[p.t] || "None";
  const node = newPart(name || (beh === "None" ? "Part" : beh), {
    Position: [p.x, p.y, p.z], Size: [p.w, p.h, p.d], Color: p.c || PART_TYPES[p.t]?.color || "#a3a8b3",
    Transparency: p.tr || 0, CanCollide: !p.nc, Material: p.neon ? "Neon" : p.glass ? "Glass" : MATERIAL_OF[p.mat] || "Plastic",
    Orientation: [p.rx || 0, p.ry || 0, p.rz || 0], Behavior: beh,
  });
  if (p.t === "spawn") node.c = "SpawnLocation";
  if (p.shape === "wedge") node.c = "WedgePart";
  if (p.shape === "cornerwedge") node.c = "CornerWedgePart";
  if (p.shape === "ball") node.p.Shape = "Ball";
  if (p.shape === "cylinder") node.p.Shape = "Cylinder";
  if (p.model) { node.c = "MeshPart"; node.p.MeshId = p.model; }
  if (p.tex) node.p.TextureID = p.tex;
  const a = {};
  if (p.pw != null) a.BouncePower = p.pw;
  if (p.spd != null) a.Speed = p.spd;
  if (p.ax) a.Axis = p.ax;
  if (p.dist != null) a.Distance = p.dist;
  if (p.ch != null) a.Channel = p.ch;
  if (p.dir) a.Direction = p.dir;
  if (p.txt) a.Text = p.txt;
  if (Object.keys(a).length) node.a = a;
  return node;
}
export function partsToTree(parts, settings) {
  const counts = {}, groups = new Map(), kids = [];
  for (const p of parts) {
    const beh = TYPE_BEHAVIOR[p.t] || "None";
    counts[beh] = (counts[beh] || 0) + 1;
    const node = partToNode(p, beh === "None" ? "Part" + counts[beh] : beh + counts[beh]);
    if (!p.g) { kids.push(node); continue; }
    // parts grouped in Beginner mode (Toolbox models) become a Model
    if (!groups.has(p.g)) { const m = { i: uid(), c: "Model", n: p.g.split("#")[0].replace(/[^A-Za-z0-9_]/g, "") || "Model", k: [] }; groups.set(p.g, m); kids.push(m); }
    groups.get(p.g).k.push(node);
  }
  const tree = services(kids, [{ i: uid(), c: "Script", n: "Script", s: "-- Your game was converted from Beginner mode.\n-- Write Lua here to add your own rules!\nprint(\"Game started\")\n" }]);
  if (settings?.light === "night") tree.k.find(s => s.c === "Lighting").p.ClockTime = 22;
  if (settings?.light === "sunset") tree.k.find(s => s.c === "Lighting").p.ClockTime = 18.2;
  return tree;
}

/** Engine part for a tree node (used to draw the Studio viewport). */
const SHAPE_OF = { Ball: "ball", Cylinder: "cylinder", Wedge: "wedge", CornerWedge: "cornerwedge" };
const MESH_SHAPE = { Sphere: "ball", Cylinder: "cylinder", Wedge: "wedge" };
export function shapeOfNode(node) {
  if (node.c === "WedgePart") return "wedge";
  if (node.c === "CornerWedgePart") return "cornerwedge";
  const mesh = (node.k || []).find(k => k.c === "SpecialMesh");
  if (mesh) return MESH_SHAPE[mesh.p?.MeshType || "Sphere"];
  return SHAPE_OF[node.p?.Shape];
}
export function nodeToPart(node) {
  const p = node.p || {}, a = node.a || {};
  const o = p.Orientation || [0, 0, 0];
  const pos = p.Position || [0, 0, 0], size = p.Size || [4, 1, 2];
  const mat = p.Material || "Plastic";
  const beh = node.c === "SpawnLocation" && (!p.Behavior || p.Behavior === "None") ? "Spawn" : node.c === "TrussPart" && (!p.Behavior || p.Behavior === "None") ? "Ladder" : p.Behavior || "None";
  return {
    id: node.i, t: BEHAVIOR_TYPE[beh] || "normal", x: pos[0], y: pos[1], z: pos[2], w: size[0], h: size[1], d: size[2],
    c: p.Color || "#a3a8b3", tr: p.Transparency || 0, nc: p.CanCollide === false || undefined,
    neon: mat === "Neon" || undefined, glass: mat === "Glass" || undefined, rx: +o[0] || 0, ry: +o[1] || 0, rz: +o[2] || 0, shape: shapeOfNode(node),
    mat: ROBLOX_MATERIAL[mat], model: node.c === "MeshPart" && p.MeshId ? p.MeshId : undefined, tex: p.TextureID || undefined,
    pw: a.BouncePower, spd: a.Speed, ax: a.Axis, dist: a.Distance, ch: a.Channel, dir: a.Direction, txt: a.Text,
  };
}

/** Every part node inside the Workspace (for drawing). */
export function workspaceParts(tree) {
  const ws = tree.k.find(s => s.c === "Workspace");
  const out = [];
  const walk = n => { for (const c of n.k || []) { if (PART_CLASSES.has(c.c)) out.push(c); walk(c); } };
  if (ws) walk(ws);
  return out;
}

export function findNode(tree, id, parent = null) {
  if (tree.i === id) return { node: tree, parent };
  for (const c of tree.k || []) { const r = findNode(c, id, tree); if (r) return r; }
  return null;
}
export function cloneNode(n) {
  return { ...JSON.parse(JSON.stringify(n)), i: uid(), k: (n.k || []).map(cloneNode) };
}
export function cleanTree(t) {
  // make sure every service exists and every node has an id
  if (!t || typeof t !== "object") return services();
  const fix = n => { n.i = n.i || uid(); if (n.k && !Array.isArray(n.k)) n.k = Object.values(n.k); n.k = n.k || []; n.k.forEach(fix); return n; };
  fix(t);
  for (const c of SERVICES) if (!t.k.find(s => s.c === c)) t.k.push({ i: uid(), c, n: c, k: [] });
  return t;
}
export const hasFinishNode = tree => workspaceParts(tree).some(n => (n.p?.Behavior) === "Finish");

// ---------------------------------------------------------------- one game, both modes
// A game keeps BOTH a Beginner list of parts ("parts") and an Advanced tree ("tree"). Its "mode" says which one
// was edited last, so it's the up-to-date one. Switching modes converts the up-to-date one into the other:

/** Advanced → Beginner: every part in the Workspace as a Beginner part. Each keeps its node id (p.id), so the
 *  changes can be merged back later. Parts inside a Model become a Beginner group ("Name#modelId"). */
export function treeToParts(tree) {
  const ws = (tree.k || []).find(s => s.c === "Workspace"), out = [];
  const walk = (n, model) => {
    for (const c of n.k || []) {
      if (PART_CLASSES.has(c.c)) {
        const p = nodeToPart(c);
        if (model) p.g = `${(model.n || "Model").replace(/#/g, "")}#${model.i}`;
        out.push(JSON.parse(JSON.stringify(p)));   // (drops the undefined values: the database won't store them)
        walk(c, model);
      } else walk(c, c.c === "Model" ? c : model);
    }
  };
  if (ws) walk(ws, null);
  return out;
}

/** Beginner → Advanced: put the Beginner parts back into the tree, matched by id.
 *  Changed parts are updated (only the things Beginner can change), new ones are added, deleted ones are removed.
 *  Everything Beginner can't see (scripts, GUIs, lighting, values, a part's children) is kept as it was. */
export function mergeParts(tree, parts) {
  tree = cleanTree(JSON.parse(JSON.stringify(tree)));
  const ws = tree.k.find(s => s.c === "Workspace");
  const nodes = new Map(), parentOf = new Map();
  const walk = n => { for (const c of n.k || []) { if (PART_CLASSES.has(c.c)) { nodes.set(c.i, c); parentOf.set(c.i, n); } walk(c); } };
  walk(ws);
  const used = new Set(), groups = new Map(), counts = {};
  for (const p of parts) {
    const old = p.id != null && !used.has(p.id) ? nodes.get(p.id) : null;   // (a duplicated part copies its id: the copy counts as new)
    const fresh = partToNode(p, old?.n);
    if (old) {
      used.add(p.id);
      old.p = { ...old.p, ...fresh.p };
      if (!fresh.p.Shape) delete old.p.Shape;
      if (!fresh.p.MeshId && old.c === "MeshPart" && !p.model) delete old.p.MeshId;
      // the class only changes when Beginner changed what kind of part it is (Spawn, wedge, mesh...)
      const plain = c => c === "Part" || c === "SpawnLocation" || c === "WedgePart" || c === "CornerWedgePart";
      if (fresh.c !== "Part" || plain(old.c)) old.c = fresh.c;
      if (fresh.a) old.a = { ...(old.a || {}), ...fresh.a };
      continue;
    }
    const beh = fresh.p.Behavior || "None", base = beh === "None" ? "Part" : beh;
    counts[base] = (counts[base] || 0) + 1;
    fresh.n = base + counts[base];
    let into = ws;
    if (p.g) {   // a grouped part goes into its Model (made if it isn't there yet)
      const mid = p.g.split("#")[1], m = mid && findNode(tree, mid)?.node;
      if (m && m.c === "Model") into = m;
      else {
        if (!groups.has(p.g)) { const g = { i: uid(), c: "Model", n: p.g.split("#")[0].replace(/[^A-Za-z0-9_]/g, "") || "Model", k: [] }; groups.set(p.g, g); ws.k.push(g); }
        into = groups.get(p.g);
      }
    }
    into.k.push(fresh);
  }
  for (const [id, n] of nodes) if (!used.has(id)) { const par = parentOf.get(id); par.k = par.k.filter(c => c !== n); }   // deleted in Beginner
  return tree;
}

// Second half of the Lua object model (it runs right after luau-prelude.js, in the same Lua chunk, so it can use
// everything defined there: D, class, newInstance, v3, cf, signalOf...). It fills in the Ex hooks that the first half calls.
// Here: GUIs, sounds, animations, remotes, camera & mouse, terrain, welds, physics movers, tools, click detectors,
// proximity prompts, lights, particles and other effects, and a few more services.
// Each feature is wrapped in "do ... end" so its local variables don't pile up (Lua allows 200 per function).
export const LUA_PRELUDE_MORE = String.raw`
----------------------------------------------------------------- shared state
local reg = { fx = {}, joint = {}, mover = {}, click = {}, prompt = {}, npc = {}, bb = {}, sound = {} }
for k in pairs(reg) do setmetatable(reg[k], { __mode = "k" }) end
local playerGui, backpack, camera_, terrain, mouseObj
local cam = { pos = v3(0, 10, 20), m = { 1, 0, 0, 0, 1, 0, 0, 0, 1 }, fov = 70, vw = 800, vh = 600 }
local ms = { x = 0, y = 0, dx = 0, dy = 0 }
local frameNo = 0
local createdHooks = {}   -- class name -> function(inst, d) run when one is made
local changedHooks = {}   -- class name -> function(inst, d, prop) run when a property changes
local function hookFor(t, cls) while cls do local f = t[cls.name] if f then return f end cls = cls.parent end end
local function alive(inst) local d = D[inst] return d and not d.destroyed end
local function hostedPartOf(inst) -- the shown part an effect / mover belongs to (its parent, or its attachment's parent)
  local p = inst and D[inst] and D[inst].parent
  if p and D[p].class.name == "Attachment" then p = D[p].parent end
  if p and isA(D[p].class, "BasePart") and D[p].hosted then return p end
  return nil
end
local function camCF()
  local d = camera_ and D[camera_]
  if d and d.scripted and d.cf then return d.cf end
  return cfm(cam.pos.X, cam.pos.Y, cam.pos.Z, cam.m)
end
Ex.mousePos = function() return v3(ms.x, ms.y, 0) end
Ex.setMouse = function(x, y) if x ~= ms.x or y ~= ms.y then ms.x = x ms.y = y frameNo = frameNo + 0.5 end end

----------------------------------------------------------------- GUIs
local guiSync, guiForward
do
  local function U(xs, xo, ys, yo) return u2(xs, xo, ys, yo) end
  local function isGui(cls) return isA(cls, "GuiBase2d") or isA(cls, "UIComponent") end
  -- property value -> something JavaScript understands
  local function genc(v)
    local t = typeof(v)
    if v == nil then return false end
    if t == "UDim2" then return { v.X.Scale, v.X.Offset, v.Y.Scale, v.Y.Offset } end
    if t == "UDim" then return { v.Scale, v.Offset } end
    if t == "Vector2" then return { v.X, v.Y } end
    if t == "Vector3" then return { v.X, v.Y, v.Z } end
    if t == "Color3" then return "#" .. v:ToHex() end
    if t == "EnumItem" then return v.Name end
    if t == "ColorSequence" then local o = {} for i, k in ipairs(v.Keypoints) do o[i] = { k.Time, "#" .. k.Value:ToHex() } end return o end
    if t == "NumberSequence" then local o = {} for i, k in ipairs(v.Keypoints) do o[i] = { k.Time, k.Value } end return o end
    if t == "Font" then return { v.Family, v.Weight and v.Weight.Name or "Regular", v.Style and v.Style.Name or "Normal" } end
    if t == "Instance" then return D[v] and D[v].id or 0 end
    if t == "number" then if v ~= v then return 0 end return v end
    if t == "string" or t == "boolean" then return v end
    return false
  end
  local propNames = {}
  local function namesOf(cls)
    if propNames[cls.name] then return propNames[cls.name] end
    local out, c = {}, cls
    while c do for k in pairs(c.props) do out[#out + 1] = k end c = c.parent end
    propNames[cls.name] = out
    return out
  end
  -- what a BillboardGui floats above: a part id, -1 for your head, -2 for your body, 0 for nothing
  local function bbAdornee(inst)
    local d = D[inst]
    local a = d.props.Adornee or d.parent
    if not a or not D[a] then return 0 end
    local ad = D[a]
    if a == character or a == humanoid then return -1 end
    if ad.char then return ad.props.Name == "Head" and -1 or -2 end
    if isA(ad.class, "Model") then a = ad.props.PrimaryPart or a:FindFirstChildWhichIsA("BasePart", true) if not a then return 0 end ad = D[a] end
    if ad.class.name == "Attachment" and ad.parent then a = ad.parent ad = D[a] end
    if isA(ad.class, "BasePart") and ad.hosted then return ad.id end
    return 0
  end
  local function props(inst)
    local d = D[inst]
    local out = {}
    for _, k in ipairs(namesOf(d.class)) do out[k] = genc(d.props[k]) end
    out.Name = d.props.Name
    if d.listen then out._listen = true end
    if d.class.name == "BillboardGui" then out._adornee = bbAdornee(inst) d.lastAdornee = out._adornee end
    return out
  end
  local function live(inst)
    if not playerGui then return false end
    local p, sawBB = inst, false
    while p do
      local pd = D[p]
      if p == playerGui then return true end
      if pd.class.name == "BillboardGui" then sawBB = true end
      if p == workspace_ then return sawBB end
      p = pd.parent
    end
    return false
  end
  local function parentId(inst)
    local p = D[inst].parent
    while p do
      if p == playerGui then return 0 end
      if D[p].gui then return D[p].id end
      p = D[p].parent
    end
    return 0
  end
  local function unhost(inst)
    local d = D[inst]
    if d.gui then d.gui = false H.guiRemove(d.id) end
    local function clear(x) for _, c in ipairs(D[x].children) do D[c].gui = false clear(c) end end
    clear(inst)
  end
  guiSync = function(inst)
    local d = D[inst]
    if not d then return end
    if live(inst) and not d.destroyed then
      if isGui(d.class) then
        H.guiAdd(d.id, parentId(inst), d.class.name, props(inst))
        d.gui = true
        if d.class.name == "BillboardGui" then reg.bb[inst] = true end
      end
      for _, c in ipairs(d.children) do guiSync(c) end
    elseif d.gui then unhost(inst)
    else
      -- something not shown may still have shown things inside it (moved out of PlayerGui)
      for _, c in ipairs(d.children) do if D[c].gui then unhost(c) end end
    end
  end
  guiForward = function(inst, k)
    local d = D[inst]
    if not d.gui then return end
    local t = {}
    t[k] = genc(d.props[k])
    if d.class.name == "BillboardGui" then t._adornee = bbAdornee(inst) d.lastAdornee = t._adornee end
    H.guiSet(d.id, t)
  end
  Ex.bbRefresh = function()
    for inst in pairs(reg.bb) do
      local d = D[inst]
      if not d or not d.gui then reg.bb[inst] = nil
      else local a = bbAdornee(inst) if a ~= d.lastAdornee then d.lastAdornee = a H.guiSet(d.id, { _adornee = a }) end end
    end
  end
  Ex.guiProps = props

  -- the classes
  local function abs(kind) return function(self, d) if not d.gui then return v2() end local r = { H.guiRect(d.id) } if kind == "pos" then return v2(r[1] or 0, r[2] or 0) end return v2(r[3] or 0, r[4] or 0) end end
  class("GuiBase2d", "Instance", { notCreatable = true, props = { AutoLocalize = { true, "boolean" } },
    get = { AbsoluteSize = abs("size"), AbsolutePosition = abs("pos"), AbsoluteRotation = function(self, d) return d.props.Rotation or 0 end } })
  class("LayerCollector", "GuiBase2d", { notCreatable = true, props = { Enabled = { true, "boolean" }, ResetOnSpawn = { true, "boolean" }, ZIndexBehavior = { Enum.ZIndexBehavior.Sibling, "EnumItem" } } })
  class("ScreenGui", "LayerCollector", { props = { DisplayOrder = { 0, "number" }, IgnoreGuiInset = { false, "boolean" }, ClipToDeviceSafeArea = { true, "boolean" }, ScreenInsets = { Enum.ScreenInsets.CoreUISafeInsets, "EnumItem" } } })
  class("BillboardGui", "LayerCollector", { props = { Adornee = { NIL, "Instance?" }, Size = { U(0, 200, 0, 50), "UDim2" }, StudsOffset = { v3(), "Vector3" }, StudsOffsetWorldSpace = { v3(), "Vector3" },
    ExtentsOffset = { v3(), "Vector3" }, SizeOffset = { v2(), "Vector2" }, AlwaysOnTop = { false, "boolean" }, MaxDistance = { math.huge, "number" }, LightInfluence = { 1, "number" },
    ClipsDescendants = { false, "boolean" }, Active = { false, "boolean" }, Brightness = { 1, "number" } } })
  class("SurfaceGui", "LayerCollector", { props = { Adornee = { NIL, "Instance?" }, Face = { Enum.NormalId.Front, "EnumItem" }, CanvasSize = { v2(800, 600), "Vector2" },
    AlwaysOnTop = { false, "boolean" }, LightInfluence = { 1, "number" }, PixelsPerStud = { 50, "number" }, SizingMode = { Enum.SurfaceGuiSizingMode.FixedSize, "EnumItem" } } })
  local function tween(self, goals, dir, style, time, override, cb)
    local tw = game:GetService("TweenService"):Create(self, TweenInfo.new(time or 1, style or Enum.EasingStyle.Quad, dir or Enum.EasingDirection.Out), goals)
    tw:Play()
    if cb then tw.Completed:Connect(function(st) cb(st) end) end
    return true
  end
  class("GuiObject", "GuiBase2d", { notCreatable = true,
    props = { Active = { false, "boolean" }, AnchorPoint = { v2(), "Vector2" }, AutomaticSize = { Enum.AutomaticSize.None, "EnumItem" },
      BackgroundColor3 = { c3(1, 1, 1), "Color3" }, BackgroundTransparency = { 0, "number" }, BorderColor3 = { c3(27 / 255, 42 / 255, 53 / 255), "Color3" },
      BorderMode = { Enum.BorderMode.Outline, "EnumItem" }, BorderSizePixel = { 0, "number" }, ClipsDescendants = { false, "boolean" }, Interactable = { true, "boolean" },
      LayoutOrder = { 0, "number" }, Position = { U(0, 0, 0, 0), "UDim2" }, Rotation = { 0, "number" }, Selectable = { false, "boolean" },
      Size = { U(0, 100, 0, 100), "UDim2" }, SizeConstraint = { Enum.SizeConstraint.RelativeXY, "EnumItem" }, Visible = { true, "boolean" }, ZIndex = { 1, "number" } },
    events = { MouseEnter = true, MouseLeave = true, MouseMoved = true, MouseWheelForward = true, MouseWheelBackward = true, InputBegan = true, InputEnded = true, InputChanged = true,
      SelectionGained = true, SelectionLost = true, TouchTap = true, TouchLongPress = true },
    methods = {
      TweenPosition = function(self, pos, dir, style, time, override, cb) return tween(self, { Position = pos }, dir, style, time, override, cb) end,
      TweenSize = function(self, size, dir, style, time, override, cb) return tween(self, { Size = size }, dir, style, time, override, cb) end,
      TweenSizeAndPosition = function(self, size, pos, dir, style, time, override, cb) return tween(self, { Size = size, Position = pos }, dir, style, time, override, cb) end,
    } })
  class("Frame", "GuiObject", { props = { Style = { Enum.FrameStyle.Custom, "EnumItem" } } })
  class("CanvasGroup", "GuiObject", { props = { GroupTransparency = { 0, "number" }, GroupColor3 = { c3(1, 1, 1), "Color3" } } })
  class("ViewportFrame", "GuiObject", { props = { CurrentCamera = { NIL, "Instance?" }, Ambient = { c3(0.8, 0.8, 0.8), "Color3" }, LightColor = { c3(0.55, 0.55, 0.55), "Color3" }, ImageTransparency = { 0, "number" } } })
  class("ScrollingFrame", "GuiObject", { props = { CanvasSize = { U(0, 0, 2, 0), "UDim2" }, CanvasPosition = { v2(), "Vector2" }, ScrollBarThickness = { 12, "number" },
    ScrollingDirection = { Enum.ScrollingDirection.XY, "EnumItem" }, ScrollingEnabled = { true, "boolean" }, AutomaticCanvasSize = { Enum.AutomaticSize.None, "EnumItem" },
    ScrollBarImageColor3 = { c3(0, 0, 0), "Color3" }, ScrollBarImageTransparency = { 0, "number" }, ElasticBehavior = { Enum.ElasticBehavior.WhenScrollable, "EnumItem" },
    VerticalScrollBarInset = { Enum.ScrollBarInset.None, "EnumItem" }, HorizontalScrollBarInset = { Enum.ScrollBarInset.None, "EnumItem" } },
    get = { AbsoluteCanvasSize = function(self) return self.AbsoluteSize end, AbsoluteWindowSize = function(self) return self.AbsoluteSize end } })
  local function textProps(def)
    return { Text = { def, "string" }, TextColor3 = { c3(0, 0, 0), "Color3" }, TextSize = { 14, "number" }, TextScaled = { false, "boolean" }, TextWrapped = { false, "boolean" },
      TextXAlignment = { Enum.TextXAlignment.Center, "EnumItem" }, TextYAlignment = { Enum.TextYAlignment.Center, "EnumItem" }, Font = { Enum.Font.SourceSans, "EnumItem" },
      FontFace = { NIL, "any" }, TextTransparency = { 0, "number" }, TextStrokeColor3 = { c3(0, 0, 0), "Color3" }, TextStrokeTransparency = { 1, "number" },
      RichText = { false, "boolean" }, TextTruncate = { Enum.TextTruncate.None, "EnumItem" }, LineHeight = { 1, "number" }, MaxVisibleGraphemes = { -1, "number" },
      TextDirection = { Enum.TextDirection.Auto, "EnumItem" } }
  end
  local textGet = {
    TextBounds = function(self, d) if not d.gui then return v2(#tostring(d.props.Text) * d.props.TextSize * 0.5, d.props.TextSize) end local r = { H.guiTextBounds(d.id) } return v2(r[1] or 0, r[2] or 0) end,
    ContentText = function(self, d) if d.props.RichText then return H.plainText(d.props.Text) end return d.props.Text end,
    TextFits = function() return true end,
    Localize = function() return true end,
  }
  local textSet = {
    -- picking a Font clears FontFace (and the other way round), so the newest one is used
    Font = function(self, d, v) d.props.Font = v if d.props.FontFace then d.props.FontFace = nil guiForward(self, "FontFace") end end,
    FontFace = function(self, d, v) d.props.FontFace = v end,
    Text = function(self, d, v) if d.props.Text == v then return false end d.props.Text = v end,
  }
  local function merge(a, b) local o = {} for k, v in pairs(a) do o[k] = v end for k, v in pairs(b or {}) do o[k] = v end return o end
  class("TextLabel", "GuiObject", { props = textProps("Label"), get = textGet, set = textSet })
  local buttonEvents = { MouseButton1Click = true, MouseButton1Down = true, MouseButton1Up = true, MouseButton2Click = true, MouseButton2Down = true, MouseButton2Up = true, Activated = true }
  class("GuiButton", "GuiObject", { notCreatable = true, props = { AutoButtonColor = { true, "boolean" }, Modal = { false, "boolean" }, Selected = { false, "boolean" }, Style = { Enum.ButtonStyle.Custom, "EnumItem" } }, events = buttonEvents })
  class("TextButton", "GuiButton", { props = textProps("Button"), get = textGet, set = textSet })
  class("TextBox", "GuiObject", { props = merge(textProps("TextBox"), { ClearTextOnFocus = { true, "boolean" }, MultiLine = { false, "boolean" }, PlaceholderText = { "", "string" },
      PlaceholderColor3 = { c3(0.7, 0.7, 0.7), "Color3" }, TextEditable = { true, "boolean" }, CursorPosition = { 1, "number" }, SelectionStart = { -1, "number" }, ShowNativeInput = { true, "boolean" } }),
    get = textGet, set = textSet,
    events = { FocusLost = true, Focused = true, ReturnPressedFromOnScreenKeyboard = true },
    methods = { CaptureFocus = function(self) H.guiFocus(D[self].id, true) end, ReleaseFocus = function(self) H.guiFocus(D[self].id, false) end, IsFocused = function(self) return D[self].focused == true end } })
  local imageProps = { Image = { "", "string" }, ImageColor3 = { c3(1, 1, 1), "Color3" }, ImageTransparency = { 0, "number" }, ScaleType = { Enum.ScaleType.Stretch, "EnumItem" },
    TileSize = { U(1, 0, 1, 0), "UDim2" }, ImageRectOffset = { v2(), "Vector2" }, ImageRectSize = { v2(), "Vector2" }, SliceScale = { 1, "number" }, ResampleMode = { Enum.ResamplerMode.Default, "EnumItem" } }
  class("ImageLabel", "GuiObject", { props = imageProps, get = { IsLoaded = function() return true end } })
  class("ImageButton", "GuiButton", { props = merge(imageProps, { HoverImage = { "", "string" }, PressedImage = { "", "string" } }), get = { IsLoaded = function() return true end } })
  class("VideoFrame", "GuiObject", { props = { Video = { "", "string" }, Playing = { false, "boolean" }, Looped = { false, "boolean" }, Volume = { 1, "number" } } })
  -- modifiers
  class("UIComponent", "Instance", { notCreatable = true })
  class("UIBase", "UIComponent", { notCreatable = true })
  class("UICorner", "UIComponent", { props = { CornerRadius = { ud(0, 8), "UDim" } } })
  class("UIStroke", "UIComponent", { props = { Color = { c3(0, 0, 0), "Color3" }, Thickness = { 1, "number" }, Transparency = { 0, "number" }, Enabled = { true, "boolean" },
    ApplyStrokeMode = { Enum.ApplyStrokeMode.Contextual, "EnumItem" }, LineJoinMode = { Enum.LineJoinMode.Round, "EnumItem" } } })
  class("UIPadding", "UIComponent", { props = { PaddingTop = { ud(0, 0), "UDim" }, PaddingBottom = { ud(0, 0), "UDim" }, PaddingLeft = { ud(0, 0), "UDim" }, PaddingRight = { ud(0, 0), "UDim" } } })
  class("UIGradient", "UIComponent", { props = { Color = { ColorSequence.new(c3(1, 1, 1)), "ColorSequence" }, Transparency = { NumberSequence.new(0), "NumberSequence" },
    Rotation = { 0, "number" }, Offset = { v2(), "Vector2" }, Enabled = { true, "boolean" } } })
  class("UIScale", "UIComponent", { props = { Scale = { 1, "number" } } })
  class("UIAspectRatioConstraint", "UIComponent", { props = { AspectRatio = { 1, "number" }, AspectType = { Enum.AspectType.FitWithinMaxSize, "EnumItem" }, DominantAxis = { Enum.DominantAxis.Width, "EnumItem" } } })
  class("UISizeConstraint", "UIComponent", { props = { MinSize = { v2(0, 0), "Vector2" }, MaxSize = { v2(math.huge, math.huge), "Vector2" } } })
  class("UITextSizeConstraint", "UIComponent", { props = { MinTextSize = { 1, "number" }, MaxTextSize = { 100, "number" } } })
  class("UIFlexItem", "UIComponent", { props = { FlexMode = { Enum.UIFlexMode.None, "EnumItem" } } })
  local layoutProps = function(fill) return { FillDirection = { Enum.FillDirection[fill], "EnumItem" }, HorizontalAlignment = { Enum.HorizontalAlignment.Left, "EnumItem" },
    VerticalAlignment = { Enum.VerticalAlignment.Top, "EnumItem" }, SortOrder = { Enum.SortOrder.LayoutOrder, "EnumItem" } } end
  local layoutGet = { AbsoluteContentSize = function(self, d) if not d.gui then return v2() end local r = { H.guiContent(d.id) } return v2(r[1] or 0, r[2] or 0) end }
  class("UIGridStyleLayout", "UIComponent", { notCreatable = true, methods = { ApplyLayout = function() end } })
  class("UIListLayout", "UIGridStyleLayout", { props = merge(layoutProps("Vertical"), { Padding = { ud(0, 0), "UDim" }, Wraps = { false, "boolean" },
    HorizontalFlex = { Enum.UIFlexAlignment.None, "EnumItem" }, VerticalFlex = { Enum.UIFlexAlignment.None, "EnumItem" }, ItemLineAlignment = { Enum.ItemLineAlignment.Automatic, "EnumItem" } }), get = layoutGet })
  class("UIGridLayout", "UIGridStyleLayout", { props = merge(layoutProps("Horizontal"), { CellSize = { U(0, 100, 0, 100), "UDim2" }, CellPadding = { U(0, 5, 0, 5), "UDim2" },
    FillDirectionMaxCells = { 0, "number" }, StartCorner = { Enum.StartCorner.TopLeft, "EnumItem" } }), get = layoutGet })
  class("UIPageLayout", "UIGridStyleLayout", { props = merge(layoutProps("Horizontal"), { Padding = { ud(0, 0), "UDim" }, Circular = { false, "boolean" } }), get = layoutGet,
    methods = { Next = function() end, Previous = function() end, JumpTo = function() end, JumpToIndex = function() end } })
  class("UITableLayout", "UIGridStyleLayout", { props = layoutProps("Vertical"), get = layoutGet })

  class("PlayerGui", "Instance", { notCreatable = true, props = { ScreenOrientation = { Enum.ScreenOrientation.LandscapeSensor, "EnumItem" } },
    methods = { SetTopbarTransparency = function() end, GetTopbarTransparency = function() return 0 end, GetGuiObjectsAtPosition = function() return {} end } })
  -- StarterGui:SetCore("SendNotification", {...}) and turning the leaderboard off
  local coreOn = {}
  classes.StarterGui.methods = {
    SetCore = function(self, name, data)
      if name == "SendNotification" and rawtype(data) == "table" then H.notify(tostring(data.Title or ""), tostring(data.Text or ""), tonumber(data.Duration) or 5) end
    end,
    GetCore = function() return nil end,
    SetCoreGuiEnabled = function(self, t, on)
      coreOn[t.Name] = on
      if t.Name == "PlayerList" or t.Name == "All" then Ex.hideList = not on end
    end,
    GetCoreGuiEnabled = function(self, t) return coreOn[t.Name] ~= false end,
  }
  classes.StarterGui.props.ShowDevelopmentGui = { true, "boolean" }
  classes.StarterGui.props.ResetPlayerGuiOnSpawn = { true, "boolean" }
  class("GuiService", "Instance", { notCreatable = true, props = { MenuIsOpen = { false, "boolean" }, AutoSelectGuiEnabled = { true, "boolean" }, SelectedObject = { NIL, "Instance?" } },
    events = { MenuOpened = true, MenuClosed = true },
    methods = { GetGuiInset = function() return v2(0, 0), v2(0, 0) end, IsTenFootInterface = function() return false end, AddSelectionParent = function() end, RemoveSelectionGroup = function() end } })

  -- events from the HTML (clicks, typing...)
  function __gui(id, name, a, b)
    local inst = byId[id]
    if not inst or not D[inst] or D[inst].destroyed then return end
    local d = D[inst]
    local function fire(sig, ...) local s = d.signals[sig] if s then s:Fire(...) end end
    local pos = v3(tonumber(a) or 0, tonumber(b) or 0, 0)
    local function input(kind, state) return { UserInputType = Enum.UserInputType[kind], KeyCode = Enum.KeyCode.Unknown, Position = pos, Delta = v3(), UserInputState = Enum.UserInputState[state] } end
    if name == "click" then fire("MouseButton1Click") fire("Activated", input("MouseButton1", "End"), 1)
    elseif name == "down" then fire("MouseButton1Down", pos.X, pos.Y) fire("InputBegan", input("MouseButton1", "Begin"))
    elseif name == "up" then fire("MouseButton1Up", pos.X, pos.Y) fire("InputEnded", input("MouseButton1", "End"))
    elseif name == "rdown" then fire("MouseButton2Down", pos.X, pos.Y) fire("InputBegan", input("MouseButton2", "Begin"))
    elseif name == "rup" then fire("MouseButton2Up", pos.X, pos.Y) fire("InputEnded", input("MouseButton2", "End"))
    elseif name == "rclick" then fire("MouseButton2Click")
    elseif name == "enter" then fire("MouseEnter", pos.X, pos.Y)
    elseif name == "leave" then fire("MouseLeave", pos.X, pos.Y)
    elseif name == "move" then fire("MouseMoved", pos.X, pos.Y) fire("InputChanged", input("MouseMovement", "Change"))
    elseif name == "wheel" then fire(a > 0 and "MouseWheelBackward" or "MouseWheelForward", pos.X, pos.Y)
    elseif name == "text" then
      d.props.Text = tostring(a or "")
      fire("Changed", "Text") fire("prop:Text")
    elseif name == "focus" then
      d.focused = true fire("Focused")
      local uis = game:FindFirstChildOfClass("UserInputService") if uis then local s = D[uis].signals.TextBoxFocused if s then s:Fire(inst) end end
    elseif name == "blur" then
      d.focused = false fire("FocusLost", a == true, nil)
      local uis = game:FindFirstChildOfClass("UserInputService") if uis then local s = D[uis].signals.TextBoxFocusReleased if s then s:Fire(inst) end end
    elseif name == "scroll" then d.props.CanvasPosition = v2(tonumber(a) or 0, tonumber(b) or 0) fire("Changed", "CanvasPosition") fire("prop:CanvasPosition")
    elseif name == "prompt" then if Ex.promptPress then Ex.promptPress(inst, a) end
    elseif name == "tool" then if Ex.toggleTool then Ex.toggleTool(inst) end
    end
  end
end

----------------------------------------------------------------- Font datatype
do
  local FT = {}
  FT.__index = FT
  typeOf[FT] = "Font"
  FT.__tostring = function(f) return "Font { Family = " .. tostring(f.Family) .. " }" end
  local function mk(family, weight, style)
    if typeof(weight) ~= "EnumItem" then weight = Enum.FontWeight.Regular end
    if typeof(style) ~= "EnumItem" then style = Enum.FontStyle.Normal end
    return setmetatable({ Family = tostring(family), Weight = weight, Style = style, Bold = weight.Name == "Bold" }, FT)
  end
  Font = {
    new = mk,
    fromEnum = function(e)
      local n = e.Name
      local w = n:match("Bold$") and Enum.FontWeight.Bold or n:match("Black$") and Enum.FontWeight.Heavy or n:match("Medium$") and Enum.FontWeight.Medium or n:match("Semibold$") and Enum.FontWeight.SemiBold or Enum.FontWeight.Regular
      return mk(n, w)
    end,
    fromName = function(n, w, s) return mk(n, w, s) end,
    fromId = function(id, w, s) return mk("SourceSans", w, s) end,
  }
end

----------------------------------------------------------------- sounds
do
  class("SoundGroup", "Instance", { props = { Volume = { 0.5, "number" } } })
  local function soundPart(inst)
    local p = D[inst].parent
    if p and D[p].class.name == "Attachment" then p = D[p].parent end
    if p and isA(D[p].class, "BasePart") and D[p].hosted then return D[p].id end
    return nil
  end
  class("Sound", "Instance", {
    props = { SoundId = { "", "string" }, Volume = { 0.5, "number" }, Looped = { false, "boolean" }, PlaybackSpeed = { 1, "number" }, TimePosition = { 0, "number" },
      Playing = { false, "boolean" }, PlayOnRemove = { false, "boolean" }, RollOffMaxDistance = { 10000, "number" }, RollOffMinDistance = { 10, "number" },
      RollOffMode = { Enum.RollOffMode.Inverse, "EnumItem" }, SoundGroup = { NIL, "Instance?" }, PlaybackRegionsEnabled = { false, "boolean" } },
    get = {
      IsPlaying = function(self, d) return d.props.Playing end,
      IsPaused = function(self, d) return not d.props.Playing and d.paused == true end,
      IsLoaded = function() return true end,
      TimeLength = function(self, d) return H.soundLength(d.props.SoundId) end,
      PlaybackLoudness = function(self, d) return d.props.Playing and 120 or 0 end,
      Pitch = function(self, d) return d.props.PlaybackSpeed end,
    },
    set = {
      Playing = function(self, d, v) if v then self:Play() else self:Stop() end return false end,
      Volume = function(self, d, v) d.props.Volume = v H.soundSet(d.id, { volume = v }) end,
      PlaybackSpeed = function(self, d, v) d.props.PlaybackSpeed = v H.soundSet(d.id, { speed = v }) end,
      Pitch = function(self, d, v) self.PlaybackSpeed = v return false end,
      Looped = function(self, d, v) d.props.Looped = v H.soundSet(d.id, { loop = v }) end,
    },
    events = { Played = true, Ended = true, Stopped = true, Paused = true, Resumed = true, Loaded = true, DidLoop = true },
    methods = {
      Play = function(self)
        local d = D[self]
        d.props.Playing = true d.paused = false d.started = now
        reg.sound[self] = true
        H.soundPlay(d.id, d.props.SoundId, d.props.Volume, d.props.Looped, d.props.PlaybackSpeed, d.props.TimePosition, soundPart(self))
        signalOf(self, "Played"):Fire(d.props.SoundId)
      end,
      Stop = function(self)
        local d = D[self]
        local was = d.props.Playing
        H.soundStop(d.id)
        d.props.Playing = false d.paused = false d.props.TimePosition = 0
        if was then signalOf(self, "Stopped"):Fire(d.props.SoundId) end
      end,
      Pause = function(self)
        local d = D[self]
        if not d.props.Playing then return end
        H.soundStop(d.id)
        d.props.Playing = false d.paused = true d.props.TimePosition = (d.props.TimePosition or 0) + (now - (d.started or now)) * d.props.PlaybackSpeed
        signalOf(self, "Paused"):Fire(d.props.SoundId)
      end,
      Resume = function(self) local d = D[self] if d.props.Playing then return end self:Play() signalOf(self, "Resumed"):Fire(d.props.SoundId) end,
    },
  })
  function __sound(id, what)
    local inst = byId[id]
    if not inst or not D[inst] then return end
    local d = D[inst]
    if what == "ended" then d.props.Playing = false d.props.TimePosition = 0 local s = d.signals.Ended if s then s:Fire(d.props.SoundId) end end
  end
  classes.SoundService.methods = {
    PlayLocalSound = function(self, s)
      nextId = nextId + 1
      H.soundPlay(nextId, s.SoundId, s.Volume, false, s.PlaybackSpeed, 0, nil)
    end,
    SetListener = function() end,
  }
  classes.SoundService.props = { AmbientReverb = { Enum.ReverbType.NoReverb, "EnumItem" }, RolloffScale = { 1, "number" }, DistanceFactor = { 3.33, "number" }, RespectFilteringEnabled = { true, "boolean" } }
  -- effects in Roblox are instances too; these just exist so scripts using them don't break
  for _, n in ipairs({ "EqualizerSoundEffect", "ReverbSoundEffect", "ChorusSoundEffect", "DistortionSoundEffect", "EchoSoundEffect", "FlangeSoundEffect", "PitchShiftSoundEffect", "TremoloSoundEffect", "CompressorSoundEffect" }) do
    class(n, "Instance", { props = { Enabled = { true, "boolean" }, Priority = { 0, "number" } } })
  end
end

----------------------------------------------------------------- animations
do
  class("Animation", "Instance", { props = { AnimationId = { "", "string" } } })
  class("KeyframeSequence", "Instance", { props = { Loop = { true, "boolean" } } })
  local TRK = {}
  local playingMine = nil
  TRK.__index = function(t, k) local v = rawget(TRK, k) if v ~= nil then return v end if k == "Parent" or (rawtype(k) == "string" and k:sub(1, 1) == "_") then return nil end error(tostring(k) .. " is not a valid member of AnimationTrack", 2) end
  typeOf[TRK] = "Instance"
  TRK.__tostring = function(t) return t.Name end
  local function makeTrack(owner, anim)
    if typeof(anim) ~= "Instance" or not anim:IsA("Animation") then error("LoadAnimation needs an Animation", 3) end
    local emote, len, loop = H.emoteInfo(anim.AnimationId)
    local mine = owner == humanoid or (D[owner] and D[owner].parent == humanoid)
    return setmetatable({ Animation = anim, Name = anim.Name, Length = len or 0, Looped = loop or false, IsPlaying = false, Speed = 1, TimePosition = 0,
      WeightCurrent = 0, WeightTarget = 1, Priority = Enum.AnimationPriority.Core, ClassName = "AnimationTrack",
      Stopped = newSignal(), Ended = newSignal(), DidLoop = newSignal(), KeyframeReached = newSignal(),
      _emote = emote, _mine = mine, _token = 0, _owner = owner }, TRK)
  end
  function TRK:Play(fade, weight, speed)
    self._token = self._token + 1
    local my = self._token
    self.IsPlaying = true self.Speed = speed or self.Speed or 1 self.TimePosition = 0 self.WeightCurrent = weight or 1
    if self._emote and self._mine then
      if playingMine and playingMine ~= self then playingMine.IsPlaying = false playingMine.Stopped:Fire() end
      H.emotePlay(self._emote, self.Speed, self.Looped) playingMine = self
    end
    local len = self.Length
    if len > 0 then
      local function tick()
        if self._token ~= my or not self.IsPlaying then return end
        if self.Looped then self.DidLoop:Fire() task.delay(len / math.max(self.Speed, 0.01), tick)
        else self.IsPlaying = false if playingMine == self then playingMine = nil end self.Stopped:Fire() self.Ended:Fire() end
      end
      task.delay(len / math.max(self.Speed, 0.01), tick)
    end
  end
  function TRK:Stop()
    if not self.IsPlaying then return end
    self._token = self._token + 1
    self.IsPlaying = false
    if playingMine == self then H.emoteStop() playingMine = nil end
    self.Stopped:Fire()
    task.defer(function() self.Ended:Fire() end)
  end
  function TRK:AdjustSpeed(s) self.Speed = s or 1 if self.IsPlaying and playingMine == self then H.emotePlay(self._emote, self.Speed, self.Looped) end end
  function TRK:AdjustWeight(w) self.WeightCurrent = w or 1 end
  function TRK:GetMarkerReachedSignal() return newSignal() end
  function TRK:GetTimeOfKeyframe() return 0 end
  function TRK:Destroy() self:Stop() end
  function TRK:IsA(n) return n == "AnimationTrack" or n == "Instance" end
  local function loader(self, anim) return makeTrack(self, anim) end
  class("Animator", "Instance", { methods = { LoadAnimation = loader, GetPlayingAnimationTracks = function() return playingMine and { playingMine } or {} end, StepAnimations = function() end },
    events = { AnimationPlayed = true } })
  class("AnimationController", "Instance", { methods = { LoadAnimation = loader } })
  classes.Humanoid.methods.LoadAnimation = loader
  classes.Humanoid.methods.GetPlayingAnimationTracks = function() return playingMine and { playingMine } or {} end
end

----------------------------------------------------------------- remotes and bindables
do
  -- Everything runs in one place here (your browser), so "server" and "client" scripts talk straight to each other.
  -- Like Roblox, events arrive a moment later (deferred), not instantly.
  local function pack(...) return table.pack(...) end
  class("RemoteEvent", "Instance", { events = { OnServerEvent = true, OnClientEvent = true }, methods = {
    FireServer = function(self, ...) local a = pack(...) local s = signalOf(self, "OnServerEvent") task.defer(function() s:Fire(player, unpack(a, 1, a.n)) end) end,
    FireClient = function(self, plr, ...) if typeof(plr) ~= "Instance" or not plr:IsA("Player") then error("FireClient needs a Player as the first argument", 2) end local a = pack(...) local s = signalOf(self, "OnClientEvent") task.defer(function() s:Fire(unpack(a, 1, a.n)) end) end,
    FireAllClients = function(self, ...) local a = pack(...) local s = signalOf(self, "OnClientEvent") task.defer(function() s:Fire(unpack(a, 1, a.n)) end) end,
  } })
  class("UnreliableRemoteEvent", "RemoteEvent")
  class("RemoteFunction", "Instance", { props = { OnServerInvoke = { NIL, "any" }, OnClientInvoke = { NIL, "any" } }, methods = {
    InvokeServer = function(self, ...)
      local d = D[self]
      local t0 = now
      while not d.props.OnServerInvoke do task.wait() if now - t0 > 5 and not d.warned then d.warned = true warn("InvokeServer is waiting: nothing has set " .. fullName(self) .. ".OnServerInvoke") end end
      return d.props.OnServerInvoke(player, ...)
    end,
    InvokeClient = function(self, plr, ...)
      local d = D[self]
      while not d.props.OnClientInvoke do task.wait() end
      return d.props.OnClientInvoke(...)
    end,
  } })
  class("BindableEvent", "Instance", { events = { Event = true }, methods = { Fire = function(self, ...) signalOf(self, "Event"):Fire(...) end } })
  class("BindableFunction", "Instance", { props = { OnInvoke = { NIL, "any" } }, events = { OnInvoke = false }, methods = {
    Invoke = function(self, ...)
      local f = D[self].props.OnInvoke
      if not f then error("BindableFunction " .. fullName(self) .. " has no OnInvoke callback", 2) end
      return f(...)
    end,
  } })
end

----------------------------------------------------------------- camera and mouse
do
  local function project(p)
    local c = camCF()
    local l = c:PointToObjectSpace(p)
    local depth = -l.Z
    local f = (cam.vh / 2) / math.tan(math.rad(cam.fov) / 2)
    local dd = math.abs(depth) < 1e-6 and 1e-6 or depth
    local x, y = cam.vw / 2 + l.X / dd * f, cam.vh / 2 - l.Y / dd * f
    return v3(x, y, depth), depth > 0 and x >= 0 and x <= cam.vw and y >= 0 and y <= cam.vh
  end
  local function screenRay(x, y, depth)
    local c = camCF()
    local f = (cam.vh / 2) / math.tan(math.rad(cam.fov) / 2)
    local dir = c:VectorToWorldSpace(v3((x - cam.vw / 2) / f, -(y - cam.vh / 2) / f, -1).Unit)
    return Ray.new(c.Position + dir * (depth or 0), dir)
  end
  Ex.screenRay = screenRay
  local function compsOf(c) return { c:GetComponents() } end
  class("Camera", "Instance", {
    props = { CameraType = { Enum.CameraType.Custom, "EnumItem" }, FieldOfView = { 70, "number" }, CameraSubject = { NIL, "Instance?" }, Focus = { cf(), "CFrame" },
      HeadLocked = { true, "boolean" }, HeadScale = { 1, "number" }, FieldOfViewMode = { Enum.FieldOfViewMode.Vertical, "EnumItem" } },
    get = {
      CFrame = function(self, d) if self == camera_ then return camCF() end return d.cf or cf() end,
      CoordinateFrame = function(self, d) return self.CFrame end,
      ViewportSize = function() return v2(cam.vw, cam.vh) end,
      NearPlaneZ = function() return -0.1 end,
      DiagonalFieldOfView = function(self, d) return d.props.FieldOfView * 1.4 end,
      MaxAxisFieldOfView = function(self, d) return d.props.FieldOfView * cam.vw / math.max(cam.vh, 1) end,
    },
    set = {
      CFrame = function(self, d, v)
        if typeof(v) ~= "CFrame" then error("Unable to assign property CFrame. CFrame expected", 3) end
        d.cf = v
        d.cfFrame = frameNo
        if self == camera_ and d.scripted then H.camSet(compsOf(v)) end
      end,
      CoordinateFrame = function(self, d, v) self.CFrame = v return false end,
      CameraType = function(self, d, v)
        d.props.CameraType = v
        if self ~= camera_ then return end
        local scripted = v.Name == "Scriptable" or v.Name == "Fixed"
        -- keep a CFrame set this same frame (cam.CFrame = ... just before cam.CameraType = Scriptable), else freeze where it is
        if scripted and not d.scripted then if not (d.cf and d.cfFrame == frameNo) then d.cf = camCF() end d.scripted = true H.camSet(compsOf(d.cf))
        elseif not scripted and d.scripted then d.scripted = false H.camSet(nil) end
      end,
      FieldOfView = function(self, d, v) d.props.FieldOfView = math.clamp(v, 1, 120) if self == camera_ then H.camFov(d.props.FieldOfView) end end,
      CameraSubject = function(self, d, v)
        d.props.CameraSubject = v
        if self ~= camera_ then return end
        local target = v
        if target and isA(D[target].class, "Humanoid") then target = D[target].parent end
        if target and isA(D[target].class, "Model") then target = D[target].props.PrimaryPart or target:FindFirstChildWhichIsA("BasePart", true) end
        if target == nil or target == character or target == rootPart or (D[target] and D[target].char) then H.camSubject(0)
        elseif isA(D[target].class, "BasePart") and D[target].hosted then H.camSubject(D[target].id) end
      end,
    },
    events = { InterpolationFinished = true },
    methods = {
      WorldToScreenPoint = function(self, p) return project(p) end,
      WorldToViewportPoint = function(self, p) return project(p) end,
      ScreenPointToRay = function(self, x, y, depth) return screenRay(x, y, depth) end,
      ViewportPointToRay = function(self, x, y, depth) return screenRay(x, y, depth) end,
      GetPartsObscuringTarget = function() return {} end,
      GetRenderCFrame = function(self) return self.CFrame end,
      GetRoll = function() return 0 end, SetRoll = function() end,
      ZoomToExtents = function() end,
      Interpolate = function(self, c, focus, t)
        task.spawn(function()
          local start = self.CFrame
          local t0 = now
          while now - t0 < t do self.CFrame = start:Lerp(c, (now - t0) / t) task.wait() end
          self.CFrame = c
          signalOf(self, "InterpolationFinished"):Fire()
        end)
      end,
    },
  })
  -- Mouse (Player:GetMouse())
  local hitCache = { frame = -1 }
  local function mouseHit(self)
    if hitCache.frame == frameNo and hitCache.filter == D[self].props.TargetFilter then return hitCache end
    local r = screenRay(ms.x, ms.y)
    local params = RaycastParams.new()
    local tf = D[self].props.TargetFilter
    params.FilterDescendantsInstances = tf and { tf } or {}
    local res = workspace_:Raycast(r.Origin, r.Direction * 1000, params)
    local pos = res and res.Position or (r.Origin + r.Direction * 1000)
    hitCache = { frame = frameNo, filter = tf, target = res and res.Instance or nil, normal = res and res.Normal, cf = cfm(pos.X, pos.Y, pos.Z, CFrame.lookAt(r.Origin, r.Origin + r.Direction)._m) }
    return hitCache
  end
  class("Mouse", "Instance", { notCreatable = true,
    props = { Icon = { "", "string" }, TargetFilter = { NIL, "Instance?" } },
    get = {
      X = function() return math.floor(ms.x) end, Y = function() return math.floor(ms.y) end,
      ViewSizeX = function() return cam.vw end, ViewSizeY = function() return cam.vh end,
      Hit = function(self) return mouseHit(self).cf end,
      Target = function(self) local t = mouseHit(self).target if t == terrain then return nil end return t end,
      UnitRay = function() return screenRay(ms.x, ms.y) end,
      Origin = function() local r = screenRay(ms.x, ms.y) return CFrame.lookAt(r.Origin, r.Origin + r.Direction) end,
      TargetSurface = function(self)
        local n = mouseHit(self).normal
        if not n then return Enum.NormalId.Top end
        local ax, ay, az = math.abs(n.X), math.abs(n.Y), math.abs(n.Z)
        if ay >= ax and ay >= az then return n.Y > 0 and Enum.NormalId.Top or Enum.NormalId.Bottom end
        if ax >= az then return n.X > 0 and Enum.NormalId.Right or Enum.NormalId.Left end
        return n.Z > 0 and Enum.NormalId.Back or Enum.NormalId.Front
      end,
    },
    set = { Icon = function(self, d, v) d.props.Icon = v H.mouseIcon(v) end },
    events = { Button1Down = true, Button1Up = true, Button2Down = true, Button2Up = true, Move = true, Idle = true, WheelForward = true, WheelBackward = true, KeyDown = true, KeyUp = true },
  })
  classes.Player.methods.GetMouse = function() return mouseObj end
  classes.Workspace.get.CurrentCamera = function() return camera_ end
  classes.Workspace.set = classes.Workspace.set or {}
  classes.Workspace.set.CurrentCamera = function(self, d, v) if v and v:IsA("Camera") then camera_ = v end return false end
  classes.Workspace.props.CurrentCamera = nil
  classes.Workspace.get.Terrain = function() return terrain end
  classes.Workspace.get.DistributedGameTime = function() return now end
  -- UserInputService: mouse
  local uis = classes.UserInputService
  uis.props.MouseBehavior = { Enum.MouseBehavior.Default, "EnumItem" }
  uis.props.MouseIconEnabled = { true, "boolean" }
  uis.props.MouseDeltaSensitivity = { 1, "number" }
  uis.props.GamepadEnabled = { false, "boolean" }
  uis.props.VREnabled = { false, "boolean" }
  uis.props.AccelerometerEnabled = { false, "boolean" }
  uis.props.GyroscopeEnabled = { false, "boolean" }
  uis.props.ModalEnabled = { false, "boolean" }
  uis.set = {
    MouseBehavior = function(self, d, v) d.props.MouseBehavior = v H.mouseLock(v.Name ~= "Default") end,
    MouseIconEnabled = function(self, d, v) d.props.MouseIconEnabled = v H.mouseIcon(v and (mouseObj and D[mouseObj].props.Icon or "") or "none") end,
  }
  for _, e in ipairs({ "TextBoxFocused", "TextBoxFocusReleased", "WindowFocused", "WindowFocusReleased", "TouchTap", "TouchStarted", "TouchEnded", "TouchMoved", "LastInputTypeChanged", "GamepadConnected", "GamepadDisconnected" }) do uis.events[e] = true end
  uis.methods.IsMouseButtonPressed = function(self, t) return keysDown[t and t.Name or ""] == true end
  uis.methods.GetMouseLocation = function() return v2(ms.x, ms.y) end
  uis.methods.GetMouseDelta = function() return v2(ms.dx, ms.dy) end
  uis.methods.GetKeysPressed = function() local o = {} for k in pairs(keysDown) do if not k:match("^MouseButton") then o[#o + 1] = { KeyCode = Enum.KeyCode[k], UserInputType = Enum.UserInputType.Keyboard } end end return o end
  uis.methods.GetMouseButtonsPressed = function() local o = {} for _, b in ipairs({ "MouseButton1", "MouseButton2" }) do if keysDown[b] then o[#o + 1] = { UserInputType = Enum.UserInputType[b] } end end return o end
  uis.methods.GetFocusedTextBox = function() for _, x in ipairs(playerGui and descendants(playerGui) or {}) do if D[x].focused then return x end end return nil end
  uis.methods.GetLastInputType = function() return Enum.UserInputType.Keyboard end
  uis.methods.GetStringForKeyCode = function(self, k) return k.Name end
  uis.methods.GetConnectedGamepads = function() return {} end
  uis.methods.GetGamepadConnected = function() return false end
  uis.methods.GetNavigationGamepads = function() return {} end
end

----------------------------------------------------------------- ContextActionService
do
  local actions = {}
  local cas = classes.ContextActionService
  cas.events = { LocalToolEquipped = true, LocalToolUnequipped = true }
  cas.methods = {
    BindAction = function(self, name, fn, touch, ...) actions[name] = { fn = fn, inputs = { ... }, pri = 0 } end,
    BindActionAtPriority = function(self, name, fn, touch, pri, ...) actions[name] = { fn = fn, inputs = { ... }, pri = pri or 0 } end,
    UnbindAction = function(self, name) actions[name] = nil end,
    UnbindAllActions = function() actions = {} end,
    GetAllBoundActionInfo = function() local o = {} for k, a in pairs(actions) do o[k] = { priorityLevel = a.pri } end return o end,
    GetBoundActionInfo = function(self, name) local a = actions[name] return a and { priorityLevel = a.pri } or {} end,
    SetTitle = function() end, SetImage = function() end, SetPosition = function() end, SetDescription = function() end, GetButton = function() return nil end,
    BindActivate = function() end, UnbindActivate = function() end,
  }
  Ex.actions = function(name, down, input)
    local list = {}
    for an, a in pairs(actions) do
      for _, inp in ipairs(a.inputs) do
        if inp == input.KeyCode or inp == input.UserInputType then list[#list + 1] = { an, a } break end
      end
    end
    table.sort(list, function(x, y) return x[2].pri > y[2].pri end)
    for _, e in ipairs(list) do task.spawn(e[2].fn, e[1], input.UserInputState, input) end
  end
end

----------------------------------------------------------------- terrain
do
  local MAT = { Grass = "#4a8f3a", LeafyGrass = "#3f7d32", Water = "#3b82f6", Sand = "#e3cf8f", Rock = "#7a7a7a", Snow = "#f1f5f9", Mud = "#6b4f3a", Ground = "#8b6b4a",
    Slate = "#4b5563", Ice = "#bfe3f5", Glacier = "#a5d8f3", Asphalt = "#374151", Brick = "#a0522d", Cobblestone = "#8a8a8a", Concrete = "#9ca3af", Basalt = "#3f3f46",
    CrackedLava = "#ff5014", Limestone = "#d6cfb4", Pavement = "#6b7280", Salt = "#e5e7eb", Sandstone = "#c2956b", WoodPlanks = "#a16207", Plastic = "#a3a8b3" }
  local chunks = {}  -- id -> { mat, x, y, z, w, h, d }
  local function fill(c, size, mat, shape)
    local name = mat and mat.Name or "Grass"
    if name == "Air" then
      -- Air removes terrain whose centre is inside the area
      local lo, hi = c.Position - size / 2, c.Position + size / 2
      for id, ch in pairs(chunks) do
        if ch.x >= lo.X and ch.x <= hi.X and ch.y >= lo.Y and ch.y <= hi.Y and ch.z >= lo.Z and ch.z <= hi.Z then H.partRemove(id) chunks[id] = nil byId[id] = nil end
      end
      return
    end
    nextId = nextId + 1
    local id = nextId
    local o = matrixOrient(c._m)
    chunks[id] = { mat = mat, x = c.X, y = c.Y, z = c.Z }
    byId[id] = terrain
    H.partAdd(id, { t = "normal", x = c.X, y = c.Y, z = c.Z, w = size.X, h = size.Y, d = size.Z, c = MAT[name] or "#7a7a7a", shape = shape,
      rx = o.X ~= 0 and o.X or nil, ry = o.Y ~= 0 and o.Y or nil, rz = o.Z ~= 0 and o.Z or nil, water = name == "Water" or nil, neon = name == "CrackedLava" or nil })
  end
  Ex.terrainMaterial = function(id) local c = chunks[id] return c and c.mat end
  class("Terrain", "Instance", { notCreatable = true,
    props = { WaterColor = { c3(0.05, 0.33, 0.36), "Color3" }, WaterTransparency = { 0.3, "number" }, WaterWaveSize = { 0.15, "number" }, WaterWaveSpeed = { 10, "number" },
      WaterReflectance = { 1, "number" }, Decoration = { false, "boolean" }, Anchored = { true, "boolean" }, CanCollide = { true, "boolean" } },
    methods = {
      FillBlock = function(self, c, size, mat) fill(c, size, mat) end,
      FillBall = function(self, center, r, mat) fill(CFrame.new(center), v3(r * 2, r * 2, r * 2), mat, "ball") end,
      FillCylinder = function(self, c, height, r, mat) fill(c * CFrame.Angles(0, 0, math.pi / 2), v3(height, r * 2, r * 2), mat, "cylinder") end,
      FillWedge = function(self, c, size, mat) fill(c, size, mat, "wedge") end,
      FillRegion = function(self, region, res, mat) fill(region.CFrame, region.Size, mat) end,
      Clear = function() for id in pairs(chunks) do H.partRemove(id) byId[id] = nil end chunks = {} end,
      ReplaceMaterial = function() end, ReadVoxels = function() return {}, {} end, WriteVoxels = function() end,
      CellCenterToWorld = function(self, x, y, z) return v3(x * 4 + 2, y * 4 + 2, z * 4 + 2) end,
      WorldToCell = function(self, p) return v3(math.floor(p.X / 4), math.floor(p.Y / 4), math.floor(p.Z / 4)) end,
      GetMaterialColor = function(self, m) return fromHex(MAT[m.Name] or "#7a7a7a") end,
      SetMaterialColor = function(self, m, c) MAT[m.Name] = "#" .. c:ToHex() end,
    } })
end

----------------------------------------------------------------- parts: attachments, welds, physics movers
do
  class("Attachment", "Instance", {
    props = { Position = { v3(), "Vector3" }, Orientation = { v3(), "Vector3" }, Visible = { false, "boolean" }, Axis = { v3(1, 0, 0), "Vector3" }, SecondaryAxis = { v3(0, 1, 0), "Vector3" } },
    get = {
      CFrame = function(self, d) local p = d.props.Position return cfm(p.X, p.Y, p.Z, orientMatrix(d.props.Orientation)) end,
      WorldCFrame = function(self, d) local par = d.parent if par and isA(D[par].class, "BasePart") then return par.CFrame * self.CFrame end return self.CFrame end,
      WorldPosition = function(self) return self.WorldCFrame.Position end,
      WorldOrientation = function(self) return matrixOrient(self.WorldCFrame._m) end,
      WorldAxis = function(self) return self.WorldCFrame.RightVector end,
    },
    set = {
      CFrame = function(self, d, v) d.props.Position = v.Position d.props.Orientation = matrixOrient(v._m) end,
      WorldCFrame = function(self, d, v) local par = d.parent if par then self.CFrame = par.CFrame:ToObjectSpace(v) end return false end,
      WorldPosition = function(self, d, v) local par = d.parent if par then d.props.Position = par.CFrame:PointToObjectSpace(v) end end,
    },
  })
  class("Bone", "Attachment", { props = { Transform = { cf(), "CFrame" } } })
  -- joints: Part1 follows Part0 (Weld: Part0.CFrame * C0 * C1:Inverse(); WeldConstraint keeps the offset they had)
  local jointProps = { Part0 = { NIL, "Instance?" }, Part1 = { NIL, "Instance?" }, C0 = { cf(), "CFrame" }, C1 = { cf(), "CFrame" }, Enabled = { true, "boolean" } }
  class("JointInstance", "Instance", { notCreatable = true, props = jointProps,
    get = { Active = function(self, d) return d.props.Enabled and d.props.Part0 ~= nil and d.props.Part1 ~= nil end } })
  class("Weld", "JointInstance")
  class("ManualWeld", "JointInstance")
  class("Snap", "JointInstance")
  class("Glue", "JointInstance")
  class("Motor", "JointInstance", { props = { CurrentAngle = { 0, "number" }, DesiredAngle = { 0, "number" }, MaxVelocity = { 0.1, "number" } } })
  class("Motor6D", "Motor", { props = { Transform = { cf(), "CFrame" } } })
  class("WeldConstraint", "Instance", { props = { Part0 = { NIL, "Instance?" }, Part1 = { NIL, "Instance?" }, Enabled = { true, "boolean" } },
    get = { Active = function(self, d) return d.props.Enabled and d.props.Part0 ~= nil and d.props.Part1 ~= nil end } })
  class("NoCollisionConstraint", "Instance", { props = { Part0 = { NIL, "Instance?" }, Part1 = { NIL, "Instance?" }, Enabled = { true, "boolean" } } })
  for _, n in ipairs({ "JointInstance", "WeldConstraint" }) do createdHooks[n] = function(inst) reg.joint[inst] = true end end
  changedHooks.WeldConstraint = function(inst, d, k) if k == "Part0" or k == "Part1" or k == "Enabled" then d.offset = nil end end

  -- legacy body movers act on their parent part; constraints act on Attachment0's part
  local function bm(name, p) class(name, "BodyMover", { props = p }) end
  class("BodyMover", "Instance", { notCreatable = true })
  bm("BodyVelocity", { Velocity = { v3(0, 2, 0), "Vector3" }, MaxForce = { v3(4000, 4000, 4000), "Vector3" }, P = { 1250, "number" } })
  bm("BodyPosition", { Position = { v3(0, 50, 0), "Vector3" }, MaxForce = { v3(4000, 4000, 4000), "Vector3" }, P = { 10000, "number" }, D = { 1250, "number" } })
  bm("BodyForce", { Force = { v3(0, 0, 0), "Vector3" } })
  bm("BodyThrust", { Force = { v3(0, 0, 0), "Vector3" }, Location = { v3(), "Vector3" } })
  bm("BodyGyro", { CFrame = { cf(), "CFrame" }, MaxTorque = { v3(400000, 0, 400000), "Vector3" }, P = { 3000, "number" }, D = { 500, "number" } })
  bm("BodyAngularVelocity", { AngularVelocity = { v3(0, 2, 0), "Vector3" }, MaxTorque = { v3(4000, 4000, 4000), "Vector3" }, P = { 1250, "number" } })
  bm("RocketPropulsion", { Target = { NIL, "Instance?" }, MaxSpeed = { 30, "number" }, MaxThrust = { 4000, "number" } })
  local cprops = { Attachment0 = { NIL, "Instance?" }, Attachment1 = { NIL, "Instance?" }, Enabled = { true, "boolean" }, Visible = { false, "boolean" }, Color = { BrickColor.new("Bright blue"), "any" } }
  class("Constraint", "Instance", { notCreatable = true, props = cprops })
  local function con(name, p) class(name, "Constraint", { props = p }) end
  con("LinearVelocity", { VectorVelocity = { v3(), "Vector3" }, MaxForce = { 1000, "number" }, ForceLimitsEnabled = { true, "boolean" }, RelativeTo = { Enum.ActuatorRelativeTo.World, "EnumItem" },
    VelocityConstraintMode = { Enum.VelocityConstraintMode.Vector, "EnumItem" }, LineVelocity = { 0, "number" }, LineDirection = { v3(1, 0, 0), "Vector3" }, PlaneVelocity = { v2(), "Vector2" },
    MaxAxesForce = { v3(1000, 1000, 1000), "Vector3" }, ForceLimitMode = { Enum.ForceLimitMode.Magnitude, "EnumItem" } })
  con("VectorForce", { Force = { v3(1000, 0, 0), "Vector3" }, RelativeTo = { Enum.ActuatorRelativeTo.Attachment0, "EnumItem" }, ApplyAtCenterOfMass = { false, "boolean" } })
  con("AlignPosition", { Position = { v3(), "Vector3" }, Mode = { Enum.PositionAlignmentMode.TwoAttachment, "EnumItem" }, MaxForce = { 10000, "number" }, MaxVelocity = { math.huge, "number" },
    Responsiveness = { 10, "number" }, RigidityEnabled = { false, "boolean" }, ApplyAtCenterOfMass = { false, "boolean" }, ForceLimitMode = { Enum.ForceLimitMode.Magnitude, "EnumItem" } })
  con("AlignOrientation", { CFrame = { cf(), "CFrame" }, Mode = { Enum.OrientationAlignmentMode.TwoAttachment, "EnumItem" }, MaxTorque = { 10000, "number" }, Responsiveness = { 10, "number" },
    RigidityEnabled = { false, "boolean" }, PrimaryAxisOnly = { false, "boolean" } })
  con("AngularVelocity", { AngularVelocity = { v3(), "Vector3" }, MaxTorque = { 1000, "number" }, RelativeTo = { Enum.ActuatorRelativeTo.World, "EnumItem" } })
  con("Torque", { Torque = { v3(), "Vector3" }, RelativeTo = { Enum.ActuatorRelativeTo.Attachment0, "EnumItem" } })
  con("LineForce", { Magnitude = { 1000, "number" } })
  -- these exist so scripts that make them don't break (they don't pull on anything yet)
  for _, n in ipairs({ "RopeConstraint", "RodConstraint", "SpringConstraint", "HingeConstraint", "BallSocketConstraint", "PrismaticConstraint", "CylindricalConstraint", "PlaneConstraint", "UniversalConstraint", "TorsionSpringConstraint" }) do
    con(n, { Length = { 5, "number" }, Restitution = { 0, "number" }, ActuatorType = { Enum.ActuatorType.None, "EnumItem" }, AngularVelocity = { 0, "number" }, MotorMaxTorque = { 0, "number" }, TargetAngle = { 0, "number" }, Stiffness = { 0, "number" }, Damping = { 0, "number" } })
  end
  for _, n in ipairs({ "BodyMover", "Constraint" }) do createdHooks[n] = function(inst) reg.mover[inst] = true end end

  local function moverPart(m)
    local d = D[m]
    if isA(d.class, "BodyMover") then return d.parent end
    local a = d.props.Attachment0
    return a and D[a] and D[a].parent or nil
  end
  local function rot(part, v) return part.CFrame:VectorToWorldSpace(v) end
  local function addMover(mv, m, part)
    local d = D[m]
    local p = d.props
    local cn = d.class.name
    if isA(d.class, "Constraint") and p.Enabled == false then return end
    local mass = part:GetMass()
    if cn == "BodyVelocity" then mv.vel = { p.Velocity.X, p.Velocity.Y, p.Velocity.Z } mv.max = { p.MaxForce.X, p.MaxForce.Y, p.MaxForce.Z }
    elseif cn == "LinearVelocity" then
      local v = p.VectorVelocity
      if p.VelocityConstraintMode.Name == "Line" then v = p.LineDirection.Unit * p.LineVelocity end
      if p.RelativeTo.Name ~= "World" then v = rot(part, v) end
      local f = p.ForceLimitsEnabled and p.MaxForce or math.huge
      mv.vel = { v.X, v.Y, v.Z } mv.max = { f, f, f }
    elseif cn == "BodyPosition" then mv.pos = { p.Position.X, p.Position.Y, p.Position.Z } mv.max = { p.MaxForce.X, p.MaxForce.Y, p.MaxForce.Z } mv.resp = math.clamp(p.P / 1250, 1, 30)
    elseif cn == "AlignPosition" then
      local target = p.Position
      if p.Mode.Name ~= "OneAttachment" and p.Attachment1 and D[p.Attachment1] then target = p.Attachment1.WorldPosition end
      local f = p.RigidityEnabled and math.huge or p.MaxForce
      mv.pos = { target.X, target.Y, target.Z } mv.max = { f, f, f } mv.resp = p.RigidityEnabled and 30 or math.clamp(p.Responsiveness, 1, 200) mv.maxSpeed = p.MaxVelocity ~= math.huge and p.MaxVelocity or 0
    elseif cn == "BodyForce" or cn == "VectorForce" or cn == "BodyThrust" then
      local f = p.Force
      if cn == "BodyThrust" or (cn == "VectorForce" and p.RelativeTo.Name ~= "World") then f = rot(part, f) end
      local o = mv.force or { 0, 0, 0 }
      mv.force = { o[1] + f.X, o[2] + f.Y, o[3] + f.Z }
    elseif cn == "BodyAngularVelocity" or cn == "AngularVelocity" then
      local w = p.AngularVelocity
      if cn == "AngularVelocity" and p.RelativeTo.Name ~= "World" then w = rot(part, w) end
      mv.spin = { w.X, w.Y, w.Z }
    elseif cn == "BodyGyro" or cn == "AlignOrientation" then
      local c = p.CFrame
      if cn == "AlignOrientation" and p.Mode.Name ~= "OneAttachment" and p.Attachment1 and D[p.Attachment1] then c = p.Attachment1.WorldCFrame end
      local o = matrixOrient(c._m)
      mv.face = { o.X, o.Y, o.Z }
    end
  end
  local function key(mv)
    if not mv then return "" end
    local parts = {}
    for _, k in ipairs({ "vel", "max", "pos", "force", "spin", "face" }) do local v = mv[k] if v then parts[#parts + 1] = k .. string.format("%.3f,%.3f,%.3f", v[1], v[2], v[3]) end end
    parts[#parts + 1] = tostring(mv.resp) .. tostring(mv.maxSpeed)
    return table.concat(parts, ";")
  end
  local lastMv = setmetatable({}, { __mode = "k" })
  local function stepMovers()
    local per = {}
    for m in pairs(reg.mover) do
      local d = D[m]
      if not d or d.destroyed then reg.mover[m] = nil
      else
        local part = moverPart(m)
        if part and D[part] and not D[part].destroyed and (D[part].hosted or part == rootPart) then
          per[part] = per[part] or {}
          addMover(per[part], m, part)
        end
      end
    end
    for part, mv in pairs(per) do
      if not next(mv) then per[part] = nil end
    end
    for part in pairs(lastMv) do if not per[part] then per[part] = false end end
    for part, mv in pairs(per) do
      local k = key(mv or nil)
      if lastMv[part] ~= k then
        lastMv[part] = mv and k or nil
        if part == rootPart then H.playerMover(mv or nil)
        elseif D[part] and D[part].hosted then H.partMover(D[part].id, mv or nil) end
      end
    end
  end
  -- welds: move followers every frame
  local function follow(j, jd)
    local p0, p1 = jd.props.Part0, jd.props.Part1
    if not jd.props.Enabled or not p0 or not p1 or not alive(p0) or not alive(p1) then return nil end
    if not (p0:IsDescendantOf(workspace_) and p1:IsDescendantOf(workspace_)) then return nil end
    local isWC = jd.class.name == "WeldConstraint"
    if isWC and not jd.offset then jd.offset = p0.CFrame:ToObjectSpace(p1.CFrame) end
    local off = isWC and jd.offset or (jd.props.C0 * jd.props.C1:Inverse())
    -- which one moves: your own character always leads; an anchored part leads an unanchored one
    local lead, foll = p0, p1
    local d0, d1 = D[p0], D[p1]
    if d1.char or (d1.props.Anchored and not d0.props.Anchored and not d0.char) then lead, foll, off = p1, p0, off:Inverse() end
    if D[foll].char then return nil end
    return lead, foll, off
  end
  local function stepJoints()
    local followers = {}
    for j in pairs(reg.joint) do
      local jd = D[j]
      if not jd or jd.destroyed then reg.joint[j] = nil
      else
        local lead, foll, off = follow(j, jd)
        if lead then
          local fd = D[foll]
          followers[foll] = true
          local target = lead.CFrame * off
          local p, o = target.Position, matrixOrient(target._m)
          local cur = fd.props.Position
          if not fd.welded then fd.welded = true syncPart(foll) end
          if math.abs(cur.X - p.X) + math.abs(cur.Y - p.Y) + math.abs(cur.Z - p.Z) > 1e-4 or fd.props.Orientation ~= o then
            fd.props.Position = p fd.props.Orientation = o
            if fd.hosted then H.partMove(fd.id, p.X, p.Y, p.Z, o.X, o.Y, o.Z) end
          end
        end
      end
    end
    for inst in pairs(Ex.wasWelded or {}) do
      if not followers[inst] and D[inst] and D[inst].welded then D[inst].welded = nil if not D[inst].destroyed then syncPart(inst) end end
    end
    Ex.wasWelded = followers
  end
  Ex.stepPhysics = function() stepJoints() stepMovers() end
end

----------------------------------------------------------------- lights, particles, decals, highlights, explosions
do
  local function seq(s, hex)
    local o = {}
    if typeof(s) == "ColorSequence" then for i, k in ipairs(s.Keypoints) do o[i] = { k.Time, "#" .. k.Value:ToHex() } end
    elseif typeof(s) == "NumberSequence" then for i, k in ipairs(s.Keypoints) do o[i] = { k.Time, k.Value } end
    elseif rawtype(s) == "number" then o = { { 0, s }, { 1, s } } end
    return o
  end
  local function range(r) if rawtype(r) == "number" then return { r, r } end if rawtype(r) == "table" and r.Min then return { r.Min, r.Max } end return { 1, 1 } end
  local FX = {}
  FX.light = function(inst, d, pid)
    local p, cn = d.props, d.class.name
    local ok = H.light(d.id, pid or 0, pid and { color = "#" .. p.Color:ToHex(), brightness = p.Brightness, range = p.Range, enabled = p.Enabled, spot = cn ~= "PointLight", angle = p.Angle, face = p.Face and p.Face.Name })
    if ok == false and not Ex.warnedLights then Ex.warnedLights = true warn("Only 8 lights can shine at once here; the rest are off.") end
  end
  FX.emitter = function(inst, d, pid)
    local p, cn = d.props, d.class.name
    local cfg
    if cn == "ParticleEmitter" then
      cfg = { rate = p.Rate, life = range(p.Lifetime), speed = range(p.Speed), spread = math.max(p.SpreadAngle.X, p.SpreadAngle.Y), colors = seq(p.Color), sizes = seq(p.Size),
        trans = seq(p.Transparency), accel = { x = p.Acceleration.X, y = p.Acceleration.Y, z = p.Acceleration.Z }, drag = p.Drag, dir = p.EmissionDirection.Name, enabled = p.Enabled, glow = p.LightEmission > 0 }
    elseif cn == "Fire" then
      cfg = { rate = 45, life = { 0.5, 1 }, speed = { p.Heat * 0.4, p.Heat * 0.7 }, spread = 15, colors = { { 0, "#" .. p.Color:ToHex() }, { 1, "#" .. p.SecondaryColor:ToHex() } },
        sizes = { { 0, p.Size * 0.5 }, { 1, p.Size * 0.15 } }, trans = { { 0, 0 }, { 1, 0.9 } }, accel = { x = 0, y = p.Heat * 0.5, z = 0 }, dir = "Top", enabled = p.Enabled, glow = true, fromCenter = true }
    elseif cn == "Smoke" then
      cfg = { rate = 12, life = { 3, 5 }, speed = { p.RiseVelocity, p.RiseVelocity * 1.6 }, spread = 25, colors = { { 0, "#" .. p.Color:ToHex() }, { 1, "#" .. p.Color:ToHex() } },
        sizes = { { 0, p.Size }, { 1, p.Size * 3 } }, trans = { { 0, 1 - p.Opacity }, { 1, 1 } }, accel = { x = 0, y = 0, z = 0 }, dir = "Top", enabled = p.Enabled, fromCenter = true }
    elseif cn == "Sparkles" then
      cfg = { rate = 25, life = { 0.5, 1.2 }, speed = { 4, 8 }, spread = 180, colors = { { 0, "#" .. p.SparkleColor:ToHex() }, { 1, "#ffffff" } }, sizes = { { 0, 0.5 }, { 1, 0.1 } },
        trans = { { 0, 0 }, { 1, 1 } }, accel = { x = 0, y = 0, z = 0 }, dir = "Top", enabled = p.Enabled, glow = true, fromCenter = true }
    end
    H.emitter(d.id, pid or 0, pid and cfg or nil)
  end
  FX.decal = function(inst, d, pid)
    local p = d.props
    local cfg = pid and { face = p.Face.Name, url = p.Texture, transparency = p.Transparency, color = "#" .. p.Color3:ToHex() } or nil
    if cfg and d.class.name == "Texture" then cfg.tile = { p.StudsPerTileU, p.StudsPerTileV } end
    H.decal(d.id, pid or 0, cfg)
  end
  local function hlParts(inst, d)
    local a = d.props.Adornee or d.parent
    local ids = {}
    if not a or not D[a] then return ids end
    if isA(D[a].class, "BasePart") then if D[a].hosted then ids[1] = D[a].id end
    else for _, x in ipairs(descendants(a)) do if isA(D[x].class, "BasePart") and D[x].hosted then ids[#ids + 1] = D[x].id end end end
    return ids
  end
  FX.highlight = function(inst, d)
    local p = d.props
    local ids = hlParts(inst, d)
    H.highlight(d.id, ids, #ids > 0 and { fill = "#" .. p.FillColor:ToHex(), fillT = p.FillTransparency, outline = "#" .. p.OutlineColor:ToHex(), outlineT = p.OutlineTransparency, enabled = p.Enabled, onTop = p.DepthMode.Name == "AlwaysOnTop" } or nil)
  end
  local lightP = { Brightness = { 1, "number" }, Color = { c3(1, 1, 1), "Color3" }, Enabled = { true, "boolean" }, Range = { 8, "number" }, Shadows = { false, "boolean" } }
  class("Light", "Instance", { notCreatable = true, props = lightP })
  class("PointLight", "Light")
  class("SpotLight", "Light", { props = { Angle = { 90, "number" }, Face = { Enum.NormalId.Front, "EnumItem" } } })
  class("SurfaceLight", "Light", { props = { Angle = { 90, "number" }, Face = { Enum.NormalId.Front, "EnumItem" } } })
  class("ParticleEmitter", "Instance", { props = { Rate = { 20, "number" }, Lifetime = { NumberRange.new(5, 10), "any" }, Speed = { NumberRange.new(5), "any" },
    SpreadAngle = { v2(0, 0), "Vector2" }, Color = { ColorSequence.new(c3(1, 1, 1)), "ColorSequence" }, Size = { NumberSequence.new(1), "NumberSequence" },
    Transparency = { NumberSequence.new(0), "NumberSequence" }, Acceleration = { v3(), "Vector3" }, Drag = { 0, "number" }, EmissionDirection = { Enum.NormalId.Top, "EnumItem" },
    Enabled = { true, "boolean" }, LightEmission = { 0, "number" }, LightInfluence = { 1, "number" }, Texture = { "rbxasset://textures/particles/sparkles_main.dds", "string" },
    Rotation = { NumberRange.new(0), "any" }, RotSpeed = { NumberRange.new(0), "any" }, ZOffset = { 0, "number" }, LockedToPart = { false, "boolean" },
    Shape = { Enum.ParticleEmitterShape.Box, "EnumItem" }, Orientation = { Enum.ParticleOrientation.FacingCamera, "EnumItem" }, TimeScale = { 1, "number" }, Squash = { NumberSequence.new(0), "NumberSequence" } },
    methods = { Emit = function(self, n) local d = D[self] FX.emitter(self, d, d.fxPid) H.emit(d.id, n or 16) end, Clear = function() end } })
  class("Fire", "Instance", { props = { Color = { Color3.fromRGB(236, 139, 70), "Color3" }, SecondaryColor = { Color3.fromRGB(139, 80, 55), "Color3" }, Heat = { 9, "number" }, Size = { 5, "number" }, Enabled = { true, "boolean" }, TimeScale = { 1, "number" } } })
  class("Smoke", "Instance", { props = { Color = { c3(1, 1, 1), "Color3" }, Opacity = { 0.5, "number" }, RiseVelocity = { 1, "number" }, Size = { 1, "number" }, Enabled = { true, "boolean" }, TimeScale = { 1, "number" } } })
  class("Sparkles", "Instance", { props = { SparkleColor = { Color3.fromRGB(144, 25, 255), "Color3" }, Enabled = { true, "boolean" }, TimeScale = { 1, "number" } } })
  class("Decal", "Instance", { props = { Texture = { "", "string" }, Face = { Enum.NormalId.Front, "EnumItem" }, Transparency = { 0, "number" }, Color3 = { c3(1, 1, 1), "Color3" }, ZIndex = { 1, "number" } } })
  class("Texture", "Decal", { props = { StudsPerTileU = { 2, "number" }, StudsPerTileV = { 2, "number" }, OffsetStudsU = { 0, "number" }, OffsetStudsV = { 0, "number" } } })
  class("Highlight", "Instance", { props = { Adornee = { NIL, "Instance?" }, FillColor = { c3(1, 0, 0), "Color3" }, FillTransparency = { 0.5, "number" }, OutlineColor = { c3(1, 1, 1), "Color3" },
    OutlineTransparency = { 0, "number" }, DepthMode = { Enum.HighlightDepthMode.AlwaysOnTop, "EnumItem" }, Enabled = { true, "boolean" } } })
  local kind = { PointLight = "light", SpotLight = "light", SurfaceLight = "light", ParticleEmitter = "emitter", Fire = "emitter", Smoke = "emitter", Sparkles = "emitter", Decal = "decal", Texture = "decal", Highlight = "highlight" }
  for cn, k in pairs(kind) do
    createdHooks[cn] = function(inst, d) d.fx = k reg.fx[inst] = true end
    changedHooks[cn] = function(inst, d) d.fxDirty = true end
  end
  Ex.stepFx = function()
    for inst in pairs(reg.fx) do
      local d = D[inst]
      if not d then reg.fx[inst] = nil
      elseif d.destroyed then
        reg.fx[inst] = nil
        if d.fx == "highlight" then H.highlight(d.id, {}, nil) else FX[d.fx](inst, d, nil) end
      elseif d.fx == "highlight" then
        local ids = hlParts(inst, d)
        local k = table.concat(ids, ",")
        if k ~= d.fxKey or d.fxDirty then d.fxKey = k d.fxDirty = false FX.highlight(inst, d) end
      else
        local part = hostedPartOf(inst)
        local pid = part and D[part].id or nil
        if pid ~= d.fxPid or d.fxDirty then d.fxPid = pid d.fxDirty = false FX[d.fx](inst, d, pid) end
      end
    end
  end
  -- Explosion: blows up as soon as it's put in the Workspace
  class("Explosion", "Instance", { props = { Position = { v3(), "Vector3" }, BlastRadius = { 4, "number" }, BlastPressure = { 500000, "number" }, DestroyJointRadiusPercent = { 1, "number" },
    ExplosionType = { Enum.ExplosionType.Craters, "EnumItem" }, Visible = { true, "boolean" }, TimeScale = { 1, "number" } }, events = { Hit = true } })
  Ex.boom = function(inst, d)
    d.boomed = true
    task.defer(function()
      local p = d.props
      local c, r = p.Position, math.max(0.1, p.BlastRadius)
      if p.Visible then H.effect("explosion", c.X, c.Y, c.Z, r) nextId = nextId + 1 H.soundPlay(nextId, "blockhaven://explosion", 0.6, false, 1, 0, nil) end
      local hits = d.signals.Hit
      for _, x in ipairs(descendants(workspace_)) do
        local xd = D[x]
        if isA(xd.class, "BasePart") and not xd.char and xd.hosted then
          local dist = (x.Position - c).Magnitude
          if dist <= r then
            if hits then hits:Fire(x, dist) end
            if not xd.props.Anchored then
              local dir = (x.Position - c)
              dir = dir.Magnitude > 0.01 and dir.Unit or v3(0, 1, 0)
              local push = math.min(150, p.BlastPressure / 5000) * (1 - dist / r * 0.5)
              local v = (xd.vel or v3()) + dir * push + v3(0, push * 0.3, 0)
              xd.vel = v H.partVel(xd.id, v.X, v.Y, v.Z)
            end
          end
        end
      end
      -- you
      local dist = (playerPos - c).Magnitude
      if dist <= r then
        if hits then hits:Fire(rootPart, dist) end
        if dist <= r * p.DestroyJointRadiusPercent and p.DestroyJointRadiusPercent > 0 then humanoid.Health = 0 end
        local dir = (playerPos - c)
        dir = dir.Magnitude > 0.01 and dir.Unit or v3(0, 1, 0)
        local push = math.min(120, p.BlastPressure / 6000)
        H.playerVel(dir.X * push, math.max(30, dir.Y * push + 30), dir.Z * push)
      end
      task.delay(1, function() if D[inst] and not D[inst].destroyed then inst:Destroy() end end)
    end)
  end
  -- shapes from meshes (SpecialMesh MeshType Sphere / Cylinder / Wedge change how the part looks and collides)
  class("DataModelMesh", "Instance", { notCreatable = true, props = { Scale = { v3(1, 1, 1), "Vector3" }, Offset = { v3(), "Vector3" }, VertexColor = { v3(1, 1, 1), "Vector3" } } })
  class("FileMesh", "DataModelMesh", { notCreatable = true, props = { MeshId = { "", "string" }, TextureId = { "", "string" } } })
  class("SpecialMesh", "FileMesh", { props = { MeshType = { Enum.MeshType.Head, "EnumItem" } } })
  class("BlockMesh", "DataModelMesh")
  class("CylinderMesh", "DataModelMesh")
  changedHooks.DataModelMesh = function(inst, d) local par = d.parent if par and isA(D[par].class, "BasePart") then syncPart(par) end end
  -- these exist so scripts using them don't break (they aren't drawn)
  for _, n in ipairs({ "Beam", "Trail", "SelectionBox", "SelectionSphere", "BoxHandleAdornment", "SphereHandleAdornment", "CylinderHandleAdornment", "LineHandleAdornment", "ConeHandleAdornment",
    "SurfaceAppearance", "ForceField", "Atmosphere", "Sky", "BloomEffect", "BlurEffect", "ColorCorrectionEffect", "SunRaysEffect", "DepthOfFieldEffect", "Clouds", "WrapLayer", "WrapTarget",
    "Accessory", "Hat", "Shirt", "Pants", "ShirtGraphic", "BodyColors", "CharacterMesh", "HumanoidDescription", "Seat", "VehicleSeat", "Dialog", "DialogChoice", "PathfindingModifier", "PathfindingLink" }) do
    if not classes[n] then class(n, "Instance", { props = { Enabled = { true, "boolean" }, Color = { c3(1, 1, 1), "any" }, Attachment0 = { NIL, "Instance?" }, Attachment1 = { NIL, "Instance?" },
      Adornee = { NIL, "Instance?" }, Visible = { true, "boolean" }, Transparency = { 0, "number" }, Texture = { "", "string" }, Width0 = { 1, "number" }, Width1 = { 1, "number" },
      Lifetime = { 2, "number" }, Size = { v3(1, 1, 1), "any" }, Intensity = { 1, "number" }, Brightness = { 1, "number" }, Contrast = { 0, "number" }, Saturation = { 0, "number" },
      TintColor = { c3(1, 1, 1), "Color3" }, Density = { 0.3, "number" }, Cover = { 0.5, "number" }, SkyboxBk = { "", "string" }, SkyboxDn = { "", "string" }, SkyboxFt = { "", "string" },
      SkyboxLf = { "", "string" }, SkyboxRt = { "", "string" }, SkyboxUp = { "", "string" }, ShirtTemplate = { "", "string" }, PantsTemplate = { "", "string" }, Graphic = { "", "string" },
      Disabled = { false, "boolean" }, Occupant = { NIL, "Instance?" }, InitialPrompt = { "", "string" }, AttachmentPoint = { cf(), "CFrame" } } }) end
  end
  class("Seat", "BasePart", { props = { Occupant = { NIL, "Instance?" }, Disabled = { false, "boolean" } }, methods = { Sit = function() end } })
  class("VehicleSeat", "Seat", { props = { MaxSpeed = { 25, "number" }, Throttle = { 0, "number" }, Steer = { 0, "number" }, Torque = { 10, "number" }, TurnSpeed = { 1, "number" } } })
  class("Team", "Instance", { props = { TeamColor = { BrickColor.new("White"), "any" }, AutoAssignable = { true, "boolean" } },
    methods = { GetPlayers = function(self) if D[player].props.Team == self then return { player } end return {} end }, events = { PlayerAdded = true, PlayerRemoved = true } })
end

----------------------------------------------------------------- clicking parts, proximity prompts
do
  class("ClickDetector", "Instance", { props = { MaxActivationDistance = { 32, "number" }, CursorIcon = { "", "string" } },
    events = { MouseClick = true, RightMouseClick = true, MouseHoverEnter = true, MouseHoverLeave = true } })
  createdHooks.ClickDetector = function(inst) reg.click[inst] = true end
  local function detectorFor(part)
    local p = part
    while p and p ~= workspace_ do
      local c = p:FindFirstChildOfClass("ClickDetector")
      if c then return c, p end
      p = D[p].parent
    end
  end
  local function inReach(det, part)
    local d = D[det]
    local p = part:IsA("BasePart") and part.Position or part:GetPivot().Position
    return (p - playerPos).Magnitude <= d.props.MaxActivationDistance + 2
  end
  local hovered = nil
  Ex.clickTarget = function()
    if not next(reg.click) or not mouseObj then return nil end
    local t = mouseObj.Target
    if not t then return nil end
    local det = detectorFor(t)
    if det and inReach(det, t) then return det end
    return nil
  end
  Ex.stepClick = function()
    if not next(reg.click) then return end
    local det = Ex.clickTarget()
    if det ~= hovered then
      if hovered and D[hovered] and D[hovered].signals.MouseHoverLeave then D[hovered].signals.MouseHoverLeave:Fire(player) end
      hovered = det
      if det and D[det].signals.MouseHoverEnter then D[det].signals.MouseHoverEnter:Fire(player) end
      H.mouseIcon(det and "pointer" or (D[mouseObj].props.Icon or ""))
    end
  end

  class("ProximityPrompt", "Instance", { props = { ActionText = { "Interact", "string" }, ObjectText = { "", "string" }, KeyboardKeyCode = { Enum.KeyCode.E, "EnumItem" },
    GamepadKeyCode = { Enum.KeyCode.ButtonX, "EnumItem" }, HoldDuration = { 0, "number" }, MaxActivationDistance = { 10, "number" }, Enabled = { true, "boolean" },
    RequiresLineOfSight = { true, "boolean" }, ClickablePrompt = { true, "boolean" }, Exclusivity = { Enum.ProximityPromptExclusivity.OnePerButton, "EnumItem" },
    Style = { Enum.ProximityPromptStyle.Default, "EnumItem" }, UIOffset = { v2(), "Vector2" }, AutoLocalize = { true, "boolean" } },
    events = { Triggered = true, TriggerEnded = true, PromptShown = true, PromptHidden = true, PromptButtonHoldBegan = true, PromptButtonHoldEnded = true },
    methods = { InputHoldBegin = function(self) Ex.promptPress(self, true) end, InputHoldEnd = function(self) Ex.promptPress(self, false) end } })
  class("ProximityPromptService", "Instance", { notCreatable = true, props = { Enabled = { true, "boolean" }, MaxPromptsVisible = { 16, "number" } },
    events = { PromptTriggered = true, PromptTriggerEnded = true, PromptShown = true, PromptHidden = true, PromptButtonHoldBegan = true, PromptButtonHoldEnded = true } })
  createdHooks.ProximityPrompt = function(inst) reg.prompt[inst] = true end
  changedHooks.ProximityPrompt = function(inst, d) d.promptDirty = true end
  local shown, holding = nil, nil
  local function svcFire(name, ...) local s = game:FindFirstChildOfClass("ProximityPromptService") if s and D[s].signals[name] then D[s].signals[name]:Fire(...) end end
  local function fire(p, name, ...) local s = D[p].signals[name] if s then s:Fire(...) end svcFire(name == "Triggered" and "PromptTriggered" or name == "TriggerEnded" and "PromptTriggerEnded" or name, p, ...) end
  local function where(p)
    local par = D[p].parent
    if not par then return nil end
    local pd = D[par]
    if pd.class.name == "Attachment" then local pp = pd.parent if pp and D[pp].hosted then return par.WorldPosition, D[pp].id end return nil end
    if isA(pd.class, "BasePart") and pd.hosted then return par.Position, pd.id end
    if isA(pd.class, "Model") then local pp = pd.props.PrimaryPart or par:FindFirstChildWhichIsA("BasePart", true) if pp and D[pp].hosted then return pp.Position, D[pp].id end end
    return nil
  end
  local function send(p, d)
    local pp = d.props
    H.prompt(d.id, { adornee = d.adornee, action = pp.ActionText, object = pp.ObjectText, key = pp.KeyboardKeyCode.Name, hold = pp.HoldDuration, holding = holding ~= nil and holding.p == p })
  end
  Ex.promptPress = function(p, down)
    if p ~= shown then return end
    local d = D[p]
    if down then
      if d.props.HoldDuration <= 0 then fire(p, "Triggered", player) fire(p, "TriggerEnded", player)
      else holding = { p = p, t = now } fire(p, "PromptButtonHoldBegan", player) send(p, d) end
    elseif holding and holding.p == p then
      holding = nil fire(p, "PromptButtonHoldEnded", player) send(p, d)
    end
  end
  Ex.promptKey = function(name, down)
    if shown and D[shown].props.KeyboardKeyCode.Name == name then Ex.promptPress(shown, down) return true end
  end
  Ex.stepPrompts = function()
    if not next(reg.prompt) and not shown then return end
    local best, bestD, bestId
    for p in pairs(reg.prompt) do
      local d = D[p]
      if not d or d.destroyed then reg.prompt[p] = nil
      elseif d.props.Enabled and p:IsDescendantOf(workspace_) then
        local pos, pid = where(p)
        if pos then
          local dist = (pos - playerPos).Magnitude
          if dist <= d.props.MaxActivationDistance and (not bestD or dist < bestD) then best, bestD, bestId = p, dist, pid end
        end
      end
    end
    if best ~= shown then
      if shown and D[shown] then H.prompt(D[shown].id, nil) fire(shown, "PromptHidden") end
      if holding then holding = nil end
      shown = best
      if best then D[best].adornee = bestId send(best, D[best]) fire(best, "PromptShown", Enum.ProximityPromptInputType.Keyboard) end
    elseif shown then
      local d = D[shown]
      if d.promptDirty or d.adornee ~= bestId then d.promptDirty = false d.adornee = bestId send(shown, d) end
    end
    if holding and shown and now - holding.t >= D[shown].props.HoldDuration then
      local p = shown
      holding = nil
      fire(p, "Triggered", player) fire(p, "TriggerEnded", player) send(p, D[p])
    end
  end
end

----------------------------------------------------------------- tools and the backpack
do
  class("BackpackItem", "Instance", { notCreatable = true, props = { TextureId = { "", "string" } } })
  class("Tool", "BackpackItem", { props = { RequiresHandle = { true, "boolean" }, CanBeDropped = { true, "boolean" }, Enabled = { true, "boolean" }, ToolTip = { "", "string" },
    ManualActivationOnly = { false, "boolean" }, Grip = { cf(), "CFrame" } },
    events = { Activated = true, Deactivated = true, Equipped = true, Unequipped = true },
    methods = { Activate = function(self) signalOf(self, "Activated"):Fire() end, Deactivate = function(self) signalOf(self, "Deactivated"):Fire() end },
    get = { GripPos = function(self, d) return d.props.Grip.Position end } })
  class("HopperBin", "BackpackItem")
  class("Backpack", "Instance", { notCreatable = true })
  class("StarterGear", "Instance", { notCreatable = true })
  class("PlayerScripts", "Instance", { notCreatable = true })
  local equipped = nil
  local order = {}
  local function tools()
    local list = {}
    if not backpack then return list end
    for _, c in ipairs(D[backpack].children) do if isA(D[c].class, "BackpackItem") then list[#list + 1] = c end end
    for _, c in ipairs(D[character].children) do if isA(D[c].class, "BackpackItem") then list[#list + 1] = c end end
    for _, t in ipairs(list) do if not order[t] then Ex.toolN = (Ex.toolN or 0) + 1 order[t] = Ex.toolN end end
    table.sort(list, function(a, b) return order[a] < order[b] end)
    return list
  end
  local function setHeld(tool, on)
    for _, x in ipairs(descendants(tool)) do if isA(D[x].class, "BasePart") then D[x].held = on or nil syncPart(x) end end
  end
  local function equip(t)
    if equipped == t then return end
    if equipped then local old = equipped equipped = nil old.Parent = backpack end
    if t then t.Parent = character end
  end
  Ex.toggleTool = function(t) if not t or not D[t] then return end if equipped == t then equip(nil) else equip(t) end end
  classes.Humanoid.methods.EquipTool = function(self, t) if self == humanoid then equip(t) end end
  classes.Humanoid.methods.UnequipTools = function(self) if self == humanoid then equip(nil) end end
  local lastBar = ""
  Ex.stepTools = function()
    if not character then return end
    local list = tools()
    -- which tool is in the character now
    local inChar = nil
    for _, t in ipairs(list) do if D[t].parent == character then if inChar then t.Parent = backpack else inChar = t end end end
    if inChar ~= equipped then
      if equipped and D[equipped] then setHeld(equipped, false) local s = D[equipped].signals.Unequipped if s then s:Fire() end end
      equipped = inChar
      if equipped then setHeld(equipped, true) local s = D[equipped].signals.Equipped if s then s:Fire(mouseObj) end end
    end
    -- hold the handle in your right hand
    if equipped then
      local h = equipped:FindFirstChild("Handle")
      if h and isA(D[h].class, "BasePart") then
        local target = rootPart.CFrame * CFrame.new(0.75, -0.2, -0.55) * CFrame.Angles(-math.pi / 2, 0, 0) * D[equipped].props.Grip:Inverse()
        local hd = D[h]
        local p, o = target.Position, matrixOrient(target._m)
        hd.props.Position = p hd.props.Orientation = o
        if hd.hosted then H.partMove(hd.id, p.X, p.Y, p.Z, o.X, o.Y, o.Z) end
        -- the rest of the tool's parts follow the handle through their welds
      end
    end
    local parts = {}
    for i, t in ipairs(list) do parts[i] = { id = D[t].id, name = D[t].props.Name, eq = t == equipped } end
    local k = ""
    for _, e in ipairs(parts) do k = k .. e.id .. (e.eq and "*" or "") .. e.name .. ";" end
    if k ~= lastBar then lastBar = k H.hotbar(parts) end
  end
  Ex.toolKey = function(name)
    local n = ({ One = 1, Two = 2, Three = 3, Four = 4, Five = 5, Six = 6, Seven = 7, Eight = 8, Nine = 9 })[name]
    if not n then return end
    local t = tools()[n]
    if t then Ex.toggleTool(t) end
  end
  Ex.toolClick = function(down)
    if not equipped or not D[equipped].props.Enabled or D[equipped].props.ManualActivationOnly then return end
    local s = D[equipped].signals[down and "Activated" or "Deactivated"]
    if s then s:Fire() end
  end
  -- touching a tool lying in the world picks it up
  Ex.touched = function(part)
    local t = D[part].parent
    if t and D[t].class.name == "Tool" and part.Name == "Handle" and not t:IsDescendantOf(character) and backpack then t.Parent = backpack end
  end
  Ex.toolsReset = function() equipped = nil lastBar = "" end
end

----------------------------------------------------------------- more services
do
  -- CollectionService: tags on instances
  local tagged = {}
  local function tagSet(name) tagged[name] = tagged[name] or setmetatable({}, { __mode = "k" }) return tagged[name] end
  local added, removed = {}, {}
  local function sig(t, name) t[name] = t[name] or newSignal() return t[name] end
  local function addTag(inst, name) local s = tagSet(name) if not s[inst] then s[inst] = true D[inst].tags = D[inst].tags or {} D[inst].tags[name] = true sig(added, name):Fire(inst) end end
  local function removeTag(inst, name) local s = tagSet(name) if s[inst] then s[inst] = nil D[inst].tags[name] = nil sig(removed, name):Fire(inst) end end
  local function getTagged(name) local o = {} for inst in pairs(tagSet(name)) do if D[inst] and not D[inst].destroyed then o[#o + 1] = inst end end return o end
  local function getTags(inst) local o = {} for k in pairs(D[inst].tags or {}) do o[#o + 1] = k end return o end
  service("CollectionService", { methods = {
    AddTag = function(self, inst, name) addTag(inst, name) end, RemoveTag = function(self, inst, name) removeTag(inst, name) end,
    HasTag = function(self, inst, name) return tagSet(name)[inst] == true end, GetTagged = function(self, name) return getTagged(name) end,
    GetTags = function(self, inst) return getTags(inst) end, GetAllTags = function() local o = {} for k in pairs(tagged) do o[#o + 1] = k end return o end,
    GetInstanceAddedSignal = function(self, name) return sig(added, name) end, GetInstanceRemovedSignal = function(self, name) return sig(removed, name) end,
  } })
  classes.Instance.methods.AddTag = function(self, name) addTag(self, name) end
  classes.Instance.methods.RemoveTag = function(self, name) removeTag(self, name) end
  classes.Instance.methods.HasTag = function(self, name) return tagSet(name)[self] == true end
  classes.Instance.methods.GetTags = function(self) return getTags(self) end
  Ex.loadTags = function(inst, list) for _, t in ipairs(list) do addTag(inst, t) end end
  -- RunService:BindToRenderStep runs a function every frame (before RenderStepped connections)
  local bound = {}
  classes.RunService.methods.BindToRenderStep = function(self, name, pri, fn) bound[name] = signalOf(self, "RenderStepped"):Connect(fn) end
  classes.RunService.methods.UnbindFromRenderStep = function(self, name) if bound[name] then bound[name]:Disconnect() bound[name] = nil end end
  classes.RunService.methods.IsEdit = function() return false end
  -- PathfindingService: a straight path (there's no navigation mesh here)
  service("PathfindingService", { methods = { CreatePath = function()
    local path = { Status = Enum.PathStatus.NoPath, Blocked = newSignal(), Unblocked = newSignal(), _w = {} }
    function path:ComputeAsync(a, b)
      self._w = {}
      local steps = math.max(1, math.ceil((b - a).Magnitude / 4))
      for i = 0, steps do self._w[#self._w + 1] = { Position = a:Lerp(b, i / steps), Action = Enum.PathWaypointAction.Walk, Label = "" } end
      self.Status = Enum.PathStatus.Success
    end
    function path:GetWaypoints() return self._w end
    function path:CheckOcclusionAsync() return -1 end
    function path:Destroy() end
    return path
  end, FindPathAsync = function(self, a, b) local p = self:CreatePath() p:ComputeAsync(a, b) return p end } })
  service("TextService", { methods = {
    GetTextSize = function(self, text, size, font, frame) local w = #tostring(text) * size * 0.5 return v2(math.min(w, frame and frame.X or w), size * math.max(1, math.ceil(w / math.max(1, frame and frame.X or w)))) end,
    FilterStringAsync = function(self, text) return { GetNonChatStringForBroadcastAsync = function() return text end, GetNonChatStringForUserAsync = function() return text end, GetChatForUserAsync = function() return text end } end,
  } })
  service("PhysicsService", { methods = { RegisterCollisionGroup = function() end, CollisionGroupSetCollidable = function() end, CreateCollisionGroup = function() return 0 end,
    SetPartCollisionGroup = function(self, p, g) p.CollisionGroup = g end, GetRegisteredCollisionGroups = function() return {} end, CollisionGroupsAreCollidable = function() return true end,
    IsCollisionGroupRegistered = function() return true end, UnregisterCollisionGroup = function() end } })
  classes.BasePart.props.CollisionGroup = { "Default", "string" }
  classes.BasePart.props.CustomPhysicalProperties = { NIL, "any" }
  classes.BasePart.props.RootPriority = { 0, "number" }
  service("BadgeService", { methods = { AwardBadge = function() return false end, UserHasBadgeAsync = function() return false end, GetBadgeInfoAsync = function() return { Name = "", IsEnabled = false } end } })
  service("GroupService", { methods = { GetGroupsAsync = function() return {} end, GetGroupInfoAsync = function() return {} end } })
  service("MessagingService", { methods = { PublishAsync = function() end, SubscribeAsync = function() return { Disconnect = function() end } end } })
  service("MemoryStoreService", { methods = { GetSortedMap = function() local m = {} return { SetAsync = function(_, k, v) m[k] = v end, GetAsync = function(_, k) return m[k] end, RemoveAsync = function(_, k) m[k] = nil end, GetRangeAsync = function() return {} end } end,
    GetQueue = function() return { AddAsync = function() end, ReadAsync = function() return {} end, RemoveAsync = function() end } end } })
  service("LocalizationService", { props = { RobloxLocaleId = { "en-us", "string" }, SystemLocaleId = { "en-us", "string" } } })
  service("SocialService", { methods = { PromptGameInvite = function() end, CanSendGameInviteAsync = function() return false end } })
  service("VRService", { props = { VREnabled = { false, "boolean" } } })
  service("HapticService", { methods = { IsVibrationSupported = function() return false end, SetMotor = function() end } })
  service("TeleportService", { methods = { Teleport = function() warn("Teleporting to other games isn't possible here.") end, TeleportAsync = function() warn("Teleporting to other games isn't possible here.") end, GetLocalPlayerTeleportData = function() return nil end } })
  service("AssetService", { methods = { CreateEditableImage = function() error("EditableImage isn't available here", 2) end } })
  service("InsertService", { methods = { LoadAsset = function() error("Roblox assets can't be loaded here", 2) end } })
  service("TextChatService", { events = { MessageReceived = true, SendingMessage = true }, props = { ChatVersion = { Enum.ChatVersion.TextChatService, "EnumItem" } } })
  service("Selection", { methods = { Get = function() return {} end, Set = function() end } })
  classes.Players.methods.GetUserIdFromNameAsync = function(self, n) return n == D[player].props.Name and D[player].props.UserId or 0 end
  classes.Players.methods.GetNameFromUserIdAsync = function(self, id) return D[player].props.Name end
  classes.Players.methods.GetUserThumbnailAsync = function() return "", true end
  classes.Players.methods.CreateHumanoidModelFromDescription = function() return Instance.new("Model") end
  classes.Players.props.RespawnTime = { 5, "number" }
  classes.Players.props.CharacterAutoLoads = { true, "boolean" }
  classes.Player.props.AccountAge = { 365, "number" }
  classes.Player.props.MembershipType = { Enum.MembershipType.None, "EnumItem" }
  classes.Player.props.CameraMaxZoomDistance = { 40, "number" }
  classes.Player.props.CameraMinZoomDistance = { 0.5, "number" }
  classes.Player.props.CameraMode = { Enum.CameraMode.Classic, "EnumItem" }
  classes.Player.props.RespawnLocation = { NIL, "Instance?" }
  classes.Player.props.Neutral = { true, "boolean" }
  classes.Player.props.TeamColor = { BrickColor.new("White"), "any" }
  classes.Player.set = classes.Player.set or {}
  classes.Player.set.CameraMode = function(self, d, v) d.props.CameraMode = v H.camera(v.Name == "LockFirstPerson" and "first" or "default") end
  classes.Player.methods.GetRankInGroup = function() return 0 end
  classes.Player.methods.GetRoleInGroup = function() return "Guest" end
  classes.Player.methods.HasAppearanceLoaded = function() return true end
  classes.Player.methods.DistanceFromCharacter = function(self, p) return (playerPos - p).Magnitude end
  classes.Player.methods.GetFriendsOnline = function() return {} end
  classes.Player.methods.IsFriendsWith = function() return false end
  classes.Player.events.CharacterAppearanceLoaded = true
  classes.Player.events.Idled = true
  -- Humanoid extras (for your character and for NPCs)
  local hm = classes.Humanoid
  for k, v in pairs({ HipHeight = { 2, "number" }, AutoRotate = { true, "boolean" }, Sit = { false, "boolean" }, PlatformStand = { false, "boolean" }, Jump = { false, "boolean" },
    MaxSlopeAngle = { 89, "number" }, RigType = { Enum.HumanoidRigType.R15, "EnumItem" }, DisplayDistanceType = { Enum.HumanoidDisplayDistanceType.Viewer, "EnumItem" },
    HealthDisplayType = { Enum.HumanoidHealthDisplayType.DisplayWhenDamaged, "EnumItem" }, NameDisplayDistance = { 100, "number" }, BreakJointsOnDeath = { true, "boolean" },
    RequiresNeck = { true, "boolean" }, AutoJumpEnabled = { true, "boolean" }, WalkToPoint = { v3(), "Vector3" }, WalkToPart = { NIL, "Instance?" }, EvaluateStateMachine = { true, "boolean" } }) do hm.props[k] = v end
  hm.events.MoveToFinished = true hm.events.Swimming = true hm.events.FreeFalling = true hm.events.Climbing = true hm.events.Seated = true
  hm.get.MoveDirection = function(self) if self ~= humanoid then return v3() end local v = v3(playerVel.X, 0, playerVel.Z) if v.Magnitude < 0.5 then return v3() end return v.Unit end
  hm.get.FloorMaterial = function(self) return Enum.Material.Plastic end
  hm.methods.GetState = function(self) if self == humanoid then if D[self].dying then return Enum.HumanoidStateType.Dead end if Ex.swimming then return Enum.HumanoidStateType.Swimming end end return Enum.HumanoidStateType.Running end
  hm.methods.GetAppliedDescription = function() return Instance.new("HumanoidDescription") end
  hm.methods.ApplyDescription = function() end
  hm.methods.SetStateEnabled = function() end
  hm.methods.GetStateEnabled = function() return true end
  hm.methods.GetAccessories = function() return {} end
  hm.methods.AddAccessory = function() end
  hm.methods.RemoveAccessories = function() end
  hm.methods.GetLimb = function() return Enum.Limb.Unknown end
  hm.methods.Move = function() end
  hm.set.Jump = function(self, d, v) d.props.Jump = v end
  -- NPC MoveTo: walk the humanoid's model toward a point (straight line, no gravity)
  hm.methods.MoveTo = function(self, pos, part)
    local d = D[self]
    if self == humanoid then return end
    d.moveTarget = pos d.movePart = part d.moveStart = now
    reg.npc[self] = true
  end
  Ex.stepNpcs = function(dt)
    for h in pairs(reg.npc) do
      local d = D[h]
      if not d or d.destroyed or not d.moveTarget then reg.npc[h] = nil
      else
        local model = d.parent
        if not model or not isA(D[model].class, "Model") or d.props.Health <= 0 then reg.npc[h] = nil
        else
          local target = d.movePart and D[d.movePart] and (d.moveTarget + d.movePart.Position) or d.moveTarget
          local pivot = model:GetPivot()
          local flat = v3(target.X - pivot.X, 0, target.Z - pivot.Z)
          local dist = flat.Magnitude
          local step = d.props.WalkSpeed * 0.625 * dt
          local function finish(ok) d.moveTarget = nil reg.npc[h] = nil local s = d.signals.MoveToFinished if s then s:Fire(ok) end end
          if dist <= math.max(step, 0.4) then
            model:PivotTo(CFrame.new(target.X, pivot.Y, target.Z) * pivot.Rotation) finish(true)
          elseif now - d.moveStart > 8 then finish(false)
          else
            local dir = flat.Unit
            local np = v3(pivot.X, pivot.Y, pivot.Z) + dir * step
            model:PivotTo(d.props.AutoRotate and CFrame.lookAt(np, np + dir) or (CFrame.new(np) * pivot.Rotation))
          end
        end
      end
    end
  end
end

----------------------------------------------------------------- hooks from the first half
Ex.created = function(inst, d)
  local f = hookFor(createdHooks, d.class)
  if f then f(inst, d) end
end
Ex.changed = function(inst, d, k)
  if d.gui then guiForward(inst, k) end
  if isA(d.class, "BasePart") then
    if (k == "Position" or k == "CFrame" or k == "Orientation" or k == "Rotation") and d.hosted then
      local p, o = d.props.Position, d.props.Orientation
      H.partMove(d.id, p.X, p.Y, p.Z, o.X, o.Y, o.Z)
    elseif k ~= "Name" then syncPart(inst) end
  end
  local f = hookFor(changedHooks, d.class)
  if f then f(inst, d, k) end
end
local HOVER = { MouseEnter = true, MouseLeave = true, MouseMoved = true, InputBegan = true, InputEnded = true, InputChanged = true, MouseWheelForward = true, MouseWheelBackward = true }
Ex.listen = function(inst, d, name)
  if HOVER[name] and isA(d.class, "GuiObject") then d.listen = true if d.gui then H.guiSet(d.id, { _listen = true }) end end
  if (name == "Touched" or name == "TouchEnded") and isA(d.class, "BasePart") and not d.char then d.watch = true if d.hosted then H.watchTouch(d.id, true) end end
end
Ex.reparented = function(inst, old, new)
  local d = D[inst]
  guiSync(inst)
  if d.class.name == "Explosion" and not d.boomed and inst:IsDescendantOf(workspace_) then Ex.boom(inst, d) end
  if isA(d.class, "DataModelMesh") then
    if old and D[old] and isA(D[old].class, "BasePart") then syncPart(old) end
    if new and isA(D[new].class, "BasePart") then syncPart(new) end
  end
  if d.class.name == "Sound" and d.props.Playing and not new then H.soundStop(d.id) d.props.Playing = false end
end
Ex.destroying = function(inst, d)
  if d.class.name == "Sound" then
    if d.props.PlayOnRemove then nextId = nextId + 1 H.soundPlay(nextId, d.props.SoundId, d.props.Volume, false, d.props.PlaybackSpeed, 0, nil) end
    H.soundStop(d.id)
  end
end
function __touchPart(id, otherId, began)
  local a, b = byId[id], byId[otherId]
  if not a or not b or not D[a] or D[a].destroyed then return end
  if not D[a].props.CanTouch or (D[b].props.CanTouch == false) then return end
  local s = D[a].signals[began and "Touched" or "TouchEnded"]
  if s then s:Fire(b) end
end

-- start-up: PlayerGui, Backpack, camera, terrain, mouse
Ex.boot = function()
  playerGui = newInstance("PlayerGui") D[playerGui].props.Name = "PlayerGui"
  backpack = newInstance("Backpack") D[backpack].props.Name = "Backpack"
  local gear = newInstance("StarterGear") D[gear].props.Name = "StarterGear"
  local ps = newInstance("PlayerScripts") D[ps].props.Name = "PlayerScripts"
  for _, x in ipairs({ backpack, playerGui, gear, ps }) do D[x].parent = player table.insert(D[player].children, x) end
  camera_ = newInstance("Camera") D[camera_].props.Name = "Camera" D[camera_].props.CameraSubject = humanoid
  terrain = newInstance("Terrain") D[terrain].props.Name = "Terrain"
  for _, x in ipairs({ camera_, terrain }) do D[x].parent = workspace_ table.insert(D[workspace_].children, x) end
  mouseObj = newInstance("Mouse") D[mouseObj].props.Name = "Mouse"
  local an = newInstance("Animator") D[an].props.Name = "Animator" D[an].parent = humanoid table.insert(D[humanoid].children, an)
  game:GetService("UserInputService") game:GetService("ContextActionService") game:GetService("SoundService") game:GetService("StarterPack")
  -- parts saved with tags (Studio "Tags" attribute)
  for _, x in ipairs(descendants(game)) do local t = D[x].attrs and D[x].attrs.__tags if rawtype(t) == "string" then Ex.loadTags(x, string.split(t, ",")) D[x].attrs.__tags = nil end end
end
local function copyStarter()
  local sg = game:FindFirstChildOfClass("StarterGui")
  if sg then for _, c in ipairs(D[sg].children) do if D[c].props.Archivable ~= false then local cl = c:Clone() if cl then D[cl].fromStarter = true cl.Parent = playerGui end end end end
end
local function copyPack()
  local sp = game:FindFirstChildOfClass("StarterPack")
  if sp then for _, c in ipairs(D[sp].children) do local cl = c:Clone() if cl then cl.Parent = backpack end end end
end
Ex.started = function()
  copyStarter()
  copyPack()
  -- Sounds saved with Playing on start playing
  for _, x in ipairs(descendants(game)) do
    local d = D[x]
    if d.class.name == "Sound" and d.props.Playing and not reg.sound[x] and (x:IsDescendantOf(workspace_) or x:IsDescendantOf(game:GetService("SoundService"))) then d.props.Playing = false x:Play() end
  end
end
Ex.respawned = function()
  -- like Roblox: GUIs with ResetOnSpawn come back fresh, and you get your starter tools again
  local again = {}
  for _, c in ipairs(children(playerGui)) do
    local d = D[c]
    if d.fromStarter and isA(d.class, "LayerCollector") and d.props.ResetOnSpawn then again[d.props.Name] = true c:Destroy() end
  end
  local sg = game:FindFirstChildOfClass("StarterGui")
  if sg then for _, c in ipairs(D[sg].children) do if again[D[c].props.Name] then local cl = c:Clone() if cl then D[cl].fromStarter = true cl.Parent = playerGui end end end end
  for _, c in ipairs(children(backpack)) do c:Destroy() end
  for _, c in ipairs(children(character)) do if isA(D[c].class, "BackpackItem") then c:Destroy() end end
  Ex.toolsReset()
  copyPack()
end

-- every frame, before scripts run
Ex.stepBefore = function(dt, info)
  frameNo = frameNo + 1
  local c = info.cam
  if rawtype(c) == "table" and c[1] then
    cam.pos = v3(c[1], c[2], c[3])
    cam.m = { c[4], c[5], c[6], c[7], c[8], c[9], c[10], c[11], c[12] }
  end
  cam.fov = tonumber(info.fov) or cam.fov
  cam.vw = tonumber(info.vw) or cam.vw cam.vh = tonumber(info.vh) or cam.vh
  ms.x = tonumber(info.mx) or ms.x ms.y = tonumber(info.my) or ms.y
  ms.dx = tonumber(info.mdx) or 0 ms.dy = tonumber(info.mdy) or 0
  if rawtype(info.vel) == "table" then playerVel = v3(info.vel[1], info.vel[2], info.vel[3]) end
  if info.face then playerYaw = info.face + math.pi end
  Ex.swimming = info.swim == true
  local uis = game:FindFirstChildOfClass("UserInputService")
  if ms.dx ~= 0 or ms.dy ~= 0 then
    if mouseObj and D[mouseObj].signals.Move then D[mouseObj].signals.Move:Fire() end
    if uis and D[uis].signals.InputChanged then D[uis].signals.InputChanged:Fire({ UserInputType = Enum.UserInputType.MouseMovement, KeyCode = Enum.KeyCode.Unknown, Position = v3(ms.x, ms.y, 0), Delta = v3(ms.dx, ms.dy, 0), UserInputState = Enum.UserInputState.Change }, false) end
  end
  local w = tonumber(info.wheel) or 0
  if w ~= 0 then
    if mouseObj then local s = D[mouseObj].signals[w > 0 and "WheelForward" or "WheelBackward"] if s then s:Fire() end end
    if uis and D[uis].signals.InputChanged then D[uis].signals.InputChanged:Fire({ UserInputType = Enum.UserInputType.MouseWheel, KeyCode = Enum.KeyCode.Unknown, Position = v3(ms.x, ms.y, w), Delta = v3(0, 0, w), UserInputState = Enum.UserInputState.Change }, false) end
  end
end
-- every frame, after scripts ran
Ex.stepAfter = function(dt)
  Ex.stepNpcs(dt)
  Ex.stepTools()
  Ex.stepPhysics()
  Ex.stepFx()
  Ex.stepPrompts()
  Ex.stepClick()
  if frameNo % 10 == 0 then Ex.bbRefresh() end
end
-- keys and mouse buttons
Ex.key = function(name, down, input)
  if mouseObj then
    if name == "MouseButton1" or name == "MouseButton2" then
      local b = name == "MouseButton1" and "Button1" or "Button2"
      local s = D[mouseObj].signals[b .. (down and "Down" or "Up")]
      if s then s:Fire() end
      if name == "MouseButton1" then Ex.toolClick(down) end
      if not down then
        local det = Ex.clickTarget()
        if det then local s2 = D[det].signals[name == "MouseButton1" and "MouseClick" or "RightMouseClick"] if s2 then s2:Fire(player) end end
      end
    else
      local s = D[mouseObj].signals[down and "KeyDown" or "KeyUp"]
      if s and #name == 1 then s:Fire(name:lower()) end
    end
  end
  if name ~= "MouseButton1" and name ~= "MouseButton2" then
    Ex.promptKey(name, down)
    if down then Ex.toolKey(name) end
  end
  Ex.actions(name, down, input)
end
`;

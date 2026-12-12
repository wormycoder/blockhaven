// The Lua side of Advanced-mode scripting: a Roblox-style object model built on top of the engine.
// It talks to JavaScript through the __host table, and JavaScript calls the __boot/__step/__touch/... functions.
export const LUA_PRELUDE = String.raw`
local H = __host
__host = nil
local unpack = table.unpack
local rawtype = type
local Ex = {}   -- hooks filled in by the second half of the prelude (luau-prelude-more.js)

----------------------------------------------------------------- output
local function fmtArgs(...)
  local n = select("#", ...)
  local t = {}
  for i = 1, n do t[i] = tostring((select(i, ...))) end
  return table.concat(t, " ")
end
print = function(...) H.print("print", fmtArgs(...)) end
warn = function(...) H.print("warning", fmtArgs(...)) end
local function report(err) H.print("error", tostring(err)) end

----------------------------------------------------------------- extra std helpers (Luau has these)
function math.clamp(x, a, b) if x < a then return a elseif x > b then return b end return x end
function math.sign(x) if x > 0 then return 1 elseif x < 0 then return -1 end return 0 end
function math.round(x) return math.floor(x + 0.5) end
function math.lerp(a, b, t) return a + (b - a) * t end
function math.noise(x, y, z) x = x or 0; y = y or 0; z = z or 0; return (math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) % 1 * 2 - 1 end
function string.split(s, sep)
  sep = sep or ","
  local out, start = {}, 1
  if sep == "" then for c in s:gmatch(".") do out[#out + 1] = c end return out end
  while true do
    local i, j = string.find(s, sep, start, true)
    if not i then out[#out + 1] = s:sub(start); break end
    out[#out + 1] = s:sub(start, i - 1); start = j + 1
  end
  return out
end
function table.find(t, v, init) for i = init or 1, #t do if t[i] == v then return i end end return nil end
function table.clear(t) for k in pairs(t) do t[k] = nil end end
function table.create(n, v) local t = {} for i = 1, n do t[i] = v end return t end
function table.freeze(t) return t end
function table.isfrozen() return false end
shared = {}

----------------------------------------------------------------- scheduler
local now = 0
local queue = {}
local function resume(co, ...)
  local ok, err = coroutine.resume(co, ...)
  if not ok then report(err) end
end
task = {}
function task.spawn(f, ...)
  local co = rawtype(f) == "thread" and f or coroutine.create(f)
  resume(co, ...)
  return co
end
function task.defer(f, ...)
  local co = rawtype(f) == "thread" and f or coroutine.create(f)
  queue[#queue + 1] = { co = co, at = now, args = table.pack(...) }
  return co
end
function task.delay(t, f, ...)
  local co = rawtype(f) == "thread" and f or coroutine.create(f)
  queue[#queue + 1] = { co = co, at = now + (tonumber(t) or 0), args = table.pack(...) }
  return co
end
function task.wait(t)
  local co, main = coroutine.running()
  if main then error("task.wait() can only be used inside a script", 2) end
  queue[#queue + 1] = { co = co, at = now + math.max(tonumber(t) or 0, 0), start = now }
  return coroutine.yield()
end
function task.cancel(co) for i = #queue, 1, -1 do if queue[i].co == co then table.remove(queue, i) end end end
wait = function(t) return task.wait(t or 0.03), now end
spawn = function(f) task.defer(f) end
delay = function(t, f) task.delay(t, f) end
tick = function() return H.clock() end
time = function() return now end
elapsedTime = time
local function runQueue()
  local due, keep = {}, {}
  for _, e in ipairs(queue) do if e.at <= now then due[#due + 1] = e else keep[#keep + 1] = e end end
  queue = keep
  table.sort(due, function(a, b) return a.at < b.at end)
  for _, e in ipairs(due) do
    if coroutine.status(e.co) == "suspended" then
      if e.args then resume(e.co, unpack(e.args, 1, e.args.n)) else resume(e.co, now - e.start, now) end
    end
  end
end

----------------------------------------------------------------- signals (events)
local Connection = {}
Connection.__index = Connection
function Connection:Disconnect()
  if not self.Connected then return end
  self.Connected = false
  local list = self._s._c
  for i, c in ipairs(list) do if c == self then table.remove(list, i) break end end
end
Connection.disconnect = Connection.Disconnect
local Signal = {}
Signal.__index = Signal
local typeOf = {}
typeOf[Signal] = "RBXScriptSignal"
typeOf[Connection] = "RBXScriptConnection"
local function newSignal() return setmetatable({ _c = {} }, Signal) end
function Signal:Connect(fn)
  if rawtype(fn) ~= "function" then error("Connect needs a function", 2) end
  local c = setmetatable({ Connected = true, _fn = fn, _s = self }, Connection)
  self._c[#self._c + 1] = c
  return c
end
function Signal:Once(fn) local c; c = self:Connect(function(...) c:Disconnect(); fn(...) end); return c end
function Signal:Wait()
  local co = coroutine.running()
  local c; c = self:Connect(function(...) c:Disconnect(); resume(co, ...) end)
  return coroutine.yield()
end
function Signal:Fire(...)
  local list = { unpack(self._c) }
  for _, c in ipairs(list) do if c.Connected then task.spawn(c._fn, ...) end end
end
Signal.connect = Signal.Connect
Signal.wait = Signal.Wait

function typeof(v)
  local mt = getmetatable(v)
  if rawtype(v) == "table" and mt and typeOf[mt] then return typeOf[mt] end
  return rawtype(v)
end

----------------------------------------------------------------- Vector3
local V3 = {}
typeOf[V3] = "Vector3"
local function v3(x, y, z) return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0 }, V3) end
local function isV3(v) return getmetatable(v) == V3 end
V3.__index = function(v, k)
  if k == "x" then return rawget(v, "X") elseif k == "y" then return rawget(v, "Y") elseif k == "z" then return rawget(v, "Z") end
  if k == "Magnitude" or k == "magnitude" then return math.sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z) end
  if k == "Unit" or k == "unit" then
    local m = math.sqrt(v.X * v.X + v.Y * v.Y + v.Z * v.Z)
    if m == 0 then return v3() end
    return v3(v.X / m, v.Y / m, v.Z / m)
  end
  local m = rawget(V3, k)
  if m ~= nil then return m end
  error(tostring(k) .. " is not a valid member of Vector3", 2)
end
V3.__newindex = function() error("Vector3 values can't be changed. Make a new one with Vector3.new()", 2) end
V3.__add = function(a, b) return v3(a.X + b.X, a.Y + b.Y, a.Z + b.Z) end
V3.__sub = function(a, b) return v3(a.X - b.X, a.Y - b.Y, a.Z - b.Z) end
V3.__mul = function(a, b)
  if rawtype(a) == "number" then return v3(a * b.X, a * b.Y, a * b.Z) end
  if rawtype(b) == "number" then return v3(a.X * b, a.Y * b, a.Z * b) end
  return v3(a.X * b.X, a.Y * b.Y, a.Z * b.Z)
end
V3.__div = function(a, b)
  if rawtype(b) == "number" then return v3(a.X / b, a.Y / b, a.Z / b) end
  return v3(a.X / b.X, a.Y / b.Y, a.Z / b.Z)
end
V3.__unm = function(a) return v3(-a.X, -a.Y, -a.Z) end
V3.__eq = function(a, b) if getmetatable(a) ~= getmetatable(b) then return false end return a.X == b.X and a.Y == b.Y and a.Z == b.Z end
V3.__tostring = function(a) return string.format("%g, %g, %g", a.X, a.Y, a.Z) end
function V3.Dot(a, b) return a.X * b.X + a.Y * b.Y + a.Z * b.Z end
function V3.Cross(a, b) return v3(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X) end
function V3.Lerp(a, b, t) return v3(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t, a.Z + (b.Z - a.Z) * t) end
function V3.FuzzyEq(a, b, e) e = e or 1e-5 return math.abs(a.X - b.X) <= e and math.abs(a.Y - b.Y) <= e and math.abs(a.Z - b.Z) <= e end
function V3.Abs(a) return v3(math.abs(a.X), math.abs(a.Y), math.abs(a.Z)) end
function V3.Floor(a) return v3(math.floor(a.X), math.floor(a.Y), math.floor(a.Z)) end
Vector3 = { new = v3, zero = v3(0, 0, 0), one = v3(1, 1, 1), xAxis = v3(1, 0, 0), yAxis = v3(0, 1, 0), zAxis = v3(0, 0, 1) }

----------------------------------------------------------------- Color3
local C3 = {}
typeOf[C3] = "Color3"
local function c3(r, g, b) return setmetatable({ R = r or 0, G = g or 0, B = b or 0 }, C3) end
C3.__index = function(c, k)
  if k == "r" then return rawget(c, "R") elseif k == "g" then return rawget(c, "G") elseif k == "b" then return rawget(c, "B") end
  local m = rawget(C3, k)
  if m ~= nil then return m end
  error(tostring(k) .. " is not a valid member of Color3", 2)
end
C3.__newindex = function() error("Color3 values can't be changed. Make a new one with Color3.new()", 2) end
C3.__eq = function(a, b) if getmetatable(a) ~= getmetatable(b) then return false end return a.R == b.R and a.G == b.G and a.B == b.B end
C3.__tostring = function(c) return string.format("%g, %g, %g", c.R, c.G, c.B) end
local function clamp01(x) return math.max(0, math.min(1, x)) end
function C3.ToHex(c) return string.format("%02x%02x%02x", math.floor(clamp01(c.R) * 255 + 0.5), math.floor(clamp01(c.G) * 255 + 0.5), math.floor(clamp01(c.B) * 255 + 0.5)) end
function C3.Lerp(a, b, t) return c3(a.R + (b.R - a.R) * t, a.G + (b.G - a.G) * t, a.B + (b.B - a.B) * t) end
function C3.ToHSV(c)
  local r, g, b = c.R, c.G, c.B
  local mx, mn = math.max(r, g, b), math.min(r, g, b)
  local h, d = 0, mx - mn
  if d > 0 then
    if mx == r then h = ((g - b) / d) % 6 elseif mx == g then h = (b - r) / d + 2 else h = (r - g) / d + 4 end
    h = h / 6
  end
  return h, mx == 0 and 0 or d / mx, mx
end
local function fromHex(hex)
  hex = tostring(hex):gsub("#", "")
  if #hex == 3 then hex = hex:sub(1, 1):rep(2) .. hex:sub(2, 2):rep(2) .. hex:sub(3, 3):rep(2) end
  local r, g, b = tonumber(hex:sub(1, 2), 16), tonumber(hex:sub(3, 4), 16), tonumber(hex:sub(5, 6), 16)
  return c3((r or 0) / 255, (g or 0) / 255, (b or 0) / 255)
end
Color3 = {
  new = function(r, g, b) return c3(r or 0, g or 0, b or 0) end,
  fromRGB = function(r, g, b) return c3((r or 0) / 255, (g or 0) / 255, (b or 0) / 255) end,
  fromHex = fromHex,
  fromHSV = function(h, s, v)
    local i = math.floor(h * 6); local f = h * 6 - i
    local p, q, t = v * (1 - s), v * (1 - f * s), v * (1 - (1 - f) * s)
    i = i % 6
    if i == 0 then return c3(v, t, p) elseif i == 1 then return c3(q, v, p) elseif i == 2 then return c3(p, v, t)
    elseif i == 3 then return c3(p, q, v) elseif i == 4 then return c3(t, p, v) end
    return c3(v, p, q)
  end,
}
BrickColor = {
  new = function(name)
    local map = { ["Bright red"] = "c4281c", ["Bright blue"] = "0d69ac", ["Bright green"] = "4b974b", ["Bright yellow"] = "f5cd30", ["Really black"] = "111111",
      ["White"] = "f2f3f3", ["Medium stone grey"] = "a3a2a5", ["Lime green"] = "00ff00", ["Really red"] = "ff0000", ["Really blue"] = "0000ff", ["New Yeller"] = "ffff00", ["Hot pink"] = "ff00bf" }
    local c = fromHex(map[name] or "a3a2a5")
    return { Name = name, Color = c }
  end,
  Random = function() return { Name = "Random", Color = Color3.fromHSV(math.random(), 0.7, 0.9) } end,
}

----------------------------------------------------------------- CFrame (position + rotation)
-- A CFrame is a position plus a 3x3 rotation matrix (stored row by row in m: r00 r01 r02 / r10 r11 r12 / r20 r21 r22).
-- The columns of the matrix are the part's right (X), up (Y) and back (Z) directions. LookVector is -Z, like Roblox.
local CF = {}
typeOf[CF] = "CFrame"
local function cfm(x, y, z, m) return setmetatable({ X = x or 0, Y = y or 0, Z = z or 0, _m = m }, CF) end
local function mmul(a, b)
  return {
    a[1] * b[1] + a[2] * b[4] + a[3] * b[7], a[1] * b[2] + a[2] * b[5] + a[3] * b[8], a[1] * b[3] + a[2] * b[6] + a[3] * b[9],
    a[4] * b[1] + a[5] * b[4] + a[6] * b[7], a[4] * b[2] + a[5] * b[5] + a[6] * b[8], a[4] * b[3] + a[5] * b[6] + a[6] * b[9],
    a[7] * b[1] + a[8] * b[4] + a[9] * b[7], a[7] * b[2] + a[8] * b[5] + a[9] * b[8], a[7] * b[3] + a[8] * b[6] + a[9] * b[9] }
end
local function mvec(m, x, y, z) return m[1] * x + m[2] * y + m[3] * z, m[4] * x + m[5] * y + m[6] * z, m[7] * x + m[8] * y + m[9] * z end
local function mT(m) return { m[1], m[4], m[7], m[2], m[5], m[8], m[3], m[6], m[9] } end
local I3 = { 1, 0, 0, 0, 1, 0, 0, 0, 1 }
local function rx(a) local c, s = math.cos(a), math.sin(a) return { 1, 0, 0, 0, c, -s, 0, s, c } end
local function ry(a) local c, s = math.cos(a), math.sin(a) return { c, 0, s, 0, 1, 0, -s, 0, c } end
local function rz(a) local c, s = math.cos(a), math.sin(a) return { c, -s, 0, s, c, 0, 0, 0, 1 } end
-- old helper (position + turn around the vertical axis) kept for the rest of this file
local function cf(x, y, z, yaw) return cfm(x, y, z, (yaw and yaw ~= 0) and ry(yaw) or I3) end
local function isCF(v) return getmetatable(v) == CF end
-- rotation matrix <-> quaternion (for smooth Lerp between two rotations)
local function toQuat(m)
  local tr = m[1] + m[5] + m[9]
  if tr > 0 then local s = math.sqrt(tr + 1) * 2 return (m[8] - m[6]) / s, (m[3] - m[7]) / s, (m[4] - m[2]) / s, 0.25 * s end
  if m[1] > m[5] and m[1] > m[9] then local s = math.sqrt(1 + m[1] - m[5] - m[9]) * 2 return 0.25 * s, (m[2] + m[4]) / s, (m[3] + m[7]) / s, (m[8] - m[6]) / s end
  if m[5] > m[9] then local s = math.sqrt(1 + m[5] - m[1] - m[9]) * 2 return (m[2] + m[4]) / s, 0.25 * s, (m[6] + m[8]) / s, (m[3] - m[7]) / s end
  local s = math.sqrt(1 + m[9] - m[1] - m[5]) * 2 return (m[3] + m[7]) / s, (m[6] + m[8]) / s, 0.25 * s, (m[4] - m[2]) / s
end
local function fromQuat(x, y, z, w)
  local n = math.sqrt(x * x + y * y + z * z + w * w); if n == 0 then return I3 end
  x, y, z, w = x / n, y / n, z / n, w / n
  return { 1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w),
    2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
    2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y) }
end
local function lookMatrix(lx, ly, lz, ux, uy, uz)
  local n = math.sqrt(lx * lx + ly * ly + lz * lz)
  if n < 1e-9 then return I3 end
  local zx, zy, zz = -lx / n, -ly / n, -lz / n               -- back
  ux, uy, uz = ux or 0, uy or 1, uz or 0
  local xx, xy, xz = uy * zz - uz * zy, uz * zx - ux * zz, ux * zy - uy * zx   -- right = up x back
  local xn = math.sqrt(xx * xx + xy * xy + xz * xz)
  if xn < 1e-6 then xx, xy, xz = 1, 0, 0 else xx, xy, xz = xx / xn, xy / xn, xz / xn end
  local yx, yy, yz = zy * xz - zz * xy, zz * xx - zx * xz, zx * xy - zy * xx   -- up = back x right
  return { xx, yx, zx, xy, yy, zy, xz, yz, zz }
end
CF.__index = function(c, k)
  local m = rawget(c, "_m")
  if k == "Position" or k == "p" then return v3(c.X, c.Y, c.Z) end
  if k == "x" then return c.X elseif k == "y" then return c.Y elseif k == "z" then return c.Z end
  if k == "LookVector" or k == "lookVector" then return v3(-m[3], -m[6], -m[9]) end
  if k == "RightVector" or k == "rightVector" or k == "XVector" then return v3(m[1], m[4], m[7]) end
  if k == "UpVector" or k == "upVector" or k == "YVector" then return v3(m[2], m[5], m[8]) end
  if k == "ZVector" then return v3(m[3], m[6], m[9]) end
  if k == "Rotation" then return cfm(0, 0, 0, m) end
  local f = rawget(CF, k)
  if f ~= nil then return f end
  error(tostring(k) .. " is not a valid member of CFrame", 2)
end
CF.__newindex = function() error("CFrame values can't be changed. Make a new one with CFrame.new()", 2) end
CF.__mul = function(a, b)
  if isV3(b) then local x, y, z = mvec(a._m, b.X, b.Y, b.Z) return v3(a.X + x, a.Y + y, a.Z + z) end
  if not isCF(b) then error("CFrame can only be multiplied by a CFrame or a Vector3", 2) end
  local x, y, z = mvec(a._m, b.X, b.Y, b.Z)
  return cfm(a.X + x, a.Y + y, a.Z + z, mmul(a._m, b._m))
end
CF.__add = function(a, b) return cfm(a.X + b.X, a.Y + b.Y, a.Z + b.Z, a._m) end
CF.__sub = function(a, b) return cfm(a.X - b.X, a.Y - b.Y, a.Z - b.Z, a._m) end
CF.__eq = function(a, b) if getmetatable(a) ~= getmetatable(b) then return false end for i = 1, 9 do if a._m[i] ~= b._m[i] then return false end end return a.X == b.X and a.Y == b.Y and a.Z == b.Z end
CF.__tostring = function(c) local m = c._m return string.format("%g, %g, %g, %g, %g, %g, %g, %g, %g, %g, %g, %g", c.X, c.Y, c.Z, m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9]) end
function CF.Inverse(c) local t = mT(c._m) local x, y, z = mvec(t, -c.X, -c.Y, -c.Z) return cfm(x, y, z, t) end
function CF.Lerp(a, b, t)
  local ax, ay, az, aw = toQuat(a._m)
  local bx, by, bz, bw = toQuat(b._m)
  local dot = ax * bx + ay * by + az * bz + aw * bw
  if dot < 0 then bx, by, bz, bw, dot = -bx, -by, -bz, -bw, -dot end
  local k0, k1 = 1 - t, t
  if dot < 0.9995 then local th = math.acos(dot) local s = math.sin(th) k0, k1 = math.sin((1 - t) * th) / s, math.sin(t * th) / s end
  return cfm(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t, a.Z + (b.Z - a.Z) * t, fromQuat(ax * k0 + bx * k1, ay * k0 + by * k1, az * k0 + bz * k1, aw * k0 + bw * k1))
end
function CF.ToWorldSpace(a, b) return a * b end
function CF.ToObjectSpace(a, b) return a:Inverse() * b end
function CF.PointToWorldSpace(c, v) return c * v end
function CF.PointToObjectSpace(c, v) return c:Inverse() * v end
function CF.VectorToWorldSpace(c, v) local x, y, z = mvec(c._m, v.X, v.Y, v.Z) return v3(x, y, z) end
function CF.VectorToObjectSpace(c, v) local x, y, z = mvec(mT(c._m), v.X, v.Y, v.Z) return v3(x, y, z) end
function CF.GetComponents(c) local m = c._m return c.X, c.Y, c.Z, m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9] end
CF.components = CF.GetComponents
function CF.ToEulerAnglesXYZ(c) local m = c._m return math.atan(-m[6], m[9]), math.asin(math.max(-1, math.min(1, m[3]))), math.atan(-m[2], m[1]) end
function CF.ToEulerAnglesYXZ(c) local m = c._m return math.asin(math.max(-1, math.min(1, -m[6]))), math.atan(m[3], m[9]), math.atan(m[4], m[5]) end
CF.ToOrientation = CF.ToEulerAnglesYXZ
function CF.ToAxisAngle(c)
  local x, y, z, w = toQuat(c._m)
  local angle = 2 * math.acos(math.max(-1, math.min(1, w)))
  local s = math.sqrt(1 - w * w)
  if s < 1e-6 then return v3(1, 0, 0), 0 end
  return v3(x / s, y / s, z / s), angle
end
function CF.FuzzyEq(a, b, e) e = e or 1e-5 for i = 1, 9 do if math.abs(a._m[i] - b._m[i]) > e then return false end end return math.abs(a.X - b.X) <= e and math.abs(a.Y - b.Y) <= e and math.abs(a.Z - b.Z) <= e end
function CF.Orthonormalize(c) return c end
local function fromAxisAngle(axis, angle)
  local u = axis.Unit
  local s = math.sin(angle / 2)
  return fromQuat(u.X * s, u.Y * s, u.Z * s, math.cos(angle / 2))
end
CFrame = {
  new = function(a, b, c, ...)
    local n = select("#", ...)
    if isV3(a) and isV3(b) then return cfm(a.X, a.Y, a.Z, lookMatrix(b.X - a.X, b.Y - a.Y, b.Z - a.Z)) end   -- CFrame.new(position, lookAt)
    if isV3(a) then return cfm(a.X, a.Y, a.Z, I3) end
    if n == 4 then local qx, qy, qz, qw = ... return cfm(a, b, c, fromQuat(qx, qy, qz, qw)) end
    if n == 9 then return cfm(a, b, c, { ... }) end
    return cfm(a or 0, b or 0, c or 0, I3)
  end,
  Angles = function(x, y, z) return cfm(0, 0, 0, mmul(mmul(rx(x or 0), ry(y or 0)), rz(z or 0))) end,
  fromEulerAnglesYXZ = function(x, y, z) return cfm(0, 0, 0, mmul(mmul(ry(y or 0), rx(x or 0)), rz(z or 0))) end,
  fromAxisAngle = function(axis, angle) return cfm(0, 0, 0, fromAxisAngle(axis, angle)) end,
  lookAt = function(at, target, up) return cfm(at.X, at.Y, at.Z, lookMatrix(target.X - at.X, target.Y - at.Y, target.Z - at.Z, up and up.X, up and up.Y, up and up.Z)) end,
  lookAlong = function(at, dir, up) return cfm(at.X, at.Y, at.Z, lookMatrix(dir.X, dir.Y, dir.Z, up and up.X, up and up.Y, up and up.Z)) end,
  fromMatrix = function(pos, vx, vy, vz)
    vz = vz or vx:Cross(vy)
    return cfm(pos.X, pos.Y, pos.Z, { vx.X, vy.X, vz.X, vx.Y, vy.Y, vz.Y, vx.Z, vy.Z, vz.Z })
  end,
  identity = cfm(0, 0, 0, I3),
}
CFrame.fromEulerAnglesXYZ = CFrame.Angles
CFrame.fromOrientation = CFrame.fromEulerAnglesYXZ
-- part Orientation (degrees, like Roblox: turned around Y, then X, then Z) <-> rotation matrix
local function orientMatrix(o) return mmul(mmul(ry(math.rad(o.Y)), rx(math.rad(o.X))), rz(math.rad(o.Z))) end
local function matrixOrient(m)
  local c = cfm(0, 0, 0, m)
  local x, y, z = c:ToOrientation()
  local function d(r) local v = math.floor(math.deg(r) * 1000 + 0.5) / 1000 if v == 0 then return 0 end return v end
  return v3(d(x), d(y), d(z))
end

----------------------------------------------------------------- Vector2, UDim, UDim2 (screen sizes and positions)
local V2 = {}
typeOf[V2] = "Vector2"
local function v2(x, y) return setmetatable({ X = x or 0, Y = y or 0 }, V2) end
local function isV2(v) return getmetatable(v) == V2 end
V2.__index = function(v, k)
  if k == "x" then return rawget(v, "X") elseif k == "y" then return rawget(v, "Y") end
  if k == "Magnitude" or k == "magnitude" then return math.sqrt(v.X * v.X + v.Y * v.Y) end
  if k == "Unit" or k == "unit" then local m = math.sqrt(v.X * v.X + v.Y * v.Y) if m == 0 then return v2() end return v2(v.X / m, v.Y / m) end
  local f = rawget(V2, k) if f ~= nil then return f end
  error(tostring(k) .. " is not a valid member of Vector2", 2)
end
V2.__newindex = function() error("Vector2 values can't be changed", 2) end
V2.__add = function(a, b) return v2(a.X + b.X, a.Y + b.Y) end
V2.__sub = function(a, b) return v2(a.X - b.X, a.Y - b.Y) end
V2.__mul = function(a, b)
  if rawtype(a) == "number" then return v2(a * b.X, a * b.Y) end
  if rawtype(b) == "number" then return v2(a.X * b, a.Y * b) end
  return v2(a.X * b.X, a.Y * b.Y)
end
V2.__div = function(a, b) if rawtype(b) == "number" then return v2(a.X / b, a.Y / b) end return v2(a.X / b.X, a.Y / b.Y) end
V2.__unm = function(a) return v2(-a.X, -a.Y) end
V2.__eq = function(a, b) if getmetatable(a) ~= getmetatable(b) then return false end return a.X == b.X and a.Y == b.Y end
V2.__tostring = function(a) return string.format("%g, %g", a.X, a.Y) end
function V2.Dot(a, b) return a.X * b.X + a.Y * b.Y end
function V2.Cross(a, b) return a.X * b.Y - a.Y * b.X end
function V2.Lerp(a, b, t) return v2(a.X + (b.X - a.X) * t, a.Y + (b.Y - a.Y) * t) end
function V2.Abs(a) return v2(math.abs(a.X), math.abs(a.Y)) end
function V2.Floor(a) return v2(math.floor(a.X), math.floor(a.Y)) end
function V2.Ceil(a) return v2(math.ceil(a.X), math.ceil(a.Y)) end
function V2.Max(a, b) return v2(math.max(a.X, b.X), math.max(a.Y, b.Y)) end
function V2.Min(a, b) return v2(math.min(a.X, b.X), math.min(a.Y, b.Y)) end
function V2.FuzzyEq(a, b, e) e = e or 1e-5 return math.abs(a.X - b.X) <= e and math.abs(a.Y - b.Y) <= e end
Vector2 = { new = v2, zero = v2(0, 0), one = v2(1, 1), xAxis = v2(1, 0), yAxis = v2(0, 1) }
function V3.Max(a, b) return v3(math.max(a.X, b.X), math.max(a.Y, b.Y), math.max(a.Z, b.Z)) end
function V3.Min(a, b) return v3(math.min(a.X, b.X), math.min(a.Y, b.Y), math.min(a.Z, b.Z)) end
function V3.Ceil(a) return v3(math.ceil(a.X), math.ceil(a.Y), math.ceil(a.Z)) end
function V3.Angle(a, b) local d = a:Dot(b) / (a.Magnitude * b.Magnitude) return math.acos(math.max(-1, math.min(1, d))) end

local UD = {}
typeOf[UD] = "UDim"
local function ud(s, o) return setmetatable({ Scale = s or 0, Offset = o or 0 }, UD) end
UD.__index = function(_, k) error(tostring(k) .. " is not a valid member of UDim", 2) end
UD.__add = function(a, b) return ud(a.Scale + b.Scale, a.Offset + b.Offset) end
UD.__sub = function(a, b) return ud(a.Scale - b.Scale, a.Offset - b.Offset) end
UD.__eq = function(a, b) if getmetatable(a) ~= getmetatable(b) then return false end return a.Scale == b.Scale and a.Offset == b.Offset end
UD.__tostring = function(u) return string.format("%g, %g", u.Scale, u.Offset) end
UDim = { new = ud }

local U2 = {}
typeOf[U2] = "UDim2"
local function u2(xs, xo, ys, yo) return setmetatable({ X = ud(xs, xo), Y = ud(ys, yo) }, U2) end
local function isU2(v) return getmetatable(v) == U2 end
U2.__index = function(u, k)
  if k == "Width" then return rawget(u, "X") elseif k == "Height" then return rawget(u, "Y") end
  local f = rawget(U2, k) if f ~= nil then return f end
  error(tostring(k) .. " is not a valid member of UDim2", 2)
end
U2.__newindex = function() error("UDim2 values can't be changed. Make a new one with UDim2.new()", 2) end
U2.__add = function(a, b) return u2(a.X.Scale + b.X.Scale, a.X.Offset + b.X.Offset, a.Y.Scale + b.Y.Scale, a.Y.Offset + b.Y.Offset) end
U2.__sub = function(a, b) return u2(a.X.Scale - b.X.Scale, a.X.Offset - b.X.Offset, a.Y.Scale - b.Y.Scale, a.Y.Offset - b.Y.Offset) end
U2.__unm = function(a) return u2(-a.X.Scale, -a.X.Offset, -a.Y.Scale, -a.Y.Offset) end
U2.__eq = function(a, b) if getmetatable(a) ~= getmetatable(b) then return false end return a.X == b.X and a.Y == b.Y end
U2.__tostring = function(u) return string.format("{%g, %g}, {%g, %g}", u.X.Scale, u.X.Offset, u.Y.Scale, u.Y.Offset) end
function U2.Lerp(a, b, t)
  local function l(x, y) return x + (y - x) * t end
  return u2(l(a.X.Scale, b.X.Scale), l(a.X.Offset, b.X.Offset), l(a.Y.Scale, b.Y.Scale), l(a.Y.Offset, b.Y.Offset))
end
UDim2 = {
  new = function(xs, xo, ys, yo)
    if getmetatable(xs) == UD then return u2(xs.Scale, xs.Offset, xo.Scale, xo.Offset) end
    return u2(xs, xo, ys, yo)
  end,
  fromScale = function(x, y) return u2(x, 0, y, 0) end,
  fromOffset = function(x, y) return u2(0, x, 0, y) end,
}

----------------------------------------------------------------- sequences, ranges, rays and other small types
local function keypoint(kind) return { new = function(t, v, e) return { Time = t, Value = v, Envelope = e or 0 } end } end
ColorSequenceKeypoint = keypoint("Color")
NumberSequenceKeypoint = keypoint("Number")
local function sequence(name, Key)
  local mt = {}
  typeOf[mt] = name
  mt.__tostring = function() return name end
  return { new = function(a, b)
    local kps
    if rawtype(a) == "table" and getmetatable(a) == nil and a[1] then kps = a
    elseif b ~= nil then kps = { Key.new(0, a), Key.new(1, b) }
    else kps = { Key.new(0, a), Key.new(1, a) } end
    return setmetatable({ Keypoints = kps }, mt)
  end }
end
ColorSequence = sequence("ColorSequence", ColorSequenceKeypoint)
NumberSequence = sequence("NumberSequence", NumberSequenceKeypoint)
NumberRange = { new = function(a, b) return { Min = a, Max = b or a } end }
Rect = { new = function(a, b, c, d) if isV2(a) then return { Min = a, Max = b, Width = b.X - a.X, Height = b.Y - a.Y } end return { Min = v2(a, b), Max = v2(c, d), Width = c - a, Height = d - b } end }
Ray = { new = function(origin, dir)
  local r = { Origin = origin, Direction = dir }
  r.Unit = { Origin = origin, Direction = dir.Unit }
  function r:ClosestPoint(p) local t = math.max(0, (p - origin):Dot(dir.Unit)) return origin + dir.Unit * t end
  function r:Distance(p) return (p - r:ClosestPoint(p)).Magnitude end
  return r
end }
Region3 = { new = function(a, b) return { CFrame = cf((a.X + b.X) / 2, (a.Y + b.Y) / 2, (a.Z + b.Z) / 2), Size = v3(math.abs(b.X - a.X), math.abs(b.Y - a.Y), math.abs(b.Z - a.Z)) } end }
PhysicalProperties = { new = function(d, f, e) return { Density = d or 0.7, Friction = f or 0.3, Elasticity = e or 0.5 } end }
Font = { new = function(family, weight, style) return { Family = family, Weight = weight or Enum.FontWeight.Regular, Style = style or Enum.FontStyle.Normal } end,
  fromEnum = function(e) return { Family = e.Name, Weight = Enum.FontWeight.Regular, Style = Enum.FontStyle.Normal } end }

----------------------------------------------------------------- Enum
local EnumItem = {}
typeOf[EnumItem] = "EnumItem"
EnumItem.__tostring = function(e) return "Enum." .. e.EnumType .. "." .. e.Name end
EnumItem.__index = function(e, k) error(tostring(k) .. " is not a valid member of EnumItem", 2) end
Enum = setmetatable({}, { __index = function(t, typeName)
  local count = 0
  local et = setmetatable({}, { __index = function(et, name)
    count = count + 1
    local it = setmetatable({ Name = name, EnumType = typeName, Value = count }, EnumItem)
    rawset(et, name, it)
    return it
  end })
  et.GetEnumItems = function() local out = {} for _, v in pairs(et) do if rawtype(v) == "table" then out[#out + 1] = v end end return out end
  rawset(t, typeName, et)
  return et
end })

----------------------------------------------------------------- TweenInfo & easing
local TI = {}
TI.__index = TI
typeOf[TI] = "TweenInfo"
TweenInfo = { new = function(time, style, dir, repeatCount, reverses, delayTime)
  return setmetatable({ Time = time or 1, EasingStyle = style or Enum.EasingStyle.Quad, EasingDirection = dir or Enum.EasingDirection.Out,
    RepeatCount = repeatCount or 0, Reverses = reverses or false, DelayTime = delayTime or 0 }, TI)
end }
local easeIn = {
  Linear = function(t) return t end,
  Quad = function(t) return t * t end,
  Cubic = function(t) return t * t * t end,
  Quart = function(t) return t ^ 4 end,
  Quint = function(t) return t ^ 5 end,
  Sine = function(t) return 1 - math.cos(t * math.pi / 2) end,
  Exponential = function(t) return t == 0 and 0 or 2 ^ (10 * t - 10) end,
  Circular = function(t) return 1 - math.sqrt(1 - t * t) end,
  Back = function(t) return 2.70158 * t ^ 3 - 1.70158 * t * t end,
  Elastic = function(t) if t == 0 or t == 1 then return t end return -(2 ^ (10 * t - 10)) * math.sin((t * 10 - 10.75) * (2 * math.pi) / 3) end,
  Bounce = function(t)
    local function out(x) local n, d = 7.5625, 2.75
      if x < 1 / d then return n * x * x elseif x < 2 / d then x = x - 1.5 / d return n * x * x + 0.75
      elseif x < 2.5 / d then x = x - 2.25 / d return n * x * x + 0.9375 end
      x = x - 2.625 / d return n * x * x + 0.984375 end
    return 1 - out(1 - t)
  end,
}
local function ease(style, dir, t)
  local f = easeIn[style and style.Name or "Quad"] or easeIn.Quad
  local d = dir and dir.Name or "Out"
  if d == "In" then return f(t) end
  if d == "Out" then return 1 - f(1 - t) end
  if t < 0.5 then return f(t * 2) / 2 end
  return 1 - f((1 - t) * 2) / 2
end
local function lerpValue(a, b, t)
  local ta = typeof(a)
  if ta == "number" then return a + (b - a) * t end
  if ta == "Vector3" then return a:Lerp(b, t) end
  if ta == "Color3" then return a:Lerp(b, t) end
  if ta == "CFrame" then return a:Lerp(b, t) end
  if ta == "Vector2" then return a:Lerp(b, t) end
  if ta == "UDim2" then return a:Lerp(b, t) end
  if ta == "UDim" then return ud(a.Scale + (b.Scale - a.Scale) * t, a.Offset + (b.Offset - a.Offset) * t) end
  return t < 1 and a or b
end

----------------------------------------------------------------- Instances
local D = setmetatable({}, { __mode = "k" })   -- instance -> internal data
local byId = {}
local nextId = 0
local Inst = {}
typeOf[Inst] = "Instance"
local classes = {}
local NIL = {}
local game, workspace_, playersSvc, lighting, player, character, humanoid, rootPart

local function class(name, parent, spec)
  spec = spec or {}
  classes[name] = { name = name, parent = parent and classes[parent], props = spec.props or {}, methods = spec.methods or {},
    events = spec.events or {}, get = spec.get or {}, set = spec.set or {}, notCreatable = spec.notCreatable }
end
local function lookup(cls, field, k)
  while cls do
    local v = cls[field][k]
    if v ~= nil then return v end
    cls = cls.parent
  end
end
local function isA(cls, name)
  while cls do if cls.name == name then return true end cls = cls.parent end
  return false
end

local function signalOf(inst, name)
  local d = D[inst]
  local s = d.signals[name]
  if not s then s = newSignal(); d.signals[name] = s; if Ex.listen then Ex.listen(inst, d, name) end end
  return s
end

local isLive, syncPart, unsyncPart, liveScripts
local function fullName(inst)
  local d = D[inst]
  if not d then return "?" end
  if d.parent == nil or d.parent == game then return d.props.Name end
  return fullName(d.parent) .. "." .. d.props.Name
end

local function checkType(inst, k, v, want)
  if want == "any" then return v end
  if want == "number" then
    if rawtype(v) ~= "number" then v = tonumber(v) end
    if v == nil then error(("Unable to assign property %s. Number expected"):format(k), 3) end
    return v
  end
  if want == "string" then return tostring(v) end
  if want == "boolean" then return not not v end
  if want == "Instance?" then
    if v ~= nil and typeof(v) ~= "Instance" then error(("Unable to assign property %s. Instance expected"):format(k), 3) end
    return v
  end
  if typeof(v) ~= want then error(("Unable to assign property %s. %s expected, got %s"):format(k, want, typeof(v)), 3) end
  return v
end

local function newInstance(className, props)
  local cls = classes[className]
  local inst = setmetatable({}, Inst)
  nextId = nextId + 1
  local d = { id = nextId, class = cls, props = {}, children = {}, parent = nil, signals = {}, attrs = {} }
  D[inst] = d
  byId[nextId] = inst
  -- defaults
  local c = cls
  while c do
    for k, spec in pairs(c.props) do
      if d.props[k] == nil then
        local dv = spec[1]
        if dv ~= NIL then d.props[k] = dv end
      end
    end
    c = c.parent
  end
  d.props.Name = className
  if props then for k, v in pairs(props) do d.props[k] = v end end
  if Ex.created then Ex.created(inst, d) end
  return inst
end

local function setParent(inst, newParent)
  local d = D[inst]
  if d.locked then error("The Parent property of " .. d.props.Name .. " is locked", 3) end
  if newParent ~= nil and typeof(newParent) ~= "Instance" then error("Parent must be an Instance or nil", 3) end
  if newParent == inst then error("Can't set an object's Parent to itself", 3) end
  local p = newParent
  while p do if p == inst then error("Can't set Parent: that would make a loop", 3) end p = D[p].parent end
  local old = d.parent
  if old == newParent then return end
  local wasLive = isLive(inst)
  if old then
    local od = D[old]
    for i, c in ipairs(od.children) do if c == inst then table.remove(od.children, i) break end end
    signalOf(old, "ChildRemoved"):Fire(inst)
  end
  d.parent = newParent
  if newParent then
    local nd = D[newParent]
    nd.children[#nd.children + 1] = inst
    signalOf(newParent, "ChildAdded"):Fire(inst)
  end
  local nowLive = isLive(inst)
  if wasLive and not nowLive then unsyncPart(inst) end
  if nowLive then syncPart(inst, true) end
  if Ex.reparented then Ex.reparented(inst, old, newParent) end
  liveScripts(inst)
  signalOf(inst, "AncestryChanged"):Fire(inst, newParent)
end

Inst.__index = function(inst, k)
  local d = D[inst]
  if not d then error("This object has been destroyed", 2) end
  if k == "Parent" then return d.parent end
  if k == "ClassName" then return d.class.name end
  local getter = lookup(d.class, "get", k)
  if getter then return getter(inst, d) end
  if d.props[k] ~= nil or lookup(d.class, "props", k) then return d.props[k] end
  local m = lookup(d.class, "methods", k)
  if m then return m end
  if lookup(d.class, "events", k) then return signalOf(inst, k) end
  for _, c in ipairs(d.children) do if D[c].props.Name == k then return c end end
  error(tostring(k) .. " is not a valid member of " .. d.class.name .. ' "' .. fullName(inst) .. '"', 2)
end
Inst.__newindex = function(inst, k, v)
  local d = D[inst]
  if k == "Parent" then return setParent(inst, v) end
  local spec = lookup(d.class, "props", k)
  local setter = lookup(d.class, "set", k)
  if not spec and not setter then error(tostring(k) .. " is not a valid member of " .. d.class.name, 2) end
  if spec and spec.readonly then error(k .. " can't be changed", 2) end
  if spec then v = checkType(inst, k, v, spec[2]) end
  if setter then
    if setter(inst, d, v) == false then if Ex.changed then Ex.changed(inst, d, k) end return end
  else
    if d.props[k] == v then return end
    d.props[k] = v
  end
  if d.signals.Changed then
    if isA(d.class, "ValueBase") and k == "Value" then d.signals.Changed:Fire(v) else d.signals.Changed:Fire(k) end
  end
  local ps = d.signals["prop:" .. k]
  if ps then ps:Fire() end
  if Ex.changed then Ex.changed(inst, d, k) else if isA(d.class, "BasePart") then syncPart(inst) end end
end
Inst.__tostring = function(inst) local d = D[inst]; return d and d.props.Name or "Destroyed" end
Inst.__eq = function(a, b) return rawequal(a, b) end

local function children(inst) return { unpack(D[inst].children) } end
local function descendants(inst, out)
  out = out or {}
  for _, c in ipairs(D[inst].children) do out[#out + 1] = c; descendants(c, out) end
  return out
end

local Methods = {
  FindFirstChild = function(self, name, recursive)
    for _, c in ipairs(D[self].children) do if D[c].props.Name == name then return c end end
    if recursive then for _, c in ipairs(D[self].children) do local f = c:FindFirstChild(name, true) if f then return f end end end
    return nil
  end,
  FindFirstChildOfClass = function(self, cn) for _, c in ipairs(D[self].children) do if D[c].class.name == cn then return c end end return nil end,
  FindFirstChildWhichIsA = function(self, cn, recursive)
    for _, c in ipairs(D[self].children) do if isA(D[c].class, cn) then return c end end
    if recursive then for _, c in ipairs(D[self].children) do local f = c:FindFirstChildWhichIsA(cn, true) if f then return f end end end
    return nil
  end,
  FindFirstAncestor = function(self, name) local p = D[self].parent while p do if D[p].props.Name == name then return p end p = D[p].parent end return nil end,
  FindFirstAncestorOfClass = function(self, cn) local p = D[self].parent while p do if D[p].class.name == cn then return p end p = D[p].parent end return nil end,
  WaitForChild = function(self, name, timeout)
    local f = self:FindFirstChild(name)
    if f then return f end
    local start = now
    while true do
      task.wait()
      f = self:FindFirstChild(name)
      if f then return f end
      if timeout and now - start >= timeout then return nil end
      if not timeout and now - start > 5 and not D[self].warned then D[self].warned = true; warn('Infinite yield possible on ' .. fullName(self) .. ':WaitForChild("' .. name .. '")') end
    end
  end,
  GetChildren = function(self) return children(self) end,
  GetDescendants = function(self) return descendants(self) end,
  IsA = function(self, cn) return isA(D[self].class, cn) end,
  IsDescendantOf = function(self, other) local p = D[self].parent while p do if p == other then return true end p = D[p].parent end return false end,
  IsAncestorOf = function(self, other) return other:IsDescendantOf(self) end,
  GetFullName = function(self) return fullName(self) end,
  ClearAllChildren = function(self) for _, c in ipairs(children(self)) do c:Destroy() end end,
  Destroy = function(self)
    local d = D[self]
    if not d or d.destroyed then return end
    signalOf(self, "Destroying"):Fire()
    if Ex.destroying then Ex.destroying(self, d) end
    for _, c in ipairs(children(self)) do c:Destroy() end
    setParent(self, nil)
    d.locked = true
    d.destroyed = true
    for _, s in pairs(d.signals) do for _, c in ipairs({ unpack(s._c) }) do c:Disconnect() end end
  end,
  Clone = function(self, map)
    local d = D[self]
    if d.class.notCreatable then return nil end
    local top = map == nil
    map = map or {}
    local copy = newInstance(d.class.name)
    map[self] = copy
    local cd = D[copy]
    for k, v in pairs(d.props) do cd.props[k] = v end
    for k, v in pairs(d.attrs) do cd.attrs[k] = v end
    cd.source = d.source
    for _, c in ipairs(d.children) do local cc = Inst.__index(c, "Clone")(c, map) if cc then cc.Parent = copy end end
    if top then
      -- links to things inside the original now point to the matching copies
      for orig, cp in pairs(map) do
        for k, v in pairs(D[cp].props) do if typeof(v) == "Instance" and map[v] then D[cp].props[k] = map[v] end end
      end
    end
    return copy
  end,
  GetAttribute = function(self, name) return D[self].attrs[name] end,
  SetAttribute = function(self, name, value)
    local d = D[self]
    d.attrs[name] = value
    local s = d.signals["attr:" .. name]; if s then s:Fire() end
    if d.signals.AttributeChanged then d.signals.AttributeChanged:Fire(name) end
    if isA(d.class, "BasePart") then syncPart(self) end
  end,
  GetAttributes = function(self) local t = {} for k, v in pairs(D[self].attrs) do t[k] = v end return t end,
  GetAttributeChangedSignal = function(self, name) return signalOf(self, "attr:" .. name) end,
  GetPropertyChangedSignal = function(self, prop) return signalOf(self, "prop:" .. prop) end,
}
local Events = { ChildAdded = true, ChildRemoved = true, Changed = true, Destroying = true, AncestryChanged = true, AttributeChanged = true }
class("Instance", nil, { props = { Name = { "Instance", "string" }, Archivable = { true, "boolean" } }, methods = Methods, events = Events, notCreatable = true })
class("Folder", "Instance")
class("Configuration", "Instance")
class("Model", "Instance", {
  props = { PrimaryPart = { NIL, "Instance?" } },
  methods = {
    GetPivot = function(self)
      local pp = D[self].props.PrimaryPart or self:FindFirstChildWhichIsA("BasePart", true)
      if pp then return pp.CFrame end
      return CFrame.new()
    end,
    PivotTo = function(self, target)
      -- move and turn every part the same way, keeping where they are relative to each other
      local pivot = self:GetPivot()
      local delta = target * pivot:Inverse()
      for _, p in ipairs(self:GetDescendants()) do if p:IsA("BasePart") then p.CFrame = delta * p.CFrame end end
    end,
    MoveTo = function(self, pos) self:PivotTo(CFrame.new(pos)) end,
    GetBoundingBox = function(self)
      local mn, mx
      for _, p in ipairs(self:GetDescendants()) do
        if p:IsA("BasePart") then
          local pos, sz = p.Position, p.Size
          local a, b = pos - sz / 2, pos + sz / 2
          mn = mn and mn:Min(a) or a; mx = mx and mx:Max(b) or b
        end
      end
      if not mn then return self:GetPivot(), v3() end
      return CFrame.new((mn + mx) / 2), mx - mn
    end,
    GetExtentsSize = function(self) local _, s = self:GetBoundingBox() return s end,
    ScaleTo = function() end,
    GetScale = function() return 1 end,
  },
})

-- parts
local BEHAVIOR = { None = "normal", Spawn = "spawn", Checkpoint = "checkpoint", Finish = "finish", Kill = "kill", Bounce = "bounce", Speed = "speed",
  Moving = "move", Spinning = "spin", Vanishing = "fade", Coin = "coin", Teleporter = "teleport", Conveyor = "conveyor", Ladder = "ladder",
  MessagePad = "sign", LowGravity = "lowgrav" }
local function deg(r) return r * 180 / math.pi end
class("BasePart", "Instance", {
  notCreatable = true,
  props = {
    Position = { v3(0, 0, 0), "Vector3" }, Size = { v3(4, 1, 2), "Vector3" }, Orientation = { v3(0, 0, 0), "Vector3" },
    Color = { c3(0.64, 0.65, 0.7), "Color3" }, Transparency = { 0, "number" }, Anchored = { true, "boolean" },
    CanCollide = { true, "boolean" }, CanTouch = { true, "boolean" }, CanQuery = { true, "boolean" }, CastShadow = { true, "boolean" },
    Material = { Enum.Material.Plastic, "EnumItem" }, Behavior = { "None", "string" }, Reflectance = { 0, "number" },
    Massless = { false, "boolean" }, Locked = { false, "boolean" },
  },
  get = {
    CFrame = function(self, d) local p = d.props.Position return cfm(p.X, p.Y, p.Z, orientMatrix(d.props.Orientation)) end,
    Rotation = function(self, d) return d.props.Orientation end,
    BrickColor = function(self, d) return { Name = "Custom", Color = d.props.Color } end,
    -- how fast it's moving (unanchored parts are moved by the engine's physics)
    AssemblyLinearVelocity = function(self, d) return d.vel or v3() end,
    Velocity = function(self, d) return d.vel or v3() end,
    AssemblyAngularVelocity = function() return v3() end,
    AssemblyMass = function(self) return self:GetMass() end,
    Mass = function(self) return self:GetMass() end,
    ExtentsSize = function(self, d) return d.props.Size end,
  },
  set = {
    CFrame = function(self, d, v)
      if typeof(v) ~= "CFrame" then error("Unable to assign property CFrame. CFrame expected", 3) end
      d.props.Position = v3(v.X, v.Y, v.Z); d.props.Orientation = matrixOrient(v._m)
    end,
    Rotation = function(self, d, v) d.props.Orientation = v end,
    BrickColor = function(self, d, v) d.props.Color = v.Color end,
    AssemblyLinearVelocity = function(self, d, v) d.vel = v; H.partVel(d.id, v.X, v.Y, v.Z) return false end,
    Velocity = function(self, d, v) d.vel = v; H.partVel(d.id, v.X, v.Y, v.Z) return false end,
    AssemblyAngularVelocity = function() return false end,
  },
  events = { Touched = true, TouchEnded = true },
  methods = {
    GetTouchingParts = function(self) return D[self].touching and { rootPart } or {} end,
    GetMass = function(self) local s = D[self].props.Size return s.X * s.Y * s.Z * 0.7 end,
    -- push it (only moves unanchored parts, like Roblox)
    ApplyImpulse = function(self, v) H.partImpulse(D[self].id, v.X, v.Y, v.Z, self:GetMass()) end,
    ApplyAngularImpulse = function() end,
    SetNetworkOwner = function() end,
    GetNetworkOwner = function() return nil end,
    CanSetNetworkOwnership = function() return true end,
    GetPivot = function(self) return self.CFrame end,
    PivotTo = function(self, c) self.CFrame = c end,
    GetConnectedParts = function(self) return { self } end,
    GetJoints = function() return {} end,
    BreakJoints = function() end,
    Resize = function() return false end,
  },
})
class("Part", "BasePart", { props = { Shape = { Enum.PartType.Block, "EnumItem" } } })
class("WedgePart", "BasePart")
class("CornerWedgePart", "BasePart")
-- MeshPart: Roblox meshes can't be downloaded here, so it shows as a block of the same size
class("MeshPart", "BasePart", { props = { MeshId = { "", "string" }, TextureID = { "", "string" }, DoubleSided = { false, "boolean" } } })
class("UnionOperation", "BasePart")
class("TrussPart", "BasePart", { props = { Behavior = { "Ladder", "string" } } })
class("SpawnLocation", "BasePart", { props = { Behavior = { "Spawn", "string" } } })

-- scripts
class("LuaSourceContainer", "Instance", { notCreatable = true })
class("BaseScript", "LuaSourceContainer", { notCreatable = true, props = { Disabled = { false, "boolean" }, Enabled = { true, "boolean" } } })
class("Script", "BaseScript")
class("LocalScript", "BaseScript")
class("ModuleScript", "LuaSourceContainer")

-- values
class("ValueBase", "Instance", { notCreatable = true })
local function valueClass(name, default, kind)
  class(name, "ValueBase", { props = { Value = { default, kind } } })
end
valueClass("IntValue", 0, "number")
valueClass("NumberValue", 0, "number")
valueClass("StringValue", "", "string")
valueClass("BoolValue", false, "boolean")
valueClass("ObjectValue", NIL, "Instance?")
valueClass("Vector3Value", v3(), "Vector3")
valueClass("Color3Value", c3(1, 1, 1), "Color3")
valueClass("CFrameValue", cf(), "CFrame")
classes.IntValue.set = { Value = function(self, d, v) v = math.floor(v + 0.5) if d.props.Value == v then return false end d.props.Value = v end }

-- on-screen text
local shownText = {}
local function showText(inst)
  local d = D[inst]
  local kind = d.class.name == "Hint" and "hint" or "message"
  local live = d.parent and inst:IsDescendantOf(game) and not d.destroyed
  if live then shownText[kind] = inst; H.message(kind, d.props.Text)
  elseif shownText[kind] == inst then shownText[kind] = nil; H.message(kind, "") end
end
class("Message", "Instance", { props = { Text = { "", "string" } }, set = { Text = function(self, d, v) d.props.Text = v showText(self) return false end } })
class("Hint", "Message")

-- humanoid & players
class("Humanoid", "Instance", {
  props = { Health = { 100, "number" }, MaxHealth = { 100, "number" }, WalkSpeed = { 16, "number" }, JumpPower = { 50, "number" },
    JumpHeight = { 7.2, "number" }, DisplayName = { "", "string" }, UseJumpPower = { true, "boolean" } },
  events = { Died = true, HealthChanged = true, Running = true, Jumping = true, StateChanged = true, Touched = true },
  get = { RootPart = function() return rootPart end },
  set = {
    Health = function(self, d, v)
      v = math.max(0, math.min(v, d.props.MaxHealth))
      if d.props.Health == v then return false end
      local was = d.props.Health
      d.props.Health = v
      if self == humanoid then H.health(v, d.props.MaxHealth) end
      signalOf(self, "HealthChanged"):Fire(v)
      if v <= 0 and was > 0 and not d.dying then d.dying = true; signalOf(self, "Died"):Fire(); if self == humanoid then H.kill() end end
    end,
    MaxHealth = function(self, d, v)
      v = math.max(1, v)
      d.props.MaxHealth = v
      if d.props.Health > v then d.props.Health = v end
      if self == humanoid then H.health(d.props.Health, v) end
    end,
    WalkSpeed = function(self, d, v) d.props.WalkSpeed = v; H.humanoid(v, d.props.JumpPower) end,
    JumpPower = function(self, d, v) d.props.JumpPower = v; H.humanoid(d.props.WalkSpeed, v) end,
  },
  methods = {
    TakeDamage = function(self, n) self.Health = D[self].props.Health - (tonumber(n) or 0) end,
    MoveTo = function() end,
    ChangeState = function() end,
    GetState = function() return Enum.HumanoidStateType.Running end,
  },
})
class("Player", "Instance", {
  notCreatable = true,
  props = { UserId = { 1, "number" }, DisplayName = { "", "string" }, Character = { NIL, "Instance?" }, Team = { NIL, "Instance?" } },
  events = { CharacterAdded = true, CharacterRemoving = true, Chatted = true },
  methods = {
    LoadCharacter = function(self) H.kill() end,
    Kick = function(self, msg) H.message("message", "You were kicked: " .. tostring(msg or "")) H.finish() end,
    -- Player.CameraMode works too

    GetMouse = function() return { Hit = cf(), Target = nil } end,
    IsInGroup = function() return false end,
  },
})

-- services
local function service(name, spec) spec = spec or {} spec.notCreatable = true class(name, "Instance", spec) end
service("DataModel", { methods = {
  GetService = function(self, name)
    local s = self:FindFirstChildOfClass(name)
    if s then return s end
    if classes[name] then s = newInstance(name) D[s].props.Name = name D[s].service = true setParent(s, game) return s end
    error("'" .. tostring(name) .. "' is not a valid Service name", 2)
  end,
  IsLoaded = function() return true end,
}, events = { Loaded = true } })
classes.DataModel.methods.FindService = classes.DataModel.methods.GetService
service("Workspace", {
  props = { Gravity = { 196.2, "number" }, FallenPartsDestroyHeight = { -500, "number" } },
  set = { Gravity = function(self, d, v) d.props.Gravity = v H.gravity(v) end },
  get = { CurrentCamera = function() return { CFrame = cf(), FieldOfView = 70 } end },
  methods = {
    Raycast = function(self, origin, dir, params)
      local ignore = {}
      local charIds = {}
      if params and params.FilterDescendantsInstances then
        for _, inst in ipairs(params.FilterDescendantsInstances) do
          if D[inst] then
            ignore[#ignore + 1] = D[inst].id
            for _, x in ipairs(descendants(inst)) do ignore[#ignore + 1] = D[x].id end
          end
        end
      end
      local r = { H.raycast(origin.X, origin.Y, origin.Z, dir.X, dir.Y, dir.Z, table.concat(ignore, ",")) }
      if not r[1] then return nil end
      return { Instance = byId[r[1]], Position = v3(r[2], r[3], r[4]), Normal = v3(r[5], r[6], r[7]), Distance = r[8], Material = Enum.Material.Plastic }
    end,
    GetServerTimeNow = function() return now end,
  },
})
service("Players", {
  get = { LocalPlayer = function() return player end },
  props = { MaxPlayers = { 50, "number" } },
  methods = {
    GetPlayers = function() return { player } end,
    GetPlayerFromCharacter = function(self, m) if m == character then return player end return nil end,
    GetPlayerByUserId = function(self, id) if D[player].props.UserId == id then return player end return nil end,
  },
  events = { PlayerAdded = true, PlayerRemoving = true },
})
service("Lighting", {
  props = { ClockTime = { 14, "number" }, Brightness = { 2, "number" }, SkyColor = { NIL, "any" }, Ambient = { c3(0.5, 0.5, 0.5), "Color3" } },
  set = {
    ClockTime = function(self, d, v) d.props.ClockTime = v % 24 lighting_apply() end,
    SkyColor = function(self, d, v) d.props.SkyColor = v lighting_apply() end,
  },
  methods = { GetMinutesAfterMidnight = function(self) return D[self].props.ClockTime * 60 end, SetMinutesAfterMidnight = function(self, m) self.ClockTime = m / 60 end },
})
function lighting_apply()
  local d = D[lighting]
  local t = d.props.ClockTime
  local mode = (t >= 7 and t < 17.5) and "day" or ((t >= 17.5 and t < 19.5) or (t >= 5.5 and t < 7)) and "sunset" or "night"
  local sky = d.props.SkyColor and ("#" .. d.props.SkyColor:ToHex()) or (d.defaultSky or "#8fd2ff")
  H.lighting(sky, mode)
end
service("ReplicatedStorage")
service("ReplicatedFirst")
service("ServerStorage")
service("ServerScriptService")
service("StarterGui")
service("StarterPack")
service("StarterPlayer", {
  props = { CameraMode = { Enum.CameraMode.Classic, "EnumItem" }, CameraMaxZoomDistance = { 40, "number" }, CameraMinZoomDistance = { 0.5, "number" },
    CharacterWalkSpeed = { 16, "number" }, CharacterJumpPower = { 50, "number" }, EnableMouseLockOption = { true, "boolean" } },
  set = { CameraMode = function(self, d, v) d.props.CameraMode = v; H.camera(v.Name == "LockFirstPerson" and "first" or "default") end,
    -- false turns shift lock off in this game (like Roblox)
    EnableMouseLockOption = function(self, d, v) d.props.EnableMouseLockOption = v and true or false; H.shiftLockOption(v and true or false) end },
})
class("StarterPlayerScripts", "Instance", { notCreatable = true })
class("StarterCharacterScripts", "Instance", { notCreatable = true })
service("SoundService")
service("Teams")
service("Chat")
service("RunService", {
  events = { Heartbeat = true, Stepped = true, RenderStepped = true, PreSimulation = true, PostSimulation = true },
  methods = { IsClient = function() return true end, IsServer = function() return true end, IsStudio = function() return false end, IsRunning = function() return true end },
})
service("Debris", { methods = { AddItem = function(self, inst, t) task.delay(t or 10, function() if D[inst] and not D[inst].destroyed then inst:Destroy() end end) end } })
local keysDown = {}
service("UserInputService", {
  events = { InputBegan = true, InputEnded = true, InputChanged = true, JumpRequest = true },
  props = { TouchEnabled = { false, "boolean" }, KeyboardEnabled = { true, "boolean" }, MouseEnabled = { true, "boolean" } },
  methods = { IsKeyDown = function(self, key) return keysDown[key and key.Name or ""] == true end, GetMouseLocation = function() return Vector2 and Vector2.new(0, 0) end },
})
service("ContextActionService", { methods = { BindAction = function() end, UnbindAction = function() end } })
service("HttpService", { methods = {
  GenerateGUID = function(self, braces)
    local g = string.gsub("xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx", "[xy]", function(c) local v = c == "x" and math.random(0, 15) or math.random(8, 11) return string.format("%x", v) end)
    if braces == false then return g end
    return "{" .. g .. "}"
  end,
  JSONEncode = function(self, v)
    local function enc(x)
      local t = rawtype(x)
      if t == "nil" then return "null" elseif t == "boolean" or t == "number" then return tostring(x)
      elseif t == "string" then return '"' .. x:gsub('[%c"\\]', function(c) return string.format("\\u%04x", c:byte()) end) .. '"'
      elseif t == "table" then
        if #x > 0 then local o = {} for i, y in ipairs(x) do o[i] = enc(y) end return "[" .. table.concat(o, ",") .. "]" end
        local o = {} for k, y in pairs(x) do o[#o + 1] = enc(tostring(k)) .. ":" .. enc(y) end return "{" .. table.concat(o, ",") .. "}"
      end
      return "null"
    end
    return enc(v)
  end,
} })
service("TweenService", { methods = {
  Create = function(self, inst, info, goals)
    local tw = { PlaybackState = Enum.PlaybackState.Begin, Completed = newSignal(), Instance = inst, TweenInfo = info }
    local running, token = false, 0
    function tw:Play()
      token = token + 1
      local my = token
      running = true
      tw.PlaybackState = Enum.PlaybackState.Playing
      task.spawn(function()
        if info.DelayTime > 0 then task.wait(info.DelayTime) end
        local start = {}
        for k in pairs(goals) do start[k] = inst[k] end
        local loops = 0
        repeat
          local t0 = now
          local forward = true
          while true do
            local elapsed = now - t0
            local a = info.Time > 0 and math.min(elapsed / info.Time, 1) or 1
            local e = ease(info.EasingStyle, info.EasingDirection, a)
            for k, g in pairs(goals) do
              if not running or my ~= token or not D[inst] or D[inst].destroyed then return end
              inst[k] = forward and lerpValue(start[k], g, e) or lerpValue(g, start[k], e)
            end
            if a >= 1 then
              if info.Reverses and forward then forward = false t0 = now else break end
            end
            task.wait()
          end
          loops = loops + 1
        until info.RepeatCount >= 0 and loops > info.RepeatCount
        running = false
        tw.PlaybackState = Enum.PlaybackState.Completed
        tw.Completed:Fire(Enum.PlaybackState.Completed)
      end)
    end
    function tw:Cancel() running = false token = token + 1 tw.PlaybackState = Enum.PlaybackState.Cancelled end
    function tw:Pause() running = false token = token + 1 tw.PlaybackState = Enum.PlaybackState.Paused end
    function tw:Destroy() tw:Cancel() end
    return tw
  end,
  GetValue = function(self, a, style, dir) return ease(style, dir, a) end,
} })
service("MarketplaceService", {
  events = { PromptGamePassPurchaseFinished = true },
  methods = {
    UserOwnsGamePassAsync = function(self, userId, passId) return H.ownsPass(tostring(passId)) == true end,
    PromptGamePassPurchase = function(self, plr, passId) H.promptPass(tostring(passId)) end,
    GetProductInfo = function(self, id) return { Name = tostring(id), PriceInRobux = 0 } end,
  },
})
function __passBought(passId, ok) game:GetService("MarketplaceService").PromptGamePassPurchaseFinished:Fire(player, passId, ok) end
service("DataStoreService", { methods = { GetDataStore = function()
  local mem = {}
  return { GetAsync = function(_, k) return mem[k] end, SetAsync = function(_, k, v) mem[k] = v end,
    UpdateAsync = function(_, k, f) mem[k] = f(mem[k]) return mem[k] end, IncrementAsync = function(_, k, n) mem[k] = (mem[k] or 0) + (n or 1) return mem[k] end,
    RemoveAsync = function(_, k) mem[k] = nil end }
end } })

RaycastParams = { new = function() return { FilterDescendantsInstances = {}, FilterType = Enum.RaycastFilterType.Exclude } end }
OverlapParams = RaycastParams
Random = { new = function(seed)
  local r = { _s = seed or os.time() }
  function r:NextNumber(a, b) a = a or 0 b = b or 1 return a + math.random() * (b - a) end
  function r:NextInteger(a, b) return math.random(a, b) end
  return r
end }
DateTime = { now = function() return { UnixTimestamp = os.time(), UnixTimestampMillis = os.time() * 1000 } end }
os.clock = function() return H.clock() end

Instance = { new = function(className, parent)
  local cls = classes[className]
  if not cls then error("Unable to create an Instance of type \"" .. tostring(className) .. "\"", 2) end
  if cls.notCreatable then error("Unable to create an Instance of type \"" .. className .. "\"", 2) end
  local inst = newInstance(className)
  if parent then inst.Parent = parent end
  return inst
end }

----------------------------------------------------------------- live parts (in the Workspace)
isLive = function(inst)
  local d = D[inst]
  if not d or d.destroyed or d.char then return false end
  if not isA(d.class, "BasePart") and not isA(d.class, "Model") and not isA(d.class, "Folder") then
    -- other containers can still hold parts
  end
  local p = d.parent
  while p do if p == workspace_ then return true end p = D[p].parent end
  return false
end
local MATKEY = { SmoothPlastic = "smooth", Wood = "wood", WoodPlanks = "planks", Brick = "brick", Cobblestone = "cobble", Concrete = "concrete",
  Slate = "slate", Grass = "grass", Sand = "sand", Metal = "metal", DiamondPlate = "plate", Marble = "marble", Ice = "ice", Fabric = "fabric", Foil = "foil" }
local function spec(inst)
  local d = D[inst]
  local p, a = d.props, d.attrs
  local m = p.Material and p.Material.Name or "Plastic"
  local beh = BEHAVIOR[p.Behavior] or "normal"
  return {
    t = beh, x = p.Position.X, y = p.Position.Y, z = p.Position.Z, w = p.Size.X, h = p.Size.Y, d = p.Size.Z,
    c = "#" .. p.Color:ToHex(), tr = p.Transparency > 0 and p.Transparency or nil, nc = ((not p.CanCollide) or d.held) or nil, weld = d.welded or nil,
    neon = m == "Neon" or nil, glass = m == "Glass" or nil, ry = p.Orientation.Y ~= 0 and p.Orientation.Y or nil,
    rx = p.Orientation.X ~= 0 and p.Orientation.X or nil, rz = p.Orientation.Z ~= 0 and p.Orientation.Z or nil,
    shape = partShape(inst), mass = inst:GetMass(),
    loose = (not p.Anchored) or nil, water = d.water,
    pw = a.BouncePower, spd = a.Speed, ax = a.Axis, dist = a.Distance, ch = a.Channel, dir = a.Direction, txt = a.Text,
    mat = MATKEY[m], model = (p.MeshId and p.MeshId ~= "") and p.MeshId or nil, tex = (p.TextureID and p.TextureID ~= "") and p.TextureID or nil,
  }
end
syncPart = function(inst, deep)
  local d = D[inst]
  if not d or d.destroyed then return end
  if isA(d.class, "BasePart") and isLive(inst) then
    if d.hosted then H.partSet(d.id, spec(inst)) else d.hosted = true; H.partAdd(d.id, spec(inst)); if d.watch then H.watchTouch(d.id, true) end end
  end
  if isA(d.class, "Message") then showText(inst) end
  if deep then for _, c in ipairs(d.children) do syncPart(c, true) end end
end
unsyncPart = function(inst)
  local d = D[inst]
  if d.hosted then d.hosted = false; H.partRemove(d.id) end
  if isA(d.class, "Message") then showText(inst) end
  for _, c in ipairs(d.children) do unsyncPart(c) end
end

----------------------------------------------------------------- running scripts
local started = false
local moduleCache = {}
local function scriptEnv(inst)
  return setmetatable({ script = inst }, { __index = _G })
end
local function runScript(inst)
  local d = D[inst]
  if d.ran or d.props.Disabled or d.props.Enabled == false or not d.source then return end
  d.ran = true
  local fn, err = load(d.source, "=" .. fullName(inst), "t", scriptEnv(inst))
  if not fn then report(err) return end
  task.spawn(fn)
end
function partShape(inst)
  local d = D[inst]
  local cn = d.class.name
  if cn == "WedgePart" then return "wedge" elseif cn == "CornerWedgePart" then return "cornerwedge" end
  for _, c in ipairs(d.children) do
    local cd = D[c]
    if cd.class.name == "SpecialMesh" then
      local mt = cd.props.MeshType and cd.props.MeshType.Name
      if mt == "Sphere" then return "ball" elseif mt == "Cylinder" then return "cylinder" elseif mt == "Wedge" then return "wedge" end
    elseif cd.class.name == "CylinderMesh" then return "cylinder" end
  end
  local sh = d.props.Shape and d.props.Shape.Name
  if sh == "Ball" then return "ball" elseif sh == "Cylinder" then return "cylinder" elseif sh == "Wedge" then return "wedge" elseif sh == "CornerWedge" then return "cornerwedge" end
  return nil
end
local function runsHere(inst)
  -- Scripts run in the Workspace, ServerScriptService and StarterPlayerScripts.
  local d = D[inst]
  if not isA(d.class, "BaseScript") then return false end
  local p = d.parent
  while p do
    local cn = D[p].class.name
    if p == workspace_ or cn == "ServerScriptService" or cn == "StarterPlayerScripts" or cn == "StarterCharacterScripts" or cn == "PlayerGui" or cn == "Backpack" or cn == "PlayerScripts" then return true end
    if cn == "ReplicatedStorage" or cn == "ServerStorage" or cn == "StarterGui" or cn == "StarterPack" or cn == "ReplicatedFirst" then return false end
    p = D[p].parent
  end
  return false
end
liveScripts = function(inst)
  if not started then return end
  if runsHere(inst) then runScript(inst) end
  for _, c in ipairs(D[inst].children) do liveScripts(c) end
end
require = function(mod)
  if typeof(mod) ~= "Instance" or not mod:IsA("ModuleScript") then error("require() needs a ModuleScript", 2) end
  if moduleCache[mod] ~= nil then return moduleCache[mod] end
  local d = D[mod]
  local fn, err = load(d.source or "return {}", "=" .. fullName(mod), "t", scriptEnv(mod))
  if not fn then error(err, 2) end
  local ok, res = pcall(fn)
  if not ok then error(res, 2) end
  if res == nil then error(fullName(mod) .. " must return exactly one value", 2) end
  moduleCache[mod] = res
  return res
end

----------------------------------------------------------------- building the tree
-- Saved properties are plain JSON (Studio stores Vector3 as [x, y, z], Color3 as "#rrggbb", UDim2 as [xs, xo, ys, yo]...).
-- The property's default value says what type it should become.
local function decode(k, v, cls)
  local spec = cls and lookup(cls, "props", k)
  local def = spec and spec[1]
  local t = spec and spec[2] or ""
  local function n(i) return tonumber(rawtype(v) == "table" and (v[i] or v[tostring(i)]) or 0) or 0 end
  if t == "Vector3" and rawtype(v) == "table" then return v3(n(1), n(2), n(3)) end
  if t == "Vector2" and rawtype(v) == "table" then return v2(n(1), n(2)) end
  if t == "UDim2" and rawtype(v) == "table" then return u2(n(1), n(2), n(3), n(4)) end
  if t == "UDim" and rawtype(v) == "table" then return ud(n(1), n(2)) end
  if t == "Color3" and rawtype(v) == "string" then return fromHex(v) end
  if t == "ColorSequence" and rawtype(v) == "string" then return ColorSequence.new(fromHex(v)) end
  if t == "ColorSequence" and rawtype(v) == "table" then return ColorSequence.new(fromHex(v[1] or v["1"] or "#ffffff"), fromHex(v[2] or v["2"] or "#000000")) end
  if t == "NumberSequence" and rawtype(v) == "number" then return NumberSequence.new(v) end
  if t == "any" and rawtype(def) == "table" and def.Min ~= nil and rawtype(v) == "table" then return NumberRange.new(n(1), n(2)) end
  if t == "EnumItem" and rawtype(v) == "string" and def and def ~= NIL then return Enum[def.EnumType][v] end
  if t == "EnumItem" and rawtype(v) == "string" then return Enum.Material[v] end
  return v
end
-- Studio saves links to other objects (WeldConstraint.Part0, Highlight.Adornee...) as the other node's id
local nodeIndex, pendingRefs = {}, {}
local function build(node, parent)
  local cn = node.c
  local cls = classes[cn]
  -- objects Blockhaven doesn't know (from imported Roblox files) become Folders so what's inside still loads
  if not cls then cn = "Folder" cls = classes.Folder end
  local inst
  if cls.notCreatable and parent == game then inst = game:GetService(cn)
  elseif cn == "StarterPlayerScripts" or cn == "StarterCharacterScripts" then inst = newInstance(cn)
  elseif cls.notCreatable then return
  else inst = newInstance(cn) end
  local d = D[inst]
  d.props.Name = node.n or cn
  if rawtype(node.p) == "table" then
    for k, v in pairs(node.p) do
      local spec = lookup(cls, "props", k)
      if spec and spec[2] == "Instance?" then if rawtype(v) == "string" then pendingRefs[#pendingRefs + 1] = { inst, k, v } end
      elseif spec then d.props[k] = decode(k, v, cls) end
    end
  end
  if rawtype(node.a) == "table" then for k, v in pairs(node.a) do d.attrs[k] = v end end
  if node.s then d.source = node.s end
  if rawtype(node.i) == "string" then nodeIndex[node.i] = inst end
  if inst ~= game and D[inst].parent ~= parent then
    d.parent = parent
    local pd = D[parent]
    pd.children[#pd.children + 1] = inst
  end
  if rawtype(node.k) == "table" then for _, ch in ipairs(node.k) do build(ch, inst) end end
  return inst
end

charReady, earlyTouches = false, {}
function __boot(tree, playerName, userId)
  game = newInstance("DataModel")
  D[game].props.Name = "Game"
  workspace_ = game:GetService("Workspace")
  playersSvc = game:GetService("Players")
  lighting = game:GetService("Lighting")
  for _, sname in ipairs({ "ReplicatedStorage", "ServerScriptService", "ServerStorage", "StarterGui", "StarterPlayer" }) do game:GetService(sname) end
  _G.game = game
  _G.Game = game
  _G.workspace = workspace_
  _G.Workspace = workspace_
  if rawtype(tree) == "table" and rawtype(tree.k) == "table" then
    for _, svc in ipairs(tree.k) do
      local s = game:GetService(svc.c)
      local d = D[s]
      if rawtype(svc.p) == "table" then for k, v in pairs(svc.p) do if lookup(d.class, "props", k) then d.props[k] = decode(k, v, d.class) end end end
      if rawtype(svc.k) == "table" then for _, ch in ipairs(svc.k) do build(ch, s) end end
    end
  end
  for _, r in ipairs(pendingRefs) do local target = nodeIndex[r[3]] if target then D[r[1]].props[r[2]] = target end end
  D[lighting].defaultSky = tree and tree.sky
  -- the local player and their character
  player = newInstance("Player")
  D[player].props.Name = playerName
  D[player].props.DisplayName = playerName
  D[player].props.UserId = userId
  D[player].parent = playersSvc
  table.insert(D[playersSvc].children, player)
  character = newInstance("Model")
  D[character].props.Name = playerName
  humanoid = newInstance("Humanoid")
  rootPart = newInstance("Part")
  D[rootPart].props.Name = "HumanoidRootPart"
  D[rootPart].props.Size = v3(2, 2, 1)
  D[rootPart].props.Transparency = 1
  D[rootPart].char = true
  local head = newInstance("Part")
  D[head].props.Name = "Head"
  D[head].props.Size = v3(2, 1, 1)
  D[head].char = true
  for _, x in ipairs({ humanoid, rootPart, head }) do D[x].parent = character table.insert(D[character].children, x) end
  D[character].props.PrimaryPart = rootPart
  D[character].char = true
  D[character].parent = workspace_
  table.insert(D[workspace_].children, character)
  D[player].props.Character = character
  -- character position comes from the engine
  classes.BasePart.get.Position = nil
  if Ex.boot then Ex.boot() end
  -- show everything, then start the scripts
  for _, x in ipairs(descendants(workspace_)) do syncPart(x) end
  local wsg = D[workspace_].props.Gravity
  if wsg ~= 196.2 then H.gravity(wsg) end
  lighting_apply()
  started = true
  for _, x in ipairs(descendants(game)) do if runsHere(x) then runScript(x) end end
  if Ex.started then Ex.started() end
  -- copy StarterPlayerScripts so they run too (they already run in place here)
  task.defer(function()
    playersSvc.PlayerAdded:Fire(player)
    player.CharacterAdded:Fire(character)
    -- touches that happened before the player "joined" are delivered now, like Roblox does
    task.defer(function()
      charReady = true
      local q = earlyTouches; earlyTouches = {}
      for _, t in ipairs(q) do __touch(t[1], t[2]) end
    end)
  end)
end

-- the character's root part follows the real player
local playerPos = v3(0, 0, 0)
playerVel = v3(0, 0, 0)
playerYaw = 0
local rootGet = function(self, d)
  if self == rootPart then return playerPos end
  if self == character:FindFirstChild("Head") then return playerPos + v3(0, 2, 0) end
  return d.props.Position
end
local rootSet = function(self, d, v)
  if self == rootPart then H.playerSet(v.X, v.Y - 1, v.Z) return false end
  d.props.Position = v
end
classes.BasePart.get.Position = rootGet
classes.BasePart.set.Position = rootSet
classes.BasePart.set.CFrame = function(self, d, v)
  if typeof(v) ~= "CFrame" then error("Unable to assign property CFrame. CFrame expected", 3) end
  if self == rootPart then H.playerSet(v.X, v.Y - 1, v.Z) return false end
  d.props.Position = v3(v.X, v.Y, v.Z); d.props.Orientation = matrixOrient(v._m)
end
local baseVelSet = classes.BasePart.set.AssemblyLinearVelocity
classes.BasePart.set.AssemblyLinearVelocity = function(self, d, v)
  if self == rootPart then H.playerVel(v.X, v.Y, v.Z) return false end
  return baseVelSet(self, d, v)
end
classes.BasePart.set.Velocity = classes.BasePart.set.AssemblyLinearVelocity
local baseVelGet = classes.BasePart.get.AssemblyLinearVelocity
classes.BasePart.get.AssemblyLinearVelocity = function(self, d)
  if self == rootPart then return playerVel end
  return baseVelGet(self, d)
end
classes.BasePart.get.Velocity = classes.BasePart.get.AssemblyLinearVelocity
local baseImpulse = classes.BasePart.methods.ApplyImpulse
classes.BasePart.methods.ApplyImpulse = function(self, v)
  if self == rootPart then local m = 12 H.playerVel(playerVel.X + v.X / m, playerVel.Y + v.Y / m, playerVel.Z + v.Z / m) return end
  return baseImpulse(self, v)
end
classes.BasePart.get.CFrame = function(self, d)
  local p = rootGet(self, d)
  if self == rootPart then return cf(p.X, p.Y, p.Z, playerYaw) end
  return cfm(p.X, p.Y, p.Z, orientMatrix(d.props.Orientation))
end

----------------------------------------------------------------- calls from JavaScript
local statsSent = ""
function __step(dt, px, py, pz, info)
  now = now + dt
  playerPos = v3(px, py + 1, pz)
  if Ex.stepBefore and info then Ex.stepBefore(dt, info) end
  local rs = game:FindFirstChildOfClass("RunService")
  if rs then
    local d = D[rs]
    if d.signals.Stepped then d.signals.Stepped:Fire(now, dt) end
    if d.signals.PreSimulation then d.signals.PreSimulation:Fire(dt) end
    if d.signals.Heartbeat then d.signals.Heartbeat:Fire(dt) end
    if d.signals.RenderStepped then d.signals.RenderStepped:Fire(dt) end
    if d.signals.PostSimulation then d.signals.PostSimulation:Fire(dt) end
  end
  runQueue()
  if Ex.stepAfter then Ex.stepAfter(dt) end
  -- leaderstats → the on-screen board
  local ls = player and player:FindFirstChild("leaderstats")
  local list = {}
  if ls then for _, v in ipairs(D[ls].children) do if isA(D[v].class, "ValueBase") then list[#list + 1] = { n = D[v].props.Name, v = tostring(D[v].props.Value) } end end end
  local key = ""
  for _, e in ipairs(list) do key = key .. e.n .. "=" .. e.v .. ";" end
  if Ex.hideList then list = {} key = "" end
  if key ~= statsSent then statsSent = key; H.stats(list) end
end
function __touch(id, began)
  if not charReady then table.insert(earlyTouches, { id, began }) return end
  local inst = byId[id]
  if not inst or D[inst].destroyed or not D[inst].props.CanTouch then return end
  D[inst].touching = began or nil
  local s = D[inst].signals[began and "Touched" or "TouchEnded"]
  if s then s:Fire(rootPart) end
  if began then
    local hs = D[humanoid].signals.Touched
    if hs then hs:Fire(inst, rootPart) end
    local rs = D[rootPart].signals.Touched
    if rs then rs:Fire(inst) end
    if Ex.touched then Ex.touched(inst) end
  end
end
function __moved(id, x, y, z, vx, vy, vz, rx, ry, rz)
  local inst = byId[id]
  if not inst then return end
  local d = D[inst]
  d.props.Position = v3(x, y, z)
  if vx then d.vel = v3(vx, vy, vz) end
  if rx then d.props.Orientation = v3(rx, ry, rz) end
  -- parts that fall out of the world are removed (like Roblox's FallenPartsDestroyHeight)
  if y < D[workspace_].props.FallenPartsDestroyHeight and not d.destroyed then inst:Destroy() end
end
function __key(code, down, mx, my)
  if mx and Ex.setMouse then Ex.setMouse(mx, my) end
  local name = code
  name = name:gsub("^Key", ""):gsub("^Digit(%d)", function(n) return ({ "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine" })[tonumber(n)] or "Zero" end)
  if name == "ShiftLeft" then name = "LeftShift" elseif name == "ShiftRight" then name = "RightShift" elseif name == "ControlLeft" then name = "LeftControl" elseif name == "ArrowUp" then name = "Up" elseif name == "ArrowDown" then name = "Down" elseif name == "ArrowLeft" then name = "Left" elseif name == "ArrowRight" then name = "Right" end
  keysDown[name] = down or nil
  local input
  local mpos = Ex.mousePos and Ex.mousePos() or v3()
  local state = down and Enum.UserInputState.Begin or Enum.UserInputState.End
  if name == "MouseButton1" or name == "MouseButton2" then input = { KeyCode = Enum.KeyCode.Unknown, UserInputType = Enum.UserInputType[name], Position = mpos, Delta = v3(), UserInputState = state }
  else input = { KeyCode = Enum.KeyCode[name], UserInputType = Enum.UserInputType.Keyboard, Position = mpos, Delta = v3(), UserInputState = state } end
  if Ex.key then Ex.key(name, down, input) end
  local uis = game:FindFirstChildOfClass("UserInputService")
  if not uis then return end
  local s = D[uis].signals[down and "InputBegan" or "InputEnded"]
  if s then s:Fire(input, false) end
  if down and name == "Space" and D[uis].signals.JumpRequest then D[uis].signals.JumpRequest:Fire() end
end
function __died()
  local d = D[humanoid]
  if not d.dying then
    d.dying = true
    d.props.Health = 0
    signalOf(humanoid, "HealthChanged"):Fire(0)
    signalOf(humanoid, "Died"):Fire()
  end
end
function __respawned()
  local d = D[humanoid]
  if not d then return end
  local wasDead = d.dying
  d.dying = false
  d.props.Health = d.props.MaxHealth
  H.health(d.props.Health, d.props.MaxHealth)
  -- (the game also "respawns" you once when it starts; GUIs only reset after a real death)
  if wasDead and Ex.respawned then Ex.respawned() end
  if player then player.CharacterAdded:Fire(character) end
end
`;

// Draws Roblox-style GUIs (ScreenGui, Frame, TextLabel, TextButton, TextBox, ImageLabel, ScrollingFrame, BillboardGui...)
// as HTML elements on top of the game. The Lua side sends every GUI object with guiAdd/guiSet/guiRemove (see luau.js);
// this file turns their properties into CSS.
//
// How a GUI object becomes HTML:
//   <div class="lg-o">            position + size from UDim2 (scale = % of the parent, offset = pixels), background, border
//     <div class="lg-img">        ImageLabel / ImageButton picture
//     <div class="lg-txt">        the text (TextLabel / TextButton / TextBox)
//     <div class="lg-c">          children go in here (UIPadding moves its edges in, UIListLayout makes it a flexbox)
// UI modifiers (UICorner, UIStroke, UIGradient, UIPadding, UIScale, UIListLayout, UIGridLayout, size constraints) have no
// element of their own: they change their parent's style.

const LAYERS = new Set(["ScreenGui", "BillboardGui", "SurfaceGui"]);
const OBJECTS = new Set(["Frame", "ScrollingFrame", "TextLabel", "TextButton", "TextBox", "ImageLabel", "ImageButton", "CanvasGroup", "ViewportFrame", "VideoFrame"]);
export const GUI_MODIFIERS = new Set(["UICorner", "UIStroke", "UIPadding", "UIListLayout", "UIGridLayout", "UIGradient", "UIScale", "UIAspectRatioConstraint", "UISizeConstraint", "UITextSizeConstraint", "UIFlexItem", "UIPageLayout", "UITableLayout"]);
export const isGuiClass = c => LAYERS.has(c) || OBJECTS.has(c) || GUI_MODIFIERS.has(c);
const TEXT = new Set(["TextLabel", "TextButton", "TextBox"]);
const IMAGE = new Set(["ImageLabel", "ImageButton"]);
const BUTTON = new Set(["TextButton", "ImageButton"]);

// Roblox fonts → web fonts (a few are loaded from Google Fonts the first time a GUI shows up)
const FONTS = {
  Legacy: ["Arial, sans-serif", 400], Arial: ["Arial, sans-serif", 400], ArialBold: ["Arial, sans-serif", 700],
  SourceSans: ["'Source Sans 3', Arial, sans-serif", 400], SourceSansBold: ["'Source Sans 3', Arial, sans-serif", 700], SourceSansSemibold: ["'Source Sans 3', Arial, sans-serif", 600],
  SourceSansLight: ["'Source Sans 3', Arial, sans-serif", 300], SourceSansItalic: ["'Source Sans 3', Arial, sans-serif", 400, "italic"],
  Gotham: ["Montserrat, Arial, sans-serif", 400], GothamMedium: ["Montserrat, Arial, sans-serif", 500], GothamBold: ["Montserrat, Arial, sans-serif", 700], GothamBlack: ["Montserrat, Arial, sans-serif", 900],
  GothamSemibold: ["Montserrat, Arial, sans-serif", 600], BuilderSans: ["Montserrat, Arial, sans-serif", 400], BuilderSansMedium: ["Montserrat, Arial, sans-serif", 500],
  BuilderSansBold: ["Montserrat, Arial, sans-serif", 700], BuilderSansExtraBold: ["Montserrat, Arial, sans-serif", 800],
  Montserrat: ["Montserrat, Arial, sans-serif", 400], Roboto: ["Roboto, Arial, sans-serif", 400], RobotoMono: ["'Roboto Mono', monospace", 400], RobotoCondensed: ["'Roboto Condensed', Arial, sans-serif", 400],
  Code: ["'Roboto Mono', 'Courier New', monospace", 400], Ubuntu: ["Ubuntu, Arial, sans-serif", 400], Nunito: ["Nunito, Arial, sans-serif", 400], Oswald: ["Oswald, Arial, sans-serif", 400],
  FredokaOne: ["'Fredoka', 'Comic Sans MS', sans-serif", 600], Cartoon: ["'Comic Sans MS', 'Fredoka', cursive", 400], ComicNeueAngular: ["'Comic Sans MS', cursive", 400],
  LuckiestGuy: ["'Luckiest Guy', Impact, sans-serif", 400], Bangers: ["Bangers, Impact, sans-serif", 400], Creepster: ["Creepster, Impact, cursive", 400],
  PermanentMarker: ["'Permanent Marker', cursive", 400], IndieFlower: ["'Indie Flower', cursive", 400], PatrickHand: ["'Patrick Hand', cursive", 400], Kalam: ["Kalam, cursive", 400],
  Arcade: ["'Press Start 2P', monospace", 400], SciFi: ["Orbitron, Arial, sans-serif", 500], Michroma: ["Michroma, Orbitron, sans-serif", 400], Highway: ["Arial Narrow, Arial, sans-serif", 400],
  Fantasy: ["Papyrus, fantasy", 400], Antique: ["Georgia, serif", 400], Bodoni: ["'Bodoni Moda', Georgia, serif", 400], Garamond: ["Garamond, Georgia, serif", 400], Merriweather: ["Merriweather, Georgia, serif", 400],
  SpecialElite: ["'Special Elite', 'Courier New', monospace", 400], DenkOne: ["'Denk One', Arial, sans-serif", 400], TitilliumWeb: ["'Titillium Web', Arial, sans-serif", 400],
  JosefinSans: ["'Josefin Sans', Arial, sans-serif", 400], Jura: ["Jura, Arial, sans-serif", 400], Sarpanch: ["Sarpanch, Arial, sans-serif", 600], AmaticSC: ["'Amatic SC', cursive", 700],
  GrenzeGotisch: ["'Grenze Gotisch', serif", 400], Fondamento: ["Fondamento, serif", 400],
};
const WEIGHTS = { Thin: 100, ExtraLight: 200, Light: 300, Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800, Heavy: 900 };
const FONT_CSS = "https://fonts.googleapis.com/css2?family=Source+Sans+3:wght@300;400;600;700&family=Montserrat:wght@400;500;600;700;800;900&family=Fredoka:wght@600&family=Luckiest+Guy&family=Bangers&family=Creepster&family=Permanent+Marker&family=Press+Start+2P&family=Roboto+Mono&family=Orbitron:wght@500&family=Oswald&family=Nunito&family=Indie+Flower&display=swap";
let fontsLoaded = false;
function loadFonts() {
  if (fontsLoaded) return;
  fontsLoaded = true;
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONT_CSS; document.head.appendChild(l);
}

const arr = v => (Array.isArray(v) ? v : v && typeof v === "object" ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : []);
const n = (v, d = 0) => (Number.isFinite(+v) ? +v : d);
const udim2 = v => { const a = arr(v); return [n(a[0]), n(a[1]), n(a[2]), n(a[3])]; };
const udim = v => { const a = arr(v); return [n(a[0]), n(a[1])]; };
const vec2 = (v, d = [0, 0]) => { const a = arr(v); return a.length ? [n(a[0], d[0]), n(a[1], d[1])] : d; };
const calc = (s, o) => `calc(${(s * 100).toFixed(4)}% + ${o}px)`;
const hex = c => (typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c) ? c : "#000000");
function rgba(c, transparency = 0) {
  const h = hex(c);
  const a = Math.max(0, Math.min(1, 1 - n(transparency)));
  return `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** RichText: only a few safe tags are kept (<b> <i> <u> <s> <br> <font color size> <stroke>), everything else is shown as text. */
export function richText(src) {
  let out = "", i = 0;
  const s = String(src);
  const open = [];
  while (i < s.length) {
    if (s[i] === "<") {
      const m = s.slice(i).match(/^<(\/?)(b|i|u|s|br|font|stroke|uc|sc)\b([^<>]*?)\/?>/i);
      if (m) {
        const [all, close, tag0, attrs] = m;
        const tag = tag0.toLowerCase();
        i += all.length;
        if (tag === "br") { out += "<br>"; continue; }
        if (close) { if (open.includes(tag)) { while (open.length) { const t = open.pop(); out += t === "font" || t === "stroke" || t === "uc" || t === "sc" ? "</span>" : `</${t}>`; if (t === tag) break; } } continue; }
        if (tag === "font" || tag === "stroke") {
          const style = [];
          const col = attrs.match(/color\s*=\s*["']?(#[0-9a-f]{6}|rgb\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\))/i);
          const size = attrs.match(/size\s*=\s*["']?(\d+)/i);
          const tr = attrs.match(/transparency\s*=\s*["']?([\d.]+)/i);
          const weight = attrs.match(/weight\s*=\s*["']?(\w+)/i);
          if (col && tag === "font") style.push(`color:${col[1]}`);
          if (col && tag === "stroke") style.push(`-webkit-text-stroke:1px ${col[1]}`);
          if (size) style.push(`font-size:${Math.min(200, +size[1])}px`);
          if (tr) style.push(`opacity:${1 - Math.min(1, +tr[1])}`);
          if (weight) style.push(`font-weight:${WEIGHTS[weight[1]] || (+weight[1] || 400)}`);
          out += `<span style="${style.join(";")}">`;
        } else if (tag === "uc" || tag === "sc") out += `<span style="${tag === "uc" ? "text-transform:uppercase" : "font-variant:small-caps"}">`;
        else out += `<${tag}>`;
        open.push(tag);
        continue;
      }
    }
    out += esc(s[i]); i++;
  }
  while (open.length) { const t = open.pop(); out += t === "font" || t === "stroke" || t === "uc" || t === "sc" ? "</span>" : `</${t}>`; }
  return out;
}
/** Text with RichText tags removed (what Roblox calls ContentText). */
export const plainText = s => String(s).replace(/<br\s*\/?>/gi, "\n").replace(/<\/?(b|i|u|s|font|stroke|uc|sc)\b[^<>]*>/gi, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * Makes the GUI layer inside `container`.
 * opts.onEvent(id, name, a, b): clicks, hovers, typing... (sent to Lua)
 * opts.project(adornee, offset): screen position of a 3D point for BillboardGuis → { x, y, depth, pxPerStud } or null
 * opts.warn(text): shown once per kind of problem
 */
export function createGuiLayer(container, opts = {}) {
  loadFonts();
  const root = document.createElement("div");
  root.className = "lua-gui";
  container.appendChild(root);
  const toasts = document.createElement("div");
  toasts.className = "lg-toasts";
  container.appendChild(toasts);
  const R = new Map(); // id -> record
  const warned = new Set();
  const warnOnce = (key, msg) => { if (!warned.has(key)) { warned.add(key); opts.warn?.(msg); } };
  const fire = (id, name, a, b) => opts.onEvent?.(id, name, a, b);
  let fitQueue = new Set(), billboards = new Set();
  const prompts = new Map();
  const bar = document.createElement("div");
  bar.className = "lg-hotbar"; bar.hidden = true;
  container.appendChild(bar);
  bar.addEventListener("pointerdown", e => e.stopPropagation());
  bar.addEventListener("click", e => { const b = e.target.closest("[data-tool]"); if (b) fire(+b.dataset.tool, "tool"); });

  function make(id, cls) {
    const r = { id, cls, props: {}, parent: null, kids: new Set(), mods: new Set(), el: null, c: null, txt: null, img: null };
    if (GUI_MODIFIERS.has(cls)) return r;
    const el = document.createElement("div");
    el.className = "lg-o lg-" + cls;
    el.dataset.gid = id;
    r.el = el;
    if (IMAGE.has(cls)) { r.img = document.createElement("div"); r.img.className = "lg-img"; el.appendChild(r.img); }
    if (cls === "TextBox") {
      // TextBox: a real text box you can type in
      r.txt = document.createElement("textarea");
      r.txt.className = "lg-txt lg-input";
      r.txt.rows = 1;
      r.txt.spellcheck = false;
      r.txt.addEventListener("focus", () => {
        if (r.props.ClearTextOnFocus !== false && r.txt.value) { r.txt.value = ""; r.props.Text = ""; fire(id, "text", ""); }
        fire(id, "focus");
      });
      r.txt.addEventListener("blur", () => fire(id, "blur", r.enter === true));
      r.txt.addEventListener("input", () => { r.props.Text = r.txt.value; fire(id, "text", r.txt.value); });
      r.txt.addEventListener("keydown", e => {
        e.stopPropagation();
        if (e.key === "Enter" && !(r.props.MultiLine && e.shiftKey)) { e.preventDefault(); r.enter = true; r.txt.blur(); r.enter = false; }
        if (e.key === "Escape") r.txt.blur();
      });
      r.txt.addEventListener("keyup", e => e.stopPropagation());
      el.appendChild(r.txt);
    } else if (TEXT.has(cls)) { r.txt = document.createElement("div"); r.txt.className = "lg-txt"; el.appendChild(r.txt); }
    r.c = document.createElement("div");
    r.c.className = "lg-c";
    el.appendChild(r.c);
    // mouse events (buttons always, other objects when a script listens)
    const pos = e => { const b = root.getBoundingClientRect(); return [Math.round(e.clientX - b.left), Math.round(e.clientY - b.top)]; };
    el.addEventListener("pointerdown", e => {
      if (!interactive(r)) return;
      e.stopPropagation();
      if (e.button === 2) { fire(id, "rdown", ...pos(e)); r.rpress = true; return; }
      r.press = true; el.classList.add("lg-pressed"); fire(id, "down", ...pos(e));
    });
    el.addEventListener("pointerup", e => {
      if (!interactive(r)) return;
      e.stopPropagation();
      if (e.button === 2) { fire(id, "rup", ...pos(e)); if (r.rpress) fire(id, "rclick"); r.rpress = false; return; }
      fire(id, "up", ...pos(e));
      if (r.press && BUTTON.has(cls)) fire(id, "click", ...pos(e));
      r.press = false; el.classList.remove("lg-pressed");
    });
    el.addEventListener("contextmenu", e => { if (interactive(r)) e.preventDefault(); });
    el.addEventListener("pointerenter", e => { if (r.hover) fire(id, "enter", ...pos(e)); });
    el.addEventListener("pointerleave", e => { r.press = false; el.classList.remove("lg-pressed"); if (r.hover) fire(id, "leave", ...pos(e)); });
    el.addEventListener("pointermove", e => { if (r.hover) fire(id, "move", ...pos(e)); });
    el.addEventListener("wheel", e => { if (r.hover && cls !== "ScrollingFrame") fire(id, "wheel", e.deltaY > 0 ? 1 : -1); }, { passive: true });
    if (cls === "ScrollingFrame") el.addEventListener("scroll", () => fire(id, "scroll", Math.round(el.scrollLeft), Math.round(el.scrollTop)), { passive: true });
    return r;
  }
  // buttons, text boxes and scrolling frames take clicks; other objects only when Active or a script listens for the mouse
  const interactive = r => BUTTON.has(r.cls) || r.cls === "TextBox" || r.cls === "ScrollingFrame" || !!r.props.Active || !!r.hover;

  function layoutOf(r) { // the UIListLayout / UIGridLayout inside r, if any
    if (!r) return null;
    for (const m of r.mods) if ((m.cls === "UIListLayout" || m.cls === "UIGridLayout" || m.cls === "UIPageLayout") && m.props.Parent !== false) return m;
    return null;
  }
  const mod = (r, cls) => { for (const m of r.mods) if (m.cls === cls && m.props.Enabled !== false) return m; return null; };

  // ---- turning properties into CSS ----
  function apply(r) {
    if (!r.el) { if (r.parent) apply(r.parent); return; }
    const p = r.props, st = r.el.style, el = r.el;
    if (LAYERS.has(r.cls)) {
      el.className = "lg-layer lg-" + r.cls;
      el.style.display = p.Enabled === false || r.cls === "SurfaceGui" ? "none" : "";
      el.style.zIndex = n(p.DisplayOrder);
      if (r.cls === "SurfaceGui" && p.Enabled !== false) warnOnce("surface", "SurfaceGui isn't drawn here yet (ScreenGui and BillboardGui work).");
      if (r.cls === "BillboardGui") {
        billboards.add(r);
        el.style.zIndex = p.AlwaysOnTop ? 5 : 0;
        el.style.overflow = p.ClipsDescendants ? "hidden" : "visible";
      } else { el.style.inset = "0"; billboards.delete(r); }
      // GuiObjects can't be put straight into PlayerGui; they need a ScreenGui
      return;
    }
    const parentLayout = layoutOf(r.parent);
    const [xs, xo, ys, yo] = udim2(p.Size ?? [0, 100, 0, 100]);
    const [px, pxo, py, pyo] = udim2(p.Position);
    const [ax, ay] = vec2(p.AnchorPoint);
    el.style.display = p.Visible === false || !r.parent ? "none" : "";
    const tf = [];
    if (parentLayout) {
      st.position = "relative"; st.left = st.top = "";
      if (parentLayout.cls === "UIGridLayout") { st.width = st.height = ""; }
      else { st.width = calc(xs, xo); st.height = calc(ys, yo); }
      st.order = layoutOrderOf(r, parentLayout);
      st.flex = "none";
    } else {
      st.position = "absolute"; st.order = "";
      st.left = calc(px, pxo); st.top = calc(py, pyo);
      st.width = calc(xs, xo); st.height = calc(ys, yo);
      if (ax || ay) tf.push(`translate(${-ax * 100}%, ${-ay * 100}%)`);
    }
    // automatic size: grow to fit what's inside
    const auto = String(p.AutomaticSize || "None");
    if (auto === "X" || auto === "XY") { st.width = "max-content"; st.minWidth = calc(xs, xo); } else st.minWidth = "";
    if (auto === "Y" || auto === "XY") { st.height = "max-content"; st.minHeight = calc(ys, yo); } else st.minHeight = "";
    if (n(p.Rotation)) tf.push(`rotate(${n(p.Rotation)}deg)`);
    const scale = mod(r, "UIScale");
    if (scale) { tf.push(`scale(${n(scale.props.Scale, 1)})`); st.transformOrigin = parentLayout ? "center" : `${ax * 100}% ${ay * 100}%`; }
    st.transform = tf.join(" ");
    st.zIndex = n(p.ZIndex, 1);
    // background, border, corners, outline, gradient
    const bgT = n(p.BackgroundTransparency);
    st.backgroundColor = rgba(p.BackgroundColor3 || "#ffffff", bgT);
    const grad = mod(r, "UIGradient");
    if (grad) {
      const cs = arr(grad.props.Color).map(arr), ts = arr(grad.props.Transparency).map(arr);
      const stops = (cs.length ? cs : [[0, "#ffffff"], [1, "#ffffff"]]).map(([t, c]) => {
        let tr = 0;
        if (ts.length) { // transparency at this time (straight line between keypoints)
          for (let i = 0; i < ts.length - 1; i++) if (t >= ts[i][0] && t <= ts[i + 1][0]) { const k = (t - ts[i][0]) / ((ts[i + 1][0] - ts[i][0]) || 1); tr = ts[i][1] + (ts[i + 1][1] - ts[i][1]) * k; }
          if (t > ts[ts.length - 1][0]) tr = ts[ts.length - 1][1];
        }
        const [ox] = vec2(grad.props.Offset);
        return `${rgba(c, Math.max(tr, bgT))} ${((n(t) + ox) * 100).toFixed(2)}%`;
      });
      st.backgroundImage = `linear-gradient(${90 + n(grad.props.Rotation)}deg, ${stops.join(", ")})`;
      st.backgroundBlendMode = "multiply";
      if (bgT >= 1) st.backgroundColor = "transparent";
    } else { st.backgroundImage = ""; st.backgroundBlendMode = ""; }
    const corner = mod(r, "UICorner");
    if (corner) { const [cs2, co] = udim(corner.props.CornerRadius ?? [0, 8]); st.borderRadius = cs2 ? `calc(${cs2 * 100}% + ${co}px)` : `${co}px`; } else st.borderRadius = "";
    const border = n(p.BorderSizePixel);
    const shadows = [];
    if (border > 0 && bgT < 1) shadows.push(`0 0 0 ${border}px ${rgba(p.BorderColor3 || "#1b2a35", bgT)}`);
    const stroke = mod(r, "UIStroke");
    const textStroke = stroke && TEXT.has(r.cls) && String(stroke.props.ApplyStrokeMode || "Contextual") === "Contextual";
    if (stroke && !textStroke) shadows.push(`0 0 0 ${n(stroke.props.Thickness, 1)}px ${rgba(stroke.props.Color || "#000000", stroke.props.Transparency)}`);
    st.boxShadow = shadows.join(", ");
    st.overflow = p.ClipsDescendants || r.cls === "ScrollingFrame" ? (r.cls === "ScrollingFrame" ? "auto" : "hidden") : "visible";
    if (r.cls === "CanvasGroup") st.opacity = 1 - n(p.GroupTransparency);
    // size limits
    const asp = mod(r, "UIAspectRatioConstraint");
    if (asp) { st.aspectRatio = String(n(asp.props.AspectRatio, 1)); if (String(asp.props.DominantAxis || "Width") === "Width") st.height = "auto"; else st.width = "auto"; } else st.aspectRatio = "";
    const lim = mod(r, "UISizeConstraint");
    if (lim) {
      const [mnx, mny] = vec2(lim.props.MinSize), [mxx, mxy] = vec2(lim.props.MaxSize, [Infinity, Infinity]);
      st.minWidth = mnx + "px"; st.minHeight = mny + "px";
      st.maxWidth = Number.isFinite(mxx) ? mxx + "px" : ""; st.maxHeight = Number.isFinite(mxy) ? mxy + "px" : "";
    } else { st.maxWidth = st.maxHeight = ""; }
    el.classList.toggle("lg-hit", interactive(r));
    el.classList.toggle("lg-autocolor", BUTTON.has(r.cls) && p.AutoButtonColor !== false);
    // inside: padding and layouts
    const pad = mod(r, "UIPadding");
    const cst = r.c.style;
    if (pad) {
      const side = k => { const [s2, o2] = udim(pad.props[k]); return s2 ? calc(s2, o2) : o2 + "px"; };
      cst.top = side("PaddingTop"); cst.bottom = side("PaddingBottom"); cst.left = side("PaddingLeft"); cst.right = side("PaddingRight");
    } else cst.top = cst.bottom = cst.left = cst.right = "0";
    if (r.cls === "ScrollingFrame") {
      const [cxs, cxo, cys, cyo] = udim2(p.CanvasSize ?? [0, 0, 2, 0]);
      cst.right = cst.bottom = "auto";
      cst.width = calc(cxs, cxo); cst.height = calc(cys, cyo);
      const autoC = String(p.AutomaticCanvasSize || "None");
      if (autoC !== "None") { if (autoC !== "X") { cst.height = "max-content"; cst.minHeight = "100%"; } if (autoC !== "Y") { cst.width = "max-content"; cst.minWidth = "100%"; } }
      st.scrollbarWidth = n(p.ScrollBarThickness, 12) <= 0 ? "none" : n(p.ScrollBarThickness, 12) < 8 ? "thin" : "";
      st.overflowX = p.ScrollingEnabled === false || String(p.ScrollingDirection || "XY") === "Y" ? "hidden" : "auto";
      st.overflowY = p.ScrollingEnabled === false || String(p.ScrollingDirection || "XY") === "X" ? "hidden" : "auto";
      const cp = vec2(p.CanvasPosition);
      if (!r.scrolled || r.scrollSet !== cp.join()) { r.scrollSet = cp.join(); requestAnimationFrame(() => { el.scrollLeft = cp[0]; el.scrollTop = cp[1]; }); r.scrolled = true; }
    } else { cst.width = cst.height = ""; }
    applyLayout(r);
    if (r.txt) applyText(r);
    if (r.img) applyImage(r);
  }
  function layoutOrderOf(r, layout) {
    if (String(layout.props.SortOrder || "LayoutOrder") === "Name") {
      const names = [...r.parent.kids].filter(k => k.el).map(k => String(k.props.Name || "")).sort();
      return names.indexOf(String(r.props.Name || ""));
    }
    return Math.round(n(r.props.LayoutOrder));
  }
  function applyLayout(r) {
    const cst = r.c.style, L = layoutOf(r);
    if (!L) { cst.display = ""; cst.flexDirection = cst.gap = cst.justifyContent = cst.alignItems = cst.flexWrap = cst.gridTemplateColumns = cst.gridAutoRows = cst.alignContent = cst.justifyItems = ""; return; }
    const lp = L.props;
    const ha = String(lp.HorizontalAlignment || "Left"), va = String(lp.VerticalAlignment || "Top");
    const fl = { Left: "flex-start", Center: "center", Right: "flex-end", Top: "flex-start", Bottom: "flex-end" };
    if (L.cls === "UIGridLayout") {
      const [cxs, cxo, cys, cyo] = udim2(lp.CellSize ?? [0, 100, 0, 100]);
      const [pxs, pxo, pys, pyo] = udim2(lp.CellPadding ?? [0, 5, 0, 5]);
      cst.display = "grid";
      const horiz = String(lp.FillDirection || "Horizontal") === "Horizontal";
      const maxCells = n(lp.FillDirectionMaxCells);
      cst.gridAutoFlow = horiz ? "row" : "column";
      if (horiz) { cst.gridTemplateColumns = maxCells > 0 ? `repeat(${maxCells}, ${calc(cxs, cxo)})` : `repeat(auto-fill, ${calc(cxs, cxo)})`; cst.gridAutoRows = calc(cys, cyo); cst.gridTemplateRows = ""; cst.gridAutoColumns = ""; }
      else { cst.gridTemplateRows = maxCells > 0 ? `repeat(${maxCells}, ${calc(cys, cyo)})` : `repeat(auto-fill, ${calc(cys, cyo)})`; cst.gridAutoColumns = calc(cxs, cxo); cst.gridTemplateColumns = ""; cst.gridAutoRows = ""; }
      cst.gap = ""; cst.columnGap = calc(pxs, pxo); cst.rowGap = calc(pys, pyo);
      cst.justifyContent = fl[ha]; cst.alignContent = fl[va];
      cst.flexDirection = cst.flexWrap = cst.alignItems = "";
    } else {
      const [ps, po] = udim(lp.Padding);
      const vert = String(lp.FillDirection || "Vertical") === "Vertical";
      cst.display = "flex";
      cst.flexDirection = vert ? "column" : "row";
      cst.flexWrap = lp.Wraps ? "wrap" : "nowrap";
      cst.columnGap = cst.rowGap = ""; cst.gap = ps ? calc(ps, po) : po + "px";
      cst.justifyContent = vert ? fl[va] : fl[ha];
      cst.alignItems = vert ? fl[ha] : fl[va];
      cst.gridTemplateColumns = cst.gridAutoRows = cst.gridTemplateRows = cst.gridAutoColumns = "";
    }
  }
  function fontOf(p) {
    const ff = p.FontFace ? arr(p.FontFace) : null;
    let fam, weight, style;
    if (ff && ff[0]) {
      const name = String(ff[0]).replace(/^rbxasset:\/\/fonts\/families\//, "").replace(/\.json$/, "").replace(/\s+/g, "");
      [fam, weight, style] = FONTS[name] || FONTS[name.replace(/(Bold|Medium|Black|Light|Semibold)$/, "")] || [`'${String(ff[0]).replace(/[^\w ]/g, "")}', Arial, sans-serif`, 400];
      if (ff[1] && WEIGHTS[ff[1]]) weight = WEIGHTS[ff[1]];
      if (ff[2] === "Italic") style = "italic";
    } else [fam, weight, style] = FONTS[String(p.Font || "SourceSans")] || FONTS.SourceSans;
    return { fam, weight, style: style || "normal" };
  }
  function applyText(r) {
    const p = r.props, t = r.txt, st = t.style;
    const f = fontOf(p);
    st.fontFamily = f.fam; st.fontWeight = f.weight; st.fontStyle = f.style;
    st.color = rgba(p.TextColor3 || "#000000", p.TextTransparency);
    const xa = String(p.TextXAlignment || "Center"), ya = String(p.TextYAlignment || "Center");
    st.textAlign = xa.toLowerCase();
    st.justifyContent = { Left: "flex-start", Center: "center", Right: "flex-end" }[xa] || "center";
    st.alignItems = { Top: "flex-start", Center: "center", Bottom: "flex-end" }[ya] || "center";
    st.whiteSpace = p.TextWrapped || p.TextScaled ? "pre-wrap" : "pre";
    st.lineHeight = p.LineHeight ? String(n(p.LineHeight, 1)) : "";
    st.textOverflow = String(p.TextTruncate || "None") === "AtEnd" ? "ellipsis" : "";
    const strokeMod = mod(r, "UIStroke");
    const shadows = [];
    if (n(p.TextStrokeTransparency, 1) < 1) { const c = rgba(p.TextStrokeColor3 || "#000000", p.TextStrokeTransparency); shadows.push(`1px 1px 0 ${c}`, `-1px -1px 0 ${c}`, `1px -1px 0 ${c}`, `-1px 1px 0 ${c}`); }
    if (strokeMod && String(strokeMod.props.ApplyStrokeMode || "Contextual") === "Contextual") {
      const w = n(strokeMod.props.Thickness, 1), c = rgba(strokeMod.props.Color || "#000000", strokeMod.props.Transparency);
      for (let a = 0; a < 8; a++) shadows.push(`${(Math.cos(a * Math.PI / 4) * w).toFixed(2)}px ${(Math.sin(a * Math.PI / 4) * w).toFixed(2)}px 0 ${c}`);
    }
    st.textShadow = shadows.join(", ");
    let text = String(p.Text ?? "");
    const maxG = n(p.MaxVisibleGraphemes, -1);
    if (r.cls === "TextBox") {
      if (t.value !== text && document.activeElement !== t) t.value = text;
      t.placeholder = String(p.PlaceholderText || "");
      t.readOnly = p.TextEditable === false;
      t.style.setProperty("--ph", rgba(p.PlaceholderColor3 || "#b2b2b2"));
      t.style.resize = "none";
      t.style.overflow = p.MultiLine ? "auto" : "hidden";
    } else if (p.RichText) t.innerHTML = richText(maxG >= 0 ? plainText(text).slice(0, maxG) : text);
    else t.textContent = maxG >= 0 ? [...text].slice(0, maxG).join("") : text;
    if (p.TextScaled) { fitQueue.add(r); } else { st.fontSize = n(p.TextSize, 14) + "px"; }
  }
  // TextScaled: biggest size (up to 100, or the UITextSizeConstraint's limits) that fits the box
  function fitText(r) {
    if (!r.el.isConnected || r.el.offsetParent === null) return;
    const t = r.txt, box = r.el.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const lim = mod(r, "UITextSizeConstraint");
    let lo = lim ? n(lim.props.MinTextSize, 1) : 1, hi = lim ? n(lim.props.MaxTextSize, 100) : 100;
    if (r.cls === "TextBox") { t.style.fontSize = Math.max(lo, Math.min(hi, box.height * 0.7)) + "px"; return; }
    const fits = size => { t.style.fontSize = size + "px"; return t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 1; };
    let best = lo;
    for (let i = 0; i < 9 && lo <= hi; i++) { const mid = Math.floor((lo + hi) / 2); if (fits(mid)) { best = mid; lo = mid + 1; } else hi = mid - 1; }
    t.style.fontSize = best + "px";
  }
  let warnedAsset = false;
  function applyImage(r) {
    const p = r.props, st = r.img.style;
    const src = opts.resolve ? opts.resolve(String(p.Image || "")) : String(p.Image || "");
    let url = "";
    if (/^https:\/\/[^\s"'()]+$/i.test(src) || /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(src)) url = src;
    else if (/^(rbxasset|rbxassetid|rbxthumb|http:\/\/www\.roblox)/i.test(src) && !warnedAsset) { warnedAsset = true; opts.warn?.(`Images from Roblox (${src.slice(0, 40)}) can't be loaded here. Use an https:// image link instead.`); }
    st.backgroundImage = url ? `url("${url}")` : "";
    st.opacity = 1 - n(p.ImageTransparency);
    const scale = String(p.ScaleType || "Stretch");
    st.backgroundSize = scale === "Fit" ? "contain" : scale === "Crop" ? "cover" : scale === "Tile" ? vec2(udim2(p.TileSize ?? [1, 0, 1, 0]).filter((_, i) => i % 2 === 0)).map(v => v * 100 + "%").join(" ") : "100% 100%";
    st.backgroundRepeat = scale === "Tile" ? "repeat" : "no-repeat";
    st.backgroundPosition = "center";
    // ImageColor3 tints the picture (multiply)
    const tint = hex(p.ImageColor3 || "#ffffff");
    st.backgroundColor = tint.toLowerCase() === "#ffffff" || !url ? "" : tint;
    st.backgroundBlendMode = tint.toLowerCase() === "#ffffff" ? "" : "multiply";
    st.webkitMaskImage = st.maskImage = tint.toLowerCase() === "#ffffff" || !url ? "" : `url("${url}")`;
    st.webkitMaskSize = st.maskSize = st.backgroundSize;
    st.webkitMaskRepeat = st.maskRepeat = "no-repeat";
    st.webkitMaskPosition = st.maskPosition = "center";
  }

  function attach(r, parentId) {
    const parent = parentId ? R.get(parentId) : null;
    if (r.parent && r.parent !== parent) { r.parent.kids.delete(r); r.parent.mods.delete(r); }
    r.parent = parent;
    if (GUI_MODIFIERS.has(r.cls)) {
      if (parent) { parent.mods.add(r); apply(parent); if (r.cls === "UIListLayout" || r.cls === "UIGridLayout") parent.kids.forEach(apply); }
      return;
    }
    if (parent) { parent.kids.add(r); (parent.c || parent.el).appendChild(r.el); }
    else if (LAYERS.has(r.cls)) root.appendChild(r.el);
    else r.el.remove(); // a GuiObject without a ScreenGui doesn't show
  }

  const api = {
    root,
    add(id, parentId, cls, props) {
      let r = R.get(id);
      const isNew = !r;
      if (!r) { r = make(id, cls); R.set(id, r); }
      const oldParent = r.parent;
      Object.assign(r.props, props || {});
      if (props?._listen) r.hover = true;
      attach(r, parentId);
      if (isNew || oldParent !== r.parent) apply(r);
    },
    set(id, props) {
      const r = R.get(id);
      if (!r) return;
      Object.assign(r.props, props);
      if (props._listen) r.hover = true;
      apply(r);
      // things that change how the children are placed
      if (r.el && ("Name" in props || "LayoutOrder" in props) && r.parent && layoutOf(r.parent)) r.parent.kids.forEach(apply);
      if (GUI_MODIFIERS.has(r.cls) && r.parent && (r.cls === "UIListLayout" || r.cls === "UIGridLayout")) r.parent.kids.forEach(apply);
      if (r.el && ("Size" in props || "Visible" in props)) for (const k of r.kids) if (k.props.TextScaled) fitQueue.add(k);
    },
    remove(id) {
      const r = R.get(id);
      if (!r) return;
      const drop = x => { R.delete(x.id); billboards.delete(x); fitQueue.delete(x); x.kids.forEach(drop); x.mods.forEach(drop); };
      drop(r);
      if (r.parent) { r.parent.kids.delete(r); r.parent.mods.delete(r); if (!r.el) { apply(r.parent); r.parent.kids.forEach(apply); } }
      r.el?.remove();
    },
    /** [x, y, width, height] in pixels from the top-left of the game (AbsolutePosition / AbsoluteSize). */
    rect(id) {
      const r = R.get(id);
      if (!r?.el) return [0, 0, 0, 0];
      const b = r.el.getBoundingClientRect(), o = root.getBoundingClientRect();
      return [b.left - o.left, b.top - o.top, b.width, b.height];
    },
    /** Width and height of a TextLabel's text (TextBounds). */
    textBounds(id) {
      const r = R.get(id);
      if (!r?.txt) return [0, 0];
      const range = document.createRange(); range.selectNodeContents(r.txt);
      const b = range.getBoundingClientRect();
      return [Math.round(b.width), Math.round(b.height)];
    },
    contentSize(id) { // UIListLayout.AbsoluteContentSize
      const r = R.get(id);
      const c = r?.parent?.c;
      if (!c) return [0, 0];
      return [c.scrollWidth, c.scrollHeight];
    },
    focus(id, on) { const r = R.get(id); if (r?.cls === "TextBox") on ? r.txt.focus() : r.txt.blur(); },
    /** Every frame: place BillboardGuis over their parts and size TextScaled text. */
    frame() {
      for (const r of billboards) {
        const p = r.props;
        if (p.Enabled === false) { r.el.style.display = "none"; continue; }
        const off = arr(p.StudsOffset || p.StudsOffsetWorldSpace).map(Number);
        const pt = opts.project?.(p._adornee, off.length ? off : [0, 0, 0]);
        const maxD = n(p.MaxDistance, Infinity) || Infinity;
        if (!pt || pt.depth > maxD) { r.el.style.display = "none"; continue; }
        const [xs, xo, ys, yo] = udim2(p.Size ?? [0, 200, 0, 50]);
        const w = xs * pt.pxPerStud + xo, h = ys * pt.pxPerStud + yo;
        const [sx, sy] = vec2(p.SizeOffset);
        Object.assign(r.el.style, { display: "", left: `${pt.x - w / 2 + sx * w}px`, top: `${pt.y - h / 2 - sy * h}px`, width: `${w}px`, height: `${h}px`, zIndex: p.AlwaysOnTop ? 5 : 1 });
      }
      if (fitQueue.size) { const q = fitQueue; fitQueue = new Set(); q.forEach(fitText); }
      for (const pr of prompts.values()) {
        const pt = opts.project?.(pr.data.adornee, [0, 0.5, 0]);
        if (!pt) { pr.el.style.display = "none"; continue; }
        Object.assign(pr.el.style, { display: "", left: pt.x + "px", top: pt.y + "px" });
      }
    },
    refit() { for (const r of R.values()) if (r.props.TextScaled) fitQueue.add(r); },
    /** StarterGui:SetCore("SendNotification", {...}) */
    notify(title, text, seconds = 5, buttons = []) {
      const t = document.createElement("div");
      t.className = "lg-toast";
      t.innerHTML = `<b>${esc(title || "")}</b>${text ? `<div>${esc(text)}</div>` : ""}`;
      toasts.appendChild(t);
      setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, Math.max(1, Math.min(60, n(seconds, 5))) * 1000);
    },
    /** ProximityPrompt bubble: data = { adornee, action, object, key, hold, holding } or null to hide. */
    prompt(id, data) {
      let pr = prompts.get(id);
      if (!data) { pr?.el.remove(); prompts.delete(id); return; }
      if (!pr) {
        const el = document.createElement("button");
        el.type = "button"; el.className = "lg-prompt";
        el.addEventListener("pointerdown", e => { e.stopPropagation(); fire(id, "prompt", true); });
        el.addEventListener("pointerup", e => { e.stopPropagation(); fire(id, "prompt", false); });
        el.addEventListener("pointerleave", () => fire(id, "prompt", false));
        root.appendChild(el);
        pr = { el }; prompts.set(id, pr);
      }
      pr.data = data;
      pr.el.innerHTML = `<span class="lg-pkey">${esc(String(data.key || "E").replace(/^Key/, ""))}</span><span class="lg-ptxt">${data.object ? `<small>${esc(data.object)}</small>` : ""}<b>${esc(data.action || "Interact")}</b></span>${data.hold > 0 ? `<i class="lg-pbar" style="${data.holding ? `animation-duration:${data.hold}s` : "animation:none;width:0"}"></i>` : ""}`;
    },
    /** The tool bar at the bottom (Backpack): list of { id, name, eq } */
    hotbar(list) {
      bar.innerHTML = (list || []).map((t, i) => `<button type="button" class="lg-tool ${t.eq ? "eq" : ""}" data-tool="${t.id}"><small>${i + 1}</small>${esc(t.name || "Tool")}</button>`).join("");
      bar.hidden = !list?.length;
    },
    clear() { root.innerHTML = ""; R.clear(); billboards.clear(); fitQueue.clear(); },
    destroy() { root.remove(); toasts.remove(); bar.remove(); R.clear(); },
  };
  addEventListener("resize", api.refit);
  const oldDestroy = api.destroy;
  api.destroy = () => { removeEventListener("resize", api.refit); oldDestroy(); };
  return api;
}

// Luau → Lua 5.3: Roblox's Luau adds some syntax that plain Lua doesn't have.
// This turns it into normal Lua before a script runs (the Lua engine, fengari, only understands Lua 5.3).
// Handles: compound assignment (+= -= *= /= //= %= ^= ..=), continue, `string {interpolation}`,
// type annotations on locals / parameters / returns, `x :: T` casts, `type`/`export type` lines,
// 1_000 / 0b1010 numbers and if-expressions (local x = if a then b else c).
const KEYWORDS = new Set("and break do else elseif end false for function goto if in local nil not or repeat return then true until while".split(" "));
function tokenize(src) {
  const toks = [];
  let i = 0;
  const n = src.length;
  const push = (type, start, end) => toks.push({ type, v: src.slice(start, end), s: start, e: end });
  while (i < n) {
    const c = src[i];
    if (c === "\n") { push("nl", i, i + 1); i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === "-" && src[i + 1] === "-") {
      const st = i;
      const m = /^--\[(=*)\[/.exec(src.slice(i, i + 40));
      if (m) { const close = "]" + m[1] + "]"; const j = src.indexOf(close, i); i = j < 0 ? n : j + close.length; }
      else { while (i < n && src[i] !== "\n") i++; }
      push("comment", st, i); continue;
    }
    if (c === "[" && /^\[=*\[/.test(src.slice(i, i + 40))) {
      const m = /^\[(=*)\[/.exec(src.slice(i)); const close = "]" + m[1] + "]";
      const j = src.indexOf(close, i); const st = i; i = j < 0 ? n : j + close.length; push("string", st, i); continue;
    }
    if (c === '"' || c === "'") {
      const st = i; i++;
      while (i < n && src[i] !== c && src[i] !== "\n") { if (src[i] === "\\") i++; i++; }
      i++; push("string", st, i); continue;
    }
    if (c === "`") {
      const st = i; i++;
      let depth = 0;
      while (i < n) { if (src[i] === "\\") { i += 2; continue; } if (src[i] === "{") depth++; else if (src[i] === "}") depth--; else if (src[i] === "`" && depth === 0) break; i++; }
      i++; push("interp", st, i); continue;
    }
    if (/[A-Za-z_]/.test(c)) { const st = i; while (i < n && /[A-Za-z0-9_]/.test(src[i])) i++; push(KEYWORDS.has(src.slice(st, i)) ? "kw" : "name", st, i); continue; }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1]))) {
      const st = i;
      if (c === "0" && /[xX]/.test(src[i + 1])) { i += 2; while (i < n && /[0-9a-fA-F_]/.test(src[i])) i++; }
      else if (c === "0" && /[bB]/.test(src[i + 1])) { i += 2; while (i < n && /[01_]/.test(src[i])) i++; }
      else { while (i < n && /[0-9._]/.test(src[i])) i++; if (/[eE]/.test(src[i])) { i++; if (/[+-]/.test(src[i])) i++; while (i < n && /[0-9]/.test(src[i])) i++; } }
      push("num", st, i); continue;
    }
    const three = src.slice(i, i + 3), two = src.slice(i, i + 2);
    if (["..=", "//=", "..."].includes(three)) { push("op", i, i + 3); i += 3; continue; }
    if (["+=", "-=", "*=", "/=", "%=", "^=", "==", "~=", "<=", ">=", "..", "::", "//", "->"].includes(two)) { push("op", i, i + 2); i += 2; continue; }
    push("op", i, i + 1); i++;
  }
  return toks;
}

function convertNumber(v) { // Luau allows 1_000 and 0b1010
  v = v.replace(/_/g, "");
  if (/^0[bB][01]+$/.test(v)) return String(parseInt(v.slice(2), 2));
  return v;
}

function convertInterp(raw) { // `Hello {name}!` → ("Hello " .. tostring(name) .. "!")
  const body = raw.slice(1, -1);
  const parts = [];
  let buf = "", i = 0;
  while (i < body.length) {
    const c = body[i];
    if (c === "\\" && i + 1 < body.length) { buf += c + body[i + 1]; i += 2; continue; }
    if (c === "{") {
      let depth = 1, j = i + 1;
      while (j < body.length && depth) { if (body[j] === "{") depth++; else if (body[j] === "}") depth--; j++; }
      if (buf) parts.push(JSON.stringify(buf).replace(/\\\\/g, "\\"));
      parts.push(`tostring(${transpile(body.slice(i + 1, j - 1))})`);
      buf = ""; i = j; continue;
    }
    buf += c; i++;
  }
  if (buf || !parts.length) parts.push(JSON.stringify(buf).replace(/\\\\/g, "\\"));
  return "(" + parts.join(" .. ") + ")";
}

export function transpile(src) {
  const T = tokenize(src);
  const out = [];          // list of { s, e, text } replacements
  const replace = (s, e, text) => out.push({ s, e, text });
  const sig = i => { while (i < T.length && (T[i].type === "nl" || T[i].type === "comment")) i++; return i; };
  const stack = [];        // blocks: { kind: "loop"|"func"|"other", cont: false }
  let pendingLoop = false, pendingFunc = false, inParams = 0, localDecl = false, parenDepth = 0;

  // skip a type expression starting at index i; stops at any of the given tokens at depth 0
  const skipType = (i, stops) => {
    let depth = 0;
    while (i < T.length) {
      const t = T[i];
      if (depth === 0 && (stops.includes(t.v) || t.type === "nl" && stops.includes("\n"))) break;
      if (t.type === "kw" && depth === 0 && !["nil", "function"].includes(t.v)) break;
      if (["(", "{", "<", "["].includes(t.v)) depth++;
      else if ([")", "}", ">", "]"].includes(t.v)) { if (depth === 0) break; depth--; }
      i++;
    }
    return i;
  };

  // ---- `if a then b elseif c then d else e` used as a value (Luau) ----
  // Lua 5.3 has no if-expressions, so it becomes a tiny function that returns the right value:
  //   (function() if a then return b elseif c then return d else return e end end)()
  const EXPR_BEFORE = new Set(["=", "(", ",", "{", "[", "return", "..", "+", "-", "*", "/", "//", "%", "^", "==", "~=", "<", ">", "<=", ">=", "and", "or", "not", "in", "#"]);
  const CONTINUES = new Set(["..", "+", "-", "*", "/", "//", "%", "^", "==", "~=", "<", ">", "<=", ">=", "and", "or", ".", ":", "(", "["]);
  const prevSig = i => { let j = i - 1; while (j >= 0 && (T[j].type === "nl" || T[j].type === "comment")) j--; return T[j]; };
  const asValue = text => transpile("return " + text).slice(7);   // "return " in front makes a leading `if` an expression too
  function ifExpr(i) {
    const parts = [];           // [{ cond, val }] then { val } for else
    let j = i + 1, depth = 0, mode = "cond", start = j, cond = null;
    const piece = (a, b) => src.slice(T[a].s, T[b - 1].e);
    while (j < T.length) {
      const k = T[j];
      if (k.type === "kw" && k.v === "if" && depth === 0 && !(mode === "last" && j > start)) { const r = ifExpr(j); if (!r) return null; j = r.end; continue; } // nested
      if (k.v === "(" || k.v === "[" || k.v === "{" || (k.type === "kw" && k.v === "function")) depth++;
      else if (k.v === ")" || k.v === "]" || k.v === "}" || (k.type === "kw" && k.v === "end" && depth > 0)) {
        if (depth === 0) break;
        depth--;
      }
      if (depth === 0) {
        if (mode === "cond" && k.type === "kw" && k.v === "then") { cond = piece(start, j); mode = "val"; start = j + 1; }
        else if (mode === "val" && k.type === "kw" && (k.v === "elseif" || k.v === "else")) {
          parts.push({ cond, val: piece(start, j) });
          mode = k.v === "else" ? "last" : "cond"; start = j + 1;
        } else if (mode === "last") {
          const stop = [",", ";"].includes(k.v) || (k.type === "kw" && ["then", "do", "end", "else", "elseif", "until", "local", "return", "if", "for", "while", "repeat", "function"].includes(k.v) && j > start);
          if (stop) break;
          if (k.type === "nl" && j > start) {
            const nx = T[sig(j)];
            if (!nx || !(CONTINUES.has(nx.v) && nx.type !== "kw" || nx.type === "kw" && (nx.v === "and" || nx.v === "or"))) break;
          }
        }
      }
      j++;
    }
    if (mode !== "last" || j <= start) return null;
    let end = j;
    while (end > start && (T[end - 1].type === "nl" || T[end - 1].type === "comment")) end--;
    const last = piece(start, end);
    let text = "(function() ";
    parts.forEach((p, n) => { text += `${n ? "elseif" : "if"} ${asValue(p.cond)} then return ${asValue(p.val)} `; });
    return { end, text: text + `else return ${asValue(last)} end end)()` };
  }

  for (let i = 0; i < T.length; i++) {
    const t = T[i], prev = T[i - 1];
    if (t.type === "kw" && t.v === "if" && EXPR_BEFORE.has(prevSig(i)?.v)) {
      const r = ifExpr(i);
      if (r) { replace(t.s, T[r.end - 1].e, r.text); i = r.end - 1; continue; }
    }
    if (t.type === "num") { const v = convertNumber(t.v); if (v !== t.v) replace(t.s, t.e, v); continue; }
    if (t.type === "interp") { replace(t.s, t.e, convertInterp(t.v)); continue; }
    if (t.type === "nl") { localDecl = false; continue; }
    if (t.type === "comment" || t.type === "string") continue;

    // type declarations: `type X = ...` / `export type X = ...` at the start of a statement
    if (t.type === "name" && (t.v === "type" || (t.v === "export" && T[sig(i + 1)]?.v === "type"))) {
      const j0 = t.v === "export" ? sig(i + 1) : i;
      const nameTok = T[sig(j0 + 1)];
      const atStart = !prev || prev.type === "nl" || prev.v === ";" || prev.type === "comment";
      if (atStart && nameTok?.type === "name") {
        let j = sig(j0 + 1) + 1, depth = 0;
        while (j < T.length) {
          if (["(", "{", "<", "["].includes(T[j].v)) depth++;
          else if ([")", "}", ">", "]"].includes(T[j].v)) depth--;
          if (T[j].type === "nl" && depth <= 0 && !(T[j + 1] && ["|", "&"].includes(T[sig(j + 1)]?.v))) break;
          j++;
        }
        replace(t.s, (T[j - 1] || t).e, "");
        i = j - 1; continue;
      }
    }

    if (t.type === "kw") {
      if (t.v === "while" || t.v === "for") pendingLoop = true;
      else if (t.v === "do") { if (pendingLoop) { stack.push({ kind: "loop" }); pendingLoop = false; } else stack.push({ kind: "other" }); }
      else if (t.v === "repeat") stack.push({ kind: "loop", repeat: true });
      else if (t.v === "if") stack.push({ kind: "other" });
      else if (t.v === "function") { stack.push({ kind: "func" }); pendingFunc = true; }
      else if (t.v === "local") localDecl = true;
      else if (t.v === "end" || t.v === "until") {
        const b = stack.pop();
        if (b && b.kind === "loop" && b.cont) replace(t.s, t.s, "::__continue__:: ");
      }
      continue;
    }

    if (t.type === "name" && t.v === "continue") {
      // `continue` as a statement (not a variable)
      const next = T[sig(i + 1)];
      if (!next || !["=", ".", "[", "(", ":", ","].includes(next.v)) {
        for (let k = stack.length - 1; k >= 0; k--) {
          if (stack[k].kind === "func") break;
          if (stack[k].kind === "loop") { stack[k].cont = true; replace(t.s, t.e, "goto __continue__"); break; }
        }
      }
      continue;
    }

    if (t.type === "name" && pendingFunc) {
      // function name or generic parameters: function foo<T>(...)
      const nx = T[i + 1];
      if (nx && nx.v === "<") { const j = skipType(i + 2, [">"]); replace(nx.s, T[j].e, ""); i = j; }
      continue;
    }

    if (t.type === "op") {
      if (t.v === "(") {
        parenDepth++;
        if (pendingFunc) { inParams = parenDepth; pendingFunc = false; }
        continue;
      }
      if (t.v === ")") {
        if (inParams === parenDepth) {
          inParams = 0;
          const nx = T[i + 1];
          if (nx && nx.v === ":") { // return type
            const j = skipType(i + 2, ["\n"]);
            replace(nx.s, T[j - 1].e, ""); i = j - 1;
          }
        }
        parenDepth--;
        continue;
      }
      if (t.v === ":" && (inParams === parenDepth && inParams > 0 || localDecl) && prev && (prev.type === "name" || prev.v === "...")) {
        // parameter / local type annotation
        const j = skipType(i + 1, [",", ")", "=", "\n"]);
        replace(t.s, T[j - 1].e, ""); i = j - 1;
        continue;
      }
      if (t.v === "=" && localDecl) { localDecl = false; continue; }
      if (t.v === "::") {
        const nx = T[i + 1], nx2 = T[i + 2];
        if (nx && nx.type === "name" && nx2 && nx2.v === "::") { i += 2; continue; } // goto label
        const j = skipType(i + 1, [",", ")", "=", "\n", "]", "}", ";", "then", "do"]);
        replace(t.s, T[j - 1].e, ""); i = j - 1;
        continue;
      }
      const m = /^(\+|-|\*|\/\/|\/|%|\^|\.\.)=$/.exec(t.v);
      if (m) {
        // compound assignment: walk back over the target (a.b[c].d)
        let a = i - 1, depth = 0;
        while (a >= 0) {
          const tk = T[a];
          if (tk.v === "]") depth++;
          else if (tk.v === "[") { depth--; a--; continue; }
          if (depth > 0) { a--; continue; }
          if (tk.type === "name" || tk.v === ".") { a--; continue; }
          break;
        }
        const startTok = T[a + 1];
        const target = src.slice(startTok.s, prev.e);
        let b = i + 1, d2 = 0;
        const rhsIf = T[sig(i + 1)]?.type === "kw" && T[sig(i + 1)].v === "if" ? ifExpr(sig(i + 1)) : null;
        if (rhsIf) b = rhsIf.end;
        while (!rhsIf && b < T.length) {
          const tk = T[b];
          if (["(", "{", "["].includes(tk.v)) d2++;
          else if ([")", "}", "]"].includes(tk.v)) { if (d2 === 0) break; d2--; }
          if (d2 === 0 && (tk.type === "nl" || tk.v === ";")) break;
          if (d2 === 0 && tk.type === "kw" && ["end", "else", "elseif", "until"].includes(tk.v)) break;
          b++;
        }
        const exprEnd = T[b - 1].e;
        const exprStart = T[i + 1].s;
        const exprText = asValue(src.slice(exprStart, exprEnd));
        replace(t.s, exprEnd, `= ${target} ${m[1]} (${exprText})`);
        i = b - 1;
        continue;
      }
    }
  }
  out.sort((x, y) => x.s - y.s || x.e - y.e);
  let res = "", pos = 0;
  for (const r of out) { if (r.s < pos) continue; res += src.slice(pos, r.s) + r.text; pos = r.e; }
  return res + src.slice(pos);
}


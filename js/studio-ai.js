// (The old 🤖 Studio AI helper that wrote code with a chat AI was removed when AI friends became the learning buddy
// (rl-buddy.js). This file keeps the one non-AI piece Studio still uses: jumpCheck, which checks that every jump in a
// course can be made. The other exports are empty on purpose, so studio.js and studio-advanced.js still import fine.)
export const initStudioAI = () => {};
export const aiOutput = () => {};
export const aiPlayStopped = () => {};
export const aiProjectChanged = () => {};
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

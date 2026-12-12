// Spotting people who fly or speed-hack.
//
// Everything in a web game runs on the player's own computer, so someone with the browser's developer tools
// can change their own copy of the game (fly, move super fast...). We can't stop that on their computer,
// but everyone ELSE's game sees where they are, and real movement has limits: gravity always pulls you down,
// and nobody runs at 100 studs a second for long. Each player's game watches the others and flags anyone
// who breaks those limits. What happens then is up to the game (Blitz Arena ignores their hits).
//
// createWatch({ floorAt(x, z, y) -> height of the ground under that spot (or null), maxSpeed, maxHover, onFlag(id, why) })
//   .see(id, x, y, z, dead)  call whenever a new position for that player arrives; returns true if they're flagged
//   .flagged(id)             is this player flagged?
//   .forget(id)              they left
export function createWatch({ floorAt = () => 0, maxSpeed = 45, maxHover = 4.5, onFlag = () => {} } = {}) {
  const S = new Map();
  const fresh = (x, y, z, t) => ({ x, y, z, t, fast: 0, air: 0, airY: y, flagged: false, flagT: 0, why: "", wx: x, wz: z, wt: t });
  function flag(id, s, why) {
    s.flagT = performance.now() / 1000;
    if (s.flagged) return;
    s.flagged = true; s.why = why;
    onFlag(id, why);
  }
  return {
    see(id, x, y, z, dead = false) {
      const t = performance.now() / 1000;
      let s = S.get(id);
      if (!s) { S.set(id, fresh(x, y, z, t)); return false; }
      const dt = t - s.t;
      if (dt < 0.03) return s.flagged;
      // forget an old flag after a minute of behaving normally
      if (s.flagged && t - s.flagT > 60) { s.flagged = false; s.why = ""; }
      if (dead || dt > 3) { Object.assign(s, { x, y, z, t, fast: 0, air: 0, airY: y, wx: x, wz: z, wt: t }); return s.flagged; }
      // too fast: more than maxSpeed for over 1.5 seconds. Single big jumps (respawning, teleport pads) don't count.
      // Speed is measured over at least 0.75 s, not between two updates: when someone lags, their updates stop and
      // then arrive in a burst, which looks super fast update-to-update but is normal speed over the whole stretch.
      const step = Math.hypot(x - s.x, z - s.z);
      if (step > 25) { s.wx = x; s.wz = z; s.wt = t; }          // a teleport: start measuring again from here
      else if (t - s.wt >= 0.75) {
        const span = t - s.wt, sp = Math.hypot(x - s.wx, z - s.wz) / span;
        s.fast = sp > maxSpeed ? s.fast + span : Math.max(0, s.fast - span * 0.5);
        if (s.fast > 1.5) flag(id, s, "speed");
        s.wx = x; s.wz = z; s.wt = t;
      }
      // flying: well above the ground and not coming down. Gravity brings real jumps (even rocket jumps
      // and launch pads) back down within a couple of seconds; falling off the map doesn't count either.
      const fl = floorAt(x, z, y);
      const high = fl == null ? false : y - fl > 3;
      if (high) {
        if (s.air === 0) s.airY = y;
        s.air += dt;
        s.airY = Math.max(s.airY, y) - 0; // highest point so far
        if (s.air > maxHover && y > s.airY - 4) flag(id, s, "flying");
      } else { s.air = 0; s.airY = y; }
      s.x = x; s.y = y; s.z = z; s.t = t;
      return s.flagged;
    },
    flagged: id => !!S.get(id)?.flagged,
    why: id => S.get(id)?.why || "",
    forget: id => S.delete(id),
  };
}

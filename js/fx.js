// Little effects shared by the games: sound effects (built-in synth sounds from sound.js)
// and 3D particle bursts / floating embers for three.js games.
import { createSoundSystem } from "./sound.js";

// ---------- sound effects ----------
let snd = null, n = 0, muted = false;
try { muted = localStorage.getItem("bh_sfx_off") === "1"; } catch {}
/** Play a built-in sound: click pop jump coin ding hit hurt explosion laser shoot swoosh whoosh powerup levelup win lose error step splash bell beep countdown go */
export function sfx(name, volume = 0.45) {
  if (muted) return;
  try { snd ||= createSoundSystem({}); snd.play("fx" + (n++ % 12), { id: "blockhaven://" + name, volume }); } catch {}
}
export const setSfxMuted = v => { muted = !!v; try { localStorage.setItem("bh_sfx_off", v ? "1" : "0"); } catch {} };
export const sfxMuted = () => muted;

// ---------- 3D particles ----------
/**
 * createFx(THREE, scene) -> { burst(x, y, z, color, count, speed), embers(cx, cz, size, y), step(dt) }
 * burst: little cubes that fly out and fall (checkpoints, coins, finishing).
 * embers: glowing specks that float up forever (lava).
 */
export function createFx(THREE, scene) {
  const bursts = [];
  const cube = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  function burst(x, y, z, color = 0xffd54a, count = 18, speed = 7) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
    const mesh = new THREE.InstancedMesh(cube, mat, count);
    const parts = Array.from({ length: count }, () => ({
      p: new THREE.Vector3(x, y, z),
      v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.9 + 2, (Math.random() - 0.5) * speed),
      r: Math.random() * 6,
    }));
    scene.add(mesh);
    bursts.push({ mesh, mat, parts, life: 1.1 });
  }
  let ember = null;
  function embers(cx, cz, size = 160, y = 0, count = 220, color = 0xff8a3d) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { pos[i * 3] = cx + (Math.random() - 0.5) * size; pos[i * 3 + 1] = y + Math.random() * 40; pos[i * 3 + 2] = cz + (Math.random() - 0.5) * size; }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.35, transparent: true, opacity: 0.85, depthWrite: false }));
    scene.add(pts);
    ember = { pts, pos, y, count };
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  function step(dt) {
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt;
      b.mat.opacity = Math.max(0, Math.min(1, b.life * 1.5));
      b.parts.forEach((p, k) => {
        p.v.y -= 18 * dt; p.p.addScaledVector(p.v, dt); p.r += dt * 8;
        q.setFromEuler(e.set(p.r, p.r * 0.7, 0));
        b.mesh.setMatrixAt(k, m4.compose(p.p, q, one));
      });
      b.mesh.instanceMatrix.needsUpdate = true;
      if (b.life <= 0) { scene.remove(b.mesh); b.mat.dispose(); b.mesh.dispose(); bursts.splice(i, 1); }
    }
    if (ember) {
      const a = ember.pos;
      for (let i = 0; i < ember.count; i++) {
        a[i * 3 + 1] += dt * (1.5 + (i % 5) * 0.4);
        a[i * 3] += Math.sin(a[i * 3 + 1] * 0.3 + i) * dt * 0.4;
        if (a[i * 3 + 1] > ember.y + 40) a[i * 3 + 1] = ember.y;
      }
      ember.pts.geometry.attributes.position.needsUpdate = true;
    }
  }
  return { burst, embers, step };
}

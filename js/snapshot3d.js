// 📷 A picture of a three.js scene, for Studio's thumbnails ("Use current view").
//
// Why not just copy the 3D view (canvas.toDataURL)? On a real graphics chip (like a Chromebook's) the browser is
// allowed to wipe the 3D view's picture as soon as it has been shown on screen, unless the page asks it to keep it
// ("preserveDrawingBuffer", which makes everything a bit slower). Then the copy comes out completely black. It worked
// on some computers and not others, which is why it was hard to spot.
//
// So instead: draw the scene once more into a separate, hidden picture (a "render target"), read its pixels back
// ourselves (readRenderTargetPixels), and put them on a normal 2D canvas. Nothing can wipe that, and the Studio view
// on screen doesn't change size or flicker while it happens.
import * as THREE from "three";

let rt = null, rtSize = 0;
/**
 * renderer, scene, camera: the Studio's own. before/after: hide and show things that shouldn't be in the picture
 * (the grid, selection outline, move arrows). Returns a JPEG data URL (size × size pixels).
 */
export function snapshotScene(renderer, scene, camera, { size = 320, quality = 0.8, before, after } = {}) {
  if (!rt || rtSize !== size) {
    rt?.dispose();
    rt = new THREE.WebGLRenderTarget(size, size, { samples: renderer.capabilities.isWebGL2 ? 4 : 0 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;   // (the same colors as on screen)
    rtSize = size;
  }
  const aspect = camera.aspect, prevTarget = renderer.getRenderTarget();
  before?.();
  camera.aspect = 1; camera.updateProjectionMatrix();
  const px = new Uint8Array(size * size * 4);
  try {
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
  } finally {
    renderer.setRenderTarget(prevTarget);
    camera.aspect = aspect; camera.updateProjectionMatrix();
    after?.();
  }
  // the pixels come out bottom row first: flip them while copying onto a 2D canvas
  const c = document.createElement("canvas"); c.width = c.height = size;
  const x = c.getContext("2d"), img = x.createImageData(size, size), row = size * 4;
  for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * row, (size - y) * row), y * row);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;   // (fully opaque, so a see-through sky can't turn black in the JPEG)
  x.putImageData(img, 0, 0);
  return c.toDataURL("image/jpeg", quality);
}

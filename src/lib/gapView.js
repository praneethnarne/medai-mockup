/**
 * On a phone a full-window scene shares the screen with words above and below it. This keeps the
 * scene inside the empty element between them, and moves it there gently when the words change.
 * reach: how much of the world, from the middle to an edge, has to fit; distance: the camera's, for that.
 */
export default function gapView(canvas, camera, gap, reach, distance) {
  let now = null; // [middle of the gap in pixels, pixels for `reach` twice]
  let goal = null;
  const apply = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    camera.fov = 2 * Math.atan(((h / now[1]) * reach) / distance) * (180 / Math.PI);
    camera.setViewOffset(w, h, 0, h / 2 - now[0], w, h);
    camera.updateProjectionMatrix();
  };
  return {
    /** Measure again. False where there is no gap: the words stand beside the scene. */
    measure() {
      const g = gap?.getBoundingClientRect();
      if (!g?.height) {
        now = goal = null;
        return false;
      }
      const c = canvas.getBoundingClientRect();
      goal = [g.top + g.height / 2 - c.top, Math.min(g.height, c.width * 0.86)];
      now ??= goal;
      apply();
      return true;
    },
    /** One step towards it. True while it still has some way to go. */
    step(k) {
      if (!goal || now === goal) return false;
      now = now.map((v, i) => v + (goal[i] - v) * k);
      if (Math.abs(goal[0] - now[0]) + Math.abs(goal[1] - now[1]) < 0.5) now = goal;
      apply();
      return now !== goal;
    },
  };
}

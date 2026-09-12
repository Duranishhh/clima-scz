// Draw a chart when it is about to be seen. The first time it also plays its
// entrance; redrawing the page in another theme or language does not.

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const seen = new Set();
const MARGIN = 220;

/** Calls draw(entering) once, when the node is within reach of the viewport. */
export function whenVisible(key, node, draw) {
  const go = (near) => {
    const entering = !seen.has(key) && !calm.matches;
    seen.add(key);
    draw(entering && near);
  };
  const box = node.getBoundingClientRect();
  // Already on screen: at once, or a theme change would show an empty card first.
  if (box.top < innerHeight + MARGIN && box.bottom > -MARGIN) { go(true); return; }
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    if (node.isConnected) go(true);
  }, { rootMargin: `${MARGIN / 4}px` });
  io.observe(node);
}

/** Runs step(0..1) over the duration, easing out. */
export function animate(ms, step) {
  const t0 = performance.now();
  const frame = (now) => {
    const x = Math.min(1, (now - t0) / ms);
    step(1 - (1 - x) ** 3);
    if (x < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

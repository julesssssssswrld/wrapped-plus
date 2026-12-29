// The drifting green cloud behind the welcome screen.
(function (root) {
  const LH = root.LH || (root.LH = {});

  const FRAME_MS = 32;

  // A repeatable random number from 0 to 1 for a whole-numbered point.
  function hash(x, y, z) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  const mix = (a, b, t) => a + (b - a) * t;

  // Randomness that changes smoothly between those points.
  function noise(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const ease = t => t * t * (3 - 2 * t);
    const fx = ease(x - xi);
    const face = k => mix(
      mix(hash(xi, yi, k), hash(xi + 1, yi, k), fx),
      mix(hash(xi, yi + 1, k), hash(xi + 1, yi + 1, k), fx),
      ease(y - yi),
    );
    return mix(face(zi), face(zi + 1), ease(z - zi));
  }

  // Where the parts of the cloud are `time` seconds in: two green patches and a dark one.
  function cloudAt(time, width, height, seed) {
    const wander = track => noise(time * 0.13, track, seed) - 0.5;
    const size = 1 + 0.35 * wander(0);
    return {
      greens: [
        {
          x: width * (0.5 + 0.22 * wander(1)), y: height * (0.57 + 0.16 * wander(2)),
          rx: width * 0.44 * size, ry: height * 0.45 * size,
          stops: [[0, 'rgba(29, 185, 84, 0.3)'], [0.55, 'rgba(29, 185, 84, 0.13)'], [1, 'rgba(29, 185, 84, 0)']],
        },
        {
          x: width * (0.66 + 0.5 * wander(3)), y: height * (0.38 + 0.35 * wander(4)),
          rx: width * 0.28, ry: height * 0.32,
          stops: [[0, 'rgba(14, 122, 56, 0.34)'], [1, 'rgba(14, 122, 56, 0)']],
        },
      ],
      shade: {
        x: width * (0.4 + 0.5 * wander(5)), y: height * (0.3 + 0.2 * wander(6)),
        rx: width * 0.23, ry: height * 0.23,
        stops: [[0, 'rgba(0, 0, 0, 0.55)'], [1, 'rgba(0, 0, 0, 0)']],
      },
    };
  }

  function drawPatch(context, patch) {
    context.save();
    context.translate(patch.x, patch.y);
    context.scale(patch.rx, patch.ry);
    const fill = context.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, colour] of patch.stops) fill.addColorStop(at, colour);
    context.fillStyle = fill;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  }

  function draw(context, width, height, time, seed) {
    const cloud = cloudAt(time, width, height, seed);
    context.clearRect(0, 0, width, height);
    for (const patch of [...cloud.greens, cloud.shade]) drawPatch(context, patch);
  }

  function start(canvas) {
    const context = canvas.getContext('2d');
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    const seed = Math.floor(Math.random() * 1000000);
    let frame = 0;
    let painted = -Infinity;

    function paint(milliseconds) {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      // A hidden screen has no size, so drawing stops until it is shown again.
      if (!width || !height) return;
      if (!still.matches) frame = window.requestAnimationFrame(paint);
      // The cloud moves slowly, so about 30 frames a second is enough.
      if (milliseconds - painted < FRAME_MS) return;
      painted = milliseconds;
      const ratio = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(context, width, height, still.matches ? 0 : milliseconds / 1000, seed);
    }

    function redraw() {
      window.cancelAnimationFrame(frame);
      painted = -Infinity;
      frame = window.requestAnimationFrame(paint);
    }

    new ResizeObserver(redraw).observe(canvas);
    still.addEventListener('change', redraw);
  }

  LH.backdrop = { cloudAt };
  if (typeof module !== 'undefined') module.exports = LH.backdrop;

  const canvas = typeof document === 'undefined' ? null : document.querySelector('#backdrop');
  if (canvas) start(canvas);
})(globalThis);

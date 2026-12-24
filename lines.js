/* The background: thin lines drifting like the sand dunes around Pilani. Three of them carry BITS's colours. */
const Lines = (() => {
  const cv = document.getElementById('lines'), g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)'), N = 26, THREAD = { 9: '#f6a91b', 13: '#5bb4e0', 17: '#e5303c' };
  let top = .5, aim = .5, fade = 0, want = 1, nudge = 0, px = -1, py = 0, pk = 0, pw = 0, prev = 0;
  function paint(ms) {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, 2), W = Math.round(w * d), H = Math.round(h * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    top += (aim - top) * .06; fade += (want - fade) * .07; pk += (pw - pk) * .06; nudge *= .965; if (calm.matches) { top = aim; fade = want; }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); if (fade < .01) return;
    const css = getComputedStyle(document.documentElement), bg = css.getPropertyValue('--bg'), ink = css.getPropertyValue('--sand'), t = calm.matches ? 30 : ms / 1000, step = Math.max(6, w / 180), room = h * (1.04 - top);
    g.globalAlpha = fade; g.lineJoin = 'round';
    for (let i = 0; i < N; i++) {
      const k = i / (N - 1), y0 = h * top + room * (.1 + .9 * Math.pow(k, 1.35)), amp = room * (.1 + .19 * k), s = 1.7 - .9 * k; g.beginPath();
      for (let x = -step; x <= w + step; x += step) {
        const u = x / 1000 * s + i * .115, a = 1 - Math.abs(Math.sin(u * 1.5 + t * .035 + i * .05)), b = 1 - Math.abs(Math.sin(u * .67 - t * .022 + 1.7)), c = Math.sin(u * 4.2 + t * .1 + i * .4);
        let y = y0 - amp * (a * a * .8 + b * b * .9 + c * .05); const dx = (x - px) / 150, dy = (y0 - py) / 130; y -= pk * 22 * Math.exp(-dx * dx - dy * dy) + nudge * 16 * Math.sin(x / 70 - t * 5 + i * .5) * Math.exp(-Math.pow((x / w - 1 + nudge) * 3, 2));
        x < 0 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
      g.strokeStyle = THREAD[i] || ink; g.lineWidth = THREAD[i] ? 1.8 : 1; g.stroke(); g.lineTo(w + step, h + 9); g.lineTo(-step, h + 9); g.closePath(); g.globalCompositeOperation = 'source-over';
    }
  }
  function loop(ms) { if (document.hidden) return; requestAnimationFrame(loop); if (ms - prev < 30) return; prev = ms; paint(ms); }
  const run = () => calm.matches ? paint(0) : requestAnimationFrame(loop);
  document.addEventListener('visibilitychange', () => document.hidden || run()); addEventListener('resize', () => paint(prev));
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { px = e.clientX; py = e.clientY; pw = 1; } }, { passive: true }); document.addEventListener('pointerleave', () => pw = 0); run();
  return { go(y, a) { aim = y; want = a; if (calm.matches) paint(0); }, nudge() { nudge = 1; }, redraw() { if (calm.matches) paint(0); }, snap() { top = aim; fade = want; paint(performance.now()); } };
})();

'use strict';
// „Jak to probíhá“: 3D pero vykreslí růži ve čtyřech fázích podle scrollu (skica, obrys, stínování, hotovo).
// Bez JS a při omezeném pohybu je vidět rovnou hotová kresba.
(() => {
  const box = document.querySelector('#steps');
  if (!box) return;
  const figure = box.querySelector('.craft-figure'), svg = figure.querySelector('.rose'), pen = figure.querySelector('.steps-pen');
  const items = [...box.querySelectorAll('li')], reduced = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 810px)');
  const measure = list => {
    let total = 0;
    const parts = [...list].map(el => { const length = el.getTotalLength(); const start = total; total += length; return { el, length, start, shown: -1 }; });
    return { parts, total };
  };
  const sketchGroup = svg.querySelector('.rose-sketch'), tone = svg.querySelector('.rose-tone'), hatch = svg.querySelector('.rose-hatch');
  const sketch = measure(sketchGroup.querySelectorAll('path')), line = measure(svg.querySelectorAll('.rose-line path'));
  const full = hatch.getAttribute('d'), strokes = full.split('M').slice(1).map(s => 'M' + s);
  let frame = 0, hatched = -1, x = 0, y = 0, placed = false;
  const clamp = v => Math.min(1, Math.max(0, v));
  function draw(set, p) {
    const at = set.total * p;
    let tip = null;
    for (const part of set.parts) {
      const shown = Math.min(part.length, Math.max(0, at - part.start));
      if (shown !== part.shown) {
        part.shown = shown;
        part.el.style.strokeDasharray = part.length + ' ' + (part.length + 9);
        part.el.style.strokeDashoffset = part.length - shown;
        part.el.style.visibility = shown ? 'visible' : 'hidden';
      }
      if (shown > 0 && shown < part.length) tip = part.el.getPointAtLength(shown);
    }
    return tip;
  }
  function shade(p) {
    const n = Math.round(strokes.length * p);
    if (n !== hatched) { hatched = n; hatch.setAttribute('d', strokes.slice(0, n).join('') || 'M0 0'); }
    if (!n || n >= strokes.length) return null;
    const end = strokes[n - 1].split('L').pop().split(' ');
    return { x: +end[0], y: +end[1] };
  }
  function paint() {
    frame = 0;
    const still = reduced.matches, anchor = innerHeight * (narrow.matches ? .74 : .6);
    const p = items.map(li => { const r = li.getBoundingClientRect(); return still ? 1 : clamp((anchor - r.top) / (r.height * .9)); });
    const now = p.filter(v => v > 0).length - 1;
    items.forEach((li, i) => li.classList.toggle('now', still || i === Math.max(0, now)));
    const a = draw(sketch, p[0]), b = draw(line, p[1]), c = shade(p[2]);
    sketchGroup.style.opacity = 1 - p[1] * .75 - p[2] * .25;
    tone.style.opacity = p[2] * .3 + p[3] * .7;
    const tip = c || b || a;
    pen.style.opacity = tip ? 1 : 0;
    if (!tip) { placed = false; return; }
    // Pero dojíždí za špičkou, aby při přeskoku na další linku neposkakovalo.
    const r = svg.getBoundingClientRect(), f = figure.getBoundingClientRect(), k = Math.min(r.width / 600, r.height / 480);
    const tx = r.left - f.left + (r.width - 600 * k) / 2 + (tip.x - 20) * k, ty = r.top - f.top + (r.height - 480 * k) / 2 + (tip.y - 95) * k;
    if (!placed) { x = tx; y = ty; placed = true; }
    x += (tx - x) * .35; y += (ty - y) * .35;
    pen.style.translate = x.toFixed(1) + 'px ' + y.toFixed(1) + 'px';
    if (Math.abs(tx - x) + Math.abs(ty - y) > .6) schedule();
  }
  function schedule() { if (!frame) frame = requestAnimationFrame(paint); }
  function mode() {
    box.classList.toggle('craft-live', !reduced.matches);
    pen.hidden = reduced.matches || !pen.src;
    schedule();
  }
  function sprite() {
    const s = window.SidorPen?.sprite;
    if (!s) return;
    pen.src = s.src; pen.style.setProperty('--fx', s.fx); pen.style.setProperty('--fy', s.fy);
    mode();
  }
  box.style.setProperty('--craft-bg', getComputedStyle(box.closest('.process-section')).backgroundColor);
  mode(); paint();
  addEventListener('sidorpen', sprite); sprite();
  addEventListener('scroll', schedule, { passive: true });
  reduced.addEventListener('change', mode);
  new ResizeObserver(schedule).observe(box);
})();

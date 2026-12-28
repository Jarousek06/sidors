'use strict';
// Kroky „Jak to probíhá“: čáru kreslí pero podle scrollu. Bez JS i při omezeném pohybu zůstává vše čitelné.
(() => {
  const box = document.querySelector('#steps');
  if (!box) return;
  const svg = box.querySelector('svg'), guide = svg.querySelector('.steps-guide'), ink = svg.querySelector('.steps-ink');
  const pen = box.querySelector('.steps-pen'), items = [...box.querySelectorAll('li')];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let length = 0, frame = 0, marks = [];
  function layout() {
    const h = box.offsetHeight, x = svg.clientWidth / 2;
    if (!h) return;
    // Mírně nerovná linka jako od ruky
    let d = 'M' + x + ' 6';
    for (let y = 6, i = 0; y < h - 6; i++) {
      const next = Math.min(h - 6, y + 90), bend = i % 2 ? 5 : -5;
      d += ' C' + (x + bend) + ' ' + (y + 30) + ' ' + (x + bend) + ' ' + (next - 30) + ' ' + x + ' ' + next;
      y = next;
    }
    guide.setAttribute('d', d); ink.setAttribute('d', d);
    length = ink.getTotalLength();
    ink.style.strokeDasharray = length;
    marks = items.map(li => li.offsetTop + 14);
    paint();
  }
  function paint() {
    frame = 0;
    const r = box.getBoundingClientRect(), p = reduced.matches ? 1 : Math.min(1, Math.max(0, (innerHeight * .5 - r.top) / r.height));
    const point = ink.getPointAtLength(length * p);
    ink.style.strokeDashoffset = length * (1 - p);
    items.forEach((li, i) => li.classList.toggle('inked', point.y >= marks[i]));
    const visible = p > 0 && p < 1;
    pen.style.opacity = visible ? 1 : 0;
    if (visible) pen.style.translate = (svg.getBoundingClientRect().left - r.left + point.x) + 'px ' + point.y + 'px';
  }
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
  function sprite() {
    const s = window.SidorPen?.sprite;
    if (!s) return;
    pen.src = s.src;
    pen.style.setProperty('--fx', s.fx); pen.style.setProperty('--fy', s.fy);
    pen.hidden = reduced.matches;
  }
  box.classList.add('steps-ready');
  addEventListener('sidorpen', sprite); sprite();
  addEventListener('scroll', schedule, { passive: true });
  reduced.addEventListener('change', () => { sprite(); paint(); });
  new ResizeObserver(layout).observe(box);
})();

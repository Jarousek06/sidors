'use strict';
// Formulář: klepnutí na postavu doplní umístění, posuvník ukáže velikost vedle ruky (1 jednotka výkresu = 1 mm).
(() => {
  const form = document.querySelector('#booking-form');
  if (!form) return;
  const placement = form.querySelector('#placement'), parts = [...form.querySelectorAll('.body-part')];
  const size = form.querySelector('#size'), output = form.querySelector('#size-output'), motif = form.querySelector('#size-motif'), style = form.querySelector('#style');
  const mark = () => { const v = placement.value.trim().toLowerCase(); parts.forEach(p => p.classList.toggle('on', p.dataset.part === v)); };
  parts.forEach(p => p.addEventListener('click', () => {
    const same = p.classList.contains('on');
    placement.value = same ? '' : p.dataset.part[0].toUpperCase() + p.dataset.part.slice(1);
    placement.dispatchEvent(new Event('input', { bubbles: true }));
  }));
  placement.addEventListener('input', mark);
  // Růže je v kresbě široká 570 jednotek a má střed v bodě 320, 338.
  const resize = () => motif.setAttribute('transform', 'translate(425 210) scale(' + size.value * 10 / 570 + ') translate(-320 -338)');
  size.addEventListener('input', () => {
    size.dataset.touched = '1'; output.textContent = 'asi ' + size.value + ' cm';
    size.setAttribute('aria-valuetext', size.value + ' centimetrů'); resize();
  });
  const voucher = () => form.classList.toggle('is-voucher', style.value === 'Dárkový poukaz');
  style.addEventListener('change', voucher);
  document.querySelectorAll('[data-voucher],#similar').forEach(el => el.addEventListener('click', () => setTimeout(voucher)));
  resize(); mark(); voucher();
})();
// Mobilní lišta s kontaktem: schová se v úvodu, ve studiu a u formuláře, kde už kontakt je, i při otevřeném menu.
(() => {
  const bar = document.querySelector('#contact-bar'), menu = document.querySelector('.menu-toggle');
  if (!bar || !('IntersectionObserver' in window)) return;
  const visible = new Set();
  const update = () => bar.classList.toggle('show', !visible.size && menu.getAttribute('aria-expanded') !== 'true');
  const watch = new IntersectionObserver(entries => {
    entries.forEach(e => e.isIntersecting ? visible.add(e.target) : visible.delete(e.target));
    update();
  });
  document.querySelectorAll('#uvod,#kontakt,#konzultace,footer').forEach(el => watch.observe(el));
  new MutationObserver(update).observe(menu, { attributes: true, attributeFilter: ['aria-expanded'] });
})();

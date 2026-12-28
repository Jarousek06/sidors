'use strict';
(() => {
  const d = document, root = d.documentElement;
  const hero = d.querySelector('.hero'), svg = d.querySelector('#signature');
  const machine = d.querySelector('#machine'), bar = d.querySelector('#scroll-progress');
  const hint = d.querySelector('#motion-hint'), wordTwo = d.querySelector('#word-two'), contact = d.querySelector('#ink-contact');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 810px)');
  const paths = [...svg.querySelectorAll('[data-ink]')];
  let trigger = null, active = false, laidOut = false, progress = 0, mobile = narrow.matches;
  let total = 0;
  let marks = [];
  // Length sampling happens only on setup. Path length is independent of the SVG's display size.
  const strokes = paths.map(p => ({ path:p, len:p.getTotalLength(), wordTwo:p.closest('#word-two') !== null, last:-1 }));
  const clamp = v => Math.min(1, Math.max(0,v));
  // The 3D pen (assets/pen3d.min.js) loads later; keep the latest state for it.
  const pen = window.SidorPen = window.SidorPen || {};
  function sendPen(state) { pen.state=state; if(pen.update)pen.update(state); }
  function layout() {
    mobile = narrow.matches;
    svg.setAttribute('viewBox', mobile ? '0 -28 530 588' : '0 0 980 420');
    wordTwo.setAttribute('transform', mobile ? 'translate(-461 165)' : 'translate(0 0)');
    // Responsive re-layout preserves progress, including when a device rotates.
    let cursor = 0;
    marks = strokes.map((s, i) => {
      const start = cursor;
      cursor += s.len;
      const end = cursor;
      const gap = i === strokes.length - 1 ? 0 : 20;
      cursor += gap;
      return {...s, start, end, gap};
    });
    total = cursor;
    laidOut = true;
  }
  function position(s, length) {
    const pt = s.path.getPointAtLength(Math.min(s.len, Math.max(0,length)));
    return {x:pt.x+(s.wordTwo && mobile ? -461:0), y:pt.y+(s.wordTwo && mobile?165:0)};
  }
  function paint(value) {
    if (!active || !laidOut) return;
    progress = clamp(value);
    // Ink motion is proportionate to true path length. Separate strokes lift the needle.
    const distance = total * clamp((.055 + progress*.945) / .93);
    hero.style.setProperty('--hero-progress',progress.toFixed(4));
    let at = marks.at(-1), point, lift = 0;
    for (let i=0; i<marks.length; i++) {
      const item=marks[i], draw= Math.min(item.len,Math.max(0,distance-item.start));
      if (Math.abs(draw-item.last)>.025 || draw===0 || draw===item.len) {
        if(item.last !== draw){item.path.style.strokeDashoffset = String(item.len-draw);item.last=draw;}
      }
      if(distance>=item.start && distance<=item.end+item.gap) {
        at=item;
        if(distance>item.end && i+1<marks.length) {
          const fraction=(distance-item.end)/item.gap;
          const from=position(item,item.len), to=position(marks[i+1],0);
          const eased=fraction*fraction*(3-2*fraction);
          point={x:from.x+(to.x-from.x)*eased,y:from.y+(to.y-from.y)*eased};
          lift=Math.sin(fraction*Math.PI)*8;
        }else point=position(item,draw);
      }
    }
    if(!point)point=position(at,at.len);
    const scale=mobile?1.12:1;
    machine.setAttribute('transform', 'translate('+point.x.toFixed(2)+' '+(point.y-lift).toFixed(2)+') scale('+scale+')');
    machine.style.opacity=String(1-clamp((progress-.93)/.07));
    machine.setAttribute('visibility',progress>=.999?'hidden':'visible');
    contact.style.opacity=lift>1?'0':'1';
    sendPen({x:point.x,y:point.y-lift,lift,progress,distance,scale:mobile?1.12:1,opacity:1-clamp((progress-.93)/.07),visible:progress<.999});
    bar.style.transform='scaleX('+progress+')';
    // No layout reads, network calls or per-frame animation outside this single scroll trigger.
  }
  function staticLogo(){
    active=false;
    if(trigger){trigger.kill();trigger=null}
    root.classList.remove('ink-motion');
    paths.forEach(p=>{p.style.strokeDasharray='none';p.style.strokeDashoffset='0'});
    machine.setAttribute('visibility','hidden');
    machine.style.opacity='0';
    sendPen({visible:false});
    bar.style.transform='scaleX(1)';
    hint.textContent='Portfolio';
    hero.style.setProperty('--hero-progress','0');
  }
  function init() {
    const prior=trigger?trigger.progress:progress;
    layout();
    staticLogo();
    if (reduced.matches || !window.gsap || !window.ScrollTrigger) return;
    window.gsap.registerPlugin(window.ScrollTrigger);
    active=true;
    root.classList.add('ink-motion');
    marks.forEach(item=>{item.path.style.strokeDasharray=item.len+' '+item.len;item.last=-1});
    hint.textContent='Scrolluj, sleduj podpis';
    // Sticky scene preserves native scrolling and touch. ScrollTrigger is the single progress source.
    trigger=window.ScrollTrigger.create({
      trigger:hero,
      start:'top top+='+d.querySelector('.site-header').offsetHeight,
      end:()=>'+='+Math.max(1,hero.offsetHeight-hero.querySelector('.hero-scene').offsetHeight),
      invalidateOnRefresh:true,
      onUpdate:self=>paint(self.progress),
      onRefresh:self=>paint(self.progress)
    });
    paint(trigger.progress ?? prior);
    window.ScrollTrigger.refresh();
  }
  reduced.addEventListener('change',init);
  narrow.addEventListener('change',init);
  init();
})();

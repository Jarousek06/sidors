'use strict';
(() => {
  const d = document, root = d.documentElement;
  root.classList.add('js-ready');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const menu = d.querySelector('.menu-toggle'), nav = d.querySelector('#site-nav');
  const works = [...d.querySelectorAll('.work')];
  const filters = [...d.querySelectorAll('.filter')];
  const gallery = d.querySelector('#gallery-grid'), count = d.querySelector('#gallery-count');
  const dialog = d.querySelector('#lightbox'), dialogImage = d.querySelector('#dialog-image');
  const form = d.querySelector('#booking-form'), style = d.querySelector('#style');
  const idea = d.querySelector('#idea'), message = d.querySelector('#message');
  const result = d.querySelector('#message-result'), copyStatus = d.querySelector('#copy-status');
  const photo = d.querySelector('.dialog-media');
  let activeFilter = 'all', current = 0, returnFocus = null;
  let activeWorks = works.slice(), touchStart = null;
  let decorReady=false, decorRefreshFrame=0;
  let selectedWork=null;
  const inspiration=d.querySelector('#selected-inspiration'),inspirationImage=d.querySelector('#inspiration-image'),inspirationTitle=d.querySelector('#inspiration-title');
  const genericIdea='Chci probrat vlastní variantu tohohle motivu.';
  const voucherIdea='Mám zájem o dárkový poukaz v hodnotě ';
  const showAll=d.querySelector('#show-all');
  let expanded=false;
  function scheduleDecorRefresh(){
    if(!decorReady||decorRefreshFrame)return;
    decorRefreshFrame=requestAnimationFrame(()=>{decorRefreshFrame=0;window.ScrollTrigger?.refresh()});
  }
  // Accessible, one-time entrance choreography. Static content stays visible without JS.
  const entranceTargets = [...d.querySelectorAll('.mask-title,.reveal,.image-wipe,.work-photo')];
  let observer = null;
  function resetReveals(){
    if(observer)observer.disconnect();
    root.classList.toggle('motion-ready', !reduce.matches && 'IntersectionObserver' in window);
    entranceTargets.forEach(el=>{el.classList.remove('waiting','entered');if(el.dataset.seen)el.classList.add('seen')});
    if(reduce.matches||!('IntersectionObserver' in window))return;
    observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{
        if(!entry.isIntersecting)return;
        const el=entry.target;
        el.classList.remove('waiting');el.classList.add('entered');
        el.dataset.seen='1';observer.unobserve(el);
        // Keep only the finished state so hover transforms can take over.
        setTimeout(()=>{el.classList.remove('entered');el.classList.add('seen')},1150);
      });
    },{threshold:.12,rootMargin:'0px 0px -3% 0px'});
    entranceTargets.forEach(el=>{
      if(el.dataset.seen)return;
      if(el.classList.contains('work-photo')){
        const i=Number(el.closest('.work').dataset.index);
        el.style.setProperty('--reveal-delay',Math.min(i%3*70,140)+'ms');
      }
      el.classList.add('waiting');observer.observe(el);
    });
  }
  resetReveals();
  d.addEventListener('focusin',event=>{
    const target=event.target.closest('.reveal.waiting,.mask-title.waiting')||event.target.closest('.work')?.querySelector('.work-photo.waiting');
    if(target){target.classList.remove('waiting');target.dataset.seen='1';observer?.unobserve(target)}
  });
  if ('IntersectionObserver' in window) {
    const sections = [...nav.querySelectorAll('a')].map(a=>d.querySelector(a.getAttribute('href'))).filter(Boolean);
    const activeObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if(entry.isIntersecting) nav.querySelectorAll('a').forEach(a => {
          const selected = a.hash === '#' + entry.target.id;
          a.classList.toggle('active',selected);
          if(selected) a.setAttribute('aria-current','location'); else a.removeAttribute('aria-current');
        });
      });
    },{rootMargin:'-18% 0px -58% 0px'});
    [...sections,d.querySelector('#uvod')].forEach(section=>activeObserver.observe(section));
  }
  const headerProgress=d.querySelector('.page-progress span');
  let progressFrame=0;
  function pageProgress(){
    progressFrame=0;
    const max=root.scrollHeight-innerHeight;
    headerProgress.style.transform='scaleX('+ Math.min(1,Math.max(0,max>0?scrollY/max:0))+')';
  }
  const scheduleProgress=()=>{if(!progressFrame)progressFrame=requestAnimationFrame(pageProgress)};
  addEventListener('scroll',scheduleProgress,{passive:true});addEventListener('resize',scheduleProgress,{passive:true});scheduleProgress();
  const closeMenu = () => {
    nav.classList.remove('open');
    menu.setAttribute('aria-expanded','false');
  };
  menu.addEventListener('click', () => {
    const open = menu.getAttribute('aria-expanded') === 'true';
    nav.classList.toggle('open',!open);
    menu.setAttribute('aria-expanded', String(!open));
  });
  nav.addEventListener('click',e=>{if(e.target.closest('a')) closeMenu()});
  d.addEventListener('click',e=>{
    if(menu.getAttribute('aria-expanded')==='true' && !e.target.closest('.site-header')) closeMenu();
  });
  d.addEventListener('keydown',e=>{
    if(e.key==='Escape' && menu.getAttribute('aria-expanded')==='true'){closeMenu();menu.focus()}
  });
  matchMedia('(min-width:811px)').addEventListener('change',e=>{if(e.matches)closeMenu()});
  const updateMotion = () => root.classList.toggle('reduce-motion', reduce.matches);
  reduce.addEventListener('change',()=>{updateMotion();resetReveals()});
  updateMotion();
  // One portfolio: two exhibition groups surrounding a native, manually controlled filmstrip.
  // The ten original buttons are moved (never cloned) when styles are filtered.
  const firstGrid=d.querySelector('#exhibit-first'), lastGrid=d.querySelector('#exhibit-last');
  const film=d.querySelector('.film-stage'), track=d.querySelector('#film-track');
  const railControls=d.querySelector('.rail-controls'), railPrev=d.querySelector('#rail-prev'),railNext=d.querySelector('#rail-next');
  let measuredWidth=0, railFrame=0;
  const animations=new Map();
  const place=(x,y)=>'translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)';
  const initialGroup=w=>Number(w.dataset.index)<3?firstGrid:Number(w.dataset.index)<7?track:lastGrid;
  function stopAnimation(w){const animation=animations.get(w);if(animation){animation.cancel();animations.delete(w)}}
  function measurePrevious(){
    const out=new Map();
    if(reduce.matches)return out;
    activeWorks.forEach(w=>{
      if(w.hidden||w.parentElement===track)return;
      const parent=w.parentElement,r=w.getBoundingClientRect(),bounds=parent.getBoundingClientRect();
      out.set(w,{parent,x:r.left-bounds.left,y:r.top-bounds.top,opacity:Number(getComputedStyle(w).opacity)||0});
    });
    return out;
  }
  function updateRail(){
    railFrame=0;
    if(film.hidden)return;
    const max=Math.max(0,track.scrollWidth-track.clientWidth), x=track.scrollLeft;
    railPrev.disabled=x<2;railNext.disabled=x>=max-2;
  }
  function scheduleRail(){if(!railFrame)railFrame=requestAnimationFrame(updateRail)}
  function resetWork(w){
    stopAnimation(w);w.style.removeProperty('width');w.style.removeProperty('height');w.style.removeProperty('transform');
  }
  function layoutMasonry(grid,items,animate,previous){
    if(grid.hidden||!items.length){grid.style.removeProperty('height');grid.classList.remove('masonry-ready');return}
    const width=grid.clientWidth;if(!width)return;
    const gap=parseFloat(getComputedStyle(grid).getPropertyValue('--masonry-gap'))||16;
    const maxCols=width>=860?3:2;
    const columns=Math.max(1,Math.min(maxCols,items.length));
    const editorial=columns===3&&activeFilter==='all';
    const mobileFeature=maxCols===2&&items.length===3&&activeFilter==='all';
    const available=width-gap*(columns-1);
    const widths=editorial?[available*.42,available*.31,available*.27]:
      Array.from({length:columns},()=>columns===1?Math.min(width,540):(width-gap*(maxCols-1))/maxCols);
    const occupied=widths.reduce((sum,w)=>sum+w,0)+gap*(columns-1);
    const offsets=widths.map((w,i)=>(width-occupied)/2+widths.slice(0,i).reduce((sum,v)=>sum+v+gap,0));
    const bottoms=Array.from({length:columns},(_,i)=>editorial?(i===1?Math.min(94,width*.065):i===2?Math.min(38,width*.026):0):0);
    grid.classList.add('masonry-ready');
    items.forEach((w,i)=>{
      const featured=mobileFeature&&i===0;
      const col=mobileFeature?Math.max(0,i-1):i<columns?i:bottoms.indexOf(Math.min(...bottoms));
      const itemWidth=featured?Math.min(width,550):widths[col];
      const x=featured?(width-itemWidth)/2:offsets[col], y=featured?0:bottoms[col];
      const ratio=Number(w.dataset.ratio)||.75;
      const photoHeight=itemWidth/((editorial&&i===0)||featured?Math.max(.81,ratio):ratio);
      stopAnimation(w);w.style.width=itemWidth+'px';w.style.height='auto';
      const captionHeight=Math.max(66,w.querySelector('.work-meta').getBoundingClientRect().height);
      const h=photoHeight+captionHeight;
      w.style.height=h+'px';w.style.transform=place(x,y);
      const old=previous.get(w),same=old&&old.parent===grid;
      if(animate&&!reduce.matches&&typeof w.animate==='function'){
        const frames=same?[{transform:place(old.x,old.y),opacity:old.opacity},{transform:place(x,y),opacity:1}]:[{transform:place(x,y+20),opacity:0},{transform:place(x,y),opacity:1}];
        const animation=w.animate(frames,{duration:same?520:430,delay:same?0:Math.min(i*45,150),easing:'cubic-bezier(.19,1,.22,1)',fill:'backwards'});
        animations.set(w,animation);animation.onfinish=()=>{if(animations.get(w)===animation)animations.delete(w)};
      }
      if(featured)bottoms.fill(y+h+gap);else bottoms[col]=y+h+gap;
    });
    grid.style.height=Math.max(0,Math.max(...bottoms)-gap)+'px';
  }
  function layoutGallery(animate=false,previous=new Map()){
    if(!gallery.clientWidth)return;measuredWidth=gallery.clientWidth;
    layoutMasonry(firstGrid,activeWorks.filter(w=>w.parentElement===firstGrid),animate,previous);
    layoutMasonry(lastGrid,activeWorks.filter(w=>w.parentElement===lastGrid),animate,previous);
    scheduleRail();scheduleProgress();scheduleDecorRefresh();
  }
  function renderGallery(animate=false){
    const previous=animate?measurePrevious():new Map();
    const all=activeFilter==='all';
    activeWorks=works.filter(w=>all?(expanded||w.dataset.extra===undefined):w.dataset.category===activeFilter);
    showAll.hidden=!all||expanded;
    works.forEach(w=>{
      resetWork(w);w.hidden=!activeWorks.includes(w);
      const parent=all?initialGroup(w):firstGrid;
      // Append in source order only when the group's contents need rebuilding.
      if(animate||w.parentElement!==parent)parent.append(w);
    });
    film.hidden=!all;lastGrid.hidden=!all;
    railControls.hidden=!all;
    if(all)track.scrollLeft=0;
    gallery.dataset.filter=activeFilter;
    filters.forEach(button=>{const selected=button.dataset.filter===activeFilter;button.classList.toggle('active',selected);button.setAttribute('aria-pressed',String(selected))});
    const amount=all?works.length:activeWorks.length;
    count.textContent=amount+(amount===1?' práce':amount<5?' práce':' prací');
    layoutGallery(animate,previous);
  }
  filters.forEach(button=>button.addEventListener('click',()=>{if(activeFilter===button.dataset.filter)return;activeFilter=button.dataset.filter;renderGallery(true)}));
  showAll.addEventListener('click',()=>{
    expanded=true;renderGallery(true);
    works.find(w=>w.dataset.extra!==undefined)?.focus({preventScroll:true});
  });
  function railStep(direction){
    const x=track.scrollLeft,max=Math.max(0,track.scrollWidth-track.clientWidth);
    const offsets=[...track.querySelectorAll('.work:not([hidden])')].map(w=>Math.min(max,w.offsetLeft));
    const target=direction>0?offsets.find(v=>v>x+3):offsets.slice().reverse().find(v=>v<x-3);
    track.scrollTo({left:target??(direction>0?max:0),behavior:reduce.matches?'auto':'smooth'});
  }
  railPrev.addEventListener('click',()=>railStep(-1));railNext.addEventListener('click',()=>railStep(1));track.addEventListener('scroll',scheduleRail,{passive:true});
  if('ResizeObserver' in window){new ResizeObserver(()=>{if(gallery.clientWidth!==measuredWidth)layoutGallery(false);else scheduleRail()}).observe(gallery)}
  else addEventListener('resize',()=>layoutGallery(false),{passive:true});
  if(d.fonts&&d.fonts.ready)d.fonts.ready.then(()=>layoutGallery(false));
  reduce.addEventListener('change',()=>{if(reduce.matches)layoutGallery(false)});
  const thumbs=d.querySelector('#dialog-thumbs');
  let sharedImage=null, viewerAnimation=null;
  function clearShared(){
    if(sharedImage){sharedImage.remove();sharedImage=null}dialogImage.style.opacity='';if(viewerAnimation){viewerAnimation.cancel();viewerAnimation=null}
  }
  function makeThumbs(){
    thumbs.replaceChildren();
    activeWorks.forEach((w,i)=>{
      const button=d.createElement('button');button.type='button';button.setAttribute('aria-label','Zobrazit: '+w.dataset.title);
      const img=d.createElement('img');img.src=w.querySelector('img').getAttribute('src');img.alt='';img.loading='lazy';button.append(img);
      button.addEventListener('click',()=>{if(current===i)return;current=i;renderDialog(true)});thumbs.append(button);
    });
  }
  function renderDialog(animate=false){
    clearShared();
    const w=activeWorks[current], img=w.querySelector('img');
    dialogImage.src=img.getAttribute('src');dialogImage.alt=img.alt;
    // Explicit dims keep photo geometry stable before loading.
    dialogImage.width=Number(img.getAttribute('width'));dialogImage.height=Number(img.getAttribute('height'));
    d.querySelector('#lightbox-title').textContent=w.dataset.title;d.querySelector('#dialog-style').textContent=w.dataset.style;
    d.querySelector('#dialog-count').textContent=(current+1)+' / '+activeWorks.length;
    d.querySelectorAll('.dialog-nav').forEach(b=>b.disabled=activeWorks.length<2);
    [...thumbs.children].forEach((b,i)=>{b.classList.toggle('current',i===current);if(i===current)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current')});
    if(animate&&!reduce.matches){
      viewerAnimation=dialogImage.animate([{opacity:.25,transform:'scale(1.025) translateY(8px)',clipPath:'inset(5% 0 0 0)'},{opacity:1,transform:'none',clipPath:'inset(0)'}],{duration:440,easing:'cubic-bezier(.19,1,.22,1)'});
    }
  }
  function openAnimation(w,from){
    if(reduce.matches||!from.width||!from.height)return;
    const img=w.querySelector('img'), wrap=dialogImage.getBoundingClientRect();
    if(!wrap.width||!wrap.height)return;
    const aspect=Number(img.getAttribute('width'))/Number(img.getAttribute('height'))||1;
    const tw=Math.min(wrap.width,wrap.height*aspect),th=tw/aspect;
    const tx=wrap.left+(wrap.width-tw)/2,ty=wrap.top+(wrap.height-th)/2;
    const copy=d.createElement('img');copy.src=img.getAttribute('src');copy.alt='';copy.setAttribute('aria-hidden','true');
    Object.assign(copy.style,{position:'fixed',left:tx+'px',top:ty+'px',width:tw+'px',height:th+'px',maxWidth:'none',objectFit:'cover',zIndex:'9',pointerEvents:'none',transformOrigin:'0 0'});
    dialog.append(copy);sharedImage=copy;dialogImage.style.opacity='0';
    const animation=copy.animate([{transform:'translate('+(from.left-tx)+'px,'+(from.top-ty)+'px) scale('+(from.width/tw)+','+(from.height/th)+')',opacity:.88},{transform:'none',opacity:1}],{duration:560,easing:'cubic-bezier(.19,1,.22,1)',fill:'both'});
    animation.onfinish=()=>{if(sharedImage===copy){copy.remove();sharedImage=null;dialogImage.style.opacity=''}};
    d.querySelector('.dialog-body').animate([{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:480,delay:100,easing:'cubic-bezier(.19,1,.22,1)',fill:'backwards'});
  }
  reduce.addEventListener('change',()=>{if(reduce.matches)clearShared()});
  function changeWork(delta){if(activeWorks.length<2)return;current=(current+delta+activeWorks.length)%activeWorks.length;renderDialog(true)}
  works.forEach(w=>w.addEventListener('click',()=>{
    current=activeWorks.indexOf(w);if(current<0)return;
    returnFocus=w;const from=w.querySelector('.work-photo').getBoundingClientRect();
    makeThumbs();renderDialog();root.classList.add('dialog-open');dialog.showModal();
    dialog.querySelector('.dialog-close').focus({preventScroll:true});openAnimation(w,from);
  }));
  dialog.querySelector('.dialog-close').addEventListener('click',()=>dialog.close());
  dialog.querySelector('.prev').addEventListener('click',()=>changeWork(-1));
  dialog.querySelector('.next').addEventListener('click',()=>changeWork(1));
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{
    clearShared();root.classList.remove('dialog-open');
    if(returnFocus&&!returnFocus.hidden) returnFocus.focus({preventScroll:true});
  });
  dialog.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'){e.preventDefault();changeWork(1)}
    if(e.key==='ArrowLeft'){e.preventDefault();changeWork(-1)}
  });
  photo.addEventListener('touchstart',e=>{touchStart=e.changedTouches[0].clientX},{passive:true});
  photo.addEventListener('touchcancel',()=>{touchStart=null},{passive:true});
  photo.addEventListener('touchend',e=>{
    if(touchStart!==null) {
      const dx=e.changedTouches[0].clientX-touchStart;
      if(Math.abs(dx)>55)changeWork(dx<0?1:-1);
      touchStart=null;
    }
  },{passive:true});
  d.querySelector('#similar').addEventListener('click',()=>{
    const w=activeWorks[current], map={realism:'Realistika',lettering:'Nápis',flora:'Květiny a příroda',japanese:'Japonský styl'};
    selectedWork=w;
    inspirationImage.src=w.querySelector('img').getAttribute('src');
    inspirationTitle.textContent=w.dataset.title;
    inspiration.hidden=false;
    style.value=map[w.dataset.category]||'Ještě nevím';
    if(!idea.value.trim()) idea.value=genericIdea;
    idea.setCustomValidity('');
    result.hidden=true;copyStatus.textContent='';
    returnFocus=null;dialog.close();
    // Show the selected photograph in the form without opening the mobile keyboard.
    requestAnimationFrame(()=>{
      inspiration.scrollIntoView({behavior:reduce.matches?'auto':'smooth',block:'center'});
      inspiration.focus({preventScroll:true});
      scheduleDecorRefresh();
    });
  });
  d.querySelector('#inspiration-remove').addEventListener('click',()=>{
    selectedWork=null;
    inspiration.hidden=true;inspirationImage.removeAttribute('src');inspirationTitle.textContent='';
    if(idea.value.trim()===genericIdea)idea.value='';
    result.hidden=true;copyStatus.textContent='';
    style.focus({preventScroll:true});scheduleDecorRefresh();
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    if(!form.reportValidity())return;
    if(!idea.value.trim()){
      idea.setCustomValidity('Popiš prosím svůj nápad.');
      idea.reportValidity();
      return;
    }
    const placement=d.querySelector('#placement').value.trim(), size=d.querySelector('#size').value.trim();
    const voucher=style.value==='Dárkový poukaz';
    message.value=[
      voucher?'Ahoj Sidore, chci si objednat dárkový poukaz na tetování.':'Ahoj Sidore, chci si domluvit konzultaci k tetování.','',
      voucher?'':'Styl: '+style.value,
      selectedWork?'Inspirace z portfolia: '+selectedWork.dataset.title:'',
      placement?'Umístění: '+placement:'',size?'Přibližná velikost: '+size:'',
      (voucher?'':'Můj nápad: ')+idea.value.trim(),'','Díky!'
    ].filter((v,i,a)=>v!==''||i===1||i===a.length-2).join('\n');
    sms.href='sms:+420735858636?&body='+encodeURIComponent(message.value);
    result.hidden=false;
    // Kopie i otevření chatu musí proběhnout přímo v kliknutí, jinak je prohlížeč zablokuje.
    const copied=copyNow();
    window.open(chatUrl,'_blank','noopener,noreferrer');
    copyStatus.textContent=copied?'Zpráva je zkopírovaná. V chatu ji stačí vložit a odeslat.':'Zprávu se nepodařilo zkopírovat. Označ ji níže a zkopíruj ručně.';
    scheduleProgress();scheduleDecorRefresh();
    result.scrollIntoView({behavior:'auto',block:'center'});
  });
  const chatUrl='https://ig.me/m/sidor_tattoo_art_', sms=d.querySelector('#sms-message');
  function copyNow(){
    message.focus({preventScroll:true});message.select();
    let success=false;
    try{success=d.execCommand('copy')}catch{}
    message.blur();
    if(!success)navigator.clipboard?.writeText(message.value).then(()=>{copyStatus.textContent='Zpráva je zkopírovaná. V chatu ji stačí vložit.'}).catch(()=>{});
    return success;
  }
  d.querySelector('[data-voucher]').addEventListener('click',()=>{
    style.value='Dárkový poukaz';
    if(!idea.value.trim()||idea.value===genericIdea)idea.value=voucherIdea;
    result.hidden=true;
  });
  d.querySelector('#load-map').addEventListener('click',()=>{
    const frame=d.createElement('iframe');
    frame.src='https://www.google.com/maps?q=Pod%C4%9Bbradova%20314%2C%20413%2001%20Roudnice%20nad%20Labem&output=embed';
    frame.title='Mapa: Poděbradova 314, Roudnice nad Labem';frame.loading='lazy';frame.referrerPolicy='no-referrer';
    d.querySelector('#studio-map').replaceChildren(frame);
  });
  form.querySelector('.form-submit').disabled=false;
  idea.addEventListener('input',()=>idea.setCustomValidity(''));
  form.querySelectorAll('input,select,textarea:not(#message)').forEach(element=>{
    element.addEventListener('input',()=>{
      if(!result.hidden){result.hidden=true;copyStatus.textContent='';scheduleProgress();scheduleDecorRefresh()}
    });
  });
  d.querySelector('#copy-message').addEventListener('click',async()=>{
    try {
      if(!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(message.value);
      copyStatus.textContent='Zpráva je zkopírovaná. V chatu ji stačí vložit.';
    } catch {
      message.focus();message.select();
      let success=false;
      try{success=d.execCommand('copy')}catch{}
      copyStatus.textContent=success?'Zpráva je zkopírovaná. V chatu ji stačí vložit.':'Zpráva je označena. Zkopíruj ji ručně.';
    }
  });
  renderGallery();
  // Pointer magnetism is bounded to a few pixels and never moves the hit area.
  const finePointer=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
  const magnets=[...d.querySelectorAll('[data-magnetic]')];
  function resetMagnet(el){el.style.removeProperty('--mx');el.style.removeProperty('--my')}
  magnets.forEach(el=>{
    el.addEventListener('pointermove',e=>{
      if(!finePointer.matches||e.pointerType==='touch'||reduce.matches)return;
      const r=el.getBoundingClientRect();
      if(!r.width||!r.height)return;
      const x=Math.min(5,Math.max(-5,(e.clientX-r.left-r.width/2)/r.width*10));
      const y=Math.min(4,Math.max(-4,(e.clientY-r.top-r.height/2)/r.height*8));
      el.style.setProperty('--mx',x.toFixed(2)+'px');el.style.setProperty('--my',y.toFixed(2)+'px');
    });
    ['pointerleave','pointercancel','blur'].forEach(event=>el.addEventListener(event,()=>resetMagnet(el)));
  });
  finePointer.addEventListener('change',()=>magnets.forEach(resetMagnet));

  // Short tonal bridges and two restrained photo parallax layers share the existing GSAP engine.
  // Native wheel/touch scroll is never intercepted, and reduced motion stays static.
  if(window.gsap&&window.ScrollTrigger){
    window.gsap.registerPlugin(window.ScrollTrigger);
    const mm=window.gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)',()=>{
      const bridges=[...d.querySelectorAll('.section-bridge')];
      const triggers=bridges.map(el=>window.ScrollTrigger.create({
        trigger:el,start:'top bottom',end:'bottom top',
        onUpdate:self=>el.style.setProperty('--bridge-p',self.progress.toFixed(3)),
        onRefresh:self=>el.style.setProperty('--bridge-p',self.progress.toFixed(3))
      }));
      return ()=>{triggers.forEach(t=>t.kill());bridges.forEach(el=>el.style.removeProperty('--bridge-p'))};
    });
    mm.add('(min-width:811px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)',()=>{
      root.classList.add('parallax-ready');
      const elements=[...d.querySelectorAll('.work[data-index="0"] .work-photo,.work[data-index="8"] .work-photo')];
      const triggers=elements.map(el=>{
        let limit=0;
        const img=el.querySelector('img'), work=el.closest('.work');
        function paint(self){img.style.setProperty('--photo-offset',((self.progress*2-1)*limit).toFixed(2)+'px')}
        return window.ScrollTrigger.create({
          trigger:el,start:'top bottom',end:'bottom top',
          onUpdate:paint,onRefresh:self=>{limit=work.hidden?0:Math.min(11,el.offsetHeight*.022);paint(self)}
        });
      });
      return ()=>{triggers.forEach(t=>t.kill());elements.forEach(el=>el.querySelector('img').style.removeProperty('--photo-offset'));root.classList.remove('parallax-ready')};
    });
    decorReady=true;
    scheduleDecorRefresh();
  }
})();

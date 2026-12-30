
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: .08 });
      document.querySelectorAll('section.s > *').forEach((el, i) => { el.classList.add('rv'); el.style.transitionDelay = (i % 3) * 90 + 'ms'; io.observe(el) });
    }
  
/* ---------- scroll progress, active link, countdown, card tilt, accordion ---------- */
(() => {
  const nav = document.querySelector('nav'), links = [...document.querySelectorAll('.links a')];
  const bar = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'bar' }));
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max ? scrollY / max : 0})`;
    nav.classList.toggle('scrolled', scrollY > 30);
    let id = 'home';
    document.querySelectorAll('main section').forEach(s => { if (s.getBoundingClientRect().top < innerHeight * .4) id = s.id });
    links.forEach(a => a.classList.toggle('on', a.hash === '#' + id));
  };
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  const box = document.createElement('div'); box.id = 'count';
  document.querySelector('#home .meta').after(box);
  const tick = () => {
    const s = Math.max(0, Math.floor((new Date(2027, 0, 19) - Date.now()) / 1000));
    box.hidden = !s;
    box.innerHTML = [['days', s / 86400], ['hours', s / 3600 % 24], ['minutes', s / 60 % 60], ['seconds', s % 60]]
      .map(([n, v]) => `<div><b>${String(Math.floor(v)).padStart(2, '0')}</b><span>${n}</span></div>`).join('');
  };
  tick(); setInterval(tick, 1000);

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (matchMedia('(hover: hover)').matches) document.querySelectorAll('.card').forEach(c => {
    c.classList.add('tilt');
    c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.setProperty('--mx', x * 100 + '%'); c.style.setProperty('--my', y * 100 + '%');
      c.style.setProperty('--rx', (.5 - y) * 10 + 'deg'); c.style.setProperty('--ry', (x - .5) * 10 + 'deg');
    });
  });
  document.querySelectorAll('details').forEach(d => d.querySelector('summary').addEventListener('click', e => {
    e.preventDefault();
    const from = d.offsetHeight, opening = !d.open;
    d.open = true;
    const to = opening ? d.offsetHeight : d.querySelector('summary').offsetHeight + 42;
    d.style.overflow = 'hidden';
    d.animate({ height: [from + 'px', to + 'px'] }, { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)' })
      .onfinish = () => { d.open = opening; d.style.overflow = '' };
  }));
})();

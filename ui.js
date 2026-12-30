    const REG_URL = ''; // paste the registration form link here
    const $ = s => document.querySelector(s), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if ($('#dg')) for (let i = 1; i <= 10; i++)$('#dg').innerHTML += `<div class="card"><h3>Domain ${i}</h3><p>To be announced</p></div>`;
    if ($('#reg')) $('#reg').onclick = () => REG_URL ? open(REG_URL, '_blank') : $('#msg').textContent = 'Registration has not opened yet.';
    $('#menu').onclick = e => e.target.setAttribute('aria-expanded', $('#links').classList.toggle('open'));
    $('#links').onclick = () => $('#links').classList.remove('open');
    const end = () => { $('#veil').style.opacity = 0; $('#skip').remove() };
    $('#skip').onclick = () => { $('#veil').style.transition = 'none'; t0 = -9; end() };
    setTimeout(() => $('#skip') && end(), still ? 0 : 900); setTimeout(() => $('#skip')?.remove(), 3000);
    const snippets = [['while (innovation) {\n  create();\n  build();\n  inspire();\n}', 'const janus = {\n  innovation: true,\n  ideas: "limitless"\n};'], ['// JANUS 2027\n// Two Worlds.\n// One Innovation.', 'function buildFuture() {\n  return innovation\n    + creativity;\n}'], ['10 domains\n3 members / team\n6 hours']];
    const panels = [...document.querySelectorAll('.code')];
    let tick = 0; setInterval(() => { tick++; panels.forEach((p, i) => { const l = snippets[i], s = l[Math.floor(tick / 140) % l.length]; p.textContent = still ? s : s.slice(0, tick % 140) }) }, 50);
    let t0 = 0;

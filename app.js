(() => {
  'use strict';
  const L = Logic, $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
  const KEY = 'starchart.v1', app = $('app'), scene = app.querySelector('.scene'), chartSvg = $('chart');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const shortDate = t => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const svgEl = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.append(e);
    return e;
  };

  /* ---------- Foil star geometry: ten facets, like a reward sticker ---------- */
  const POINTS = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.9 : 10;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const OUT = 'M' + POINTS.map(p => p.map(n => n.toFixed(2)).join(' ')).join('L') + 'Z';
  const facets = odd => POINTS.map((p, i) => i % 2 === odd ? `M0 0L${p.map(n => n.toFixed(2))}L${POINTS[(i + 1) % 10].map(n => n.toFixed(2))}Z` : '').join('');
  const HI = facets(1), LO = facets(0);
  document.querySelector('#foil .f-edge').setAttribute('d', OUT);
  document.querySelector('#foil .f-hi').setAttribute('d', HI);
  document.querySelector('#foil .f-lo').setAttribute('d', LO);
  document.querySelector('.f-slot').setAttribute('d', OUT);
  const pOut = new Path2D(OUT), pHi = new Path2D(HI), pLo = new Path2D(LO);
  const paintStar = (ctx, x, y, r, rot, foil) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(r / 10, r / 10);
    ctx.lineJoin = 'round'; ctx.lineWidth = 1.6; ctx.strokeStyle = ctx.fillStyle = foil.lo; ctx.stroke(pOut); ctx.fill(pOut);
    ctx.fillStyle = foil.hi; ctx.fill(pHi); ctx.fillStyle = foil.lo; ctx.fill(pLo); ctx.restore();
  };
  const setFoil = (el, foil) => { el.style.setProperty('--hi', foil.hi); el.style.setProperty('--lo', foil.lo); };
  const starIcon = (foil, ref = 'foil') => {
    const s = svgEl('svg', { viewBox: '-12 -12 24 24', 'aria-hidden': 'true' });
    svgEl('use', { href: '#' + ref }, s); if (foil) setFoil(s, foil); return s;
  };
  const mini = (shape, part, foil) => {
    const s = svgEl('svg', { viewBox: '0 0 400 400', class: 'mini', 'aria-hidden': 'true' });
    svgEl('path', { d: L.SHAPES[shape].d }, s);
    if (part !== undefined) {
      const p = svgEl('path', { d: L.SHAPES[shape].d, pathLength: 100, 'stroke-dasharray': '100 200', 'stroke-dashoffset': 100 - part * 100 }, s);
      if (!part) p.style.opacity = 0;
      setFoil(s, foil);
    }
    return s;
  };

  /* ---------- Saved data ---------- */
  let db = { charts: [], current: null, sound: true }, canSave = true;
  const load = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
      db = { charts: (Array.isArray(raw.charts) ? raw.charts : []).map(L.clean).filter(Boolean), current: raw.current, sound: raw.sound !== false };
    } catch (e) { /* unreadable storage: start fresh */ }
  };
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { if (canSave) toast('This browser is blocking storage, so your stars will be lost when you close the page.'); canSave = false; }
  };
  const active = () => db.charts.filter(c => !c.claimed);
  const cur = () => active().find(c => c.id === db.current) || active()[0] || null;

  /* ---------- Sound ---------- */
  let audio;
  const tone = (freq, at = 0, len = .9, vol = .16, type = 'sine') => {
    if (!db.sound) return;
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const t = audio.currentTime + at, o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
  };
  const SCALE = [0, 2, 4, 7, 9];
  const pitch = i => 392 * Math.pow(2, (SCALE[i % 5] + 12 * Math.floor((i % 15) / 5)) / 12);
  const chime = i => { const f = pitch(i); tone(f); tone(f * 2, .02, .7, .06); tone(f * 3, .05, .4, .025); };
  const whoosh = () => { [0, .05, .1].forEach((d, i) => tone(900 + i * 420, d, .16, .025, 'triangle')); };
  const fanfare = () => [0, 2, 4, 5, 7, 9, 10, 12].forEach((n, i) => { tone(pitch(n), i * .11, 1.4, .12); tone(pitch(n) / 2, i * .11, 1.2, .06, 'triangle'); });

  /* ---------- Effects canvas: flying stars and bursts ---------- */
  const fx = $('fx'), fc = fx.getContext('2d');
  let bits = [], flights = [], fxOn = false, last = 0;
  const sizeCanvas = (c, w, h) => { const d = Math.min(devicePixelRatio || 1, 2); c.width = w * d; c.height = h * d; c.getContext('2d').setTransform(d, 0, 0, d, 0, 0); };
  const wake = () => { if (!fxOn) { fxOn = true; last = performance.now(); requestAnimationFrame(tick); } };
  const burst = (x, y, foil, n = 22, power = 1) => {
    if (calm.matches) return;
    bits.push({ ring: true, x, y, life: 0, max: .6, foil, power });
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + Math.random() * .4, v = (90 + Math.random() * 230) * power;
      bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, r: 2 + Math.random() * 5 * power, rot: Math.random() * 6, spin: Math.random() * 12 - 6, life: 0, max: .6 + Math.random() * .7, foil: Array.isArray(foil) ? foil[i % foil.length] : foil, g: 260 });
    }
    wake();
  };
  const fly = (from, target, foil, r, done) => {
    if (calm.matches) { done(); return null; }
    const f = { from, target, foil, r, done, t: 0, len: .72, bend: Math.random() < .5 ? -1 : 1 };
    flights.push(f); wake(); return f;
  };
  function tick(now) {
    const dt = Math.min(.04, (now - last) / 1000); last = now;
    fc.clearRect(0, 0, innerWidth, innerHeight);
    for (const f of flights.slice()) {
      f.t += dt / f.len;
      const to = f.target(), k = Math.min(1, f.t), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const dx = to.x - f.from.x, dy = to.y - f.from.y, mx = f.from.x + dx * .4 - dy * .28 * f.bend, my = f.from.y + dy * .55 + dx * .28 * f.bend;
      const q = (a, m, b) => (1 - e) * (1 - e) * a + 2 * (1 - e) * e * m + e * e * b;
      const x = q(f.from.x, mx, to.x), y = q(f.from.y, my, to.y);
      for (let i = 0; i < 2; i++) bits.push({ x, y, vx: Math.random() * 50 - 25, vy: Math.random() * 50 - 10, r: 1.5 + Math.random() * 4, rot: Math.random() * 6, spin: 4, life: 0, max: .35 + Math.random() * .4, foil: f.foil, g: 60 });
      paintStar(fc, x, y, f.r * (1 + Math.sin(k * Math.PI) * 1.5), k * 11, f.foil);
      if (k >= 1) { flights.splice(flights.indexOf(f), 1); f.done(); }
    }
    bits = bits.filter(b => (b.life += dt) < b.max);
    for (const b of bits) {
      const k = b.life / b.max;
      fc.globalAlpha = 1 - k * k;
      if (b.ring) {
        fc.strokeStyle = (Array.isArray(b.foil) ? b.foil[0] : b.foil).hi; fc.lineWidth = 5 * (1 - k);
        fc.beginPath(); fc.arc(b.x, b.y, 10 + 74 * b.power * (1 - Math.pow(1 - k, 3)), 0, 7); fc.stroke();
      } else {
        b.vy += b.g * dt; b.vx *= .985; b.x += b.vx * dt; b.y += b.vy * dt;
        paintStar(fc, b.x, b.y, b.r * (1 - k * .5), b.rot + b.spin * b.life, b.foil);
      }
    }
    fc.globalAlpha = 1;
    if (bits.length || flights.length) requestAnimationFrame(tick);
    else { fxOn = false; fc.clearRect(0, 0, innerWidth, innerHeight); }
  }

  /* ---------- Background sky ---------- */
  const tw = $('twinkle'), tc = tw.getContext('2d');
  let dots = [], night = 1, nightNow = 1, skyW = 0, skyH = 0, px = 0, pxNow = 0, meteor = null, nextMeteor = 6000;
  const seedSky = () => {
    skyW = scene.clientWidth; skyH = scene.clientHeight; sizeCanvas(tw, skyW, skyH);
    dots = Array.from({ length: Math.min(260, Math.round(skyW * skyH / 5200)) }, () => ({ x: Math.random(), y: Math.pow(Math.random(), 1.3) * .85, r: .4 + Math.pow(Math.random(), 4) * 1.7, p: Math.random() * 6, s: .4 + Math.random() * 1.4 }));
    drawTwinkle(performance.now());
  };
  function drawTwinkle(now) {
    nightNow += (night - nightNow) * .02; pxNow += (px - pxNow) * .05;
    if (calm.matches) nightNow = night;
    tc.clearRect(0, 0, skyW, skyH); tc.fillStyle = '#eaf0ff';
    for (const d of dots) {
      tc.globalAlpha = (.45 + .4 * Math.sin(now / 1000 * d.s + d.p)) * nightNow;
      tc.beginPath(); tc.arc(d.x * skyW + pxNow * d.r * 9, d.y * skyH, d.r, 0, 7); tc.fill();
    }
    if (!meteor && now > nextMeteor && !calm.matches) { meteor = { t: now, x: skyW * (.25 + Math.random() * .7), y: skyH * Math.random() * .25 }; nextMeteor = now + 14000 + Math.random() * 14000; }
    if (meteor) {
      const k = (now - meteor.t) / 900;
      if (k > 1) meteor = null;
      else {
        const x = meteor.x - k * 320, y = meteor.y + k * 150, g = tc.createLinearGradient(x, y, x + 110, y - 52);
        g.addColorStop(0, '#fff'); g.addColorStop(1, '#fff0'); tc.globalAlpha = Math.sin(k * Math.PI) * nightNow;
        tc.strokeStyle = g; tc.lineWidth = 2; tc.beginPath(); tc.moveTo(x, y); tc.lineTo(x + 110, y - 52); tc.stroke();
      }
    }
    tc.globalAlpha = 1;
  }
  let frame = 0;
  const skyLoop = now => { if (!document.hidden && !calm.matches && frame++ % 2 === 0) drawTwinkle(now); requestAnimationFrame(skyLoop); };
  addEventListener('pointermove', e => { px = e.clientX / innerWidth - .5; }, { passive: true });

  // Colors at four moments between midnight and sunrise
  const SKY = [
    [0, '#0b1445', '#14246b', '#22388c', '#3350a6', '#1c2c80', '#142064', '#0e174c'],
    [.5, '#121a58', '#2a2f86', '#4f4199', '#8a5cae', '#3d3a90', '#22296f', '#121a52'],
    [.88, '#1b2a70', '#434497', '#92589f', '#ec8a80', '#6b4a97', '#352f79', '#191e58'],
    [1, '#234a94', '#4660ae', '#d98f97', '#ffdf9e', '#80609f', '#453a86', '#20235f']
  ];
  const SKY_VARS = ['--sky-top', '--sky-mid', '--sky-low', '--sky-hor', '--hill-3', '--hill-2', '--hill-1'];
  const blend = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  const skyAt = p => {
    let i = 1; while (i < SKY.length - 1 && p > SKY[i][0]) i++;
    const a = SKY[i - 1], b = SKY[i], k = Math.min(1, Math.max(0, (p - a[0]) / (b[0] - a[0])));
    return SKY_VARS.map((_, j) => blend(a[j + 1], b[j + 1], k));
  };
  const setTime = p => {
    skyAt(p).forEach((c, i) => scene.style.setProperty(SKY_VARS[i], c));
    const rise = Math.max(0, (p - .7) / .3);
    scene.style.setProperty('--rise', rise * rise); scene.style.setProperty('--sun', p > .7 ? 1 : 0);
    night = Math.max(0, 1 - Math.pow(p, 2.2) * .95);
  };

  /* ---------- Constellation ---------- */
  const measure = svgEl('path', {}), starsG = $('stars');
  let pool = [], pts = [], pathLen = 0, shown = {}, partyTimer;
  const place = (shape, count) => {
    const S = L.SHAPES[shape]; measure.setAttribute('d', S.d);
    pathLen = measure.getTotalLength();
    const step = pathLen / (S.closed ? count : count - 1);
    return { step, pts: Array.from({ length: count }, (_, i) => { const p = measure.getPointAtLength(Math.min(pathLen, i * step)); return { x: p.x, y: p.y, at: i * step }; }) };
  };
  const starSize = (step, i, count, treat) => Math.min(17, Math.max(6, step * .4)) * (i === count - 1 ? 1.45 : treat && i === L.halfIndex(count) ? 1.3 : 1);
  function drawChart({ shape, count, foil, treat }, lit, preview) {
    const moved = shown.shape !== shape || shown.count !== count, reshaped = shown.shape !== shape;
    const jump = Math.abs((shown.lit || 0) - lit) > 1;
    if (moved) { const r = place(shape, count); pts = r.pts; shown.step = r.step; }
    const d = L.SHAPES[shape].d, line = $('line'), glow = $('line-glow');
    if (reshaped) {
      chartSvg.classList.add('jump');
      ['ghost', 'line', 'line-glow'].forEach(id => $(id).setAttribute('d', d));
      [line, glow].forEach(p => { p.style.strokeDasharray = pathLen + ' ' + pathLen * 2; p.style.strokeDashoffset = pathLen; });
      line.getBoundingClientRect(); chartSvg.classList.remove('jump');
    }
    while (pool.length < count) {
      const i = pool.length, at = pts[i], g = svgEl('g', { class: 's gone' }, starsG), size = svgEl('g', { class: 'size' }, g);
      svgEl('use', { href: '#slot', class: 'slot' }, size); svgEl('use', { href: '#foil', class: 'foil' }, size);
      g.style.setProperty('--i', i); g.style.setProperty('--tilt', ((i * 47) % 40 - 20) + 'deg');
      g.style.transform = `translate(${at.x}px,${at.y}px)`; pool.push(g);
    }
    if (moved) starsG.getBoundingClientRect();
    pool.forEach((g, i) => {
      const on = i < count; g.classList.toggle('gone', !on);
      g.classList.toggle('lit', on && i < lit); g.classList.toggle('next', on && !preview && i === lit);
      if (!on) return;
      g.style.transform = `translate(${pts[i].x}px,${pts[i].y}px)`;
      g.style.setProperty('--r', (starSize(shown.step, i, count, treat) / 10).toFixed(3));
      g.style.setProperty('--wait', jump ? i * 14 + 'ms' : '0ms');
      setFoil(g, L.foilAt(foil, i));
    });
    const reach = lit >= count ? pathLen : lit > 1 ? pts[lit - 1].at : 0;
    [line, glow].forEach(p => { p.style.strokeDashoffset = pathLen - reach; p.style.opacity = reach ? 1 : 0; });
    Object.assign(shown, { shape, count, lit });
    setFoil(document.documentElement, L.FOILS[foil === 'mixed' ? 'gold' : foil]);
  }
  const screenPoint = i => { const m = chartSvg.getScreenCTM(), p = pts[Math.min(i, pts.length - 1)]; return { x: p.x * m.a + m.e, y: p.y * m.d + m.f, k: m.a }; };

  /* ---------- Chart screen ---------- */
  let inFlight = [], lastTally = null;
  const say = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const landed = c => c.stars.length - inFlight.length;
  function render(fresh) {
    const c = cur();
    if (!c) return openForm();
    db.current = c.id; app.dataset.mode = 'chart';
    const n = landed(c), full = n >= c.count, half = L.halfIndex(c.count) + 1;
    app.classList.toggle('finished', full);
    document.title = `${n}/${c.count} ${cap(c.action)}`;
    say($('t-action'), full ? cap(c.reward) : cap(c.action));
    const tally = $('t-tally');
    if (lastTally !== c.id + n) {
      const b = document.createElement('b'); b.textContent = n; b.className = 'bump';
      tally.replaceChildren(...(full ? [`You earned it. All ${c.count} stars are up.`] : [b, ` of ${c.count} stars`])); lastTally = c.id + n;
    }
    say($('t-left'), full ? `${cap(c.action)}: done.` : `${plural(c.count - n, 'star')} left, then ${c.reward}`);
    say($('t-half'), !c.treat || full ? '' : n < half ? `${plural(half - n, 'star')} until your halfway treat: ${c.treat}` : `Halfway treat earned: ${c.treat}`);
    if (fresh) restart($('t-action').parentElement, 'swap');
    drawChart(c, n); setTime(n / c.count);
    chartSvg.setAttribute('aria-label', `${n} of ${c.count} stars earned toward ${c.reward}`);
    renderDock(c); renderWeek(c);
  }
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  function renderDock(c) {
    const dock = $('dock'), list = active(), had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.chart : null;
    dock.replaceChildren(...list.map(x => {
      const b = document.createElement('button'), s = document.createElement('span');
      b.type = 'button'; b.dataset.chart = x.id; s.textContent = cap(x.action); b.title = `${cap(x.action)}, ${x.stars.length} of ${x.count}`;
      b.setAttribute('aria-current', x.id === c.id);
      b.append(mini(x.shape, x.stars.length / x.count, L.foilAt(x.foil, 0)), s);
      b.onclick = () => { if (x.id !== db.current) { settle(); db.current = x.id; save(); hideAfter(); render(true); } };
      return b;
    }));
    const add = document.createElement('button'), s = document.createElement('span'), plus = svgEl('svg', { viewBox: '0 0 400 400', class: 'mini plus', 'aria-hidden': 'true' });
    svgEl('path', { d: 'M200 90V310M90 200H310' }, plus); s.textContent = 'New chart'; add.type = 'button'; add.append(plus, s); add.onclick = () => openForm(); dock.append(add);
    if (had) { const f = [...dock.children].find(b => b.dataset.chart === had); if (f) f.focus(); }
  }

  function renderWeek(c) {
    const now = Date.now(), today = L.dayNum(now), seen = {};
    c.stars.forEach(s => { const d = L.dayNum(s.t); seen[d] = (seen[d] || 0) + 1; });
    $('days').replaceChildren(...Array.from({ length: 7 }, (_, i) => {
      const n = today - 6 + i, date = new Date(n * L.DAY), got = seen[n] || 0, el = document.createElement('div');
      el.className = 'day' + (n === today ? ' today' : '');
      el.title = `${date.toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' })}: ${plural(got, 'star')}`;
      el.append(starIcon(got ? L.foilAt(c.foil, 0) : null, got ? 'foil' : 'slot'), date.toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' }));
      if (got > 1) { const b = document.createElement('i'); b.textContent = got; el.append(b); }
      return el;
    }));
    const st = L.streaks(c.stars, now), by = L.finishBy(c.stars, c.count, now);
    say($('streak'), st.current > 1 ? `${st.current} days in a row${st.today ? '' : ', keep it going today'}. ` : st.best > 1 ? `Best streak: ${st.best} days. ` : c.stars.length ? 'Come back tomorrow to start a streak. ' : 'No stars yet. Add the first one when you have done it. ');
    say($('pace'), by ? `At this pace you finish around ${shortDate(by)}.` : '');
  }

  /* ---------- Adding and undoing stars ---------- */
  let afterTimer, lastStar = null;
  const hideAfter = () => { clearTimeout(afterTimer); if ($('after').contains(document.activeElement)) document.activeElement.blur(); $('after').classList.remove('show'); lastStar = null; };
  const holdAfter = () => { clearTimeout(afterTimer); afterTimer = setTimeout(() => { if (document.activeElement !== $('after-note')) hideAfter(); }, 9000); };
  // Land everything still in the air at once (used before switching screens)
  const settle = () => { inFlight.forEach(f => { const i = flights.indexOf(f); if (i >= 0) flights.splice(i, 1); }); inFlight = []; clearTimeout(partyTimer); chartSvg.classList.remove('party'); };

  function addStar() {
    const c = cur(); if (!c || c.stars.length >= c.count) return;
    const i = c.stars.length, star = { t: Date.now(), n: '' };
    c.stars.push(star); save(); whoosh();
    const box = $('btn-add').getBoundingClientRect(), foil = L.foilAt(c.foil, i);
    const land = () => {
      inFlight = inFlight.filter(f => f !== flight);
      render(); const p = screenPoint(i); burst(p.x, p.y, foil, i + 1 === c.count ? 46 : 22, i + 1 === c.count ? 1.7 : 1);
      chime(i); if (navigator.vibrate) navigator.vibrate(18);
      if (landed(c) >= c.count) celebrate(c);
      else if (landed(c) === L.halfIndex(c.count) + 1) toast(c.treat ? `Halfway there. Time for ${c.treat}!` : 'Halfway there!');
    };
    let flight = null;
    flight = fly({ x: box.left + box.width / 2, y: box.top + box.height / 2 }, () => screenPoint(i), foil, 12 * Math.min(1.6, screenPoint(i).k), land);
    if (flight) inFlight.push(flight);
    if (i + 1 < c.count) {
      lastStar = star; $('after-text').textContent = `Star ${i + 1} is up.`; $('after-note').value = ''; $('after').classList.add('show'); holdAfter();
    } else hideAfter();
  }
  function removeStar(star) {
    const c = cur(); settle(); c.stars = c.stars.filter(s => s !== star); save(); render(); tone(330, 0, .3, .08); tone(247, .08, .35, .08);
  }
  function celebrate(c) {
    fanfare(); restart(chartSvg, 'party');
    partyTimer = setTimeout(() => chartSvg.classList.remove('party'), 9000);
    const foils = ['gold', 'red', 'blue', 'green', 'silver'].map(k => L.FOILS[k]);
    for (let i = 0; i < 9; i++) setTimeout(() => { if (cur() === c && app.classList.contains('finished')) burst(innerWidth * (.1 + Math.random() * .8), innerHeight * (.1 + Math.random() * .45), foils, 26, 1.2); }, 350 + i * 330);
  }
  function claim(again) {
    const c = cur(); settle(); c.claimed = Date.now();
    if (again) { const n = L.clean({ ...c, id: L.newId(), stars: [], claimed: 0, made: Date.now() }); db.charts.push(n); db.current = n.id; }
    else db.current = null;
    save(); render(true); toast(`${cap(c.reward)} claimed. Enjoy it!`);
  }

  /* ---------- Form ---------- */
  const F = { action: $('f-action'), count: $('f-count'), reward: $('f-reward'), treat: $('f-treat'), range: $('f-range') };
  const IDEAS = [['work out', 'a vacation', 20], ['read 20 pages', 'a new book', 15], ['practice guitar', 'concert tickets', 30], ['do my homework', 'a new game', 25], ['clean my room', 'a movie night', 10], ['skip soda', 'new shoes', 30]];
  let editing = null, pickedShape = false;
  const picked = name => (document.querySelector(`input[name=${name}]:checked`) || {}).value;
  const pick = (name, v) => { document.querySelector(`input[name=${name}][value=${v}]`).checked = true; };
  const radios = (box, name, items, art) => Object.keys(items).forEach(k => {
    const l = document.createElement('label'), i = document.createElement('input');
    i.type = 'radio'; i.name = name; i.value = k; i.setAttribute('aria-label', items[k].name); l.title = items[k].name; l.append(i, art(k)); box.append(l);
  });
  radios($('shapes'), 'shape', L.SHAPES, k => mini(k));
  radios($('foils'), 'foil', L.FOILS, k => starIcon(L.FOILS[k]));
  IDEAS.forEach(([a, r, n]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = cap(a); b.title = `${cap(a)}, ${n} stars, ${r}`;
    b.onclick = () => { F.action.value = a; F.reward.value = r; setCount(n); pickedShape = false; $('f-error').textContent = ''; suggest(); preview(); };
    $('ideas').append(b);
  });
  const lowest = () => Math.max(L.MIN, editing ? editing.stars.length : 0);
  const setCount = n => { F.count.value = F.range.value = n; };
  const suggest = () => { if (!pickedShape) { const s = L.suggestShape(F.action.value, F.reward.value); if (s) pick('shape', s); } };
  const preview = () => {
    const n = Math.max(lowest(), L.clampCount(F.count.value));
    drawChart({ shape: picked('shape'), count: n, foil: picked('foil'), treat: F.treat.value.trim() }, n, true);
  };
  function openForm(c) {
    settle(); hideAfter(); editing = c || null; pickedShape = !!c; app.dataset.mode = 'form'; app.classList.remove('finished'); lastTally = null;
    F.action.value = c ? c.action : ''; F.reward.value = c ? c.reward : ''; F.treat.value = c ? c.treat : '';
    F.range.min = F.count.min = lowest(); setCount(c ? c.count : 20); pick('shape', c ? c.shape : 'plane'); pick('foil', c ? c.foil : 'gold');
    $('f-error').textContent = ''; $('ideas').hidden = !!c; $('ideas').style.display = c ? 'none' : '';
    $('btn-save').textContent = c ? 'Save changes' : 'Start this chart'; $('btn-cancel').hidden = !cur();
    document.title = c ? 'Edit chart' : 'Star chart'; restart($('form'), 'swap'); setTime(0); preview(); scrollTo(0, 0);
    if (cur() && matchMedia('(hover:hover)').matches) F.action.focus();
  }
  F.range.oninput = () => { F.count.value = F.range.value; preview(); };
  F.count.oninput = () => { const n = +F.count.value; if (n >= lowest() && n <= L.MAX) { F.range.value = n; preview(); } };
  F.count.onchange = () => { setCount(Math.max(lowest(), L.clampCount(F.count.value))); preview(); };
  F.action.oninput = F.reward.oninput = () => { $('f-error').textContent = ''; suggest(); preview(); };
  F.treat.oninput = preview;
  $('shapes').onchange = () => { pickedShape = true; preview(); };
  $('foils').onchange = preview;
  $('btn-cancel').onclick = () => render(true);
  $('form').onsubmit = e => {
    e.preventDefault();
    const miss = !F.action.value.trim() ? [F.action, 'Type what you want to earn stars for.'] : !F.reward.value.trim() ? [F.reward, 'Type the reward you are working toward.'] : null;
    if (miss) { $('f-error').textContent = miss[1]; miss[0].focus(); return; }
    const v = { action: F.action.value, reward: F.reward.value, treat: F.treat.value, count: Math.max(lowest(), L.clampCount(F.count.value)), shape: picked('shape'), foil: picked('foil') };
    if (editing) db.charts = db.charts.map(c => c === editing ? L.clean({ ...c, ...v }) : c);
    else { const c = L.clean({ ...v, id: L.newId(), stars: [], made: Date.now() }); db.charts.push(c); db.current = c.id; }
    if (document.activeElement) document.activeElement.blur();
    save(); whoosh(); render(true); scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------- Star log ---------- */
  const localDay = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function openLog(focus) {
    const c = cur(); if (!c) return; settle(); render(); hideAfter();
    const ul = $('log'); let hit = null;
    ul.replaceChildren(...c.stars.map((s, i) => [s, i]).reverse().map(([s, i]) => {
      const li = document.createElement('li'), d = document.createElement('input'), n = document.createElement('input'), x = document.createElement('button');
      d.type = 'date'; d.value = localDay(s.t); d.max = localDay(Date.now()); d.setAttribute('aria-label', `Date of star ${i + 1}`);
      d.onchange = () => {
        const [y, m, day] = d.value.split('-').map(Number), t = new Date(s.t); t.setFullYear(y, m - 1, day);
        if (!d.value || !(t.getTime() > 0) || L.dayNum(t) > L.dayNum(Date.now())) { d.value = localDay(s.t); return; }
        s.t = t.getTime(); c.stars.sort((a, b) => a.t - b.t); save(); render();
      };
      n.type = 'text'; n.maxLength = 80; n.placeholder = 'Add a note'; n.value = s.n; n.setAttribute('aria-label', `Note for star ${i + 1}`); n.oninput = () => { s.n = n.value.trim(); save(); };
      x.type = 'button'; x.className = 'quiet'; x.textContent = 'Remove'; x.onclick = () => { removeStar(s); li.remove(); if (!c.stars.length) $('d-log').close(); };
      li.append(starIcon(L.foilAt(c.foil, i)), d, x, n); if (innerWidth > 820) li.insertBefore(n, x);
      if (i === focus) hit = li; return li;
    }));
    if (!c.stars.length) { const li = document.createElement('li'); li.style.display = 'block'; li.textContent = 'No stars yet. Add your first one and it shows up here.'; ul.append(li); }
    $('d-log').showModal();
    if (hit) { hit.scrollIntoView({ block: 'center' }); hit.classList.add('flash'); }
  }
  const nearest = e => {
    const c = cur(); if (app.dataset.mode !== 'chart' || !c) return -1;
    let best = -1, dist = 26;
    for (let i = 0; i < landed(c); i++) { const p = screenPoint(i), d = Math.hypot(p.x - e.clientX, p.y - e.clientY); if (d < dist) { dist = d; best = i; } }
    return best;
  };
  chartSvg.addEventListener('click', e => { const i = nearest(e); if (i >= 0) { $('tip').classList.remove('show'); openLog(i); } });
  chartSvg.addEventListener('pointermove', e => {
    const i = e.pointerType === 'mouse' ? nearest(e) : -1, tip = $('tip'); tip.classList.toggle('show', i >= 0); chartSvg.style.cursor = i >= 0 ? 'pointer' : '';
    if (i < 0) return;
    const s = cur().stars[i], p = screenPoint(i); tip.textContent = shortDate(s.t) + (s.n ? ': ' + s.n : '');
    tip.style.transform = `translate(${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, p.x - tip.offsetWidth / 2))}px,${p.y - tip.offsetHeight - 22}px)`;
  });
  chartSvg.addEventListener('pointerleave', () => $('tip').classList.remove('show'));

  /* ---------- Finished charts ---------- */
  function openFinished() {
    const list = db.charts.filter(c => c.claimed).sort((a, b) => b.claimed - a.claimed), ul = $('finished');
    ul.replaceChildren(...list.map(c => {
      const li = document.createElement('li'), w = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'), x = document.createElement('button');
      const days = L.dayNum(c.stars.at(-1).t) - L.dayNum(c.stars[0].t) + 1;
      b.textContent = cap(c.reward); s.textContent = `${cap(c.action)}, ${plural(c.stars.length, 'star')} in ${plural(days, 'day')}. Claimed ${shortDate(c.claimed)}.`; w.append(b, s);
      x.type = 'button'; x.className = 'quiet'; x.textContent = 'Do it again';
      x.onclick = () => { const n = L.clean({ ...c, id: L.newId(), stars: [], claimed: 0, made: Date.now() }); db.charts.push(n); db.current = n.id; save(); $('d-finished').close(); settle(); render(true); };
      li.append(mini(c.shape, 1, L.foilAt(c.foil, 0)), w, x); return li;
    }));
    if (!list.length) { const li = document.createElement('li'); li.style.display = 'block'; li.textContent = 'Nothing here yet. Fill a chart, claim its reward, and it is kept here.'; ul.append(li); }
    $('d-finished').showModal();
  }

  /* ---------- Poster ---------- */
  async function savePicture() {
    const c = cur(); if (!c) return; settle(); render(); await document.fonts.ready;
    const W = 1080, H = 1350, cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = H;
    const n = c.stars.length, col = skyAt(n / c.count), g = x.createLinearGradient(0, 0, 0, H * .9);
    [0, .4, .7, 1].forEach((s, i) => g.addColorStop(s, col[i])); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#eaf0ff'; const fade = Math.max(.05, 1 - Math.pow(n / c.count, 2.2));
    dots.slice(0, 200).forEach(d => { x.globalAlpha = .7 * fade; x.beginPath(); x.arc(d.x * W, d.y * H, d.r * 1.8, 0, 7); x.fill(); }); x.globalAlpha = 1;
    const hill = (y, amp, ph, color) => { x.fillStyle = color; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 20) x.lineTo(i, y + Math.sin(i / 210 + ph) * amp); x.lineTo(W, H); x.fill(); };
    hill(1090, 46, 0, col[4]); hill(1140, 34, 2.2, col[5]); hill(1190, 20, 4, col[6]);
    const fit = (s, size, max) => { do x.font = `800 ${size}px Gabarito, sans-serif`; while (x.measureText(s).width > max && --size > 24); return s; };
    x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.fillText(fit(cap(c.action), 110, 936), 72, 160);
    x.font = '600 42px Gabarito, sans-serif'; x.fillText(`${n} of ${c.count} stars`, 74, 226);
    x.fillText(fit(n >= c.count ? `Earned: ${c.reward}` : `Working toward ${c.reward}`, 50, 936), 72, 1290);
    const r = place(c.shape, c.count), S = 1.95, ox = 150, oy = 268, path = new Path2D(L.SHAPES[c.shape].d);
    x.save(); x.translate(ox, oy); x.scale(S, S); x.lineJoin = x.lineCap = 'round';
    x.strokeStyle = '#dfe6ff66'; x.lineWidth = 1.4; x.setLineDash([1, 6]); x.stroke(path);
    const reach = n >= c.count ? pathLen : n > 1 ? r.pts[n - 1].at : 0;
    if (reach) { x.setLineDash([reach, pathLen * 2]); x.strokeStyle = '#ffffffdd'; x.lineWidth = 2.2; x.stroke(path); }
    x.setLineDash([]);
    r.pts.forEach((p, i) => {
      const size = starSize(r.step, i, c.count, c.treat);
      if (i < n) return paintStar(x, p.x, p.y, size, ((i * 47) % 40 - 20) * Math.PI / 180, L.foilAt(c.foil, i));
      x.save(); x.translate(p.x, p.y); x.scale(size / 10, size / 10); x.fillStyle = '#ffffff14'; x.strokeStyle = '#dfe6ff99'; x.lineWidth = 1.1; x.fill(pOut); x.stroke(pOut); x.restore();
    });
    x.restore();
    cv.toBlob(b => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(b);
      a.download = (c.action.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'my') + '-star-chart.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Picture saved');
    }, 'image/png');
  }

  /* ---------- Copy to another device ---------- */
  async function copyLink() {
    if (!db.charts.length) return toast('Start a chart first, then copy it.');
    const url = location.href.split('#')[0] + '#charts=' + L.encode(db.charts);
    try { await navigator.clipboard.writeText(url); toast('Link copied. Open it on your other device.'); }
    catch (e) { prompt('Copy this link and open it on your other device:', url); }
  }
  function checkImport() {
    const m = /^#charts=(.+)$/.exec(location.hash); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    const list = L.decode(m[1]); if (!list.length) return toast('That link has no charts in it. Copy it again from the first device.');
    $('import-title').textContent = `Add ${plural(list.length, 'chart')} from this link?`;
    $('import-text').textContent = list.slice(0, 6).map(c => `${cap(c.action)} (${c.stars.length} of ${c.count})`).join(', ') + '. Charts already on this device stay.';
    $('import-yes').onclick = () => { settle(); db.charts = L.merge(db.charts, list); const f = list.find(c => !c.claimed); if (f) db.current = f.id; save(); $('d-import').close(); render(true); toast('Charts added'); };
    $('d-import').showModal();
  }

  /* ---------- Wiring ---------- */
  let toastTimer;
  function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3600); }
  const soundLabel = () => { $('btn-sound').textContent = db.sound ? 'Sound on' : 'Sound off'; $('btn-sound').setAttribute('aria-pressed', db.sound); };
  $('btn-sound').onclick = () => { db.sound = !db.sound; save(); soundLabel(); chime(2); };
  $('btn-add').onclick = addStar;
  $('btn-undo').onclick = () => { const s = lastStar; hideAfter(); if (s) removeStar(s); };
  $('after-note').oninput = e => { if (lastStar) { lastStar.n = e.target.value.trim(); save(); } };
  $('after-note').onkeydown = e => { if (e.key === 'Enter') { hideAfter(); if (e.target.value.trim()) toast('Note saved'); } };
  $('after-note').onblur = holdAfter;
  $('btn-claim').onclick = () => claim(false);
  $('btn-again').onclick = () => claim(true);
  $('btn-log').onclick = () => openLog();
  let sure = false;
  const resetDelete = () => { sure = false; $('m-delete').firstChild.textContent = 'Delete this chart'; };
  $('btn-more').onclick = () => { resetDelete(); const on = app.dataset.mode === 'chart'; document.querySelectorAll('.needs-chart').forEach(b => { b.hidden = !on; }); $('d-more').showModal(); };
  const menu = (id, fn) => { $(id).onclick = () => { $('d-more').close(); fn(); }; };
  menu('m-edit', () => openForm(cur())); menu('m-pic', savePicture); menu('m-finished', openFinished); menu('m-link', copyLink);
  $('m-delete').onclick = () => {
    if (!sure) { sure = true; $('m-delete').firstChild.textContent = 'Press again to delete it for good'; return; }
    const c = cur(); settle(); hideAfter(); db.charts = db.charts.filter(x => x !== c); db.current = null; save(); $('d-more').close(); render(true); toast('Chart deleted');
  };
  document.querySelectorAll('dialog').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => d.close(); });
  });
  addEventListener('storage', e => { if (e.key === KEY && app.dataset.mode === 'chart') { settle(); hideAfter(); load(); render(); } });
  addEventListener('hashchange', checkImport);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && app.dataset.mode === 'chart') render(); });

  const fit = () => sizeCanvas(fx, innerWidth, innerHeight);
  addEventListener('resize', fit); fit();
  new ResizeObserver(() => scene.style.setProperty('--ground', app.querySelector('.ground').offsetHeight + 'px')).observe(app.querySelector('.ground'));
  new ResizeObserver(() => { if (Math.abs(scene.clientWidth - skyW) > 2 || Math.abs(scene.clientHeight - skyH) > 90) seedSky(); }).observe(scene);

  load(); soundLabel(); render(true); requestAnimationFrame(skyLoop); checkImport();
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

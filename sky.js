/* Shared by every page: foil stars, the night sky, constellations, effects and sound. */
const Sky = (() => {
  'use strict';
  const L = Logic, NS = 'http://www.w3.org/2000/svg', KEY = 'starchart.v1';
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

  /* ---------- Sticker shapes: classic facets, plus round ones with a highlight ---------- */
  const num = p => p.map(n => n.toFixed(2)).join(' ');
  const ring = (points, inner, outer = 10) => Array.from({ length: points * 2 }, (_, i) => {
    const a = -Math.PI / 2 + i * Math.PI / points, r = i % 2 ? inner : outer;
    return [r * Math.cos(a), r * Math.sin(a)];
  });
  const faceted = (points, inner, outer) => {
    const p = ring(points, inner, outer), half = odd => p.map((v, i) => i % 2 === odd ? `M0 0L${num(v)}L${num(p[(i + 1) % p.length])}Z` : '').join('');
    return { out: 'M' + p.map(num).join('L') + 'Z', hi: half(1), lo: half(0), face: '' };
  };
  const rounded = (size, lift) => {
    const p = ring(5, 5.6 * size, 12.6 * size).map(([x, y]) => [x, y - lift]), mid = i => { const a = p[i % 10], b = p[(i + 1) % 10]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
    return 'M' + num(mid(9)) + p.map((v, i) => `Q${num(v)} ${num(mid(i))}`).join('') + 'Z';
  };
  const puffy = { out: rounded(1, 0), hi: rounded(.84, .5), lo: '', face: '' };
  const ART = { classic: faceted(5, 4.9), sparkle: faceted(4, 3.5, 11), sunburst: faceted(8, 6.3), puffy,
    smiley: { ...puffy, face: 'M-3.5 -1.700a1 1.3 0 1 0 2 0a1 1.3 0 1 0-2 0ZM1.5 -1.700a1 1.3 0 1 0 2 0a1 1.3 0 1 0-2 0ZM-3.2 1.200Q0 5.8 3.2 1.200Q0 3.3-3.2 1.200Z' } };
  const defs = svgEl('defs', {}, svgEl('svg', { width: 0, height: 0, class: 'defs', 'aria-hidden': 'true' }, document.body));
  // The classic star keeps the short ids used in the page markup
  const ref = (kind, style) => !style || style === 'classic' ? kind : `${kind}-${style}`;
  const PATHS = {};
  for (const k in ART) {
    const a = ART[k], g = svgEl('g', { id: ref('foil', k) }, defs);
    svgEl('path', { class: 'f-edge', d: a.out }, g); svgEl('path', { class: 'f-hi', d: a.hi }, g); if (a.lo) svgEl('path', { class: 'f-lo', d: a.lo }, g); if (a.face) svgEl('path', { class: 'f-face', d: a.face }, g);
    svgEl('path', { class: 'f-slot', d: a.out }, svgEl('g', { id: ref('slot', k) }, defs));
    PATHS[k] = { out: new Path2D(a.out), hi: new Path2D(a.hi), lo: new Path2D(a.lo), face: new Path2D(a.face) };
  }
  const paintStar = (ctx, x, y, r, rot, foil) => {
    const p = PATHS[foil.style] || PATHS.classic;
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(r / 10, r / 10);
    ctx.lineJoin = 'round'; ctx.lineWidth = 1.6; ctx.strokeStyle = ctx.fillStyle = foil.lo; ctx.stroke(p.out); ctx.fill(p.out);
    ctx.fillStyle = foil.hi; ctx.fill(p.hi); ctx.fillStyle = foil.lo; ctx.fill(p.lo); ctx.fillStyle = '#151b4e'; ctx.fill(p.face); ctx.restore();
  };
  const setFoil = (el, foil) => { el.style.setProperty('--hi', foil.hi); el.style.setProperty('--lo', foil.lo); };
  const starIcon = (foil, kind = 'foil') => {
    const s = svgEl('svg', { viewBox: '-12 -12 24 24', 'aria-hidden': 'true' });
    svgEl('use', { href: '#' + ref(kind, foil && foil.style) }, s); if (foil) setFoil(s, foil); return s;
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
  const CLOUD = 'starchart.cloud.v1';
  const stored = key => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { return {}; } };
  // `charts` live on this device. `cloud` is the last known copy of the charts in the signed-in account.
  const read = () => {
    const raw = stored(KEY), acc = stored(CLOUD), on = !!window.STAR_CHART_CLOUD && typeof acc.uid === 'string';
    return {
      charts: (Array.isArray(raw.charts) ? raw.charts : []).map(L.clean).filter(Boolean), current: raw.current, sound: raw.sound !== false,
      me: on ? { uid: acc.uid, name: acc.name || '', email: acc.email || '' } : null,
      cloud: on && Array.isArray(acc.docs) ? acc.docs.map(d => L.fromCloud(d.id, d.data, acc.uid)).filter(Boolean) : []
    };
  };

  /* ---------- Sound ---------- */
  const sound = { on: true };
  let audio;
  const tone = (freq, at = 0, len = .9, vol = .16, type = 'sine') => {
    if (!sound.on) return;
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
  const fx = document.createElement('canvas'), fc = fx.getContext('2d');
  fx.id = 'fx'; fx.setAttribute('aria-hidden', 'true'); document.body.append(fx);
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
  const fitFx = () => sizeCanvas(fx, innerWidth, innerHeight);
  addEventListener('resize', fitFx); fitFx();

  /* ---------- Background sky ---------- */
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
  // A night scene inside an element holding <canvas>, .sun and .hill layers
  const createScene = scene => {
    const tw = scene.querySelector('canvas'), tc = tw.getContext('2d');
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
  
    const setTime = p => {
      skyAt(p).forEach((c, i) => scene.style.setProperty(SKY_VARS[i], c));
      const rise = Math.max(0, (p - .7) / .3);
      scene.style.setProperty('--rise', rise * rise); scene.style.setProperty('--sun', p > .7 ? 1 : 0);
      night = Math.max(0, 1 - Math.pow(p, 2.2) * .95);
    };
    new ResizeObserver(() => { if (Math.abs(scene.clientWidth - skyW) > 2 || Math.abs(scene.clientHeight - skyH) > 90) seedSky(); }).observe(scene);
    requestAnimationFrame(skyLoop);
    return { setTime, dots: () => dots };
  };

  /* ---------- Constellation ---------- */
  const measure = svgEl('path', {});
  const place = (shape, count) => {
    const S = L.SHAPES[shape]; measure.setAttribute('d', S.d);
    const len = measure.getTotalLength();
    const step = len / (S.closed ? count : count - 1);
    return { step, len, pts: Array.from({ length: count }, (_, i) => { const p = measure.getPointAtLength(Math.min(len, i * step)); return { x: p.x, y: p.y, at: i * step }; }) };
  };
  const starSize = (step, i, count, treat) => Math.min(17, Math.max(3.4, step * .4)) * (i === count - 1 ? 1.45 : treat && i === L.halfIndex(count) ? 1.3 : 1);
  // An animated constellation drawn into an <svg class="constellation">
  const createChart = svg => {
    const ghost = svgEl('path', { class: 'ghost' }, svg), glow = svgEl('path', { class: 'line-glow' }, svg), line = svgEl('path', { class: 'line' }, svg), starsG = svgEl('g', {}, svg);
    let pool = [], pts = [], pathLen = 0, shown = {};
    const draw = (spec, lit, preview) => {
      const { shape, count, treat } = spec;
      const moved = shown.shape !== shape || shown.count !== count, reshaped = shown.shape !== shape;
      const jump = Math.abs((shown.lit || 0) - lit) > 1;
      if (moved) { const r = place(shape, count); pts = r.pts; pathLen = r.len; shown.step = r.step; }
      const d = L.SHAPES[shape].d;
      if (reshaped) {
        svg.classList.add('jump');
        [ghost, glow, line].forEach(p => p.setAttribute('d', d));
        [line, glow].forEach(p => { p.style.strokeDasharray = pathLen + ' ' + pathLen * 2; p.style.strokeDashoffset = pathLen; });
        line.getBoundingClientRect(); svg.classList.remove('jump');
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
        const look = L.starLook(spec, i);
        setFoil(g, look);
        if (g.dataset.style !== look.style) { g.dataset.style = look.style; const [slot, foil] = g.firstChild.children; slot.setAttribute('href', '#' + ref('slot', look.style)); foil.setAttribute('href', '#' + ref('foil', look.style)); }
      });
      const reach = lit >= count ? pathLen : lit > 1 ? pts[lit - 1].at : 0;
      [line, glow].forEach(p => { p.style.strokeDashoffset = pathLen - reach; p.style.opacity = reach ? 1 : 0; });
      Object.assign(shown, { shape, count, lit });
    };
    const screenPoint = i => { const m = svg.getScreenCTM(), p = pts[Math.min(i, pts.length - 1)]; return { x: p.x * m.a + m.e, y: p.y * m.d + m.f, k: m.a }; };
    return { draw, screenPoint };
  };

  // A small still picture of a chart: sky, hills and stars at the right time of day
  const tile = (spec, lit) => {
    const { shape, count } = spec, p = lit / count, col = skyAt(p), box = document.createElement('div'), r = place(shape, count);
    box.className = 'tile'; box.setAttribute('aria-hidden', 'true');
    box.style.background = `linear-gradient(${col[0]}, ${col[1]} 40%, ${col[2]} 70%, ${col[3]} 92%)`;
    if (p === 1) { const s = document.createElement('div'); s.className = 'tile-sun'; box.append(s); }
    const hills = svgEl('svg', { viewBox: '0 0 400 90', preserveAspectRatio: 'none', class: 'tile-hills' }, box);
    svgEl('path', { d: 'M0 34C70 8 130 14 200 34S330 56 400 22V90H0Z', fill: col[5] }, hills);
    svgEl('path', { d: 'M0 62C90 40 170 48 240 60S350 72 400 54V90H0Z', fill: col[6] }, hills);
    const svg = svgEl('svg', { viewBox: '-14 -14 428 428', class: 'tile-stars' }, box), d = L.SHAPES[shape].d;
    svgEl('path', { d, class: 'ghost' }, svg);
    const reach = lit >= count ? r.len : lit > 1 ? r.pts[lit - 1].at : 0;
    if (reach) svgEl('path', { d, class: 'line', 'stroke-dasharray': `${reach} ${r.len * 2}` }, svg);
    r.pts.forEach((q, i) => {
      const g = svgEl('g', { transform: `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) rotate(${(i * 47) % 40 - 20}) scale(${(starSize(r.step, i, count) / 10 * 1.12).toFixed(2)})` }, svg);
      const look = L.starLook(spec, i), u = svgEl('use', { href: '#' + ref(i < lit ? 'foil' : 'slot', look.style) }, g); u.style.setProperty('--i', i);
      if (i < lit) setFoil(g, look);
    });
    return box;
  };

  return { KEY, CLOUD, calm, cap, plural, shortDate, svgEl, paintStar, PATHS, setFoil, starIcon, mini, read, sound, tone, pitch, chime, whoosh, fanfare, burst, fly, flights, skyAt, createScene, place, starSize, createChart, tile };
})();

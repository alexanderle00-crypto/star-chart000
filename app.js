(() => {
  'use strict';
  const L = Logic, $ = id => document.getElementById(id);
  const { KEY, cap, plural, shortDate, svgEl, paintStar, setFoil, starIcon, mini, tone, pitch, chime, whoosh, fanfare, burst, fly, flights, skyAt, place, starSize } = Sky;
  const app = $('app'), scene = app.querySelector('.scene'), chartSvg = $('chart');
  const { setTime, dots } = Sky.createScene(scene), sky = Sky.createChart(chartSvg), screenPoint = sky.screenPoint;
  const drawChart = (spec, lit, preview) => { sky.draw(spec, lit, preview); setFoil(document.documentElement, L.FOILS[spec.foil === 'mixed' ? 'gold' : spec.foil]); };

  /* ---------- Saved data ---------- */
  let db = Sky.read(), canSave = true, partyTimer;
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify(db)); }
    catch (e) { if (canSave) toast('This browser is blocking storage, so your stars will be lost when you close the page.'); canSave = false; }
  };
  const active = () => db.charts.filter(c => !c.claimed);
  const cur = () => active().find(c => c.id === db.current) || active()[0] || null;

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
  function openForm(c, idea) {
    const from = c || idea;
    settle(); hideAfter(); editing = c || null; pickedShape = !!from; app.dataset.mode = 'form'; app.classList.remove('finished'); lastTally = null;
    F.action.value = from ? from.action : ''; F.reward.value = from ? from.reward : ''; F.treat.value = c ? c.treat : '';
    F.range.min = F.count.min = lowest(); setCount(from ? from.count : 20); pick('shape', from ? from.shape : 'plane'); pick('foil', c ? c.foil : 'gold');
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

  /* ---------- Poster ---------- */
  async function savePicture() {
    const c = cur(); if (!c) return; settle(); render(); await document.fonts.ready;
    const W = 1080, H = 1350, cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = W; cv.height = H;
    const n = c.stars.length, col = skyAt(n / c.count), g = x.createLinearGradient(0, 0, 0, H * .9);
    [0, .4, .7, 1].forEach((s, i) => g.addColorStop(s, col[i])); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#eaf0ff'; const fade = Math.max(.05, 1 - Math.pow(n / c.count, 2.2));
    dots().slice(0, 200).forEach(d => { x.globalAlpha = .7 * fade; x.beginPath(); x.arc(d.x * W, d.y * H, d.r * 1.8, 0, 7); x.fill(); }); x.globalAlpha = 1;
    const hill = (y, amp, ph, color) => { x.fillStyle = color; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= W; i += 20) x.lineTo(i, y + Math.sin(i / 210 + ph) * amp); x.lineTo(W, H); x.fill(); };
    hill(1090, 46, 0, col[4]); hill(1140, 34, 2.2, col[5]); hill(1190, 20, 4, col[6]);
    const fit = (s, size, max) => { do x.font = `800 ${size}px Gabarito, sans-serif`; while (x.measureText(s).width > max && --size > 24); return s; };
    x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.fillText(fit(cap(c.action), 110, 936), 72, 160);
    x.font = '600 42px Gabarito, sans-serif'; x.fillText(`${n} of ${c.count} stars`, 74, 226);
    x.fillText(fit(n >= c.count ? `Earned: ${c.reward}` : `Working toward ${c.reward}`, 50, 936), 72, 1290);
    const r = place(c.shape, c.count), S = 1.95, ox = 150, oy = 268, path = new Path2D(L.SHAPES[c.shape].d);
    x.save(); x.translate(ox, oy); x.scale(S, S); x.lineJoin = x.lineCap = 'round';
    x.strokeStyle = '#dfe6ff66'; x.lineWidth = 1.4; x.setLineDash([1, 6]); x.stroke(path);
    const reach = n >= c.count ? r.len : n > 1 ? r.pts[n - 1].at : 0;
    if (reach) { x.setLineDash([reach, r.len * 2]); x.strokeStyle = '#ffffffdd'; x.lineWidth = 2.2; x.stroke(path); }
    x.setLineDash([]);
    r.pts.forEach((p, i) => {
      const size = starSize(r.step, i, c.count, c.treat);
      if (i < n) return paintStar(x, p.x, p.y, size, ((i * 47) % 40 - 20) * Math.PI / 180, L.foilAt(c.foil, i));
      x.save(); x.translate(p.x, p.y); x.scale(size / 10, size / 10); x.fillStyle = '#ffffff14'; x.strokeStyle = '#dfe6ff99'; x.lineWidth = 1.1; x.fill(Sky.starPath); x.stroke(Sky.starPath); x.restore();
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
  // Links into this page: #charts= carries charts, #new= fills the form, #open= picks a chart
  function checkHash() {
    const h = location.hash.slice(1); if (!h) return;
    history.replaceState(null, '', location.pathname + location.search);
    const q = new URLSearchParams(h);
    if (h.startsWith('charts=')) importCharts(h.slice(7));
    else if (q.has('open') && active().some(c => c.id === q.get('open'))) { settle(); db.current = q.get('open'); save(); render(true); }
    else if (q.has('new')) openForm(null, q.has('action') ? L.clean({ action: q.get('action'), reward: q.get('reward'), count: q.get('count'), shape: q.get('shape') }) : null);
  }
  function importCharts(code) {
    const list = L.decode(code); if (!list.length) return toast('That link has no charts in it. Copy it again from the first device.');
    $('import-title').textContent = `Add ${plural(list.length, 'chart')} from this link?`;
    $('import-text').textContent = list.slice(0, 6).map(c => `${cap(c.action)} (${c.stars.length} of ${c.count})`).join(', ') + '. Charts already here stay.';
    $('import-yes').onclick = () => { settle(); db.charts = L.merge(db.charts, list); const f = list.find(c => !c.claimed); if (f) db.current = f.id; save(); $('d-import').close(); render(true); toast('Charts added'); };
    $('d-import').showModal();
  }

  /* ---------- Wiring ---------- */
  let toastTimer;
  function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3600); }
  const syncSound = () => { Sky.sound.on = db.sound; $('m-sound').firstChild.textContent = db.sound ? 'Turn sound off' : 'Turn sound on'; };
  $('m-sound').onclick = () => { db.sound = !db.sound; save(); syncSound(); chime(2); };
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
  menu('m-paste', () => { $('paste-link').value = ''; $('paste-error').textContent = ''; $('d-paste').showModal(); });
  $('paste-form').onsubmit = e => {
    e.preventDefault(); const code = $('paste-link').value.trim().split('#charts=')[1];
    if (!code || !L.decode(code).length) { $('paste-error').textContent = 'That is not a Star chart link. Copy it again from More on the other device.'; return; }
    $('d-paste').close(); importCharts(code);
  };
  menu('m-edit', () => openForm(cur())); menu('m-pic', savePicture); $('m-finished').onclick = () => { location.href = 'progress.html#rewards'; }; menu('m-link', copyLink);
  $('m-delete').onclick = () => {
    if (!sure) { sure = true; $('m-delete').firstChild.textContent = 'Press again to delete it for good'; return; }
    const c = cur(); settle(); hideAfter(); db.charts = db.charts.filter(x => x !== c); db.current = null; save(); $('d-more').close(); render(true); toast('Chart deleted');
  };
  document.querySelectorAll('dialog').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => d.close(); });
  });
  addEventListener('storage', e => { if (e.key === KEY && app.dataset.mode === 'chart') { settle(); hideAfter(); db = Sky.read(); syncSound(); render(); } });
  addEventListener('hashchange', checkHash);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && app.dataset.mode === 'chart') render(); });

  new ResizeObserver(() => scene.style.setProperty('--ground', app.querySelector('.ground').offsetHeight + 'px')).observe(app.querySelector('.ground'));

  syncSound(); render(true); checkHash();
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

(() => {
  'use strict';
  const L = Logic, $ = id => document.getElementById(id);
  const { KEY, cap, plural, shortDate, svgEl, paintStar, setFoil, starIcon, mini, tone, pitch, chime, whoosh, fanfare, burst, fly, flights, skyAt, place, starSize } = Sky;
  const app = $('app'), scene = app.querySelector('.scene'), chartSvg = $('chart');
  const { setTime, dots } = Sky.createScene(scene), sky = Sky.createChart(chartSvg), screenPoint = sky.screenPoint;
  const drawChart = (spec, lit, preview) => { sky.draw(spec, lit, preview); setFoil(document.documentElement, spec.members && spec.members[spec.me] && people(spec) > 1 ? L.foilAt(spec.members[spec.me].foil, 0) : L.FOILS[spec.foil === 'mixed' ? 'gold' : spec.foil]); };

  /* ---------- Saved data ---------- */
  // db.charts live on this device; db.cloud are in the signed-in account and change live
  let db = Sky.read(), canSave = true, partyTimer;
  const people = c => c.members ? Object.keys(c.members).length : 1;
  const nameOf = (c, uid) => uid === c.me ? 'You' : (c.members[uid] || { name: 'Someone who left' }).name;
  const save = () => {
    try { localStorage.setItem(KEY, JSON.stringify({ charts: db.charts, current: db.current, sound: db.sound })); }
    catch (e) { if (canSave) toast('This browser is blocking storage, so your stars will be lost when you close the page.'); canSave = false; }
  };
  const active = () => [...db.cloud, ...db.charts].filter(c => !c.claimed);
  const byId = id => db.cloud.find(c => c.id === id) || db.charts.find(c => c.id === id);
  // Every change goes through these, so device charts and account charts behave the same
  const store = {
    add(c) { if (db.me) { c = L.fromCloud(c.id, { ...c, owner: db.me.uid, memberIds: [db.me.uid], members: { [db.me.uid]: { name: db.me.name, foil: c.foil, style: c.style } }, stars: {} }, db.me.uid); db.cloud.push(c); online(k => k.create(c)); } else db.charts.push(c); db.current = c.id; save(); return c; },
    edit(c, v) {
      if (c.cloud) {
        Object.assign(c, v); const look = c.members[c.me], change = v.foil && (v.foil !== look.foil || v.style !== look.style);
        if (change) Object.assign(look, { foil: v.foil, style: v.style });
        online(async k => { await k.update(c.id, v); if (change) await k.setMe(c.id, look); if (c.code) await k.makeInvite(c); });
      } else Object.assign(c, v);
      save();
    },
    star(c, s) { if (c.cloud) online(k => k.putStar(c.id, s)); save(); },
    unstar(c, s) { c.stars = c.stars.filter(x => x !== s && !(s.id && x.id === s.id)); if (c.cloud) online(k => k.dropStar(c.id, s)); save(); },
    drop(c) { if (c.cloud) { db.cloud = db.cloud.filter(x => x.id !== c.id); online(k => c.mine ? k.remove(c.id, c.code) : k.leave(c.id)); } else db.charts = db.charts.filter(x => x !== c); db.current = null; save(); }
  };
  // Notes save a moment after you stop typing
  const noteTimers = new Map();
  const saveNote = (c, s) => { if (!c.cloud) return save(); clearTimeout(noteTimers.get(s.id)); noteTimers.set(s.id, setTimeout(() => { noteTimers.delete(s.id); store.star(c, s); }, 600)); };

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
    app.classList.toggle('waiting', !!(full && c.cloud && !c.mine));
    if (full && c.cloud && !c.mine) say($('wait-text'), `${nameOf(c, c.owner)} can claim the reward for everyone.`);
    renderPeople(c);
    drawChart(c, n); setTime(n / c.count);
    chartSvg.setAttribute('aria-label', `${n} of ${c.count} stars earned toward ${c.reward}`);
    renderDock(c); renderWeek(c);
  }
  const restart = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  const sticker = m => starIcon({ ...L.foilAt(m.foil, 0), style: m.style });
  const tally = (c, uid) => c.stars.filter(s => s.by === uid).length;
  function renderPeople(c) {
    const b = $('btn-people'); b.hidden = !window.STAR_CHART_CLOUD;
    if (people(c) < 2) { b.replaceChildren('Invite people to this chart'); return; }
    const ids = Object.keys(c.members), show = ids.slice(0, 5).map(uid => { const s = document.createElement('span'); s.append(sticker(c.members[uid]), `${nameOf(c, uid)} ${tally(c, uid)}`); return s; });
    b.replaceChildren(...show, ...(ids.length > 5 ? [`and ${ids.length - 5} more`] : []));
  }

  function renderDock(c) {
    const dock = $('dock'), list = active(), had = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.chart : null;
    dock.replaceChildren(...list.map(x => {
      const b = document.createElement('button'), s = document.createElement('span');
      b.type = 'button'; b.dataset.chart = x.id; s.textContent = cap(x.action); b.title = `${cap(x.action)}, ${x.stars.length} of ${x.count}`;
      b.setAttribute('aria-current', x.id === c.id);
      b.append(mini(x.shape, x.stars.length / x.count, L.foilAt(x.foil, 0)), s); if (people(x) > 1) { const p = document.createElement('i'); p.textContent = people(x); p.title = plural(people(x), 'person').replace('persons', 'people'); b.append(p); }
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
      el.append(starIcon({ ...L.foilAt(c.foil, 0), style: c.style }, got ? 'foil' : 'slot'), date.toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' }));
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
    if (c.cloud) { star.id = L.newId() + L.newId(); star.by = c.me; }
    c.stars.push(star); store.star(c, star); whoosh();
    const box = $('btn-add').getBoundingClientRect();
    launch(c.id, i, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
    if (i + 1 < c.count) {
      lastStar = star; $('after-text').textContent = `Star ${i + 1} is up.`; $('after-note').value = ''; $('after').classList.add('show'); holdAfter();
    } else hideAfter();
  }
  // Send star i flying to its place, then light it
  function launch(id, i, from) {
    const start = cur(), look = L.starLook(start, i), end = i + 1 === start.count;
    const land = () => {
      inFlight = inFlight.filter(f => f !== flight);
      const c = cur(); if (!c || c.id !== id || app.dataset.mode !== 'chart') return;
      render(); const p = screenPoint(i); burst(p.x, p.y, look, end ? 46 : 22, end ? 1.7 : 1);
      chime(i); if (navigator.vibrate) navigator.vibrate(18);
      if (landed(c) >= c.count) celebrate(c);
      else if (landed(c) === L.halfIndex(c.count) + 1) toast(c.treat ? `Halfway there. Time for ${c.treat}!` : 'Halfway there!');
    };
    let flight = null;
    flight = fly(from, () => screenPoint(i), look, 12 * Math.min(1.6, screenPoint(i).k), land);
    if (flight) inFlight.push(flight);
  }
  function removeStar(star) {
    const c = cur(); settle(); store.unstar(c, star); render(); tone(330, 0, .3, .08); tone(247, .08, .35, .08);
  }
  function celebrate(c) {
    fanfare(); restart(chartSvg, 'party');
    partyTimer = setTimeout(() => chartSvg.classList.remove('party'), 9000);
    const foils = ['gold', 'red', 'blue', 'green', 'silver'].map(k => L.FOILS[k]);
    for (let i = 0; i < 9; i++) setTimeout(() => { if (cur() && cur().id === c.id && app.classList.contains('finished')) burst(innerWidth * (.1 + Math.random() * .8), innerHeight * (.1 + Math.random() * .45), foils, 26, 1.2); }, 350 + i * 330);
  }
  function claim(again) {
    const c = cur(); settle(); const at = Date.now();
    store.edit(c, { claimed: at });
    if (again) store.add(L.clean({ ...c, id: freshId(), stars: [], claimed: 0, made: at })); else { db.current = null; save(); }
    render(true); toast(again && people(c) > 1 ? 'New chart started. Invite your group to it again.' : `${cap(c.reward)} claimed. Enjoy it!`);
  }
  const freshId = () => (L.newId() + L.newId()).slice(0, 20);

  /* ---------- Form ---------- */
  const F = { action: $('f-action'), count: $('f-count'), reward: $('f-reward'), treat: $('f-treat'), range: $('f-range') };
  const IDEAS = [['work out', 'a vacation', 20], ['read 20 pages', 'a new book', 15], ['practice guitar', 'concert tickets', 30], ['do my homework', 'a new game', 25], ['clean my room', 'a movie night', 10], ['skip soda', 'new shoes', 30]];
  let editing = null, pickedShape = false;
  const picked = name => (document.querySelector(`input[name=${name}]:checked`) || {}).value;
  const pick = (name, v) => { document.querySelector(`input[name=${name}][value=${v}]`).checked = true; };
  const mixIcon = () => {
    const s = svgEl('svg', { viewBox: '-12 -12 24 24', 'aria-hidden': 'true' });
    [[-5, -4, 'gold'], [5, -3, 'blue'], [0, 6, 'red']].forEach(([x, y, f]) => { const g = svgEl('g', { transform: `translate(${x} ${y}) scale(.58)` }, s); svgEl('use', { href: '#foil' }, g); setFoil(g, L.FOILS[f]); });
    return s;
  };
  const radios = (box, name, items, art) => Object.keys(items).forEach(k => {
    const l = document.createElement('label'), i = document.createElement('input');
    i.type = 'radio'; i.name = name; i.value = k; i.setAttribute('aria-label', items[k].name); l.title = items[k].name; l.append(i, art(k)); box.append(l);
  });
  radios($('shapes'), 'shape', L.SHAPES, k => mini(k));
  const foilArt = k => k === 'mixed' ? mixIcon() : starIcon(L.FOILS[k]);
  const styleArt = k => starIcon({ ...L.FOILS.gold, style: k });
  radios($('foils'), 'foil', L.FOILS, foilArt);
  radios($('styles'), 'style', L.STYLES, styleArt);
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
    drawChart({ shape: picked('shape'), count: n, foil: picked('foil'), style: picked('style'), treat: F.treat.value.trim() }, n, true);
    $('styles').querySelectorAll('svg').forEach(s => setFoil(s, L.foilAt(picked('foil'), 0)));
  };
  function openForm(c, idea) {
    const from = c || idea;
    settle(); hideAfter(); editing = c || null; pickedShape = !!from; app.dataset.mode = 'form'; app.classList.remove('finished'); lastTally = null;
    F.action.value = from ? from.action : ''; F.reward.value = from ? from.reward : ''; F.treat.value = c ? c.treat : '';
    F.range.min = F.count.min = lowest(); setCount(from ? from.count : 20); pick('shape', from ? from.shape : 'plane'); pick('foil', c ? c.foil : 'gold'); pick('style', c ? c.style : 'classic');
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
  $('foils').onchange = $('styles').onchange = preview;
  $('btn-cancel').onclick = () => render(true);
  $('form').onsubmit = e => {
    e.preventDefault();
    const miss = !F.action.value.trim() ? [F.action, 'Type what you want to earn stars for.'] : !F.reward.value.trim() ? [F.reward, 'Type the reward you are working toward.'] : null;
    if (miss) { $('f-error').textContent = miss[1]; miss[0].focus(); return; }
    const v = { action: F.action.value, reward: F.reward.value, treat: F.treat.value, count: Math.max(lowest(), L.clampCount(F.count.value)), shape: picked('shape'), foil: picked('foil'), style: picked('style') };
    const made = L.clean({ ...v, id: freshId(), stars: [], made: Date.now() }), old = editing && byId(editing.id);
    if (old) store.edit(old, { action: made.action, reward: made.reward, treat: made.treat, count: Math.max(made.count, old.stars.length), shape: made.shape, foil: made.foil, style: made.style });
    else store.add(made);
    if (document.activeElement) document.activeElement.blur();
    whoosh(); render(true); scrollTo({ top: 0, behavior: 'smooth' });
  };

  /* ---------- Star log ---------- */
  const localDay = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function openLog(focus) {
    const c = cur(); if (!c) return; settle(); render(); hideAfter();
    const ul = $('log'), shared = people(c) > 1; let hit = null;
    ul.replaceChildren(...c.stars.map((s, i) => [s, i]).reverse().map(([s, i]) => {
      const li = document.createElement('li'), d = document.createElement('input'), n = document.createElement('input'), x = document.createElement('button');
      d.type = 'date'; d.value = localDay(s.t); d.max = localDay(Date.now()); d.setAttribute('aria-label', `Date of star ${i + 1}`);
      d.onchange = () => {
        const [y, m, day] = d.value.split('-').map(Number), t = new Date(s.t); t.setFullYear(y, m - 1, day);
        if (!d.value || !(t.getTime() > 0) || L.dayNum(t) > L.dayNum(Date.now())) { d.value = localDay(s.t); return; }
        s.t = t.getTime(); c.stars.sort((a, b) => a.t - b.t); store.star(c, s); render();
      };
      n.type = 'text'; n.maxLength = 80; n.placeholder = 'Add a note'; n.value = s.n; n.setAttribute('aria-label', `Note for star ${i + 1}`); n.oninput = () => { s.n = n.value.trim(); saveNote(c, s); };
      x.type = 'button'; x.className = 'quiet'; x.textContent = 'Remove'; x.onclick = () => { removeStar(s); li.remove(); if (!c.stars.length) $('d-log').close(); };
      li.append(starIcon(L.starLook(c, i)), d, x, n); if (innerWidth > 820) li.insertBefore(n, x);
      if (shared) {
        const who = document.createElement('small'); who.textContent = nameOf(c, s.by); li.append(who); li.classList.add('named');
        if (s.by !== c.me) { d.disabled = n.disabled = true; n.placeholder = 'No note'; x.style.visibility = c.mine ? '' : 'hidden'; }
      }
      if (i === focus) hit = li; return li;
    }));
    if (!c.stars.length) { const li = document.createElement('li'); li.style.display = 'block'; li.textContent = 'No stars yet. Add your first one and it shows up here.'; ul.append(li); }
    if (!$('d-log').open) $('d-log').showModal();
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
    const s = cur().stars[i], p = screenPoint(i); tip.textContent = (people(cur()) > 1 ? nameOf(cur(), s.by) + ', ' : '') + shortDate(s.t) + (s.n ? ': ' + s.n : '');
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
      if (i < n) return paintStar(x, p.x, p.y, size, ((i * 47) % 40 - 20) * Math.PI / 180, L.starLook(c, i));
      x.save(); x.translate(p.x, p.y); x.scale(size / 10, size / 10); x.fillStyle = '#ffffff14'; x.strokeStyle = '#dfe6ff99'; x.lineWidth = 1.1; x.fill(Sky.PATHS[L.starLook(c, i).style].out); x.stroke(Sky.PATHS[L.starLook(c, i).style].out); x.restore();
    });
    x.restore();
    cv.toBlob(b => {
      const a = document.createElement('a'); a.href = URL.createObjectURL(b);
      a.download = (c.action.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'my') + '-star-chart.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('Picture saved');
    }, 'image/png');
  }

  /* ---------- Copy to another device ---------- */
  async function copyLink() {
    if (!db.charts.length) return toast(db.cloud.length ? 'Your charts are in your account. Sign in on the other device to see them.' : 'Start a chart first, then copy it.');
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
    else if (q.has('join')) openInvite(q.get('join'));
    else if (q.has('open') && active().some(c => c.id === q.get('open'))) { settle(); db.current = q.get('open'); save(); render(true); }
    else if (q.has('new')) openForm(null, q.has('action') ? L.clean({ action: q.get('action'), reward: q.get('reward'), count: q.get('count'), shape: q.get('shape') }) : null);
  }
  function importCharts(code) {
    const list = L.decode(code); if (!list.length) return toast('That link has no charts in it. Copy it again from the first device.');
    $('import-title').textContent = `Add ${plural(list.length, 'chart')} from this link?`;
    $('import-text').textContent = list.slice(0, 6).map(c => `${cap(c.action)} (${c.stars.length} of ${c.count})`).join(', ') + '. Charts already here stay.';
    $('import-yes').textContent = 'Add charts';
    $('import-yes').onclick = () => { settle(); db.charts = L.merge(db.charts, list); const f = list.find(c => !c.claimed); if (f) db.current = f.id; save(); $('d-import').close(); render(true); toast('Charts added'); };
    $('d-import').showModal();
  }

  /* ---------- Accounts and shared charts ---------- */
  const FLAG = 'starchart.account', cfg = window.STAR_CHART_CLOUD;
  let closing = false, cloudLoad = null, signedIn = null, afterSignIn = null, firstCharts = null;
  const flag = on => { try { if (on) localStorage.setItem(FLAG, '1'); else { localStorage.removeItem(FLAG); localStorage.removeItem(Sky.CLOUD); } } catch (e) { /* storage blocked */ } };
  const loadCloud = () => cloudLoad = cloudLoad || import('./cloud.js').then(k => new Promise(done => {
    k.start(cfg, { onUser(u) { gotUser(u); done(k); }, onCharts: gotCharts, onError: () => toast('Could not load your account charts. Check your connection.') });
  })).catch(e => { cloudLoad = null; throw e; });
  const WORDS = {
    'auth/email-already-in-use': 'That email already has an account. Sign in instead.', 'auth/invalid-email': 'That email does not look right.', 'auth/weak-password': 'Use at least 6 characters for the password.',
    'auth/invalid-credential': 'That email and password do not match.', 'auth/wrong-password': 'That email and password do not match.', 'auth/user-not-found': 'That email and password do not match.', 'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
    'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups, or use an email instead.', 'auth/network-request-failed': 'No connection. Check your internet and try again.', 'auth/requires-recent-login': 'To delete your account, sign out, sign in again, then come straight back here.',
    'invite-gone': 'This invite link was turned off. Ask for a new one.', 'permission-denied': 'You can’t change that in this chart.', unavailable: 'No connection. Check your internet and try again.'
  };
  const explain = e => WORDS[e && e.code] || 'That did not work. Try again in a moment.';
  // Send a change to the account. The screen already shows it; if it is refused, the live copy puts things back.
  const online = fn => loadCloud().then(fn).catch(e => toast(explain(e)));

  function gotUser(u) {
    signedIn = u; const was = db.me && db.me.uid;
    if (!u) { if (db.me) { flag(false); db.me = null; db.cloud = []; if (app.dataset.mode === 'chart') render(true); } }
    else { flag(true); if (was !== u.uid) { db.cloud = []; firstCharts = null; } if (!u.name && db.me && was === u.uid) u.name = db.me.name; db.me = u; }
    accountButton();
  }
  function gotCharts(docs, fromCache) {
    if (!db.me) return;
    const before = cur(), shown = before && new Set(before.stars.map(s => s.id)), list = docs.map(d => L.fromCloud(d.id, d.data, db.me.uid)).filter(Boolean).sort((a, b) => a.made - b.made);
    if (fromCache && !list.length && db.cloud.length) return;
    // Keep unsent typing: a note being edited here is newer than the copy that just arrived
    for (const c of list) { const old = byId(c.id); if (old) c.stars.forEach(s => { const mine = noteTimers.has(s.id) && old.stars.find(o => o.id === s.id); if (mine) s.n = mine.n; }); }
    db.cloud = list;
    try { localStorage.setItem(Sky.CLOUD, JSON.stringify({ uid: db.me.uid, name: db.me.name, email: db.me.email, docs })); } catch (e) { /* storage full or blocked */ }
    if (!fromCache && firstCharts === null) { firstCharts = true; offerUpload(); }
    if (afterSignIn && !fromCache) { const go = afterSignIn; afterSignIn = null; go(); }
    if (wanted && byId(wanted.id)) return showChart(wanted.id, wanted.joined);
    if (app.dataset.mode !== 'chart') { if (!before && active().length && !F.action.value && !editing) render(true); return; }
    const c = cur(); if (!c) return render();
    if (lastStar && lastStar.id) lastStar = c.stars.find(s => s.id === lastStar.id) || lastStar;
    if (!before || c.id !== before.id) { settle(); if (before && before.cloud && !byId(before.id)) toast('That chart is no longer shared with you.'); return render(true); }
    const fresh = c.cloud ? c.stars.filter(s => !shown.has(s.id)) : [];
    if (c.stars.length < before.stars.length || fresh.length > 3) settle();
    if (fresh.length && fresh.length <= 3 && c.stars.length > before.stars.length && !document.hidden) {
      fresh.forEach((s, k) => launch(c.id, c.stars.length - fresh.length + k, { x: innerWidth * (.15 + Math.random() * .7), y: -30 }));
      const other = fresh.find(s => s.by !== c.me); if (other) toast(`${nameOf(c, other.by)} added a star`);
    }
    render();
    if ($('d-people').open) openPeople();
    if ($('d-log').open && (fresh.length || c.stars.length !== before.stars.length) && !$('log').contains(document.activeElement)) openLog();
  }

  const accountButton = () => { const b = $('btn-account'); b.hidden = !cfg; b.textContent = db.me ? 'Account' : 'Sign in'; };
  let signUpMode = true;
  function openAccount(why) {
    const on = !!db.me; $('acc-in').hidden = !on; $('acc-out').hidden = on; $('acc-error').textContent = $('acc-done').textContent = '';
    if (on) { $('acc-title').textContent = 'Your account'; $('acc-name').value = db.me.name; $('acc-email').textContent = db.me.email; closing = false; $('acc-delete').textContent = 'Delete my account'; }
    else { setMode(signUpMode); $('acc-why').textContent = why || 'Keep your charts on all your devices and fill charts with friends.'; loadCloud().catch(() => { $('acc-error').textContent = WORDS.unavailable; }); }
    if (!$('d-account').open) $('d-account').showModal();
  }
  function setMode(up) {
    signUpMode = up; $('acc-title').textContent = up ? 'Create an account' : 'Sign in'; $('row-name').hidden = !up; $('acc-forgot').hidden = up; $('acc-age').hidden = !up;
    $('acc-go').textContent = up ? 'Create account' : 'Sign in'; $('acc-swap').textContent = up ? 'I already have an account' : 'I need an account'; $('in-pass').autocomplete = up ? 'new-password' : 'current-password'; $('acc-error').textContent = '';
  }
  const busy = async (btn, fn) => {
    btn.disabled = true; $('acc-error').textContent = '';
    try { await fn(await loadCloud()); } catch (e) { if (!/popup-closed|cancelled-popup/.test(e && e.code)) $('acc-error').textContent = explain(e); } finally { btn.disabled = false; }
  };
  $('btn-account').onclick = () => openAccount();
  $('acc-swap').onclick = () => setMode(!signUpMode);
  $('acc-out').onsubmit = e => {
    e.preventDefault(); const name = $('in-name').value.trim(), email = $('in-email').value.trim(), pass = $('in-pass').value;
    if (signUpMode && !name) { $('acc-error').textContent = 'Type the name your friends will see.'; $('in-name').focus(); return; }
    if (!email || !pass) { $('acc-error').textContent = 'Fill in your email and password.'; return; }
    busy($('acc-go'), async k => {
      if (signUpMode) { const u = await k.signUp(name, email, pass); gotUser(u); } else await k.signIn(email, pass);
      $('in-pass').value = ''; $('d-account').close(); toast(`Hi ${(db.me && db.me.name) || 'again'}!`);
    });
  };
  $('acc-google').onclick = () => busy($('acc-google'), async k => { await k.google(); $('d-account').close(); });
  $('acc-forgot').onclick = () => {
    const email = $('in-email').value.trim(); if (!email) { $('acc-error').textContent = 'Type your email first.'; $('in-email').focus(); return; }
    busy($('acc-forgot'), async k => { await k.resetPassword(email); $('acc-error').textContent = 'If that email has an account, a reset link is on its way.'; });
  };
  $('acc-rename').onsubmit = e => {
    e.preventDefault(); const name = $('acc-name').value.trim(); if (!name) return;
    busy($('acc-rename').querySelector('button'), async k => { await k.rename(name, db.cloud); db.me.name = name; $('acc-done').textContent = 'Name saved'; });
  };
  $('acc-signout').onclick = () => busy($('acc-signout'), async k => { await k.signOut(); flag(false); location.reload(); });
  $('acc-delete').onclick = () => {
    if (!closing) { closing = true; $('acc-delete').textContent = 'Press again to delete your account and its charts'; return; }
    busy($('acc-delete'), async k => { await k.deleteAccount(); flag(false); location.reload(); });
  };

  // Move charts from this device into the account
  const upload = async c => {
    const k = await loadCloud(), copy = { ...c, id: freshId(), stars: c.stars.map(s => ({ ...s, id: L.newId() + L.newId() })) };
    await k.create(copy); db.charts = db.charts.filter(x => x.id !== c.id); if (db.current === c.id) db.current = copy.id; save(); return copy.id;
  };
  function offerUpload() {
    if (!db.charts.length || afterSignIn) return;
    $('import-title').textContent = `Save ${plural(db.charts.length, 'chart')} to your account?`;
    $('import-text').textContent = 'Then you can open them on any device you sign in on. If you say no, they stay on this device.';
    $('import-yes').textContent = 'Save to my account';
    $('import-yes').onclick = async () => { $('import-yes').disabled = true; try { for (const c of db.charts.slice()) await upload(c); toast('Charts saved to your account'); } catch (e) { toast(explain(e)); } $('import-yes').disabled = false; $('d-import').close(); };
    $('d-import').showModal();
  }

  // Open a chart now, or as soon as it arrives from the account
  let wanted = null;
  function showChart(id, joined) {
    if (!byId(id)) { wanted = { id, joined }; return; }
    wanted = null; settle(); hideAfter(); db.current = id; save();
    const c = byId(id), taken = Object.keys(c.members).filter(u => u !== c.me).map(u => c.members[u].foil);
    if (joined) { const free = ['blue', 'pink', 'green', 'orange', 'purple', 'teal', 'red', 'silver', 'gold'].find(f => !taken.includes(f)); if (free && free !== c.members[c.me].foil) { c.members[c.me].foil = free; online(k => k.setMe(id, c.members[c.me])); } }
    render(true);
  }

  async function invitePeople() {
    const c = cur(); if (!c) return;
    if (!db.me) { afterSignIn = invitePeople; return openAccount('Create an account to invite people. Your friends will need one too.'); }
    if (!c.cloud) { try { showChart(await upload(c)); } catch (e) { return toast(explain(e)); } }
    openPeople();
  }
  function openPeople() {
    const c = cur(); if (!c || !c.cloud) return;
    const ids = Object.keys(c.members), mine = c.members[c.me]; $('people-title').textContent = ids.length > 1 ? 'People in this chart' : 'Invite people';
    $('people').replaceChildren(...ids.map(uid => {
      const li = document.createElement('li'), w = document.createElement('div'), b = document.createElement('b'), n = document.createElement('small');
      b.textContent = nameOf(c, uid) + (uid === c.owner && ids.length > 1 ? ', chart owner' : ''); n.textContent = plural(tally(c, uid), 'star'); w.append(b, n); li.append(sticker(c.members[uid]), w);
      if (c.mine && uid !== c.me) { const x = document.createElement('button'); x.type = 'button'; x.className = 'quiet'; x.textContent = 'Remove'; x.onclick = () => { if (x.dataset.sure) online(k => k.kick(c, uid)); else { x.dataset.sure = 1; x.textContent = 'Press again to remove'; } }; li.append(x); }
      return li;
    }));
    $('invite-box').hidden = !c.mine; $('invite-stop').hidden = !c.code; $('invite-note').textContent = c.mine ? 'Anyone with the link can join and add stars, so only send it to people you know.' : `Only ${nameOf(c, c.owner)} can invite more people.`;
    const pickLook = (box, items, art, key) => { if (!box.childElementCount) radios(box, 'my-' + key, items, art); box.querySelectorAll('input').forEach(i => { i.checked = i.value === mine[key]; }); box.onchange = e => { mine[key] = e.target.value; render(); online(k => k.setMe(c.id, mine)); }; };
    pickLook($('my-foils'), L.FOILS, foilArt, 'foil'); pickLook($('my-styles'), L.STYLES, styleArt, 'style'); $('my-look').hidden = ids.length < 2;
    if (!$('d-people').open) $('d-people').showModal();
  }
  $('btn-people').onclick = invitePeople;
  $('invite-copy').onclick = async () => {
    const c = cur(); $('invite-copy').disabled = true;
    try {
      const k = await loadCloud(), key = await k.makeInvite(c), url = location.href.split('#')[0] + '#join=' + key; c.code = key; $('invite-stop').hidden = false;
      if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'Star chart', text: `Fill a star chart with me: ${cap(c.action)}`, url }).catch(() => {});
      else { try { await navigator.clipboard.writeText(url); toast('Invite link copied'); } catch (e) { prompt('Copy this invite link:', url); } }
    } catch (e) { toast(explain(e)); }
    $('invite-copy').disabled = false;
  };
  $('invite-stop').onclick = () => { const c = cur(); online(async k => { await k.stopInvite(c); toast('The old link no longer works'); }); $('invite-stop').hidden = true; };

  async function openInvite(key) {
    if (!cfg) return toast('Shared charts are not turned on for this site yet.');
    try {
      const k = await loadCloud(), to = /^[a-z0-9]{16,40}$/.test(key || '') && await k.peek(key); if (!to) throw { code: 'invite-gone' };
      $('join-title').textContent = `${to.name} invited you to a star chart`; $('join-text').textContent = `${cap(to.action)}: ${to.count} stars, then ${to.reward}. People in the chart see your name, your stars and your notes. They don’t see your email.`;
      const go = async () => {
        try {
          if (byId(to.chart)) return showChart(to.chart);
          const id = await k.join(key, { foil: 'blue', style: 'classic' }); showChart(id, true); toast('You’re in. Add your first star!');
        } catch (e) { toast(e.code === 'permission-denied' ? 'This chart is full or its link was changed. Ask for a new one.' : explain(e)); }
      };
      $('join-yes').textContent = db.me ? 'Join chart' : 'Sign in to join';
      $('join-yes').onclick = () => { $('d-join').close(); if (db.me) go(); else { afterSignIn = go; openAccount('Create an account to join. It only takes a name, an email and a password.'); } };
      $('d-join').showModal();
    } catch (e) { toast(explain(e)); }
  }
  $('d-account').addEventListener('close', () => { if (!signedIn) afterSignIn = null; });

  /* ---------- Wiring ---------- */
  let toastTimer;
  function toast(s) { const t = $('toast'); t.textContent = s; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3600); }
  const syncSound = () => { Sky.sound.on = db.sound; $('m-sound').firstChild.textContent = db.sound ? 'Turn sound off' : 'Turn sound on'; };
  $('m-sound').onclick = () => { db.sound = !db.sound; save(); syncSound(); chime(2); };
  $('btn-add').onclick = addStar;
  $('btn-undo').onclick = () => { const s = lastStar; hideAfter(); if (s) removeStar(s); };
  $('after-note').oninput = e => { if (lastStar && cur()) { lastStar.n = e.target.value.trim(); saveNote(cur(), lastStar); } };
  $('after-note').onkeydown = e => { if (e.key === 'Enter') { hideAfter(); if (e.target.value.trim()) toast('Note saved'); } };
  $('after-note').onblur = holdAfter;
  $('btn-claim').onclick = () => claim(false);
  $('btn-again').onclick = () => claim(true);
  $('btn-log').onclick = () => openLog();
  let sure = false;
  const deleteWord = () => cur() && cur().cloud && !cur().mine ? ['Leave this chart', 'The stars you added stay', 'Press again to leave'] : ['Delete this chart', cur() && people(cur()) > 1 ? 'It goes away for everyone in it' : 'Its stars go too', 'Press again to delete it for good'];
  const resetDelete = () => { sure = false; const w = deleteWord(); $('m-delete').firstChild.textContent = w[0]; $('m-delete').lastChild.textContent = w[1]; };
  $('btn-more').onclick = () => { resetDelete(); const on = app.dataset.mode === 'chart'; document.querySelectorAll('.needs-chart').forEach(b => { b.hidden = !on; }); $('m-edit').hidden = !on || (cur().cloud && !cur().mine); $('where-saved').firstChild.textContent = db.me ? `Signed in as ${db.me.name || db.me.email}. New charts are saved to your account. ` : 'Your charts are saved in this browser, on this device only. '; $('d-more').showModal(); };
  const menu = (id, fn) => { $(id).onclick = () => { $('d-more').close(); fn(); }; };
  menu('m-paste', () => { $('paste-link').value = ''; $('paste-error').textContent = ''; $('d-paste').showModal(); });
  $('paste-form').onsubmit = e => {
    e.preventDefault(); const code = $('paste-link').value.trim().split('#charts=')[1];
    if (!code || !L.decode(code).length) { $('paste-error').textContent = 'That is not a Star chart link. Copy it again from More on the other device.'; return; }
    $('d-paste').close(); importCharts(code);
  };
  menu('m-edit', () => openForm(cur())); menu('m-pic', savePicture); $('m-finished').onclick = () => { location.href = 'progress.html#rewards'; }; menu('m-link', copyLink);
  $('m-delete').onclick = () => {
    if (!sure) { sure = true; $('m-delete').firstChild.textContent = deleteWord()[2]; return; }
    const c = cur(), left = c.cloud && !c.mine; settle(); hideAfter(); store.drop(c); $('d-more').close(); render(true); toast(left ? 'You left the chart' : 'Chart deleted');
  };
  document.querySelectorAll('dialog').forEach(d => {
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
    d.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => d.close(); });
  });
  addEventListener('storage', e => { if (e.key === KEY && app.dataset.mode === 'chart') { settle(); hideAfter(); const now = Sky.read(); db = { ...now, me: db.me, cloud: db.cloud, current: db.current }; syncSound(); render(); } });
  addEventListener('hashchange', checkHash);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && app.dataset.mode === 'chart') render(); });

  new ResizeObserver(() => scene.style.setProperty('--ground', app.querySelector('.ground').offsetHeight + 'px')).observe(app.querySelector('.ground'));

  syncSound(); accountButton(); render(true); checkHash();
  let known = false; try { known = !!localStorage.getItem(FLAG); } catch (e) { /* storage blocked */ }
  if (cfg && known) loadCloud().catch(() => {});
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

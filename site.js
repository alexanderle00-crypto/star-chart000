/* Pages around the app: home, ideas, progress, help. */
(() => {
  'use strict';
  const L = Logic, $ = id => document.getElementById(id), { cap, plural, shortDate, svgEl } = Sky;
  const page = document.body.dataset.page, db = Sky.read(), charts = [...db.cloud, ...db.charts], active = charts.filter(c => !c.claimed);
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  Sky.sound.on = db.sound;
  // Tapping again mid-animation skips it. That is fine, so it should not count as an error.
  const calmly = t => t.ready.catch(() => {});
  const scene = Sky.createScene(document.querySelector('.scene'));

  const IDEAS = [
    ['Health', 'work out', 'a vacation', 20, 'dumbbell', 'gold'], ['Health', 'go for a walk', 'new sneakers', 30, 'mountain', 'green'],
    ['Health', 'skip soda', 'a pizza night', 14, 'star', 'red'], ['Health', 'be in bed by ten', 'a lazy Sunday', 15, 'spiral', 'silver'],
    ['School', 'do my homework', 'a new game', 25, 'rocket', 'blue'], ['School', 'read 20 pages', 'a new book', 15, 'cat', 'gold'],
    ['School', 'study for the test', 'a day off', 12, 'crown', 'gold'], ['Creative', 'practice guitar', 'concert tickets', 25, 'note', 'red'],
    ['Creative', 'draw something', 'new markers', 20, 'star', 'mixed'], ['Creative', 'write a page', 'a fancy notebook', 30, 'spiral', 'blue'],
    ['Home', 'clean my room', 'a movie night', 10, 'star', 'gold'], ['Home', 'cook at home', 'dinner out', 12, 'heart', 'red'],
    ['Home', 'walk the dog', 'a dog park trip', 20, 'cat', 'green'], ['Money', 'pack my lunch', 'new shoes', 20, 'crown', 'silver'],
    ['Money', 'save ten dollars', 'a plane ticket', 40, 'plane', 'gold'], ['Money', 'skip an impulse buy', 'something I really want', 15, 'rocket', 'mixed'],
    ['People', 'call my family', 'a visit', 12, 'plane', 'blue'], ['People', 'do something kind', 'a day at the spa', 20, 'heart', 'red']
  ];
  const ideaCard = ([, a, r, n, shape, foil]) => {
    const el = make('a', 'idea'), done = Math.round(n * .6);
    el.href = 'chart.html#' + new URLSearchParams({ new: 1, action: a, reward: r, count: n, shape });
    el.append(Sky.tile({ shape, count: n, foil }, done), make('strong', '', cap(a)), make('span', '', `${n} stars, then ${r}`));
    return el;
  };

  if (page === 'home') {
    const last = active.find(c => c.id === db.current) || active[0];
    if (last && matchMedia('(display-mode: standalone)').matches && !document.referrer) location.replace('chart.html');
    if (last) {
      $('cta').textContent = 'Open my charts'; $('cta').href = 'chart.html';
      $('cta-note').textContent = `${cap(last.action)}: ${last.stars.length} of ${last.count} stars so far.`;
    }
    // The demo is the real thing: same stars, same sky
    const chart = Sky.createChart($('demo')), spec = { shape: 'plane', count: 12, foil: 'gold' };
    let n = 0, sent = 0, own = false;
    const show = () => {
      chart.draw(spec, n); scene.setTime(n / 12);
      $('demo-text').replaceChildren(...(n < 12 ? ['Workout, ', make('b', '', n), ' of 12'] : ['Vacation earned!']));
      $('demo-add').textContent = n < 12 ? 'Try adding a star' : 'Play again';
    };
    const send = byHand => {
      if (sent >= 12) return;
      const i = sent++, b = $('demo-add').getBoundingClientRect(); if (byHand) Sky.whoosh();
      Sky.fly({ x: b.left + b.width / 2, y: b.top + b.height / 2 }, () => chart.screenPoint(i), L.FOILS.gold, 14, () => {
        n++; show(); const p = chart.screenPoint(i); Sky.burst(p.x, p.y, L.FOILS.gold, n === 12 ? 46 : 18, n === 12 ? 1.6 : .8);
        if (byHand) Sky.chime(i); if (n === 12 && byHand) Sky.fanfare();
      });
    };
    show();
    $('demo-add').onclick = () => { own = true; if (n >= 12) { n = sent = 0; show(); } else send(true); };
    [900, 1500, 2100].forEach(t => setTimeout(() => { if (!own && !document.hidden) send(false); }, t));

    const steps = [...$('how').children];
    [0, 9, 16].forEach((lit, i) => { const t = Sky.tile({ shape: 'heart', count: 16, foil: 'gold' }, lit); t.classList.add('wait'); steps[i].prepend(t); });
    const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.remove('wait'); seen.unobserve(e.target); } }), { threshold: .35 });
    document.querySelectorAll('.tile.wait').forEach(t => seen.observe(t));
    $('home-ideas').append(...[4, 7, 11, 14].map(i => ideaCard(IDEAS[i])));
  }

  if (page === 'ideas') {
    const cards = IDEAS.map(i => ({ kind: i[0], el: ideaCard(i) }));
    $('ideas').append(...cards.map(c => c.el));
    const apply = kind => { [...$('filters').children].forEach(b => b.setAttribute('aria-pressed', b.textContent === kind)); cards.forEach(c => { c.el.hidden = kind !== 'All' && c.kind !== kind; }); };
    ['All', ...new Set(IDEAS.map(i => i[0]))].forEach(kind => {
      const b = make('button', '', kind); b.type = 'button';
      b.onclick = () => { if (document.startViewTransition && !Sky.calm.matches) calmly(document.startViewTransition(() => apply(kind))); else apply(kind); };
      $('filters').append(b);
    });
    cards.forEach((c, i) => { c.el.style.viewTransitionName = 'idea-' + i; }); apply('All');
  }

  if (page === 'progress') {
    const all = charts.flatMap(c => c.stars.filter(s => !c.cloud || s.by === c.me).map(s => ({ t: s.t, name: cap(c.action) }))), claimed = charts.filter(c => c.claimed).sort((a, b) => b.claimed - a.claimed);
    $('empty').hidden = charts.length > 0; $('full').hidden = !charts.length;
    scene.setTime(claimed.length ? .5 : 0);
    if (charts.length) {
      const now = Date.now(), today = L.dayNum(now), byDay = new Map(), st = L.streaks(all, now);
      all.forEach(s => { const d = L.dayNum(s.t); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(s.name); });
      [[all.length, all.length === 1 ? 'star earned' : 'stars earned'], [byDay.size, byDay.size === 1 ? 'day with a star' : 'days with a star'], [plural(st.best, 'day'), 'best streak'], [claimed.length, claimed.length === 1 ? 'reward claimed' : 'rewards claimed']]
        .forEach(([n, label]) => { const d = make('div'); d.append(make('dt', '', label), make('dd', '', n)); $('totals').append(d); });

      const calendar = () => {
        const svg = $('cal'), weeks = innerWidth < 620 ? 14 : 26, C = 34, left = 40, top = 26, dow = new Date(today * L.DAY).getUTCDay(), first = today - dow - (weeks - 1) * 7;
        svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${left + weeks * C} ${top + 7 * C}`);
        const date = (d, o) => new Date(d * L.DAY).toLocaleDateString(undefined, { ...o, timeZone: 'UTC' });
        let count = 0, days = 0, month = '';
        [1, 3, 5].forEach(r => { svgEl('text', { x: 0, y: top + r * C + 21 }, svg).textContent = date(first + r, { weekday: 'short' }); });
        for (let w = 0; w < weeks; w++) {
          const m = date(first + w * 7, { month: 'short' }); if (m !== month && w < weeks - 1) { svgEl('text', { x: left + w * C + 4, y: 14 }, svg).textContent = m; month = m; }
          for (let r = 0; r < 7; r++) {
            const d = first + w * 7 + r; if (d > today) continue;
            const got = byDay.get(d) || [], g = svgEl('g', { transform: `translate(${left + w * C + C / 2} ${top + r * C + C / 2})`, class: 'cell' }, svg);
            svgEl('rect', { x: -C / 2, y: -C / 2, width: C, height: C, fill: 'transparent' }, g);
            if (got.length) { count += got.length; days++; svgEl('use', { href: '#foil', class: 'lv' + Math.min(3, got.length) }, g); } else svgEl('circle', { r: 2.2, class: 'none' }, g);
            const names = [...new Set(got)].slice(0, 4).join(', ');
            g.dataset.tip = `${date(d, { weekday: 'short', day: 'numeric', month: 'short' })}: ${got.length ? plural(got.length, 'star') + ' (' + names + ')' : 'no stars'}`;
          }
        }
        $('cal-sub').textContent = `${plural(count, 'star')} on ${plural(days, 'day')} in the last ${weeks} weeks, from all your charts.`;
      };
      calendar(); let was = innerWidth < 620; addEventListener('resize', () => { if (was !== innerWidth < 620) { was = !was; calendar(); } });
      [['1 star', 1], ['2', 2], ['3 or more in a day', 3]].forEach(([t, v]) => { const s = make('span'), i = svgEl('svg', { viewBox: '-17 -17 34 34', 'aria-hidden': 'true' }); svgEl('use', { href: '#foil', class: 'lv' + v }, i); s.append(i, t); $('cal-key').append(s); });
      const tip = $('tip'), hide = () => tip.classList.remove('show');
      const point = e => {
        const g = e.target.closest('.cell'); if (!g) return hide();
        const r = g.getBoundingClientRect(); tip.textContent = g.dataset.tip; tip.classList.add('show');
        tip.style.transform = `translate(${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2))}px,${r.top - tip.offsetHeight - 6}px)`;
      };
      $('cal').addEventListener('pointermove', point); $('cal').addEventListener('click', point); $('cal').addEventListener('pointerleave', hide); addEventListener('scroll', hide, { passive: true });

      active.forEach(c => {
        const li = make('li'), a = make('a'), w = make('div'), bar = make('div', 'track'), fill = make('i'), foil = L.foilAt(c.foil, 0);
        a.href = 'chart.html#open=' + c.id; fill.style.width = c.stars.length / c.count * 100 + '%'; Sky.setFoil(fill, foil); bar.append(fill);
        w.append(make('strong', '', cap(c.action)), make('span', '', c.stars.length < c.count ? `${plural(c.count - c.stars.length, 'star')} left, then ${c.reward}` : `Finished. Claim ${c.reward}.`), bar);
        a.append(Sky.tile(c, c.stars.length), w, make('b', '', `${c.stars.length} of ${c.count}`)); li.append(a); $('going-list').append(li);
      });
      $('going').hidden = !active.length; $('no-rewards').hidden = claimed.length > 0;
      claimed.forEach(c => {
        const a = make('a', 'idea'), days = L.dayNum(c.stars.at(-1).t) - L.dayNum(c.stars[0].t) + 1;
        a.href = 'chart.html#' + new URLSearchParams({ new: 1, action: c.action, reward: c.reward, count: c.count, shape: c.shape });
        a.append(Sky.tile(c, c.count), make('strong', '', cap(c.reward)), make('span', '', `${cap(c.action)}, ${plural(c.stars.length, 'star')} in ${plural(days, 'day')}. Claimed ${shortDate(c.claimed)}.`), make('em', '', 'Do it again'));
        $('reward-list').append(a);
      });
      if (location.hash === '#rewards') $('rewards').scrollIntoView();
    }
  }
  if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

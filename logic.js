/* Pure logic: no page access, so it can be tested with `node --test`. */
(function (root) {
  'use strict';
  const DAY = 864e5, MIN = 3, MAX = 200;

  // Single-stroke pictures in a 400 x 400 box. Stars sit at even steps along the stroke.
  const spiral = (() => {
    let d = '';
    for (let i = 0; i <= 90; i++) {
      const a = i / 90 * Math.PI * 5.2, r = 12 + 165 * Math.pow(i / 90, 0.85);
      d += (i ? 'L' : 'M') + (200 + r * Math.cos(a)).toFixed(1) + ' ' + (200 + r * Math.sin(a)).toFixed(1);
    }
    return d;
  })();
  const poly = (pts, deg) => {
    const a = (deg || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const turned = pts.map(([x, y]) => [x * c - y * s, x * s + y * c]);
    // Center the picture and scale it to fill the box
    const span = [0, 1].map(k => { const v = turned.map(p => p[k]); return [Math.min(...v), Math.max(...v)]; });
    const fit = 372 / Math.max(span[0][1] - span[0][0], span[1][1] - span[1][0]);
    return turned.map((p, i) => (i ? 'L' : 'M') + p.map((v, k) => (200 + (v - (span[k][0] + span[k][1]) / 2) * fit).toFixed(1)).join(' ')).join('') + 'Z';
  };
  const five = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 88 : 190;
    return [200 + r * Math.cos(a), 212 + r * Math.sin(a)];
  });
  const SHAPES = {
    plane: { name: 'Plane', d: poly([[200, 14], [222, 44], [226, 138], [372, 236], [372, 268], [226, 226], [220, 318], [266, 356], [266, 380], [200, 362], [134, 380], [134, 356], [180, 318], [174, 226], [28, 268], [28, 236], [174, 138], [178, 44]], 42),
      words: /\b(?:vacation|trip|travel|holiday|fl(y|ight)|beach|disney|hawaii|cruise|abroad|visit)/i },
    dumbbell: { name: 'Dumbbell', d: poly([[122, 182], [278, 182], [278, 100], [326, 100], [326, 146], [368, 146], [368, 254], [326, 254], [326, 300], [278, 300], [278, 218], [122, 218], [122, 300], [74, 300], [74, 254], [32, 254], [32, 146], [74, 146], [74, 100], [122, 100]], -24),
      words: /\b(?:work ?out|gym|lift|exercis|train|push ?up|protein|fitness)/i },
    rocket: { name: 'Rocket', d: 'M200 14C262 82 268 168 256 244L318 310L306 356L240 316L200 386L160 316L94 356L82 310L144 244C132 168 138 82 200 14Z',
      words: /\b(?:game|console|xbox|playstation|ps5|switch|robux|lego|toy|code|phone|computer|laptop|pc\b)/i },
    heart: { name: 'Heart', d: 'M200 366C56 262 14 186 34 116C62 34 164 40 200 124C236 40 338 34 366 116C386 186 344 262 200 366Z',
      words: /\b(?:date|spa\b|massage|love|family|friend|kind|self.?care|rest\b)/i },
    crown: { name: 'Crown', d: 'M58 326L26 118L122 214L200 62L278 214L374 118L342 326Z',
      words: /\b(?:shopping|clothes|shoes|sneaker|dress|jewel|watch|treat|spree)/i },
    note: { name: 'Music note', d: 'M152 306C150 356 62 372 54 324C48 282 112 262 152 286L152 92L338 46L338 258C336 308 250 322 242 276C236 236 300 216 338 238',
      words: /\b(?:music|concert|guitar|piano|sing|drum|song|band|headphone)/i },
    mountain: { name: 'Mountain', d: 'M12 336L126 150L170 214L250 58L388 336Z',
      words: /\b(?:hik|camp|run|walk|bike|climb|ski|snow|outdoor|park)/i },
    cat: { name: 'Cat', d: 'M58 62L134 118C174 102 226 102 266 118L342 62L350 206C350 296 280 346 200 346C120 346 50 296 50 206Z',
      words: /\b(?:cats?\b|dog|pet|puppy|kitten|zoo|hamster|animal)/i },
    star: { name: 'Star', d: poly(five), words: /$^/ },
    spiral: { name: 'Galaxy', d: spiral, words: /\b(?:read|book|study|homework|learn|sleep|meditat)/i }
  };
  Object.keys(SHAPES).forEach(k => { SHAPES[k].closed = /Z$/.test(SHAPES[k].d); });

  const FOILS = {
    gold: { name: 'Gold', hi: '#ffe27a', lo: '#f2ab1d' },
    silver: { name: 'Silver', hi: '#ffffff', lo: '#aebbd8' },
    red: { name: 'Red', hi: '#ff9a94', lo: '#ee4256' },
    orange: { name: 'Orange', hi: '#ffc58a', lo: '#f5772a' },
    green: { name: 'Green', hi: '#b6f5a6', lo: '#37b96b' },
    teal: { name: 'Teal', hi: '#a8f7e6', lo: '#19b3a3' },
    blue: { name: 'Blue', hi: '#b5ecff', lo: '#36a5f0' },
    purple: { name: 'Purple', hi: '#e6c9ff', lo: '#a463f2' },
    pink: { name: 'Pink', hi: '#ffc7e4', lo: '#f457a6' },
    mixed: { name: 'Mixed pack', hi: '#ffe27a', lo: '#ee4256' }
  };
  const MIX = ['gold', 'red', 'blue', 'silver', 'green'];
  const foilAt = (foil, i) => FOILS[foil === 'mixed' ? MIX[i % MIX.length] : foil] || FOILS.gold;

  const STYLES = { classic: { name: 'Classic' }, sparkle: { name: 'Sparkle' }, sunburst: { name: 'Sunburst' }, puffy: { name: 'Puffy' }, smiley: { name: 'Smiley' } };
  // How star i looks: on a shared chart, each person's stars wear their own sticker
  const starLook = (c, i) => {
    const s = c.stars && c.stars[i], m = s && c.members && Object.keys(c.members).length > 1 && Object.hasOwn(c.members, s.by) && c.members[s.by], from = m || c;
    return { ...foilAt(from.foil, i), style: from.style || 'classic' };
  };

  const suggestShape = (action, reward) => {
    for (const text of [reward || '', action || ''])
      for (const k in SHAPES) if (SHAPES[k].words.test(text)) return k;
    return null;
  };

  const clampCount = n => Math.min(MAX, Math.max(MIN, Math.round(Number(n)) || 20));
  // Whole local days, so daylight saving changes never break a streak.
  const dayNum = t => { const d = new Date(t); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY); };

  const streaks = (stars, now) => {
    const days = [...new Set(stars.map(s => dayNum(s.t)))].sort((a, b) => a - b);
    let best = 0, run = 0, prev = null;
    for (const d of days) { run = prev !== null && d === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
    const today = dayNum(now);
    return { best, current: prev !== null && prev >= today - 1 && prev <= today ? run : 0, today: days.includes(today) };
  };

  // Expected finish time, or null while there is too little history to say.
  const finishBy = (stars, count, now) => {
    if (stars.length < 3 || stars.length >= count) return null;
    const span = dayNum(now) - dayNum(Math.min(...stars.map(s => s.t)));
    if (span < 2) return null;
    const days = (count - stars.length) / (stars.length / (span + 1));
    return days > 730 ? null : now + Math.ceil(days) * DAY;
  };

  const text = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
  const okId = id => typeof id === 'string' && /^[a-z0-9]{4,24}$/.test(id);
  const clean = c => {
    if (!c || typeof c !== 'object') return null;
    const action = text(c.action, 40), reward = text(c.reward, 40);
    if (!action || !reward) return null;
    const okTime = t => Number.isFinite(t) && t > 0 && t < 4102444800000;
    const stars = (Array.isArray(c.stars) ? c.stars : []).filter(s => s && okTime(s.t)).slice(0, MAX)
      .map(s => ({ t: s.t, n: text(s.n, 80), ...(okId(s.id) ? { id: s.id } : {}), ...(typeof s.by === 'string' ? { by: s.by.slice(0, 128) } : {}) })).sort((a, b) => a.t - b.t);
    return {
      id: okId(c.id) ? c.id : newId(),
      action, reward, treat: text(c.treat, 40),
      count: Math.max(clampCount(c.count), stars.length),
      shape: Object.hasOwn(SHAPES, c.shape) ? c.shape : 'star',
      foil: Object.hasOwn(FOILS, c.foil) ? c.foil : 'gold',
      style: Object.hasOwn(STYLES, c.style) ? c.style : 'classic',
      stars, made: okTime(c.made) ? c.made : Date.now(),
      claimed: okTime(c.claimed) && stars.length ? c.claimed : 0
    };
  };
  const newId = () => Math.random().toString(36).slice(2, 12).padEnd(6, '0');

  // A chart saved to an account, as stored in the database, turned into the shape the app uses
  const fromCloud = (id, d, me) => {
    if (!d || typeof d !== 'object') return null;
    const count = clampCount(d.count);
    const stars = Object.entries(d.stars || {}).map(([k, s]) => ({ ...s, id: k })).filter(s => Number.isFinite(s.t)).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)).slice(0, count);
    const c = clean({ ...d, id, count, stars });
    if (!c) return null;
    c.members = {};
    for (const uid of Array.isArray(d.memberIds) ? d.memberIds : []) {
      const m = (d.members || {})[uid] || {};
      c.members[uid] = { name: text(m.name, 30) || 'Someone', foil: Object.hasOwn(FOILS, m.foil) ? m.foil : 'gold', style: Object.hasOwn(STYLES, m.style) ? m.style : 'classic' };
    }
    return Object.assign(c, { cloud: true, owner: d.owner, me, mine: d.owner === me, code: text(d.code, 40) });
  };

  const encode = charts => {
    const bytes = new TextEncoder().encode(JSON.stringify(charts));
    let s = ''; bytes.forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const decode = str => {
    try {
      const raw = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
      const list = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, c => c.charCodeAt(0))));
      return Array.isArray(list) ? list.slice(0, 60).map(clean).filter(Boolean) : [];
    } catch (e) { return []; }
  };
  // Same chart on both devices: keep whichever copy has more stars.
  const merge = (mine, theirs) => {
    const out = mine.slice();
    for (const c of theirs) {
      const i = out.findIndex(m => m.id === c.id);
      if (i < 0) out.push(c);
      else if (c.stars.length > out[i].stars.length || (c.claimed && !out[i].claimed)) out[i] = c;
    }
    return out;
  };

  const halfIndex = count => Math.ceil(count / 2) - 1;

  const api = { DAY, MIN, MAX, SHAPES, FOILS, foilAt, STYLES, starLook, fromCloud, suggestShape, clampCount, dayNum, streaks, finishBy, clean, newId, encode, decode, merge, halfIndex };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Logic = api;
})(typeof self !== 'undefined' ? self : this);

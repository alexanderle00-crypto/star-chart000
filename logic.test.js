const test = require('node:test'), assert = require('node:assert');
const L = require('./logic.js');
const at = (d, h = 12) => new Date(2026, 2, d, h).getTime();
const S = (...d) => d.map(x => ({ t: at(x), n: '' }));

test('streak counts consecutive days, once per day', () => {
  assert.deepEqual(L.streaks(S(1, 2, 2, 3), at(3)), { best: 3, current: 3, today: true });
});
test('streak survives until the end of the next day, then ends', () => {
  assert.equal(L.streaks(S(1, 2), at(3, 23)).current, 2);
  assert.equal(L.streaks(S(1, 2), at(4, 1)).current, 0);
  assert.equal(L.streaks([], at(4)).current, 0);
});
test('streak crosses a daylight saving change', () => {
  assert.equal(L.streaks(S(6, 7, 8, 9), at(9)).current, 4);
});
test('finish date follows pace and stays quiet without enough history', () => {
  assert.equal(L.finishBy(S(1, 2), 10, at(2)), null);
  assert.equal(L.dayNum(L.finishBy(S(1, 2, 3, 4), 10, at(4))) - L.dayNum(at(4)), 6);
  assert.equal(L.finishBy(S(1, 2, 3), 3, at(4)), null);
});
test('clean rejects junk and repairs bad fields', () => {
  assert.equal(L.clean(null), null);
  assert.equal(L.clean({ action: 'x' }), null);
  const c = L.clean({ action: ' run ', reward: 'pizza', count: 9999, shape: 'constructor', foil: '__proto__', stars: [{ t: 'no' }, { t: at(2) }, { t: at(1), n: 5 }] });
  assert.equal(c.action, 'run'); assert.equal(c.count, 200); assert.equal(c.shape, 'star'); assert.equal(c.foil, 'gold');
  assert.deepEqual(c.stars.map(s => s.t), [at(1), at(2)]);
});
test('device link round-trips, including emoji, and survives garbage', () => {
  const c = L.clean({ action: 'leer 📚', reward: 'café', count: 5, stars: S(1) });
  assert.deepEqual(L.decode(L.encode([c])), [c]);
  assert.deepEqual(L.decode('%%%'), []);
});
test('merge keeps the fuller copy', () => {
  const a = L.clean({ id: 'aaaa', action: 'a', reward: 'b', stars: S(1) }), b = { ...a, stars: S(1, 2) };
  assert.equal(L.merge([a], [b])[0].stars.length, 2);
  assert.equal(L.merge([b], [a])[0].stars.length, 2);
});
test('picture suggestions follow the reward first, then the goal', () => {
  assert.equal(L.suggestShape('workout', 'vacation'), 'plane');
  assert.equal(L.suggestShape('workout', 'something'), 'dumbbell');
  assert.equal(L.suggestShape('zzz', 'zzz'), null);
});
test('shared charts give each person their own sticker', () => {
  const d = { action: 'run', reward: 'pizza', count: 5, foil: 'gold', owner: 'A', memberIds: ['A', 'B'], members: { A: { name: 'Ann', foil: 'red' }, B: { name: 'Bo', foil: 'blue', style: 'smiley' } },
    stars: { zzzz2: { t: at(2), n: '', by: 'B' }, zzzz1: { t: at(1), n: '', by: 'A' }, zzzz3: { t: at(3), n: '', by: 'gone' } } };
  const c = L.fromCloud('chart1', d, 'B');
  assert.deepEqual(c.stars.map(s => s.id), ['zzzz1', 'zzzz2', 'zzzz3']);
  assert.equal(L.starLook(c, 0).hi, L.FOILS.red.hi); assert.equal(L.starLook(c, 1).style, 'smiley'); assert.equal(L.starLook(c, 2).hi, L.FOILS.gold.hi);
  assert.equal(c.mine, false); assert.equal(L.starLook({ foil: 'teal', style: 'puffy' }, 9).style, 'puffy');
});
test('two people adding the last star at once never overfills a chart', () => {
  const stars = {}; for (let i = 1; i <= 5; i++) stars['star' + i] = { t: at(i), n: '', by: 'A' };
  const c = L.fromCloud('chart1', { action: 'a', reward: 'b', count: 4, stars, memberIds: ['A'], members: {} }, 'A');
  assert.equal(c.count, 4); assert.equal(c.stars.length, 4); assert.equal(L.fromCloud('chart1', null, 'A'), null);
});

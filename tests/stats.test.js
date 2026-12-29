const test = require('node:test');
const assert = require('node:assert');
const data = require('../app/js/data.js');
const stats = require('../app/js/stats.js');
const { record, file } = require('./fixture.js');

const load = (...records) => data.load([file(records)]).streams;
const at = (date, time = '02:00:00') => `${date}T${time}Z`;
const day = date => Date.parse(`${date}T00:00:00Z`) / 86400000;
const episode = ts => record(ts, 120000, null, null, { episode_name: 'Ep 1', episode_show_name: 'Show' });

const library = load(
  record(at('2025-01-01'), 200000, 'A', 'X'),
  record(at('2025-01-02'), 100000, 'A', 'X'),
  record(at('2025-01-03'), 50000, 'B', 'Y'),
  record(at('2025-03-01'), 10000, 'C', 'Y', { skipped: true }),
  episode(at('2025-03-02')),
  record(at('2025-03-03'), 90000, null, null),
);

test('totals', () => {
  const t = stats.totals(library);
  assert.strictEqual(t.ms, 570000);
  assert.strictEqual(t.streams, 6);
  assert.strictEqual(t.plays, 5);
  assert.deepStrictEqual([t.tracks, t.artists, t.albums, t.episodes, t.shows], [2, 2, 2, 1, 1]);
  assert.strictEqual(t.days, 5);
  assert.strictEqual(t.first, library[0].t);
  assert.strictEqual(t.last, library.at(-1).t);
});

test('ranking is by listening time and leaves out unnamed entries', () => {
  const rows = stats.rank(library, 'track', null);
  assert.deepStrictEqual(rows.map(r => r.name), ['A', 'B', 'C']);
  assert.deepStrictEqual([rows[0].ms, rows[0].plays, rows[0].streams, rows[0].sub], [300000, 2, 2, 'X']);
  assert.deepStrictEqual(stats.rank(library, 'artist', null).map(r => r.name), ['X', 'Y']);
  assert.deepStrictEqual(stats.rank(library, 'show', null).map(r => r.name), ['Show']);
});

test('skip rate ignores streams from before skips were recorded', () => {
  const skipSince = Date.parse(at('2025-03-01'));
  assert.strictEqual(stats.rank(library, 'track', skipSince).find(r => r.name === 'A').skipBase, 0);
  assert.strictEqual(stats.skipRate(library, skipSince), 1 / 3);
  assert.strictEqual(stats.skipRate(library.slice(0, 3), skipSince), null);
  assert.strictEqual(stats.skipRate(library, null), null);
});

test('months and years without listening show as zero', () => {
  assert.deepStrictEqual(stats.byMonth(library).map(m => [m.key, m.ms]), [['2025-01', 350000], ['2025-02', 0], ['2025-03', 220000]]);
  const years = load(record(at('2022-05-01'), 1000, 'A', 'X'), record(at('2024-05-01'), 1000, 'A', 'X'));
  assert.deepStrictEqual(stats.byYear(years).map(y => [y.key, y.ms]), [['2022', 1000], ['2023', 0], ['2024', 1000]]);
});

test('listening patterns add up to the total', () => {
  const sum = list => list.reduce((a, b) => a + b, 0);
  assert.strictEqual(sum(stats.byHour(library).map(h => h.ms)), 570000);
  assert.strictEqual(stats.byHour(library)[10].ms, 570000); // 02:00 UTC
  assert.strictEqual(sum(stats.byWeekday(library).map(h => h.ms)), 570000);
  assert.strictEqual(sum(stats.byCalendarMonth(library).map(h => h.ms)), 570000);
  assert.strictEqual(sum(stats.weekHour(library).flat()), 570000);
  assert.strictEqual(stats.byDay(library).get(day('2025-01-01')).ms, 200000);
});

test('streaks and silences', () => {
  const s = stats.streaks([1, 2, 3, 7, 8]);
  assert.deepStrictEqual(s.longest, { length: 3, from: 1, to: 3 });
  assert.deepStrictEqual(s.latest, { length: 2, from: 7, to: 8 });
  assert.deepStrictEqual(stats.silences([1, 2, 3, 7, 8, 10], 5), [{ length: 3, from: 4, to: 6 }, { length: 1, from: 9, to: 9 }]);
});

test('more than 30 minutes of quiet starts a new session', () => {
  const session = gapMinutes => stats.sessions(load(
    record('2025-01-01T01:00:00Z', 60000, 'A', 'X'),
    record(`2025-01-01T01:${String(gapMinutes + 1).padStart(2, '0')}:00Z`, 60000, 'B', 'X'),
  ));
  assert.strictEqual(session(29).length, 1);
  assert.strictEqual(session(31).length, 2);
  assert.deepStrictEqual([session(29)[0].ms, session(29)[0].count], [120000, 2]);
});

test('discoveries use the first play in the whole history', () => {
  const all = load(
    record(at('2024-12-01'), 40000, 'A', 'X'),
    record(at('2025-01-01'), 40000, 'A', 'X'),
    record(at('2025-01-02'), 40000, 'B', 'Y'),
  );
  const first = stats.firstSeen(all, 'artist');
  assert.strictEqual(first.get('X').month, '2024-12');
  const recent = all.filter(s => s.year === 2025);
  assert.deepStrictEqual(stats.newOver(recent, 'artist', first, stats.periods(recent)), [{ key: '2025-01', fresh: 1, firstPlayMs: 40000, ms: 80000 }]);
});

test('repeats in a day and in a row', () => {
  const streams = load(
    record('2025-01-01T01:00:00Z', 40000, 'A', 'X'),
    record('2025-01-01T01:01:00Z', 40000, 'A', 'X'),
    record('2025-01-01T01:02:00Z', 40000, 'B', 'X'),
    record('2025-01-01T01:03:00Z', 40000, 'A', 'X'),
  );
  assert.deepStrictEqual([stats.dayRepeats(streams, 1)[0].name, stats.dayRepeats(streams, 1)[0].plays], ['A', 3]);
  assert.deepStrictEqual([stats.runs(streams, 1)[0].name, stats.runs(streams, 1)[0].length], ['A', 2]);
});

test('dropped favourites need enough plays and a long enough absence', () => {
  const t = date => Date.parse(at(date));
  const rows = [
    { name: 'dropped', plays: 20, last: t('2025-01-01') },
    { name: 'too few', plays: 19, last: t('2025-01-01') },
    { name: 'recent', plays: 50, last: t('2025-12-01') },
  ];
  const result = stats.dropped(rows, day('2025-12-31'), { minPlays: 20, days: 180 });
  assert.deepStrictEqual(result.map(r => r.name), ['dropped']);
});

test('concentration and top item per year', () => {
  assert.deepStrictEqual(stats.concentration([{ ms: 60 }, { ms: 40 }]), { top10Share: 1, halfCount: 1 });
  assert.deepStrictEqual(stats.concentration([]), { top10Share: null, halfCount: 0 });
  assert.deepStrictEqual(stats.topPerYear(library, 'artist').map(y => [y.year, y.row.name]), [[2025, 'X']]);
});

test('breakdowns', () => {
  assert.deepStrictEqual(stats.tally(library, s => s.media), [{ key: 'audio', streams: 6, ms: 570000 }]);
  const buckets = stats.lengthBuckets(library);
  assert.strictEqual(buckets.reduce((a, b) => a + b.count, 0), 6);
  assert.strictEqual(buckets.find(b => b.key === '10–30 s').count, 1);
  assert.deepStrictEqual(
    stats.rateOver(library, stats.periods(library), s => s.skipped, s => s.year === 2025 && s.month === '2025-03').map(m => m.rate),
    [null, null, 1 / 3],
  );
});

test('everything accepts an empty list', () => {
  assert.strictEqual(stats.totals([]).ms, 0);
  assert.strictEqual(stats.totals([]).first, null);
  assert.deepStrictEqual(stats.rank([], 'track', null), []);
  assert.deepStrictEqual(stats.byMonth([]), []);
  assert.deepStrictEqual(stats.byYear([]), []);
  assert.deepStrictEqual(stats.sessions([]), []);
  assert.deepStrictEqual(stats.streaks([]).longest, { length: 0, from: null, to: null });
  assert.deepStrictEqual(stats.silences([], 3), []);
  assert.deepStrictEqual(stats.newOver([], 'track', new Map(), stats.periods([])), []);
  assert.deepStrictEqual(stats.dayRepeats([], 3), []);
  assert.deepStrictEqual(stats.runs([], 3), []);
  assert.deepStrictEqual(stats.topPerYear([], 'track'), []);
  assert.deepStrictEqual(stats.rateOver([], stats.periods([]), () => true, () => true), []);
});

test('a year or one month of it gives its first and last day', () => {
  assert.deepStrictEqual(stats.periodRange(2025), { from: day('2025-01-01'), to: day('2025-12-31') });
  assert.deepStrictEqual(stats.periodRange(2024, 2), { from: day('2024-02-01'), to: day('2024-02-29') });
  assert.deepStrictEqual(stats.periodRange(2025, 12), { from: day('2025-12-01'), to: day('2025-12-31') });
});

test('only months with listening are offered for a year', () => {
  assert.deepStrictEqual(stats.monthsIn(library, 2025), [1, 3]);
  assert.deepStrictEqual(stats.monthsIn(library, 2024), []);
});

test('a single day and the days with listening', () => {
  assert.deepStrictEqual(stats.periodRange(2025, 3, 2), { from: day('2025-03-02'), to: day('2025-03-02') });
  assert.deepStrictEqual(stats.daysIn(library, 2025, 1), [1, 2, 3]);
  assert.deepStrictEqual(stats.daysIn(library, 2025, 2), []);
});

test('charts over time use months, days or hours depending on the range', () => {
  const unit = range => stats.periods(library, range).unit;
  assert.strictEqual(unit(), 'month');
  assert.strictEqual(unit({ from: day('2025-01-01'), to: day('2025-12-31') }), 'month');
  assert.strictEqual(unit({ from: day('2025-01-01'), to: day('2025-01-31') }), 'day');
  assert.strictEqual(unit({ from: day('2025-01-01'), to: day('2025-02-01') }), 'month');
  assert.strictEqual(unit({ from: day('2025-01-01'), to: day('2025-01-01') }), 'hour');
});

test('days and hours without listening show as zero', () => {
  const january = stats.periodRange(2025, 1);
  const inJanuary = stats.filter(library, january);
  const days = stats.over(inJanuary, stats.periods(inJanuary, january));
  assert.strictEqual(days.length, 31);
  assert.deepStrictEqual(days.slice(0, 4).map(d => d.ms), [200000, 100000, 50000, 0]);

  const newYear = stats.periodRange(2025, 1, 1);
  const onNewYear = stats.filter(library, newYear);
  const hours = stats.over(onNewYear, stats.periods(onNewYear, newYear));
  assert.strictEqual(hours.length, 24);
  assert.strictEqual(hours[10].ms, 200000); // 02:00 UTC
  assert.strictEqual(hours[9].ms, 0);
});

test('a first play counts only in the day or hour it happened', () => {
  const all = load(
    record(at('2025-01-01'), 40000, 'A', 'X'),
    record(at('2025-01-02'), 40000, 'A', 'X'),
  );
  const second = stats.periodRange(2025, 1, 2);
  const streams = stats.filter(all, second);
  const hours = stats.newOver(streams, 'artist', stats.firstSeen(all, 'artist'), stats.periods(streams, second));
  assert.strictEqual(hours.reduce((sum, h) => sum + h.fresh + h.firstPlayMs, 0), 0);
});

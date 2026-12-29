const test = require('node:test');
const assert = require('node:assert');
const data = require('../app/js/data.js');
const stats = require('../app/js/stats.js');
for (const name of ['format', 'charts', 'components']) require(`../app/js/${name}.js`);
for (const name of ['overview', 'library', 'habits', 'discovery', 'playback', 'media', 'devices', 'history', 'about']) {
  require(`../app/js/pages/${name}.js`);
}
const { pages } = globalThis.LH;
const { record, file } = require('./fixture.js');

const HOSTILE = '<img src=x "quoted">';
const loaded = data.load([
  file([
    record('2022-01-01T02:00:00Z', 200000, 'Early', 'X'),
    record('2025-01-01T02:00:00Z', 200000, HOSTILE, 'X'),
    record('2025-01-02T02:00:00Z', 5000, 'B', 'Y', { skipped: true, reason_end: 'fwdbtn' }),
    record('2025-03-02T02:00:00Z', 120000, null, null, { episode_name: 'Ep 1', episode_show_name: 'Show' }),
  ]),
  file([record('2025-03-03T02:00:00Z', 45000, 'Clip', 'X')], 'Streaming_History_Video_2025.json'),
]);

const context = (overrides = {}) => ({
  all: loaded.streams,
  streams: loaded.streams,
  skipSince: loaded.skipSince,
  state: {},
  param: null,
  ...overrides,
});

const detailParams = {
  track: stats.keyOf(loaded.streams[1], 'track'),
  artist: 'X',
  album: stats.keyOf(loaded.streams[1], 'album'),
};

const render = (id, overrides = {}) => pages[id].render(context({ param: detailParams[id] ?? null, ...overrides }));

const IDS = [
  'overview', 'tracks', 'artists', 'albums', 'track', 'artist', 'album',
  'habits', 'discovery', 'playback', 'media', 'devices', 'history', 'about',
];

const broken = /NaN|Infinity|undefined|\[object Object\]|null/;

for (const id of IDS) {
  test(`${id} renders with data, with one stream and with none`, () => {
    for (const streams of [loaded.streams, loaded.streams.slice(3, 4), []]) {
      const html = render(id, { streams });
      assert.ok(html.length > 50);
      assert.doesNotMatch(html, broken);
    }
  });
}

test('names are shown as text, not markup', () => {
  for (const id of ['overview', 'tracks', 'history', 'artist', 'track', 'habits', 'discovery']) {
    assert.ok(!render(id).includes('<img'), id);
  }
  assert.ok(render('tracks').includes('&lt;img src=x &quot;quoted&quot;&gt;'));
});

test('an empty range says so', () => {
  assert.match(render('overview', { streams: [] }), /No listening in this range/);
});

test('search narrows the track list', () => {
  const html = render('tracks', { state: { q: 'early' } });
  assert.ok(html.includes('Early'));
  assert.ok(!html.includes('Clip'));
});

test('IP addresses stay hidden until shown', () => {
  assert.ok(!render('devices').includes('203.0.113.7'));
  assert.ok(render('devices', { state: { showIps: '1' } }).includes('203.0.113.7'));
  assert.ok(!render('history').includes('203.0.113.7'));
});

test('skip rate is not recorded before skips were saved', () => {
  const before = loaded.streams.slice(0, 1);
  assert.match(render('playback', { streams: before }), /Not recorded/);
});

test('paging keeps the list short and reaches the last page', () => {
  const many = data.load([file(Array.from({ length: 120 }, (_, i) => (
    record(new Date(Date.UTC(2025, 0, 1, 0, i * 5)).toISOString(), 60000, `T${String(i).padStart(3, '0')}`, 'X')
  )))]).streams;
  const count = html => (html.match(/data-row/g) || []).length;
  assert.strictEqual(count(render('tracks', { all: many, streams: many })), 50);
  assert.strictEqual(count(render('tracks', { all: many, streams: many, state: { page: '3' } })), 20);
  assert.strictEqual(count(render('tracks', { all: many, streams: many, state: { page: '99' } })), 20);
});

test('detail rank counts the same entries as the totals', () => {
  // "B" was never played for 30 seconds, so three tracks count.
  assert.match(render('track'), /of 3 tracks/);
});

test('history uses the same wording as the rest of the app', () => {
  const html = render('history');
  assert.ok(html.includes('Track finished'));
  assert.ok(html.includes('Next button'));
  assert.doesNotMatch(html, /trackdone|fwdbtn|Model not recorded/);
});

test('podcast lists only count shows and episodes that were played', () => {
  const skippedShow = data.load([file([
    record('2025-03-02T02:00:00Z', 120000, null, null, { episode_name: 'Ep 1', episode_show_name: 'Heard' }),
    record('2025-03-03T02:00:00Z', 2000, null, null, { episode_name: 'Ep 2', episode_show_name: 'Glanced' }),
  ])]).streams;
  const html = render('media', { all: skippedShow, streams: skippedShow });
  assert.ok(html.includes('Heard'));
  assert.ok(!html.includes('Glanced'));
});

test('stream length axis has short labels', () => {
  const html = render('playback');
  assert.ok(html.includes('<b>30s–1m</b>'));
  assert.ok(html.includes('<b>10m+</b>'));
});

test('charts are titled by the unit they show', () => {
  const march = stats.periodRange(2025, 3);
  const oneDay = stats.periodRange(2025, 3, 2);
  const inRange = (id, range) => render(id, { range, streams: stats.filter(loaded.streams, range) });
  for (const id of ['overview', 'playback', 'discovery', 'media']) {
    assert.match(inRange(id, march), /by day|that day/, id);
    assert.match(inRange(id, oneDay), /by hour|that hour/, id);
    assert.doesNotMatch(inRange(id, march), broken, id);
    assert.doesNotMatch(inRange(id, oneDay), broken, id);
  }
  assert.match(render('overview'), /Listening time by month/);
});

test('year comparisons are left out when only one year is in range', () => {
  assert.match(render('overview'), /Listening time by year/);
  assert.match(render('overview'), /Year by year/);
  const range = stats.periodRange(2025);
  assert.doesNotMatch(render('overview', { range, streams: stats.filter(loaded.streams, range) }), /by year|Year by year/);
});

test('about page describes the app and who made it', () => {
  const html = render('about', { streams: [] });
  assert.ok(html.replace(/<[^>]+>/g, '').includes('Made with ❤️ by julesssssssswrld'));
  assert.ok(html.includes('Not affiliated with or endorsed by Spotify'));
  assert.strictEqual(html.match(/Wrapped\+/g).length, 1);
});

test('about page says which time zone is used', () => {
  assert.match(render('about'), /your computer's time zone/);
  assert.doesNotMatch(render('about'), /Philippine/);
});

const linked = data.load([file([
  record('2025-01-01T02:00:00Z', 200000, 'Song', 'A B', { spotify_track_uri: 'spotify:track:OldOne1' }),
  record('2025-02-01T02:00:00Z', 200000, 'Song', 'A B', { spotify_track_uri: 'spotify:track:NewOne2' }),
  record('2025-03-02T02:00:00Z', 120000, null, null, { episode_name: 'Talk', episode_show_name: 'Show', spotify_episode_uri: 'spotify:episode:Ep9' }),
  record('2025-03-03T02:00:00Z', 90000, 'Odd', 'A B', { spotify_track_uri: 'javascript:alert(1)' }),
])]).streams;
const open = (id, param) => pages[id].render(context({ all: linked, streams: linked, param }));
const hrefs = html => [...html.matchAll(/href="(https:[^"]*)"/g)].map(m => m[1]);

test('songs and episodes link straight to Spotify, using the newest address', () => {
  const tracks = open('tracks', null);
  assert.match(tracks, /href="https:\/\/open\.spotify\.com\/track\/NewOne2" target="_blank" rel="noopener noreferrer"[^>]*aria-label="Open Song on Spotify"/);
  assert.deepStrictEqual(hrefs(tracks), ['https://open.spotify.com/track/NewOne2']);
  assert.ok(hrefs(open('media', null)).includes('https://open.spotify.com/episode/Ep9'));
});

test('artists, albums and shows link to a Spotify search', () => {
  assert.match(open('artists', null), /aria-label="Search Spotify for A B"/);
  assert.deepStrictEqual(hrefs(open('artists', null)), ['https://open.spotify.com/search/A%20B/artists']);
  assert.deepStrictEqual(hrefs(open('albums', null)), ['https://open.spotify.com/search/A%20B%20album%20A%20B/albums']);
  const media = hrefs(open('media', null));
  assert.ok(media.includes('https://open.spotify.com/search/Show'), media.join(' '));
});

test('history rows can be opened in Spotify', () => {
  const links = hrefs(open('history', null));
  assert.ok(links.includes('https://open.spotify.com/track/OldOne1'));
  assert.ok(links.includes('https://open.spotify.com/episode/Ep9'));
  assert.strictEqual(links.length, 3);
});

test('detail pages have a button for Spotify', () => {
  const param = type => stats.keyOf(linked[0], type);
  assert.match(open('track', param('track')), /<a class="button primary" href="https:\/\/open\.spotify\.com\/track\/NewOne2"[^>]*>Open in Spotify<\/a>/);
  assert.match(open('artist', 'A B'), /<a class="button primary" href="https:\/\/open\.spotify\.com\/search\/A%20B\/artists"[^>]*>Search on Spotify<\/a>/);
  assert.match(open('album', param('album')), />Search on Spotify<\/a>/);
});

test('ranked lists put the Spotify button after the value, so the buttons line up', () => {
  const overview = open('overview', null);
  assert.match(overview, /<span class="value">[^<]*<\/span><a class="open"/);
  assert.doesNotMatch(overview, /<\/a><\/div><span class="value">/);
});

test('the credit links to the author on GitHub', () => {
  assert.match(open('about', null), /Made with ❤️ by <a href="https:\/\/github\.com\/julesssssssswrld" target="_blank" rel="noopener noreferrer">julesssssssswrld<\/a>/);
});

const load = (records, name) => data.load([file(records, name)]);
const at = minute => new Date(Date.UTC(2024, 0, 1) + minute * 60000).toISOString();
const range = length => Array.from({ length }, (_, i) => i);

// 25 artists with 30 plays of one song each on one day, then nothing for a year.
const heavy = load([
  ...range(25).flatMap(i => range(30).map(n => record(at(i * 30 + n), 60000, `Song ${i}`, `Artist ${i}`, { skipped: n === 0 }))),
  record('2025-01-01T02:00:00Z', 60000, 'Late', 'Someone'),
]);
const prolific = load(range(25).map(i => record(at(i), 60000, `Song ${i}`, 'One', { master_metadata_album_album_name: `Album ${i}` })));
const spread = load(range(30).map(i => record(at(i * 2 * 1440), 60000, `Song ${i}`, 'One')));
const clips = load(range(25).map(i => record(at(i), 60000, `Clip ${i}`, 'One')), 'Streaming_History_Video_2024.json');

test('every ranked list starts at 10 and Show more adds 10 until nothing is left', () => {
  const lists = [
    [heavy, 'overview', 'Top tracks'], [heavy, 'overview', 'Top artists'], [heavy, 'overview', 'Top albums'],
    [prolific, 'artist', 'Top tracks', 'One'], [prolific, 'artist', 'Albums', 'One'],
    [heavy, 'discovery', 'Most plays of a track in one day'], [heavy, 'discovery', 'Most plays of a track in a row'],
    [heavy, 'discovery', 'Tracks with'], [heavy, 'discovery', 'Artists with'],
    [heavy, 'playback', 'Most skipped tracks'], [heavy, 'playback', 'Most skipped artists'],
    [spread, 'habits', 'Hour of day'], [spread, 'habits', 'Biggest days'], [spread, 'habits', 'Longest sessions'], [spread, 'habits', 'Longest silences'],
    [clips, 'media', 'Top videos'],
  ];
  const keys = new Set();
  for (const [set, id, title, param = null] of lists) {
    const card = state => pages[id]
      .render(context({ all: set.streams, streams: set.streams, skipSince: set.skipSince, param, state: { ...picked, ...state } }))
      .split('<section').find(part => part.includes(`<h2>${title}`));
    const rows = html => (html.match(/<li>|<tr data-row>/g) || []).length;
    const picked = title === 'Hour of day' ? { hour: '8' } : {};
    const label = `${id}: ${title}`;

    const start = card({});
    assert.strictEqual(rows(start), 10, label);
    const [, key] = start.match(/data-set="(more-[a-z-]+)" data-value="20">Show more<\/button>/) || [];
    assert.ok(key, `${label} has no Show more button`);
    assert.strictEqual(rows(card({ [key]: '20' })), 20, label);
    const end = card({ [key]: '40' });
    assert.ok(rows(end) > 20, label);
    assert.doesNotMatch(end, /Show more/, label);
    keys.add(`${id} ${key}`);
  }
  assert.strictEqual(keys.size, lists.length, 'each list on a page needs its own button');
});

test('searching keeps each rank from the whole list', () => {
  const set = load([
    record('2025-01-01T02:00:00Z', 300000, 'Alpha', 'Ann'),
    record('2025-01-02T02:00:00Z', 200000, 'Bravo', 'Bea'),
    record('2025-01-03T02:00:00Z', 100000, 'Charlie', 'Cal'),
  ]);
  const found = (id, state) => [...pages[id]
    .render(context({ all: set.streams, streams: set.streams, state }))
    .matchAll(/<tr data-row><td class="num">(\d+)<\/td>/g)].map(m => Number(m[1]));

  assert.deepStrictEqual(found('tracks', { q: 'charlie' }), [3]);
  assert.deepStrictEqual(found('artists', { q: 'cal' }), [3]);
  assert.deepStrictEqual(found('albums', { q: 'bea' }), [2]);
  assert.deepStrictEqual(found('tracks', { q: 'alpha', sort: 'ms', dir: 'asc' }), [3], 'ranks follow the chosen order');
  assert.deepStrictEqual(found('tracks', {}), [1, 2, 3]);
});

test('the tracks of an album sort by their column headings', () => {
  const song = (minute, ms, name) => record(at(minute), ms, name, 'Band');
  const set = load([
    song(0, 500000, 'Long'),
    song(10, 40000, 'Often'), song(11, 40000, 'Often'), song(12, 40000, 'Often'),
    song(20, 100000, 'Alpha'), song(21, 100000, 'Alpha'),
  ]);
  const view = state => pages.album.render(context({
    all: set.streams, streams: set.streams, skipSince: set.skipSince, state, param: stats.keyOf(set.streams[0], 'album'),
  })).split('<section').find(part => part.includes('<h2>Tracks</h2>'));
  const names = state => [...view(state).matchAll(/<a href="#\/track\/[^"]*">([^<]*)</g)].map(m => m[1]);

  assert.deepStrictEqual(names({}), ['Long', 'Alpha', 'Often']);
  assert.deepStrictEqual(names({ sort: 'plays' }), ['Often', 'Alpha', 'Long']);
  assert.deepStrictEqual(names({ sort: 'name', dir: 'asc' }), ['Alpha', 'Long', 'Often']);
  assert.deepStrictEqual(names({ sort: 'ms', dir: 'asc' }), ['Often', 'Alpha', 'Long']);
  for (const column of ['name', 'ms', 'plays', 'streams', 'skips', 'first', 'last']) {
    assert.match(view({}), new RegExp(`data-set="sort" data-value="${column}"`), column);
  }
  assert.match(view({ sort: 'plays' }), /aria-sort="descending"><button type="button" data-set="sort" data-value="plays">Plays ▼/);
});

test('habits shows the top tracks for a chosen hour', () => {
  // at(0) is 08:00 in the tests' time zone.
  const set = load([
    record(at(0), 200000, 'Morning', 'A'), record(at(5), 200000, 'Morning', 'A'), record(at(10), 100000, 'Also morning', 'B'),
    record(at(600), 150000, 'Evening', 'C'),
  ]);
  const card = state => pages.habits.render(context({ all: set.streams, streams: set.streams, state }))
    .split('<section').find(part => part.includes('<h2>Hour of day</h2>'));
  const names = state => [...card(state).matchAll(/<a href="#\/track\/[^"]*">([^<]*)</g)].map(m => m[1]);

  // No songs are listed until a bar is clicked.
  assert.deepStrictEqual(names({}), []);
  assert.doesNotMatch(card({}), /<h3|No listening in this range/);
  assert.deepStrictEqual(names({ hour: '8' }), ['Morning', 'Also morning']);
  assert.match(card({ hour: '8' }), /<h3>Top tracks at 8:00<\/h3>/);
  assert.deepStrictEqual(names({ hour: '18' }), ['Evening']);
  assert.match(card({ hour: '0' }), /<h3>Top tracks at 0:00<\/h3>[\s\S]*No listening in this range\./);
  // The bars are the only way to pick an hour.
  assert.doesNotMatch(card({}), /<select|<option/);

  // The chart and the list share the card: each bar picks an hour, and the picked bar is marked.
  const bars = state => [...card(state).matchAll(/<button type="button" class="col" data-set="hour" data-value="(\d+)"[^>]*aria-pressed="(\w+)"/g)];
  assert.strictEqual(bars({}).length, 24);
  assert.deepStrictEqual(bars({}).filter(b => b[2] === 'true'), []);
  assert.deepStrictEqual(bars({ hour: '18' }).filter(b => b[2] === 'true').map(b => b[1]), ['18']);
  assert.match(card({}), /aria-label="8:00: [^"]+"/);
  assert.doesNotMatch(pages.habits.render(context({ all: set.streams, streams: set.streams })), /Top tracks by hour/);
});

test('about page links to Ko-fi for tips', () => {
  assert.match(render('about'), /Enjoying the app\? <a href="https:\/\/ko-fi\.com\/julesssssssswrld" target="_blank" rel="noopener noreferrer">Leave a tip on Ko-fi<\/a>\./);
});

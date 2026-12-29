const test = require('node:test');
const assert = require('node:assert');
const data = require('../app/js/data.js');
const { record, file } = require('./fixture.js');

const load = (...records) => data.load([file(records)]);
const one = (extra, ts = '2025-03-01T00:00:00Z', ms = 60000) => load(record(ts, ms, 'Song', 'Band', extra)).streams[0];

test('only history files are read', () => {
  assert.ok(data.isHistoryFile('Streaming_History_Audio_2019.json'));
  assert.ok(data.isHistoryFile('Streaming_History_Video_2021.json'));
  assert.ok(!data.isHistoryFile('ReadMeFirst_ExtendedStreamingHistory.pdf'));
  const result = data.load([file([record('2025-03-01T00:00:00Z', 1, 'A', 'B')]), { name: 'other.json', text: '{' }]);
  assert.strictEqual(result.files, 1);
});

test('no history files is an error', () => {
  assert.throws(() => data.load([{ name: 'notes.txt', text: '' }]), /No Spotify history files/);
});

test('invalid JSON names the file', () => {
  assert.throws(
    () => data.load([{ name: 'Streaming_History_Audio_2020.json', text: '[{' }]),
    /Streaming_History_Audio_2020\.json/,
  );
  assert.throws(
    () => data.load([{ name: 'Streaming_History_Audio_2020.json', text: '{"a":1}' }]),
    /Streaming_History_Audio_2020\.json/,
  );
});

test('identical entries are counted once', () => {
  const row = record('2025-03-01T00:00:00Z', 60000, 'Song', 'Band');
  const result = data.load([file([row, row]), file([row], 'Streaming_History_Audio_2025_1.json')]);
  assert.strictEqual(result.streams.length, 1);
  assert.strictEqual(result.duplicates, 2);
});

test('dates and hours follow the computer\'s time zone', () => {
  const at = (zone, ts) => {
    process.env.TZ = zone;
    const s = one({}, ts);
    process.env.TZ = 'Asia/Manila';
    return [s.year, s.month, s.day, s.hour, s.weekday];
  };
  const day = date => Date.parse(date) / 86400000;
  assert.deepStrictEqual(at('Asia/Manila', '2025-12-31T17:00:00Z'), [2026, '2026-01', day('2026-01-01'), 1, 3]);
  assert.deepStrictEqual(at('America/New_York', '2025-12-31T17:00:00Z'), [2025, '2025-12', day('2025-12-31'), 12, 2]);
  // Summer time puts New York four hours behind instead of five.
  assert.deepStrictEqual(at('America/New_York', '2025-07-01T02:00:00Z'), [2025, '2025-06', day('2025-06-30'), 22, 0]);
});

test('30 seconds or more is a play', () => {
  assert.strictEqual(one({}, undefined, 29999).play, false);
  assert.strictEqual(one({}, undefined, 30000).play, true);
});

test('platform gives system and device model', () => {
  const tablet = one({ platform: 'Android-tablet OS 11 API 30 (SAMSUNG, SM-X000)' });
  assert.deepStrictEqual([tablet.os, tablet.device], ['Android', 'SM-X000']);
  const phone = one({ platform: 'ios' });
  assert.deepStrictEqual([phone.os, phone.device], ['iOS', 'Model not recorded']);
  const iphone = one({ platform: 'iOS 14.4 (iPhone12,1)' });
  assert.deepStrictEqual([iphone.os, iphone.device], ['iOS', 'iPhone12,1']);
  assert.strictEqual(one({ platform: 'windows' }).os, 'Windows');
  assert.strictEqual(one({ platform: 'unknown' }).os, 'Unknown');
});

test('songs, episodes and unnamed entries are told apart', () => {
  const episode = one({ master_metadata_track_name: null, episode_name: 'Ep 1', episode_show_name: 'Show' });
  assert.deepStrictEqual([episode.kind, episode.name, episode.artist], ['episode', 'Ep 1', 'Show']);
  assert.strictEqual(one({ master_metadata_track_name: null }).kind, 'other');
  assert.strictEqual(one({}).kind, 'track');
});

test('video files are marked as video', () => {
  const result = data.load([file([record('2025-03-01T00:00:00Z', 1, 'A', 'B')], 'Streaming_History_Video_2025.json')]);
  assert.strictEqual(result.streams[0].media, 'video');
});

test('streams are sorted and the first recorded skip is found', () => {
  const result = load(
    record('2025-03-03T00:00:00Z', 1000, 'C', 'Band', { skipped: true }),
    record('2025-03-01T00:00:00Z', 1000, 'A', 'Band'),
    record('2025-03-02T00:00:00Z', 1000, 'B', 'Band', { skipped: true }),
  );
  assert.deepStrictEqual(result.streams.map(s => s.name), ['A', 'B', 'C']);
  assert.strictEqual(result.skipSince, Date.parse('2025-03-02T00:00:00Z'));
  assert.strictEqual(load(record('2025-03-01T00:00:00Z', 1, 'A', 'B')).skipSince, null);
});

test('a name with nothing visible in it counts as unknown', () => {
  const s = one({ master_metadata_track_name: null, episode_name: 'Ep', episode_show_name: '\u200e ' });
  assert.strictEqual(s.artist, 'Unknown show');
});

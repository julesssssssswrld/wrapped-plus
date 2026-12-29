const test = require('node:test');
const assert = require('node:assert');
const { duration, dateTime } = require('../app/js/format.js');

test('durations are never shown in hours', () => {
  assert.strictEqual(duration(12000), '12 s');
  assert.strictEqual(duration(224000), '3 min 44 s');
  assert.strictEqual(duration(3599000), '59 min 59 s');
  assert.strictEqual(duration(3600000), '60 min');
  assert.strictEqual(duration(49920000), '832 min');
  assert.strictEqual(duration(15000000000), '250,000 min');
});

test('times are written in the computer\'s time zone', () => {
  const t = Date.parse('2025-07-01T02:05:00Z');
  process.env.TZ = 'Asia/Manila';
  assert.strictEqual(dateTime(t), '1 Jul 2025, 10:05');
  process.env.TZ = 'America/New_York';
  assert.strictEqual(dateTime(t), '30 Jun 2025, 22:05');
});

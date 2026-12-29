const test = require('node:test');
const assert = require('node:assert');
const { cloudAt } = require('../app/js/backdrop.js');

test('the cloud wanders', () => {
  assert.notDeepStrictEqual(cloudAt(0, 1440, 900, 7), cloudAt(20, 1440, 900, 7));
});

test('each visit gets a different cloud', () => {
  assert.notDeepStrictEqual(cloudAt(6, 1440, 900, 1), cloudAt(6, 1440, 900, 2));
});

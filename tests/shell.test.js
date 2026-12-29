const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'index.html'), 'utf8');
const tag = id => html.match(new RegExp(`<[a-z]+[^>]*\\bid="${id}"[^>]*>`))?.[0] ?? '';

test('month and day are always shown, greyed out until they can be used', () => {
  for (const id of ['month', 'day']) {
    assert.match(tag(id), /disabled/, id);
    assert.doesNotMatch(tag(id), /hidden/, id);
  }
});

test('there is a clear filters button', () => {
  assert.match(html, /<button[^>]*id="clear"[^>]*>Clear filters<\/button>/);
});

test('the welcome screen explains how to get the data and load it', () => {
  assert.match(html, /Ready to dive into your/);
  assert.match(tag('help-open'), /button/);
  assert.match(html, /href="https:\/\/www\.spotify\.com\/account\/privacy\/"/);
  assert.match(html, /Extended streaming history/);
  assert.match(html, /drag the ZIP file onto the box/i);
});

test('the welcome screen has a backdrop that screen readers skip', () => {
  assert.match(tag('backdrop'), /^<canvas/);
  assert.match(tag('backdrop'), /aria-hidden="true"/);
});

test('the welcome screen has one box to drag or click, for the ZIP only', () => {
  assert.match(html, /<label class="dropzone">[\s\S]*Drag your Spotify ZIP here[\s\S]*or click to choose it[\s\S]*id="zip"[\s\S]*<\/label>/);
  assert.match(tag('zip'), /type="file"/);
  assert.match(tag('zip'), /accept="\.zip"/);
  assert.strictEqual(html.match(/type="file"/g).length, 1);
  assert.doesNotMatch(html, /webkitdirectory|Choose folder|Choose ZIP or files|data folder/);
});

test('every script on the page exists', () => {
  const scripts = [...html.matchAll(/<script src="([^"]+)">/g)].map(m => m[1]);
  assert.ok(scripts.indexOf('js/zip.js') < scripts.indexOf('js/app.js'));
  for (const script of scripts) assert.ok(fs.existsSync(path.join(__dirname, '..', 'app', script)), script);
});

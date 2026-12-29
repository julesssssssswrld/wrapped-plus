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
  assert.match(html, /pick the ZIP file/i);
});

test('the welcome screen has a backdrop that screen readers skip', () => {
  assert.match(tag('backdrop'), /^<canvas/);
  assert.match(tag('backdrop'), /aria-hidden="true"/);
});

test('the ZIP file from Spotify can be chosen as it is', () => {
  assert.match(tag('files'), /accept="\.zip,\.json"/);
  assert.match(html, /<script src="js\/zip\.js"><\/script>[\s\S]*<script src="js\/app\.js">/);
});

test('the ZIP, folder or files can be dragged onto the welcome screen', () => {
  assert.match(html, /Drop or pick your Spotify ZIP or data folder/);
  assert.match(html, /or drag it onto the page/);
  assert.match(html, /<script src="js\/drop\.js"><\/script>[\s\S]*<script src="js\/app\.js">/);
});

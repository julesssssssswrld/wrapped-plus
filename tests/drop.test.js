const test = require('node:test');
const assert = require('node:assert');
const drop = require('../app/js/drop.js');

const file = name => ({ name });
const fileEntry = item => ({ name: item.name, isFile: true, isDirectory: false, file: done => done(item) });

// A folder that lists its children two at a time, as browsers list large folders in batches.
function folderEntry(name, children) {
  return {
    name,
    isFile: false,
    isDirectory: true,
    createReader() {
      let at = 0;
      return { readEntries: done => done(children.slice(at, (at += 2))) };
    },
  };
}

const transfer = (entries, files) => ({ items: entries.map(entry => ({ webkitGetAsEntry: () => entry })), files });

test('dropped files are passed on as they are', async () => {
  const zip = file('my_spotify_data.zip');
  const found = await drop.read(transfer([fileEntry(zip)], [zip]));
  assert.deepStrictEqual(found.files, [zip]);
  assert.strictEqual(found.inFolders.size, 0);
});

test('a dropped folder gives every file inside it', async () => {
  const [a, b, c, d] = ['a.json', 'b.json', 'c.pdf', 'd.json'].map(file);
  const loose = file('loose.json');
  const folder = folderEntry('export', [fileEntry(a), fileEntry(b), fileEntry(c), folderEntry('deeper', [fileEntry(d)])]);
  const found = await drop.read(transfer([folder, fileEntry(loose)], [file('export'), loose]));

  assert.deepStrictEqual(found.files.map(f => f.name), ['loose.json', 'a.json', 'b.json', 'c.pdf', 'd.json']);
  assert.deepStrictEqual([...found.inFolders], [a, b, c, d]);
});

test('the drop is read before the browser empties it', () => {
  const zip = file('my_spotify_data.zip');
  const data = transfer([fileEntry(zip)], [zip]);
  const reading = drop.read(data);
  data.items.length = 0;
  data.files.length = 0;
  return reading.then(found => assert.deepStrictEqual(found.files, [zip]));
});

const test = require('node:test');
const assert = require('node:assert');
const zlib = require('node:zlib');
const data = require('../app/js/data.js');
const zip = require('../app/js/zip.js');
const { record } = require('./fixture.js');

// Builds a ZIP file from [name, text, stored] entries.
function archive(entries) {
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [name, text, stored] of entries) {
    const path = Buffer.from(name);
    const body = stored ? Buffer.from(text) : zlib.deflateRawSync(text);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt16LE(path.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(stored ? 0 : 8, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt16LE(path.length, 28);
    central.writeUInt32LE(offset, 42);
    parts.push(local, path, body);
    directory.push(central, path);
    offset += 30 + path.length + body.length;
  }
  const size = directory.reduce((sum, part) => sum + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(size, 12);
  end.writeUInt32LE(offset, 16);
  return new Blob([...parts, ...directory, end]);
}

const songs = JSON.stringify([record('2025-01-01T02:00:00Z', 200000, 'Naïve ♥', 'A')]);
const videos = JSON.stringify([record('2025-01-02T02:00:00Z', 200000, 'Clip', 'A')]);

test('takes the history files out of a Spotify ZIP and leaves the rest', async () => {
  const folder = 'Spotify Extended Streaming History/';
  const files = await zip.read(archive([
    [folder, '', true],
    [`${folder}ReadMeFirst_ExtendedStreamingHistory.pdf`, 'not history'],
    [`${folder}Streaming_History_Audio_2025.json`, songs],
    [`${folder}Streaming_History_Video_2025.json`, videos, true],
    [`__MACOSX/${folder}._Streaming_History_Audio_2025.json`, 'junk'],
  ]), data.isHistoryFile);

  assert.deepStrictEqual(files, [
    { name: 'Streaming_History_Audio_2025.json', text: songs },
    { name: 'Streaming_History_Video_2025.json', text: videos },
  ]);
});

test('a ZIP without history gives no files', async () => {
  assert.deepStrictEqual(await zip.read(archive([['notes.txt', 'hello']]), data.isHistoryFile), []);
});

test('a broken ZIP is reported', async () => {
  await assert.rejects(zip.read(new Blob(['not a zip at all']), data.isHistoryFile), /not a valid ZIP file/);
  const whole = Buffer.from(await archive([['Streaming_History_Audio_2025.json', songs]]).arrayBuffer());
  whole.fill(0xff, 70, 80);
  await assert.rejects(zip.read(new Blob([whole]), data.isHistoryFile), /not a valid ZIP file/);
});

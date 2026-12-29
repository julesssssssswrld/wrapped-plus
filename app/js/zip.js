// Reads files out of a ZIP, so the download from Spotify can be used as it is.
(function (root) {
  const LH = root.LH || (root.LH = {});

  // Signatures and sizes from the ZIP format.
  const LOCAL = 0x04034b50;
  const CENTRAL = 0x02014b50;
  const END = 0x06054b50;
  const END_SIZE = 22;
  const MAX_COMMENT = 65535;

  async function view(blob, start, length) {
    const buffer = await blob.slice(start, start + length).arrayBuffer();
    if (buffer.byteLength < length) throw new Error('Cut short');
    return new DataView(buffer);
  }

  // The list of entries sits at the end of the file.
  async function list(blob) {
    const start = Math.max(0, blob.size - END_SIZE - MAX_COMMENT);
    const tail = await view(blob, start, blob.size - start);
    let end = tail.byteLength - END_SIZE;
    while (end >= 0 && tail.getUint32(end, true) !== END) end--;
    if (end < 0) throw new Error('No list of entries');

    const directory = await view(blob, tail.getUint32(end + 16, true), tail.getUint32(end + 12, true));
    const decoder = new TextDecoder();
    const entries = [];
    let at = 0;
    for (let i = 0; i < tail.getUint16(end + 10, true); i++) {
      if (directory.getUint32(at, true) !== CENTRAL) throw new Error('Bad entry');
      const nameLength = directory.getUint16(at + 28, true);
      entries.push({
        name: decoder.decode(new Uint8Array(directory.buffer, at + 46, nameLength)),
        method: directory.getUint16(at + 10, true),
        size: directory.getUint32(at + 20, true),
        offset: directory.getUint32(at + 42, true),
      });
      at += 46 + nameLength + directory.getUint16(at + 30, true) + directory.getUint16(at + 32, true);
    }
    return entries;
  }

  async function text(blob, { method, size, offset }) {
    const header = await view(blob, offset, 30);
    if (header.getUint32(0, true) !== LOCAL) throw new Error('Bad entry');
    const start = offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
    const body = blob.slice(start, start + size);
    if (method === 0) return body.text();
    if (method !== 8) throw new Error('Unknown compression');
    return new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }

  // Resolves to {name, text} for each entry whose file name is wanted.
  async function read(blob, wanted) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('This browser cannot open ZIP files. Unzip the download and choose the folder.');
    }
    try {
      const files = [];
      for (const entry of await list(blob)) {
        const name = entry.name.split('/').pop();
        if (wanted(name)) files.push({ name, text: await text(blob, entry) });
      }
      return files;
    } catch {
      throw new Error(`Could not read ${blob.name || 'the file'}: it is not a valid ZIP file.`);
    }
  }

  LH.zip = { read };
  if (typeof module !== 'undefined') module.exports = LH.zip;
})(globalThis);

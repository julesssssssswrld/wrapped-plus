// Gets the files out of a drop, including those inside dropped folders.
(function (root) {
  const LH = root.LH || (root.LH = {});

  async function walk(entry) {
    if (entry.isFile) return [await new Promise((resolve, reject) => entry.file(resolve, reject))];
    const reader = entry.createReader();
    const found = [];
    // A folder is listed a batch at a time until a batch comes back empty.
    for (;;) {
      const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) return found;
      for (const child of batch) found.push(...await walk(child));
    }
  }

  // Call this while the drop event is being handled: the browser empties the drop afterwards.
  // Resolves to {files, inFolders}, where inFolders holds the files that came out of a folder.
  function read(transfer) {
    const entries = [...transfer.items].map(item => item.webkitGetAsEntry?.()).filter(Boolean);
    const folders = entries.filter(entry => entry.isDirectory);
    // Loose files are taken straight from the drop, which also works when the app is opened from disk.
    const loose = [...transfer.files].filter(file => !folders.some(folder => folder.name === file.name));
    return Promise.all(folders.map(walk)).then(lists => {
      const inside = lists.flat();
      return { files: [...loose, ...inside], inFolders: new Set(inside) };
    });
  }

  LH.drop = { read };
  if (typeof module !== 'undefined') module.exports = LH.drop;
})(globalThis);

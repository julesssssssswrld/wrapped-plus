// Reads the export files and turns each entry into a stream.
(function (root) {
  const LH = root.LH || (root.LH = {});

  const DAY_MS = 86400000;
  const PLAY_MS = 30000;
  const HISTORY_FILE = /^Streaming_History_(Audio|Video)_.*\.json$/i;

  const isHistoryFile = name => HISTORY_FILE.test(name);

  // The calendar date on this computer, counted in days since 1 January 1970.
  function dayOf(t) {
    const local = new Date(t);
    return Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / DAY_MS;
  }

  function parsePlatform(platform) {
    const text = String(platform || '');
    let os = 'Unknown';
    if (/^android/i.test(text)) os = 'Android';
    else if (/^ios|iphone|ipad/i.test(text)) os = 'iOS';
    else if (/windows/i.test(text)) os = 'Windows';
    else if (/os ?x|mac/i.test(text)) os = 'macOS';
    else if (/linux/i.test(text)) os = 'Linux';

    let device = 'Model not recorded';
    const inside = /\(([^)]*)\)\s*$/.exec(text);
    if (inside) {
      const parts = inside[1].split(',');
      device = /^(iPhone|iPad)/.test(parts[0]) ? inside[1].trim() : parts[parts.length - 1].trim();
    }
    return { os, device };
  }

  // Some names are only spaces or invisible characters.
  const named = (value, fallback) => (value && value.replace(/[\s\p{Cf}]/gu, '') ? value : fallback);

  function normalise(record, media) {
    const t = Date.parse(record.ts);
    const day = dayOf(t);
    const calendar = new Date(day * DAY_MS);
    const ms = record.ms_played || 0;
    const stream = {
      t,
      day,
      hour: new Date(t).getHours(),
      weekday: (calendar.getUTCDay() + 6) % 7,
      month: calendar.toISOString().slice(0, 7),
      year: calendar.getUTCFullYear(),
      ms,
      media,
      kind: 'other',
      name: null,
      artist: null,
      album: null,
      uri: null,
      ...parsePlatform(record.platform),
      country: record.conn_country || 'Unknown',
      ip: record.ip_addr || 'Unknown',
      start: record.reason_start || 'unknown',
      end: record.reason_end || 'unknown',
      shuffle: record.shuffle === true,
      skipped: record.skipped === true,
      offline: record.offline === true,
      incognito: record.incognito_mode === true,
      play: ms >= PLAY_MS,
    };
    if (record.master_metadata_track_name) {
      stream.kind = 'track';
      stream.name = named(record.master_metadata_track_name, 'Unknown track');
      stream.artist = named(record.master_metadata_album_artist_name, 'Unknown artist');
      stream.album = named(record.master_metadata_album_album_name, 'Unknown album');
      stream.uri = record.spotify_track_uri || null;
    } else if (record.episode_name) {
      stream.kind = 'episode';
      stream.name = named(record.episode_name, 'Unknown episode');
      stream.artist = named(record.episode_show_name, 'Unknown show');
      stream.uri = record.spotify_episode_uri || null;
    }
    return stream;
  }

  function parse(file) {
    let records;
    try {
      records = JSON.parse(file.text);
    } catch {
      records = null;
    }
    if (!Array.isArray(records)) throw new Error(`Could not read ${file.name}: it is not a valid history file.`);
    return records;
  }

  function load(files) {
    const history = files.filter(f => isHistoryFile(f.name));
    if (!history.length) throw new Error('No Spotify history files found.');

    const seen = new Set();
    const streams = [];
    let duplicates = 0;
    for (const file of history) {
      const media = /_Video_/i.test(file.name) ? 'video' : 'audio';
      for (const record of parse(file)) {
        const key = media + JSON.stringify(record);
        if (seen.has(key)) {
          duplicates++;
          continue;
        }
        seen.add(key);
        streams.push(normalise(record, media));
      }
    }
    streams.sort((a, b) => a.t - b.t);
    const firstSkip = streams.find(s => s.skipped);
    return { streams, duplicates, files: history.length, skipSince: firstSkip ? firstSkip.t : null };
  }

  LH.data = { DAY_MS, PLAY_MS, isHistoryFile, dayOf, load };
  if (typeof module !== 'undefined') module.exports = LH.data;
})(globalThis);

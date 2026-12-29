// Calculations over lists of streams. Nothing here touches the page.
(function (root) {
  const LH = root.LH || (root.LH = {});
  const dayOf = t => LH.data.dayOf(t);

  const SESSION_GAP_MS = 30 * 60000;
  const SEP = '\u001f';

  const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);

  function filter(streams, { from = null, to = null } = {}) {
    return streams.filter(s => (from === null || s.day >= from) && (to === null || s.day <= to));
  }

  // First and last day number of a year, of one month (1 to 12) in it, or of one day in that month.
  function periodRange(year, month = null, date = null) {
    const dayNumber = (m, d) => Date.UTC(year, m, d) / LH.data.DAY_MS;
    if (month && date) return { from: dayNumber(month - 1, date), to: dayNumber(month - 1, date) };
    return { from: dayNumber(month ? month - 1 : 0, 1), to: dayNumber(month || 12, 1) - 1 };
  }

  const monthsIn = (streams, year) =>
    byMonth(streams).filter(m => m.ms && m.key.startsWith(`${year}-`)).map(m => Number(m.key.slice(5)));

  const daysIn = (streams, year, month) =>
    [...new Set(filter(streams, periodRange(year, month)).filter(s => s.ms).map(s => s.day))]
      .sort((a, b) => a - b)
      .map(day => new Date(day * LH.data.DAY_MS).getUTCDate());

  function keyOf(s, type) {
    if (type === 'show' || type === 'episode') {
      if (s.kind !== 'episode') return null;
      return type === 'show' ? s.artist : s.name + SEP + s.artist;
    }
    if (s.kind !== 'track') return null;
    if (type === 'artist') return s.artist;
    return (type === 'track' ? s.name : s.album) + SEP + s.artist;
  }

  function totals(streams) {
    const sets = { track: new Set(), artist: new Set(), album: new Set(), episode: new Set(), show: new Set() };
    const days = new Set();
    let ms = 0;
    let plays = 0;
    for (const s of streams) {
      ms += s.ms;
      if (!s.play) continue;
      plays++;
      days.add(s.day);
      for (const type in sets) {
        const key = keyOf(s, type);
        if (key !== null) sets[type].add(key);
      }
    }
    return {
      ms,
      plays,
      streams: streams.length,
      tracks: sets.track.size,
      artists: sets.artist.size,
      albums: sets.album.size,
      episodes: sets.episode.size,
      shows: sets.show.size,
      days: days.size,
      first: streams.length ? streams[0].t : null,
      last: streams.length ? streams[streams.length - 1].t : null,
    };
  }

  const names = {
    track: s => [s.name, s.artist],
    artist: s => [s.artist, ''],
    album: s => [s.album, s.artist],
    show: s => [s.artist, ''],
    episode: s => [s.name, s.artist],
  };

  function rank(streams, type, skipSince) {
    const rows = new Map();
    for (const s of streams) {
      const key = keyOf(s, type);
      if (key === null) continue;
      let row = rows.get(key);
      if (!row) {
        const [name, sub] = names[type](s);
        row = { key, name, sub, uri: null, ms: 0, plays: 0, streams: 0, skips: 0, skipBase: 0, first: s.t, last: s.t };
        rows.set(key, row);
      }
      row.ms += s.ms;
      row.streams++;
      // Streams are in time order, so the newest address wins.
      if (s.uri) row.uri = s.uri;
      if (s.play) row.plays++;
      if (skipSince !== null && s.t >= skipSince) {
        row.skipBase++;
        if (s.skipped) row.skips++;
      }
      row.first = Math.min(row.first, s.t);
      row.last = Math.max(row.last, s.t);
    }
    return [...rows.values()].sort((a, b) => b.ms - a.ms || b.plays - a.plays || a.name.localeCompare(b.name));
  }

  function skipRate(streams, skipSince) {
    if (skipSince === null) return null;
    let base = 0;
    let skips = 0;
    for (const s of streams) {
      if (s.t < skipSince) continue;
      base++;
      if (s.skipped) skips++;
    }
    return base ? skips / base : null;
  }

  function monthRange(streams) {
    if (!streams.length) return [];
    let [year, month] = streams[0].month.split('-').map(Number);
    const last = streams[streams.length - 1].month;
    const keys = [];
    for (;;) {
      const key = `${year}-${String(month).padStart(2, '0')}`;
      keys.push(key);
      if (key >= last) return keys;
      if (++month > 12) {
        month = 1;
        year++;
      }
    }
  }

  function byPeriod(streams, keys, keyFor) {
    const periods = new Map(keys.map(key => [key, { key, ms: 0, plays: 0 }]));
    for (const s of streams) {
      const period = periods.get(keyFor(s));
      period.ms += s.ms;
      if (s.play) period.plays++;
    }
    return [...periods.values()];
  }

  // How a chart over time is divided: hours for a single day, days for up to a month, otherwise months.
  function periods(streams, { from = null, to = null } = {}) {
    const days = from === null || to === null ? null : to - from + 1;
    if (days === 1) {
      return { unit: 'hour', keys: Array.from({ length: 24 }, (_, hour) => from * 24 + hour), keyFor: s => s.day * 24 + s.hour };
    }
    if (days > 1 && days <= 31) {
      return { unit: 'day', keys: Array.from({ length: days }, (_, i) => from + i), keyFor: s => s.day };
    }
    return { unit: 'month', keys: monthRange(streams), keyFor: s => s.month };
  }

  const over = (streams, period) => byPeriod(streams, period.keys, period.keyFor);
  const byMonth = streams => byPeriod(streams, monthRange(streams), s => s.month);

  function byYear(streams) {
    if (!streams.length) return [];
    const first = streams[0].year;
    const keys = Array.from({ length: streams[streams.length - 1].year - first + 1 }, (_, i) => String(first + i));
    return byPeriod(streams, keys, s => String(s.year));
  }

  function slots(streams, count, slotFor) {
    const result = Array.from({ length: count }, () => ({ ms: 0, plays: 0 }));
    for (const s of streams) {
      const slot = result[slotFor(s)];
      slot.ms += s.ms;
      if (s.play) slot.plays++;
    }
    return result;
  }

  const byHour = streams => slots(streams, 24, s => s.hour);
  const byWeekday = streams => slots(streams, 7, s => s.weekday);
  const byCalendarMonth = streams => slots(streams, 12, s => Number(s.month.slice(5)) - 1);

  function weekHour(streams) {
    const grid = Array.from({ length: 7 }, () => new Array(24).fill(0));
    for (const s of streams) grid[s.weekday][s.hour] += s.ms;
    return grid;
  }

  function byDay(streams) {
    const days = new Map();
    for (const s of streams) {
      let day = days.get(s.day);
      if (!day) days.set(s.day, (day = { ms: 0, plays: 0 }));
      day.ms += s.ms;
      if (s.play) day.plays++;
    }
    return days;
  }

  const sortedDays = days => [...new Set(days)].sort((a, b) => a - b);

  function streaks(days) {
    const empty = { length: 0, from: null, to: null };
    let longest = empty;
    let latest = empty;
    for (const day of sortedDays(days)) {
      latest = day === latest.to + 1 && latest.to !== null
        ? { length: latest.length + 1, from: latest.from, to: day }
        : { length: 1, from: day, to: day };
      if (latest.length > longest.length) longest = latest;
    }
    return { longest, latest };
  }

  function silences(days, count) {
    const list = sortedDays(days);
    const gaps = [];
    for (let i = 1; i < list.length; i++) {
      const length = list[i] - list[i - 1] - 1;
      if (length > 0) gaps.push({ length, from: list[i - 1] + 1, to: list[i] - 1 });
    }
    return gaps.sort((a, b) => b.length - a.length).slice(0, count);
  }

  function sessions(streams) {
    const result = [];
    let current = null;
    for (const s of streams) {
      const start = s.t - s.ms;
      if (!current || start - current.to > SESSION_GAP_MS) {
        current = { from: start, to: s.t, ms: 0, count: 0 };
        result.push(current);
      }
      current.to = Math.max(current.to, s.t);
      current.ms += s.ms;
      current.count++;
    }
    return result;
  }

  function firstSeen(streams, type) {
    const first = new Map();
    for (const s of streams) {
      if (!s.play) continue;
      const key = keyOf(s, type);
      if (key !== null && !first.has(key)) first.set(key, s);
    }
    return first;
  }

  function newOver(streams, type, first, period) {
    const slotsByKey = new Map(period.keys.map(key => [key, { key, found: new Set(), firstPlayMs: 0, ms: 0 }]));
    for (const s of streams) {
      const key = keyOf(s, type);
      if (key === null) continue;
      const slot = slotsByKey.get(period.keyFor(s));
      slot.ms += s.ms;
      const firstPlay = first.get(key);
      if (!firstPlay || period.keyFor(firstPlay) !== period.keyFor(s)) continue;
      slot.firstPlayMs += s.ms;
      if (s.play) slot.found.add(key);
    }
    return [...slotsByKey.values()].map(({ key, found, firstPlayMs, ms }) => ({ key, fresh: found.size, firstPlayMs, ms }));
  }

  // The most plays of one track on a single day, best day per track.
  function dayRepeats(streams, count) {
    const days = new Map();
    for (const s of streams) {
      const key = keyOf(s, 'track');
      if (key === null || !s.play) continue;
      const id = s.day + SEP + key;
      let entry = days.get(id);
      if (!entry) days.set(id, (entry = { key, name: s.name, sub: s.artist, day: s.day, plays: 0 }));
      entry.plays++;
    }
    return bestPerKey([...days.values()], e => e.plays, count);
  }

  // The most plays of one track back to back.
  function runs(streams, count) {
    const all = [];
    let run = null;
    for (const s of streams) {
      const key = keyOf(s, 'track');
      if (!run || run.key !== key) {
        run = { key, name: s.name, sub: s.artist, day: s.day, length: 0 };
        if (key !== null) all.push(run);
      }
      if (s.play) run.length++;
    }
    return bestPerKey(all.filter(r => r.length > 1), r => r.length, count);
  }

  function bestPerKey(entries, score, count) {
    const seen = new Set();
    return entries
      .sort((a, b) => score(b) - score(a) || a.day - b.day)
      .filter(e => !seen.has(e.key) && seen.add(e.key))
      .slice(0, count);
  }

  function dropped(rows, lastDay, { minPlays, days }) {
    return rows
      .filter(r => r.plays >= minPlays && lastDay - dayOf(r.last) > days)
      .sort((a, b) => b.plays - a.plays);
  }

  function concentration(rows) {
    const values = rows.map(r => r.ms).sort((a, b) => b - a);
    const total = sum(values, v => v);
    if (!total) return { top10Share: null, halfCount: 0 };
    let running = 0;
    let halfCount = 0;
    while (running < total / 2) running += values[halfCount++];
    return { top10Share: sum(values.slice(0, 10), v => v) / total, halfCount };
  }

  function topPerYear(streams, type) {
    return byYear(streams)
      .map(({ key }) => ({ year: Number(key), row: rank(streams.filter(s => s.year === Number(key)), type, null)[0] }))
      .filter(entry => entry.row);
  }

  function tally(streams, keyFor) {
    const groups = new Map();
    for (const s of streams) {
      const key = keyFor(s);
      let group = groups.get(key);
      if (!group) groups.set(key, (group = { key, streams: 0, ms: 0 }));
      group.streams++;
      group.ms += s.ms;
    }
    return [...groups.values()].sort((a, b) => b.streams - a.streams);
  }

  const LENGTHS = [
    ['Under 10 s', 10], ['10–30 s', 30], ['30 s – 1 min', 60], ['1–2 min', 120], ['2–3 min', 180],
    ['3–4 min', 240], ['4–5 min', 300], ['5–10 min', 600], ['10 min or more', Infinity],
  ];

  function lengthBuckets(streams) {
    const buckets = LENGTHS.map(([key]) => ({ key, count: 0 }));
    for (const s of streams) buckets[LENGTHS.findIndex(([, limit]) => s.ms < limit * 1000)].count++;
    return buckets;
  }

  function rateOver(streams, period, test, eligible) {
    const slotsByKey = new Map(period.keys.map(key => [key, { base: 0, hits: 0 }]));
    for (const s of streams) {
      if (!eligible(s)) continue;
      const slot = slotsByKey.get(period.keyFor(s));
      slot.base++;
      if (test(s)) slot.hits++;
    }
    return [...slotsByKey].map(([key, slot]) => ({ key, rate: slot.base ? slot.hits / slot.base : null }));
  }

  LH.stats = {
    filter, periodRange, monthsIn, daysIn, periods, over, keyOf, totals, rank, skipRate, byMonth, byYear, byHour, byWeekday, byCalendarMonth, weekHour, byDay,
    streaks, silences, sessions, firstSeen, newOver, dayRepeats, runs, dropped, concentration, topPerYear,
    tally, lengthBuckets, rateOver,
  };
  if (typeof module !== 'undefined') module.exports = LH.stats;
})(globalThis);

// Tracks, artists and albums, and the detail page for each.
(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const { esc, number, duration, percent, date, dateTime, plural } = LH.fmt;
  const stats = LH.stats;
  const ui = LH.ui;
  const charts = LH.charts;
  const dayOf = t => LH.data.dayOf(t);

  const RATE_MIN = 5;
  const rate = row => (row.skipBase ? row.skips / row.skipBase : null);

  const SORTS = {
    name: r => r.name.toLowerCase(),
    ms: r => r.ms,
    plays: r => r.plays,
    streams: r => r.streams,
    tracks: r => r.trackCount,
    skips: r => (r.skipBase >= RATE_MIN ? rate(r) : null),
    first: r => r.first,
    last: r => r.last,
  };

  // Entries with no value for the sorted column stay at the bottom either way.
  function sortRows(rows, key, dir) {
    const value = SORTS[key] || SORTS.ms;
    const sign = dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const x = value(a);
      const y = value(b);
      if (x === null || y === null) return (x === null) - (y === null);
      return x < y ? -sign : x > y ? sign : b.ms - a.ms;
    });
  }

  // The columns of a ranking table. The list pages and the album page share them.
  const columns = (type, position) => [
    { label: '#', num: true, cell: (r, i) => number(position(r, i)) },
    { label: type === 'track' ? 'Title' : type === 'artist' ? 'Artist' : 'Album', sort: 'name', cell: r => ui.title(type, r) },
    { label: 'Listening time', num: true, sort: 'ms', cell: r => esc(duration(r.ms)) },
    { label: 'Plays', num: true, sort: 'plays', cell: r => number(r.plays) },
    { label: 'Streams', num: true, sort: 'streams', cell: r => number(r.streams) },
    ...(type === 'track' ? [] : [{ label: 'Tracks', num: true, sort: 'tracks', cell: r => number(r.trackCount) }]),
    { label: `Skip rate (${RATE_MIN}+ streams to sort)`, num: true, sort: 'skips', cell: r => esc(percent(rate(r))) },
    { label: 'First played', num: true, sort: 'first', cell: r => esc(date(dayOf(r.first))) },
    { label: 'Last played', num: true, sort: 'last', cell: r => esc(date(dayOf(r.last))) },
  ];

  function trackCounts(streams, type) {
    const sets = new Map();
    for (const s of streams) {
      if (!s.play || s.kind !== 'track') continue;
      const key = stats.keyOf(s, type);
      if (!sets.has(key)) sets.set(key, new Set());
      sets.get(key).add(stats.keyOf(s, 'track'));
    }
    return sets;
  }

  function list(type, label) {
    return {
      render({ streams, skipSince, state }) {
        let rows = stats.rank(streams, type, skipSince).filter(r => r.plays);
        if (!rows.length) return ui.header(label) + ui.empty;

        let intro = '';
        if (type !== 'track') {
          const counts = trackCounts(streams, type);
          rows.forEach(r => (r.trackCount = counts.get(r.key)?.size || 0));
        }
        if (type === 'artist') {
          const c = stats.concentration(rows);
          intro = ui.tiles([
            ['Artists', number(rows.length)],
            ['Top 10 artists', percent(c.top10Share, '—'), 'of listening time'],
            ['Half of listening time', plural(c.halfCount, 'artist')],
          ]);
        }

        const sort = state.sort || 'ms';
        const dir = state.dir || 'desc';
        const sorted = sortRows(rows, sort, dir);
        // Ranks come from the whole list, so a search does not renumber them.
        const ranks = new Map(sorted.map((r, i) => [r.key, i + 1]));
        const query = (state.q || '').trim().toLowerCase();
        const found = query ? sorted.filter(r => `${r.name}\n${r.sub}`.toLowerCase().includes(query)) : sorted;
        const page = ui.paginate(found, state, 50);

        const body = found.length
          ? ui.table(columns(type, r => ranks.get(r.key)), page.rows, { sort, dir }) + page.pager
          : '<p class="empty">No matches.</p>';

        return ui.header(label, ui.search(state.q, `Search ${label.toLowerCase()}`))
          + intro
          + ui.section(plural(found.length, type), body);
      },
    };
  }

  function detail(type, label) {
    return {
      render({ all, streams, skipSince, param, range, state }) {
        const [first, second] = String(param ?? '').split('\u001f');
        const mine = streams.filter(s => stats.keyOf(s, type) === param);
        const name = first || '';
        const artist = type === 'artist' ? name : second || '';
        const latest = all.findLast(s => stats.keyOf(s, type) === param);
        const open = ui.openButton(type, { name, sub: artist, uri: latest?.uri });
        const head = `<header class="hero">${ui.cover(name, type === 'artist')}<div><span class="label">${label}</span>
          <h1>${esc(name)}</h1>${type === 'artist' ? '' : `<p>${ui.link('artist', artist, artist)}</p>`}${open}</div></header>`;
        if (!mine.length) return head + ui.empty;

        // Entries that never reached a play are not ranked, except the one being shown.
        const rows = stats.rank(streams, type, skipSince).filter(r => r.plays || r.key === param);
        const position = rows.findIndex(r => r.key === param);
        const row = rows[position];
        const everFirst = all.find(s => s.play && stats.keyOf(s, type) === param);
        const finished = mine.filter(s => s.end === 'trackdone').length / mine.length;
        const best = [...stats.byDay(mine)].sort((a, b) => b[1].plays - a[1].plays || b[1].ms - a[1].ms)[0];

        const period = stats.periods(mine, range);

        let html = head
          + ui.tiles([
            ['Listening time', duration(row.ms)],
            ['Plays', number(row.plays), `${plural(row.streams, 'stream')} in total`],
            ['Rank by listening time', `#${number(position + 1)}`, `of ${plural(rows.length, type)}`],
            ['Skip rate', percent(rate(row))],
            ['Finished', percent(finished, '—'), 'played to the end'],
            ['Best day', plural(best[1].plays, 'play'), date(best[0])],
            ['First ever played', everFirst ? date(everFirst.day) : '—'],
            ['Last played', date(dayOf(row.last))],
          ])
          + ui.section(`Listening time by ${period.unit}`, charts.timeline(stats.over(mine, period), period, p => p.ms, { value: 'Listening time', format: duration }))
          + ui.section('Listening time by hour of day', charts.columns(
            stats.byHour(mine).map((h, i) => ({ label: `${i}:00`, value: h.ms, tick: i % 3 ? null : String(i) })),
            { format: duration, head: ['Hour', 'Listening time'] },
          ));

        if (type === 'artist') {
          html += `<div class="grid2">
            ${ui.section('Top tracks', ui.ranking(stats.rank(mine, 'track', skipSince), 'track', state, 'tracks'))}
            ${ui.section('Albums', ui.ranking(stats.rank(mine, 'album', skipSince), 'album', state, 'albums'))}
          </div>`;
        }
        if (type === 'album') {
          const sort = state.sort || 'ms';
          const dir = state.dir || 'desc';
          const tracks = sortRows(stats.rank(mine, 'track', skipSince), sort, dir);
          html += ui.section('Tracks', ui.table(columns('track', (r, i) => i + 1), tracks, { sort, dir }));
        }
        if (type === 'track') {
          html += ui.section('Latest streams', ui.table([
            { label: 'Date and time', cell: s => esc(dateTime(s.t)) },
            { label: 'Listened', num: true, cell: s => esc(duration(s.ms)) },
            { label: 'Album', cell: s => ui.link('album', stats.keyOf(s, 'album'), s.album) },
            { label: 'Device', cell: s => esc(s.os) },
          ], mine.slice(-20).reverse()));
        }
        return html;
      },
    };
  }

  pages.tracks = list('track', 'Tracks');
  pages.artists = list('artist', 'Artists');
  pages.albums = list('album', 'Albums');
  pages.track = detail('track', 'Track');
  pages.artist = detail('artist', 'Artist');
  pages.album = detail('album', 'Album');
})(globalThis);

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
    skips: r => skipValue(r),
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

  const atLeast = limit => value => value >= limit;
  const under = limit => value => value < limit;
  const minimums = (unit, steps) => steps.map(n => [String(n), `${number(n)}+ ${unit}`, atLeast(n)]);
  const skipValue = r => (r.skipBase >= RATE_MIN ? rate(r) : null);

  // The value each filter looks at and its choices. A row with no value matches none of them.
  const FILTERS = {
    'f-ms': { label: 'listening time', value: r => r.ms / 60000, options: minimums('min', [10, 60, 300, 1000]) },
    'f-plays': { label: 'plays', value: r => r.plays, options: minimums('plays', [5, 10, 50, 100]) },
    'f-streams': { label: 'streams', value: r => r.streams, options: minimums('streams', [5, 10, 50, 100]) },
    'f-tracks': { label: 'tracks', value: r => r.trackCount, options: minimums('tracks', [2, 5, 10, 20]) },
    'f-skips': {
      label: 'skip rate',
      value: skipValue,
      options: [
        ['under10', 'Skip rate under 10%', under(0.1)],
        ['under25', 'Skip rate under 25%', under(0.25)],
        ['over25', 'Skip rate 25% or more', atLeast(0.25)],
        ['over50', 'Skip rate 50% or more', atLeast(0.5)],
      ],
    },
  };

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
        // A track is a single track, so it has no track count to filter by.
        const filters = Object.entries(FILTERS).filter(([key]) => type !== 'track' || key !== 'f-tracks');
        const tests = filters.flatMap(([key, { value, options }]) => {
          const chosen = options.find(([option]) => option === state[key]);
          return chosen ? [r => value(r) !== null && chosen[2](value(r))] : [];
        });
        const found = sorted.filter(r =>
          `${r.name}\n${r.sub}`.toLowerCase().includes(query) && tests.every(test => test(r)));
        const page = ui.paginate(found, state, 50);

        const columns = [
          { label: '#', num: true, cell: r => number(ranks.get(r.key)) },
          { label: type === 'track' ? 'Title' : type === 'artist' ? 'Artist' : 'Album', sort: 'name', cell: r => ui.title(type, r) },
          { label: 'Listening time', num: true, sort: 'ms', cell: r => esc(duration(r.ms)) },
          { label: 'Plays', num: true, sort: 'plays', cell: r => number(r.plays) },
          { label: 'Streams', num: true, sort: 'streams', cell: r => number(r.streams) },
          ...(type === 'track' ? [] : [{ label: 'Tracks', num: true, sort: 'tracks', cell: r => number(r.trackCount) }]),
          { label: `Skip rate (${RATE_MIN}+ streams to sort)`, num: true, sort: 'skips', cell: r => esc(percent(rate(r))) },
          { label: 'First played', num: true, sort: 'first', cell: r => esc(date(dayOf(r.first))) },
          { label: 'Last played', num: true, sort: 'last', cell: r => esc(date(dayOf(r.last))) },
        ];

        const body = found.length
          ? ui.table(columns, page.rows, { sort, dir }) + page.pager
          : '<p class="empty">No matches.</p>';

        const controls = ui.search(state.q, `Search ${label.toLowerCase()}`)
          + filters.map(([key, f]) =>
            ui.choice(key, [['', `Any ${f.label}`], ...f.options], state[key] || '', `Filter by ${f.label}`)).join('');

        return ui.header(label, `<div class="controls">${controls}</div>`)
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
          html += ui.section('Tracks', ui.rankList(stats.rank(mine, 'track', skipSince), 'track', r => `${plural(r.plays, 'play')} · ${duration(r.ms)}`));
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

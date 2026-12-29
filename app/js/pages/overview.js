(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const { esc, number, duration, date, dateTime, plural } = LH.fmt;
  const stats = LH.stats;
  const ui = LH.ui;
  const charts = LH.charts;

  pages.overview = {
    render({ streams, skipSince, range, state }) {
      if (!streams.length) return ui.header('Overview') + ui.empty;
      const t = stats.totals(streams);
      const period = stats.periods(streams, range);
      const years = stats.byYear(streams);

      const top = (type, label, route) => {
        const rows = stats.rank(streams, type, skipSince).filter(r => r.plays);
        return ui.section(label, ui.ranking(rows, type, state, route), `<a class="more" href="#/${route}">Show all</a>`);
      };

      const artists = new Map(stats.topPerYear(streams, 'artist').map(y => [y.year, y.row]));
      const tracks = new Map(stats.topPerYear(streams, 'track').map(y => [y.year, y.row]));
      const cell = (type, row) => (row ? ui.title(type, row) : '—');
      const perYear = ui.table([
        { label: 'Year', cell: y => esc(y.key) },
        { label: 'Listening time', num: true, cell: y => esc(duration(y.ms)) },
        { label: 'Plays', num: true, cell: y => number(y.plays) },
        { label: 'Top artist', cell: y => cell('artist', artists.get(Number(y.key))) },
        { label: 'Top track', cell: y => cell('track', tracks.get(Number(y.key))) },
      ], [...years].reverse());

      return ui.header('Overview')
        + ui.tiles([
          ['Listening time', duration(t.ms), `${(t.ms / 86400000).toFixed(1)} days`],
          ['Plays', number(t.plays), `${plural(t.streams, 'stream')} in total`],
          ['Tracks', number(t.tracks)],
          ['Artists', number(t.artists)],
          ['Albums', number(t.albums)],
          ['Days listened', number(t.days), t.days ? `${duration(t.ms / t.days)} per day` : ''],
          ['First stream', date(LH.data.dayOf(t.first)), dateTime(t.first).split(', ')[1]],
          ['Latest stream', dateTime(t.last).split(', ')[0], dateTime(t.last).split(', ')[1]],
        ])
        + ui.section(`Listening time by ${period.unit}`, charts.timeline(stats.over(streams, period), period, p => p.ms, { value: 'Listening time', format: duration }))
        + (years.length > 1 ? ui.section('Listening time by year', charts.columns(
          years.map(y => ({ label: y.key, value: y.ms, tick: y.key })),
          { format: duration, head: ['Year', 'Listening time'] },
        )) : '')
        + `<div class="grid3">${top('track', 'Top tracks', 'tracks')}${top('artist', 'Top artists', 'artists')}${top('album', 'Top albums', 'albums')}</div>`
        + (years.length > 1 ? ui.section('Year by year', perYear) : '');
    },
  };
})(globalThis);

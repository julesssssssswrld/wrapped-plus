// Podcasts and videos.
(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const { esc, number, duration, date } = LH.fmt;
  const stats = LH.stats;
  const ui = LH.ui;
  const charts = LH.charts;

  function timeSection(title, streams, range) {
    const period = stats.periods(streams, range);
    const chart = charts.timeline(stats.over(streams, period), period, p => p.ms, { value: 'Listening time', format: duration });
    return ui.section(`${title} by ${period.unit}`, chart);
  }

  const columns = label => [
    { label: '#', num: true, cell: (r, i) => number(i + 1) },
    { label, cell: r => ui.title(label === 'Show' ? 'show' : 'episode', r) },
    { label: 'Time', num: true, cell: r => esc(duration(r.ms)) },
    { label: 'Plays', num: true, cell: r => number(r.plays) },
    { label: 'Streams', num: true, cell: r => number(r.streams) },
    { label: 'Last played', num: true, cell: r => esc(date(LH.data.dayOf(r.last))) },
  ];

  const played = (streams, type) => stats.rank(streams, type, null).filter(r => r.plays);

  // Videos are either songs or episodes, so both keys are ranked together.
  function videos(streams) {
    return [...stats.rank(streams, 'track', null), ...stats.rank(streams, 'episode', null)].sort((a, b) => b.ms - a.ms);
  }

  pages.media = {
    render({ streams, state, range }) {
      if (!streams.length) return ui.header('Podcasts & Videos') + ui.empty;
      const podcasts = streams.filter(s => s.kind === 'episode');
      const video = streams.filter(s => s.media === 'video');
      const p = stats.totals(podcasts);
      const v = stats.totals(video);

      let html = ui.header('Podcasts & Videos') + '<h2 class="group">Podcasts</h2>';
      if (podcasts.length) {
        const shows = played(podcasts, 'show');
        const allEpisodes = played(podcasts, 'episode');
        const episodes = ui.paginate(allEpisodes, state, 25);
        html += ui.tiles([
          ['Listening time', duration(p.ms)],
          ['Plays', number(p.plays)],
          ['Shows', number(shows.length)],
          ['Episodes', number(allEpisodes.length)],
        ])
          + timeSection('Listening time', podcasts, range)
          + ui.section('Shows', ui.table(columns('Show'), shows))
          + ui.section('Episodes', ui.table(columns('Episode'), episodes.rows, { offset: episodes.start }) + episodes.pager);
      } else {
        html += ui.empty;
      }

      html += '<h2 class="group">Videos</h2>';
      if (video.length) {
        const top = ui.limit(videos(video), state, 'videos');
        html += ui.tiles([
          ['Watch time', duration(v.ms)],
          ['Plays', number(v.plays)],
          ['Streams', number(v.streams)],
        ])
          + timeSection('Watch time', video, range)
          + ui.section('Top videos', ui.table(columns('Title'), top.rows) + top.more);
      } else {
        html += ui.empty;
      }
      return html;
    },
  };
})(globalThis);

(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const { esc, number, percent, date, plural } = LH.fmt;
  const stats = LH.stats;
  const ui = LH.ui;
  const charts = LH.charts;
  const dayOf = t => LH.data.dayOf(t);

  const DROPPED = { minPlays: 20, days: 180 };

  pages.discovery = {
    render({ all, streams, skipSince, range, state }) {
      if (!streams.length) return ui.header('Discovery') + ui.empty;

      const period = stats.periods(streams, range);
      const { unit } = period;
      const newArtists = stats.newOver(streams, 'artist', stats.firstSeen(all, 'artist'), period);
      const newTracks = stats.newOver(streams, 'track', stats.firstSeen(all, 'track'), period);
      const sum = list => list.reduce((total, m) => total + m.fresh, 0);
      const artists = stats.rank(streams, 'artist', skipSince);
      const tracks = stats.rank(streams, 'track', skipSince);
      const once = rows => rows.filter(r => r.plays === 1).length;
      const lastDay = streams[streams.length - 1].day;

      const count = { value: 'First plays', format: number };
      const dropped = (rows, type, label) => {
        const list = stats.dropped(rows, lastDay, DROPPED);
        const body = list.length
          ? ui.ranking(list, type, state, label.toLowerCase(), r => `${plural(r.plays, 'play')}, last ${date(dayOf(r.last))}`)
          : '<p class="empty">None.</p>';
        return ui.section(`${label} with ${DROPPED.minPlays}+ plays, not played for ${DROPPED.days} days`, body);
      };
      const repeats = (list, name, value) => (list.length
        ? ui.ranking(list, 'track', state, name, value)
        : '<p class="empty">None.</p>');

      return ui.header('Discovery')
        + ui.tiles([
          ['New artists', number(sum(newArtists)), 'first played in this range'],
          ['New tracks', number(sum(newTracks)), 'first played in this range'],
          ['Artists played once', number(once(artists))],
          ['Tracks played once', number(once(tracks))],
        ])
        + ui.section(`New artists by ${unit}`, charts.timeline(newArtists, period, p => p.fresh, count))
        + ui.section(`New tracks by ${unit}`, charts.timeline(newTracks, period, p => p.fresh, count))
        + ui.section(`Listening time on artists first heard that ${unit}`, charts.timeline(
          newArtists, period, p => (p.ms ? p.firstPlayMs / p.ms : null),
          { value: 'Share', format: v => percent(v), none: 'No listening' },
        ))
        + `<div class="grid2">
          ${ui.section('Most plays of a track in one day', repeats(stats.dayRepeats(streams, Infinity), 'day', r => `${plural(r.plays, 'play')}, ${date(r.day)}`))}
          ${ui.section('Most plays of a track in a row', repeats(stats.runs(streams, Infinity), 'row', r => `${plural(r.length, 'play')}, ${date(r.day)}`))}
        </div>`
        + `<div class="grid2">${dropped(tracks, 'track', 'Tracks')}${dropped(artists, 'artist', 'Artists')}</div>`;
    },
  };
})(globalThis);

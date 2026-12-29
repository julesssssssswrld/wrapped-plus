(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const { esc, number, duration, date, dateTime, plural, MONTHS, WEEKDAYS } = LH.fmt;
  const stats = LH.stats;
  const ui = LH.ui;
  const charts = LH.charts;

  const span = streak => (streak.length ? `${date(streak.from)} – ${date(streak.to)}` : '');
  const byTime = (slots, label, tick, pick) =>
    charts.columns(slots.map((s, i) => ({ label: label(i), value: s.ms, tick: tick(i) })), { format: duration, head: ['', 'Listening time'], pick });

  pages.habits = {
    render({ streams, skipSince, state }) {
      if (!streams.length) return ui.header('Habits') + ui.empty;
      const days = stats.byDay(streams);
      const listened = [...days].filter(([, d]) => d.plays).map(([day]) => day);
      const streak = stats.streaks(listened);
      const sessions = stats.sessions(streams);
      const longest = [...sessions].sort((a, b) => b.ms - a.ms);
      const average = sessions.reduce((sum, s) => sum + s.ms, 0) / sessions.length;

      const years = stats.byYear(streams).filter(y => y.ms).map(y => Number(y.key)).reverse();
      const year = years.includes(Number(state.year)) ? Number(state.year) : years[0];

      const hours = stats.byHour(streams);
      const busiest = hours.reduce((best, h, i) => (h.ms > hours[best].ms ? i : best), 0);
      const hour = state.hour === undefined ? busiest : Number(state.hour);
      const atHour = stats.rank(streams.filter(s => s.hour === hour), 'track', skipSince).filter(r => r.plays);

      const ranked = [...days].sort((a, b) => b[1].ms - a[1].ms).map(([day, value]) => ({ day, ...value }));
      const biggest = ui.limit(ranked, state, 'days');
      const marathons = ui.limit(longest, state, 'sessions');
      const silences = ui.limit(stats.silences(listened, Infinity), state, 'silences');
      const topArtist = day => stats.rank(streams.filter(s => s.day === day), 'artist', null)[0];

      return ui.header('Habits')
        + ui.tiles([
          ['Longest streak', plural(streak.longest.length, 'day'), span(streak.longest)],
          ['Latest streak', plural(streak.latest.length, 'day'), span(streak.latest)],
          ['Days listened', number(listened.length)],
          ['Sessions', number(sessions.length), 'split after 30 minutes of quiet'],
          ['Average session', duration(average)],
          ['Longest session', duration(longest[0].ms), dateTime(longest[0].from)],
        ])
        + ui.section('Hour of day',
          byTime(hours, i => `${i}:00`, i => (i % 3 ? null : String(i)), { key: 'hour', current: hour })
          + '<h3>Top tracks</h3>'
          + (atHour.length ? ui.ranking(atHour, 'track', state, 'hour') : ui.empty),
          ui.choice('hour', hours.map((h, i) => [i, `${i}:00`]), hour))
        + `<div class="grid2">
          ${ui.section('Day of week', byTime(stats.byWeekday(streams), i => WEEKDAYS[i], i => WEEKDAYS[i]))}
          ${ui.section('Month of year', byTime(stats.byCalendarMonth(streams), i => MONTHS[i], i => MONTHS[i]))}
        </div>`
        + ui.section('Day and hour', charts.weekHour(stats.weekHour(streams)))
        + ui.section('Calendar', year ? charts.calendar(year, days) : ui.empty, ui.choice('year', years.map(y => [y, y]), year))
        + `<div class="grid2">
          ${ui.section('Biggest days', ui.table([
            { label: 'Date', cell: d => esc(date(d.day)) },
            { label: 'Listening time', num: true, cell: d => esc(duration(d.ms)) },
            { label: 'Plays', num: true, cell: d => number(d.plays) },
            { label: 'Top artist', cell: d => { const a = topArtist(d.day); return a ? ui.link('artist', a.key, a.name) : '—'; } },
          ], biggest.rows) + biggest.more)}
          ${ui.section('Longest sessions', ui.table([
            { label: 'Started', cell: s => esc(dateTime(s.from)) },
            { label: 'Ended', cell: s => esc(dateTime(s.to)) },
            { label: 'Listening time', num: true, cell: s => esc(duration(s.ms)) },
            { label: 'Streams', num: true, cell: s => number(s.count) },
          ], marathons.rows) + marathons.more)}
        </div>`
        + ui.section('Longest silences', ui.table([
          { label: 'From', cell: g => esc(date(g.from)) },
          { label: 'To', cell: g => esc(date(g.to)) },
          { label: 'Days without listening', num: true, cell: g => number(g.length) },
        ], silences.rows) + silences.more);
    },
  };
})(globalThis);

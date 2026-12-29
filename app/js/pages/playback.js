(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const { esc, number, duration, percent, plural, date } = LH.fmt;
  const stats = LH.stats;
  const ui = LH.ui;
  const charts = LH.charts;

  const LENGTH_TICKS = ['<10s', '10–30s', '30s–1m', '1–2m', '2–3m', '3–4m', '4–5m', '5–10m', '10m+'];

  const share = (streams, test) => (streams.length ? streams.filter(test).length / streams.length : null);
  const average = streams => (streams.length ? streams.reduce((sum, s) => sum + s.ms, 0) / streams.length : null);

  function reasons(streams, field) {
    return charts.bars(stats.tally(streams, s => s[field]).map(r => ({
      label: LH.fmt.reason(field, r.key),
      value: r.streams,
      text: `${number(r.streams)} (${percent(r.streams / streams.length)})`,
    })));
  }

  const rateChart = (streams, period, test, eligible = () => true) => charts.timeline(
    stats.rateOver(streams, period, test, eligible), period, p => p.rate, { value: 'Share of streams', format: v => percent(v) },
  );

  function mostSkipped(streams, skipSince, type, minStreams, state) {
    const rows = stats.rank(streams, type, skipSince)
      .filter(r => r.skipBase >= minStreams && r.skips)
      .sort((a, b) => b.skips / b.skipBase - a.skips / a.skipBase || b.skips - a.skips);
    return rows.length
      ? ui.ranking(rows, type, state, type, r => `${percent(r.skips / r.skipBase)} of ${plural(r.skipBase, 'stream')}`)
      : '<p class="empty">None.</p>';
  }

  pages.playback = {
    render({ streams, skipSince, range, state }) {
      if (!streams.length) return ui.header('Playback') + ui.empty;
      const eligible = s => skipSince !== null && s.t >= skipSince;
      const recorded = streams.filter(eligible);
      const skipped = recorded.filter(s => s.skipped);
      const skipNote = skipSince === null ? '' : `recorded from ${date(LH.data.dayOf(skipSince))}`;
      const beforeSkip = average(skipped);
      const period = stats.periods(streams, range);
      const by = `by ${period.unit}`;

      return ui.header('Playback')
        + ui.tiles([
          ['Skip rate', percent(stats.skipRate(streams, skipSince)), skipNote],
          ['Skipped streams', recorded.length ? number(skipped.length) : 'Not recorded'],
          ['Average listen before a skip', beforeSkip === null ? '—' : duration(beforeSkip)],
          ['Average listen', duration(average(streams))],
          ['Finished', percent(share(streams, s => s.end === 'trackdone')), 'played to the end'],
          ['Shuffle', percent(share(streams, s => s.shuffle)), 'of streams'],
          ['Offline', percent(share(streams, s => s.offline)), 'of streams'],
          ['Private session', percent(share(streams, s => s.incognito)), 'of streams'],
        ])
        + ui.section(`Skip rate ${by}`, rateChart(streams, period, s => s.skipped, eligible))
        + `<div class="grid2">
          ${ui.section(`Shuffle ${by}`, rateChart(streams, period, s => s.shuffle))}
          ${ui.section(`Offline ${by}`, rateChart(streams, period, s => s.offline))}
          ${ui.section(`Private session ${by}`, rateChart(streams, period, s => s.incognito))}
          ${ui.section('Length of each stream', charts.columns(
            stats.lengthBuckets(streams).map((b, i) => ({ label: b.key, value: b.count, tick: LENGTH_TICKS[i] })),
            { format: number, head: ['Length', 'Streams'] },
          ))}
        </div>`
        + `<div class="grid2">
          ${ui.section('How streams started', reasons(streams, 'start'))}
          ${ui.section('How streams ended', reasons(streams, 'end'))}
        </div>`
        + `<div class="grid2">
          ${ui.section('Most skipped tracks (10+ streams)', mostSkipped(streams, skipSince, 'track', 10, state))}
          ${ui.section('Most skipped artists (30+ streams)', mostSkipped(streams, skipSince, 'artist', 30, state))}
        </div>`;
    },
  };
})(globalThis);

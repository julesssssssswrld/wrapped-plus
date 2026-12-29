(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const { esc, number, duration, percent, date } = LH.fmt;
  const stats = LH.stats;
  const ui = LH.ui;
  const charts = LH.charts;

  const regions = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
  function country(code) {
    try {
      return /^[A-Z]{2}$/.test(code) && regions ? regions.of(code) : code;
    } catch {
      return code;
    }
  }

  const timeBars = (groups, total, label) => charts.bars([...groups].sort((a, b) => b.ms - a.ms).map(g => ({
    label: label(g.key),
    value: g.ms,
    text: `${duration(g.ms)} (${percent(total ? g.ms / total : null, '—')})`,
  })));

  function addresses(streams) {
    const rows = new Map();
    for (const s of streams) {
      let row = rows.get(s.ip);
      if (!row) rows.set(s.ip, (row = { ip: s.ip, countries: new Set(), streams: 0, first: s.day, last: s.day }));
      row.countries.add(s.country);
      row.streams++;
      row.last = s.day;
    }
    return [...rows.values()].sort((a, b) => b.streams - a.streams);
  }

  pages.devices = {
    render({ streams, state }) {
      if (!streams.length) return ui.header('Devices & Places') + ui.empty;
      const total = streams.reduce((sum, s) => sum + s.ms, 0);
      const systems = stats.tally(streams, s => s.os).sort((a, b) => b.ms - a.ms);
      const devices = stats.tally(streams, s => `${s.os} · ${s.device}`);
      const countries = stats.tally(streams, s => s.country);
      const ips = addresses(streams);

      const years = stats.byYear(streams).filter(y => y.ms).reverse().map(y => {
        const groups = stats.tally(streams.filter(s => s.year === Number(y.key)), s => s.os);
        return { year: y.key, total: y.ms, ms: new Map(groups.map(g => [g.key, g.ms])) };
      });

      let ipBody = '<button type="button" data-set="showIps" data-value="1">Show IP addresses</button>';
      if (state.showIps) {
        const page = ui.paginate(ips, state, 50);
        ipBody = '<button type="button" data-set="showIps" data-value="">Hide IP addresses</button>'
          + ui.table([
            { label: 'IP address', cell: r => esc(r.ip) },
            { label: 'Country', cell: r => esc([...r.countries].map(country).join(', ')) },
            { label: 'Streams', num: true, cell: r => number(r.streams) },
            { label: 'First seen', num: true, cell: r => esc(date(r.first)) },
            { label: 'Last seen', num: true, cell: r => esc(date(r.last)) },
          ], page.rows) + page.pager;
      }

      return ui.header('Devices & Places')
        + ui.tiles([
          ['Most used system', systems[0].key],
          ['Device models', number(new Set(streams.filter(s => s.device !== 'Model not recorded').map(s => s.device)).size)],
          ['Countries', number(countries.length)],
          ['IP addresses', number(ips.length)],
        ])
        + `<div class="grid2">
          ${ui.section('Systems', timeBars(systems, total, key => key))}
          ${ui.section('Device models', timeBars(devices, total, key => key))}
        </div>`
        + ui.section('Systems by year', ui.table([
          { label: 'Year', cell: y => esc(y.year) },
          ...systems.map(system => ({
            label: system.key,
            num: true,
            cell: y => esc(percent((y.ms.get(system.key) || 0) / y.total)),
          })),
        ], years))
        + ui.section('Countries', timeBars(countries, total, country))
        + ui.section('IP addresses', ipBody);
    },
  };
})(globalThis);

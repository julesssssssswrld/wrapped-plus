// Charts as HTML. Each has a table of the same values underneath.
(function (root) {
  const LH = root.LH || (root.LH = {});
  const { esc, date, duration, MONTHS, WEEKDAYS } = LH.fmt;

  function dataTable(head, rows) {
    return `<details class="chart-table"><summary>Table</summary><div class="scroll"><table>
      <thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div></details>`;
  }

  // items: {label, value, tick?}; a null value draws no bar.
  // With pick: {key, current}, each column is a button that sets that page state to its position.
  function columns(items, { format, head, none = 'Not recorded', pick }) {
    const max = items.reduce((m, i) => Math.max(m, i.value || 0), 0);
    const text = value => (value === null ? none : format(value));
    const bars = items.map((i, position) => {
      const height = max && i.value ? Math.max((i.value / max) * 100, 0.8) : 0;
      const tip = esc(`${i.label}: ${text(i.value)}`);
      const bar = `<i style="height:${height.toFixed(2)}%"></i>`;
      return pick
        ? `<button type="button" class="col" data-set="${pick.key}" data-value="${position}" data-tip="${tip}" aria-label="${tip}" aria-pressed="${position === pick.current}">${bar}</button>`
        : `<div class="col" data-tip="${tip}">${bar}</div>`;
    }).join('');
    const ticks = items.map(i => `<span>${i.tick ? `<b>${esc(i.tick)}</b>` : ''}</span>`).join('');
    return `<figure class="chart">
      <div class="plot">
        <div class="scale"><span>${max ? esc(format(max)) : ''}</span><span>${max ? esc(format(max / 2)) : ''}</span><span>0</span></div>
        <div class="cols">${bars}</div>
      </div>
      <div class="ticks">${ticks}</div>
      ${dataTable(head, items.map(i => [i.label, text(i.value)]))}
    </figure>`;
  }

  // Label and axis tick for one column of a chart over time.
  const UNITS = {
    month(key, count) {
      const [year, monthNumber] = key.split('-').map(Number);
      let tick = null;
      if (count <= 12) tick = MONTHS[monthNumber - 1];
      else if (monthNumber === 1) tick = String(year);
      return { label: LH.fmt.month(key), tick };
    },
    day(key, count) {
      const dayOfMonth = new Date(key * 86400000).getUTCDate();
      const tick = count <= 10 || dayOfMonth === 1 || dayOfMonth % 5 === 0 ? String(dayOfMonth) : null;
      return { label: date(key), tick };
    },
    hour(key) {
      const hour = key % 24;
      return { label: `${hour}:00`, tick: hour % 3 ? null : String(hour) };
    },
  };

  // points: one {key, ...} for each of the period's keys.
  function timeline(points, period, pick, { value, format, none }) {
    const items = points.map(point => ({ ...UNITS[period.unit](point.key, points.length), value: pick(point) }));
    const unit = period.unit[0].toUpperCase() + period.unit.slice(1);
    return columns(items, { format, none, head: [unit, value] });
  }

  // items: {label, sub?, value, text, href?}
  function bars(items) {
    const max = items.reduce((m, i) => Math.max(m, i.value), 0);
    return `<ul class="bars">${items.map(i => {
      const name = i.href ? `<a href="${esc(i.href)}">${esc(i.label)}</a>` : esc(i.label);
      return `<li>
        <div class="bar-head"><span>${name}${i.sub ? ` <small>${esc(i.sub)}</small>` : ''}</span><span>${esc(i.text)}</span></div>
        <div class="track"><i style="width:${max ? ((i.value / max) * 100).toFixed(2) : 0}%"></i></div>
      </li>`;
    }).join('')}</ul>`;
  }

  // Four equal-sized groups of the non-zero values give the shades 1 to 4.
  function levels(values) {
    const sorted = values.filter(v => v > 0).sort((a, b) => a - b);
    const cuts = [0.25, 0.5, 0.75].map(q => sorted[Math.floor(q * sorted.length)]);
    return value => (value > 0 ? 1 + cuts.filter(cut => value > cut).length : 0);
  }

  const legend = '<div class="legend">Less <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> More</div>';

  function weekHour(grid) {
    const level = levels(grid.flat());
    const rows = grid.map((hours, d) => `<span class="rowlabel">${WEEKDAYS[d]}</span>${hours.map((ms, h) =>
      `<i class="l${level(ms)}" data-tip="${WEEKDAYS[d]} ${h}:00: ${esc(duration(ms))}"></i>`).join('')}`).join('');
    const hourLabels = Array.from({ length: 24 }, (_, h) => `<span>${h % 3 ? '' : h}</span>`).join('');
    return `<figure class="chart">
      <div class="scroll"><div class="weekhour">${rows}<span></span>${hourLabels}</div></div>
      ${legend}
      ${dataTable(['Day', ...Array.from({ length: 24 }, (_, h) => `${h}:00`)], grid.map((hours, d) => [WEEKDAYS[d], ...hours.map(duration)]))}
    </figure>`;
  }

  // days: Map of day number to {ms, plays}.
  function calendar(year, days) {
    const first = Date.UTC(year, 0, 1) / 86400000;
    const count = Date.UTC(year + 1, 0, 1) / 86400000 - first;
    const offset = (new Date(first * 86400000).getUTCDay() + 6) % 7;
    const level = levels(Array.from({ length: count }, (_, i) => days.get(first + i)?.ms || 0));
    const cells = Array.from({ length: count }, (_, i) => {
      const ms = days.get(first + i)?.ms || 0;
      const start = i === 0 ? ` style="grid-row-start:${offset + 1}"` : '';
      return `<i class="l${level(ms)}"${start} data-tip="${esc(`${date(first + i)}: ${duration(ms)}`)}"></i>`;
    }).join('');
    const played = [...days].filter(([day]) => day >= first && day < first + count).sort((a, b) => a[0] - b[0]);
    return `<figure class="chart">
      <div class="scroll"><div class="calendar">${cells}</div></div>
      ${legend}
      ${dataTable(['Date', 'Listening time'], played.map(([day, v]) => [date(day), duration(v.ms)]))}
    </figure>`;
  }

  LH.charts = { columns, timeline, bars, weekHour, calendar };
  if (typeof module !== 'undefined') module.exports = LH.charts;
})(globalThis);

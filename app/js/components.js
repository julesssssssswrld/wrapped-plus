// Building blocks shared by the pages.
(function (root) {
  const LH = root.LH || (root.LH = {});
  const { esc, number, duration } = LH.fmt;

  const empty = '<p class="empty">No listening in this range.</p>';

  const header = (title, extra = '') => `<header class="page-head"><h1>${esc(title)}</h1>${extra}</header>`;

  const section = (title, body, extra = '') =>
    `<section class="card"><div class="card-head"><h2>${esc(title)}</h2>${extra}</div>${body}</section>`;

  const tiles = items => `<div class="tiles">${items.map(([label, value, note]) =>
    `<div class="tile"><span class="label">${esc(label)}</span><strong>${esc(value)}</strong>${note ? `<span class="note">${esc(note)}</span>` : ''}</div>`,
  ).join('')}</div>`;

  function hue(text) {
    let hash = 0;
    for (const c of text) hash = (hash * 31 + c.codePointAt(0)) % 360;
    return hash;
  }

  // A coloured initial in place of cover art.
  const cover = (name, round = false) =>
    `<span class="cover${round ? ' round' : ''}" style="background:hsl(${hue(name)} 45% 32%)" aria-hidden="true">${esc([...name.trim()][0]?.toUpperCase() || '?')}</span>`;

  const href = (type, key) => `#/${type}/${encodeURIComponent(key)}`;
  const link = (type, key, text) => `<a href="${esc(href(type, key))}">${esc(text)}</a>`;

  // Songs and episodes have their own address. The export has none for artists, albums
  // or shows, so those open a search instead.
  function spotifyTarget(type, { name, sub, uri }) {
    if (type === 'artist' || type === 'album' || type === 'show') {
      const query = type === 'album' ? `${name} ${sub}` : name;
      const tab = type === 'show' ? '' : `/${type}s`;
      return { url: `https://open.spotify.com/search/${encodeURIComponent(query)}${tab}`, search: true };
    }
    const match = /^spotify:(track|episode):([A-Za-z0-9]+)$/.exec(uri || '');
    return match ? { url: `https://open.spotify.com/${match[1]}/${match[2]}`, search: false } : null;
  }

  const external = url => `href="${esc(url)}" target="_blank" rel="noopener noreferrer"`;

  const ICONS = {
    play: '<path d="M8 5v14l11-7z"/>',
    search: '<path d="M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/>',
  };

  // A small icon that opens a row in Spotify.
  function openIcon(type, row) {
    const target = spotifyTarget(type, row);
    if (!target) return '';
    const label = esc(target.search ? `Search Spotify for ${row.name}` : `Open ${row.name} on Spotify`);
    return `<a class="open" ${external(target.url)} aria-label="${label}" title="${label}">`
      + `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[target.search ? 'search' : 'play']}</svg></a>`;
  }

  function openButton(type, row) {
    const target = spotifyTarget(type, row);
    if (!target) return '';
    return `<a class="button primary" ${external(target.url)}>${target.search ? 'Search on Spotify' : 'Open in Spotify'}</a>`;
  }

  // Name with an optional second line, linked when a detail page exists.
  function title(type, row, icon = true) {
    const linked = ['track', 'artist', 'album'].includes(type);
    const name = linked ? link(type, row.key, row.name) : esc(row.name);
    const sub = row.sub ? `<small>${type === 'track' || type === 'album' ? link('artist', row.sub, row.sub) : esc(row.sub)}</small>` : '';
    return `<div class="title">${cover(row.name, type === 'artist')}<div>${name}${sub}</div>${icon ? openIcon(type, row) : ''}</div>`;
  }

  const rankList = (rows, type, value = row => duration(row.ms)) =>
    `<ol class="ranks">${rows.map((row, i) =>
      `<li><span class="pos">${i + 1}</span>${title(type, row, false)}<span class="value">${esc(value(row))}</span>${openIcon(type, row)}</li>`,
    ).join('')}</ol>`;

  const STEP = 10;

  // The first rows of a ranking, with a button that reveals ten more.
  function limit(rows, state, name) {
    const key = `more-${name}`;
    const count = Number(state[key]) || STEP;
    const more = rows.length > count
      ? `<button type="button" class="more-rows" data-set="${key}" data-value="${count + STEP}">Show more</button>`
      : '';
    return { rows: rows.slice(0, count), more };
  }

  function ranking(rows, type, state, name, value) {
    const shown = limit(rows, state, name);
    return rankList(shown.rows, type, value) + shown.more;
  }

  function paginate(rows, state, size) {
    const pages = Math.max(1, Math.ceil(rows.length / size));
    const page = Math.min(Math.max(Number(state.page) || 1, 1), pages);
    const start = (page - 1) * size;
    const button = (label, target, disabled) =>
      `<button type="button" data-set="page" data-value="${target}"${disabled ? ' disabled' : ''}>${label}</button>`;
    const pager = pages > 1
      ? `<nav class="pager" aria-label="Pages">${button('First', 1, page === 1)}${button('Previous', page - 1, page === 1)}
          <span>Page ${number(page)} of ${number(pages)}</span>
          ${button('Next', page + 1, page === pages)}${button('Last', pages, page === pages)}</nav>`
      : '';
    return { rows: rows.slice(start, start + size), start, pager };
  }

  // columns: {label, cell(row, index) -> html, num?, sort?: key}
  function table(columns, rows, { sort, dir, offset = 0 } = {}) {
    const head = columns.map(c => {
      const cls = c.num ? ' class="num"' : '';
      if (!c.sort) return `<th${cls}>${esc(c.label)}</th>`;
      const active = c.sort === sort;
      const arrow = active ? (dir === 'asc' ? ' ▲' : ' ▼') : '';
      const state = active ? ` aria-sort="${dir === 'asc' ? 'ascending' : 'descending'}"` : '';
      return `<th${cls}${state}><button type="button" data-set="sort" data-value="${c.sort}">${esc(c.label)}${arrow}</button></th>`;
    }).join('');
    const body = rows.map((row, i) => `<tr data-row>${columns.map(c =>
      `<td${c.num ? ' class="num"' : ''}>${c.cell(row, offset + i)}</td>`).join('')}</tr>`).join('');
    return `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  const search = (value, label) =>
    `<input type="search" data-input="q" value="${esc(value || '')}" placeholder="${esc(label)}" aria-label="${esc(label)}">`;

  const choice = (key, options, current, label = key) =>
    `<select data-input="${key}" aria-label="${esc(label)}">${options.map(([value, label]) =>
      `<option value="${esc(value)}"${String(value) === String(current) ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select>`;

  LH.ui = { empty, header, section, tiles, cover, href, link, openIcon, openButton, title, rankList, limit, ranking, paginate, table, search, choice };
  if (typeof module !== 'undefined') module.exports = LH.ui;
})(globalThis);

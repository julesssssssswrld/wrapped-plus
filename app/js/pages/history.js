// Every stream, newest first.
(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const { esc, duration, dateTime, plural, reason } = LH.fmt;
  const stats = LH.stats;
  const ui = LH.ui;

  const TYPES = {
    all: ['All', () => true],
    track: ['Songs', s => s.kind === 'track'],
    episode: ['Episodes', s => s.kind === 'episode'],
    video: ['Video', s => s.media === 'video'],
  };

  const yes = value => (value ? 'Yes' : 'No');

  pages.history = {
    render({ streams, skipSince, state }) {
      if (!streams.length) return ui.header('History') + ui.empty;
      const type = TYPES[state.type] ? state.type : 'all';
      const query = (state.q || '').trim().toLowerCase();
      let found = streams.filter(TYPES[type][1]);
      if (query) found = found.filter(s => `${s.name}\n${s.artist}\n${s.album}`.toLowerCase().includes(query));
      if (state.order !== 'oldest') found = [...found].reverse();
      const page = ui.paginate(found, state, 100);

      const columns = [
        { label: 'Date and time', cell: s => esc(dateTime(s.t)) },
        {
          label: 'Title',
          cell: s => {
            if (s.name === null) return '—';
            const name = s.kind === 'track' ? ui.link('track', stats.keyOf(s, 'track'), s.name) : esc(s.name);
            return `<div class="title"><div>${name}</div>${ui.openIcon(s.kind, s)}</div>`;
          },
        },
        {
          label: 'Artist or show',
          cell: s => {
            if (s.artist === null) return '—';
            return s.kind === 'track' ? ui.link('artist', s.artist, s.artist) : esc(s.artist);
          },
        },
        { label: 'Listened', num: true, cell: s => esc(duration(s.ms)) },
        { label: 'System', cell: s => esc(s.os) },
        { label: 'Device', cell: s => (s.device === 'Model not recorded' ? '—' : esc(s.device)) },
        { label: 'Country', cell: s => esc(s.country) },
        { label: 'Started by', cell: s => esc(reason('start', s.start)) },
        { label: 'Ended by', cell: s => esc(reason('end', s.end)) },
        { label: 'Shuffle', cell: s => yes(s.shuffle) },
        { label: 'Skipped', cell: s => (skipSince !== null && s.t >= skipSince ? yes(s.skipped) : 'Not recorded') },
        { label: 'Offline', cell: s => yes(s.offline) },
        { label: 'Private', cell: s => yes(s.incognito) },
      ];

      const controls = ui.search(state.q, 'Search history')
        + ui.choice('type', Object.entries(TYPES).map(([key, [label]]) => [key, label]), type)
        + ui.choice('order', [['newest', 'Newest first'], ['oldest', 'Oldest first']], state.order || 'newest');

      const body = found.length ? `<div class="history">${ui.table(columns, page.rows)}</div>` + page.pager : '<p class="empty">No matches.</p>';
      return ui.header('History', `<div class="controls">${controls}</div>`) + ui.section(plural(found.length, 'stream'), body);
    },
  };
})(globalThis);

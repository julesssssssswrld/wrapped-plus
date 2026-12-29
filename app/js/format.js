// Turns values into text for the page.
(function (root) {
  const LH = root.LH || (root.LH = {});

  const DAY_MS = 86400000;
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  const esc = value => String(value).replace(/[&<>"']/g, c => ENTITIES[c]);
  const number = n => Math.round(n).toLocaleString('en-US');
  const plural = (n, word) => `${number(n)} ${word}${Math.round(n) === 1 ? '' : 's'}`;
  const pad = n => String(n).padStart(2, '0');

  // Minutes are the largest unit: whole minutes from an hour up, with seconds below that.
  function duration(ms) {
    const seconds = Math.round(ms / 1000);
    if (seconds >= 3600) return `${number(seconds / 60)} min`;
    if (seconds >= 60) return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
    return `${seconds} s`;
  }

  const percent = (ratio, none = 'Not recorded') => (ratio === null ? none : `${(ratio * 100).toFixed(1)}%`);

  function date(day) {
    if (day === null) return '—';
    const d = new Date(day * DAY_MS);
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }

  function dateTime(t) {
    if (t === null) return '—';
    const local = new Date(t);
    const day = Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / DAY_MS;
    return `${date(day)}, ${pad(local.getHours())}:${pad(local.getMinutes())}`;
  }

  const month = key => `${MONTHS[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;

  // Wording for the export's reason_start and reason_end codes.
  const REASONS = {
    fwdbtn: 'Next button', backbtn: 'Back button', clickrow: 'Picked from a list', playbtn: 'Play button',
    appload: 'App opened', remote: 'Remote control', trackerror: 'Track error', endplay: 'Playback stopped',
    logout: 'Logged out', 'unexpected-exit': 'App closed unexpectedly',
    'unexpected-exit-while-paused': 'App closed while paused', 'switched-to-audio': 'Switched to audio',
    'switched-to-video': 'Switched to video', unknown: 'Unknown',
  };

  function reason(field, code) {
    if (code === 'trackdone') return field === 'start' ? 'Previous track finished' : 'Track finished';
    return REASONS[code] || code;
  }

  LH.fmt = { MONTHS, WEEKDAYS, esc, number, plural, duration, percent, date, dateTime, month, reason };
  if (typeof module !== 'undefined') module.exports = LH.fmt;
})(globalThis);

# Wrapped+ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. Use `ui-ux-pro-max:ui-ux-pro-max` for UI work and `dataviz` before any chart code.

**Goal:** A Spotify-styled web app that shows every metric in one person's Spotify Extended Streaming History.

**Architecture:** Static page opened from disk. Classic scripts share one `LH` namespace (ES modules do not load over `file://`) and also export to Node for tests. Data and statistics are pure functions; pages are pure functions that return HTML strings; only `app.js` touches the DOM.

**Tech Stack:** HTML, CSS, JavaScript, inline SVG. No dependencies. Tests with `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-29-listening-history-app-design.md`

## Global Constraints

- No network requests and no external fonts, scripts or images.
- Opens by double-clicking `app/index.html`.
- A play is a stream of 30,000 ms or more. Listening time counts every stream.
- Times are in the computer's local time zone.
- Entries identical in every field are counted once.
- Skip rate counts only streams from the first recorded skip onwards; before that it reads "Not recorded".
- "New" and "first played" use the whole history, then the date filter.
- A session ends when more than 30 minutes pass before the next stream starts.
- IP addresses are hidden until shown.
- The folder is not a git repository, so there are no commit steps.

## Review Focus

- Chosen folder has no history files: the load screen says so and stays.
- A history file is not valid JSON: the error names the file; nothing half-loads.
- Date range with no streams: every page renders, with no `NaN`, `Infinity` or `undefined`.
- Track, artist or show names containing `<`, `&` or quotes: shown as text.
- Entries with no track or episode name: counted in time, left out of rankings.

## Files

| File | Responsibility |
|---|---|
| `app/index.html`, `app/styles.css` | Shell and theme |
| `app/js/data.js` | Read, check, deduplicate and normalise the files |
| `app/js/zip.js` | Read the history files out of Spotify's ZIP |
| `app/js/drop.js` | Get the files out of a drag and drop, folders included |
| `app/js/stats.js` | All calculations |
| `app/js/format.js` | Escaping and formatting of numbers, durations, dates |
| `app/js/charts.js` | SVG and HTML charts |
| `app/js/components.js` | Tiles, sections, ranked tables, paging |
| `app/js/pages/{overview,library,habits,discovery,playback,media,devices,history,about}.js` | One page each; `library.js` holds Tracks, Artists, Albums and their detail views |
| `app/js/app.js` | Loading, routing, date filter, events |
| `app/js/backdrop.js` | Drifting green cloud behind the welcome screen |
| `tests/{data,stats,pages,format,shell,backdrop}.test.js`, `tests/fixture.js` | Tests and the sample entries they use |

---

### Task 1: Data loading

**Files:** Create `app/js/data.js`, `tests/data.test.js`

**Produces:**
- `LH.data.isHistoryFile(name) -> boolean` (`Streaming_History_Audio_*.json` or `Streaming_History_Video_*.json`)
- `LH.data.load(files: {name, text}[]) -> {streams: Stream[], duplicates: number, files: number, skipSince: number|null}`; throws `Error` with a readable message.
- `Stream = {t, day, hour, weekday, month, year, ms, media: 'audio'|'video', kind: 'track'|'episode'|'other', name, artist, album, os, device, country, ip, start, end, shuffle, skipped, offline, incognito, play}`. `t` is ms since epoch (UTC); `day` is the local calendar date as days since 1970; `weekday` 0 is Monday; `month` is `'YYYY-MM'`; `start`/`end` are `reason_start`/`reason_end`; for episodes `artist` is the show name. `streams` is sorted by `t`.

- [ ] Write tests: ignores other file names; no history files throws `/No Spotify history files/`; bad JSON throws naming the file; identical rows counted once (`duplicates === 1`); `ts: '2025-12-31T17:00:00Z'` gives `month === '2026-01'`, `hour === 1`; `ms_played` 29999 is not a play, 30000 is; platform `Android-tablet OS 11 API 30 (SAMSUNG, SM-X000)` gives `os 'Android'`, `device 'SM-X000'`; platform `ios` gives `os 'iOS'`, `device 'Model not recorded'`; a row with null track and episode names has `kind 'other'`; `skipSince` is the `t` of the first skipped row.
- [ ] Run `node --test "tests/*.test.js"` and see them fail.
- [ ] Implement `data.js`.
- [ ] Run `node --test "tests/*.test.js"` and see them pass.

### Task 2: Calculations

**Files:** Create `app/js/stats.js`, `tests/stats.test.js`

**Consumes:** `Stream`
**Produces:**
- `filter(streams, {from, to})` (day numbers, inclusive, either may be null)
- `periodRange(year, month = null, date = null) -> {from, to}`, `monthsIn(streams, year)`, `daysIn(streams, year, month) -> number[]`
- `periods(streams, range) -> {unit: 'month'|'day'|'hour', keys, keyFor}`, `over(streams, period) -> {key, ms, plays}[]`
- `totals(streams) -> {ms, plays, streams, tracks, artists, albums, episodes, shows, days, first, last}`
- `keyOf(stream, type) -> string|null`, type `'track'|'artist'|'album'|'show'|'episode'`
- `rank(streams, type, skipSince) -> Row[]`, `Row = {key, name, sub, ms, plays, streams, skips, skipBase, first, last}`, sorted by `ms` descending
- `skipRate(streams, skipSince) -> number|null`
- `byMonth(streams)`, `byYear(streams) -> {key, ms, plays}[]` with empty periods filled
- `byHour(streams)`, `byWeekday(streams)`, `byCalendarMonth(streams)`, `weekHour(streams)` (7 × 24 of ms), `byDay(streams) -> Map<day, {ms, plays}>`
- `streaks(days: number[]) -> {longest: {length, from, to}, latest: {length, from, to}}`
- `silences(days, n) -> {length, from, to}[]`
- `sessions(streams) -> {from, to, ms, count}[]`
- `firstSeen(allStreams, type) -> Map<key, Stream>`
- `newOver(streams, type, first, period) -> {key, fresh, firstPlayMs, ms}[]`
- `dayRepeats(streams, n)`, `runs(streams, n)`, `dropped(rows, lastDay, {minPlays: 20, days: 180})`, `concentration(artistRows) -> {top10Share, halfCount}`
- `topPerYear(streams, type) -> {year, row}[]`
- `tally(streams, fn) -> {key, streams, ms}[]`, `lengthBuckets(streams)`, `rateOver(streams, period, test, eligible) -> {key, rate}[]`

- [ ] Write tests with a hand-made stream list: totals; ranking order and `skipBase` excluding rows before `skipSince`; `skipRate` is `null` when nothing is eligible; `byMonth` fills a missing month with 0; `streaks([1,2,3,7,8])` gives longest 3, latest 2; two streams 31 minutes apart make two sessions, 29 minutes one; `other` streams add to `totals.ms` but not to `rank`; `dropped` needs both thresholds; every function accepts an empty list.
- [ ] Run and see them fail.
- [ ] Implement `stats.js`.
- [ ] Run and see them pass.

### Task 3: Pages

**Files:** Create `app/js/format.js`, `charts.js`, `components.js`, `app/js/pages/*.js`, `tests/pages.test.js`

**Consumes:** `LH.data`, `LH.stats`
**Produces:**
- `LH.fmt.esc(s)`, `duration(ms)`, `number(n)`, `percent(r|null)` (`null` gives `'Not recorded'`), `date(day)`, `dateTime(t)`
- `LH.pages[id].render(ctx) -> string`, ids `overview, tracks, artists, albums, track, artist, album, habits, discovery, playback, media, devices, history, about`
- `ctx = {range: {from, to}, all: Stream[], streams: Stream[] (date-filtered), skipSince, state: object (page's own UI state), param: string|null}`
- Controls carry `data-set="key"` with `data-value`, or are inputs with `data-input="key"`; `app.js` writes them into `ctx.state`.

- [ ] Write tests: each page renders from a fixture and from an empty range without `NaN`, `Infinity`, `undefined` or `[object Object]`; a track named `<img src=x>` appears escaped; devices page output does not contain the fixture IP until `state.showIps` is true; skip rate for a pre-`skipSince` range reads `Not recorded`.
- [ ] Run and see them fail.
- [ ] Implement the helpers, charts and pages listed in the spec's Pages table.
- [ ] Run and see them pass.

### Task 4: Shell

**Files:** Create `app/index.html`, `app/styles.css`, `app/js/app.js`

**Consumes:** `LH.data.load`, `LH.pages`
**Produces:** `LH.app.load(files: {name, text}[])`

- [ ] Welcome screen with a picker for the ZIP or files, a folder picker, drag and drop and instructions for getting the data.
- [ ] Month and day filters greyed out until usable, and a Clear filters button.
- [ ] Drifting green cloud behind the welcome screen.
- [ ] Hash routing (`#/artists`, `#/artist/<encoded key>`), sidebar, date filter (All time, each year with All months or one month and its days, Custom), event delegation, chart tooltips.
- [ ] Spotify-like theme; visible focus; `prefers-reduced-motion`; usable down to 375 px.
- [ ] Run `node --test "tests/*.test.js"`.

### Task 5: Check against the real data

- [ ] Open `app/index.html` from disk in headless Chrome, load all 16 files with the folder picker, visit every page and detail view, check the console is clean.
- [ ] Compare total time, plays, duplicates and top five artists with a separate Python calculation.
- [ ] Check desktop and narrow widths.
- [ ] Remove scratch scripts and screenshots.

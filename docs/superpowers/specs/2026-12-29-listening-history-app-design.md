# Wrapped+: design

## Intent
A Spotify-styled web app for exploring one person's Spotify Extended Streaming
History in depth, for their own use on their own computer.

## Goals
- Show every metric the export supports.
- Dark theme with green accents.
- Work by opening one file in a browser and choosing Spotify's ZIP, its folder or its files.
- Work with newer exports without any change.

## Non-goals
- Cover art, genres, song lengths or anything else from Spotify's web service.
- Hosting, accounts or sharing.
- Audiobooks (the data has none).

## Anti-goals
- Any network request. The data includes IP addresses.
- Numbers that look real but are not, such as a 0% skip rate for years in which
  skips were not recorded.

## Data
- Audio files: `Streaming_History_Audio_*.json`, one entry per stream, over several years.
- Video files: `Streaming_History_Video_*.json`, the same fields.
- `ts` is the UTC time a stream stopped.
- `skipped` is never true before 2023.

## Approaches
1. **Plain HTML, CSS and JavaScript opened from disk (chosen).** Nothing to
   install, works offline, the data stays in the browser. Charts are drawn by hand.
2. **A framework with a build step.** Richer components, but needs installs and a
   rebuild after every change.
3. **A local server with a database.** Fast queries, but more than 100,000 rows
   fit comfortably in memory, so the extra moving parts buy nothing.

The user approved the design that rests on approach 1.

## Pages
| Page | Content |
|---|---|
| Overview | Totals, listening by month and year, top tracks, artists and albums, top artist and track per year |
| Tracks, Artists, Albums | Searchable, sortable rankings; a detail view with history over time, first and last play, skip rate |
| Habits | Hour and weekday patterns, calendar heatmap, streaks, sessions, biggest days, longest silences |
| Discovery | New artists and tracks over time, obsessive repeats, favourites that were dropped, one-time artists |
| Playback | Skips, shuffle, start and end reasons, listen lengths, offline and private listening |
| Podcasts & Videos | Shows, episodes, video time |
| Devices & Places | Systems and device models, countries, IP addresses (hidden until shown) |
| History | Every stream, searchable |
| About | What the app is for, how it handles data and counts, "Made with ❤️ by julesssssssswrld" and that it is not affiliated with Spotify |

A date filter (all time, one year, month or day of it, custom range) applies to every page. Month and
day are always shown, greyed out until they can be used, with a button that clears the filters.

The tracks on an album's page sort by their column headings, like the list pages.

Habits lists the top tracks under its hour of day chart. It opens on the busiest hour, and a bar or the
menu picks another. The picked bar is highlighted.

Ranked lists start at 10 rows. Show more adds 10 until nothing is left.

Songs and episodes link straight to Spotify from lists, history and the song page. Artists, albums and
shows have no address in the export, so they link to a Spotify search.

The first screen greets the listener, takes the ZIP, folder or files, chosen or dragged onto it, and explains how to request the data
from Spotify and load it. Behind it, a green cloud drifts; it holds still when the computer asks for reduced motion.
Charts over time show months, or days for a range of up to a month, or hours for one day.
Year comparisons are left out when only one year is in range.

## Rules
- A play is a stream of 30 seconds or more. Listening time counts every stream.
- Times are in the computer's local time zone.
- Durations are shown in minutes, never hours.
- Entries that are identical in every field are counted once.
- Coloured initials stand in for cover art.
- Skip rate counts only streams from the first recorded skip onwards.
- "New" and "first played" use the whole history, then the date filter.
- A session ends when more than 30 minutes pass before the next stream starts.

## Left to the builder
Layout details, chart forms, thresholds for the lists in Discovery and Habits.
Each threshold is stated in the list's own label.

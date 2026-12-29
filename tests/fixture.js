// Builds raw export records and history files for the tests.
process.env.TZ = 'Asia/Manila';

function record(ts, ms, track, artist, extra = {}) {
  return {
    ts,
    platform: 'android',
    ms_played: ms,
    conn_country: 'PH',
    ip_addr: '203.0.113.7',
    master_metadata_track_name: track,
    master_metadata_album_artist_name: artist,
    master_metadata_album_album_name: track && `${artist} album`,
    spotify_track_uri: track && `spotify:track:${track}`,
    episode_name: null,
    episode_show_name: null,
    spotify_episode_uri: null,
    audiobook_title: null,
    reason_start: 'clickrow',
    reason_end: 'trackdone',
    shuffle: false,
    skipped: false,
    offline: false,
    offline_timestamp: null,
    incognito_mode: false,
    ...extra,
  };
}

const file = (records, name = 'Streaming_History_Audio_2025.json') => ({ name, text: JSON.stringify(records) });

module.exports = { record, file };

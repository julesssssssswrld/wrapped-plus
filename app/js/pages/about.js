(function (root) {
  const LH = root.LH || (root.LH = {});
  const pages = LH.pages || (LH.pages = {});
  const ui = LH.ui;

  const text = content => `<p class="about-text">${content}</p>`;

  pages.about = {
    render() {
      return `<header class="about-hero">
          <h1>The whole story, not just the highlights</h1>
          <p class="lead">Spotify Wrapped shows up once a year with your top five. Wrapped+ is for every other day: every play, every skip and every song you had on repeat, for any year, month or day you pick.</p>
        </header>
        <div class="grid3">
          ${ui.section('Your data stays yours', text('Your files are read right here in your browser. Nothing gets uploaded and there is no account to make.'))}
          ${ui.section('Straight from your export', text('Every number comes from your Extended Streaming History. No guessing at genres or moods.'))}
          ${ui.section('How we count', text('A play is 30 seconds or more. Times are in your computer\'s time zone. Skips only show from when Spotify started recording them.'))}
        </div>
        <footer class="about-foot">
          <p>Made with ❤️ by <a href="https://github.com/julesssssssswrld" target="_blank" rel="noopener noreferrer">julesssssssswrld</a></p>
          <p>Enjoying the app? <a href="https://ko-fi.com/julesssssssswrld" target="_blank" rel="noopener noreferrer">Leave a tip on Ko-fi</a>.</p>
          <p class="note">Not affiliated with or endorsed by Spotify.</p>
        </footer>`;
    },
  };
})(globalThis);

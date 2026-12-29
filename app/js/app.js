// Loading, routing, the date filter and input events.
(function () {
  const LH = globalThis.LH;
  const $ = selector => document.querySelector(selector);
  const page = $('#page');
  const tip = $('#tip');

  let history = null;
  let route = { id: 'overview', param: null };
  const pageStates = new Map();
  let typing = 0;

  const stateKey = () => `${route.id}/${route.param ?? ''}`;
  function pageState() {
    if (!pageStates.has(stateKey())) pageStates.set(stateKey(), {});
    return pageStates.get(stateKey());
  }

  function readRoute() {
    const [, id = '', ...rest] = location.hash.split('/');
    let param = null;
    try {
      if (rest.length) param = decodeURIComponent(rest.join('/'));
    } catch {
      param = null;
    }
    route = LH.pages[id] ? { id, param } : { id: 'overview', param: null };
  }

  const dayFromInput = value => (value ? Date.parse(value) / LH.data.DAY_MS : null);
  const inputFromDay = day => new Date(day * LH.data.DAY_MS).toISOString().slice(0, 10);

  function selectedRange() {
    const choice = $('#range').value;
    if (choice === 'all') return {};
    if (choice === 'custom') return { from: dayFromInput($('#from').value), to: dayFromInput($('#to').value) };
    return LH.stats.periodRange(Number(choice), Number($('#month').value) || null, Number($('#day').value) || null);
  }

  // Fills a list that starts on "all", greyed out until there is something to choose from.
  function setOptions(select, all, choices) {
    select.disabled = !choices;
    select.innerHTML = [['', all], ...(choices || [])].map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
  }

  // Months belong to one chosen year, and days to one chosen month.
  function setUpMonths() {
    const year = Number($('#range').value);
    setOptions($('#month'), 'All months', year ? LH.stats.monthsIn(history.streams, year).map(m => [m, LH.fmt.MONTHS[m - 1]]) : null);
    setUpDays();
  }

  function setUpDays() {
    const year = Number($('#range').value);
    const month = Number($('#month').value);
    setOptions($('#day'), 'All days', year && month ? LH.stats.daysIn(history.streams, year, month).map(d => [d, d]) : null);
  }

  function render() {
    tip.hidden = true;
    const range = selectedRange();
    page.innerHTML = LH.pages[route.id].render({
      range,
      all: history.streams,
      streams: LH.stats.filter(history.streams, range),
      skipSince: history.skipSince,
      state: pageState(),
      param: route.param,
    });
    const section = { track: 'tracks', artist: 'artists', album: 'albums' }[route.id] || route.id;
    for (const link of document.querySelectorAll('[data-nav]')) {
      if (link.dataset.nav === section) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  function navigate() {
    if (!history) return;
    readRoute();
    render();
    window.scrollTo(0, 0);
    page.focus({ preventScroll: true });
  }

  function setUpRange() {
    const streams = history.streams;
    const years = LH.stats.byYear(streams).filter(y => y.ms).map(y => y.key).reverse();
    $('#range').innerHTML = [['all', 'All time'], ...years.map(y => [y, y]), ['custom', 'Custom']]
      .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');
    setUpMonths();
    const first = inputFromDay(streams[0].day);
    const last = inputFromDay(streams[streams.length - 1].day);
    for (const [input, value] of [[$('#from'), first], [$('#to'), last]]) {
      input.min = first;
      input.max = last;
      input.value = value;
    }
    $('#custom-range').hidden = true;
    $('#clear').disabled = true;
  }

  function applyFilters() {
    $('#custom-range').hidden = $('#range').value !== 'custom';
    $('#clear').disabled = $('#range').value === 'all';
    for (const state of pageStates.values()) state.page = 1;
    render();
  }

  // files: {name, text}[]
  function load(files) {
    history = LH.data.load(files);
    pageStates.clear();
    setUpRange();
    $('#loader').hidden = true;
    $('#app').hidden = false;
    navigate();
  }

  const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve)));

  // inFolders: files that were found inside a dropped folder.
  async function open(fileList, inFolders = new Set()) {
    const status = $('#load-status');
    status.classList.remove('error');
    status.textContent = 'Loading…';
    try {
      const chosen = [...fileList];
      const loose = chosen.filter(f => LH.data.isHistoryFile(f.name));
      const files = await Promise.all(loose.map(async f => ({ name: f.name, text: await f.text() })));
      for (const zip of chosen.filter(f => /\.zip$/i.test(f.name))) {
        try {
          files.push(...await LH.zip.read(zip, LH.data.isHistoryFile));
        } catch (error) {
          // A folder can hold unrelated ZIPs, so only a ZIP picked by hand is reported.
          if (!zip.webkitRelativePath && !inFolders.has(zip)) throw error;
        }
      }
      await nextFrame();
      load(files);
      status.textContent = '';
    } catch (error) {
      status.classList.add('error');
      status.textContent = error.message;
    }
  }

  for (const input of [$('#folder'), $('#files')]) {
    input.addEventListener('change', () => {
      if (input.files.length) open(input.files);
      input.value = '';
    });
  }

  // Files dropped on the welcome screen load like chosen ones. A drop anywhere else does nothing,
  // so the browser does not leave the app to open the file.
  const loader = $('#loader');
  const carriesFiles = event => event.dataTransfer?.types.includes('Files');

  window.addEventListener('dragover', event => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = loader.hidden ? 'none' : 'copy';
    loader.classList.toggle('dragging', !loader.hidden);
  });
  window.addEventListener('dragleave', event => {
    if (!event.relatedTarget) loader.classList.remove('dragging');
  });
  window.addEventListener('drop', async event => {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    loader.classList.remove('dragging');
    if (loader.hidden) return;
    $('#help').close();
    try {
      const { files, inFolders } = await LH.drop.read(event.dataTransfer);
      await open(files, inFolders);
    } catch {
      $('#load-status').classList.add('error');
      $('#load-status').textContent = 'Could not open the dropped folder. Use Choose folder instead.';
    }
  });

  page.addEventListener('click', event => {
    const control = event.target.closest('[data-set]');
    if (!control) return;
    const state = pageState();
    const { set: key, value } = control.dataset;
    if (key === 'sort') {
      const current = state.sort || 'ms';
      if (value === current) state.dir = state.dir === 'asc' ? 'desc' : 'asc';
      else state.dir = value === 'name' ? 'asc' : 'desc';
      state.sort = value;
      state.page = 1;
    } else {
      state[key] = value;
    }
    render();
    // The clicked control was redrawn, so put the focus back on its replacement.
    const again = [...page.querySelectorAll(`[data-set="${key}"]`)].find(el => key === 'page' || key.startsWith('more-') || el.dataset.value === value);
    (again && !again.disabled ? again : page).focus({ preventScroll: true });
  });

  page.addEventListener('input', event => {
    const input = event.target.closest('[data-input]');
    if (!input) return;
    const key = input.dataset.input;
    const state = pageState();
    state[key] = input.value;
    state.page = 1;
    clearTimeout(typing);
    typing = setTimeout(() => {
      const caret = input.selectionStart;
      render();
      const again = page.querySelector(`[data-input="${key}"]`);
      if (!again) return;
      again.focus({ preventScroll: true });
      if (again.type === 'search') again.setSelectionRange(caret, caret);
    }, input.type === 'search' ? 200 : 0);
  });

  page.addEventListener('mousemove', event => {
    const mark = event.target.closest('[data-tip]');
    if (!mark) {
      tip.hidden = true;
      return;
    }
    tip.textContent = mark.dataset.tip;
    tip.hidden = false;
    const x = Math.min(event.clientX + 12, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = `${Math.max(x, 8)}px`;
    tip.style.top = `${Math.max(event.clientY - tip.offsetHeight - 12, 8)}px`;
  });
  page.addEventListener('mouseleave', () => (tip.hidden = true));
  window.addEventListener('scroll', () => (tip.hidden = true), { passive: true });

  $('#range').addEventListener('change', setUpMonths);
  $('#month').addEventListener('change', setUpDays);
  for (const selector of ['#range', '#month', '#day', '#from', '#to']) {
    $(selector).addEventListener('change', applyFilters);
  }

  $('#clear').addEventListener('click', () => {
    setUpRange();
    applyFilters();
    // The button is now greyed out, so the focus moves to the first filter.
    $('#range').focus();
  });

  $('#help-open').addEventListener('click', () => $('#help').showModal());

  $('#reload').addEventListener('click', () => {
    history = null;
    $('#app').hidden = true;
    $('#loader').hidden = false;
  });

  window.addEventListener('hashchange', navigate);

  LH.app = { load };
})();

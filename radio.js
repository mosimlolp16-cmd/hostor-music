/* ============================================================
   ТОП РАДИО (radio-browser API + свой плеер)
   ============================================================ */
(function () {
  const RADIO_API_BASES = [
    'https://de1.api.radio-browser.info',
    'https://nl1.api.radio-browser.info',
    'https://at1.api.radio-browser.info'
  ];

  const FALLBACK_STATIONS = [
    { id: 'fb-1', name: 'SomaFM: Groove Salad', url: 'https://ice1.somafm.com/groovesalad-128-mp3', tags: 'chillout, ambient', country: 'USA' },
    { id: 'fb-2', name: 'SomaFM: DEF CON Radio', url: 'https://ice1.somafm.com/defcon-128-mp3', tags: 'electronic', country: 'USA' },
    { id: 'fb-3', name: 'SomaFM: Secret Agent', url: 'https://ice1.somafm.com/secretagent-128-mp3', tags: 'lounge, spy', country: 'USA' },
    { id: 'fb-4', name: 'SomaFM: Indie Pop Rocks!', url: 'https://ice1.somafm.com/indiepop-128-mp3', tags: 'indie, pop', country: 'USA' },
    { id: 'fb-5', name: 'SomaFM: Drone Zone', url: 'https://ice1.somafm.com/dronezone-128-mp3', tags: 'ambient', country: 'USA' },
    { id: 'fb-6', name: 'Radio Paradise (Main Mix)', url: 'https://stream.radioparadise.com/aac-128', tags: 'eclectic, rock', country: 'USA' }
  ];

  const radioGrid      = document.getElementById('radio-grid');
  const radioStatus    = document.getElementById('radio-status');
  const radioSearch    = document.getElementById('radio-search');
  const radioSearchBtn = document.getElementById('radio-search-btn');

  const rAudio         = document.getElementById('mu-game');
  const rPlayer        = document.getElementById('player');
  const rNameEl        = document.getElementById('name-audio');
  const rNameBigEl     = document.getElementById('name-audio-big');
  const rArtistEl      = document.getElementById('artist-audio');
  const rArtistBigEl   = document.getElementById('artist-audio-big');
  const rCoverEl       = document.getElementById('aidi');
  const rCoverBigEl    = document.getElementById('aidi-big');
  const rTimeCur       = document.querySelector('.time.current');
  const rTimeDur       = document.querySelector('.time.duration');
  const rFill          = document.querySelector('.one-audio-fill');
  const rFsTimeCur     = document.getElementById('fs-time-cur');
  const rFsTimeDur     = document.getElementById('fs-time-dur');
  const rFsBarFill     = document.getElementById('fs-bar-fill');
  const rLyricsScroll  = document.getElementById('lyrics-scroll');

  if (!radioGrid) return;

  let radioMode = false;
  let currentRadioStation = null;
  let radioStations = [];
  let radioLoaded = false;

  function setStatus(text) {
    if (radioStatus) radioStatus.textContent = text;
  }

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normalizeStation(st) {
    if (!st) return null;
    const url = (st.url_resolved || st.url || '').trim();
    if (!/^https:\/\//i.test(url)) return null;
    const name = (st.name || '').replace(/\s+/g, ' ').trim();
    if (!name) return null;
    return {
      id: st.stationuuid || ('st-' + Math.abs(hashCode(name + url))),
      name,
      url,
      tags: (st.tags || '').trim(),
      country: (st.country || '').trim(),
      votes: st.votes || 0
    };
  }

  function hashCode(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) - h) + str.charCodeAt(i);
      h |= 0;
    }
    return h;
  }

  async function radioFetch(path) {
    let lastErr;
    for (const base of RADIO_API_BASES) {
      try {
        const res = await fetch(base + path, { headers: { 'Accept': 'application/json' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('Radio API error');
  }

  function renderRadioGrid() {
    if (!radioGrid) return;
    const frag = document.createDocumentFragment();

    if (!radioStations.length) {
      const p = document.createElement('p');
      p.className = 'empty-note';
      p.textContent = 'Станции не найдены. Попробуй другой запрос.';
      frag.appendChild(p);
      radioGrid.innerHTML = '';
      radioGrid.appendChild(frag);
      return;
    }

    radioStations.forEach(st => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'radio-card';

      const active = radioMode && currentRadioStation && currentRadioStation.id === st.id;
      if (active) card.classList.add('is-playing');

      const metaParts = [st.country, st.tags].filter(Boolean);
      const meta = metaParts.join(' · ').slice(0, 90);

      card.innerHTML = `
        <span class="radio-card-name">${esc(st.name)}</span>
        <span class="radio-card-meta">${esc(meta || 'Прямой эфир')}</span>
        <span class="radio-card-play">${active ? '❚❚ Играет' : '▶ Слушать'}</span>
      `;

      card.addEventListener('click', () => {
        if (radioMode && currentRadioStation && currentRadioStation.id === st.id) {
          if (rAudio.paused) rAudio.play().catch(() => {});
          else rAudio.pause();
        } else {
          playRadio(st);
        }
      });

      frag.appendChild(card);
    });

    radioGrid.innerHTML = '';
    radioGrid.appendChild(frag);
  }

  function playRadio(st) {
    if (!st || !st.url) return;

    radioMode = true;
    currentRadioStation = st;

    currentTrack = null;
    currentTrackSlug = null;
    currentLyrics = [];
    lastActiveLine = -1;

    rAudio.src = st.url;
    rAudio.play().catch(() => {});

    rNameEl.textContent = st.name;
    rNameBigEl.textContent = st.name;
    rArtistEl.textContent = 'Радио · LIVE';
    rArtistBigEl.textContent = 'Радио · LIVE';
    rCoverEl.src = 'hostor.jfif';
    rCoverBigEl.src = 'hostor.jfif';

    rPlayer.classList.add('is-visible', 'is-radio-mode');

    rTimeCur.textContent = 'LIVE';
    rTimeDur.textContent = '';
    rFsTimeCur.textContent = 'LIVE';
    rFsTimeDur.textContent = '';
    rFill.style.width = '0%';
    rFsBarFill.style.width = '0%';

    rLyricsScroll.innerHTML = '<p class="lyric-empty">Прямой эфир — текст недоступен</p>';

    document.querySelectorAll('.track').forEach(t => t.classList.remove('is-active'));

    const fsFav = document.getElementById('fs-fav-btn');
    if (fsFav) {
      fsFav.classList.remove('is-fav');
      fsFav.textContent = '♡';
    }

    if (typeof applyCoverBackdrop === 'function') {
      applyCoverBackdrop('hostor.jfif');
    }

    renderRadioGrid();
  }

  async function loadTopRadio() {
    setStatus('Загружаем топ станций…');
    try {
      const data = await radioFetch('/json/stations/topvote/80?hidebroken=true');
      const list = (Array.isArray(data) ? data : [])
        .map(normalizeStation)
        .filter(Boolean);

      const seen = new Set();
      const unique = [];
      list.forEach(s => {
        if (seen.has(s.id)) return;
        seen.add(s.id);
        unique.push(s);
      });

      radioStations = unique.slice(0, 40);
      if (!radioStations.length) radioStations = FALLBACK_STATIONS.slice();

      radioLoaded = true;
      renderRadioGrid();
      setStatus(radioStations.length
        ? `Топ станций: ${radioStations.length}`
        : 'Показаны базовые станции');
    } catch (e) {
      radioStations = FALLBACK_STATIONS.slice();
      radioLoaded = true;
      renderRadioGrid();
      setStatus('Не удалось загрузить топ — показаны базовые станции');
      console.warn('Radio load error:', e);
    }
  }

  async function searchRadio(query) {
    const q = String(query || '').trim();
    if (!q) {
      loadTopRadio();
      return;
    }

    setStatus('Ищем станции…');

    try {
      const common = 'limit=60&hidebroken=true&order=votes&reverse=true';

      const byName = await radioFetch(`/json/stations/search?name=${encodeURIComponent(q)}&${common}`);
      let byTag = [];
      try {
        byTag = await radioFetch(`/json/stations/search?tag=${encodeURIComponent(q)}&${common}`);
      } catch (_) {}

      const combined = [
        ...(Array.isArray(byName) ? byName : []),
        ...(Array.isArray(byTag) ? byTag : [])
      ];

      const seen = new Set();
      const list = [];

      combined.forEach(st => {
        const n = normalizeStation(st);
        if (!n || seen.has(n.id)) return;
        seen.add(n.id);
        list.push(n);
      });

      radioStations = list.slice(0, 40);
      renderRadioGrid();

      setStatus(radioStations.length
        ? `Найдено станций: ${radioStations.length}`
        : 'Ничего не найдено по запросу');
    } catch (e) {
      console.warn('Radio search error:', e);
      setStatus('Ошибка поиска станций');
    }
  }

  radioSearchBtn?.addEventListener('click', () => searchRadio(radioSearch?.value));
  radioSearch?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchRadio(radioSearch.value);
    }
  });

  /* При запуске обычного трека выключаем радио-режим */
  const origLoadTrack = window.loadTrack;
  if (typeof origLoadTrack === 'function') {
    window.loadTrack = function (track, autoplay = true) {
      radioMode = false;
      currentRadioStation = null;
      rPlayer.classList.remove('is-radio-mode');
      renderRadioGrid();
      return origLoadTrack(track, autoplay);
    };
  }

  /* LIVE-режим в плеере */
  rAudio.addEventListener('timeupdate', () => {
    if (!radioMode) return;
    rTimeCur.textContent = 'LIVE';
    rFsTimeCur.textContent = 'LIVE';
    rTimeDur.textContent = '';
    rFsTimeDur.textContent = '';
    rFill.style.width = '0%';
    rFsBarFill.style.width = '0%';
  });

  rAudio.addEventListener('loadedmetadata', () => {
    if (!radioMode) return;
    rTimeDur.textContent = '';
    rFsTimeDur.textContent = '';
  });

  function ensureRadioLoaded() {
    if (!radioLoaded) {
      radioLoaded = true;
      loadTopRadio();
    }
  }

  document.querySelectorAll('.nav-item').forEach(item => {
    if (item.dataset.view === 'radio') {
      item.addEventListener('click', ensureRadioLoaded);
    }
  });

  ensureRadioLoaded();
})();

/* ============================================================
   SUPABASE
   ============================================================ */
const SUPABASE_URL      = 'https://kgfgupvzqqlbcblophyz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JLT0q8awwB2RqS7MMhY98A_c_lM0RzV';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ============================================================
   DOM
   ============================================================ */
const audio        = document.getElementById('mu-game');
const player       = document.getElementById('player');
const playerBar    = document.getElementById('player-bar');
const playBtns     = document.querySelectorAll('.play-btn');
const nameEl       = document.getElementById('name-audio');
const nameBigEl    = document.getElementById('name-audio-big');
const artistEl     = document.getElementById('artist-audio');
const artistBigEl  = document.getElementById('artist-audio-big');
const coverEl      = document.getElementById('aidi');
const coverBigEl   = document.getElementById('aidi-big');
const bar          = document.querySelector('.one-audio');
const fill         = document.querySelector('.one-audio-fill');
const timeCur      = document.querySelector('.time.current');
const timeDur      = document.querySelector('.time.duration');
const lyricsScroll = document.getElementById('lyrics-scroll');
const lyricsToggle = document.getElementById('lyrics-toggle');
const navItems     = document.querySelectorAll('.nav-item');
const views        = document.querySelectorAll('.view');
const artistsGrid  = document.getElementById('artists-grid');
const artistDetails= document.querySelectorAll('.artist-detail');

let currentTrack     = null;
let currentTrackSlug = null;
let currentLyrics    = [];
let lastActiveLine   = -1;
let isRadioMode      = false;
let currentRadio     = null;

/* Полное прослушивание (85% трека) */
const FULL_LISTEN_RATIO = 0.85;
let currentPlayCounted  = false;

/* ============================================================
   НАВИГАЦИЯ
   ============================================================ */
function switchView(viewName) {
  navItems.forEach(item =>
    item.classList.toggle('is-active', item.dataset.view === viewName)
  );
  views.forEach(view =>
    view.classList.toggle('is-active', view.dataset.view === viewName)
  );
  if (viewName === 'artists') showArtistGrid();
  if (viewName === 'profile') updateProfileStats();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

navItems.forEach(item => item.addEventListener('click', () => switchView(item.dataset.view)));
document.querySelectorAll('[data-nav]').forEach(btn =>
  btn.addEventListener('click', () => switchView(btn.dataset.nav))
);

/* ============================================================
   АРТИСТЫ
   ============================================================ */
function showArtistGrid() {
  artistsGrid?.classList.remove('is-hidden');
  artistDetails.forEach(d => d.classList.remove('is-open'));
}

function showArtistDetail(artistId) {
  artistsGrid?.classList.add('is-hidden');
  artistDetails.forEach(d =>
    d.classList.toggle('is-open', d.dataset.artistPage === artistId)
  );
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('click', (e) => {
  const circle = e.target.closest('.artist-circle');
  if (circle) showArtistDetail(circle.dataset.artistId);
  const back = e.target.closest('.artist-back');
  if (back) showArtistGrid();
});

/* ============================================================
   СБОР ТРЕКОВ ИЗ DOM
   ============================================================ */
const ALL_TRACKS = [];

function collectTracksFromDOM() {
  ALL_TRACKS.length = 0;
  document.querySelectorAll('.track').forEach(el => {
    const slug = el.dataset.trackSlug || el.dataset.src || el.dataset.title;
    if (!slug) return;
    if (ALL_TRACKS.some(t => t.slug === slug)) return;
    ALL_TRACKS.push({
      slug,
      artistId: el.dataset.artistId || 'default',
      src: el.dataset.src,
      title: el.dataset.title || 'Без названия',
      artist: el.dataset.artist || '',
      cover: el.dataset.cover || '',
      lyricsId: el.dataset.lyrics || '',
      plays: 0
    });
  });
}

function createTrackElement(track) {
  const div = document.createElement('div');
  div.className = 'track';
  div.dataset.trackSlug = track.slug;
  div.dataset.artistId  = track.artistId;
  div.dataset.src       = track.src;
  div.dataset.title     = track.title;
  div.dataset.artist    = track.artist;
  div.dataset.cover     = track.cover;
  div.dataset.lyrics    = track.lyricsId;

  div.innerHTML = `
    <span class="track-num">♪</span>
    <img class="track-cover" src="${track.cover || ''}" alt="">
    <div class="track-info">
      <p class="track-name">${track.title}</p>
      <p class="track-artist">${track.artist}</p>
    </div>
    <button class="track-fav" type="button" title="В любимые">♡</button>
    <span class="track-play">▶</span>
  `;
  return div;
}

/* ============================================================
   ПРОСЛУШИВАНИЯ (Supabase)
   ============================================================ */
function getTrackBySlug(slug) {
  return ALL_TRACKS.find(t => t.slug === slug) || null;
}

function getArtistPlays(artistId) {
  return ALL_TRACKS
    .filter(t => t.artistId === artistId)
    .reduce((sum, t) => sum + (t.plays || 0), 0);
}

function getTotalPlays() {
  return ALL_TRACKS.reduce((sum, t) => sum + (t.plays || 0), 0);
}

function formatNumber(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.', ',') + ' млн';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace('.', ',') + ' тыс.';
  return String(n);
}

function updateAllPlaysUI(animateArtistId = null) {
  document.querySelectorAll('[data-listeners-for]').forEach(el => {
    const artistId = el.dataset.listenersFor;
    const count = getArtistPlays(artistId);
    el.textContent = `Прослушиваний за месяц: ${formatNumber(count)}`;
    if (animateArtistId && artistId === animateArtistId) {
      el.classList.remove('is-bump');
      void el.offsetWidth;
      el.classList.add('is-bump');
    }
  });

  document.querySelectorAll('[data-listeners-short-for]').forEach(el => {
    const artistId = el.dataset.listenersShortFor;
    el.textContent = formatNumber(getArtistPlays(artistId));
  });

  const statEl = document.getElementById('stat-listeners');
  if (statEl) statEl.textContent = formatNumber(getTotalPlays());
}

async function loadPlaysFromSupabase() {
  try {
    const { data, error } = await sb
      .from('tracks')
      .select('slug, plays, title, artist_slug, artist_name, src, cover, lyrics_id');

    if (error) throw error;

    if (Array.isArray(data)) {
      data.forEach(row => {
        const existing = ALL_TRACKS.find(t => t.slug === row.slug);
        if (existing) {
          existing.plays = row.plays || 0;
        } else if (row.slug) {
          ALL_TRACKS.push({
            slug: row.slug,
            artistId: row.artist_slug || 'basta',
            src: row.src,
            title: row.title,
            artist: row.artist_name,
            cover: row.cover || '',
            lyricsId: row.lyrics_id || '',
            plays: row.plays || 0
          });
        }
      });
    }

    updateAllPlaysUI();
    renderHomeSections();
    renderPopularArtists();
  } catch (err) {
    console.warn('Не удалось загрузить прослушивания:', err.message);
    updateAllPlaysUI();
  }
}

async function recordFullPlay(track) {
  if (!track) return;

  track.plays = (track.plays || 0) + 1;
  updateAllPlaysUI(track.artistId);

  try {
    const { data: userData } = await sb.auth.getUser();
    const userId = userData?.user?.id || null;

    await sb.rpc('increment_track_play', {
      p_track_slug: track.slug,
      p_user_id: userId,
      p_seconds: audio.currentTime || 0,
      p_duration: audio.duration || 0
    });

    const played = JSON.parse(localStorage.getItem('hostor_stats_tracks') || '[]');
    if (!played.includes(track.slug)) {
      played.push(track.slug);
      localStorage.setItem('hostor_stats_tracks', JSON.stringify(played));
    }

    renderHomeSections();
  } catch (err) {
    console.warn('Ошибка записи прослушивания:', err.message);
  }
}

/* ============================================================
   ЛЮБИМЫЕ ТРЕКИ
   ============================================================ */
let favoriteSlugs = new Set();

async function loadFavorites() {
  const local = JSON.parse(localStorage.getItem('hostor_favorites') || '[]');
  favoriteSlugs = new Set(local);
  updateFavButtons();
  renderFavoritesList();

  try {
    const { data: userData } = await sb.auth.getUser();
    if (!userData?.user) return;

    const { data, error } = await sb
      .from('favorites')
      .select('track_slug')
      .eq('user_id', userData.user.id);

    if (!error && Array.isArray(data)) {
      data.forEach(row => favoriteSlugs.add(row.track_slug));
      localStorage.setItem('hostor_favorites', JSON.stringify([...favoriteSlugs]));
      updateFavButtons();
      renderFavoritesList();
    }
  } catch (_) {}
}

function updateFavButtons() {
  document.querySelectorAll('.track').forEach(el => {
    const slug = el.dataset.trackSlug;
    const btn = el.querySelector('.track-fav');
    if (!btn || !slug) return;
    btn.classList.toggle('is-fav', favoriteSlugs.has(slug));
    btn.textContent = favoriteSlugs.has(slug) ? '♥' : '♡';
  });
}

async function toggleFavorite(slug) {
  if (!slug) return;

  const wasFav = favoriteSlugs.has(slug);
  if (wasFav) favoriteSlugs.delete(slug);
  else favoriteSlugs.add(slug);

  localStorage.setItem('hostor_favorites', JSON.stringify([...favoriteSlugs]));
  updateFavButtons();
  renderFavoritesList();

  try {
    const { data: userData } = await sb.auth.getUser();
    if (!userData?.user) return;

    if (wasFav) {
      await sb.from('favorites').delete()
        .eq('user_id', userData.user.id)
        .eq('track_slug', slug);
    } else {
      await sb.from('favorites').insert({
        user_id: userData.user.id,
        track_slug: slug
      });
    }
  } catch (err) {
    console.warn('Ошибка синхронизации избранного:', err.message);
  }
}

document.addEventListener('click', (e) => {
  const favBtn = e.target.closest('.track-fav');
  if (favBtn) {
    e.stopPropagation();
    const trackEl = favBtn.closest('.track');
    if (trackEl?.dataset.trackSlug) toggleFavorite(trackEl.dataset.trackSlug);
  }
});

function renderFavoritesList() {
  const container = document.getElementById('favorites-list');
  if (!container) return;
  container.innerHTML = '';

  const favTracks = ALL_TRACKS.filter(t => favoriteSlugs.has(t.slug));
  if (!favTracks.length) {
    const p = document.createElement('p');
    p.className = 'empty-note';
    p.textContent = 'Пока нет любимых треков — нажми ♡ на треке.';
    container.appendChild(p);
    return;
  }

  favTracks.forEach(t => container.appendChild(createTrackElement(t)));
  updateFavButtons();
}

/* ============================================================
   ГЛАВНАЯ: ДЛЯ ВАС / ПОПУЛЯРНОЕ / ТОП АРТИСТОВ
   ============================================================ */
function renderHomeSections() {
  const forYouEl = document.getElementById('home-for-you');
  const popularEl = document.getElementById('home-popular');
  if (!forYouEl || !popularEl) return;

  const sortedByPlays = [...ALL_TRACKS].sort((a, b) => (b.plays || 0) - (a.plays || 0));
  popularEl.innerHTML = '';
  sortedByPlays.forEach(t => popularEl.appendChild(createTrackElement(t)));

  const played = JSON.parse(localStorage.getItem('hostor_stats_tracks') || '[]');
  const likedArtists = new Set();
  ALL_TRACKS.forEach(t => {
    if (favoriteSlugs.has(t.slug) || played.includes(t.slug)) {
      likedArtists.add(t.artistId);
    }
  });

  let recs = ALL_TRACKS.filter(t => likedArtists.has(t.artistId));
  if (!recs.length) recs = sortedByPlays;
  recs = [...recs].sort((a, b) => (b.plays || 0) - (a.plays || 0));

  forYouEl.innerHTML = '';
  recs.forEach(t => forYouEl.appendChild(createTrackElement(t)));

  updateFavButtons();
}

function renderPopularArtists() {
  const container = document.getElementById('home-top-artists');
  if (!container) return;
  container.innerHTML = '';

  const artistsMap = new Map();

  document.querySelectorAll('#artists-grid .artist-circle').forEach(el => {
    const id = el.dataset.artistId;
    if (!id) return;
    artistsMap.set(id, {
      id,
      name: el.querySelector('.artist-circle-name')?.textContent || id,
      img: el.querySelector('img')?.getAttribute('src') || ''
    });
  });

  const list = [...artistsMap.values()].map(a => ({
    ...a,
    plays: getArtistPlays(a.id)
  })).sort((a, b) => b.plays - a.plays);

  list.forEach(a => {
    const btn = document.createElement('button');
    btn.className = 'artist-circle';
    btn.dataset.artistId = a.id;
    btn.innerHTML = `
      <img src="${a.img}" alt="${a.name}">
      <span class="artist-circle-name">${a.name}</span>
      <span class="artist-circle-sub">${formatNumber(a.plays)}</span>
    `;
    container.appendChild(btn);
  });
}

/* ============================================================
   РАДИО (просто в блоке на главной, без шторок)
   ============================================================ */
const DEFAULT_STATIONS = [
  { name: 'Рекорд (пример ссылки)', url: 'https://radio.example.com/stream.mp3' }
];
let radioStations = [];

async function loadRadioStations() {
  const local = JSON.parse(localStorage.getItem('hostor_radio') || '[]');
  radioStations = [...DEFAULT_STATIONS, ...local];

  try {
    const { data } = await sb.from('radio_stations').select('name, stream_url').eq('is_active', true);
    if (Array.isArray(data) && data.length) {
      radioStations = data.map(r => ({ name: r.name, url: r.stream_url }));
    }
  } catch (_) {}

  renderRadioList();
}

function renderRadioList() {
  const container = document.getElementById('home-radio-list');
  if (!container) return;
  container.innerHTML = '';

  radioStations.forEach(st => {
    const btn = document.createElement('button');
    btn.className = 'radio-item';
    btn.type = 'button';
    if (isRadioMode && currentRadio?.url === st.url) btn.classList.add('is-playing');
    btn.innerHTML = `<span>${st.name}</span><span>▶ LIVE</span>`;
    btn.addEventListener('click', () => playRadio(st));
    container.appendChild(btn);
  });
}

function playRadio(station) {
  if (!station?.url) return;
  isRadioMode = true;
  currentRadio = station;
  currentTrack = null;
  currentTrackSlug = null;

  audio.src = station.url;
  audio.play().catch(() => {});

  player.classList.add('is-visible', 'is-radio-mode');
  nameEl.textContent = station.name;
  nameBigEl.textContent = station.name;
  artistEl.textContent = 'Радио · LIVE';
  artistBigEl.textContent = 'Радио · LIVE';
  coverEl.src = 'hostor.jfif';
  coverBigEl.src = 'hostor.jfif';

  fill.style.width = '0%';
  timeCur.textContent = 'LIVE';
  timeDur.textContent = '';

  renderLyrics([]);
  renderRadioList();
}

document.getElementById('radio-add-form')?.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = document.getElementById('radio-custom-name').value.trim();
  const url  = document.getElementById('radio-custom-url').value.trim();
  if (!name || !url) return;

  const local = JSON.parse(localStorage.getItem('hostor_radio') || '[]');
  local.push({ name, url });
  localStorage.setItem('hostor_radio', JSON.stringify(local));
  radioStations.push({ name, url });
  renderRadioList();
  e.target.reset();
});

/* ============================================================
   СТАТИСТИКА ПРОФИЛЯ
   ============================================================ */
let secondCounter = null;

function updateProfileStats() {
  const played = JSON.parse(localStorage.getItem('hostor_stats_tracks') || '[]');
  const secs   = parseInt(localStorage.getItem('hostor_stats_seconds') || '0', 10);

  const tEl = document.getElementById('stat-tracks');
  const mEl = document.getElementById('stat-minutes');
  const lEl = document.getElementById('stat-listeners');

  if (tEl) tEl.textContent = played.length;
  if (mEl) mEl.textContent = Math.floor(secs / 60);
  if (lEl) lEl.textContent = formatNumber(getTotalPlays());

  renderFavoritesList();
}

document.getElementById('profile-reset')?.addEventListener('click', () => {
  if (!confirm('Сбросить локальную статистику?')) return;
  ['hostor_stats_tracks', 'hostor_stats_seconds', 'hostor_favorites'].forEach(k => localStorage.removeItem(k));
  favoriteSlugs.clear();
  updateFavButtons();
  updateProfileStats();
  renderHomeSections();
});

/* ============================================================
   АВТОРИЗАЦИЯ (Supabase)
   ============================================================ */
const authCard      = document.getElementById('auth-card');
const profileCard   = document.getElementById('profile-card');
const profileStats  = document.getElementById('profile-stats');
const profileNameEl = document.getElementById('profile-name');
const profileSubEl  = document.getElementById('profile-sub');
const logoutBtn     = document.getElementById('logout-btn');

const sidebarChip   = document.getElementById('sidebar-user-chip');
const sidebarName   = document.getElementById('sidebar-user-name');
const sidebarSub    = document.getElementById('sidebar-user-sub');

const tabLogin      = document.getElementById('tab-login');
const tabRegister   = document.getElementById('tab-register');
const formLogin     = document.getElementById('form-login');
const formRegister  = document.getElementById('form-register');
const loginError    = document.getElementById('login-error');
const regError      = document.getElementById('reg-error');

const artistCtaCard = document.getElementById('artist-cta-card');
const goArtistBtn   = document.getElementById('go-my-artist-btn');

let currentUser = null;

function getUserFromSession(session) {
  if (!session?.user) return null;
  const u = session.user;
  return {
    id: u.id,
    name: u.user_metadata?.name || 'Пользователь',
    email: u.email
  };
}

async function checkIsArtist(userId) {
  if (!userId) return null;
  try {
    const { data } = await sb
      .from('artists')
      .select('slug, name')
      .eq('user_id', userId)
      .maybeSingle();
    return data || null;
  } catch (_) {
    return null;
  }
}

async function applyAuthUI() {
  if (currentUser) {
    authCard.hidden = true;
    profileCard.hidden = false;
    profileStats.hidden = false;
    artistCtaCard.hidden = false;

    profileNameEl.textContent = currentUser.name;
    profileSubEl.textContent = currentUser.email;

    sidebarName.textContent = currentUser.name;
    sidebarSub.textContent = 'Аккаунт hostor';

    const artist = await checkIsArtist(currentUser.id);
    if (artist) {
      goArtistBtn.hidden = false;
      goArtistBtn.dataset.slug = artist.slug;
    } else {
      goArtistBtn.hidden = true;
    }
  } else {
    authCard.hidden = false;
    profileCard.hidden = true;
    profileStats.hidden = true;
    artistCtaCard.hidden = true;

    sidebarName.textContent = 'Гость';
    sidebarSub.textContent = 'Войти в аккаунт';
  }
  updateProfileStats();
}

goArtistBtn?.addEventListener('click', () => {
  const slug = goArtistBtn.dataset.slug;
  if (!slug) return;
  switchView('artists');
  showArtistDetail(slug);
});

function switchAuthTab(tab) {
  const isLogin = tab === 'login';
  tabLogin.classList.toggle('is-active', isLogin);
  tabRegister.classList.toggle('is-active', !isLogin);
  formLogin.hidden = !isLogin;
  formRegister.hidden = isLogin;
  loginError.textContent = '';
  regError.textContent = '';
}

tabLogin?.addEventListener('click', () => switchAuthTab('login'));
tabRegister?.addEventListener('click', () => switchAuthTab('register'));

formLogin?.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginError.textContent = '';
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    currentUser = getUserFromSession(data.session);
    await applyAuthUI();
    formLogin.reset();
  } catch (err) {
    loginError.textContent = err.message || 'Ошибка входа';
  }
});

formRegister?.addEventListener('submit', async (e) => {
  e.preventDefault();
  regError.textContent = '';
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;

  try {
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { name } }
    });
    if (error) throw error;

    if (data.session) {
      currentUser = getUserFromSession(data.session);
      await applyAuthUI();
      formRegister.reset();
    } else {
      regError.textContent = 'Аккаунт создан. Подтверди почту или войди.';
    }
  } catch (err) {
    regError.textContent = err.message || 'Ошибка регистрации';
  }
});

logoutBtn?.addEventListener('click', async () => {
  await sb.auth.signOut();
  currentUser = null;
  await applyAuthUI();
});

sidebarChip?.addEventListener('click', () => switchView('profile'));

async function initAuth() {
  const { data } = await sb.auth.getSession();
  currentUser = getUserFromSession(data.session);
  await applyAuthUI();

  sb.auth.onAuthStateChange(async (_event, session) => {
    currentUser = getUserFromSession(session);
    await applyAuthUI();
    loadFavorites();
  });
}

/* ============================================================
   УТИЛИТЫ
   ============================================================ */
function fmt(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function setPlayIcons(playing) {
  const icon = playing ? '❚❚' : '▶';
  playBtns.forEach(btn => { btn.textContent = icon; });
}

/* ============================================================
   ТЕКСТ ПЕСНИ (LRC)
   ============================================================ */
function parseLRC(text) {
  const lines = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
    if (match) {
      const time = parseInt(match[1], 10) * 60 + parseFloat(match[2]);
      lines.push({ time, text: match[3].trim() });
    }
  }
  return lines;
}

function renderLyrics(lines) {
  lyricsScroll.innerHTML = '';
  if (!lines.length) {
    const p = document.createElement('p');
    p.className = 'lyric-empty';
    p.textContent = 'Текст песни пока не добавлен';
    lyricsScroll.appendChild(p);
    return;
  }
  lines.forEach((line) => {
    const p = document.createElement('p');
    p.className = 'lyric-line';
    p.textContent = line.text || '…';
    p.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isRadioMode) return;
      audio.currentTime = line.time;
      if (audio.paused) audio.play();
    });
    lyricsScroll.appendChild(p);
  });
}

function scrollToLine(idx) {
  const lineEls = lyricsScroll.querySelectorAll('.lyric-line');
  const el = lineEls[idx];
  if (!el) return;
  const containerRect = lyricsScroll.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const offset = elRect.top - containerRect.top;
  const target = lyricsScroll.scrollTop + offset - lyricsScroll.clientHeight / 2 + el.clientHeight / 2;
  lyricsScroll.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
}

function updateLyricState() {
  if (!currentLyrics.length || isRadioMode) return;
  const t = audio.currentTime;
  let active = -1;
  for (let i = 0; i < currentLyrics.length; i++) {
    if (currentLyrics[i].time <= t) active = i;
    else break;
  }
  if (active === lastActiveLine) return;
  lastActiveLine = active;

  const lineEls = lyricsScroll.querySelectorAll('.lyric-line');
  lineEls.forEach((el, i) => {
    el.classList.toggle('is-active', i === active);
    el.classList.toggle('is-past', active >= 0 && i < active);
  });

  if (player.classList.contains('is-expanded') && active >= 0) scrollToLine(active);
}

/* ============================================================
   ЗАГРУЗКА ТРЕКА
   ============================================================ */
function loadTrack(track, autoplay = true) {
  isRadioMode = false;
  currentRadio = null;
  player.classList.remove('is-radio-mode');

  currentTrack = track;
  currentTrackSlug = track.slug;
  currentPlayCounted = false;

  audio.src = track.src;

  nameEl.textContent = track.title;
  nameBigEl.textContent = track.title;
  artistEl.textContent = track.artist;
  artistBigEl.textContent = track.artist;

  if (track.cover) {
    coverEl.src = track.cover;
    coverBigEl.src = track.cover;
  }

  document.querySelectorAll('.track').forEach(t =>
    t.classList.toggle('is-active', t.dataset.trackSlug === track.slug)
  );

  const lyrEl = track.lyricsId ? document.getElementById(track.lyricsId) : null;
  currentLyrics = lyrEl ? parseLRC(lyrEl.textContent) : [];
  lastActiveLine = -1;
  renderLyrics(currentLyrics);
  lyricsScroll.scrollTop = 0;

  player.classList.add('is-visible');

  if (autoplay) {
    audio.play()
      .then(() => setPlayIcons(true))
      .catch(() => setPlayIcons(false));
  }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('.track');
  if (!el) return;
  if (e.target.closest('.track-fav')) return;

  const slug = el.dataset.trackSlug;
  const track = getTrackBySlug(slug);
  if (!track) return;

  if (currentTrack && currentTrack.slug === track.slug && !isRadioMode) {
    audio.paused ? audio.play() : audio.pause();
  } else {
    loadTrack(track);
  }
});

playBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!audio.src) return;
    audio.paused ? audio.play() : audio.pause();
  });
});

function toggleExpand(force) {
  const next = typeof force === 'boolean' ? force : !player.classList.contains('is-expanded');
  player.classList.toggle('is-expanded', next);
  if (next && lastActiveLine >= 0) {
    requestAnimationFrame(() => scrollToLine(lastActiveLine));
  }
}

playerBar.addEventListener('click', () => toggleExpand());
lyricsToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleExpand();
});

bar.addEventListener('click', (e) => {
  e.stopPropagation();
  if (isRadioMode || !audio.duration) return;
  const rect = bar.getBoundingClientRect();
  const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
  audio.currentTime = ratio * audio.duration;
});

document.getElementById('home-play-btn')?.addEventListener('click', () => {
  const first = ALL_TRACKS.find(t => t.artistId === 'basta') || ALL_TRACKS[0];
  if (!first) return;
  if (currentTrack?.slug === first.slug && !isRadioMode) {
    if (audio.paused) audio.play();
  } else {
    loadTrack(first);
  }
});

/* ============================================================
   АУДИО-СОБЫТИЯ
   ============================================================ */
audio.addEventListener('playing', () => {
  setPlayIcons(true);
  if (!secondCounter) {
    secondCounter = setInterval(() => {
      const s = parseInt(localStorage.getItem('hostor_stats_seconds') || '0', 10);
      localStorage.setItem('hostor_stats_seconds', String(s + 1));
    }, 1000);
  }
});

audio.addEventListener('play', () => {
  setPlayIcons(true);
  if (!isRadioMode && audio.currentTime < 1) {
    currentPlayCounted = false;
  }
});

audio.addEventListener('pause', () => {
  setPlayIcons(false);
  if (secondCounter) {
    clearInterval(secondCounter);
    secondCounter = null;
  }
});

audio.addEventListener('ended', () => {
  setPlayIcons(false);
  if (secondCounter) {
    clearInterval(secondCounter);
    secondCounter = null;
  }
  fill.style.width = '0%';
  timeCur.textContent = '0:00';
});

audio.addEventListener('timeupdate', () => {
  if (isRadioMode) {
    timeCur.textContent = 'LIVE';
    timeDur.textContent = '';
    return;
  }

  const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
  fill.style.width = pct + '%';
  timeCur.textContent = fmt(audio.currentTime);
  updateLyricState();

  if (
    currentTrack &&
    !currentPlayCounted &&
    isFinite(audio.duration) &&
    audio.duration > 10 &&
    audio.currentTime / audio.duration >= FULL_LISTEN_RATIO
  ) {
    currentPlayCounted = true;
    recordFullPlay(currentTrack);
    updateProfileStats();
  }
});

audio.addEventListener('loadedmetadata', () => {
  if (isRadioMode) return;
  timeDur.textContent = fmt(audio.duration);
});

/* ============================================================
   СТАРТ
   ============================================================ */
collectTracksFromDOM();
updateAllPlaysUI();
updateProfileStats();
renderHomeSections();
renderPopularArtists();
loadRadioStations();
loadFavorites();
loadPlaysFromSupabase();
initAuth();

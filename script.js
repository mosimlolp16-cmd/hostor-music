/* ============================================================
   SUPABASE
   ============================================================ */
const SUPABASE_URL      = 'https://kgfgupvzqqlbcblophyz.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_JLT0q8awwB2RqS7MMhY98A_c_lM0RzV';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* ============================================================
   GROQ AI
   ============================================================ */
const GROQ_API_KEY = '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';
const GROQ_MODEL   = 'llama-3.3-70b-versatile';

/* ============================================================
   DOM
   ============================================================ */
const audio         = document.getElementById('mu-game');
const player        = document.getElementById('player');
const playerBar     = document.getElementById('player-bar');
const playBtns      = document.querySelectorAll('.play-btn');
const nameEl        = document.getElementById('name-audio');
const nameBigEl     = document.getElementById('name-audio-big');
const artistEl      = document.getElementById('artist-audio');
const artistBigEl   = document.getElementById('artist-audio-big');
const coverEl       = document.getElementById('aidi');
const coverBigEl    = document.getElementById('aidi-big');
const bar           = document.querySelector('.one-audio');
const fill          = document.querySelector('.one-audio-fill');
const timeCur       = document.querySelector('.time.current');
const timeDur       = document.querySelector('.time.duration');

const lyricsScroll  = document.getElementById('lyrics-scroll');
const lyricsToggle  = document.getElementById('lyrics-toggle');
const fsCloseBtn    = document.getElementById('fs-close-btn');
const fsFavBtn      = document.getElementById('fs-fav-btn');
const fsBar         = document.getElementById('fs-bar');
const fsBarFill     = document.getElementById('fs-bar-fill');
const fsTimeCur     = document.getElementById('fs-time-cur');
const fsTimeDur     = document.getElementById('fs-time-dur');
const fsBackdropImg = document.getElementById('fs-backdrop-img');

const navItems      = document.querySelectorAll('.nav-item');
const views         = document.querySelectorAll('.view');
const artistsGrid   = document.getElementById('artists-grid');
const artistDetails = document.querySelectorAll('.artist-detail');

let currentTrack     = null;
let currentTrackSlug = null;
let currentLyrics    = [];
let lastActiveLine   = -1;

const FULL_LISTEN_RATIO = 0.85;
let currentPlayCounted  = false;

let rafLyricsId     = null;
let lastLyricTick   = 0;
const backdropCache = new Map();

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
  const seen = new Set();

  document.querySelectorAll('.track').forEach(el => {
    const slug = el.dataset.trackSlug || el.dataset.src || el.dataset.title;
    if (!slug || seen.has(slug)) return;
    seen.add(slug);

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
    <img class="track-cover" src="${track.cover || ''}" alt="" loading="lazy">
    <div class="track-info">
      <p class="track-name">${track.title}</p>
      <p class="track-artist">${track.artist}</p>
    </div>
    <button class="track-pl-btn" type="button" title="В плейлист">+</button>
    <button class="track-fav" type="button" title="В любимые">♡</button>
    <span class="track-play">▶</span>
  `;
  return div;
}

/* ============================================================
   ЦВЕТА ОБЛОЖКИ + РАЗМЫТЫЙ ФОН
   ============================================================ */
function applyCoverBackdrop(coverUrl) {
  if (!coverUrl) {
    fsBackdropImg.style.backgroundImage = 'none';
    player.style.setProperty('--fs-c1', '#4f46e5');
    player.style.setProperty('--fs-c2', '#be185d');
    return;
  }

  fsBackdropImg.style.backgroundImage = `url("${coverUrl}")`;

  if (backdropCache.has(coverUrl)) {
    const { c1, c2 } = backdropCache.get(coverUrl);
    player.style.setProperty('--fs-c1', c1);
    player.style.setProperty('--fs-c2', c2);
    return;
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try {
      const size = 8;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);

      let r1 = 0, g1 = 0, b1 = 0;
      let r2 = 0, g2 = 0, b2 = 0;
      let count = 0;

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (lum < 16) continue;

        r1 += r; g1 += g; b1 += b;
        if (count % 2 === 0) {
          r2 += r; g2 += g; b2 += b;
        }
        count++;
      }

      let c1 = '#3b82f6';
      let c2 = '#ec4899';
      if (count > 0) {
        c1 = `rgb(${Math.round(r1 / count)}, ${Math.round(g1 / count)}, ${Math.round(b1 / count)})`;
        const half = Math.max(1, Math.floor(count / 2));
        c2 = `rgb(${Math.round(r2 / half)}, ${Math.round(g2 / half)}, ${Math.round(b2 / half)})`;
      }

      backdropCache.set(coverUrl, { c1, c2 });
      player.style.setProperty('--fs-c1', c1);
      player.style.setProperty('--fs-c2', c2);
    } catch (_) {
      const c1 = '#3b82f6';
      const c2 = '#ec4899';
      backdropCache.set(coverUrl, { c1, c2 });
      player.style.setProperty('--fs-c1', c1);
      player.style.setProperty('--fs-c2', c2);
    }
  };
  img.src = coverUrl;
}

/* ============================================================
   ПРОСЛУШИВАНИЯ (Supabase)
   ============================================================ */
function getTrackBySlug(slug) {
  return ALL_TRACKS.find(t => t.slug === slug) || null;
}

function getArtistPlays(artistId) {
  let sum = 0;
  for (let i = 0; i < ALL_TRACKS.length; i++) {
    if (ALL_TRACKS[i].artistId === artistId) {
      sum += (ALL_TRACKS[i].plays || 0);
    }
  }
  return sum;
}

function getTotalPlays() {
  let sum = 0;
  for (let i = 0; i < ALL_TRACKS.length; i++) {
    sum += (ALL_TRACKS[i].plays || 0);
  }
  return sum;
}

function formatNumber(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.', ',') + ' млн';
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace('.', ',') + ' тыс.';
  return String(n);
}

function updateAllPlaysUI() {
  document.querySelectorAll('[data-listeners-for]').forEach(el => {
    const artistId = el.dataset.listenersFor;
    el.textContent = `Прослушиваний за месяц: ${formatNumber(getArtistPlays(artistId))}`;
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
  } catch (err) {
    console.warn('Не удалось загрузить прослушивания:', err.message);
    updateAllPlaysUI();
  }
}

async function recordFullPlay(track) {
  if (!track) return;

  track.plays = (track.plays || 0) + 1;
  updateAllPlaysUI();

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
    const fav = favoriteSlugs.has(slug);
    btn.classList.toggle('is-fav', fav);
    btn.textContent = fav ? '♥' : '♡';
  });

  if (fsFavBtn && currentTrackSlug) {
    const fav = favoriteSlugs.has(currentTrackSlug);
    fsFavBtn.classList.toggle('is-fav', fav);
    fsFavBtn.textContent = fav ? '♥' : '♡';
  }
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

fsFavBtn?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (currentTrackSlug) toggleFavorite(currentTrackSlug);
});

function renderFavoritesList() {
  const container = document.getElementById('favorites-list');
  if (!container) return;

  const frag = document.createDocumentFragment();
  const favTracks = ALL_TRACKS.filter(t => favoriteSlugs.has(t.slug));

  if (!favTracks.length) {
    const p = document.createElement('p');
    p.className = 'empty-note';
    p.textContent = 'Пока нет любимых треков — нажми ♡ на треке.';
    frag.appendChild(p);
  } else {
    favTracks.forEach(t => frag.appendChild(createTrackElement(t)));
  }

  container.innerHTML = '';
  container.appendChild(frag);
  updateFavButtons();
}

/* ============================================================
   ГЛАВНАЯ
   ============================================================ */
function renderHomeSections() {
  const forYouEl = document.getElementById('home-for-you');
  const popularEl = document.getElementById('home-popular');
  if (!forYouEl || !popularEl) return;

  const sortedByPlays = [...ALL_TRACKS].sort((a, b) => (b.plays || 0) - (a.plays || 0));

  const popFrag = document.createDocumentFragment();
  sortedByPlays.forEach(t => popFrag.appendChild(createTrackElement(t)));
  popularEl.innerHTML = '';
  popularEl.appendChild(popFrag);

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

  const forYouFrag = document.createDocumentFragment();
  recs.forEach(t => forYouFrag.appendChild(createTrackElement(t)));
  forYouEl.innerHTML = '';
  forYouEl.appendChild(forYouFrag);

  updateFavButtons();
}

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
  renderPlaylists();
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

function applyAuthUI() {
  if (currentUser) {
    authCard.hidden = true;
    profileCard.hidden = false;
    profileStats.hidden = false;

    profileNameEl.textContent = currentUser.name;
    profileSubEl.textContent = currentUser.email;

    sidebarName.textContent = currentUser.name;
    sidebarSub.textContent = 'Аккаунт hostor';
  } else {
    authCard.hidden = false;
    profileCard.hidden = true;
    profileStats.hidden = true;

    sidebarName.textContent = 'Гость';
    sidebarSub.textContent = 'Войти в аккаунт';
  }
  updateProfileStats();
}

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
    applyAuthUI();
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
      applyAuthUI();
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
  applyAuthUI();
});

sidebarChip?.addEventListener('click', () => switchView('profile'));

async function initAuth() {
  const { data } = await sb.auth.getSession();
  currentUser = getUserFromSession(data.session);
  applyAuthUI();

  sb.auth.onAuthStateChange((_event, session) => {
    currentUser = getUserFromSession(session);
    applyAuthUI();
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
   ТЕКСТ ПЕСНИ (LRC + КАРАОКЕ)
   ============================================================ */
function parseLRC(text) {
  const rawLines = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
    if (match) {
      const time = parseInt(match[1], 10) * 60 + parseFloat(match[2]);
      rawLines.push({ time, text: match[3].trim() });
    }
  }

  return rawLines.map((line, idx) => {
    const next = rawLines[idx + 1];
    let endTime;
    if (next) {
      const diff = next.time - line.time;
      endTime = line.time + Math.min(Math.max(diff, 1.2), 12);
    } else {
      const est = Math.max(3, line.text.length * 0.11);
      endTime = line.time + est;
    }
    return { time: line.time, endTime, text: line.text };
  });
}

function renderLyrics(lines) {
  const frag = document.createDocumentFragment();

  if (!lines.length) {
    const p = document.createElement('p');
    p.className = 'lyric-empty';
    p.textContent = 'Текст песни пока не добавлен';
    frag.appendChild(p);
    lyricsScroll.innerHTML = '';
    lyricsScroll.appendChild(frag);
    return;
  }

  lines.forEach((line) => {
    const p = document.createElement('p');
    p.className = 'lyric-line';

    const words = (line.text || '…').split(/(\s+)/);
    const chars = [];

    words.forEach(part => {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        const space = document.createElement('span');
        space.textContent = ' ';
        p.appendChild(space);
        return;
      }

      const wordSpan = document.createElement('span');
      wordSpan.className = 'k-word';

      for (const ch of part) {
        const charSpan = document.createElement('span');
        charSpan.className = 'k-char';
        charSpan.textContent = ch;
        wordSpan.appendChild(charSpan);
        chars.push(charSpan);
      }
      p.appendChild(wordSpan);
    });

    line._chars = chars;
    line._litIndex = 0;

    p.addEventListener('click', (e) => {
      e.stopPropagation();
      audio.currentTime = line.time + 0.01;
      if (audio.paused) audio.play();
    });

    frag.appendChild(p);
  });

  lyricsScroll.innerHTML = '';
  lyricsScroll.appendChild(frag);
}

function scrollToLine(idx) {
  const el = lyricsScroll.children[idx];
  if (!el) return;

  const containerRect = lyricsScroll.getBoundingClientRect();
  const elRect = el.getBoundingClientRect();
  const offset = elRect.top - containerRect.top;
  const target =
    lyricsScroll.scrollTop +
    offset -
    lyricsScroll.clientHeight / 2 +
    el.clientHeight / 2;

  lyricsScroll.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
}

function updateActiveLine() {
  if (!currentLyrics.length) return;

  const t = audio.currentTime;
  let active = -1;

  for (let i = 0; i < currentLyrics.length; i++) {
    if (currentLyrics[i].time <= t) active = i;
    else break;
  }

  if (active === lastActiveLine) return;
  lastActiveLine = active;

  const lineEls = lyricsScroll.children;
  for (let i = 0; i < lineEls.length; i++) {
    const el = lineEls[i];
    if (!el.classList) continue;
    el.classList.toggle('is-active', i === active);
    el.classList.toggle('is-past', active >= 0 && i < active);
  }

  if (player.classList.contains('is-expanded') && active >= 0) {
    scrollToLine(active);
  }
}

function updateActiveChars() {
  const active = lastActiveLine;
  if (active < 0 || !currentLyrics[active]) return;

  const line = currentLyrics[active];
  const chars = line._chars;
  if (!chars || !chars.length) return;

  const span = Math.max(0.5, line.endTime - line.time);
  const progress = Math.min(1, Math.max(0, (audio.currentTime - line.time) / span));
  const litTarget = Math.round(progress * chars.length);

  if (line._litIndex === litTarget) return;

  while (line._litIndex < litTarget) {
    chars[line._litIndex].classList.add('is-lit');
    line._litIndex++;
  }
  while (line._litIndex > litTarget) {
    line._litIndex--;
    chars[line._litIndex].classList.remove('is-lit');
  }
}

function startLyricsLoop() {
  if (rafLyricsId) return;
  lastLyricTick = 0;

  function tick(now) {
    if (!audio.paused && player.classList.contains('is-expanded')) {
      if (now - lastLyricTick >= 50) {
        lastLyricTick = now;
        updateActiveChars();
      }
      rafLyricsId = requestAnimationFrame(tick);
    } else {
      rafLyricsId = null;
    }
  }
  rafLyricsId = requestAnimationFrame(tick);
}

function stopLyricsLoop() {
  if (rafLyricsId) {
    cancelAnimationFrame(rafLyricsId);
    rafLyricsId = null;
  }
}

/* ============================================================
   ЗАГРУЗКА ТРЕКА
   ============================================================ */
function loadTrack(track, autoplay = true) {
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

  applyCoverBackdrop(track.cover);

  document.querySelectorAll('.track').forEach(t =>
    t.classList.toggle('is-active', t.dataset.trackSlug === track.slug)
  );

  const lyrEl = track.lyricsId ? document.getElementById(track.lyricsId) : null;
  currentLyrics = lyrEl ? parseLRC(lyrEl.textContent) : [];
  lastActiveLine = -1;
  renderLyrics(currentLyrics);
  lyricsScroll.scrollTop = 0;

  player.classList.add('is-visible');
  updateFavButtons();

  if (autoplay) {
    audio.play()
      .then(() => setPlayIcons(true))
      .catch(() => setPlayIcons(false));
  }
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('.track');
  if (!el) return;
  if (e.target.closest('.track-fav') || e.target.closest('.track-pl-btn')) return;

  const slug = el.dataset.trackSlug;
  const track = getTrackBySlug(slug);
  if (!track) return;

  if (currentTrack && currentTrack.slug === track.slug) {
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

  if (next) {
    document.body.style.overflow = 'hidden';
    if (lastActiveLine >= 0) {
      requestAnimationFrame(() => scrollToLine(lastActiveLine));
    }
    if (!audio.paused) startLyricsLoop();
  } else {
    document.body.style.overflow = '';
    stopLyricsLoop();
  }
}

playerBar.addEventListener('click', () => toggleExpand(true));
lyricsToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleExpand(true);
});
fsCloseBtn?.addEventListener('click', () => toggleExpand(false));

bar.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!audio.duration) return;
  const rect = bar.getBoundingClientRect();
  const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
  audio.currentTime = ratio * audio.duration;
});

fsBar?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (!audio.duration) return;
  const rect = fsBar.getBoundingClientRect();
  const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
  audio.currentTime = ratio * audio.duration;
});

document.getElementById('home-play-btn')?.addEventListener('click', () => {
  const first = ALL_TRACKS.find(t => t.artistId === 'basta') || ALL_TRACKS[0];
  if (!first) return;
  if (currentTrack?.slug === first.slug) {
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
  if (player.classList.contains('is-expanded')) startLyricsLoop();

  if (!secondCounter) {
    secondCounter = setInterval(() => {
      const s = parseInt(localStorage.getItem('hostor_stats_seconds') || '0', 10);
      localStorage.setItem('hostor_stats_seconds', String(s + 1));
    }, 1000);
  }
});

audio.addEventListener('play', () => {
  setPlayIcons(true);
  if (player.classList.contains('is-expanded')) startLyricsLoop();
  if (audio.currentTime < 1) {
    currentPlayCounted = false;
  }
});

audio.addEventListener('pause', () => {
  setPlayIcons(false);
  stopLyricsLoop();
  if (secondCounter) {
    clearInterval(secondCounter);
    secondCounter = null;
  }
});

audio.addEventListener('ended', () => {
  setPlayIcons(false);
  stopLyricsLoop();
  if (secondCounter) {
    clearInterval(secondCounter);
    secondCounter = null;
  }
  fill.style.width = '0%';
  fsBarFill.style.width = '0%';
  timeCur.textContent = '0:00';
  fsTimeCur.textContent = '0:00';
});

audio.addEventListener('timeupdate', () => {
  const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
  fill.style.width = pct + '%';
  fsBarFill.style.width = pct + '%';

  const formattedCur = fmt(audio.currentTime);
  timeCur.textContent = formattedCur;
  fsTimeCur.textContent = formattedCur;

  updateActiveLine();
  if (player.classList.contains('is-expanded')) {
    updateActiveChars();
  }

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
  const formattedDur = fmt(audio.duration);
  timeDur.textContent = formattedDur;
  fsTimeDur.textContent = formattedDur;
});

/* ============================================================
   ПЛЕЙЛИСТЫ + HOSTOR AI
   ============================================================ */
let playlists = JSON.parse(localStorage.getItem('hostor_playlists') || '[]');

function savePlaylists() {
  localStorage.setItem('hostor_playlists', JSON.stringify(playlists));
}

function renderPlaylists() {
  const grid = document.getElementById('playlists-grid');
  if (!grid) return;
  grid.innerHTML = '';

  if (!playlists.length) {
    const p = document.createElement('p');
    p.className = 'empty-note';
    p.textContent = 'Плейлистов пока нет. Создай вручную или попроси hostor - ai.';
    grid.appendChild(p);
    return;
  }

  playlists.forEach((pl) => {
    const card = document.createElement('div');
    card.className = 'playlist-card';
    card.innerHTML = `
      <div class="playlist-card-name">${pl.name}</div>
      <div class="playlist-card-meta">${pl.tracks.length} трек(ов) · нажми чтобы слушать</div>
    `;
    card.addEventListener('click', () => {
      if (!pl.tracks.length) return;
      const first = getTrackBySlug(pl.tracks[0]);
      if (first) loadTrack(first);
    });
    grid.appendChild(card);
  });
}

function createPlaylist(name, trackSlugs = []) {
  const cleanName = (name || 'Новый плейлист').trim();
  if (!cleanName) return;

  const existing = playlists.find(p => p.name.toLowerCase() === cleanName.toLowerCase());
  if (existing) {
    existing.tracks = Array.from(new Set([...existing.tracks, ...trackSlugs]));
  } else {
    playlists.push({ id: 'pl-' + Date.now(), name: cleanName, tracks: [...trackSlugs] });
  }
  savePlaylists();
  renderPlaylists();
}

document.getElementById('create-empty-playlist-btn')?.addEventListener('click', () => {
  const input = document.getElementById('new-playlist-name');
  const name = input?.value.trim();
  if (!name) return;
  createPlaylist(name, []);
  input.value = '';
});

document.addEventListener('click', (e) => {
  const plBtn = e.target.closest('.track-pl-btn');
  if (plBtn) {
    e.stopPropagation();
    const trackEl = plBtn.closest('.track');
    const slug = trackEl?.dataset.trackSlug;
    if (!slug) return;
    const plName = prompt('В какой плейлист добавить? (название)', 'Мой плейлист');
    if (!plName) return;
    createPlaylist(plName, [slug]);
  }
});

const aiModal    = document.getElementById('ai-modal');
const aiBackdrop = document.getElementById('ai-modal-backdrop');
const openAiBtn  = document.getElementById('open-ai-btn');
const closeAiBtn = document.getElementById('ai-close-btn');
const aiMessages = document.getElementById('ai-messages');
const aiForm     = document.getElementById('ai-form');
const aiInput    = document.getElementById('ai-input');
const aiSendBtn  = document.getElementById('ai-send-btn');

let aiHistory = [];

function openAiModal() {
  aiModal?.classList.add('is-open');
  aiModal?.setAttribute('aria-hidden', 'false');
  setTimeout(() => aiInput?.focus(), 50);
}

function closeAiModal() {
  aiModal?.classList.remove('is-open');
  aiModal?.setAttribute('aria-hidden', 'true');
}

openAiBtn?.addEventListener('click', openAiModal);
closeAiBtn?.addEventListener('click', closeAiModal);
aiBackdrop?.addEventListener('click', closeAiModal);

document.querySelectorAll('.ai-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    if (!aiInput) return;
    aiInput.value = chip.dataset.prompt || chip.textContent.trim();
    aiForm?.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
  });
});

function appendAiMessage(text, role = 'bot', actions = []) {
  if (!aiMessages) return;
  const div = document.createElement('div');
  div.className = 'ai-msg ' + (role === 'user' ? 'ai-msg-user' : 'ai-msg-bot');
  div.textContent = text;

  if (actions.length) {
    const row = document.createElement('div');
    row.className = 'ai-msg-actions';
    actions.forEach(act => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-action-btn';
      btn.textContent = act.label;
      btn.addEventListener('click', act.onClick);
      row.appendChild(btn);
    });
    div.appendChild(row);
  }

  aiMessages.appendChild(div);
  aiMessages.scrollTop = aiMessages.scrollHeight;
}

function buildCatalogForAI() {
  return ALL_TRACKS.map(t => {
    const lyrEl = t.lyricsId ? document.getElementById(t.lyricsId) : null;
    const lyricsText = lyrEl
      ? lyrEl.textContent.replace(/\[[^\]]+\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 450)
      : '';
    return {
      slug: t.slug,
      title: t.title,
      artist: t.artist,
      lyrics: lyricsText
    };
  });
}

async function askGroqAI(userText) {
  const catalog = buildCatalogForAI();
  const favTitles = [...favoriteSlugs].map(s => {
    const tr = getTrackBySlug(s);
    return tr ? `${tr.title} — ${tr.artist} (${tr.slug})` : s;
  });

  const systemPrompt = `
Ты — hostor AI, музыкальный ассистент сайта hostor.
Отвечай на русском, коротко и по делу.
Задачи:
1) Подбирать треки из каталога сайта по настроению, описанию, смыслу или тексту песни.
2) Собирать плейлисты (по настроению или из любимых треков пользователя).

Каталог треков сайта (JSON):
${JSON.stringify(catalog)}

Любимые треки пользователя:
${JSON.stringify(favTitles)}

Верни СТРОГО JSON без markdown:
{
  "reply": "текст ответа пользователю",
  "track_slugs": ["slug1", "slug2"],
  "playlist_name": "название плейлиста или null",
  "playlist_tracks": ["slug1", "slug2"]
}
Используй ТОЛЬКО slug из каталога сайта.
`.trim();

  const messages = [
    { role: 'system', content: systemPrompt },
    ...aiHistory.slice(-6),
    { role: 'user', content: userText }
  ];

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + GROQ_API_KEY
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages,
      temperature: 0.6,
      response_format: { type: 'json_object' }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error('Groq API: ' + res.status + ' ' + errText);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '{}';
  return JSON.parse(content);
}

aiForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = aiInput?.value.trim();
  if (!text) return;

  appendAiMessage(text, 'user');
  aiHistory.push({ role: 'user', content: text });
  aiInput.value = '';
  if (aiSendBtn) aiSendBtn.disabled = true;

  const loadingMsg = document.createElement('div');
  loadingMsg.className = 'ai-msg ai-msg-bot';
  loadingMsg.textContent = 'hostor - ai думает...';
  aiMessages.appendChild(loadingMsg);
  aiMessages.scrollTop = aiMessages.scrollHeight;

  try {
    const result = await askGroqAI(text);
    loadingMsg.remove();

    const reply = result.reply || 'Вот что я нашёл:';
    aiHistory.push({ role: 'assistant', content: reply });

    const actions = [];

    const slugs = Array.isArray(result.track_slugs) ? result.track_slugs : [];
    const validTracks = slugs.map(s => getTrackBySlug(s)).filter(Boolean);

    if (validTracks.length) {
      actions.push({
        label: '▶ Слушать подборку',
        onClick: () => {
          loadTrack(validTracks[0]);
          closeAiModal();
        }
      });
    }

    if (result.playlist_name && Array.isArray(result.playlist_tracks) && result.playlist_tracks.length) {
      const plTracks = result.playlist_tracks
        .map(s => getTrackBySlug(s))
        .filter(Boolean)
        .map(t => t.slug);

      actions.push({
        label: `＋ Сохранить плейлист «${result.playlist_name}»`,
        onClick: () => {
          createPlaylist(result.playlist_name, plTracks);
          closeAiModal();
          switchView('profile');
        }
      });

      if (plTracks.length) {
        actions.push({
          label: '▶ Включить этот плейлист',
          onClick: () => {
            const first = getTrackBySlug(plTracks[0]);
            if (first) loadTrack(first);
            closeAiModal();
          }
        });
      }
    }

    appendAiMessage(reply, 'bot', actions);
  } catch (err) {
    loadingMsg.remove();
    appendAiMessage('Ошибка AI: ' + (err.message || 'не удалось получить ответ'), 'bot');
    console.error(err);
  } finally {
    if (aiSendBtn) aiSendBtn.disabled = false;
  }
});

/* ============================================================
   СТАРТ
   ============================================================ */
collectTracksFromDOM();
updateAllPlaysUI();
updateProfileStats();
renderHomeSections();
renderPlaylists();
loadFavorites();
loadPlaysFromSupabase();
initAuth();

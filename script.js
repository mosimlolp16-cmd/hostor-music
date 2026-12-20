/* ============================================================
   SUPABASE (URL очищен от /rest/v1, ключ вставлен)
   ============================================================ */
const SUPABASE_URL      = 'https://kgfgupvzqqlbcblophyz.supabase.co'.replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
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
const tracks       = document.querySelectorAll('.track');
const lyricsScroll = document.getElementById('lyrics-scroll');
const lyricsToggle = document.getElementById('lyrics-toggle');
const navItems     = document.querySelectorAll('.nav-item');
const views        = document.querySelectorAll('.view');
const artistsGrid  = document.getElementById('artists-grid');
const artistCircles= document.querySelectorAll('.artist-circle');
const artistDetails= document.querySelectorAll('.artist-detail');
const artistBacks  = document.querySelectorAll('.artist-back');

let currentTrack   = null;
let currentLyrics  = [];
let lastActiveLine = -1;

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

navItems.forEach(item => {
  item.addEventListener('click', () => switchView(item.dataset.view));
});

document.querySelectorAll('[data-nav]').forEach(btn => {
  btn.addEventListener('click', () => switchView(btn.dataset.nav));
});

/* ============================================================
   АРТИСТЫ: сетка ↔ страница артиста
   ============================================================ */
function showArtistGrid() {
  artistsGrid?.classList.remove('is-hidden');
  artistDetails.forEach(d => d.classList.remove('is-open'));
  const artistsHeader = document.querySelector('.view[data-view="artists"] .view-header');
  if (artistsHeader) artistsHeader.style.display = '';
}

function showArtistDetail(artistId) {
  artistsGrid?.classList.add('is-hidden');
  artistDetails.forEach(d => {
    d.classList.toggle('is-open', d.dataset.artistPage === artistId);
  });
  const artistsHeader = document.querySelector('.view[data-view="artists"] .view-header');
  if (artistsHeader) artistsHeader.style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

artistCircles.forEach(circle => {
  circle.addEventListener('click', () => {
    showArtistDetail(circle.dataset.artistId);
  });
});

artistBacks.forEach(btn => {
  btn.addEventListener('click', () => showArtistGrid());
});

/* ============================================================
   ПРОСЛУШИВАНИЯ ЗА МЕСЯЦ (каждый запуск = +1)
   ============================================================ */
const LISTEN_THRESHOLD_MS = 3000;
let listenTimer = null;

function getMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getArtistId(trackEl) {
  if (trackEl && trackEl.dataset && trackEl.dataset.artistId) {
    return trackEl.dataset.artistId;
  }
  return 'default';
}

function getTrackSrc(trackEl) {
  return trackEl.dataset.src || trackEl.dataset.title || 'unknown';
}

function getTrackListenerKey(trackEl) {
  return `${getArtistId(trackEl)}_${getMonthKey()}_${getTrackSrc(trackEl)}`;
}

function getTrackListeners(trackEl) {
  const key = `hostor_listeners_${getTrackListenerKey(trackEl)}`;
  return parseInt(localStorage.getItem(key) || '0', 10);
}

function addTrackListener(trackEl) {
  const monthKey = getMonthKey();
  const artistId = getArtistId(trackEl);
  const src      = getTrackSrc(trackEl);
  const countKey = `hostor_listeners_${artistId}_${monthKey}_${src}`;

  const current = parseInt(localStorage.getItem(countKey) || '0', 10);
  localStorage.setItem(countKey, String(current + 1));
  return true;
}

function getArtistListeners(artistId) {
  const seen = new Set();
  let total = 0;
  tracks.forEach(t => {
    if (getArtistId(t) !== artistId) return;
    const src = getTrackSrc(t);
    if (seen.has(src)) return;
    seen.add(src);
    total += getTrackListeners(t);
  });
  return total;
}

function getTotalMonthlyListeners() {
  const seen = new Set();
  let total = 0;
  tracks.forEach(t => {
    const key = getTrackListenerKey(t);
    if (seen.has(key)) return;
    seen.add(key);
    total += parseInt(localStorage.getItem(`hostor_listeners_${key}`) || '0', 10);
  });
  return total;
}

function formatListeners(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.', ',') + ' млн';
  if (n >= 1_000)     return (n / 1_000).toFixed(1).replace('.', ',') + ' тыс.';
  return String(n);
}

function formatListenersShort(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace('.', ',') + ' млн';
  if (n >= 1_000)     return (n / 1_000).toFixed(1).replace('.', ',') + ' тыс.';
  return String(n);
}

function updateAllListenerUIs(animateArtistId = null) {
  document.querySelectorAll('[data-listeners-for]').forEach(el => {
    const artistId = el.dataset.listenersFor;
    const count = getArtistListeners(artistId);
    el.textContent = `Прослушиваний за месяц: ${formatListeners(count)}`;
    if (animateArtistId && artistId === animateArtistId) {
      el.classList.remove('is-bump');
      void el.offsetWidth;
      el.classList.add('is-bump');
    }
  });

  document.querySelectorAll('[data-listeners-short-for]').forEach(el => {
    const artistId = el.dataset.listenersShortFor;
    el.textContent = formatListenersShort(getArtistListeners(artistId));
  });

  const statEl = document.getElementById('stat-listeners');
  if (statEl) statEl.textContent = getTotalMonthlyListeners();
}

function scheduleListenCount() {
  if (listenTimer) { clearTimeout(listenTimer); listenTimer = null; }
  if (!currentTrack) return;

  listenTimer = setTimeout(() => {
    listenTimer = null;
    if (audio.paused || !currentTrack) return;
    const artistId = getArtistId(currentTrack);
    if (addTrackListener(currentTrack)) {
      updateAllListenerUIs(artistId);
    }
  }, LISTEN_THRESHOLD_MS);
}

function cancelListenCount() {
  if (listenTimer) { clearTimeout(listenTimer); listenTimer = null; }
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
  if (lEl) lEl.textContent = getTotalMonthlyListeners();
}

function registerPlayedTrack() {
  if (!currentTrack) return;
  const id = getTrackListenerKey(currentTrack);
  const played = JSON.parse(localStorage.getItem('hostor_stats_tracks') || '[]');
  if (!played.includes(id)) {
    played.push(id);
    localStorage.setItem('hostor_stats_tracks', JSON.stringify(played));
  }
}

document.getElementById('profile-reset')?.addEventListener('click', () => {
  if (!confirm('Сбросить всю статистику и прослушивания?')) return;
  Object.keys(localStorage)
    .filter(k => k.startsWith('hostor_'))
    .forEach(k => localStorage.removeItem(k));
  updateAllListenerUIs();
  updateProfileStats();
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
  if (!session || !session.user) return null;
  const u = session.user;
  return {
    id: u.id,
    name: (u.user_metadata && u.user_metadata.name) ? u.user_metadata.name : 'Пользователь',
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
  const elRect        = el.getBoundingClientRect();
  const offset = elRect.top - containerRect.top;
  const target =
    lyricsScroll.scrollTop +
    offset -
    lyricsScroll.clientHeight / 2 +
    el.clientHeight / 2;

  lyricsScroll.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
}

function updateLyricState() {
  if (!currentLyrics.length) return;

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

  if (player.classList.contains('is-expanded') && active >= 0) {
    scrollToLine(active);
  }
}

/* ============================================================
   ЗАГРУЗКА ТРЕКА
   ============================================================ */
function loadTrack(el, autoplay = true) {
  const { src, title, artist, cover, lyrics: lyricsId } = el.dataset;

  currentTrack = el;
  audio.src = src;

  nameEl.textContent      = title || 'Без названия';
  nameBigEl.textContent   = title || 'Без названия';
  artistEl.textContent    = artist || '';
  artistBigEl.textContent = artist || '';

  if (cover) {
    coverEl.src    = cover;
    coverBigEl.src = cover;
  }

  const srcId = getTrackSrc(el);
  tracks.forEach(t => t.classList.toggle('is-active', getTrackSrc(t) === srcId));

  const lyrEl = lyricsId ? document.getElementById(lyricsId) : null;
  currentLyrics  = lyrEl ? parseLRC(lyrEl.textContent) : [];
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

/* ============================================================
   ВЗАИМОДЕЙСТВИЕ
   ============================================================ */
tracks.forEach(el => {
  el.addEventListener('click', () => {
    if (currentTrack && getTrackSrc(currentTrack) === getTrackSrc(el)) {
      if (audio.paused) {
        audio.play();
      } else {
        audio.pause();
      }
    } else {
      loadTrack(el);
    }
  });
});

playBtns.forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!audio.src) return;
    audio.paused ? audio.play() : audio.pause();
  });
});

function toggleExpand(force) {
  const next = typeof force === 'boolean'
    ? force
    : !player.classList.contains('is-expanded');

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
  if (!audio.duration) return;
  const rect = bar.getBoundingClientRect();
  const ratio = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
  audio.currentTime = ratio * audio.duration;
});

document.getElementById('home-play-btn')?.addEventListener('click', () => {
  const firstTrack = document.querySelector('.artist-detail .track');
  if (!firstTrack) return;
  if (currentTrack && getTrackSrc(currentTrack) === getTrackSrc(firstTrack)) {
    if (audio.paused) audio.play();
  } else {
    loadTrack(firstTrack);
  }
});

/* ============================================================
   АУДИО-СОБЫТИЯ
   ============================================================ */
audio.addEventListener('playing', () => {
  setPlayIcons(true);
  scheduleListenCount();
  registerPlayedTrack();

  if (!secondCounter) {
    secondCounter = setInterval(() => {
      const s = parseInt(localStorage.getItem('hostor_stats_seconds') || '0', 10);
      localStorage.setItem('hostor_stats_seconds', String(s + 1));
    }, 1000);
  }
});

audio.addEventListener('play', () => setPlayIcons(true));

audio.addEventListener('pause', () => {
  setPlayIcons(false);
  cancelListenCount();
  if (secondCounter) {
    clearInterval(secondCounter);
    secondCounter = null;
  }
});

audio.addEventListener('ended', () => {
  setPlayIcons(false);
  cancelListenCount();
  if (secondCounter) {
    clearInterval(secondCounter);
    secondCounter = null;
  }
  fill.style.width = '0%';
  timeCur.textContent = '0:00';
});

audio.addEventListener('timeupdate', () => {
  const pct = audio.duration
    ? (audio.currentTime / audio.duration) * 100
    : 0;
  fill.style.width = pct + '%';
  timeCur.textContent = fmt(audio.currentTime);
  updateLyricState();
});

audio.addEventListener('loadedmetadata', () => {
  timeDur.textContent = fmt(audio.duration);
});

/* ============================================================
   СТАРТ
   ============================================================ */
updateAllListenerUIs();
updateProfileStats();
initAuth();

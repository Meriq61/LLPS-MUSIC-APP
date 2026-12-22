// LLPS MUSIC — APP.JS
// Replace the placeholder below with your existing Supabase publishable key.

const SUPABASE_URL = 'https://obrywfeikgnetzycenvn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_sCfE7J6Wxes9YEhouwo1Hg_fH759ITH';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

const $ = id => document.getElementById(id);

let db;
let songs = [];
let artists = [];
let playlists = [];
let currentSong = null;
let currentIndex = 0;
let queue = [];
let shuffle = false;
let repeat = false;
let audioURL = null;

const audio = $('audio');

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// DATABASE

async function initDB() {
  const open = indexedDB.open('LLPSMusicDB', 2);

  open.onupgradeneeded = event => {
    const database = event.target.result;

    if (!database.objectStoreNames.contains('songs')) {
      database.createObjectStore('songs', {
        keyPath: 'id',
        autoIncrement: true
      });
    }

    if (!database.objectStoreNames.contains('playlists')) {
      database.createObjectStore('playlists', {
        keyPath: 'id',
        autoIncrement: true
      });
    }

    if (!database.objectStoreNames.contains('artists')) {
      database.createObjectStore('artists', {
        keyPath: 'id',
        autoIncrement: true
      });
    }
  };

  db = await request(open);
  await loadData();
}

function store(name, mode = 'readonly') {
  return db.transaction(name, mode).objectStore(name);
}

async function loadData() {
  songs = await request(store('songs').getAll());
  artists = await request(store('artists').getAll());
  playlists = await request(store('playlists').getAll());

  renderSongs();
  renderArtists();
  renderPlaylists();
}

async function saveRecord(name, data) {
  return request(store(name, 'readwrite').put(data));
}

// MUSIC IMPORT

async function importAudio(files, artistId = null, albumName = '') {
  for (const file of files) {
    if (!file.type.startsWith('audio/')) continue;

    const song = {
      title: file.name.replace(/\.[^/.]+$/, ''),
      artist: artistId
        ? artists.find(a => a.id === artistId)?.name || 'Unknown Artist'
        : 'Unknown Artist',
      artistId,
      albumName,
      audioBlob: file,
      type: file.type,
      addedAt: Date.now()
    };

    const id = await saveRecord('songs', song);
    song.id = id;
    songs.push(song);
  }

  renderSongs();
  renderArtists();
}

// PLAYBACK

function playSong(song) {
  if (!song) return;

  currentSong = song;

  if (audioURL) URL.revokeObjectURL(audioURL);

  audioURL = URL.createObjectURL(song.audioBlob);
  audio.src = audioURL;
  audio.play().catch(() => {});

  if ($('now')) $('now').textContent = song.title;
  if ($('artistNotice')) {
    $('artistNotice').textContent = song.artist || 'Unknown Artist';
  }

  document.querySelectorAll('.song.active').forEach(el =>
    el.classList.remove('active')
  );

  renderSongs();
}

function playNext() {
  if (!songs.length) return;

  if (shuffle) {
    const next = Math.floor(Math.random() * songs.length);
    playSong(songs[next]);
    return;
  }

  const index = songs.findIndex(s => s.id === currentSong?.id);
  playSong(songs[(index + 1) % songs.length]);
}

function playPrevious() {
  if (!songs.length) return;

  const index = songs.findIndex(s => s.id === currentSong?.id);
  playSong(songs[(index - 1 + songs.length) % songs.length]);
}

if (audio) {
  audio.addEventListener('ended', () => {
    if (repeat && currentSong) {
      audio.currentTime = 0;
      audio.play();
    } else {
      playNext();
    }
  });

  audio.addEventListener('timeupdate', () => {
    if ($('seek') && audio.duration) {
      $('seek').value = audio.currentTime / audio.duration * 100;
    }

    if ($('time')) {
      $('time').textContent = formatTime(audio.currentTime);
    }

    if ($('dur')) {
      $('dur').textContent = formatTime(audio.duration);
    }
  });
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';

  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);

  return `${minutes}:${String(remaining).padStart(2, '0')}`;
}

// SONG DISPLAY

function renderSongs() {
  const container = $('songs');
  if (!container) return;

  container.innerHTML = '';

  if (!songs.length) {
    container.innerHTML = '<p class="empty">Your music library is empty.</p>';
    return;
  }

  songs.forEach(song => {
    const item = document.createElement('div');
    item.className = 'song';
    item.innerHTML = `
      <div class="song-info">
        <strong></strong>
        <span></span>
      </div>
      <button class="song-play">▶</button>
    `;

    item.querySelector('strong').textContent = song.title;
    item.querySelector('span').textContent = song.artist || 'Unknown Artist';

    item.querySelector('button').addEventListener('click', () => {
      playSong(song);
    });

    item.addEventListener('dblclick', () => playSong(song));

    container.appendChild(item);
  });
}

// ARTISTS

async function createArtist(data) {
  const artist = {
    name: data.name,
    monthlyListeners: Number(data.monthlyListeners) || 0,
    bio: data.bio || '',
    coverBlob: data.coverBlob || null,
    albums: [],
    createdAt: Date.now()
  };

  const id = await saveRecord('artists', artist);
  artist.id = id;

  artists.push(artist);

  renderArtists();
  closeArtistModal();
}

function renderArtists() {
  const container = $('artists');
  if (!container) return;

  container.innerHTML = '';

  artists.forEach(artist => {
    const card = document.createElement('div');
    card.className = 'artist-card';

    const image = document.createElement('img');
    image.alt = artist.name;
    image.src = artist.coverBlob
      ? URL.createObjectURL(artist.coverBlob)
      : '';

    const name = document.createElement('h3');
    name.textContent = artist.name;

    const listeners = document.createElement('p');
    listeners.textContent =
      `${Number(artist.monthlyListeners).toLocaleString()} monthly listeners`;

    card.append(image, name, listeners);
    card.addEventListener('click', () => openArtistProfile(artist.id));

    container.appendChild(card);
  });
}

function openArtistProfile(id) {
  const artist = artists.find(a => a.id === id);
  if (!artist) return;

  const profile = $('artistProfile');
  if (!profile) return;

  profile.innerHTML = '';

  const heading = document.createElement('h2');
  heading.textContent = artist.name;

  const bio = document.createElement('p');
  bio.textContent = artist.bio || '';

  const listeners = document.createElement('p');
  listeners.textContent =
    `${Number(artist.monthlyListeners).toLocaleString()} monthly listeners`;

  const close = document.createElement('button');
  close.textContent = 'Close';
  close.addEventListener('click', () => {
    profile.hidden = true;
  });

  const songsHeading = document.createElement('h3');
  songsHeading.textContent = 'Popular songs';

  profile.append(heading, bio, listeners, close, songsHeading);

  songs
    .filter(song => song.artistId === artist.id)
    .forEach(song => {
      const button = document.createElement('button');
      button.textContent = `▶ ${song.title}`;
      button.addEventListener('click', () => playSong(song));
      profile.appendChild(button);
    });

  const albumsHeading = document.createElement('h3');
  albumsHeading.textContent = 'Albums';
  profile.appendChild(albumsHeading);

  (artist.albums || []).forEach(album => {
    const albumElement = document.createElement('p');
    albumElement.textContent = album.name;
    profile.appendChild(albumElement);
  });

  profile.hidden = false;
}

// ARTIST CREATION MODAL

function closeArtistModal() {
  const modal = $('artistModal');
  if (modal) modal.hidden = true;
}

function openArtistModal() {
  const modal = $('artistModal');
  if (modal) modal.hidden = false;
}

const addArtistButton = $('addArtist');
if (addArtistButton) {
  addArtistButton.addEventListener('click', openArtistModal);
}

const artistForm = $('artistForm');

if (artistForm) {
  artistForm.addEventListener('submit', async event => {
    event.preventDefault();

    const name = $('artistName')?.value.trim();
    if (!name) return;

    const cover = $('artistCover')?.files[0];

    await createArtist({
      name,
      monthlyListeners: $('artistListeners')?.value,
      bio: $('artistBio')?.value,
      coverBlob: cover || null
    });
  });
}

// PLAYLISTS

async function createPlaylist(name) {
  if (!name.trim()) return;

  const playlist = {
    name: name.trim(),
    songs: [],
    createdAt: Date.now()
  };

  const id = await saveRecord('playlists', playlist);
  playlist.id = id;
  playlists.push(playlist);

  renderPlaylists();
}

function renderPlaylists() {
  const container = $('lists');
  if (!container) return;

  container.innerHTML = '';

  playlists.forEach(playlist => {
    const item = document.createElement('button');
    item.textContent = playlist.name;
    item.addEventListener('click', () => {
      renderPlaylistSongs(playlist);
    });

    container.appendChild(item);
  });
}

function renderPlaylistSongs(playlist) {
  const container = $('songs');
  if (!container) return;

  const playlistSongs = songs.filter(song =>
    playlist.songs.includes(song.id)
  );

  container.innerHTML = '';

  playlistSongs.forEach(song => {
    const button = document.createElement('button');
    button.textContent = `▶ ${song.title}`;
    button.addEventListener('click', () => playSong(song));
    container.appendChild(button);
  });
}

// LYRICS

function parseLyrics(text) {
  return text.split(/\r?\n/).map(line => {
    const match = line.match(/\[(\d+):(\d+(?:\.\d+)?)\](.*)/);

    if (!match) return null;

    return {
      time: Number(match[1]) * 60 + Number(match[2]),
      text: match[3].trim()
    };
  }).filter(Boolean);
}

let lyricLines = [];

function loadLyrics(file) {
  const reader = new FileReader();

  reader.onload = () => {
    lyricLines = parseLyrics(reader.result);
    localStorage.setItem('llpsLyrics', JSON.stringify(lyricLines));

    if ($('lyricStatus')) {
      $('lyricStatus').textContent = 'Lyrics loaded successfully.';
    }
  };

  reader.readAsText(file);
}

if ($('lyricFile')) {
  $('lyricFile').addEventListener('change', event => {
    const file = event.target.files[0];
    if (file) loadLyrics(file);
  });
}

function updateLyrics() {
  if (!audio || !lyricLines.length || !$('lyricLines')) return;

  const current = lyricLines.reduce((previous, line) => {
    return line.time <= audio.currentTime ? line : previous;
  }, lyricLines[0]);

  $('lyricLines').textContent = current.text;
}

if (audio) audio.addEventListener('timeupdate', updateLyrics);

// SEARCH

if ($('search')) {
  $('search').addEventListener('input', event => {
    const query = event.target.value.toLowerCase();

    document.querySelectorAll('.artist-card').forEach(card => {
      card.hidden = !card.textContent.toLowerCase().includes(query);
    });

    document.querySelectorAll('.song').forEach(card => {
      card.hidden = !card.textContent.toLowerCase().includes(query);
    });
  });
}

// CONTROLS

$('play')?.addEventListener('click', () => {
  if (audio.paused) audio.play();
  else audio.pause();
});

$('next')?.addEventListener('click', playNext);
$('prev')?.addEventListener('click', playPrevious);

$('shuffle')?.addEventListener('click', () => {
  shuffle = !shuffle;
  $('shuffle').classList.toggle('active', shuffle);
});

$('repeat')?.addEventListener('click', () => {
  repeat = !repeat;
  $('repeat').classList.toggle('active', repeat);
});

$('seek')?.addEventListener('input', event => {
  if (audio.duration) {
    audio.currentTime = event.target.value / 100 * audio.duration;
  }
});

$('vol')?.addEventListener('input', event => {
  audio.volume = Number(event.target.value);
});

// FILE INPUTS

$('add')?.addEventListener('click', () => $('file')?.click());

$('file')?.addEventListener('change', event => {
  importAudio(event.target.files);
  event.target.value = '';
});

$('newList')?.addEventListener('click', async () => {
  const name = prompt('Enter playlist name:');
  if (name) await createPlaylist(name);
});

// SUPABASE AUTH

async function checkAuth() {
  if (SUPABASE_KEY.includes('PASTE_YOUR')) {
    console.warn('Add your Supabase publishable key in app.js.');
    return;
  }

  const { data } = await supabaseClient.auth.getSession();

  if (!data.session && $('authModal')) {
    $('authModal').hidden = false;
  }
}

async function signUp(email, password) {
  const { error } = await supabaseClient.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: 'https://meriq61.github.io/LLPS-MUSIC-APP/'
    }
  });

  if (error) alert(error.message);
  else alert('Check your email to confirm your account.');
}

async function signIn(email, password) {
  const { error } = await supabaseClient.auth.signInWithPassword({
    email,
    password
  });

  if (error) alert(error.message);
  else if ($('authModal')) $('authModal').hidden = true;
}

async function signOut() {
  await supabaseClient.auth.signOut();
  location.reload();
}

// INITIALIZE

document.addEventListener('DOMContentLoaded', async () => {
  try {
    await initDB();
    await checkAuth();

    if (audio) audio.volume = 0.8;

    const savedLyrics = localStorage.getItem('llpsLyrics');
    if (savedLyrics) lyricLines = JSON.parse(savedLyrics);
  } catch (error) {
    console.error('LLPS Music initialization failed:', error);
  }
});

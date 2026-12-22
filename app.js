
// ==========================================
// LLPS MUSIC — COMPLETE APP
// Music player, offline library, lyrics, auth
// Artist profiles: Travis Scott & Pop Smoke
// ==========================================

// SUPABASE
const SUPABASE_URL = 'https://obrywfeikgnetzycenvn.supabase.co';
const SUPABASE_KEY = 'Psb_publishable_sCfE7J6Wxes9YEhouwo1Hg_fH759ITH';

const supabaseClient = window.supabase
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
  : null;

// ELEMENTS
const $ = id => document.getElementById(id);
const audio = $('audio');

let db;
let songs = [];
let lists = [];
let view = 'all';
let queue = [];
let current = null;
let shuffle = false;
let repeat = false;
let audioURL = null;
let lyricLines = [];

const lyricFiles = JSON.parse(localStorage.getItem('llps-lyrics') || '{}');

// ARTIST INFORMATION
const artists = {
  'Travis Scott': {
    genre: 'Hip-hop · Trap · Rap',
    location: 'Houston, Texas',
    listeners: '68,587,899',
    updated: '21 December 2026',
    spotify: 'https://open.spotify.com/artist/0Y5tJX1MQlPlqiwlOH1tJY',
    image: 'https://imgix.ranker.com/user_node_img/3732/74635386/original/travis-scott-photo-u13?auto=format&dpr=2&fit=crop&fm=pjpg&q=60&w=650',
    bio: 'Travis Scott is an American rapper, singer, songwriter and producer from Houston, Texas. Known for his atmospheric production, distinctive vocal style and ambitious musical projects, he has become one of the most influential figures in modern hip-hop. His discography includes Rodeo, Birds in the Trap Sing McKnight, ASTROWORLD and UTOPIA.'
  },
  'Pop Smoke': {
    genre: 'Brooklyn drill · Hip-hop · Rap',
    location: 'Brooklyn, New York',
    listeners: '15,157,903',
    updated: '20 December 2026',
    spotify: 'https://open.spotify.com/artist/0eDvMgVFoNV3TpwtrVCoTj',
    image: 'https://images.universal-music.de/img/assets/517/517649/195/pop-smoke-2021.jpg',
    bio: 'Pop Smoke was an American rapper from Brooklyn, New York, widely recognised for helping bring Brooklyn drill to a global audience. His deep, distinctive voice and energetic sound made him one of the defining artists of his generation. His music includes Welcome to the Party, Dior and the posthumously released album Shoot for the Stars, Aim for the Moon.'
  }
};

// DATABASE
const request = r => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

const store = (name, mode = 'readonly') =>
  db.transaction(name, mode).objectStore(name);

async function openDatabase() {
  const r = indexedDB.open('llps', 1);

  r.onupgradeneeded = () => {
    const database = r.result;

    if (!database.objectStoreNames.contains('songs')) {
      database.createObjectStore('songs', {
        keyPath: 'id',
        autoIncrement: true
      });
    }

    if (!database.objectStoreNames.contains('lists')) {
      database.createObjectStore('lists', {
        keyPath: 'id',
        autoIncrement: true
      });
    }
  };

  db = await request(r);
}

async function load() {
  songs = await request(store('songs').getAll());
  lists = await request(store('lists').getAll());
  render();
}

// HELPERS
function el(tag, text, props = {}) {
  return Object.assign(
    document.createElement(tag),
    { textContent: text },
    props
  );
}

function clock(time) {
  return Number.isFinite(time)
    ? `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`
    : '0:00';
}

function visible() {
  const query = ($('search')?.value || '').toLowerCase();
  const playlist = lists.find(list => list.id === view);

  return songs.filter(song =>
    (
      view === 'all' ||
      (view === 'liked'
        ? song.liked
        : playlist?.songs?.includes(song.id))
    ) &&
    song.name.toLowerCase().includes(query)
  );
}

// LIBRARY
function render() {
  if (!$('songs') || !$('lists')) return;

  const navigation = [
    ['all', 'All songs'],
    ['liked', 'Liked songs'],
    ...lists.map(list => [list.id, list.name])
  ];

  $('lists').replaceChildren(
    ...navigation.map(([id, name]) =>
      el('button', name, {
        className: id === view ? 'sel' : '',
        onclick: () => {
          view = id;
          render();
        }
      })
    )
  );

  const inPlaylist = typeof view === 'number';

  if ($('delList')) {
    $('delList').hidden = !inPlaylist;
  }

  const shown = visible();

  $('songs').replaceChildren(
    ...shown.map(song => {
      const row = el('div', '', {
        className: 'row' + (song.id === current ? ' playing' : '')
      });

      const title = el('button', song.name, {
        className: 't',
        onclick: () => {
          queue = shown.map(item => item.id);
          play(song.id);
        }
      });

      const like = el('button', song.liked ? '♥' : '♡', {
        className: song.liked ? 'on' : '',
        title: 'Like song',
        onclick: async () => {
          song.liked = !song.liked;
          await request(store('songs', 'readwrite').put(song));
          render();
        }
      });

      row.append(title, like);

      if (!inPlaylist && lists.length) {
        const select = el('select', '', {
          title: 'Add to playlist'
        });

        select.append(
          new Option('+', ''),
          ...lists.map(list => new Option(list.name, list.id))
        );

        select.onchange = async () => {
          const playlist = lists.find(
            item => item.id === Number(select.value)
          );

          if (playlist && !playlist.songs.includes(song.id)) {
            playlist.songs.push(song.id);
            await request(store('lists', 'readwrite').put(playlist));
          }

          select.value = '';
        };

        row.append(select);
      }

      row.append(
        el('button', '✕', {
          title: 'Remove song',
          onclick: () => removeSong(song)
        })
      );

      return row;
    })
  );

  if (!shown.length) {
    $('songs').append(
      el(
        'p',
        songs.length
          ? 'No songs found.'
          : 'Add music to start building your library.',
        { className: 'empty' }
      )
    );
  }
}

async function removeSong(song) {
  if (typeof view === 'number') {
    const playlist = lists.find(item => item.id === view);
    if (!playlist) return;

    playlist.songs = playlist.songs.filter(id => id !== song.id);
    await request(store('lists', 'readwrite').put(playlist));
  } else {
    if (!confirm(`Remove "${song.name}" from LLPS? Your original file will not be deleted.`)) {
      return;
    }

    await request(store('songs', 'readwrite').delete(song.id));
  }

  if (current === song.id) {
    audio.pause();
    audio.removeAttribute('src');
    current = null;
    $('now').textContent = 'Nothing playing';
  }

  await load();
}

// MUSIC IMPORT
async function addFiles(files) {
  const audioFiles = [...files].filter(file =>
    file.type.startsWith('audio/') ||
    /\.(mp3|m4a|flac|wav|ogg|opus|aac)$/i.test(file.name)
  );

  if (!audioFiles.length) {
    $('msg').textContent = 'No supported audio files found.';
    return;
  }

  try {
    for (const file of audioFiles) {
      await request(
        store('songs', 'readwrite').add({
          name: file.name.replace(/\.[^.]+$/, ''),
          file,
          liked: false
        })
      );
    }

    $('msg').textContent = `${audioFiles.length} song(s) added successfully.`;
    await load();
  } catch (error) {
    console.error(error);
    $('msg').textContent =
      'Could not save all songs. Your browser may be out of storage.';
  }
}

// PLAYBACK
function play(id) {
  const song = songs.find(item => item.id === id);
  if (!song) return;

  current = id;

  if (audioURL) URL.revokeObjectURL(audioURL);

  audioURL = URL.createObjectURL(song.file);
  audio.src = audioURL;

  audio.play().catch(error => {
    console.error(error);
    $('msg').textContent = `Could not play "${song.name}".`;
  });

  $('now').textContent = song.name;

  if ('mediaSession' in navigator && 'MediaMetadata' in window) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: song.name,
      artist: 'LLPS Music'
    });
  }

  loadLyricsForSong(song.name);
  render();
}

function step(direction, ended = false) {
  const available = queue.filter(id =>
    songs.some(song => song.id === id)
  );

  if (!available.length) return;

  let index = available.indexOf(current) + direction;

  if (shuffle && available.length > 1) {
    do {
      index = Math.floor(Math.random() * available.length);
    } while (available[index] === current);
  } else if (ended && !repeat && index >= available.length) {
    return;
  }

  if (index < 0) index = available.length - 1;
  if (index >= available.length) index = 0;

  play(available[index]);
}

function toggle() {
  if (current === null) {
    queue = visible().map(song => song.id);
    if (queue.length) play(queue[0]);
    return;
  }

  if (audio.paused) {
    audio.play().catch(() => {});
  } else {
    audio.pause();
  }
}

// PLAYLISTS
$('newList').onclick = async () => {
  const name = prompt('Playlist name')?.trim();
  if (!name) return;

  const id = await request(
    store('lists', 'readwrite').add({
      name,
      songs: []
    })
  );

  view = id;
  await load();
};

$('delList').onclick = async () => {
  if (typeof view !== 'number') return;
  if (!confirm('Delete this playlist?')) return;

  await request(store('lists', 'readwrite').delete(view));

  view = 'all';
  await load();
};

// PLAYER CONTROLS
$('add').onclick = () => $('file').click();

$('file').onchange = event => {
  addFiles(event.target.files);
  event.target.value = '';
};

$('search').oninput = render;

$('play').onclick = toggle;
$('next').onclick = () => step(1);

$('prev').onclick = () => {
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
  } else {
    step(-1);
  }
};

$('shuffle').onclick = () => {
  shuffle = !shuffle;
  $('shuffle').classList.toggle('on', shuffle);
};

$('repeat').onclick = () => {
  repeat = !repeat;
  $('repeat').classList.toggle('on', repeat);
};

$('vol').oninput = event => {
  audio.volume = Number(event.target.value);
};

audio.volume = 0.8;

$('seek').oninput = event => {
  if (audio.duration) {
    audio.currentTime =
      Number(event.target.value) / 100 * audio.duration;
  }
};

audio.ontimeupdate = () => {
  $('time').textContent = clock(audio.currentTime);
  $('dur').textContent = clock(audio.duration);

  $('seek').value = audio.duration
    ? audio.currentTime / audio.duration * 100
    : 0;
};

audio.onplay = () => $('play').textContent = '⏸';
audio.onpause = () => $('play').textContent = '▶';
audio.onended = () => step(1, true);

// KEYBOARD
addEventListener('keydown', event => {
  if (
    event.code === 'Space' &&
    !['INPUT', 'TEXTAREA', 'BUTTON', 'SELECT'].includes(event.target.tagName)
  ) {
    event.preventDefault();
    toggle();
  }

  if (event.key === 'Escape') closeArtistProfile();
});

// DRAG AND DROP
addEventListener('dragover', event => event.preventDefault());

addEventListener('drop', event => {
  event.preventDefault();
  addFiles(event.dataTransfer.files);
});

// MEDIA SESSION
if ('mediaSession' in navigator) {
  try {
    navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
    navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
  } catch (error) {
    console.warn('Media session controls unavailable:', error);
  }
}

// LYRICS
function parseLrc(text) {
  const output = [];

  for (const line of text.split(/\r?\n/)) {
    const tags = [...line.matchAll(
      /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g
    )];

    const words = line.replace(/\[[^\]]+\]/g, '').trim();
    if (!words) continue;

    for (const tag of tags) {
      output.push({
        time:
          Number(tag[1]) * 60 +
          Number(tag[2]) +
          Number((tag[3] || '0').padEnd(3, '0')) / 1000,
        text: words
      });
    }
  }

  return output.sort((a, b) => a.time - b.time);
}

function showLyrics() {
  const display = $('lyricLines');
  if (!display) return;

  let active = -1;

  lyricLines.forEach((line, index) => {
    if (audio.currentTime >= line.time) active = index;
  });

  if (!lyricLines.length) {
    display.innerHTML =
      '<p class="lyrics-muted">Import a timed .LRC file to follow your music.</p>';
    return;
  }

  display.replaceChildren();

  lyricLines.forEach((line, index) => {
    const paragraph = document.createElement('p');

    paragraph.className =
      'lyric-line' + (index === active ? ' active' : '');

    paragraph.textContent = line.text;
    display.append(paragraph);
  });

  const activeLine = display.querySelector('.active');

  if (activeLine) {
    activeLine.scrollIntoView({
      block: 'center',
      behavior: 'smooth'
    });
  }
}

function loadLyricsForSong(name) {
  const key = name.toLowerCase().replace(/\.[^.]+$/, '');

  const match = Object.keys(lyricFiles).find(
    item => item.toLowerCase().replace(/\.[^.]+$/, '') === key
  );

  lyricLines = match ? lyricFiles[match] : [];
  showLyrics();
}

if ($('lyricFile')) {
  $('lyricFile').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;

    const parsed = parseLrc(await file.text());

    if (!parsed.length) {
      $('lyricStatus').textContent =
        'No timed lyrics found. Check the .LRC format.';
      return;
    }

    const name = file.name.replace(/\.lrc$/i, '');

    lyricFiles[name] = parsed;
    localStorage.setItem('llps-lyrics', JSON.stringify(lyricFiles));

    lyricLines = parsed;

    $('lyricStatus').textContent =
      `Loaded ${parsed.length} timed lines from ${file.name}.`;

    showLyrics();
    event.target.value = '';
  });
}

audio.addEventListener('timeupdate', showLyrics);

// ==========================================
// ARTIST PROFILES
// ==========================================

function installArtistStyles() {
  const style = document.createElement('style');

  style.textContent = `
    #artist-profile {
      position: fixed;
      inset: 0;
      z-index: 200;
      background: #0b0910;
      color: white;
      overflow-y: auto;
      display: none;
      animation: artistFade .2s ease;
    }

    @keyframes artistFade {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }

    .artist-profile-banner {
      height: 390px;
      position: relative;
      background-size: cover;
      background-position: center 35%;
      display: flex;
      align-items: end;
      padding: 35px clamp(20px, 6vw, 80px);
      isolation: isolate;
    }

    .artist-profile-banner:after {
      content: "";
      position: absolute;
      inset: 0;
      z-index: -1;
      background: linear-gradient(0deg,#0b0910 0%,#0b091088 45%,#0002 100%);
    }

    .artist-profile-close {
      position: absolute;
      top: 22px;
      right: 25px;
      z-index: 5;
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: #100d16dd;
      color: white;
      font-size: 23px;
      cursor: pointer;
      border: 1px solid #ffffff30;
    }

    .artist-profile-heading {
      display: flex;
      align-items: end;
      gap: 25px;
      position: relative;
      z-index: 2;
      width: 100%;
    }

    .artist-profile-picture {
      width: 165px;
      height: 165px;
      border-radius: 13px;
      object-fit: cover;
      box-shadow: 0 10px 40px #0008;
      border: 1px solid #ffffff25;
      flex-shrink: 0;
    }

    .artist-profile-verified {
      font-size: 12px;
      font-weight: 700;
      color: #e1d0ff;
      margin-bottom: 10px;
    }

    .artist-profile-heading h1 {
      font-size: clamp(38px, 7vw, 76px);
      line-height: 1;
      letter-spacing: -3px;
      margin: 0 0 12px;
    }

    .artist-profile-heading p {
      margin: 0;
      color: #e2dce9;
    }

    .artist-profile-body {
      padding: 25px clamp(20px, 6vw, 80px) 80px;
      max-width: 1100px;
    }

    .artist-profile-controls {
      display: flex;
      align-items: center;
      gap: 15px;
      margin-bottom: 35px;
      flex-wrap: wrap;
    }

    .artist-profile-play {
      background: #ad7aff;
      color: #160d20;
      border-radius: 30px;
      padding: 14px 27px;
      font-weight: 850;
      font-size: 15px;
      cursor: pointer;
    }

    .artist-profile-spotify {
      color: #d4baff;
      text-decoration: none;
      font-weight: 750;
      padding: 12px 18px;
      border: 1px solid #49365e;
      border-radius: 30px;
    }

    .artist-profile-stats {
      display: flex;
      gap: 45px;
      flex-wrap: wrap;
      padding: 24px 0;
      border-top: 1px solid #ffffff18;
      border-bottom: 1px solid #ffffff18;
      margin-bottom: 30px;
    }

    .artist-profile-stat strong {
      display: block;
      font-size: 28px;
      letter-spacing: -.8px;
    }

    .artist-profile-stat span {
      display: block;
      color: #a49aaf;
      font-size: 12px;
      margin-top: 5px;
    }

    .artist-profile-body h2 {
      font-size: 23px;
      margin: 0 0 13px;
    }

    .artist-profile-bio {
      color: #c5bdce;
      line-height: 1.85;
      max-width: 760px;
      font-size: 15px;
    }

    .artist-profile-updated {
      color: #8c8198;
      font-size: 11px;
      margin-top: 12px;
    }

    @media(max-width:600px) {
      .artist-profile-banner {
        height: 350px;
        padding: 20px;
      }

      .artist-profile-heading {
        gap: 15px;
        align-items: end;
      }

      .artist-profile-picture {
        width: 105px;
        height: 105px;
      }

      .artist-profile-heading h1 {
        font-size: 37px;
        letter-spacing: -1.5px;
      }

      .artist-profile-heading p {
        font-size: 12px;
      }

      .artist-profile-stats {
        gap: 25px;
      }

      .artist-profile-stat strong {
        font-size: 23px;
      }
    }
  `;

  document.head.append(style);
}

function createArtistProfile() {
  if ($('artist-profile')) return;

  const profile = document.createElement('section');
  profile.id = 'artist-profile';

  profile.innerHTML = `
    <button class="artist-profile-close" aria-label="Close profile">×</button>
    <div class="artist-profile-banner" id="artist-banner">
      <div class="artist-profile-heading">
        <img class="artist-profile-picture" id="artist-picture" alt="">
        <div>
          <div class="artist-profile-verified">✓ Verified artist</div>
          <h1 id="artist-name"></h1>
          <p id="artist-genre"></p>
        </div>
      </div>
    </div>

    <div class="artist-profile-body">
      <div class="artist-profile-controls">
        <button class="artist-profile-play" id="artist-play">▶ Play artist</button>
        <a class="artist-profile-spotify" id="artist-spotify" target="_blank" rel="noopener">Open on Spotify ↗</a>
      </div>

      <div class="artist-profile-stats">
        <div class="artist-profile-stat">
          <strong id="artist-listeners"></strong>
          <span>Monthly listeners on Spotify</span>
        </div>
        <div class="artist-profile-stat">
          <strong id="artist-location"></strong>
          <span>Origin</span>
        </div>
      </div>

      <h2>About</h2>
      <p class="artist-profile-bio" id="artist-bio"></p>
      <p class="artist-profile-updated" id="artist-updated"></p>
    </div>
  `;

  document.body.append(profile);

  profile.querySelector('.artist-profile-close').onclick = closeArtistProfile;

  profile.addEventListener('click', event => {
    if (event.target === profile) closeArtistProfile();
  });
}

let activeArtist = null;

function openArtistProfile(name) {
  const artist = artists[name];
  if (!artist) return;

  activeArtist = name;

  createArtistProfile();

  $('artist-name').textContent = name;
  $('artist-genre').textContent = artist.genre;
  $('artist-listeners').textContent = artist.listeners;
  $('artist-location').textContent = artist.location;
  $('artist-bio').textContent = artist.bio;
  $('artist-updated').textContent =
    `Monthly listener figure last checked: ${artist.updated}. Figures change over time.`;

  $('artist-picture').src = artist.image;
  $('artist-picture').alt = `${name} portrait`;

  $('artist-banner').style.backgroundImage =
    `linear-gradient(0deg,#0b0910 0%,transparent 100%), url("${artist.image}")`;

  $('artist-spotify').href = artist.spotify;

  $('artist-play').onclick = () => {
    const matchingSongs = songs.filter(song =>
      song.name.toLowerCase().includes(name.toLowerCase()) ||
      song.artist?.toLowerCase() === name.toLowerCase()
    );

    if (!matchingSongs.length) {
      alert(`You haven't added any ${name} songs to your LLPS library yet.`);
      return;
    }

    queue = matchingSongs.map(song => song.id);
    play(queue[0]);
    closeArtistProfile();
  };

  $('artist-profile').style.display = 'block';
  document.body.style.overflow = 'hidden';
}

function closeArtistProfile() {
  const profile = $('artist-profile');
  if (!profile) return;

  profile.style.display = 'none';
  document.body.style.overflow = '';
}

function setupArtistCards() {
  document.querySelectorAll('[data-artist]').forEach(card => {
    card.addEventListener('click', () => {
      const name = card.dataset.artist;

      document.querySelectorAll('[data-artist]').forEach(item =>
        item.classList.toggle('artist-selected', item === card)
      );

      if ($('artistNotice')) {
        $('artistNotice').textContent = `${name} artist profile opened.`;
      }

      openArtistProfile(name);
    });
  });
}

// ==========================================
// SUPABASE AUTHENTICATION
// ==========================================

function showLogin() {
  let panel = $('llps-auth');

  if (!panel) {
    panel = document.createElement('section');
    panel.id = 'llps-auth';

    panel.innerHTML = `
      <div class="auth-card">
        <h2>LLPS Music</h2>
        <p>Sign in or create your account.</p>
        <input id="auth-email" type="email" placeholder="Email address">
        <input id="auth-password" type="password" placeholder="Password">
        <button id="auth-signin">Sign in</button>
        <button id="auth-signup">Create account</button>
        <p id="auth-message"></p>
      </div>
    `;

    document.body.append(panel);

    $('auth-signin').onclick = () => authSubmit('signin');
    $('auth-signup').onclick = () => authSubmit('signup');
  }

  panel.style.display = 'grid';
}

function showAccount(user) {
  const panel = $('llps-auth');
  if (panel) panel.style.display = 'none';

  let account = $('llps-account');

  if (!account) {
    account = document.createElement('div');
    account.id = 'llps-account';
    document.body.append(account);
  }

  account.innerHTML = `
    <span id="llps-account-email"></span>
    <button id="llps-logout">Log out</button>
  `;

  $('llps-account-email').textContent = user.email || '';

  $('llps-logout').onclick = async () => {
    const { error } = await supabaseClient.auth.signOut();
    if (error) alert(error.message);
  };
}

async function authSubmit(action) {
  if (!supabaseClient) {
    $('auth-message').textContent = 'Authentication is unavailable.';
    return;
  }

  const email = $('auth-email').value.trim();
  const password = $('auth-password').value;
  const message = $('auth-message');

  if (!email || !password) {
    message.textContent = 'Enter your email and password.';
    return;
  }

  message.textContent = 'Please wait...';

  const result = action === 'signup'
    ? await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: 'https://meriq61.github.io/LLPS-MUSIC-APP/'
        }
      })
    : await supabaseClient.auth.signInWithPassword({
        email,
        password
      });

  if (result.error) {
    message.textContent = result.error.message;
  } else if (action === 'signup') {
    message.textContent =
      'Account created! Check your email to confirm it.';
  } else {
    message.textContent = 'Signed in successfully.';
    showAccount(result.data.user);
  }
}

async function llpsAuth() {
  if (!supabaseClient) {
    console.warn('Supabase could not load. Music remains available locally.');
    return;
  }

  const { data, error } = await supabaseClient.auth.getSession();

  if (error) console.error('Authentication error:', error);

  if (data?.session) {
    showAccount(data.session.user);
  } else {
    showLogin();
  }

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    if (session) {
      showAccount(session.user);
    } else {
      const account = $('llps-account');
      if (account) account.remove();
      showLogin();
    }
  });
}

// ==========================================
// START APP
// ==========================================

async function startLLPS() {
  try {
    installArtistStyles();
    createArtistProfile();
    setupArtistCards();

    await openDatabase();
    await load();

    if (navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }

    llpsAuth();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(console.error);
    }
  } catch (error) {
    console.error('LLPS failed to start:', error);

    if ($('msg')) {
      $('msg').textContent = 'LLPS could not load. Please refresh.';
    }
  }
}

startLLPS();

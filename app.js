
// ==========================================
// LLPS MUSIC — COMPLETE APP
// Music player, offline library, lyrics & auth
// ==========================================

// SUPABASE
const SUPABASE_URL = 'https://obrywfeikgnetzycenvn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_sCfE7J6Wxes9YEhouwo1Hg_fH759ITH';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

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

const lyricFiles = JSON.parse(
  localStorage.getItem('llps-lyrics') || '{}'
);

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
  const query = $('search').value.toLowerCase();
  const playlist = lists.find(l => l.id === view);

  return songs.filter(song =>
    (
      view === 'all' ||
      (view === 'liked' ? song.liked : playlist?.songs.includes(song.id))
    ) &&
    song.name.toLowerCase().includes(query)
  );
}

// LIBRARY RENDERING
function render() {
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
  $('delList').hidden = !inPlaylist;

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

// REMOVE SONG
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

    $('msg').textContent = '';
    await load();
  } catch (error) {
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

  audio.play().catch(() => {
    $('msg').textContent = `Could not play "${song.name}".`;
  });

  $('now').textContent = song.name;

  if ('mediaSession' in navigator) {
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
    event.target === document.body
  ) {
    event.preventDefault();
    toggle();
  }
});

// DRAG AND DROP
addEventListener('dragover', event => event.preventDefault());

addEventListener('drop', event => {
  event.preventDefault();
  addFiles(event.dataTransfer.files);
});

// MEDIA SESSION
if ('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler(
    'previoustrack',
    () => step(-1)
  );

  navigator.mediaSession.setActionHandler(
    'nexttrack',
    () => step(1)
  );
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
  });
}

audio.addEventListener('timeupdate', showLyrics);

// ARTIST CARDS
document.querySelectorAll('[data-artist]').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('[data-artist]').forEach(item =>
      item.classList.remove('artist-selected')
    );

    card.classList.add('artist-selected');

    const notice = $('artistNotice');

    if (notice) {
      notice.textContent =
        `${card.dataset.artist} selected · Add your music to build this artist's library.`;
    }
  });
});

// SUPABASE AUTHENTICATION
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
    <span></span>
    <button id="llps-logout">Log out</button>
  `;

  account.querySelector('span').textContent = user.email || '';

  $('llps-logout').onclick = async () => {
    const { error } = await supabaseClient.auth.signOut();

    if (error) alert(error.message);
  };
}

async function authSubmit(action) {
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
  const { data, error } = await supabaseClient.auth.getSession();

  if (error) {
    console.error('Authentication error:', error);
  }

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

// START APP
async function startLLPS() {
  try {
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

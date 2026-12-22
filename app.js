
/* =========================================================
   LLPS MUSIC — COMPLETE APP.JS
   Keeps music, playlists and lyrics stored locally.
   Supabase handles account authentication.
========================================================= */

/* 1. SUPABASE CONFIGURATION
   Keep your existing project URL and publishable key here.
   Do not use a Supabase service-role key in browser code.
*/

const SUPABASE_URL = "https://obrywfeikgnetzycenvn.supabase.co";
const SUPABASE_KEY = "Psb_publishable_sCfE7J6Wxes9YEhouwo1Hg_fH759ITH";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

/* 2. ELEMENTS AND APP STATE */

const $ = id => document.getElementById(id);

const audio = $("audio");

let db;
let songs = [];
let playlists = [];
let currentPlaylist = "all";
let currentSong = null;
let currentIndex = -1;
let queue = [];
let shuffle = false;
let repeat = false;
let lyrics = [];
let currentUser = null;
let currentArtist = null;

const ARTISTS = {
  "Travis Scott": {
    genre: "Hip-hop · Rap · Trap",
    location: "Houston, Texas",
    listeners: "68.6M",
    listenerDate: "December 21, 2026",
    bio: "Travis Scott is an American rapper, singer, songwriter and record producer known for his atmospheric production, distinctive vocal style and genre-blending sound. With acclaimed projects such as Rodeo, Birds in the Trap Sing McKnight and ASTROWORLD, he has become one of hip-hop's most influential artists.",
    image: "https://data2.nssmag.com/images/galleries/28809/Travis-Scott-25.jpg",
    banner: "https://data2.nssmag.com/images/galleries/28809/Travis-Scott-25.jpg",
    spotify: "https://open.spotify.com/artist/0Y5tJX1MQlPlqiwlOH1tJY",
    tracks: [
      "goosebumps",
      "SICKO MODE",
      "HIGHEST IN THE ROOM",
      "BUTTERFLY EFFECT",
      "FE!N",
      "I KNOW ?"
    ]
  },

  "Pop Smoke": {
    genre: "Brooklyn drill · Hip-hop",
    location: "Brooklyn, New York",
    listeners: "15.2M",
    listenerDate: "December 20, 2026",
    bio: "Pop Smoke was an American rapper and songwriter widely recognised for helping bring Brooklyn drill to a global audience. Known for his deep voice and unmistakable delivery, he released influential projects including Meet the Woo and Shoot for the Stars, Aim for the Moon.",
    image: "https://images.universal-music.de/img/assets/498/498739/991/720/pop-smoke-2020.jpg",
    banner: "https://images.universal-music.de/img/assets/498/498739/991/720/pop-smoke-2020.jpg",
    spotify: "https://open.spotify.com/artist/0eDvMgVFoNV3TpwtrVCoTj",
    tracks: [
      "Dior",
      "What You Know Bout Love",
      "Mood Swings",
      "For The Night",
      "Hello",
      "The Woo"
    ]
  }
};

/* 3. DATABASE */

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("LLPSMusicDatabase", 1);

    request.onupgradeneeded = event => {
      const database = event.target.result;

      if (!database.objectStoreNames.contains("songs")) {
        database.createObjectStore("songs", {
          keyPath: "id",
          autoIncrement: true
        });
      }

      if (!database.objectStoreNames.contains("lists")) {
        database.createObjectStore("lists", {
          keyPath: "id",
          autoIncrement: true
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function getAll(storeName) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readonly");
    const request = transaction.objectStore(storeName).getAll();

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function addRecord(storeName, record) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    const request = transaction.objectStore(storeName).add(record);

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function deleteRecord(storeName, id) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    const request = transaction.objectStore(storeName).delete(id);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

async function loadDatabase() {
  db = await openDatabase();

  songs = await getAll("songs");
  playlists = await getAll("lists");

  renderPlaylists();
  renderSongs();
}

/* 4. PLAYLISTS */

function renderPlaylists() {
  const container = $("lists");
  if (!container) return;

  container.innerHTML = "";

  const allButton = document.createElement("button");
  allButton.textContent = "♫ All music";
  allButton.className = currentPlaylist === "all" ? "sel" : "";
  allButton.onclick = () => selectPlaylist("all");
  container.appendChild(allButton);

  playlists.forEach(list => {
    const button = document.createElement("button");
    button.textContent = "▤ " + list.name;
    button.className =
      String(currentPlaylist) === String(list.id) ? "sel" : "";

    button.onclick = () => selectPlaylist(list.id);
    container.appendChild(button);
  });

  const deleteButton = $("delList");

  if (deleteButton) {
    deleteButton.hidden =
      currentPlaylist === "all" ||
      !playlists.some(list => String(list.id) === String(currentPlaylist));
  }
}

function selectPlaylist(id) {
  currentPlaylist = id;
  renderPlaylists();
  renderSongs();
}

async function createPlaylist() {
  const name = prompt("Enter a name for your playlist:");

  if (!name || !name.trim()) return;

  const id = await addRecord("lists", {
    name: name.trim(),
    createdAt: Date.now()
  });

  playlists = await getAll("lists");
  currentPlaylist = id;

  renderPlaylists();
  renderSongs();
}

async function removePlaylist() {
  if (currentPlaylist === "all") return;

  const selected = playlists.find(
    list => String(list.id) === String(currentPlaylist)
  );

  if (!selected) return;

  if (!confirm(`Delete "${selected.name}"? Your imported songs will remain.`)) {
    return;
  }

  await deleteRecord("lists", selected.id);

  playlists = await getAll("lists");
  currentPlaylist = "all";

  renderPlaylists();
  renderSongs();
}

/* 5. MUSIC LIBRARY */

function getVisibleSongs() {
  const search = ($("search")?.value || "").toLowerCase().trim();

  return songs.filter(song => {
    const matchesSearch =
      song.name.toLowerCase().includes(search) ||
      song.artist.toLowerCase().includes(search);

    const matchesPlaylist =
      currentPlaylist === "all" ||
      (song.playlists || []).includes(Number(currentPlaylist));

    return matchesSearch && matchesPlaylist;
  });
}

function renderSongs() {
  const container = $("songs");
  if (!container) return;

  container.innerHTML = "";

  const visibleSongs = getVisibleSongs();

  if (!visibleSongs.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = songs.length
      ? "No music found in this playlist."
      : "Your library is empty. Add music to get started.";

    container.appendChild(empty);
    return;
  }

  visibleSongs.forEach(song => {
    const row = document.createElement("div");
    row.className =
      "row" + (currentSong?.id === song.id ? " playing" : "");

    const playButton = document.createElement("button");
    playButton.className = "t";
    playButton.textContent =
      song.name + " — " + (song.artist || "Unknown artist");

    playButton.onclick = () => playSong(song);

    const playlistSelect = document.createElement("select");
    playlistSelect.title = "Add this song to a playlist";

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "+ List";
    playlistSelect.appendChild(defaultOption);

    playlists.forEach(list => {
      const option = document.createElement("option");
      option.value = list.id;
      option.textContent = list.name;
      playlistSelect.appendChild(option);
    });

    playlistSelect.onchange = async () => {
      const listId = Number(playlistSelect.value);
      if (!listId) return;

      song.playlists = song.playlists || [];

      if (!song.playlists.includes(listId)) {
        song.playlists.push(listId);
        await updateSong(song);
      }

      playlistSelect.value = "";
      renderSongs();
    };

    const removeButton = document.createElement("button");
    removeButton.textContent = "×";
    removeButton.title = "Remove song";

    removeButton.onclick = () => removeSong(song);

    row.append(playButton, playlistSelect, removeButton);
    container.appendChild(row);
  });
}

async function updateSong(song) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("songs", "readwrite");
    const request = transaction.objectStore("songs").put(song);

    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
  });
}

async function importMusic(files) {
  const audioFiles = [...files].filter(file =>
    file.type.startsWith("audio/")
  );

  if (!audioFiles.length) return;

  showMessage("Importing music...");

  for (const file of audioFiles) {
    await addRecord("songs", {
      name: file.name.replace(/\.[^/.]+$/, ""),
      artist: "Unknown artist",
      file,
      playlists: [],
      addedAt: Date.now()
    });
  }

  songs = await getAll("songs");
  renderSongs();

  showMessage(`${audioFiles.length} song(s) added to your library.`);
}

async function removeSong(song) {
  if (!confirm(`Remove "${song.name}" from your library?`)) return;

  if (currentSong?.id === song.id) {
    stopPlayback();
  }

  await deleteRecord("songs", song.id);

  songs = await getAll("songs");
  renderSongs();
}

function showMessage(message) {
  const element = $("msg");
  if (element) element.textContent = message;
}

/* 6. AUDIO PLAYER */

function playSong(song) {
  if (!song?.file) return;

  if (currentSong?.id === song.id && !audio.paused) {
    audio.pause();
    return;
  }

  currentSong = song;
  currentIndex = songs.findIndex(item => item.id === song.id);

  if (audio.src) URL.revokeObjectURL(audio.src);

  audio.src = URL.createObjectURL(song.file);
  audio.play().catch(error => {
    console.error("Playback error:", error);
    showMessage("Unable to play this audio file.");
  });

  $("now").textContent = song.name;
  renderSongs();
  updateMediaSession();
  loadLyricsForSong(song);
}

function stopPlayback() {
  audio.pause();
  audio.removeAttribute("src");
  audio.load();

  currentSong = null;
  currentIndex = -1;

  $("now").textContent = "Nothing playing";
  $("play").textContent = "▶";

  renderSongs();
  clearLyrics();
}

function playNext() {
  if (!songs.length) return;

  if (shuffle) {
    const choices = songs.filter(song => song.id !== currentSong?.id);
    if (!choices.length) return;
    playSong(choices[Math.floor(Math.random() * choices.length)]);
    return;
  }

  const nextIndex = currentIndex + 1;

  if (nextIndex >= songs.length) {
    if (repeat) {
      playSong(songs[0]);
    }
    return;
  }

  playSong(songs[nextIndex]);
}

function playPrevious() {
  if (!songs.length) return;

  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }

  const previousIndex = currentIndex - 1;
  playSong(songs[previousIndex < 0 ? songs.length - 1 : previousIndex]);
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";

  const minutes = Math.floor(seconds / 60);
  const remaining = Math.floor(seconds % 60);

  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

function updatePlayer() {
  $("play").textContent = audio.paused ? "▶" : "Ⅱ";

  $("time").textContent = formatTime(audio.currentTime);
  $("dur").textContent = formatTime(audio.duration);

  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    $("seek").value =
      (audio.currentTime / audio.duration) * 100;
  }

  syncLyrics();
}

function updateMediaSession() {
  if (!("mediaSession" in navigator) || !currentSong) return;

  navigator.mediaSession.metadata = new MediaMetadata({
    title: currentSong.name,
    artist: currentSong.artist || "Unknown artist",
    album: "LLPS Music"
  });

  navigator.mediaSession.setActionHandler("play", () => audio.play());
  navigator.mediaSession.setActionHandler("pause", () => audio.pause());
  navigator.mediaSession.setActionHandler("previoustrack", playPrevious);
  navigator.mediaSession.setActionHandler("nexttrack", playNext);
}

/* 7. LYRICS */

function parseLRC(content) {
  const lines = [];

  content.split(/\r?\n/).forEach(line => {
    const matches = [...line.matchAll(/\[(\d{2}):(\d{2}(?:\.\d{1,3})?)\]/g)];

    const text = line.replace(/\[(\d{2}):(\d{2}(?:\.\d{1,3})?)\]/g, "").trim();

    matches.forEach(match => {
      const time = Number(match[1]) * 60 + Number(match[2]);

      if (text) lines.push({ time, text });
    });
  });

  return lines.sort((a, b) => a.time - b.time);
}

async function importLyrics(file) {
  if (!file) return;

  const content = await file.text();
  const parsed = parseLRC(content);

  if (!parsed.length) {
    $("lyricStatus").textContent =
      "No timed lyrics were found in that file.";
    return;
  }

  const key = currentSong
    ? `llps-lyrics-${currentSong.id}`
    : "llps-lyrics-default";

  localStorage.setItem(key, JSON.stringify(parsed));

  lyrics = parsed;
  renderLyrics();

  $("lyricStatus").textContent =
    `Imported ${parsed.length} timed lyric lines. Saved locally.`;
}

function loadLyricsForSong(song) {
  const saved = localStorage.getItem(`llps-lyrics-${song.id}`);

  lyrics = saved ? JSON.parse(saved) : [];

  renderLyrics();

  $("lyricStatus").textContent = lyrics.length
    ? "Lyrics loaded from your local library."
    : "No lyrics imported for this song yet.";
}

function clearLyrics() {
  lyrics = [];
  renderLyrics();

  $("lyricStatus").textContent =
    "Your lyrics are saved locally for offline use.";
}

function renderLyrics() {
  const container = $("lyricLines");
  if (!container) return;

  container.innerHTML = "";

  if (!lyrics.length) {
    const empty = document.createElement("p");
    empty.className = "lyrics-muted";
    empty.textContent = "Import an .LRC file to see synced lyrics.";
    container.appendChild(empty);
    return;
  }

  lyrics.forEach((line, index) => {
    const paragraph = document.createElement("p");
    paragraph.className = "lyric-line";
    paragraph.textContent = line.text;
    paragraph.dataset.index = index;
    container.appendChild(paragraph);
  });
}

function syncLyrics() {
  if (!lyrics.length) return;

  let activeIndex = -1;

  for (let i = 0; i < lyrics.length; i++) {
    if (audio.currentTime >= lyrics[i].time) {
      activeIndex = i;
    } else {
      break;
    }
  }

  document.querySelectorAll(".lyric-line").forEach((line, index) => {
    const active = index === activeIndex;
    line.classList.toggle("active", active);

    if (active) {
      line.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }
  });
}

/* 8. ARTIST PROFILE DESIGN */

function createArtistStyles() {
  if ($("artistProfileStyles")) return;

  const style = document.createElement("style");
  style.id = "artistProfileStyles";

  style.textContent = `
    #artistProfile {
      position: fixed;
      inset: 0;
      z-index: 200;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: #050308dd;
      backdrop-filter: blur(12px);
    }

    #artistProfile.open {
      display: flex;
    }

    .artist-modal {
      width: min(900px, 100%);
      max-height: 92vh;
      overflow-y: auto;
      background: #15111c;
      border: 1px solid #3c2b50;
      border-radius: 18px;
      position: relative;
      scrollbar-width: thin;
    }

    .artist-banner {
      height: 300px;
      position: relative;
      background-size: cover;
      background-position: center 35%;
      overflow: hidden;
    }

    .artist-banner:after {
      content: "";
      position: absolute;
      inset: 0;
      background: linear-gradient(0deg,#15111c 0%,#15111c22 75%);
    }

    .artist-close {
      position: absolute;
      right: 17px;
      top: 17px;
      z-index: 5;
      width: 39px;
      height: 39px;
      border-radius: 50%;
      color: white;
      background: #09070baa;
      font-size: 24px;
    }

    .artist-profile-content {
      position: relative;
      padding: 0 32px 32px;
      margin-top: -78px;
      z-index: 2;
    }

    .artist-profile-picture {
      width: 142px;
      height: 142px;
      object-fit: cover;
      border-radius: 50%;
      border: 5px solid #15111c;
      background: #30223f;
      box-shadow: 0 8px 30px #0008;
    }

    .artist-profile-name {
      font-size: clamp(34px,5vw,52px);
      font-weight: 900;
      letter-spacing: -2px;
      margin: 17px 0 4px;
    }

    .artist-verified {
      color: #ad7aff;
      font-size: 19px;
      vertical-align: middle;
    }

    .artist-meta {
      color: #b7aabe;
      margin-bottom: 20px;
    }

    .artist-listeners {
      font-size: 14px;
      color: #fff;
      margin: 17px 0 23px;
    }

    .artist-listeners strong {
      color: #c5a2ff;
      font-size: 22px;
      display: block;
      margin-bottom: 3px;
    }

    .artist-bio {
      max-width: 720px;
      color: #c5bdcd;
      line-height: 1.8;
      margin: 14px 0 28px;
    }

    .artist-track-heading {
      font-size: 22px;
      margin: 24px 0 12px;
    }

    .artist-track {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 9px;
      color: #eee;
      background: #ffffff08;
      margin: 5px 0;
    }

    .artist-track button {
      background: #30223f;
      color: #d9c4ff;
      border-radius: 20px;
      padding: 7px 13px;
      font-size: 12px;
    }

    .artist-track button:hover {
      background: #493263;
    }

    .artist-profile-actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      margin: 18px 0;
    }

    .artist-profile-actions a {
      display: inline-block;
      text-decoration: none;
      background: #ad7aff;
      color: #160d20;
      font-weight: 800;
      padding: 11px 20px;
      border-radius: 25px;
    }

    .artist-profile-actions span {
      color: #93889d;
      align-self: center;
      font-size: 11px;
    }

    @media(max-width:600px) {
      #artistProfile {
        padding: 7px;
      }

      .artist-modal {
        max-height: 96vh;
      }

      .artist-banner {
        height: 220px;
      }

      .artist-profile-content {
        padding: 0 18px 24px;
        margin-top: -62px;
      }

      .artist-profile-picture {
        width: 115px;
        height: 115px;
      }

      .artist-profile-name {
        font-size: 35px;
      }
    }
  `;

  document.head.appendChild(style);
}

function createArtistModal() {
  if ($("artistProfile")) return;

  const modal = document.createElement("div");
  modal.id = "artistProfile";

  modal.innerHTML = `
    <div class="artist-modal" role="dialog" aria-modal="true"
         aria-label="Artist profile">
      <button class="artist-close" id="closeArtist" aria-label="Close">×</button>
      <div class="artist-banner" id="artistBanner"></div>

      <div class="artist-profile-content">
        <img class="artist-profile-picture" id="artistPicture" alt="">
        <h1 class="artist-profile-name" id="artistName"></h1>
        <div class="artist-meta" id="artistMeta"></div>

        <div class="artist-profile-actions">
          <a id="artistSpotify" href="#" target="_blank"
             rel="noopener noreferrer">Open on Spotify ↗</a>
        </div>

        <div class="artist-listeners">
          <strong id="artistListeners"></strong>
          Monthly listeners on Spotify
          <div id="artistListenerDate"></div>
        </div>

        <h2>About</h2>
        <p class="artist-bio" id="artistBio"></p>

        <h2 class="artist-track-heading">Popular tracks</h2>
        <div id="artistTracks"></div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  $("closeArtist").onclick = closeArtistProfile;

  modal.addEventListener("click", event => {
    if (event.target === modal) closeArtistProfile();
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeArtistProfile();
  });
}

function openArtistProfile(name) {
  const artist = ARTISTS[name];
  if (!artist) return;

  currentArtist = name;

  $("artistBanner").style.backgroundImage =
    `linear-gradient(0deg,#15111c 0%,transparent 80%),url("${artist.banner}")`;

  $("artistPicture").src = artist.image;
  $("artistPicture").alt = `${name} profile picture`;

  $("artistName").innerHTML =
    `${name} <span class="artist-verified" title="Verified artist">●</span>`;

  $("artistMeta").textContent =
    `${artist.genre} · ${artist.location}`;

  $("artistListeners").textContent = artist.listeners;
  $("artistListenerDate").textContent =
    `Snapshot: ${artist.listenerDate}`;

  $("artistBio").textContent = artist.bio;
  $("artistSpotify").href = artist.spotify;

  const tracksContainer = $("artistTracks");
  tracksContainer.innerHTML = "";

  artist.tracks.forEach((track, index) => {
    const row = document.createElement("div");
    row.className = "artist-track";

    const title = document.createElement("span");
    title.textContent = `${index + 1}.  ${track}`;

    const button = document.createElement("button");
    button.textContent = "Play from library";

    button.onclick = () => {
      const match = songs.find(song =>
        song.name.toLowerCase().includes(track.toLowerCase()) &&
        (
          song.artist.toLowerCase().includes(name.toLowerCase()) ||
          song.artist.toLowerCase() === "unknown artist"
        )
      );

      if (match) {
        closeArtistProfile();
        playSong(match);
      } else {
        button.textContent = "Not in your library";
      }
    };

    row.append(title, button);
    tracksContainer.appendChild(row);
  });

  $("artistProfile").classList.add("open");
  document.body.style.overflow = "hidden";
}

function closeArtistProfile() {
  $("artistProfile")?.classList.remove("open");
  document.body.style.overflow = "";
}

/* 9. SUPABASE AUTHENTICATION */

function createAuthStyles() {
  if ($("llpsAuthStyles")) return;

  const style = document.createElement("style");
  style.id = "llpsAuthStyles";

  style.textContent = `
    #llps-auth {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: #0b0910;
      z-index: 100;
    }

    #llps-auth[hidden] {
      display: none !important;
    }

    .auth-card {
      width: min(420px,100%);
      padding: 32px;
      color: white;
      background: #191420;
      border: 1px solid #49365f;
      border-radius: 18px;
      box-shadow: 0 25px 100px #000a;
    }

    .auth-card h2 {
      font-size: 29px;
      margin: 0 0 8px;
    }

    .auth-card p {
      color: #a49aaf;
      line-height: 1.6;
    }

    .auth-card input {
      width: 100%;
      margin: 7px 0;
      padding: 13px;
      border-radius: 9px;
      border: 1px solid #49365f;
      background: #0e0b13;
      color: white;
      outline: none;
    }

    .auth-card button {
      width: 100%;
      margin-top: 12px;
      padding: 13px;
      border-radius: 30px;
      background: #ad7aff;
      color: #170d22;
      font-weight: 850;
    }

    .auth-switch {
      background: transparent !important;
      color: #c5a2ff !important;
      margin-top: 5px !important;
    }

    #authMessage {
      min-height: 20px;
      font-size: 13px;
      color: #c5a2ff;
    }

    #llps-account {
      position: fixed;
      top: 16px;
      right: 18px;
      z-index: 60;
      display: flex;
      align-items: center;
      gap: 12px;
      background: #211a2b;
      border: 1px solid #49375d;
      border-radius: 30px;
      padding: 8px 13px;
      color: white;
    }

    #llps-account button {
      background: #ad7aff;
      color: #170d22;
      border-radius: 20px;
      padding: 7px 13px;
      font-weight: 800;
    }

    @media(max-width:850px) {
      #llps-account {
        position: static;
        margin: 8px;
        justify-content: space-between;
      }
    }
  `;

  document.head.appendChild(style);
}

function createAuthUI() {
  if (!$("llps-auth")) {
    const auth = document.createElement("div");
    auth.id = "llps-auth";

    auth.innerHTML = `
      <div class="auth-card">
        <h2 id="authHeading">Welcome back.</h2>
        <p id="authDescription">
          Sign in to your LLPS Music account.
        </p>

        <form id="authForm">
          <input id="authEmail" type="email"
                 placeholder="Email address" required>
          <input id="authPassword" type="password"
                 placeholder="Password" minlength="6" required>
          <button type="submit" id="authSubmit">Sign in</button>
        </form>

        <button class="auth-switch" id="authSwitch" type="button">
          Create an account
        </button>

        <p id="authMessage" role="status"></p>
      </div>
    `;

    document.body.appendChild(auth);
  }

  if (!$("llps-account")) {
    const account = document.createElement("div");
    account.id = "llps-account";
    account.hidden = true;

    account.innerHTML = `
      <span id="accountEmail"></span>
      <button id="signOut" type="button">Sign out</button>
    `;

    document.body.appendChild(account);
  }

  $("authForm").addEventListener("submit", authSubmit);
  $("authSwitch").addEventListener("click", toggleAuthMode);
  $("signOut").addEventListener("click", signOut);
}

let isSignUp = false;

function toggleAuthMode() {
  isSignUp = !isSignUp;

  $("authHeading").textContent =
    isSignUp ? "Create your account." : "Welcome back.";

  $("authDescription").textContent =
    isSignUp
      ? "Join LLPS Music and access your account."
      : "Sign in to your LLPS Music account.";

  $("authSubmit").textContent =
    isSignUp ? "Create account" : "Sign in";

  $("authSwitch").textContent =
    isSignUp ? "Already have an account? Sign in" : "Create an account";

  $("authMessage").textContent = "";
}

async function authSubmit(event) {
  event.preventDefault();

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  const button = $("authSubmit");
  const message = $("authMessage");

  button.disabled = true;
  button.textContent = "Please wait...";
  message.textContent = "";

  try {
    let result;

    if (isSignUp) {
      result = await supabaseClient.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin +
            window.location.pathname
        }
      });
    } else {
      result = await supabaseClient.auth.signInWithPassword({
        email,
        password
      });
    }

    if (result.error) throw result.error;

    if (isSignUp && !result.data.session) {
      message.textContent =
        "Check your email and confirm your account before signing in.";
    } else if (result.data.session) {
      await updateAuthState(result.data.session.user);
    }
  } catch (error) {
    message.textContent = error.message || "Authentication failed.";
  } finally {
    button.disabled = false;
    button.textContent = isSignUp ? "Create account" : "Sign in";
  }
}

async function updateAuthState(user) {
  currentUser = user || null;

  const auth = $("llps-auth");
  const account = $("llps-account");

  if (currentUser) {
    auth.hidden = true;
    account.hidden = false;
    $("accountEmail").textContent = currentUser.email || "LLPS account";
  } else {
    auth.hidden = false;
    account.hidden = true;
  }
}

async function signOut() {
  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  await updateAuthState(null);
}

async function llpsAuth() {
  const { data, error } = await supabaseClient.auth.getSession();

  if (error) {
    console.error("Session error:", error);
  }

  await updateAuthState(data?.session?.user || null);

  supabaseClient.auth.onAuthStateChange((_event, session) => {
    updateAuthState(session?.user || null);
  });
}

/* 10. EVENT LISTENERS */

function setupEvents() {
  $("add").onclick = () => $("file").click();

  $("file").addEventListener("change", async event => {
    await importMusic(event.target.files);
    event.target.value = "";
  });

  $("newList").onclick = createPlaylist;
  $("delList").onclick = removePlaylist;

  $("search").addEventListener("input", renderSongs);

  $("play").onclick = () => {
    if (!currentSong) {
      if (songs.length) playSong(songs[0]);
      return;
    }

    if (audio.paused) audio.play();
    else audio.pause();
  };

  $("next").onclick = playNext;
  $("prev").onclick = playPrevious;

  $("shuffle").onclick = () => {
    shuffle = !shuffle;
    $("shuffle").classList.toggle("on", shuffle);
  };

  $("repeat").onclick = () => {
    repeat = !repeat;
    $("repeat").classList.toggle("on", repeat);
  };

  $("vol").addEventListener("input", event => {
    audio.volume = Number(event.target.value);
  });

  audio.volume = Number($("vol").value);

  $("seek").addEventListener("input", event => {
    if (Number.isFinite(audio.duration)) {
      audio.currentTime =
        (Number(event.target.value) / 100) * audio.duration;
    }
  });

  audio.addEventListener("timeupdate", updatePlayer);
  audio.addEventListener("loadedmetadata", updatePlayer);
  audio.addEventListener("play", updatePlayer);
  audio.addEventListener("pause", updatePlayer);
  audio.addEventListener("ended", playNext);

  $("lyricFile").addEventListener("change", async event => {
    await importLyrics(event.target.files[0]);
    event.target.value = "";
  });

  document.querySelectorAll("[data-artist]").forEach(button => {
    button.addEventListener("click", () => {
      openArtistProfile(button.dataset.artist);
    });
  });
}

/* 11. START APP */

async function startLLPS() {
  createArtistStyles();
  createArtistModal();
  createAuthStyles();
  createAuthUI();

  setupEvents();

  try {
    await loadDatabase();
  } catch (error) {
    console.error("Database error:", error);
    showMessage("Could not load your music library.");
  }

  try {
    await llpsAuth();
  } catch (error) {
    console.error("Authentication error:", error);
    $("authMessage").textContent =
      "Could not connect to your account. Check your Supabase settings.";
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startLLPS);
} else {
  startLLPS();
}

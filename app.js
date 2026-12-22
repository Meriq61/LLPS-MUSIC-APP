const $ = id => document.getElementById(id);
const audio = $('audio');
let db, songs = [], lists = [], view = 'all', queue = [], current = null, shuffle = false, repeat = false, url;

const request = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = (name, mode = 'readonly') => db.transaction(name, mode).objectStore(name);

async function open() {
  const r = indexedDB.open('llps', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('songs', { keyPath: 'id', autoIncrement: true });
    r.result.createObjectStore('lists', { keyPath: 'id', autoIncrement: true });
  };
  db = await request(r);
}
async function load() {
  songs = await request(store('songs').getAll());
  lists = await request(store('lists').getAll());
  render();
}
function el(tag, text, props = {}) {
  return Object.assign(document.createElement(tag), { textContent: text }, props);
}
function visible() {
  const q = $('search').value.toLowerCase();
  const list = lists.find(l => l.id === view);
  return songs.filter(s =>
    (view === 'all' || (view === 'liked' ? s.liked : list?.songs.includes(s.id))) &&
    s.name.toLowerCase().includes(q));
}
function render() {
  const nav = [['all', 'All songs'], ['liked', 'Liked'], ...lists.map(l => [l.id, l.name])];
  $('lists').replaceChildren(...nav.map(([id, name]) =>
    el('button', name, { className: id === view ? 'sel' : '', onclick: () => { view = id; render(); } })));
  const inList = typeof view === 'number';
  $('delList').hidden = !inList;
  const shown = visible();
  $('songs').replaceChildren(...shown.map(s => {
    const row = el('div', '', { className: 'row' + (s.id === current ? ' playing' : '') });
    const title = el('button', s.name, { className: 't', onclick: () => { queue = shown.map(x => x.id); play(s.id); } });
    const like = el('button', s.liked ? '♥' : '♡', { className: s.liked ? 'on' : '', title: 'Like',
      onclick: async () => { s.liked = !s.liked; await request(store('songs', 'readwrite').put(s)); render(); } });
    row.append(title, like);
    if (!inList && lists.length) {
      const pick = el('select', '', { title: 'Add to playlist' });
      pick.append(new Option('+', ''), ...lists.map(l => new Option(l.name, l.id)));
      pick.onchange = async () => {
        const l = lists.find(x => x.id === Number(pick.value));
        if (!l.songs.includes(s.id)) l.songs.push(s.id);
        await request(store('lists', 'readwrite').put(l));
        pick.value = '';
      };
      row.append(pick);
    }
    row.append(el('button', '✕', { title: inList ? 'Remove from playlist' : 'Remove from LLPS', onclick: () => remove(s) }));
    return row;
  }));
  if (!shown.length) $('songs').append(el('p', songs.length ? 'No songs here yet.' : 'Click "Add music", or drag MP3 files into this window.', { className: 'empty' }));
}
async function remove(s) {
  if (typeof view === 'number') {
    const l = lists.find(x => x.id === view);
    l.songs = l.songs.filter(id => id !== s.id);
    await request(store('lists', 'readwrite').put(l));
  } else {
    if (!confirm(`Remove "${s.name}" from LLPS? The file on your PC is not deleted.`)) return;
    await request(store('songs', 'readwrite').delete(s.id));
  }
  load();
}
async function addFiles(files) {
  const audioFiles = [...files].filter(f => f.type.startsWith('audio/') || /\.(mp3|m4a|flac|wav|ogg|opus|aac)$/i.test(f.name));
  try {
    for (const f of audioFiles) {
      await request(store('songs', 'readwrite').add({ name: f.name.replace(/\.[^.]+$/, ''), file: f, liked: false }));
    }
    $('msg').textContent = '';
  } catch (e) {
    $('msg').textContent = 'Could not save all songs. The browser may be out of space.';
  }
  navigator.storage?.persist?.();
  load();
}
function play(id) {
  const s = songs.find(x => x.id === id);
  if (!s) return;
  current = id;
  if (url) URL.revokeObjectURL(url);
  audio.src = url = URL.createObjectURL(s.file);
  audio.play().catch(() => { $('msg').textContent = `Could not play "${s.name}".`; });
  $('now').textContent = s.name;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: s.name, artist: 'LLPS' });
  render();
}
function step(dir, ended = false) {
  const q = queue.filter(id => songs.some(s => s.id === id));
  if (!q.length) return;
  let i = q.indexOf(current) + dir;
  if (shuffle && q.length > 1) {
    do i = Math.floor(Math.random() * q.length); while (q[i] === current);
  } else if (ended && !repeat && i >= q.length) return;
  play(q[(i + q.length) % q.length]);
}
function toggle() {
  if (current === null) { queue = visible().map(s => s.id); return play(queue[0]); }
  audio.paused ? audio.play() : audio.pause();
}
const clock = t => isFinite(t) ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : '0:00';

$('add').onclick = () => $('file').click();
$('file').onchange = e => { addFiles(e.target.files); };
$('search').oninput = render;
$('newList').onclick = async () => {
  const name = prompt('Playlist name')?.trim();
  if (!name) return;
  view = await request(store('lists', 'readwrite').add({ name, songs: [] }));
  load();
};
$('delList').onclick = async () => {
  if (!confirm('Delete this playlist?')) return;
  await request(store('lists', 'readwrite').delete(view));
  view = 'all';
  load();
};
$('play').onclick = toggle;
$('next').onclick = () => step(1);
$('prev').onclick = () => audio.currentTime > 3 ? audio.currentTime = 0 : step(-1);
$('shuffle').onclick = () => $('shuffle').classList.toggle('on', shuffle = !shuffle);
$('repeat').onclick = () => $('repeat').classList.toggle('on', repeat = !repeat);
$('vol').oninput = e => audio.volume = e.target.value;
audio.volume = 0.8;
$('seek').oninput = e => { if (audio.duration) audio.currentTime = e.target.value / 100 * audio.duration; };
audio.ontimeupdate = () => {
  $('time').textContent = clock(audio.currentTime);
  $('dur').textContent = clock(audio.duration);
  $('seek').value = audio.duration ? audio.currentTime / audio.duration * 100 : 0;
};
audio.onplay = () => $('play').textContent = '⏸';
audio.onpause = () => $('play').textContent = '▶';
audio.onended = () => step(1, true);
addEventListener('keydown', e => {
  if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); toggle(); }
});
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); addFiles(e.dataTransfer.files); });
if ('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
  navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
open().then(load);

// LLPS synced lyrics: import timed .LRC files for offline line synchronisation.
let lyricLines=[];
const lyricInput=document.getElementById('lyricFile');
const lyricStatus=document.getElementById('lyricStatus');
const lyricDisplay=document.getElementById('lyricLines');
const lyricFiles=JSON.parse(localStorage.getItem('llps-lyrics')||'{}');
function parseLrc(text){const out=[];for(const line of text.split(/\r?\n/)){const tags=[...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];const words=line.replace(/\[[^\]]+\]/g,'').trim();if(!words)continue;for(const t of tags)out.push({time:Number(t[1])*60+Number(t[2])+Number((t[3]||'0').padEnd(3,'0'))/1000,text:words});}return out.sort((a,b)=>a.time-b.time);}
function showLyrics(){const t=audio.currentTime||0;let active=-1;lyricLines.forEach((l,i)=>{if(t>=l.time)active=i;});if(!lyricLines.length){lyricDisplay.innerHTML='<p class="lyrics-muted">Import a timed .LRC file to follow your music.</p>';return;}lyricDisplay.replaceChildren();lyricLines.forEach((l,i)=>{const p=document.createElement('p');p.className='lyric-line'+(i===active?' active':'');p.textContent=l.text;lyricDisplay.append(p);});const a=lyricDisplay.querySelector('.active');if(a)a.scrollIntoView({block:'center',behavior:'smooth'});}
function loadLyricsForSong(name){const key=(name||'').toLowerCase().replace(/\.[^.]+$/,'');const match=Object.keys(lyricFiles).find(k=>k.toLowerCase().replace(/\.[^.]+$/,'')===key);lyricLines=match?lyricFiles[match]:[];showLyrics();}
if(lyricInput)lyricInput.addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;const parsed=parseLrc(await f.text());if(!parsed.length){lyricStatus.textContent='No timed lyrics found. Check the .LRC format.';return;}lyricFiles[f.name.replace(/\.lrc$/i,'')]=parsed;localStorage.setItem('llps-lyrics',JSON.stringify(lyricFiles));lyricLines=parsed;lyricStatus.textContent=`Loaded ${parsed.length} timed lines from ${f.name}.`;showLyrics();});
audio.addEventListener('timeupdate',showLyrics);
const originalPlay=play;play=function(id){originalPlay(id);const s=songs.find(x=>x.id===id);if(s)loadLyricsForSong(s.name);};
document.querySelectorAll('[data-artist]').forEach(card=>card.addEventListener('click',()=>{document.querySelectorAll('[data-artist]').forEach(x=>x.classList.remove('artist-selected'));card.classList.add('artist-selected');document.getElementById('artistNotice').textContent=`${card.dataset.artist} selected · Add your own music to build this artist's library.`;}));

'use strict';
/* KaraokeKu APK — layar utama tablet/HP/TV.
   Tanpa data contoh: kosong tampil kosong. Dua mode: YouTube + File Saya.
   Penilaian otomatis per lagu mengikuti antrean. */
const $ = id => document.getElementById(id);
const Native = window.KaraokeNative || null;
const CATEGORIES = ['Dangdut','Koplo','Pop Indonesia','Nostalgia','Duet','Religi','Daerah','Anak'];
const REMOTE_BASE = 'https://karaokeku-delta.vercel.app/?remote=1&room=';
const ROOM_API = 'https://karaokeku-delta.vercel.app/api/room';
const SEARCH_API = 'https://karaokeku-delta.vercel.app/api/search?q=';
const UPDATE_API = 'https://karaokeku-delta.vercel.app/api/update';
const APP_VERSION_CODE = 10;
const APP_VERSION_NAME = '0.1.9';
let pendingUpdate = null;
let searchState = {status:'idle', query:'', items:[], error:''};

let mode = localStorage.getItem('kk-mode') || 'youtube';
let category = '';
let queue = JSON.parse(localStorage.getItem('kk-queue') || '[]');
let files = JSON.parse(localStorage.getItem('kk-files') || '[]');
let playHistory = [];
try{ playHistory = JSON.parse(localStorage.getItem('kk-history') || '[]'); if(!Array.isArray(playHistory)) playHistory=[]; }catch(e){ playHistory=[]; }
let popularTab = localStorage.getItem('kk-popular-tab') || 'indonesia';
if(!['indonesia','internasional','nasional'].includes(popularTab)) popularTab='indonesia';
let showAllPopular = false;
let countedPlayToken = -1;
let nowPlaying = null;
let pendingChoice = null;
let ytPlayer = null, ytReady = false, ytApiReady = false;
let fileEl = null;
let scoringFor = null;      // lagu yang sedang dinilai
let scoreErrorMsg = '';
let pendingPlayItem = null;
let scoreTimer = null, scoreCountdownInt = null;
let uiTimer = null;
let playbackRate = 1;
let playToken = 0;
let playWatchdog = null;
let desiredPlaying = false; // keadaan yang diminta pengguna; ikon mengikuti ini + keadaan pemutar sebenarnya
const SPEEDS = [0.75,1,1.25,1.5];
let toastTimer = null;

function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function ensureUid(it){ if(it && !it.uid) it.uid=Date.now().toString(36)+Math.random().toString(36).slice(2,8); return it; }
queue.forEach(ensureUid);
let roomDirty=true;
let queueRev=0, lastSyncedUids=null;
const deletedUids=new Set();
let prevQueueUids=queue.map(q=>q.uid);
function save(){ queue.forEach(ensureUid); roomDirty=true; queueRev++;
  const uids=queue.map(q=>q.uid);
  prevQueueUids.forEach(u=>{ if(!uids.includes(u)) deletedUids.add(u); });
  uids.forEach(u=>deletedUids.delete(u));
  prevQueueUids=uids; localStorage.setItem('kk-queue',JSON.stringify(queue));localStorage.setItem('kk-files',JSON.stringify(files));localStorage.setItem('kk-mode',mode);}
function toast(msg){const t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,4200);}
/* Fokus remote: cincin hanya di DTV atau setelah tombol arah remote ditekan.
   Sentuh di Android bersih tanpa cincin/pembesaran fokus. */
let remoteNav=false;
function setRemoteNav(v){remoteNav=!!v;document.body.classList.toggle('remote-nav',remoteNav);}
function isDtv(){return document.body.classList.contains('mode-dtv');}
function focusForRemote(el){if(el && (isDtv()||remoteNav)) el.focus();}
let lastInputTap=0;
document.addEventListener('pointerdown',e=>{
  setRemoteNav(false);
  if(e.target && e.target.tagName==='INPUT' && e.target.type!=='range') lastInputTap=Date.now();
},true);
document.addEventListener('touchstart',()=>setRemoteNav(false),{capture:true,passive:true});
document.addEventListener('contextmenu',e=>{ if(!(e.target && (e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA'))) e.preventDefault(); });
/* Isi kolom secara programatis tanpa seleksi teks/penanda seleksi. */
function setInputValue(input,value){
  input.value=value;
  try{input.setSelectionRange(value.length,value.length);}catch(e){}
  if(document.activeElement===input) input.blur();
  try{const s=window.getSelection&&window.getSelection();if(s)s.removeAllRanges();}catch(e){}
}

/* ---------- Indikator native ---------- */
function refreshStatus(){
  let st = null;
  try{ if(Native) st = JSON.parse(Native.getStatus()); }catch(e){}
  if(!st){
    const d=new Date();
    st={clock:String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'),
        battery:-1,charging:false,online:navigator.onLine,netLabel:navigator.onLine?'Online':'Offline'};
  }
  $('indClock').textContent = st.clock;
  $('stageClock').textContent = st.clock;
  $('indNetText').textContent = st.netLabel;
  $('stageNet').textContent = st.netLabel;
  const batt = st.battery>=0 ? st.battery+'%'+(st.charging?' ⚡':'') : '—';
  $('indBatteryText').textContent = batt;
  $('stageBattery').textContent = batt;
  if(st.battery>=0) $('battFill').setAttribute('width', Math.max(1, Math.round(17*st.battery/100)));
}
setInterval(refreshStatus, 5000);

/* ---------- Mode & kategori ---------- */
function renderModes(){
  document.querySelectorAll('.mode').forEach(b=>b.classList.toggle('on', b.dataset.mode===mode));
  /* Kolom kategori kiri dihapus: kategori menjadi chip di beranda. */
}
document.querySelectorAll('.mode').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;save();renderModes();renderContent();});

/* ---------- Katalog populer + riwayat lokal ---------- */
const POPULAR_TABS=[['indonesia','Indonesia'],['internasional','Internasional'],['nasional','Nasional']];
function catalogSongs(tab){ return (window.KK_CATALOG && window.KK_CATALOG[tab]) || []; }
function fmtViews(v){
  if(!v) return '';
  if(v>=1e6) return (v/1e6).toFixed(1).replace('.',',').replace(',0','')+' jt x ditonton';
  if(v>=1e3) return Math.round(v/1e3)+' rb x ditonton';
  return v+' x ditonton';
}
function thumbUrl(id){ return id ? 'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg' : 'panggung-1.jpg'; }
function catalogItem(song){ return {type:'youtube', id:song.id, title:song.t+' — '+song.a, sub:song.a, thumb:thumbUrl(song.id)}; }
function resolveCatalog(song, action){
  hideKeyboard();
  if(song.id){ const it=catalogItem(song); action==='queue' ? addQueue(it) : playNow(it); return; }
  toast('Mencari versi karaoke "'+song.t+'"…');
  searchSongs(song.k).then(d=>{
    const it=(d.items||[])[0];
    if(!it){ toast('Versi karaoke "'+song.t+'" belum ketemu. Coba cari manual ya.'); return; }
    const item={type:'youtube',id:it.id,title:song.t+' — '+song.a,sub:song.a,thumb:it.thumbnail||thumbUrl(it.id)};
    action==='queue' ? addQueue(item) : playNow(item);
  }).catch(()=>toast('Pencarian gagal. Periksa koneksi lalu coba lagi.'));
}
function recordPlay(item){
  if(!item || countedPlayToken===playToken) return;
  countedPlayToken=playToken;
  const key=item.type+':'+(item.id||item.path||item.title);
  const found=playHistory.find(h=>h.key===key);
  if(found){ found.count=(found.count||0)+1; found.last=Date.now(); found.title=item.title; found.sub=item.sub||found.sub; if(item.thumb)found.thumb=item.thumb; }
  else playHistory.push({key:key,type:item.type,id:item.id||null,path:item.path||null,mime:item.mime||'',title:item.title,sub:item.sub||'',thumb:item.thumb||(item.id?thumbUrl(item.id):''),count:1,last:Date.now()});
  playHistory=playHistory.slice(-200);
  try{ localStorage.setItem('kk-history',JSON.stringify(playHistory)); }catch(e){}
}
function mostPlayed(){ return playHistory.slice().sort((a,b)=>(b.count-a.count)||(b.last-a.last)); }
function historyItem(h){ return h.type==='youtube'
  ? {type:'youtube',id:h.id,title:h.title,sub:h.sub,thumb:h.thumb}
  : {type:'file',title:h.title,sub:'File Saya',path:h.path,mime:h.mime||''}; }
function songCard(song, idx){
  return `<article class="song-card" data-cat-card="${idx}" tabindex="0" role="button" aria-label="Putar ${esc(song.t)}">
    <div class="song-thumb"><img src="${esc(thumbUrl(song.id))}" alt="" loading="lazy">
    <span class="song-play"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span></div>
    <b class="song-title">${esc(song.t)}</b>
    <small class="song-artist">${esc(song.a)}${song.v?' · '+fmtViews(song.v):''}</small>
    <button class="add-btn song-add" data-cat-queue="${idx}" type="button">+ Antrean</button>
  </article>`;
}
function quickRow(song, idx){
  return `<div class="quick-row" data-cat-card="${idx}" tabindex="0" role="button" aria-label="Putar ${esc(song.t)}">
    <img src="${esc(thumbUrl(song.id))}" alt="" loading="lazy">
    <div class="quick-main"><b>${esc(song.t)}</b><small>${esc(song.a)}${song.v?' · '+fmtViews(song.v):''}</small></div>
    <button class="add-btn" data-cat-queue="${idx}" type="button">+ Antrean</button>
  </div>`;
}
function homeSections(){
  const songs=catalogSongs(popularTab);
  const tabLabel=(POPULAR_TABS.find(t=>t[0]===popularTab)||[])[1]||'Indonesia';
  const chips=POPULAR_TABS.map(([k,label])=>`<button class="chip ${popularTab===k?'on':''}" data-pop-tab="${k}" type="button">${label}</button>`).join('')
    + CATEGORIES.map(c=>`<button class="chip ${category===c?'on':''}" data-chip-cat="${esc(c)}" type="button">${esc(c)}</button>`).join('');
  const shelfSongs=showAllPopular?songs:songs.slice(0,18);
  const quick=songs.slice(18,30);
  const played=mostPlayed().slice(0,12);
  const playedHtml=played.length
    ? `<div class="shelf">${played.map((h,i)=>`
      <article class="song-card" data-hist-card="${i}" tabindex="0" role="button" aria-label="Putar ${esc(h.title)}">
        <div class="song-thumb"><img src="${esc(h.thumb||'panggung-1.jpg')}" alt="" loading="lazy">
        <span class="song-play"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span></div>
        <b class="song-title">${esc(h.title)}</b>
        <small class="song-artist">${h.type==='youtube'?'YouTube':'File Saya'} · diputar ${h.count}x di KaraokeKu</small>
        <button class="add-btn song-add" data-hist-queue="${i}" type="button">+ Antrean</button>
      </article>`).join('')}</div>`
    : `<div class="empty-box home-empty"><b>Belum ada lagu yang diputar</b>Lagu yang kamu putar akan muncul di sini, terurut yang paling sering diputar.</div>`;
  return `
  <div class="chip-row" role="tablist" aria-label="Pilihan favorit dan kategori">${chips}</div>
  <section class="home-section">
    <div class="shelf-head"><h2>Populer di ${esc(tabLabel)}</h2>
      <button class="see-all" id="seeAllPopular" type="button">${showAllPopular?'Tutup':'Lihat Semua'}</button></div>
    <div class="${showAllPopular?'song-grid':'shelf'}" id="popularShelf">${shelfSongs.map((song,i)=>songCard(song,i)).join('')}</div>
  </section>
  <section class="home-section">
    <div class="shelf-head"><h2>Pilihan Cepat</h2></div>
    <div class="quick-grid">${quick.map((song,i)=>quickRow(song,18+i)).join('')}</div>
  </section>
  <section class="home-section">
    <div class="shelf-head"><h2>Paling Sering Diputar</h2></div>
    ${playedHtml}
  </section>`;
}
function bindHomeSections(){
  const songs=catalogSongs(popularTab);
  document.querySelectorAll('[data-pop-tab]').forEach(b=>b.onclick=()=>{
    popularTab=b.dataset.popTab; showAllPopular=false;
    try{localStorage.setItem('kk-popular-tab',popularTab);}catch(e){}
    renderContent();
    const shelf=$('popularShelf'); if(shelf){shelf.classList.remove('shelf-in');void shelf.offsetWidth;shelf.classList.add('shelf-in');}
  });
  document.querySelectorAll('[data-chip-cat]').forEach(b=>b.onclick=()=>{
    hideKeyboard();
    if(category===b.dataset.chipCat){
      category=''; if($('searchInput').value===b.dataset.chipCat) setInputValue($('searchInput'),'');
      searchState={status:'idle',query:'',items:[],error:''};
      syncClearBtn(); renderContent(); hideKeyboard(); return;
    }
    category=b.dataset.chipCat;
    setInputValue($('searchInput'),category);
    syncClearBtn(); renderContent(); hideKeyboard();
    if(mode==='youtube') doSearch();
  });
  const seeAll=$('seeAllPopular');
  if(seeAll) seeAll.onclick=()=>{ showAllPopular=!showAllPopular; renderContent(); };
  document.querySelectorAll('[data-cat-card]').forEach(el=>{
    el.onclick=()=>resolveCatalog(songs[+el.dataset.catCard],'play');
    el.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){e.preventDefault();resolveCatalog(songs[+el.dataset.catCard],'play');} };
  });
  document.querySelectorAll('[data-cat-queue]').forEach(b=>b.onclick=e=>{
    e.stopPropagation(); resolveCatalog(songs[+b.dataset.catQueue],'queue');
  });
  const played=mostPlayed().slice(0,12);
  document.querySelectorAll('[data-hist-card]').forEach(el=>{
    el.onclick=()=>{hideKeyboard();playNow(historyItem(played[+el.dataset.histCard]));};
    el.onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){e.preventDefault();playNow(historyItem(played[+el.dataset.histCard]));} };
  });
  document.querySelectorAll('[data-hist-queue]').forEach(b=>b.onclick=e=>{
    e.stopPropagation(); addQueue(historyItem(played[+b.dataset.histQueue]));
  });
}

function renderContent(){
  if(mode==='youtube'){
    let body = '';
    if(searchState.status==='loading'){
      body = `<div class="empty-box"><b>Mencari lagu…</b>Sebentar, versi karaoke untuk “${esc(searchState.query)}” sedang dicarikan.</div>`;
    } else if(searchState.status==='error'){
      body = `<div class="empty-box"><b>Pencarian gagal</b>${esc(searchState.error)}<br><button class="cream-btn" id="retrySearch" type="button" style="margin-top:14px">Coba lagi</button></div>`;
    } else if(searchState.status==='done' && searchState.items.length){
      body = `<p class="label" style="margin:16px 0 4px">Hasil untuk “${esc(searchState.query)}” · ${searchState.items.length} video karaoke</p>` +
        searchState.items.map((it,i)=>`
        <div class="row result-row" data-result="${i}" style="animation-delay:${Math.min(i,10)*45}ms">
          <span class="num">${String(i+1).padStart(2,'0')}</span>
          <img class="thumb" src="${esc(it.thumbnail)}" alt="" loading="lazy">
          <div class="result-main"><b class="title">${esc(it.title)}</b>
          <small>${esc(it.channel)}${it.duration?' · '+esc(it.duration):''}${it.viewsText?' · '+esc(it.viewsText)+' x ditonton':''}</small></div>
          <div class="row-actions">
            <button class="play-btn" data-play-result="${i}" type="button">Putar</button>
            <button class="add-btn" data-queue-result="${i}" type="button">+ Antrean</button>
          </div>
        </div>`).join('');
    } else if(searchState.status==='done'){
      body = `<div class="empty-box"><b>Tidak ketemu</b>Tidak ada video karaoke untuk “${esc(searchState.query)}”. Coba judul atau penyanyi lain.</div>`;
    } else {
      body = homeSections();
    }
    const heroCompact = searchState.status!=='idle';
    $('content').innerHTML = (searchState.status==='idle' ? '' : heroCompact ? `
      <div class="hero hero-compact">
        <div>
          <p class="label">Mode YouTube</p>
          <h1>Malam ini <em>nyanyi</em> apa?</h1>
        </div>
      </div>` : `
      <div class="hero">
        <div>
          <p class="label">Mode YouTube</p>
          <h1>Malam ini <em>nyanyi</em> apa?</h1>
          <p>Ketik judul lagu atau penyanyi di atas, lalu tekan Cari. Versi karaokenya dicarikan otomatis dan diputar layar penuh di KaraokeKu.</p>
        </div>
        <img src="panggung-1.jpg" alt="Suasana panggung karaoke">
      </div>`) + `
      ${body}
      <p class="fineprint">Lagu diputar lewat pemutar resmi YouTube dengan tombol KaraokeKu. Iklan mengikuti YouTube kecuali memakai YouTube Premium.</p>`;
    if(searchState.status==='idle') bindHomeSections();
    const ytItem = it => ({type:'youtube', id:it.id, title:it.title, sub:it.channel||'YouTube', thumb:it.thumbnail||thumbUrl(it.id)});
    document.querySelectorAll('[data-play-result]').forEach(b=>b.onclick=e=>{e.stopPropagation();hideKeyboard();playNow(ytItem(searchState.items[+b.dataset.playResult]));});
    document.querySelectorAll('[data-queue-result]').forEach(b=>b.onclick=e=>{e.stopPropagation();hideKeyboard();addQueue(ytItem(searchState.items[+b.dataset.queueResult]));});
    document.querySelectorAll('[data-result]').forEach(r=>r.onclick=()=>{ hideKeyboard();
      const it = searchState.items[+r.dataset.result];
      pendingChoice = ytItem(it);
      $('chooseTitle').textContent = it.title;
      $('chooseOverlay').hidden = false;
    });
    const retry = $('retrySearch'); if(retry) retry.onclick = doSearch;
  } else {
    const rows = files.map((f,i)=>`
      <div class="row">
        <span class="num">${String(i+1).padStart(2,'0')}</span>
        <div><b class="title">${esc(f.name)}</b><small>File di perangkat ini · tanpa iklan</small>
        <div style="margin-top:6px"><span class="tag own">File Saya</span></div></div>
        <div class="row-actions">
          <button class="play-btn" data-play-file="${i}" type="button">Putar</button>
          <button class="add-btn" data-queue-file="${i}" type="button">+ Antrean</button>
          <button class="add-btn" data-remove-file="${i}" type="button">Hapus</button>
        </div>
      </div>`).join('');
    $('content').innerHTML = `
      <div class="hero">
        <div>
          <p class="label">Mode File Saya</p>
          <h1>Koleksi <em>lagumu</em> sendiri</h1>
          <p>Lagu dari file perangkat ini, pasti tanpa iklan dan bisa diputar offline.</p>
        </div>
        <img src="panggung-1.jpg" alt="Suasana panggung karaoke">
      </div>
      <button class="upload" id="addFileBtn" type="button">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#E86A2C" stroke-width="1.8" stroke-linecap="round"><path d="M12 16V4m0 0 4 4m-4-4L8 8"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
        <span><b>Tambah file lagu</b><small>Pilih MP3/MP4 dari perangkat. File disalin ke KaraokeKu agar tetap ada.</small></span>
      </button>
      ${files.length ? rows : '<div class="empty-box"><b>Koleksi masih kosong</b>Belum ada file lagu. Tekan Tambah file lagu untuk memasukkan lagumu.</div>'}
      <p class="fineprint">Penghapus vokal untuk file yang masih bervokal belum aktif di versi ini; prosesnya nanti di worker terpisah, bukan di tablet.</p>`;
    $('addFileBtn').onclick = ()=>{ if(Native) Native.pickFiles(); else toast('Pemilih file hanya ada di aplikasi KaraokeKu.'); };
    document.querySelectorAll('[data-play-file]').forEach(b=>b.onclick=()=>playNow(fileItem(files[+b.dataset.playFile])));
    document.querySelectorAll('[data-queue-file]').forEach(b=>b.onclick=()=>addQueue(fileItem(files[+b.dataset.queueFile])));
    document.querySelectorAll('[data-remove-file]').forEach(b=>b.onclick=()=>{
      files.splice(+b.dataset.removeFile,1); save(); renderContent(); toast('File dihapus dari koleksi KaraokeKu.');
    });
  }
}
function fileItem(f){ return {type:'file', title:f.name.replace(/\.[^.]+$/,''), sub:'File Saya', path:f.path, mime:f.mime||''}; }

/* ---------- Pencarian ---------- */
/* Jalur utama: jembatan native mencari dari IP perangkat ini (YouTube
   menolak sebagian IP server untuk query baru). Cadangan: endpoint
   server, dicoba ulang sekali otomatis sebelum pesan gagal tampil. */
let searchToken = 0;
const nativeSearchWaiters = {};
window.onNativeSearch = function(token, data){
  const w = nativeSearchWaiters[token]; delete nativeSearchWaiters[token];
  if(w) w.resolve(data);
};
window.onNativeSearchError = function(token, message){
  const w = nativeSearchWaiters[token]; delete nativeSearchWaiters[token];
  if(w) w.reject(new Error(message || 'Pencarian perangkat gagal.'));
};
function nativeSearch(q){
  return new Promise((resolve, reject)=>{
    const token = 's' + (++searchToken) + '-' + Date.now();
    const timer = setTimeout(()=>{
      delete nativeSearchWaiters[token];
      reject(new Error('Pencarian perangkat terlalu lama.'));
    }, 30000);
    nativeSearchWaiters[token] = {
      resolve: d=>{ clearTimeout(timer); resolve(d); },
      reject: e=>{ clearTimeout(timer); reject(e); }
    };
    Native.searchYouTube(q, token);
  });
}
function serverSearchOnce(q){
  const ctrl = ('AbortController' in window) ? new AbortController() : null;
  const timer = ctrl ? setTimeout(()=>ctrl.abort(), 30000) : null;
  return fetch(SEARCH_API + encodeURIComponent(q), ctrl ? {signal:ctrl.signal} : {})
    .then(r=>r.json().then(d=>({ok:r.ok, d})))
    .then(({ok,d})=>{
      if(timer) clearTimeout(timer);
      if(!ok || d.error) throw new Error(d.error || 'Server pencarian bermasalah.');
      return d;
    })
    .catch(e=>{ if(timer) clearTimeout(timer); throw e; });
}
function serverSearch(q){
  return serverSearchOnce(q).catch(()=>new Promise(r=>setTimeout(r,1200))
    .then(()=>serverSearchOnce(q)));
}

function hideKeyboard(){
  const startedAt=Date.now();
  const doHide=()=>{
    // Jangan melawan pengguna yang baru saja mengetuk kolom pencarian.
    if(lastInputTap>startedAt) return;
    try{
      document.querySelectorAll('input[type="search"],input[type="text"]').forEach(inp=>{
        try{inp.setSelectionRange(inp.value.length,inp.value.length);}catch(e){}
        if(document.activeElement===inp) inp.blur();
      });
      const a=document.activeElement;
      if(a && a.tagName==='INPUT') a.blur();
      const s=window.getSelection&&window.getSelection(); if(s) s.removeAllRanges();
      // Fokus pindah ke wadah non-input agar keyboard tidak dipanggil lagi
      // oleh penjaga fokus/render ulang. Di DTV/remote fokus dibiarkan.
      if(!isDtv() && !remoteNav){
        const target=(!$('stage').hidden ? $('stage') : $('mainScreen'));
        if(target && document.activeElement!==target){
          try{target.focus({preventScroll:true});}catch(e){target.focus();}
        }
      }
    }catch(e){}
    try{ if(Native && Native.hideKeyboard) Native.hideKeyboard(); }catch(e){}
  };
  doHide();
  // Ulang setelah render selesai: render kategori/hasil bisa mengembalikan
  // fokus ke kolom pencarian di WebView Android.
  [60,180,400,800].forEach(ms=>setTimeout(doHide,ms));
}
function searchSongs(q){
  const primary = (Native && Native.searchYouTube) ? nativeSearch(q) : serverSearch(q);
  return primary.catch(()=> (Native && Native.searchYouTube)
    ? serverSearch(q) : Promise.reject(new Error('gagal')));
}
function doSearch(){
  hideKeyboard();
  const q = $('searchInput').value.trim();
  if(mode==='file'){
    const hit = files.findIndex(f=>f.name.toLowerCase().includes(q.toLowerCase()));
    if(q && hit>=0) playNow(fileItem(files[hit]));
    else toast(q ? 'Tidak ada file yang cocok. Tambah file dulu atau ganti kata cari.' : 'Ketik judul file lagumu.');
    return;
  }
  if(!q){ toast('Ketik judul lagu atau penyanyi dulu.'); return; }
  searchState = {status:'loading', query:q, items:[], error:''};
  renderContent();
  searchSongs(q)
    .then(d=>{
      if(searchState.query!==q) return;
      searchState = {status:'done', query:q, items:Array.isArray(d.items)?d.items:[], error:''};
      renderContent(); hideKeyboard();
    })
    .catch(()=>{
      if(searchState.query!==q) return;
      searchState = {status:'error', query:q, items:[],
        error:'Tidak bisa mengambil hasil pencarian. Periksa koneksi internet lalu coba lagi.'};
      renderContent(); hideKeyboard();
    });
}
$('searchBtn').onclick = doSearch;
$('searchInput').addEventListener('keydown', e=>{ if(e.key==='Enter') doSearch(); });
function syncClearBtn(){ $('clearSearch').hidden = !$('searchInput').value; }
// Mengedit/menghapus isi kolom manual mematikan kategori aktif,
// dan tulisan kategori tidak boleh muncul lagi sendiri.
$('searchInput').addEventListener('input', ()=>{
  syncClearBtn();
  if(category && $('searchInput').value!==category){
    category = '';
    renderModes();
  }
});
$('clearSearch').onclick = e=>{ e.preventDefault(); e.stopPropagation();
  setInputValue($('searchInput'),'');
  category = '';
  searchState = {status:'idle', query:'', items:[], error:''};
  syncClearBtn(); renderModes(); renderContent();
  hideKeyboard();
};

window.onYouTubeChosen = function(id){
  pendingChoice = {type:'youtube', id:id, title:'Lagu YouTube', sub:'YouTube'};
  $('chooseTitle').textContent = 'Memuat judul lagu…';
  $('chooseOverlay').hidden = false;
  fetch('https://www.youtube.com/oembed?url='+encodeURIComponent('https://www.youtube.com/watch?v='+id)+'&format=json')
    .then(r=>r.json()).then(d=>{
      if(pendingChoice && pendingChoice.id===id){
        pendingChoice.title = d.title || pendingChoice.title;
        pendingChoice.sub = d.author_name || 'YouTube';
        $('chooseTitle').textContent = pendingChoice.title;
      }
    }).catch(()=>{ $('chooseTitle').textContent = 'Lagu YouTube'; });
};
$('choosePlay').onclick = ()=>{ const it=pendingChoice; pendingChoice=null; $('chooseOverlay').hidden=true; if(it) playNow(it); };
$('chooseQueue').onclick = ()=>{ const it=pendingChoice; pendingChoice=null; $('chooseOverlay').hidden=true; if(it) addQueue(it); };
$('chooseCancel').onclick = ()=>{ pendingChoice=null; $('chooseOverlay').hidden=true; };

window.onFilesPicked = function(list){
  if(!list || !list.length){ toast('Tidak ada file yang ditambahkan.'); return; }
  list.forEach(f=>files.push(f));
  save(); mode='file'; renderModes(); renderContent();
  toast(list.length+' file ditambahkan ke File Saya.');
};

/* ---------- Antrean ---------- */
function addQueue(item){
  queue.push(item); save(); renderQueue();
  toast('Masuk antrean: '+item.title);
}
function renderQueue(){
  $('queueCount').textContent = queue.length ? queue.length+' lagu menunggu' : '';
  $('queueEmpty').hidden = queue.length>0;
  $('stageQueueEmpty').hidden = queue.length>0;
  const html = queue.map((q,i)=>`
    <li class="qitem${i===0?' qitem-next':''}"><i>${i+1}</i>
      <button class="qplay" data-qplay="${i}" type="button" title="Ketuk untuk langsung memutar lagu ini" aria-label="Putar sekarang: ${esc(q.title)}"><b>${esc(q.title)}</b><span>${q.type==='youtube'?'YouTube':'File Saya'}${q.sub&&q.sub!=='YouTube'&&q.sub!=='File Saya'?' · '+esc(q.sub):''}</span></button>
      <span class="qactions">${i===0?'<span class="next-tag">NEXT</span>':''}
        <button class="qplay-btn" data-qplay="${i}" type="button" title="Putar sekarang" aria-label="Putar sekarang: ${esc(q.title)}"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg><span>Putar</span></button>
        <button data-qup="${i}" type="button" ${i===0?'disabled':''} title="Naikkan urutan (dahulukan)" aria-label="Naikkan urutan ${esc(q.title)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 15 7-7 7 7"/></svg></button>
        <button data-qdown="${i}" type="button" ${i===queue.length-1?'disabled':''} title="Turunkan urutan" aria-label="Turunkan urutan ${esc(q.title)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 9 7 7 7-7"/></svg></button>
        <button class="qremove" data-qremove="${i}" type="button" title="Hapus dari antrean" aria-label="Hapus ${esc(q.title)} dari antrean">✕</button>
      </span>
    </li>`).join('');
  $('queueList').innerHTML = html;
  $('stageQueueList').innerHTML = html;
  const pql=$('panelQueueList'); if(pql) pql.innerHTML = html;
  const pqe=$('panelQueueEmpty'); if(pqe) pqe.hidden = queue.length>0;
  const pqc=$('panelQueueCount'); if(pqc) pqc.textContent = queue.length ? '· '+queue.length+' lagu' : '';
  const stb=$('queueTabBadge'); if(stb){ stb.hidden=!queue.length; stb.textContent=queue.length; }
  document.querySelectorAll('[data-qremove]').forEach(b=>b.onclick=e=>{
    e.stopPropagation();
    queue.splice(+b.dataset.qremove,1); save(); renderQueue();
  });
  document.querySelectorAll('[data-qplay]').forEach(b=>b.onclick=()=>playQueueAt(+b.dataset.qplay));
  document.querySelectorAll('[data-qup]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); moveQueue(+b.dataset.qup,-1); });
  document.querySelectorAll('[data-qdown]').forEach(b=>b.onclick=e=>{ e.stopPropagation(); moveQueue(+b.dataset.qdown,1); });
  $('queueNowTitle').textContent = nowPlaying ? nowPlaying.title : 'Belum ada lagu';
  $('queueNowSub').textContent = nowPlaying
    ? (nowPlaying.type==='youtube'?'YouTube':'File Saya')+' · penilaian otomatis berjalan'
    : 'Pilih lagu untuk mulai menyanyi.';
  updateMarquee();
  if($('stage').classList.contains('panel-open')) armPanelAutoHide();
}
/* Ketuk lagu di antrean: langsung lompat memutar lagu itu.
   Lagu yang dilompati tetap di antrean dengan urutan yang sama,
   jadi sesudah lagu pilihan selesai, giliran kembali ke urutan itu. */
function playQueueAt(i){
  const item = queue[i];
  if(!item) return;
  queue.splice(i,1); save();
  if($('stage').classList.contains('panel-open')) setPanel(false);
  /* Langsung lompat dan memutar lagu pilihan, dari keadaan jeda
     maupun jalan: penilaian lagu sebelumnya dihentikan tanpa
     menunggu layar nilai, penilaian lagu baru mulai otomatis
     saat lagu baru benar-benar diputar. */
  pendingPlayItem = null;
  if(Native && scoringFor) Native.stopScoring('cancel');
  scoringFor = null; scoreErrorMsg = '';
  clearScoreTimers();
  $('scoreOverlay').hidden = true;
  playNow(item);
  toast('Memutar: '+item.title+(queue.length?' · lagu lain tetap di antrean':''));
}
/* Naik/turun urutan antrean: yang paling atas berlabel NEXT dan
   langsung berlaku untuk lagu berikutnya. */
function moveQueue(i,dir){
  const j=i+dir;
  if(j<0 || j>=queue.length) return;
  const tmp=queue[i]; queue[i]=queue[j]; queue[j]=tmp;
  save(); renderQueue();
}
function updateMarquee(){
  const next = queue[0];
  $('marqueeText').innerHTML = next
    ? '<b>'+esc(next.title)+'</b>' + (next.sub && next.sub!=='YouTube' && next.sub!=='File Saya' ? ' <span>— '+esc(next.sub)+'</span>' : '') + '   •   '
    : 'Antrean kosong, pilih lagu berikutnya.';
}

/* ---------- Panggung layar penuh ---------- */
/* Tombol Kembali kecil di pojok atas, baris kontrol bawah tetap bersih */
(function(){ const b=$('ctlBack'); if(b){ b.classList.add('ctl-back-top'); $('stageTop').prepend(b); } })();
/* Kualitas video YouTube: Otomatis / HD (utamakan 1080p) / Hemat (480p).
   Diterapkan sejauh API pemutar resmi mengizinkan; YouTube tetap
   menentukan kualitas akhir mengikuti koneksi dan video. */
let videoQuality = localStorage.getItem('kk-video-quality') || 'auto';
const QUALITY_LABEL={auto:'Otomatis',hd:'Kualitas HD',hemat:'Hemat'};
const QUALITY_API={hd:'hd1080',hemat:'large'};
const QUALITY_ACTUAL={hd1080:'1080p',hd720:'720p',large:'480p',medium:'360p',small:'240p',tiny:'144p',highres:'HD+'};
function applyVideoQuality(){
  if(ytPlayer && ytReady && QUALITY_API[videoQuality]){
    try{ ytPlayer.setPlaybackQuality(QUALITY_API[videoQuality]); }catch(e){}
  }
  renderQualitySetting();
}
function actualQualityLabel(){
  try{
    if(ytPlayer && ytReady && ytPlayer.getPlaybackQuality){
      const q=ytPlayer.getPlaybackQuality();
      if(q && QUALITY_ACTUAL[q]) return QUALITY_ACTUAL[q];
    }
  }catch(e){}
  return '';
}
function renderQualitySetting(){
  document.querySelectorAll('[data-video-quality]').forEach(b=>
    b.classList.toggle('on', b.dataset.videoQuality===videoQuality));
  const actual=actualQualityLabel();
  const st=$('qualityStatus');
  if(st) st.textContent = QUALITY_LABEL[videoQuality]+(actual?' · sedang diputar '+actual:'')+
    (videoQuality==='auto'?' mengikuti koneksi.':'');
  const sq=$('stageQuality');
  if(sq){ sq.hidden=!actual; sq.textContent=actual; }
  const ql=$('ctlQualityLabel');
  if(ql) ql.textContent=(videoQuality==='hd'?'HD':QUALITY_LABEL[videoQuality])+(actual?' · '+actual:'');
  document.querySelectorAll('[data-quality-menu]').forEach(b=>
    b.classList.toggle('on', b.dataset.qualityMenu===videoQuality));
}
document.querySelectorAll('[data-video-quality]').forEach(b=>b.onclick=()=>{
  videoQuality=b.dataset.videoQuality;
  localStorage.setItem('kk-video-quality',videoQuality);
  applyVideoQuality();
  toast('Kualitas video: '+QUALITY_LABEL[videoQuality]);
});
renderQualitySetting();
let qualityMenuOpen=false;
function setQualityMenu(open){
  qualityMenuOpen=!!open;
  $('qualityMenu').hidden=!qualityMenuOpen;
  if(qualityMenuOpen) showUi();
}
$('ctlQuality').onclick=e=>{ e.stopPropagation(); setQualityMenu(!qualityMenuOpen); showUi(); };
document.querySelectorAll('[data-quality-menu]').forEach(b=>b.onclick=e=>{
  e.stopPropagation();
  videoQuality=b.dataset.qualityMenu;
  localStorage.setItem('kk-video-quality',videoQuality);
  setQualityMenu(false); applyVideoQuality(); showUi();
  toast('Kualitas video: '+QUALITY_LABEL[videoQuality]);
});
window.onYouTubeIframeAPIReady = function(){ ytApiReady = true; };
function showStage(item){
  $('stage').hidden = false;
  $('stageTitle').textContent = item.title;
  $('stageSource').textContent = item.type==='youtube' ? 'YouTube' : 'File Saya';
  $('scoreOverlay').hidden = true;
  updateProgress(0,0);
  showUi();
  refreshStatus();
}
function hideStage(){
  $('stage').classList.remove('panel-open','panel-left','panel-right');
  fadeBacksound(true);
  stopPlayers();
  $('stage').hidden = true;
  nowPlaying = null; scoringFor = null;
  renderQueue();
}
function stopPlayers(){
  desiredPlaying = false;
  if(document.getElementById('ctlPlayIcon')) setPlayIcon(false);
  playToken++;
  clearTimeout(playWatchdog); playWatchdog = null;
  hideLoading();
  if(ytPlayer && ytReady){ try{ ytPlayer.stopVideo(); }catch(e){} }
  if(fileEl){ try{ fileEl.pause(); }catch(e){} fileEl = null; }
  const fp=$('filePlayer'); if(fp) fp.remove();
  const ab=document.querySelector('.audio-backdrop'); if(ab) ab.remove();
  /* Pemutar YouTube dipertahankan hidup untuk lagu berikutnya:
     membuat pemutar baru tiap lagu adalah sumber lagu tidak mulai. */
}
function showLoading(text){
  $('loadingText').textContent = text || 'Memuat lagu…';
  $('tapPlayBtn').hidden = true;
  document.querySelector('.loading-ring').style.display = '';
  $('loadingOverlay').hidden = false;
}
function hideLoading(){ const o=$('loadingOverlay'); if(o) o.hidden = true; }
function showTapToPlay(){
  $('loadingText').textContent = 'Lagu belum mulai diputar';
  document.querySelector('.loading-ring').style.display = 'none';
  $('tapPlayBtn').hidden = false;
  $('loadingOverlay').hidden = false;
}
function playNow(item){
  stopPlayers();
  $('scoreChip').hidden = false;
  $('scoreChipText').textContent = Native ? 'Penilaian aktif' : 'Penilaian hanya di aplikasi';
  fadeBacksound(false);
  clearScoreTimers();
  nowPlaying = item;
  desiredPlaying = true;
  setPlayIcon(true);
  showStage(item);
  renderQueue();
  if(item.type==='youtube') playYouTube(item);
  else playFile(item);
}
function playYouTube(item){
  const token = ++playToken;
  showLoading('Memuat lagu…');
  if(!$('ytMount')) $('stageMedia').innerHTML = '<div id="ytMount"></div>';
  const startPlayback = ()=>{
    if(token!==playToken || !ytPlayer || !ytReady) return;
    try{
      ytPlayer.setVolume(+$('ctlVolume').value);
      ytPlayer.setPlaybackRate(playbackRate);
      if(QUALITY_API[videoQuality]){ try{ ytPlayer.setPlaybackQuality(QUALITY_API[videoQuality]); }catch(e){} }
      const vid = ytPlayer.getVideoData && ytPlayer.getVideoData().video_id;
      if(vid !== item.id) ytPlayer.loadVideoById(item.id);
      else ytPlayer.playVideo();
    }catch(e){ try{ ytPlayer.loadVideoById(item.id); }catch(err){} }
    watchPlayback(token, item, 0);
  };
  const create = ()=>{
    if(token!==playToken) return;
    ytPlayer = new YT.Player('ytMount', {
      width:'100%', height:'100%', videoId:item.id,
      /* Parameter resmi pemutar YouTube: kontrol, tombol layar penuh,
         anotasi, dan video terkait dimatikan sejauh API mengizinkan.
         Judul/channel, bagikan, dan kartu "Video lainnya" yang muncul
         saat jeda/selesai adalah tampilan bawaan YouTube yang tidak
         bisa dimatikan lewat parameter resmi. */
      playerVars:{controls:0, fs:0, rel:0, iv_load_policy:3, playsinline:1, autoplay:1, modestbranding:1, disablekb:1},
      events:{
        onReady:e=>{ ytReady=true; applyVideoQuality(); startPlayback(); },
        onStateChange:e=>{
          /* Pemutar dipakai ulang antar lagu: jangan ikat handler ke token lagu
             pertama, atau ikon jeda/putar berhenti berganti di lagu berikutnya. */
          if(!nowPlaying || nowPlaying.type!=='youtube') return;
          const vid = ytPlayer && ytPlayer.getVideoData ? ytPlayer.getVideoData().video_id : null;
          if(vid && nowPlaying.id && vid!==nowPlaying.id && e.data!==YT.PlayerState.PLAYING) return;
          if(e.data===YT.PlayerState.PLAYING){ desiredPlaying=true; hideLoading(); setPlayIcon(true); recordPlay(nowPlaying); startScoringOnce(); }
          else if(e.data===YT.PlayerState.BUFFERING){ if(desiredPlaying) showLoading('Memuat lagu…'); setPlayIcon(desiredPlaying); }
          else if(e.data===YT.PlayerState.PAUSED){ desiredPlaying=false; setPlayIcon(false); showUi(); if(Native) Native.pauseScoring(); }
          else if(e.data===YT.PlayerState.ENDED){ desiredPlaying=false; setPlayIcon(false); onSongEnded(); }
          else if(e.data===YT.PlayerState.CUED || e.data===YT.PlayerState.UNSTARTED){ setPlayIcon(desiredPlaying); }
        },
        onPlaybackQualityChange:()=>renderQualitySetting(),
        onError:()=>{
          if(token!==playToken) return;
          const alt = (searchState.items||[]).find(x=>x.id!==item.id && x.embeddable!==false);
          if(alt){
            toast('Video itu tidak mengizinkan diputar di aplikasi. Mencoba video karaoke lain…');
            playNow({type:'youtube', id:alt.id, title:alt.title, sub:alt.channel||'YouTube'});
          } else {
            hideLoading();
            toast('Video ini tidak bisa diputar di dalam aplikasi. Kembali dan pilih video karaoke lain.');
            $('ctlBack').click();
          }
        }
      }
    });
  };
  if(ytPlayer && ytReady) startPlayback();
  else if(ytApiReady && window.YT && YT.Player) create();
  else {
    let waited = 0;
    const wait = setInterval(()=>{
      if(token!==playToken){ clearInterval(wait); return; }
      if(window.YT && YT.Player){ clearInterval(wait); ytApiReady=true; create(); }
      else if((waited+=300) >= 12000){ clearInterval(wait); showTapToPlay(); }
    }, 300);
  }
}
/* Pantau mulai putar: coba lagi otomatis, terakhir tombol ketuk. */
function watchPlayback(token, item, attempt){
  clearTimeout(playWatchdog);
  playWatchdog = setTimeout(()=>{
    if(token!==playToken || !nowPlaying) return;
    if(!desiredPlaying) return; // pengguna menjeda: jangan hidupkan lagi sendiri
    let state = null;
    try{ state = (ytPlayer && ytReady) ? ytPlayer.getPlayerState() : null; }catch(e){}
    if(state===1){ hideLoading(); return; }              // PLAYING
    if(state===3 && attempt<6){ watchPlayback(token,item,attempt+1); return; } // BUFFERING
    if(attempt>=4){ showTapToPlay(); return; }
    try{
      if(ytPlayer && ytReady){
        if(attempt>=1) ytPlayer.loadVideoById(item.id);
        else ytPlayer.playVideo();
      }
    }catch(e){}
    watchPlayback(token, item, attempt+1);
  }, 2500);
}
$('tapPlayBtn').onclick = ()=>{
  if(!nowPlaying) return;
  showLoading('Memuat lagu…');
  if(nowPlaying.type==='youtube'){
    const token = playToken;
    if(ytPlayer && ytReady){
      try{ ytPlayer.loadVideoById(nowPlaying.id); }catch(e){ try{ ytPlayer.playVideo(); }catch(err){} }
      watchPlayback(token, nowPlaying, 0);
    } else {
      playYouTube(nowPlaying);
    }
  } else if(fileEl){
    fileEl.play().then(hideLoading).catch(showTapToPlay);
  }
};
function playFile(item){
  const isVideo = (item.mime||'').startsWith('video');
  const src = 'https://karaokeku-delta.vercel.app/app/localfile?path=' + encodeURIComponent(item.path);
  showLoading('Memuat lagu…');
  const oldFp=$('filePlayer'); if(oldFp) oldFp.remove();
  const oldAb=document.querySelector('.audio-backdrop'); if(oldAb) oldAb.remove();
  const holder=document.createElement('div'); holder.innerHTML = isVideo
    ? `<video id="filePlayer" src="${esc(src)}" autoplay playsinline></video>`
    : `<div class="audio-backdrop"><img src="panggung-1.jpg" alt=""><h2>${esc(item.title)}</h2><p>File Saya · tanpa iklan</p></div><audio id="filePlayer" src="${esc(src)}" autoplay></audio>`;
  while(holder.firstChild) $('stageMedia').appendChild(holder.firstChild);
  fileEl = $('filePlayer');
  fileEl.volume = $('ctlVolume').value/100;
  fileEl.playbackRate = playbackRate;
  fileEl.addEventListener('playing', ()=>{ if(fileEl!==$('filePlayer')) return; desiredPlaying=true; hideLoading(); setPlayIcon(true); recordPlay(item); startScoringOnce(); });
  fileEl.addEventListener('waiting', ()=>showLoading('Memuat lagu…'));
  fileEl.addEventListener('pause', ()=>{ if(fileEl!==$('filePlayer')) return; desiredPlaying=false; setPlayIcon(false); if(Native && !fileEl.ended) Native.pauseScoring(); });
  fileEl.addEventListener('ended', onSongEnded);
  fileEl.play().catch(()=>{ desiredPlaying=false; setPlayIcon(false); showTapToPlay(); });
}
function setPlayIcon(playing){
  const btn=$('ctlPlayPause'), icon=$('ctlPlayIcon'), label=$('ctlPlayLabel');
  if(!btn || !icon || !label) return;
  /* Lagu berjalan -> tombol menawarkan Jeda (ikon pause).
     Lagu dijeda -> tombol menawarkan Putar (ikon play). */
  icon.innerHTML = playing
    ? '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>'
    : '<path d="M8 5v14l11-7z"/>';
  label.textContent = playing ? 'Jeda' : 'Putar';
  btn.setAttribute('aria-label', playing ? 'Jeda lagu' : 'Putar lagu');
  btn.title = playing ? 'Jeda' : 'Putar';
  btn.dataset.state = playing ? 'playing' : 'paused';
}
function actualPlaying(){
  if(nowPlaying && nowPlaying.type==='youtube' && ytPlayer && ytReady){
    try{ return ytPlayer.getPlayerState() === YT.PlayerState.PLAYING; }catch(e){ return desiredPlaying; }
  }
  if(fileEl) return !fileEl.paused && !fileEl.ended;
  return false;
}
function isPlaying(){ return actualPlaying() || desiredPlaying; }
function syncPlayIcon(){
  if(!nowPlaying){ desiredPlaying=false; setPlayIcon(false); return; }
  if(nowPlaying.type==='youtube' && ytPlayer && ytReady){
    let st=null; try{ st=ytPlayer.getPlayerState(); }catch(e){}
    if(st===1) desiredPlaying=true;       // PLAYING
    else if(st===2 || st===0) desiredPlaying=false; // PAUSED / ENDED
    // BUFFERING/CUED: pertahankan keinginan pengguna
  } else if(fileEl){
    desiredPlaying = !fileEl.paused && !fileEl.ended;
  }
  setPlayIcon(desiredPlaying);
}
function togglePlayPause(){
  if(!nowPlaying) return;
  const target = !desiredPlaying;
  desiredPlaying = target;
  setPlayIcon(target); // berubah seketika saat diketuk, tidak menunggu event pemutar
  try{
    if(nowPlaying.type==='youtube' && ytPlayer && ytReady){
      target ? ytPlayer.playVideo() : ytPlayer.pauseVideo();
    } else if(fileEl){
      if(target){ const pr=fileEl.play(); if(pr && pr.catch) pr.catch(()=>{ desiredPlaying=false; setPlayIcon(false); showTapToPlay(); }); }
      else fileEl.pause();
    }
  }catch(e){}
  setTimeout(syncPlayIcon, 400);
  showUi();
}
$('ctlPlayPause').onclick = togglePlayPause;
$('ctlVolume').addEventListener('input', e=>{
  const v = +e.target.value;
  if(ytPlayer && ytReady) ytPlayer.setVolume(v);
  if(fileEl) fileEl.volume = v/100;
});
$('ctlBack').onclick = ()=>{
  if(scoringFor && Native) Native.stopScoring('cancel');
  scoringFor = null;
  hideStage();
};
if($('ctlQueue')) $('ctlQueue').onclick = ()=>{ setPanel(!$('stage').classList.contains('panel-left'),'left'); };
$('closeStageQueue').onclick = ()=>{ $('stageQueue').hidden = true; };
$('stage').addEventListener('click', e=>{
  if(e.target.closest('.stage-controls') || e.target.closest('.song-progress') || e.target.closest('.side-panel') || e.target.closest('.stage-queue') || e.target.closest('.score-overlay') || e.target.closest('.side-tab') || e.target.closest('#tapLayer') || e.target.closest('#ctlBack')) return;
  if($('stage').classList.contains('panel-open')){ setPanel(false); showUi(); return; }
  toggleUi();
});
/* Lapisan ketuk transparan di atas video: iframe YouTube menelan ketukan,
   jadi lapisan ini menangkap ketukan di area video sebagai saklar
   kontrol: ketuk pertama kontrol tampil, ketuk berikutnya kontrol
   langsung hilang saat itu juga. Tombol, menu kecepatan, progres,
   panel, dan tab samping berada di atas lapisan ini. */
let lastTap={time:0,side:'',wasHidden:false};
let seekHintTimer=null;
function showSeekHint(text,side){
  const h=$('seekHint');
  h.textContent=text; h.hidden=false;
  h.className='seek-hint show '+side;
  clearTimeout(seekHintTimer);
  seekHintTimer=setTimeout(()=>{ h.classList.remove('show'); h.hidden=true; },650);
}
$('tapLayer').addEventListener('pointerdown', e=>{
  e.stopPropagation();
  /* Panel terbuka: ketuk area video di luar panel menutup panel saja,
     lagu tidak ikut jeda dan kontrol tetap tampil. */
  if($('stage').classList.contains('panel-open')){ setPanel(false); showUi(); return; }
  const rect=$('tapLayer').getBoundingClientRect();
  const side=(e.clientX-rect.left) < rect.width/2 ? 'left' : 'right';
  const now=Date.now();
  if(now-lastTap.time<340 && side===lastTap.side){
    /* Ketuk dua kali: kembalikan keadaan kontrol sebelum ketuk pertama,
       lalu lompat 10 detik sesuai sisi. */
    if(lastTap.wasHidden) $('stage').classList.add('hide-ui'); else showUi();
    seekBy(side==='left'?-10:10);
    showSeekHint(side==='left'?'−10 detik':'+10 detik',side);
    lastTap={time:0,side:'',wasHidden:false};
    return;
  }
  lastTap={time:now,side:side,wasHidden:$('stage').classList.contains('hide-ui')};
  toggleUi();
});
/* ---------- Penanda waktu lagu ---------- */
function fmtTime(sec){
  if(!isFinite(sec) || sec<0) sec=0;
  sec=Math.floor(sec);
  const h=Math.floor(sec/3600), m=Math.floor(sec%3600/60), s=sec%60;
  return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s).padStart(2,'0');
}
function songTimes(){
  try{
    if(nowPlaying && nowPlaying.type==='youtube' && ytPlayer && ytReady)
      return {cur:ytPlayer.getCurrentTime()||0, dur:ytPlayer.getDuration()||0};
    if(fileEl) return {cur:fileEl.currentTime||0, dur:isFinite(fileEl.duration)?fileEl.duration:0};
  }catch(e){}
  return {cur:0,dur:0};
}
function updateProgress(cur,dur){
  const pct = dur>0 ? Math.min(100,Math.max(0,cur/dur*100)) : 0;
  $('progressFill').style.width = pct+'%';
  $('timeElapsed').textContent = fmtTime(cur);
  $('timeRemain').textContent = '-'+fmtTime(Math.max(0,dur-cur));
  $('timeTotal').textContent = '/ '+fmtTime(dur);
  $('songProgress').setAttribute('aria-valuenow', Math.round(pct));
}
setInterval(()=>{
  if($('stage').hidden || !nowPlaying) return;
  const t=songTimes(); updateProgress(t.cur,t.dur); renderQualitySetting();
},500);
$('songProgress').addEventListener('click', e=>{
  e.stopPropagation();
  const t=songTimes(); if(!(t.dur>0)) return;
  const track=$('songProgress').querySelector('.progress-track');
  const rect=track.getBoundingClientRect();
  const ratio=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width));
  const target=ratio*t.dur;
  try{
    if(nowPlaying.type==='youtube' && ytPlayer && ytReady) ytPlayer.seekTo(target,true);
    else if(fileEl) fileEl.currentTime=target;
  }catch(err){}
  updateProgress(target,t.dur);
  showUi();
});
function seekToSecond(target){
  const t=songTimes(); if(!(t.dur>0)) return;
  target=Math.min(t.dur,Math.max(0,target));
  try{
    if(nowPlaying.type==='youtube' && ytPlayer && ytReady) ytPlayer.seekTo(target,true);
    else if(fileEl) fileEl.currentTime=target;
  }catch(err){}
  updateProgress(target,t.dur);
}
function seekBy(delta){ const t=songTimes(); seekToSecond(t.cur+delta); showUi(); }


let speedMenuOpen=false;
function setSpeedMenu(open){
  speedMenuOpen=!!open;
  $('speedMenu').hidden=!speedMenuOpen;
  document.querySelectorAll('#speedMenu [data-speed]').forEach(b=>
    b.classList.toggle('on', parseFloat(b.dataset.speed)===playbackRate));
  if(speedMenuOpen) showUi();
}
function applySpeed(rate){
  playbackRate=rate;
  $('ctlSpeedLabel').textContent=String(playbackRate).replace('.',',')+'x';
  try{
    if(nowPlaying && nowPlaying.type==='youtube' && ytPlayer && ytReady) ytPlayer.setPlaybackRate(playbackRate);
    if(fileEl) fileEl.playbackRate=playbackRate;
  }catch(err){}
  toast('Kecepatan putar '+String(playbackRate).replace('.',',')+'x');
}
$('ctlSpeed').onclick=e=>{ e.stopPropagation(); setSpeedMenu(!speedMenuOpen); showUi(); };
document.querySelectorAll('#speedMenu [data-speed]').forEach(b=>b.onclick=e=>{
  e.stopPropagation(); applySpeed(parseFloat(b.dataset.speed)); setSpeedMenu(false); showUi();
});
/* Geser garis progres untuk lompat ke bagian lagu */
let progressDragging=false;
function progressSeekFromEvent(e){
  const track=$('songProgress').querySelector('.progress-track');
  const rect=track.getBoundingClientRect();
  const t=songTimes(); if(!(t.dur>0)) return;
  const ratio=Math.min(1,Math.max(0,(e.clientX-rect.left)/rect.width));
  seekToSecond(ratio*t.dur);
}
$('songProgress').addEventListener('pointerdown',e=>{
  progressDragging=true; e.stopPropagation();
  try{$('songProgress').setPointerCapture(e.pointerId);}catch(err){}
  progressSeekFromEvent(e); showUi();
});
$('songProgress').addEventListener('pointermove',e=>{
  if(progressDragging){ e.stopPropagation(); progressSeekFromEvent(e); }
});
['pointerup','pointercancel'].forEach(ev=>$('songProgress').addEventListener(ev,()=>{
  progressDragging=false; showUi();
}));
/* ---------- Panel kanan: cari lagu tanpa menghentikan lagu ---------- */
let panelItems = [];
let panelTimer=null;
function armPanelAutoHide(){
  clearTimeout(panelTimer);
  if(!$('stage').classList.contains('panel-open')) return;
  panelTimer=setTimeout(()=>{
    /* Sedang mengetik di pencarian panel: jangan hilang. */
    if(document.activeElement===$('panelSearchInput')){ armPanelAutoHide(); return; }
    setPanel(false); showUi();
  }, 12000);
}
function setPanel(open,side){
  side = side || 'right';
  const st=$('stage');
  st.classList.toggle('panel-open', !!open);
  st.classList.toggle('panel-right', !!open && side==='right');
  st.classList.toggle('panel-left', !!open && side==='left');
  $('sidePanel').setAttribute('aria-hidden', open&&side==='right'?'false':'true');
  $('queuePanel').setAttribute('aria-hidden', open&&side==='left'?'false':'true');
  if(open){ showUi(); armPanelAutoHide(); }
  else clearTimeout(panelTimer);
}
/* Interaksi apa pun di panel mengulang hitungan auto-hide */
['sidePanel','queuePanel'].forEach(id=>{
  const el=$(id);
  ['pointerdown','keydown','input','wheel','touchmove'].forEach(ev=>
    el.addEventListener(ev, armPanelAutoHide, {passive:true}));
  el.addEventListener('scroll', armPanelAutoHide, {passive:true, capture:true});
});
if($('ctlSearchPanel')) $('ctlSearchPanel').onclick=()=>setPanel(true,'right');
$('closePanel').onclick=()=>setPanel(false);
$('sideTab').onclick=()=>setPanel(!$('stage').classList.contains('panel-right'),'right');
$('queueTab').onclick=()=>setPanel(!$('stage').classList.contains('panel-left'),'left');
$('closeQueuePanel').onclick=()=>setPanel(false);
function panelSearch(){
  hideKeyboard();
  const q=$('panelSearchInput').value.trim();
  if(!q){ toast('Ketik judul lagu atau penyanyi dulu.'); return; }
  $('panelResults').innerHTML='<p class="fineprint">Mencari versi karaoke untuk “'+esc(q)+'”… lagu tetap jalan.</p>';
  searchSongs(q).then(d=>{
    panelItems=Array.isArray(d.items)?d.items:[];
    if(!panelItems.length){
      $('panelResults').innerHTML='<p class="fineprint">Tidak ketemu. Coba judul atau penyanyi lain.</p>';
      return;
    }
    hideKeyboard(); armPanelAutoHide();
    $('panelResults').innerHTML=panelItems.map((it,i)=>`
      <div class="panel-card" style="animation-delay:${Math.min(i,10)*45}ms">
        <img src="${esc(it.thumbnail)}" alt="" loading="lazy">
        <div class="panel-card-main">
          <b title="${esc(it.title)}">${esc(it.title)}</b>
          <small>${esc(it.channel)}${it.duration?' · '+esc(it.duration):''}${it.viewsText?' · '+esc(it.viewsText)+' x ditonton':''}</small>
          <div class="panel-card-actions">
            <button class="p-play" data-panel-play="${i}" type="button">Putar</button>
            <button class="p-queue" data-panel-queue="${i}" type="button">+ Antrean</button>
          </div>
        </div>
      </div>`).join('');
    document.querySelectorAll('[data-panel-play]').forEach(b=>b.onclick=()=>{ hideKeyboard();
      const it=panelItems[+b.dataset.panelPlay];
      playNow({type:'youtube',id:it.id,title:it.title,sub:it.channel||'YouTube',thumb:it.thumbnail||thumbUrl(it.id)});
    });
    document.querySelectorAll('[data-panel-queue]').forEach(b=>b.onclick=()=>{ hideKeyboard();
      const it=panelItems[+b.dataset.panelQueue];
      addQueue({type:'youtube',id:it.id,title:it.title,sub:it.channel||'YouTube',thumb:it.thumbnail||thumbUrl(it.id)});
      b.textContent='Masuk antrean'; b.classList.add('added','bump');
      const qc=$('panelQueueCount'); if(qc){ qc.classList.remove('bump'); void qc.offsetWidth; qc.classList.add('bump'); }
      setTimeout(()=>{ b.textContent='+ Antrean'; b.classList.remove('added','bump'); },1600);
    });
  }).catch(()=>{
    $('panelResults').innerHTML='<p class="fineprint">Pencarian gagal. Periksa koneksi lalu coba lagi, lagu tetap jalan.</p>';
  });
}
$('panelSearchBtn').onclick=panelSearch;
$('panelSearchInput').addEventListener('keydown',e=>{ if(e.key==='Enter') panelSearch(); });
function syncPanelClearBtn(){ const b=$('clearPanelSearch'); if(b) b.hidden = !$('panelSearchInput').value; }
$('panelSearchInput').addEventListener('input',syncPanelClearBtn);
$('clearPanelSearch').onclick=e=>{ e.preventDefault(); e.stopPropagation();
  setInputValue($('panelSearchInput'),'');
  syncPanelClearBtn(); hideKeyboard();
};

/* ---------- Pencarian suara (mikrofon) ---------- */
let voiceTarget=null, voiceWasBacksound=false;
function voiceInput(target){ return target==='panel' ? $('panelSearchInput') : $('searchInput'); }
function voiceButton(target){ return target==='panel' ? $('micPanelSearch') : $('micSearch'); }
function setVoiceUi(target,listening,text){
  const b=voiceButton(target); if(b) b.classList.toggle('listening',!!listening);
  const vs=$('voiceStatus');
  if(listening){ $('voiceStatusText').textContent=text||'Sebutkan judul lagu...'; vs.hidden=false; }
  else vs.hidden=true;
}
function endVoice(target){
  setVoiceUi(target,false);
  if(voiceTarget===target) voiceTarget=null;
  fadeBacksound(voiceWasBacksound && $('stage').hidden);
  hideKeyboard();
}
function startVoice(target){
  if(voiceTarget===target){ // ketuk lagi = berhenti
    if(Native && Native.stopVoiceSearch) Native.stopVoiceSearch();
    endVoice(target); return;
  }
  hideKeyboard();
  voiceWasBacksound = (typeof backsoundWanted!=='undefined') ? backsoundWanted : false;
  fadeBacksound(false); // backsound berhenti selama mendengarkan
  voiceTarget=target;
  setVoiceUi(target,true,'Sebutkan judul lagu...');
  if(!Native || !Native.startVoiceSearch){
    endVoice(target);
    toast('Pencarian suara hanya ada di aplikasi KaraokeKu. Ketik judul lagunya manual ya.');
    return;
  }
  Native.startVoiceSearch(target);
}
window.onVoiceState=function(target,state){
  if(state==='processing') setVoiceUi(target,true,'Mendengar selesai, mencari...');
  else setVoiceUi(target,true,'Sebutkan judul lagu...');
};
window.onVoiceLevel=function(level){
  document.documentElement.style.setProperty('--voice-level',String(Math.max(0,Math.min(1,level||0))));
};
window.onVoicePartial=function(target,text){
  const inp=voiceInput(target); inp.value=text;
  if(target==='panel') syncPanelClearBtn(); else { syncClearBtn(); if(category && text!==category){category='';renderModes();} }
  $('voiceStatusText').textContent='“'+text+'”';
};
window.onVoiceResult=function(target,text){
  const inp=voiceInput(target); inp.value=text;
  if(target==='panel') syncPanelClearBtn(); else syncClearBtn();
  endVoice(target);
  if(target==='panel') panelSearch(); else doSearch();
};
window.onVoiceError=function(target,msg){
  endVoice(target);
  toast(msg||'Pencarian suara gagal. Ketik judul lagunya manual ya.');
};
$('micSearch').onclick=e=>{e.preventDefault();e.stopPropagation();startVoice('home');};
$('micPanelSearch').onclick=e=>{e.preventDefault();e.stopPropagation();startVoice('panel');};
syncPanelClearBtn();
function showUi(){
  $('stage').classList.remove('hide-ui');
  clearTimeout(uiTimer);
  uiTimer = setTimeout(()=>{
    if(speedMenuOpen || qualityMenuOpen || $('stage').classList.contains('panel-open')){ showUi(); return; }
    /* Saat lagu dijeda, kontrol KaraokeKu tetap tampil: auto-hide hanya
       saat lagu berjalan. Begitu dijeda, pemutar YouTube menampilkan
       overlay bawaannya (judul/channel, bagikan, Video lainnya) yang
       tidak bisa dimatikan lewat parameter resmi; kontrol KaraokeKu
       yang tetap tampil membuat pengguna tetap memegang kendali dan
       melanjutkan hanya lewat tombol Putar KaraokeKu/API. */
    if(nowPlaying && !desiredPlaying){ showUi(); return; }
    $('stage').classList.add('hide-ui');
  }, 4000);
}
function hideUiSoon(ms){ clearTimeout(uiTimer); uiTimer=setTimeout(()=>$('stage').classList.add('hide-ui'), ms); }
function toggleUi(){
  if($('stage').classList.contains('hide-ui')){ showUi(); return; }
  clearTimeout(uiTimer);
  if(speedMenuOpen) setSpeedMenu(false);
  if(qualityMenuOpen) setQualityMenu(false);
  $('stage').classList.add('hide-ui');
}

/* ---------- Penilaian otomatis per lagu ---------- */
function startScoringOnce(){
  if(!nowPlaying || scoringFor===nowPlaying) { if(Native) Native.resumeScoring(); return; }
  scoringFor = nowPlaying; scoreErrorMsg='';
  $('scoreChip').hidden = false;
  $('scoreChipText').textContent = 'Kalibrasi suara ruangan…';
  if(Native) Native.startScoring(nowPlaying.title);
  else $('scoreChipText').textContent = 'Penilaian hanya di aplikasi';
}
window.onScoreLive = function(d){
  $('scoreChip').hidden = false;
  $('chipLevel').style.width = Math.round((d.level||0)*100)+'%';
  $('scoreChipText').textContent = d.calibrating
    ? 'Kalibrasi suara ruangan…'
    : (d.note ? 'Penilaian aktif · nada '+d.note : 'Penilaian aktif');
};
window.onScoreError = function(msg){
  $('scoreChip').hidden = false;
  $('scoreChipText').textContent = 'Mikrofon tidak aktif';
  scoreErrorMsg = msg || 'Mikrofon tidak aktif, jadi nyanyian belum bisa dinilai.';
  toast(scoreErrorMsg);
};
function onSongEnded(){
  if(Native && scoringFor && !scoreErrorMsg) Native.stopScoring('ended');
  else showScoreMessage();
}
function showScoreMessage(){
  const title = nowPlaying ? nowPlaying.title : '';
  stopPlayers(); nowPlaying = null; scoringFor = null;
  $('scoreChip').hidden = true;
  renderQueue();
  $('stage').hidden = false;
  $('scoreOverlay').hidden = false;
  $('stage').classList.remove('hide-ui');
  $('scoreSongLabel').textContent = 'Penilaian belum bisa jalan';
  $('scoreNumber').textContent = '—';
  $('scoreTitle').textContent = scoreErrorMsg || 'Mikrofon tidak aktif, jadi nyanyian belum bisa dinilai.';
  $('scoreSong').textContent = title;
  $('scorePitch').textContent = '—'; $('scoreStability').textContent = '—'; $('scoreActivity').textContent = '—';
  $('scoreNote').textContent = 'Izinkan mikrofon di Pengaturan supaya nilai nyanyianmu muncul di akhir lagu.';
  clearScoreTimers();
  if(pendingPlayItem || queue.length){
    let remain = 5;
    $('scoreCountdown').textContent = 'Lagu berikutnya mulai dalam '+remain+' detik · sentuh layar untuk lanjut sekarang';
    scoreCountdownInt = setInterval(()=>{ remain--; if(remain>0) $('scoreCountdown').textContent='Lagu berikutnya mulai dalam '+remain+' detik · sentuh layar untuk lanjut sekarang'; },1000);
    scoreTimer = setTimeout(advanceAfterScore, 5000);
  } else {
    $('scoreCountdown').textContent = 'Antrean habis. Sentuh layar untuk kembali memilih lagu.';
  }
}
function skipSong(){
  if(!nowPlaying){
    if(queue.length) playNextFromQueue();
    else toast('Belum ada lagu yang diputar.');
    return;
  }
  if(Native && scoringFor && !scoreErrorMsg) Native.stopScoring('skip');
  else showScoreMessage();
}
if($('ctlSkip')) $('ctlSkip').onclick = skipSong;
$('ctlNext').onclick = skipSong;
$('skipBtn').onclick = skipSong;
$('nextBtn').onclick = ()=>{
  if(nowPlaying) skipSong();
  else if(queue.length) playNextFromQueue();
  else toast('Antrean kosong. Pilih lagu dulu.');
};
window.onScoreResult = function(result){
  const wasSkip = result.reason==='skip';
  const wasCancel = result.reason==='cancel';
  scoringFor = null;
  $('scoreChip').hidden = true;
  if(wasCancel){ return; }
  if(wasSkip && !result.enough){
    result.noteShort = 'Nyanyian terlalu singkat untuk dinilai penuh ('+result.voicedSeconds+' detik terdengar).';
  }
  showScore(result, wasSkip);
};
function finishSong(){
  stopPlayers();
  nowPlaying = null;
  if(queue.length) playNextFromQueue();
  else { hideStage(); }
  renderQueue();
}
function playNextFromQueue(){
  const next = queue.shift();
  save();
  if(next) playNow(next);
  renderQueue();
}
function clearScoreTimers(){
  clearTimeout(scoreTimer); clearInterval(scoreCountdownInt);
  scoreTimer = null; scoreCountdownInt = null;
}
function showScore(result, wasSkip){
  stopPlayers();
  const finishedTitle = result.title || (nowPlaying ? nowPlaying.title : '');
  nowPlaying = null;
  renderQueue();
  $('stage').hidden = false;
  $('scoreOverlay').hidden = false;
  $('stage').classList.remove('hide-ui');
  $('scoreSongLabel').textContent = wasSkip ? 'Nilai sementara lagu ini' : 'Nilai nyanyianmu';
  $('scoreSong').textContent = finishedTitle;
  $('scorePitch').textContent = result.pitch;
  $('scoreStability').textContent = result.stability;
  $('scoreActivity').textContent = result.activity;
  $('scoreTitle').textContent =
    result.score>=90 ? 'Luar biasa, bintang panggung!' :
    result.score>=75 ? 'Hebat, nyanyianmu mantap!' :
    result.score>=55 ? 'Bagus, terus berlatih!' :
    result.score>=35 ? 'Semangat, lagu berikutnya pasti lebih baik!' :
                        'Terus menyanyi, yang penting berani!';
  $('scoreNote').textContent =
    (result.noteShort ? result.noteShort+' ' : '') + 'Nilai dari ketepatan dan kestabilan nada selama lagu ini' +
    (result.aec ? ', peredam gema aktif' : '') +
    '. Belum dibandingkan dengan melodi lagu aslinya. Paling akurat memakai headset.';
  // Angka hitung naik di tengah layar
  const target = result.score, started = Date.now();
  const tick = ()=>{
    const p = Math.min(1, (Date.now()-started)/1400);
    $('scoreNumber').textContent = Math.round(target * (1-Math.pow(1-p,3)));
    if(p<1) requestAnimationFrame(tick);
  };
  tick();
  applause(result.score);

  clearScoreTimers();
  if(pendingPlayItem || queue.length){
    let remain = 7;
    $('scoreCountdown').textContent = 'Lagu berikutnya mulai dalam '+remain+' detik · sentuh layar untuk lanjut sekarang';
    scoreCountdownInt = setInterval(()=>{
      remain--;
      if(remain>0) $('scoreCountdown').textContent = 'Lagu berikutnya mulai dalam '+remain+' detik · sentuh layar untuk lanjut sekarang';
    }, 1000);
    scoreTimer = setTimeout(advanceAfterScore, 7000);
  } else {
    $('scoreCountdown').textContent = 'Antrean habis. Sentuh layar untuk kembali memilih lagu.';
  }
}
function advanceAfterScore(){
  clearScoreTimers();
  $('scoreOverlay').hidden = true;
  if(pendingPlayItem){ const it=pendingPlayItem; pendingPlayItem=null; playNow(it); }
  else if(queue.length) playNextFromQueue();
  else hideStage();
}
$('scoreOverlay').addEventListener('click', advanceAfterScore);

/* Tepuk tangan sintesis lokal (WebAudio), intensitas mengikuti nilai. */
let audioCtx = null;
function applause(score){
  try{
    audioCtx = audioCtx || new (window.AudioContext||window.webkitAudioContext)();
    const ctx = audioCtx, now = ctx.currentTime;
    const claps = score>=90 ? 90 : score>=75 ? 60 : score>=55 ? 36 : score>=35 ? 18 : 8;
    const spread = score>=90 ? 3.4 : score>=75 ? 2.6 : score>=55 ? 1.8 : 1.1;
    const gain = score>=55 ? 0.5 : 0.28;
    for(let i=0;i<claps;i++){
      const t = now + Math.random()*spread + (i%7)*0.02;
      const dur = 0.07 + Math.random()*0.05;
      const buffer = ctx.createBuffer(1, ctx.sampleRate*dur, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for(let j=0;j<data.length;j++) data[j] = (Math.random()*2-1) * Math.pow(1-j/data.length, 2.2);
      const src = ctx.createBufferSource(); src.buffer = buffer;
      const filter = ctx.createBiquadFilter(); filter.type='bandpass';
      filter.frequency.value = 1200 + Math.random()*900; filter.Q.value = 1.1;
      const g = ctx.createGain(); g.gain.value = gain * (0.5+Math.random()*0.7);
      src.connect(filter); filter.connect(g); g.connect(ctx.destination);
      src.start(t);
    }
    if(score<35){ // bunyi penyemangat lembut, tanpa mengejek
      [523.25, 659.25].forEach((f,i)=>{
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.frequency.value = f; osc.type='sine';
        g.gain.setValueAtTime(0.0001, now+i*0.22);
        g.gain.exponentialRampToValueAtTime(0.12, now+i*0.22+0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, now+i*0.22+0.5);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(now+i*0.22); osc.stop(now+i*0.22+0.55);
      });
    }
  }catch(e){}
}


/* ---------- Backsound beranda: piano akustik hangat ----------
   Aransemen piano sintesis lokal KaraokeKu: melodi refrain 10 lagu Indonesia
   keluarga (Kemesraan, Sepasang Mata Bola, Andaikan Kau Datang, Pergi
   Untuk Kembali, Madu dan Racun, Kopi Dangdut, Bento, Cinta Kita,
   Surat Cinta, Kasih Putih) yang berputar bergantian, dimainkan jelas
   di atas pengiring piano hangat. Bukan rekaman atau lirik aslinya.
   dinamika lembut, gema ruangan ringan, volume kecil. Hanya di
   beranda setelah interaksi pertama; fade out saat lagu diputar. */
let backsoundOn = localStorage.getItem('kk-backsound') !== 'off';
let backsoundChoice = localStorage.getItem('kk-backsound-song') || 'auto';
let backsoundCtx=null, backsoundGain=null, backsoundTimer=null, backsoundStep=0, backsoundNextTime=0, backsoundWanted=false;
let backsoundSongIdx=0;
/* root: nada dasar MIDI. chords: [akar semitone dari root, minor 0/1]
   per birama (8 birama). notes: melodi refrain/bagian paling dikenal
   tiap lagu sebagai [offset semitone dari root, durasi langkah nada
   kedelapan], total 64 langkah. Melodi dimainkan jelas di atas
   pengiring piano yang lembut. */
const BS_SONGS=[
 {title:'Kemesraan',root:60,beat:0.58,chords:[[5,0],[7,0],[0,0],[0,0],[2,1],[7,0],[0,0],[0,0]],notes:[[7,2],[9,2],[11,2],[11,2],[12,3],[12,5],[11,1],[12,1],[14,2],[11,2],[7,2],[5,1],[5,1],[7,2],[4,4],[16,2],[14,2],[12,2],[14,2],[12,2],[9,2],[14,2],[12,2],[11,1],[12,1],[14,2],[11,2],[7,2],[5,1],[5,1],[7,2],[4,4]]},
 {title:'Sepasang Mata Bola',root:62,beat:0.56,chords:[[0,0],[7,0],[2,1],[7,0],[0,0],[5,0],[7,0],[0,0]],notes:[[7,2],[5,1],[9,1],[7,2],[4,2],[0,4],[0,4],[4,2],[2,1],[0,1],[-3,2],[2,2],[0,4],[-3,4],[5,2],[4,1],[7,1],[5,2],[2,2],[-3,4],[12,4],[11,2],[12,2],[11,2],[9,2],[7,2],[5,2],[4,2],[0,2]]},
 {title:'Andaikan Kau Datang',root:60,beat:0.6,chords:[[7,0],[9,1],[2,0],[7,0],[0,0],[7,0],[2,0],[7,0]],notes:[[7,2],[7,2],[7,2],[7,2],[7,2],[7,2],[4,1],[7,1],[5,2],[5,2],[5,2],[5,2],[5,2],[5,2],[5,1],[7,1],[5,1],[4,1],[4,2],[4,2],[4,2],[4,2],[4,2],[4,2],[4,1],[2,1],[4,1],[2,1],[0,2],[0,2],[7,2],[7,2],[7,2],[4,2],[9,2],[4,2],[7,2]]},
 {title:'Pergi Untuk Kembali',root:60,beat:0.56,chords:[[5,0],[7,0],[0,0],[9,1],[5,0],[2,1],[7,0],[0,0]],notes:[[0,2],[2,2],[4,2],[7,2],[12,3],[16,3],[14,2],[17,2],[16,2],[14,2],[12,2],[16,2],[9,2],[12,2],[10,2],[4,2],[2,2],[0,2],[-3,2],[-3,2],[-1,2],[0,2],[2,2],[0,2],[2,2],[4,2],[7,2],[12,3],[16,3],[14,2]]},
 {title:'Madu dan Racun',root:62,beat:0.5,chords:[[0,0],[2,1],[7,0],[0,0],[2,1],[7,0],[0,0],[0,0]],notes:[[4,2],[7,2],[9,2],[7,2],[4,2],[2,2],[4,4],[2,2],[4,2],[7,2],[4,2],[2,2],[0,2],[2,4],[-3,2],[0,2],[2,2],[4,2],[2,2],[0,2],[-3,4],[0,2],[2,2],[4,2],[2,2],[0,2],[-3,2],[-5,2],[0,2]]},
 {title:'Kopi Dangdut',root:57,beat:0.46,chords:[[9,1],[9,1],[2,1],[9,1],[9,1],[2,1],[4,0],[9,1]],notes:[[9,2],[9,2],[11,2],[12,2],[12,2],[12,2],[12,2],[12,2],[12,2],[11,2],[9,2],[12,2],[9,2],[4,2],[9,2],[11,2],[12,2],[9,2],[9,2],[11,2],[12,2],[12,2],[12,2],[12,2],[12,2],[11,2],[9,2],[14,2],[9,2],[11,2],[12,2],[14,2]]},
 {title:'Bento',root:60,beat:0.44,chords:[[0,0],[0,0],[5,0],[5,0],[0,0],[0,0],[7,0],[5,0]],notes:[[2,1],[2,1],[0,1],[2,1],[2,1],[2,1],[2,1],[0,1],[0,2],[-3,6],[2,1],[2,1],[0,1],[2,1],[2,1],[2,1],[2,1],[0,1],[2,2],[0,6],[0,1],[-3,1],[0,1],[2,1],[0,1],[2,1],[9,1],[0,1],[2,1],[0,1],[2,6],[-3,1],[0,1],[2,1],[0,1],[2,1],[2,1],[9,1],[0,1],[2,1],[0,1],[2,2],[0,4]]},
 {title:'Cinta Kita',root:57,beat:0.58,chords:[[0,1],[5,1],[7,0],[0,1],[0,1],[5,1],[7,0],[0,1]],notes:[[0,2],[7,1],[5,1],[3,2],[5,2],[-2,1],[5,1],[3,2],[2,2],[0,2],[-5,2],[7,1],[5,1],[3,2],[8,2],[5,1],[7,1],[2,2],[-2,2],[0,2],[0,2],[7,1],[5,1],[3,2],[5,2],[-2,1],[5,1],[3,2],[2,2],[0,2],[-5,2],[7,1],[5,1],[3,2],[8,2],[5,1],[7,1],[2,2],[-2,2],[0,2]]},
 {title:'Surat Cinta',root:62,beat:0.5,chords:[[0,0],[7,0],[0,0],[5,0],[7,0],[0,0],[7,0],[0,0]],notes:[[7,2],[7,2],[9,2],[7,2],[4,2],[7,2],[4,2],[7,2],[9,2],[7,2],[4,2],[2,2],[0,2],[4,2],[7,2],[7,2],[7,2],[9,2],[12,2],[9,2],[7,2],[4,2],[2,2],[4,2],[4,2],[7,2],[9,2],[7,2],[4,2],[2,2],[0,2],[0,2]]},
 {title:'Kasih Putih',root:60,beat:0.58,chords:[[0,0],[4,1],[5,0],[4,0],[9,1],[7,0],[2,1],[7,0]],notes:[[2,2],[2,2],[2,2],[-3,2],[2,2],[2,2],[2,2],[0,2],[0,2],[2,2],[2,2],[2,2],[5,2],[2,2],[2,1],[0,1],[-3,2],[2,2],[2,2],[2,2],[-3,2],[2,2],[2,2],[2,1],[0,1],[-3,1],[0,1],[0,1],[2,1],[2,1],[2,1],[5,1],[2,1],[2,1],[0,1],[-3,1],[-5,1],[-3,1],[0,1],[2,2],[2,2]]}
];
function bsFreq(midi){ return 440*Math.pow(2,(midi-69)/12); }
function pianoNote(ctx,dest,freq,time,vel,dur){
  const g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,time);
  g.gain.exponentialRampToValueAtTime(vel,time+0.01);
  g.gain.exponentialRampToValueAtTime(vel*0.42,time+0.28);
  g.gain.exponentialRampToValueAtTime(vel*0.14,time+Math.min(dur,1.4));
  g.gain.exponentialRampToValueAtTime(0.0001,time+dur);
  const filter=ctx.createBiquadFilter(); filter.type='lowpass';
  filter.frequency.setValueAtTime(3200,time);
  filter.frequency.exponentialRampToValueAtTime(1400,time+dur);
  g.connect(filter); filter.connect(dest);
  /* Harmonik piano: fundamental kuat, overtone menurun, sedikit
     inharmonisitas agar tidak bunyi seperti nada dering. */
  [[1,1],[2.001,0.38],[3.004,0.14],[4.01,0.05],[5.02,0.02]].forEach(([mult,amp])=>{
    const osc=ctx.createOscillator(); osc.type='sine'; osc.frequency.value=freq*mult;
    const og=ctx.createGain(); og.gain.value=amp;
    osc.connect(og); og.connect(g); osc.start(time); osc.stop(time+dur+0.05);
  });
  /* Bunyi palu lembut di awal nada */
  const nb=ctx.createBuffer(1,ctx.sampleRate*0.03,ctx.sampleRate);
  const data=nb.getChannelData(0);
  for(let i=0;i<data.length;i++) data[i]=(Math.random()*2-1)*(1-i/data.length);
  const ns=ctx.createBufferSource(); ns.buffer=nb;
  const nf=ctx.createBiquadFilter(); nf.type='bandpass'; nf.frequency.value=Math.min(4000,freq*4); nf.Q.value=0.8;
  const ng=ctx.createGain(); ng.gain.value=vel*0.16;
  ns.connect(nf); nf.connect(ng); ng.connect(dest); ns.start(time);
}
function ensureBacksound(){
  if(backsoundCtx) return true;
  try{
    backsoundCtx=new (window.AudioContext||window.webkitAudioContext)();
    backsoundGain=backsoundCtx.createGain(); backsoundGain.gain.value=0;
    const comp=backsoundCtx.createDynamicsCompressor();
    comp.threshold.value=-24; comp.ratio.value=4; comp.attack.value=0.01; comp.release.value=0.3;
    comp.connect(backsoundCtx.destination);
    const dry=backsoundCtx.createGain(); dry.gain.value=0.85;
    backsoundGain.connect(dry); dry.connect(comp);
    /* Gema ruangan ringan dari impuls buatan lokal */
    const len=Math.floor(backsoundCtx.sampleRate*1.8);
    const ir=backsoundCtx.createBuffer(2,len,backsoundCtx.sampleRate);
    for(let ch=0;ch<2;ch++){ const d=ir.getChannelData(ch);
      for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6)*0.5; }
    const conv=backsoundCtx.createConvolver(); conv.buffer=ir;
    const wet=backsoundCtx.createGain(); wet.gain.value=0.34;
    backsoundGain.connect(conv); conv.connect(wet); wet.connect(comp);
    return true;
  }catch(e){ return false; }
}
function bsCurrentSong(){
  if(backsoundChoice!=='auto'){
    const i=BS_SONGS.findIndex(s=>s.title===backsoundChoice);
    if(i>=0) return BS_SONGS[i];
  }
  return BS_SONGS[backsoundSongIdx%BS_SONGS.length];
}
function bsNoteMap(song){
  if(song._map) return song._map;
  const map={}; let at=0;
  song.notes.forEach(([off,dur])=>{ map[at]=[off,dur]; at+=dur; });
  song._total=at; song._map=map; return map;
}
function scheduleBacksound(){
  if(!backsoundCtx) return;
  while(backsoundNextTime < backsoundCtx.currentTime + 1.8){
    const song=bsCurrentSong();
    const map=bsNoteMap(song);
    if(backsoundStep>=song._total){
      backsoundStep=0;
      if(backsoundChoice==='auto'){
        backsoundSongIdx=(backsoundSongIdx+1)%BS_SONGS.length;
        renderBacksoundNow();
        continue;
      }
    }
    const beat=song.beat/2; /* langkah nada kedelapan */
    const step=backsoundStep, bar=Math.floor(step/8)%song.chords.length, pos=step%8;
    const t=backsoundNextTime;
    const [chordOff,chordMinor]=song.chords[bar];
    const chordRoot=song.root+chordOff;
    const third=chordMinor?3:4;
    const human=1+Math.sin(backsoundStep*12.9898)*0.06; /* dinamika halus */
    /* Pengiring lembut: bass di awal birama, arpeggio pelan */
    if(pos===0){
      pianoNote(backsoundCtx,backsoundGain,bsFreq(chordRoot-12),t,0.10*human,3.0);
      pianoNote(backsoundCtx,backsoundGain,bsFreq(chordRoot+third),t+0.02,0.045,2.4);
    }
    if(pos===4) pianoNote(backsoundCtx,backsoundGain,bsFreq(chordRoot-5),t,0.08*human,2.2);
    const arp=[0,third,7,12,7,third,0,third];
    /* Melodi utama: jelas dan paling menonjol */
    const note=map[step];
    if(note){
      const [off,dur]=note;
      const accent=(pos===0||pos===4)?1.1:0.95;
      pianoNote(backsoundCtx,backsoundGain,bsFreq(song.root+off),t,0.17*human*accent,Math.max(1.6,dur*beat+0.9));
      if(dur>=3) pianoNote(backsoundCtx,backsoundGain,bsFreq(song.root+off-12),t+0.015,0.04,2.2);
    }
    backsoundStep++; backsoundNextTime+=beat;
  }
}
function fadeBacksound(on){
  backsoundWanted=!!on;
  if(!backsoundOn || !on){
    if(backsoundCtx && backsoundGain){
      const now=backsoundCtx.currentTime;
      backsoundGain.gain.cancelScheduledValues(now);
      backsoundGain.gain.setTargetAtTime(0,now,0.35);
    }
    return;
  }
  if(!ensureBacksound()) return;
  if(backsoundCtx.state==='suspended') backsoundCtx.resume();
  if(backsoundNextTime<backsoundCtx.currentTime) backsoundNextTime=backsoundCtx.currentTime+0.08;
  if(!backsoundTimer){
    scheduleBacksound();
    backsoundTimer=setInterval(scheduleBacksound,400);
  }
  const now=backsoundCtx.currentTime;
  backsoundGain.gain.cancelScheduledValues(now);
  backsoundGain.gain.setTargetAtTime(0.15,now,0.8);
  renderBacksoundNow();
}
function renderBacksoundNow(){
  const title=bsCurrentSong().title;
  const label=$('backsoundLabel');
  if(label) label.textContent=backsoundOn?'Backsound: '+title:'Backsound mati';
  const btn=$('backsoundBtn');
  if(btn){
    btn.title=backsoundOn?'Backsound piano: '+title+' (ketuk untuk mematikan)':'Backsound mati (ketuk untuk menyalakan)';
    btn.setAttribute('aria-label',btn.title);
  }
  const el=$('backsoundNow'); if(!el) return;
  el.textContent=backsoundOn
    ? 'Sedang dimainkan: aransemen piano bernuansa "'+title+'"'+(backsoundChoice==='auto'?' (bergantian)':'')
    : 'Backsound mati.';
}
function renderBacksoundBtn(){
  $('backsoundBtn').setAttribute('aria-pressed',backsoundOn?'true':'false');
  $('backsoundToggle').textContent=backsoundOn?'Matikan backsound':'Hidupkan backsound';
  const list=$('backsoundList');
  if(list){
    const opts=[['auto','Bergantian semua']].concat(BS_SONGS.map(s=>[s.title,s.title]));
    list.innerHTML=opts.map(([v,label])=>
      `<button class="backsound-opt ${backsoundChoice===v?'on':''}" data-backsound-song="${esc(v)}" type="button">${esc(label)}</button>`).join('');
    list.querySelectorAll('[data-backsound-song]').forEach(b=>b.onclick=()=>{
      backsoundChoice=b.dataset.backsoundSong;
      try{localStorage.setItem('kk-backsound-song',backsoundChoice);}catch(e){}
      if(!backsoundOn){ backsoundOn=true; localStorage.setItem('kk-backsound','on'); }
      backsoundStep=0;
      if(backsoundCtx) backsoundNextTime=Math.max(backsoundNextTime,backsoundCtx.currentTime+0.1);
      renderBacksoundBtn();
      fadeBacksound($('stage').hidden);
      toast(backsoundChoice==='auto'?'Backsound bergantian semua lagu.':'Backsound: '+backsoundChoice);
    });
  }
  renderBacksoundNow();
}
function toggleBacksound(){
  backsoundOn=!backsoundOn;
  localStorage.setItem('kk-backsound',backsoundOn?'on':'off');
  renderBacksoundBtn();
  fadeBacksound(backsoundOn && $('stage').hidden);
  toast(backsoundOn?'Backsound piano dinyalakan.':'Backsound dimatikan.');
}
$('backsoundBtn').onclick=toggleBacksound;
$('backsoundToggle').onclick=toggleBacksound;
renderBacksoundBtn();
/* Backsound harus bunyi lagi setelah aplikasi dibuka ulang/dilanjutkan.
   AudioContext bisa tertidur saat aplikasi ditinggalkan; bangunkan saat
   halaman kembali terlihat, jendela fokus, atau sentuhan pertama di
   beranda, mengikuti pilihan terakhir yang diingat. */
function resumeBacksound(){
  if(!backsoundOn || !$('stage').hidden || voiceTarget) return;
  if(!backsoundCtx || backsoundCtx.state!=='running' || !backsoundWanted) fadeBacksound(true);
  else renderBacksoundNow();
}
document.addEventListener('pointerdown',resumeBacksound,{once:false});
document.addEventListener('keydown',resumeBacksound);
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) resumeBacksound(); });
window.addEventListener('focus',resumeBacksound);
window.addEventListener('pageshow',resumeBacksound);

/* ---------- Pengaturan, izin, QR ---------- */
const PERMS = [
  {key:'mic', name:'Mikrofon', desc:'Mendengar nyanyian untuk penilaian otomatis dan pencarian lagu dengan suara. Penilaian diproses di perangkat ini saja; pencarian suara memakai layanan pengenalan suara perangkat.',
   icon:'<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'},
  {key:'files', name:'File lagu', desc:'Memilih file MP3/MP4 dari perangkat untuk Mode File Saya. Hanya file yang kamu pilih.',
   icon:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'},
  {key:'notif', name:'Notifikasi', desc:'Memberi kabar bila proses penghapus vokal selesai atau giliran antreanmu tiba.',
   icon:'<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/>'},
  {key:'keepAwake', name:'Layar tetap menyala', desc:'Layar tidak mati di tengah lagu selama KaraokeKu terbuka.',
   icon:'<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"/>'},
  {key:'fullscreen', name:'Layar penuh selalu', desc:'KaraokeKu selalu memakai seluruh layar tanpa bilah status. Tidak ada pilihan untuk mematikan.',
   icon:'<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'},
  {key:'storage', name:'Penyimpanan di perangkat', desc:'Menyimpan koleksi file, antrean, dan mode terakhir di perangkat ini.',
   icon:'<ellipse cx="12" cy="5.5" rx="8" ry="2.8"/><path d="M4 5.5v13c0 1.6 3.6 2.8 8 2.8s8-1.2 8-2.8v-13"/><path d="M4 12c0 1.6 3.6 2.8 8 2.8s8-1.2 8-2.8"/>'}
];
function renderPerms(){
  let p = {};
  try{ if(Native) p = JSON.parse(Native.getPermissions()); }catch(e){}
  $('permList').innerHTML = PERMS.map(item=>{
    let status, cls='', action='';
    if(item.key==='mic'){ status=p.mic?'Diizinkan':'Belum diizinkan'; cls=p.mic?'ok':'bad';
      if(!p.mic) action=`<button class="cream-btn perm-action" data-perm="mic" type="button">Izinkan</button>`; }
    else if(item.key==='notif'){ status=p.notif?'Diizinkan':'Belum diizinkan'; cls=p.notif?'ok':'bad';
      if(!p.notif) action=`<button class="cream-btn perm-action" data-perm="notif" type="button">Izinkan</button>`; }
    else if(item.key==='files'){ status='Dipilih per file'; action=`<button class="ghost-btn perm-action" data-perm="files" type="button">Pilih file</button>`; }
    else if(item.key==='keepAwake'){ status=p.keepAwake?'Aktif':'Nonaktif'; cls=p.keepAwake?'ok':'';
      action=`<button class="ghost-btn perm-action" data-keepawake="${p.keepAwake?'0':'1'}" type="button">${p.keepAwake?'Matikan':'Aktifkan'}</button>`; }
    else if(item.key==='fullscreen'){ status='Selalu aktif'; cls='ok'; }
    else { status='Aktif di perangkat'; cls='ok'; }
    return `<div class="perm-item">
      <span class="perm-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${item.icon}</svg></span>
      <div><b>${item.name}</b><small>${item.desc}</small><span class="perm-status ${cls}">${status}</span></div>
      <div>${action}</div>
    </div>`;
  }).join('');
  document.querySelectorAll('[data-perm]').forEach(b=>b.onclick=()=>{ if(Native) Native.requestPermission(b.dataset.perm); });
  document.querySelectorAll('[data-keepawake]').forEach(b=>b.onclick=()=>{ if(Native) Native.setKeepAwake(b.dataset.keepawake==='1'); });
}
window.onPermissionsChanged = function(){ renderPerms(); };
function renderQr(){
  const url = REMOTE_BASE + roomCode();
  const rc=$('roomCodeText'); if(rc) rc.textContent = roomCode();
  const rb=$('roomCodeBig'); if(rb) rb.textContent = roomCode();
  $('qrUrl').textContent = url;
  try{
    const qr = qrcode(0,'M'); qr.addData(url); qr.make();
    const n = qr.getModuleCount(), cell = 8, size = n*cell;
    const canvas = document.createElement('canvas'); canvas.width=size; canvas.height=size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle='#F4EAD8'; ctx.fillRect(0,0,size,size);
    ctx.fillStyle='#0E2A23';
    for(let r=0;r<n;r++) for(let c=0;c<n;c++) if(qr.isDark(r,c)) ctx.fillRect(c*cell,r*cell,cell,cell);
    $('qrBox').innerHTML=''; $('qrBox').appendChild(canvas);
  }catch(e){ $('qrBox').textContent = url; }
}
$('settingsBtn').onclick = ()=>{ renderPerms(); renderQr(); $('permOverlay').hidden=false; };
$('closePerm').onclick = ()=>{ $('permOverlay').hidden=true; };
window.onAndroidBack = function(){
  if(!$('permOverlay').hidden){ $('permOverlay').hidden=true; return; }
  if(!$('chooseOverlay').hidden){ $('chooseOverlay').hidden=true; pendingChoice=null; return; }
  if(!$('stage').hidden){ $('ctlBack').click(); }
};


/* ---------- Navigasi remote TV (D-pad) ---------- */
function focusables(){
  const sel='button:not([disabled]),input:not([disabled]),[tabindex="0"]';
  const scope = !$('permOverlay').hidden ? $('permOverlay')
    : !$('chooseOverlay').hidden ? $('chooseOverlay')
    : !$('updateOverlay').hidden ? $('updateOverlay')
    : !$('stage').hidden ? $('stage') : document;
  return [...scope.querySelectorAll(sel)].filter(el=>{
    if(el.offsetParent===null && el!==document.activeElement) {
      const r=el.getBoundingClientRect(); if(r.width===0||r.height===0) return false;
    }
    const r=el.getBoundingClientRect();
    return r.width>0 && r.height>0 && r.bottom>0 && r.right>0 &&
      r.top<innerHeight && r.left<innerWidth &&
      getComputedStyle(el).visibility!=='hidden';
  });
}
function moveFocus(dir){
  const els=focusables(); if(!els.length) return;
  const cur=document.activeElement;
  if(!els.includes(cur)){ els[0].focus(); return; }
  const c=cur.getBoundingClientRect();
  const cx=c.left+c.width/2, cy=c.top+c.height/2;
  let best=null,bestScore=Infinity;
  for(const el of els){
    if(el===cur) continue;
    const r=el.getBoundingClientRect();
    const x=r.left+r.width/2, y=r.top+r.height/2;
    const dx=x-cx, dy=y-cy;
    let primary,secondary;
    if(dir==='right'){ if(dx<8) continue; primary=dx; secondary=Math.abs(dy); }
    else if(dir==='left'){ if(dx>-8) continue; primary=-dx; secondary=Math.abs(dy); }
    else if(dir==='down'){ if(dy<8) continue; primary=dy; secondary=Math.abs(dx); }
    else { if(dy>-8) continue; primary=-dy; secondary=Math.abs(dx); }
    const score=primary+secondary*2.2;
    if(score<bestScore){ bestScore=score; best=el; }
  }
  if(best){ best.focus(); best.scrollIntoView({block:'nearest',inline:'nearest'}); }
}
document.addEventListener('keydown',e=>{
  const tag=(document.activeElement&&document.activeElement.tagName)||'';
  const typing=tag==='INPUT' && document.activeElement.type!=='range';
  const dirs={ArrowRight:'right',ArrowLeft:'left',ArrowDown:'down',ArrowUp:'up'};
  if(dirs[e.key] && !(typing && (e.key==='ArrowLeft'||e.key==='ArrowRight'))){
    e.preventDefault(); setRemoteNav(true);
    if(!$('stage').hidden) showUi();
    moveFocus(dirs[e.key]);
    return;
  }
  if(e.key==='Escape' || e.key==='BrowserBack' || e.key==='GoBack'){
    e.preventDefault(); setRemoteNav(true);
    if($('stage').classList.contains('panel-open')){ setPanel(false); ($('ctlSearchPanel')||$('sideTab')).focus(); }
    else if(!$('stageQueue').hidden){ $('stageQueue').hidden=true; $('ctlQueue').focus(); }
    else if(!$('permOverlay').hidden){ $('permOverlay').hidden=true; $('settingsBtn').focus(); }
    else if(!$('chooseOverlay').hidden){ $('chooseOverlay').hidden=true; pendingChoice=null; }
    else if(!$('stage').hidden){ $('ctlBack').click(); }
    return;
  }
  if(e.key==='MediaPlayPause'){ e.preventDefault(); if(!$('stage').hidden) $('ctlPlayPause').click(); }
  else if(e.key==='MediaPlay'){ e.preventDefault(); if(nowPlaying && !isPlaying()) $('ctlPlayPause').click(); }
  else if(e.key==='MediaPause'){ e.preventDefault(); if(nowPlaying && isPlaying()) $('ctlPlayPause').click(); }
  else if(e.key==='MediaTrackNext'){ e.preventDefault(); if(nowPlaying) skipSong(); else if(queue.length) playNextFromQueue(); }
  else if(e.key==='MediaTrackPrevious'){ e.preventDefault(); seekBy(-10); }
  else if(e.key==='MediaRewind'){ e.preventDefault(); seekBy(-10); }
  else if(e.key==='MediaFastForward'){ e.preventDefault(); seekBy(10); }
});
/* Fokus awal jelas + fokus panel/pengaturan */
setTimeout(()=>{ const b=$('searchBtn'); if(b && $('stage').hidden) focusForRemote(b); },350);
document.addEventListener('focusin',e=>{ window._lastFocus=e.target; });
setInterval(()=>{
  if(!isDtv() && !remoteNav) return;
  const a=document.activeElement;
  if((!a || a===document.body) && document.visibilityState==='visible'){
    const els=focusables(); if(els.length) els[0].focus();
  }
},1500);
const _setPanel=setPanel;
setPanel=function(open,side){
  if(!open || side==='left') hideKeyboard();
  _setPanel(open,side);
  setTimeout(()=>{
    if(open && side!=='left' && isDtv()) $('panelSearchInput').focus();
    else if(open && side==='left') focusForRemote($('closeQueuePanel'));
    else if(!$('stage').hidden) focusForRemote($('ctlSearchPanel'));
  },open?380:60);
};
if($('ctlSearchPanel')) $('ctlSearchPanel').onclick=()=>setPanel(true,'right');
$('closePanel').onclick=()=>setPanel(false);
$('sideTab').onclick=()=>setPanel(!$('stage').classList.contains('panel-right'),'right');
$('queueTab').onclick=()=>setPanel(!$('stage').classList.contains('panel-left'),'left');
$('closeQueuePanel').onclick=()=>setPanel(false);
$('settingsBtn').addEventListener('click',()=>setTimeout(()=>focusForRemote($('closePerm')),80));
$('closePerm').addEventListener('click',()=>setTimeout(()=>focusForRemote($('settingsBtn')),80));


/* ---------- Mode perangkat: Otomatis / DTV / Android ---------- */
let deviceMode = localStorage.getItem('kk-device-mode') || 'auto';
function detectedDevice(){
  try{ if(Native && Native.getDeviceInfo) return JSON.parse(Native.getDeviceInfo()); }catch(e){}
  return {isTv:false};
}
function applyDeviceMode(){
  const det = detectedDevice();
  const effective = deviceMode==='auto' ? (det.isTv?'dtv':'android') : deviceMode;
  document.body.classList.toggle('mode-dtv', effective==='dtv');
  document.body.classList.toggle('mode-android', effective==='android');
  if(effective==='android' && !remoteNav){
    const a=document.activeElement;
    if(a && a.tagName==='INPUT'){ try{a.setSelectionRange(a.value.length,a.value.length);}catch(e){} }
  }
  document.querySelectorAll('[data-device-mode]').forEach(b=>{
    b.classList.toggle('on', b.dataset.deviceMode===deviceMode);
    b.setAttribute('aria-checked', b.dataset.deviceMode===deviceMode?'true':'false');
  });
  const label = deviceMode==='auto'
    ? 'Otomatis · terdeteksi '+(det.isTv?'DTV / Android TV':'Android')
    : deviceMode==='dtv' ? 'DTV (dipilih manual)' : 'Android (dipilih manual)';
  const st=$('deviceStatus'); if(st) st.textContent=label;
  return effective;
}
document.querySelectorAll('[data-device-mode]').forEach(b=>b.onclick=()=>{
  deviceMode=b.dataset.deviceMode;
  localStorage.setItem('kk-device-mode',deviceMode);
  applyDeviceMode();
  toast('Mode perangkat: '+$('deviceStatus').textContent);
});
applyDeviceMode();

/* ---------- Cek update ---------- */
function renderUpdateNotes(d){
  const box = $('updateNotes'); box.innerHTML='';
  /* Manifest: notes = teks biasa (kompatibel aplikasi lama),
     notesGrouped = kelompok untuk versi baru. */
  let groups = null;
  if(Array.isArray(d.notesGrouped)) groups = d.notesGrouped;
  else if(Array.isArray(d.notes) && d.notes.length && typeof d.notes[0]==='object') groups = d.notes;
  else {
    const text = Array.isArray(d.notes) ? d.notes.join('\n') : String(d.notes||'');
    groups = []; let cur = null;
    text.split('\n').forEach(line=>{
      const t=line.trim(); if(!t) return;
      if(/^(Baru|Diperbaiki|Tampilan|Yang berubah):?$/i.test(t)){ cur={title:t.replace(/:$/,''),items:[]}; groups.push(cur); }
      else { if(!cur){cur={title:'Yang berubah',items:[]};groups.push(cur);} cur.items.push(t.replace(/^[\u2022\-]\s*/,'')); }
    });
  }
  groups.slice(0,3).forEach(g=>{
    const h=document.createElement('p'); h.className='update-group'; h.textContent=g.title||'Yang berubah'; box.appendChild(h);
    const ul=document.createElement('ul'); ul.className='update-list';
    (g.items||[]).slice(0,4).forEach(t=>{ const li=document.createElement('li'); li.textContent=String(t); ul.appendChild(li); });
    box.appendChild(ul);
  });
}
let updateDownloaded = false;
(function(){ const pill=$('updatePill'); if(pill) pill.onclick=()=>{ pill.hidden=true; $('updateOverlay').hidden=false; }; })();
function checkUpdate(manual){
  const status = $('updateStatus');
  if(manual && status) status.textContent = 'Mengecek update…';
  fetch(UPDATE_API, {cache:'no-store'})
    .then(r=>r.json())
    .then(d=>{
      if(d && d.versionCode > APP_VERSION_CODE){
        pendingUpdate = d;
        $('updateTitle').textContent = 'KaraokeKu ' + (d.versionName || '') + ' tersedia';
        renderUpdateNotes(d);
        $('updateProgress').hidden = true;
        $('updateNow').disabled = false;
        if(!updateDownloaded) $('updateNow').textContent = 'Unduh & Pasang';
        if(nowPlaying && !$('stage').hidden && !manual){
          const pill=$('updatePill'); if(pill) pill.hidden=false;
        } else {
          $('updateOverlay').hidden = false;
        }
        if(status) status.textContent = 'Ada versi baru: ' + (d.versionName || d.versionCode) + '.';
      } else if(status){
        status.textContent = 'Sudah versi terbaru (' + APP_VERSION_NAME + '). Dicek ' +
          new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'}) + '.';
      }
    })
    .catch(()=>{ if(manual && status) status.textContent = 'Gagal mengecek update. Periksa koneksi internet.'; });
}
$('checkUpdateBtn').onclick = ()=>checkUpdate(true);
$('updateLater').onclick = ()=>{ $('updateOverlay').hidden = true; };
$('updateNow').onclick = ()=>{
  if(!pendingUpdate) return;
  if(!Native || !Native.downloadUpdate){ toast('Unduh update hanya bisa dari aplikasi KaraokeKu.'); return; }
  if(updateDownloaded && Native.installDownloadedUpdate){
    $('updateProgress').hidden = false;
    $('updateProgress').textContent = 'Membuka pemasangan Android…';
    Native.installDownloadedUpdate();
    return;
  }
  $('updateNow').disabled = true;
  $('updateNow').textContent = 'Mengunduh…';
  $('updateProgress').hidden = false;
  $('updateProgress').textContent = 'Mengunduh… 0%';
  Native.downloadUpdate(pendingUpdate.apkUrl, pendingUpdate.sha256 || '');
};
window.onUpdateProgress = function(pct){
  $('updateProgress').hidden = false;
  $('updateProgress').textContent = 'Mengunduh… ' + Math.min(99, Math.max(0, pct|0)) + '%';
};
window.onUpdateReady = function(needsPermission){
  updateDownloaded = true;
  $('updateProgress').hidden = false;
  $('updateNow').disabled = false;
  if(needsPermission){
    $('updateNow').textContent = 'Izinkan & Pasang';
    $('updateProgress').textContent = 'Unduhan selesai dan terverifikasi. Ketuk Izinkan & Pasang, aktifkan izin memasang aplikasi untuk KaraokeKu, lalu kembali ke sini.';
  } else {
    $('updateNow').textContent = 'Pasang';
    $('updateProgress').textContent = 'Unduhan selesai dan terverifikasi. Ketuk Pasang pada layar Android untuk memasang update.';
  }
};
window.onUpdateError = function(msg){
  $('updateNow').disabled = false;
  $('updateNow').textContent = updateDownloaded ? 'Pasang' : 'Coba Lagi';
  $('updateProgress').hidden = false;
  $('updateProgress').textContent = msg || 'Unduh update gagal. Coba lagi.';
};


/* ---------- Remote HP/laptop: sinkron antrean lewat kode ruangan ---------- */
function roomCode(){
  let c = localStorage.getItem('kk-room-code') || '';
  if(!/^[A-Z0-9]{6}$/.test(c)){
    const chars='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    c=''; for(let i=0;i<6;i++) c+=chars[Math.floor(Math.random()*chars.length)];
    localStorage.setItem('kk-room-code', c);
  }
  return c;
}
let roomVersion = 0, roomSyncBusy = false, lastCommandId = '';
function roomItem(it){
  if(!it) return null;
  ensureUid(it);
  return {uid:it.uid, type:it.type, id:it.id||'', title:it.title, sub:it.sub||'',
    thumbnail:it.thumbnail||'', duration:it.duration||'', uri:it.uri||it.path||''};
}
/* Penggabungan antrean layar utama + remote: lagu yang ditambah dari
   mana pun bertahan. Yang dihapus remote (ada di basis, hilang di
   server) ikut hilang; yang dihapus lokal tidak hidup lagi. */
function mergeQueue(local, server, baseUids, deleted){
  const serverUids = server.map(q=>q.uid);
  const localUids = local.map(q=>q.uid);
  const remoteDeleted = (baseUids||[]).filter(u=>!serverUids.includes(u));
  const merged = local.filter(q=>!remoteDeleted.includes(q.uid));
  const remoteNew = server.filter(q=>!localUids.includes(q.uid) && !(deleted && deleted.has(q.uid)));
  return { merged: merged.concat(remoteNew), remoteNew: remoteNew };
}
async function roomSync(){
  if(roomSyncBusy) return;
  roomSyncBusy = true;
  const sentRev = queueRev, sentDirty = roomDirty;
  const sentUids = queue.map(q=>q.uid);
  let needResync = false;
  try{
    const r = await fetch(ROOM_API, {method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({code:roomCode(), action:'hostSync', baseVersion:roomVersion,
        localChanged:sentDirty, baseUids:lastSyncedUids, queue:queue.map(roomItem),
        nowPlaying:roomItem(nowPlaying), playing:isPlaying(), ackCommandId:lastCommandId})});
    const d = await r.json().catch(()=>null);
    if(r.ok && d){
      const serverQueue = (d.queue||[]).map(q=>({uid:q.uid,type:q.type,id:q.id,title:q.title,sub:q.sub,thumbnail:q.thumbnail,duration:q.duration,path:q.uri||'',uri:q.uri||''}));
      const serverUids = serverQueue.map(q=>q.uid).join(',');
      const localUids = queue.map(q=>q.uid).join(',');
      const changedSinceSend = queueRev !== sentRev;
      if(serverUids !== localUids){
        if(!sentDirty && !changedSinceSend){
          /* Benar-benar perubahan remote: adopsi apa adanya. */
          queue = serverQueue;
          prevQueueUids = queue.map(q=>q.uid);
          localStorage.setItem('kk-queue', JSON.stringify(queue));
          renderQueue();
          toast('Antrean diperbarui dari remote.');
          roomDirty = false;
        } else {
          /* Ada perubahan lokal yang belum terkirim: gabung, jangan timpa. */
          const res = mergeQueue(queue, serverQueue, lastSyncedUids, deletedUids);
          if(res.merged.map(q=>q.uid).join(',') !== localUids){
            queue = res.merged;
            prevQueueUids = queue.map(q=>q.uid);
            localStorage.setItem('kk-queue', JSON.stringify(queue));
            renderQueue();
            if(res.remoteNew.length) toast('Lagu dari remote masuk antrean.');
          }
          roomDirty = queue.map(q=>q.uid).join(',') !== serverUids;
          needResync = roomDirty;
        }
      } else {
        roomDirty = changedSinceSend && queue.map(q=>q.uid).join(',') !== serverUids;
        needResync = roomDirty;
        if(!roomDirty) deletedUids.clear();
      }
      lastSyncedUids = serverQueue.map(q=>q.uid);
      roomVersion = d.version || roomVersion;
      if(d.command && d.command.id !== lastCommandId){
        lastCommandId = d.command.id;
        const cmd = d.command;
        if(cmd.type==='next' || cmd.type==='skip'){
          if(nowPlaying) skipSong(); else if(queue.length) playNextFromQueue();
        } else if(cmd.type==='playpause'){
          if(nowPlaying) $('ctlPlayPause').click();
          else if(queue.length) playNextFromQueue();
        } else if(cmd.type==='playItem' && cmd.item){
          const it={uid:cmd.item.uid,type:cmd.item.type,id:cmd.item.id,title:cmd.item.title,sub:cmd.item.sub,thumbnail:cmd.item.thumbnail,duration:cmd.item.duration,path:cmd.item.uri||''};
          pendingPlayItem=null;
          if(Native && scoringFor) Native.stopScoring('cancel');
          scoringFor=null; scoreErrorMsg=''; clearScoreTimers(); $('scoreOverlay').hidden=true;
          playNow(it);
        }
        roomDirty = true; needResync = true;
      }
    }
  }catch(e){ /* offline: antrean lokal tetap jalan */ }
  roomSyncBusy = false;
  if(needResync) setTimeout(roomSync, 350);
}
setInterval(roomSync, 3000);

/* ---------- Mulai ---------- */
roomCode(); renderQr();
renderModes();
renderContent();
renderQueue();
refreshStatus();
$('updateVersionLabel').textContent = 'KaraokeKu ' + APP_VERSION_NAME;
setTimeout(()=>checkUpdate(false), 1200);
setTimeout(roomSync, 800);
if(Native){
  let p={}; try{ p=JSON.parse(Native.getPermissions()); }catch(e){}
  if(!p.mic){ renderPerms(); renderQr(); $('permOverlay').hidden=false; }
}

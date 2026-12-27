'use strict';

/* KaraokeKu Basic — prototipe pertama.
   Katalog YouTube di bawah ini contoh kurasi. ID video yang terisi sudah
   diverifikasi lewat oEmbed YouTube (bisa di-embed). Lagu tanpa ID dibuka
   lewat pencarian resmi YouTube. */

const CATEGORIES = ['Semua','Dangdut','Koplo','Pop Indonesia','Nostalgia','Duet','Religi','Daerah','Anak'];

const YOUTUBE_CATALOG = [
  {title:'Sewu Kuto', artist:'Didi Kempot', category:'Dangdut', views:'12,4 jt', likes:'310 rb', ytId:'h4zmSZwa2fo', note:'karaoke musik saja'},
  {title:'Kemesraan', artist:'Iwan Fals', category:'Nostalgia', views:'9,8 jt', likes:'264 rb', ytId:'jMyjGJ3wOuM', note:'video karaoke resmi Musica'},
  {title:'Kemesraan', artist:'Iwan Fals', category:'Duet', views:'3,2 jt', likes:'88 rb', ytId:'MmBfVo7IIwo', note:'nada pria/wanita'},
  {title:'Madu dan Racun', artist:'Ari Wibowo', category:'Nostalgia', views:'7,1 jt', likes:'198 rb', ytId:null, note:'versi karaoke'},
  {title:'Bento', artist:'Iwan Fals', category:'Pop Indonesia', views:'5,9 jt', likes:'171 rb', ytId:null, note:'instrumental'},
  {title:'Cidro', artist:'Didi Kempot', category:'Dangdut', views:'6,6 jt', likes:'187 rb', ytId:null, note:'versi karaoke'},
  {title:'Satru', artist:'Denny Caknan', category:'Koplo', views:'8,3 jt', likes:'240 rb', ytId:null, note:'versi karaoke'},
  {title:'Mendung Tanpo Udan', artist:'Ndarboy Genk', category:'Koplo', views:'4,7 jt', likes:'129 rb', ytId:null, note:'versi karaoke'},
  {title:'Separuh Nafas', artist:'Dewa 19', category:'Pop Indonesia', views:'5,1 jt', likes:'143 rb', ytId:null, note:'versi karaoke'},
  {title:'Bunda', artist:'Melly Goeslaw', category:'Pop Indonesia', views:'3,8 jt', likes:'112 rb', ytId:null, note:'versi karaoke'},
  {title:'Tombo Ati', artist:'Opick', category:'Religi', views:'2,9 jt', likes:'96 rb', ytId:null, note:'versi karaoke'},
  {title:'Gundul Pacul', artist:'Lagu Daerah Jawa', category:'Daerah', views:'1,4 jt', likes:'41 rb', ytId:null, note:'versi karaoke'},
  {title:'Pelangi-Pelangi', artist:'Lagu Anak', category:'Anak', views:'2,2 jt', likes:'58 rb', ytId:null, note:'versi karaoke'},
];

const FILE_EXAMPLES = [
  {title:'Sewu Kuto', artist:'Didi Kempot', category:'Dangdut', status:'Instrumental siap', detail:'tanpa iklan · siap offline', ready:true},
  {title:'Cidro', artist:'Didi Kempot', category:'Dangdut', status:'Menghapus vokal', detail:'contoh status proses', progress:62, ready:false},
  {title:'Kemesraan', artist:'Iwan Fals', category:'Nostalgia', status:'Instrumental siap', detail:'tanpa iklan · siap offline', ready:true},
];

const TIKTOK_EXAMPLES = [
  {title:'Sewu Kuto karaoke full', sub:'tanpa vokal · lirik berjalan', img:'assets/panggung-1.jpg', q:'Sewu Kuto'},
  {title:'Kemesraan karaoke', sub:'full song · nada asli', img:'assets/panggung-2.jpg', q:'Kemesraan Iwan Fals'},
  {title:'Dangdut koplo karaoke', sub:'full · tanpa vokal', img:'assets/panggung-1.jpg', q:'dangdut koplo'},
];

const state = {
  mode: localStorage.getItem('karaokeku-mode') || 'youtube',
  category: 'Semua',
  query: '',
  queue: [],
  now: null,
  myFiles: [],
};
if (!['youtube','file','tiktok'].includes(state.mode)) state.mode = 'youtube';

const $ = (id) => document.getElementById(id);
const contentEl = $('content');
const searchInput = $('searchInput');

function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
let toastTimer = null;
function toast(msg){
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(()=>{t.hidden = true;}, 3200);
}

/* ---------- Kategori ---------- */
function renderCats(){
  $('catList').innerHTML = CATEGORIES.map((c,i)=>
    `<button type="button" class="cat ${state.category===c?'on':''}" data-cat="${esc(c)}"><i>${String(i).padStart(2,'0')}</i>${esc(c)}</button>`
  ).join('');
  document.querySelectorAll('.cat').forEach(b=>b.addEventListener('click',()=>{
    state.category = b.dataset.cat; renderCats(); renderContent();
  }));
}

/* ---------- Mode ---------- */
const PLACEHOLDERS = {
  youtube:'Cari di YouTube: judul lagu atau penyanyi',
  file:'Cari di koleksi file saya',
  tiktok:'Cari karaoke full di TikTok',
};
function setMode(mode){
  state.mode = mode;
  localStorage.setItem('karaokeku-mode', mode);
  document.querySelectorAll('.mode').forEach(b=>{
    b.classList.toggle('on', b.dataset.mode===mode);
    b.setAttribute('aria-selected', b.dataset.mode===mode ? 'true' : 'false');
  });
  searchInput.placeholder = PLACEHOLDERS[mode];
  renderContent();
}
document.querySelectorAll('.mode').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.mode)));

searchInput.addEventListener('input',()=>{ state.query = searchInput.value.trim().toLowerCase(); renderContent(); });
searchInput.addEventListener('keydown',(e)=>{
  if (e.key==='Enter' && state.mode==='tiktok') openTikTokSearch(searchInput.value.trim());
});

/* QR Remote: QR dibuat lokal di perangkat (pustaka qrcode-generator MIT
   di assets/qrcode.js), mengarah ke alamat aplikasi yang sedang dibuka. */
function remoteUrl(){
  return location.origin + location.pathname + '?remote=1';
}
function drawQr(){
  const url = remoteUrl();
  $('qrUrl').textContent = url;
  const box = $('qrBox');
  box.innerHTML = '';
  if (typeof qrcode !== 'function'){ box.textContent = url; return; }
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();
  const scale = 8, quiet = 2;
  const size = (count + quiet*2) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','Kode QR menuju ' + url);
  const g = canvas.getContext('2d');
  g.fillStyle = '#F4EAD8'; g.fillRect(0,0,size,size);
  g.fillStyle = '#0E2A23';
  for (let r=0;r<count;r++) for (let c=0;c<count;c++){
    if (qr.isDark(r,c)) g.fillRect((c+quiet)*scale,(r+quiet)*scale,scale,scale);
  }
  box.appendChild(canvas);
}
$('qrBtn').addEventListener('click',()=>{
  openPerms();
  setTimeout(()=>$('qrSection').scrollIntoView({behavior:'smooth', block:'start'}), 60);
});
if (new URLSearchParams(location.search).get('remote') === '1'){
  setTimeout(()=>toast('Kamu membuka KaraokeKu dari QR Remote. Di versi Basic antrean HP belum tersinkron ke layar utama.'), 900);
}

/* ---------- Pemutar ---------- */
function showPlayer(item){
  state.now = item;
  $('playerPanel').hidden = false;
  $('nowTitle').textContent = item.title;
  $('nowSub').textContent = item.artist + ' · ' + item.source;
  $('queueNowTitle').textContent = item.title;
  $('queueNowSub').textContent = item.artist + ' · ' + item.source;
  const frame = $('playerFrame');
  frame.className = 'player-frame';
  if (item.ytId){
    frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.ytId)}?autoplay=1&rel=0" title="Pemutar YouTube ${esc(item.title)}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
  } else if (item.fileUrl && item.kind==='video'){
    frame.innerHTML = `<video src="${item.fileUrl}" controls autoplay playsinline></video>`;
  } else if (item.fileUrl){
    frame.classList.add('audio-only');
    frame.innerHTML = `<audio src="${item.fileUrl}" controls autoplay></audio>`;
  } else {
    frame.innerHTML = '';
  }
  $('playerPanel').scrollIntoView({behavior:'smooth', block:'nearest'});
}
function playItem(item){
  if (item.source==='YouTube' && !item.ytId){
    const q = encodeURIComponent(item.title + ' ' + item.artist + ' karaoke');
    window.open('https://www.youtube.com/results?search_query=' + q, '_blank', 'noopener');
    state.now = item;
    $('queueNowTitle').textContent = item.title;
    $('queueNowSub').textContent = item.artist + ' · YouTube (dibuka di tab baru)';
    toast('Versi karaokenya dicarikan di YouTube, dibuka di tab baru.');
    return;
  }
  if (item.source==='TikTok'){
    openTikTokSearch(item.query || item.title);
    state.now = item;
    $('queueNowTitle').textContent = item.title;
    $('queueNowSub').textContent = item.artist + ' · TikTok (dibuka di tab baru)';
    return;
  }
  showPlayer(item);
}
$('closePlayer').addEventListener('click',()=>{
  $('playerPanel').hidden = true;
  $('playerFrame').innerHTML = '';
});

/* ---------- Antrean ---------- */
function addToQueue(item){
  state.queue.push(item);
  renderQueue();
  toast('Masuk antrean: ' + item.title + ' (' + item.source + ')');
}
function renderQueue(){
  $('queueCount').textContent = state.queue.length ? state.queue.length + ' lagu menunggu' : '';
  $('queueEmpty').hidden = state.queue.length > 0;
  $('queueList').innerHTML = state.queue.map((q,i)=>
    `<li class="qitem"><i>${i+1}</i><div><b>${esc(q.title)}</b><span>${esc(q.source)} · ${esc(q.artist)}</span></div>
     <button type="button" class="qremove" data-remove="${i}">Hapus</button></li>`
  ).join('');
  document.querySelectorAll('[data-remove]').forEach(b=>b.addEventListener('click',()=>{
    state.queue.splice(Number(b.dataset.remove),1); renderQueue();
  }));
}
function advanceQueue(verb){
  if (!state.queue.length){ toast('Antrean kosong. Tambahkan lagu dulu dari daftar.'); return; }
  const next = state.queue.shift();
  renderQueue();
  playItem(next);
  toast(verb + ': ' + next.title);
}
$('skipBtn').addEventListener('click',()=>advanceQueue('Lewati ke'));
$('nextBtn').addEventListener('click',()=>advanceQueue('Putar berikutnya'));

/* ---------- TikTok ---------- */
function openTikTokSearch(q){
  const query = (q && q.trim()) ? q.trim() : 'karaoke';
  const url = 'https://www.tiktok.com/search?q=' + encodeURIComponent(query + ' karaoke full');
  window.open(url, '_blank', 'noopener');
  toast('Pencarian TikTok dibuka di tab baru: ' + query);
}

/* ---------- Isi per mode ---------- */
function matchQuery(title, artist){
  if (!state.query) return true;
  return (title + ' ' + artist).toLowerCase().includes(state.query);
}
function matchCat(cat){ return state.category==='Semua' || cat===state.category; }

function songRow(num, item, metaHtml){
  return `<div class="row">
    <div class="num">${num}</div>
    <div>
      <b class="title">${esc(item.title)}</b>
      <small>${esc(item.artist)}${item.note ? ' · ' + esc(item.note) : ''}</small>
      <div class="row-actions">
        <button type="button" class="play-btn" data-play='${esc(JSON.stringify(item))}'>Putar</button>
        <button type="button" class="add-btn" data-add='${esc(JSON.stringify(item))}'>Tambah antrean</button>
      </div>
    </div>
    <div class="meta">${metaHtml}</div>
  </div>`;
}
function bindRowButtons(){
  document.querySelectorAll('[data-play]').forEach(b=>b.addEventListener('click',()=>playItem(JSON.parse(b.dataset.play))));
  document.querySelectorAll('[data-add]').forEach(b=>b.addEventListener('click',()=>addToQueue(JSON.parse(b.dataset.add))));
}

function renderYouTube(){
  const list = YOUTUBE_CATALOG.filter(s=>matchCat(s.category) && matchQuery(s.title,s.artist));
  const rows = list.map((s,i)=>songRow(i+1,
    {title:s.title, artist:s.artist, source:'YouTube', ytId:s.ytId, note:s.note},
    `<span class="tag">YouTube</span><br>${s.views} diputar · ${s.likes} suka`
  )).join('');
  contentEl.innerHTML = `
    <div class="hero">
      <div>
        <h1>Malam ini<br>nyanyi <em>apa?</em></h1>
        <p>Pilih dari katalog besar YouTube. Versi karaokenya dicarikan otomatis, hasil paling banyak diputar dan disukai di atas.</p>
      </div>
      <img src="assets/panggung-1.jpg" alt="Penyanyi memegang mikrofon di panggung dengan cahaya hangat">
    </div>
    <div class="sec"><h2>Paling sering dinyanyikan</h2><span>katalog contoh Basic</span></div>
    ${rows || '<p class="empty">Tidak ada lagu contoh yang cocok. Coba kata lain atau kategori Semua.</p>'}
    <p class="note">Katalog di versi Basic masih contoh kurasi. Lagu dengan pemutar langsung diputar di halaman ini lewat pemutar resmi YouTube; lagu lain dibukakan pencarian karaokenya di YouTube. Iklan mengikuti YouTube kecuali memakai YouTube Premium.</p>`;
  bindRowButtons();
}

function renderFile(){
  const examples = FILE_EXAMPLES.filter(s=>matchCat(s.category) && matchQuery(s.title,s.artist));
  const mine = state.myFiles.filter(f=>matchQuery(f.title,f.artist));
  let num = 0;
  const mineRows = mine.map(f=>songRow(++num,
    {title:f.title, artist:f.artist, source:'File Saya', fileUrl:f.fileUrl, kind:f.kind, note:'file dari perangkat ini'},
    `<span class="tag own">File Saya</span><br>tanpa iklan`
  )).join('');
  const exRows = examples.map(s=>{
    const item = {title:s.title, artist:s.artist, source:'File Saya', note:s.status.toLowerCase()};
    const prog = s.progress ? `<div class="prog"><i style="width:${s.progress}%"></i></div>` : '';
    return `<div class="row">
      <div class="num">${++num}</div>
      <div>
        <b class="title">${esc(s.title)}</b>
        <small>${esc(s.artist)} · ${esc(s.status)}${s.progress ? ' ' + s.progress + '%' : ''}</small>${prog}
        <div class="row-actions">
          <button type="button" class="add-btn" data-add='${esc(JSON.stringify(item))}'>Tambah antrean</button>
        </div>
      </div>
      <div class="meta"><span class="tag own">File Saya</span><br>${esc(s.detail)}</div>
    </div>`;
  }).join('');
  contentEl.innerHTML = `
    <div class="sec" style="border-top:0;padding-top:0"><h2>Koleksi keluarga</h2><span>tanpa iklan · siap offline</span></div>
    <button type="button" class="upload" id="uploadBtn">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#E86A2C" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 16V5m0 0-4 4m4-4 4 4"/><path d="M4 19h16"/></svg>
      <span><b>Tambah file lagu</b><small>MP3, MP4, atau MKV milikmu dari perangkat ini. File langsung bisa diputar di sini dan tidak diunggah ke server.</small></span>
    </button>
    ${mineRows}${exRows}
    ${(!mineRows && !exRows) ? '<p class="empty">Tidak ada file yang cocok dengan pencarian/kategori ini.</p>' : ''}
    <p class="note">Contoh koleksi di atas hanya penanda tampilan. Penghapus vokal asli belum aktif di prototipe Basic: nanti file yang masih ada vokalnya diproses worker terpisah (Demucs di laptop/server), bukan di Vercel dan bukan di tablet, lalu hasil instrumentalnya masuk koleksi ini.</p>`;
  $('uploadBtn').addEventListener('click',()=>$('fileInput').click());
  bindRowButtons();
}

$('fileInput').addEventListener('change',(e)=>{
  const files = Array.from(e.target.files || []);
  files.forEach(f=>{
    state.myFiles.push({
      title: f.name.replace(/\.[^.]+$/,''),
      artist: 'File saya',
      fileUrl: URL.createObjectURL(f),
      kind: f.type.startsWith('video') ? 'video' : 'audio',
    });
  });
  e.target.value = '';
  if (files.length){ toast(files.length + ' file ditambahkan ke koleksi.'); renderContent(); }
});

function renderTikTok(){
  const cards = TIKTOK_EXAMPLES.map(t=>`
    <div class="tcard">
      <img src="${t.img}" alt="Penyanyi di panggung, foto contoh suasana karaoke">
      <div class="cap">
        <b>${esc(t.title)}</b><span>${esc(t.sub)}</span>
        <div class="row-actions">
          <button type="button" class="play-btn" data-tt="${esc(t.q)}">Cari di TikTok</button>
          <button type="button" class="add-btn" data-add='${esc(JSON.stringify({title:t.title,artist:'TikTok',source:'TikTok',query:t.q}))}'>Antrean</button>
        </div>
      </div>
    </div>`).join('');
  contentEl.innerHTML = `
    <div class="sec" style="border-top:0;padding-top:0"><h2>Karaoke full di TikTok</h2><span>pencarian TikTok</span></div>
    <p class="note" style="margin-top:6px">Ketik judul lagu di kolom pencarian atas, lalu tekan tombol di bawah. KaraokeKu meneruskan pencarianmu ke TikTok dengan tambahan kata karaoke full yang tidak ditampilkan di kolom cari.</p>
    <button type="button" class="primary-btn tiktok-search-btn" id="ttSearchBtn">Cari di TikTok</button>
    <div class="tgrid">${cards}</div>
    <p class="note">Kartu di atas contoh tampilan dengan foto nyata suasana panggung. Pencarian TikTok dibuka di tab baru karena halaman pencarian TikTok tidak bisa ditanam rapi di dalam aplikasi; setelah memilih video di TikTok, kembali ke tab ini untuk antrean dan penilaian.</p>`;
  $('ttSearchBtn').addEventListener('click',()=>openTikTokSearch(searchInput.value.trim() || (state.category!=='Semua' ? state.category : '')));
  document.querySelectorAll('[data-tt]').forEach(b=>b.addEventListener('click',()=>openTikTokSearch(b.dataset.tt)));
  bindRowButtons();
}

function renderContent(){
  if (state.mode==='youtube') renderYouTube();
  else if (state.mode==='file') renderFile();
  else renderTikTok();
}

/* ---------- Penilaian nyanyian (mikrofon, lokal) ---------- */
const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
let mic = null; // {stream, ctx, analyser, raf, samples:[], startedAt, voicedMs, totalMs, lastT}

function autoCorrelate(buf, sampleRate){
  let rms = 0;
  for (let i=0;i<buf.length;i++) rms += buf[i]*buf[i];
  rms = Math.sqrt(rms/buf.length);
  if (rms < 0.012) return {freq:-1, rms};
  const size = buf.length;
  const corr = new Float32Array(size);
  for (let lag=0; lag<size; lag++){
    let sum = 0;
    for (let i=0;i<size-lag;i++) sum += buf[i]*buf[i+lag];
    corr[lag] = sum;
  }
  let d = 0;
  while (d < size-1 && corr[d] > corr[d+1]) d++;
  let maxLag = -1, maxVal = -1;
  const minPeriod = Math.floor(sampleRate/1000); // nada tertinggi ~1000 Hz
  const maxPeriod = Math.ceil(sampleRate/65);    // nada terendah ~65 Hz
  for (let lag=Math.max(d,minPeriod); lag<=Math.min(maxPeriod,size-1); lag++){
    if (corr[lag] > maxVal){ maxVal = corr[lag]; maxLag = lag; }
  }
  if (maxLag <= 0 || maxVal < corr[0]*0.35) return {freq:-1, rms};
  // interpolasi parabola untuk ketepatan
  const x1 = corr[maxLag-1]||0, x2 = corr[maxLag], x3 = corr[maxLag+1]||0;
  const shift = (x1 - x3) / (2*(x1 - 2*x2 + x3) || 1);
  return {freq: sampleRate/(maxLag+shift), rms};
}

function freqToNote(freq){
  const midi = 69 + 12*Math.log2(freq/440);
  const rounded = Math.round(midi);
  const cents = Math.round((midi-rounded)*100);
  return {name: NOTE_NAMES[((rounded%12)+12)%12] + (Math.floor(rounded/12)-1), cents, midi};
}

async function startScoring(){
  $('scoreError').hidden = true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    showScoreError('Peramban ini tidak mendukung akses mikrofon. Coba buka KaraokeKu di Chrome/Edge lewat alamat HTTPS.');
    return;
  }
  let stream;
  try{
    stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false, noiseSuppression:false, autoGainControl:false}});
  }catch(err){
    showScoreError('Izin mikrofon ditolak atau tidak tersedia. Izinkan mikrofon untuk situs ini di pengaturan peramban, lalu coba lagi. Suaramu hanya diproses di perangkat ini.');
    return;
  }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);
  mic = {stream, ctx, analyser, raf:0, centsList:[], midiList:[], voicedMs:0, totalMs:0, lastT:performance.now()};
  $('scoreIdle').hidden = true;
  $('scoreLive').hidden = false;
  $('liveNote').textContent = '—';
  $('liveFreq').textContent = 'mendengarkan… bernyanyilah';
  const buf = new Float32Array(analyser.fftSize);
  const tick = () => {
    if (!mic) return;
    analyser.getFloatTimeDomainData(buf);
    const {freq, rms} = autoCorrelate(buf, ctx.sampleRate);
    const now = performance.now();
    const dt = now - mic.lastT; mic.lastT = now;
    mic.totalMs += dt;
    $('levelBar').style.width = Math.min(100, rms*420) + '%';
    if (freq > 0){
      mic.voicedMs += dt;
      const n = freqToNote(freq);
      mic.centsList.push(Math.abs(n.cents));
      mic.midiList.push(n.midi);
      $('liveNote').textContent = n.name;
      $('liveFreq').textContent = Math.round(freq) + ' Hz · ' + (n.cents===0 ? 'tepat di nada' : (n.cents>0 ? '+' : '') + n.cents + ' sen');
      $('liveHint').textContent = Math.abs(n.cents) <= 25 ? 'Nadamu tepat. Pertahankan.' : 'Nada terdengar, coba stabilkan di satu nada.';
    } else {
      $('liveFreq').textContent = 'belum terdengar nada…';
    }
    mic.raf = requestAnimationFrame(tick);
  };
  tick();
}

function stopMic(){
  if (!mic) return null;
  cancelAnimationFrame(mic.raf);
  mic.stream.getTracks().forEach(t=>t.stop());
  mic.ctx.close();
  const done = mic; mic = null;
  $('scoreLive').hidden = true;
  $('scoreIdle').hidden = false;
  return done;
}

function showScoreError(msg){
  const e = $('scoreError'); e.textContent = msg; e.hidden = false;
}

function finishScoring(){
  const s = stopMic();
  if (!s) return;
  const secs = s.totalMs/1000;
  if (secs < 3 || s.centsList.length < 20){
    showScoreError('Sesi terlalu singkat atau suara belum cukup terdengar. Bernyanyilah minimal beberapa detik dengan suara jelas, lalu selesai.');
    return;
  }
  const avgCents = s.centsList.reduce((a,b)=>a+b,0)/s.centsList.length;
  const pitch = Math.max(0, Math.min(100, Math.round(100 - avgCents*1.4)));
  // kestabilan: seberapa kecil lompatan nada antar-sampel berurutan
  let jumps = 0, jumpCount = 0;
  for (let i=1;i<s.midiList.length;i++){
    const d = Math.abs(s.midiList[i]-s.midiList[i-1]);
    if (d < 2){ jumps += d; jumpCount++; }
  }
  const avgJump = jumpCount ? jumps/jumpCount : 1;
  const stability = Math.max(0, Math.min(100, Math.round(100 - avgJump*160)));
  const activity = Math.max(0, Math.min(100, Math.round((s.voicedMs/Math.max(1,s.totalMs))*100)));
  const total = Math.round(pitch*0.45 + stability*0.35 + activity*0.20);
  $('scoreNumber').textContent = total;
  $('scoreTitle').textContent =
    total>=90 ? 'Luar biasa, bintang keluarga!' :
    total>=75 ? 'Bagus sekali, lanjutkan!' :
    total>=60 ? 'Sudah enak didengar.' :
    total>=40 ? 'Terus latihan, makin berani makin bagus.' :
    'Yang penting berani menyanyi. Coba lagi!';
  $('scorePitch').textContent = pitch;
  $('scoreStability').textContent = stability;
  $('scoreActivity').textContent = activity;
  $('scoreOverlay').hidden = false;
}

$('startScore').addEventListener('click', startScoring);
$('stopScore').addEventListener('click', finishScoring);
$('cancelScore').addEventListener('click', ()=>{ stopMic(); toast('Penilaian dibatalkan.'); });
$('closeScore').addEventListener('click', ()=>{ $('scoreOverlay').hidden = true; });

/* ---------- Selalu layar penuh ----------
   Browser melarang layar penuh otomatis tanpa gestur pengguna, jadi
   KaraokeKu masuk layar penuh pada sentuhan/klik/tombol pertama, dan
   masuk lagi pada interaksi berikutnya bila pengguna keluar. Tidak ada
   pilihan untuk mematikannya. */
let fsWanted = true;
function enterFullscreen(){
  if (!fsWanted || document.fullscreenElement) return;
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return;
  try{
    const p = req.call(el, {navigationUI:'hide'});
    if (p && p.catch) p.catch(()=>{ /* ditolak browser; coba lagi pada interaksi berikutnya */ });
  }catch(e){ /* abaikan, interaksi berikutnya mencoba lagi */ }
}
['pointerdown','touchstart','keydown','click'].forEach(ev=>
  document.addEventListener(ev, enterFullscreen, {passive:true}));
document.addEventListener('fullscreenchange',()=>{
  if (document.fullscreenElement && screen.orientation && screen.orientation.lock){
    screen.orientation.lock('landscape').catch(()=>{});
  }
  refreshPermStatuses();
});

/* ---------- Indikator sendiri: jam, koneksi, baterai ---------- */
function tickClock(){
  const d = new Date();
  $('indClock').textContent = String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
}
tickClock();
setInterval(tickClock, 15000);

function refreshNet(){
  const online = navigator.onLine;
  const type = navigator.connection && navigator.connection.effectiveType;
  $('indNetText').textContent = online ? (type ? 'Online ' + type.toUpperCase() : 'Online') : 'Offline';
  $('indNet').classList.toggle('offline', !online);
}
refreshNet();
window.addEventListener('online', refreshNet);
window.addEventListener('offline', refreshNet);
if (navigator.connection && navigator.connection.addEventListener){
  navigator.connection.addEventListener('change', refreshNet);
}

/* Baterai: Brave cenderung memblokir Battery API (anti-fingerprinting).
   Bila tidak tersedia, bagian baterai disembunyikan — tanpa angka palsu. */
if (navigator.getBattery){
  navigator.getBattery().then(batt=>{
    const show = ()=>{
      const pct = Math.round(batt.level*100);
      $('indBattery').hidden = false;
      $('indBatteryText').textContent = pct + '%' + (batt.charging ? ' mengisi' : '');
      $('battFill').setAttribute('width', Math.max(1.5, 17*batt.level).toFixed(1));
    };
    show();
    batt.addEventListener('levelchange', show);
    batt.addEventListener('chargingchange', show);
  }).catch(()=>{ $('indBattery').hidden = true; });
}

/* ---------- Panel izin ---------- */
const PERM_ICONS = {
  mic:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  fs:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  file:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  bell:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 3h-15z"/><path d="M10 21a2.2 2.2 0 0 0 4 0"/></svg>',
  wake:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M19.1 4.9l-1.8 1.8M6.7 17.3l-1.8 1.8"/></svg>',
  store:'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5V18.5c0 1.7 3.6 3 8 3s8-1.3 8-3V5.5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg>',
};
let wakeLock = null;
const PERMS = [
  {id:'mic', icon:'mic', name:'Mikrofon', use:'Untuk penilaian menyanyi. Suara diproses lokal di perangkat, tidak diunggah.', action:'Izinkan',
   run: async()=>{ const s = await navigator.mediaDevices.getUserMedia({audio:true}); s.getTracks().forEach(t=>t.stop()); }},
  {id:'fs', icon:'fs', name:'Layar penuh selalu', use:'KaraokeKu selalu layar penuh agar bilah status HP/tablet tidak mengganggu. Menyala pada sentuhan pertama; ini bukan pilihan yang bisa dimatikan.', action:null},
  {id:'file', icon:'file', name:'File lagu', use:'Memilih file lagu dari perangkat untuk Mode File Saya. File tidak diunggah ke server.', action:'Pilih file',
   run: async()=>{ $('fileInput').click(); }},
  {id:'notif', icon:'bell', name:'Notifikasi', use:'Kabar saat penghapus vokal selesai dan saat giliran antreanmu tiba.', action:'Izinkan',
   run: async()=>{ if ('Notification' in window) await Notification.requestPermission(); }},
  {id:'wake', icon:'wake', name:'Layar tetap menyala', use:'Menjaga layar TV/tablet tidak redup atau mati di tengah lagu.', action:'Aktifkan',
   run: async()=>{ wakeLock = await navigator.wakeLock.request('screen'); }},
  {id:'store', icon:'store', name:'Penyimpanan offline', use:'Menyimpan mode terakhir, koleksi, dan favorit di perangkat ini. Tidak butuh izin khusus browser.', action:null},
];

function permStatusText(id){
  return new Promise(resolve=>{
    const done = (text, cls)=>resolve({text, cls:cls||''});
    if (id==='fs') return done(document.fullscreenElement ? 'Aktif — layar penuh' : 'Menyala pada sentuhan pertama', document.fullscreenElement ? 'ok' : '');
    if (id==='store') return done('Aktif di perangkat ini', 'ok');
    if (id==='wake'){
      if (!('wakeLock' in navigator)) return done('Tidak didukung browser ini', 'bad');
      return done(wakeLock && !wakeLock.released ? 'Aktif' : 'Belum aktif', wakeLock && !wakeLock.released ? 'ok' : '');
    }
    if (id==='notif'){
      if (!('Notification' in window)) return done('Tidak didukung browser ini', 'bad');
      return done(Notification.permission==='granted' ? 'Diizinkan' : Notification.permission==='denied' ? 'Ditolak' : 'Belum ditanyakan',
                  Notification.permission==='granted' ? 'ok' : Notification.permission==='denied' ? 'bad' : '');
    }
    if (id==='file') return done(state.myFiles.length ? state.myFiles.length + ' file dipilih' : 'Belum ada file dipilih', state.myFiles.length ? 'ok' : '');
    if (id==='mic'){
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return done('Tidak didukung browser ini', 'bad');
      if (navigator.permissions && navigator.permissions.query){
        navigator.permissions.query({name:'microphone'})
          .then(r=>done(r.state==='granted' ? 'Diizinkan' : r.state==='denied' ? 'Ditolak' : 'Belum ditanyakan',
                        r.state==='granted' ? 'ok' : r.state==='denied' ? 'bad' : ''))
          .catch(()=>done('Belum ditanyakan'));
        return;
      }
      return done('Belum ditanyakan');
    }
    done('—');
  });
}

async function refreshPermStatuses(){
  for (const p of PERMS){
    const el = document.querySelector('[data-perm-status="' + p.id + '"]');
    if (!el) continue;
    const s = await permStatusText(p.id);
    el.textContent = s.text;
    el.className = 'perm-status ' + s.cls;
  }
}

function renderPerms(){
  $('permList').innerHTML = PERMS.map(p=>`
    <div class="perm-item">
      <div class="perm-icon">${PERM_ICONS[p.icon]}</div>
      <div><b>${p.name}</b><small>${p.use}</small><span class="perm-status" data-perm-status="${p.id}">…</span></div>
      ${p.action ? `<button type="button" class="ghost-btn perm-action" data-perm-run="${p.id}">${p.action}</button>` : '<span></span>'}
    </div>`).join('');
  document.querySelectorAll('[data-perm-run]').forEach(b=>b.addEventListener('click', async()=>{
    const p = PERMS.find(x=>x.id===b.dataset.permRun);
    try{ await p.run(); }
    catch(e){ toast('Izin ' + p.name.toLowerCase() + ' belum diberikan. Periksa pengaturan situs di peramban, lalu coba lagi.'); }
    refreshPermStatuses();
  }));
  refreshPermStatuses();
}
function openPerms(){ renderPerms(); drawQr(); $('permOverlay').hidden = false; }
$('permBtn').addEventListener('click', openPerms);
$('closePerm').addEventListener('click', ()=>{
  $('permOverlay').hidden = true;
  localStorage.setItem('karaokeku-izin-dilihat','1');
});
if (!localStorage.getItem('karaokeku-izin-dilihat')){
  // Ditawarkan saat pertama dibuka, tanpa menghalangi: bisa langsung ditutup.
  setTimeout(openPerms, 600);
}

/* ---------- Mulai ---------- */
renderCats();
renderQueue();
setMode(state.mode);

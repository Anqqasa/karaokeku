'use strict';
/* KaraokeKu Remote: HP/laptop memilih lagu untuk layar utama.
   Keadaan antrean tersinkron lewat /api/room dengan kode ruangan. */
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let room = (params.get('room') || localStorage.getItem('kk-room') || '').toUpperCase();
let state = null;
let toastTimer = null;
function esc(s){return String(s==null?'':s).replace(/[&<>\"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;'}[c]));}
function toast(msg){const t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.hidden=true,3600);}
async function api(body){
  const r = await fetch('/api/room', {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(Object.assign({code:room}, body))});
  const d = await r.json().catch(()=>({}));
  if(!r.ok) throw new Error(d.error || 'Ruangan tidak bisa diakses.');
  return d;
}
async function refresh(){
  if(!room) return;
  try{
    const r = await fetch('/api/room?code=' + encodeURIComponent(room));
    const d = await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(d.error || 'Ruangan tidak bisa diakses.');
    state = d; render();
  }catch(e){ $('hostStatus').textContent = e.message; }
}
function render(){
  if(!state) return;
  $('roomCode').textContent = room;
  const now = state.nowPlaying;
  $('nowTitle').textContent = now ? now.title : 'Belum ada lagu';
  $('nowSub').textContent = now
    ? (now.sub || 'YouTube') + (state.playing ? ' · sedang diputar' : ' · dijeda')
    : 'Pilih lagu di bawah, lagu masuk antrean layar utama.';
  $('hostStatus').textContent = state.hostOnline
    ? 'Layar utama terhubung. Antrean di sini sama dengan di layar utama.'
    : 'Layar utama belum terhubung. Buka KaraokeKu di tablet/TV dengan kode ruangan ini; lagu tetap bisa dimasukkan ke antrean.';
  $('btnPlayPause').textContent = state.playing ? 'Jeda' : 'Putar';
  const q = state.queue || [];
  $('queueCount').textContent = q.length ? '· ' + q.length + ' lagu' : '';
  $('queueEmpty').hidden = q.length > 0;
  $('queueList').innerHTML = q.map((it,i)=>`
    <li><span class="qnum">${i+1}</span>
      <div class="meta"><b>${esc(it.title)}${i===0?'<span class="next-tag">NEXT</span>':''}</b>
      <span>${esc(it.sub || 'YouTube')}${it.duration?' · '+esc(it.duration):''}</span></div>
      <span class="qbtns">
        <button data-up="${esc(it.uid)}" type="button" ${i===0?'disabled':''} aria-label="Naikkan urutan">↑</button>
        <button data-down="${esc(it.uid)}" type="button" ${i===q.length-1?'disabled':''} aria-label="Turunkan urutan">↓</button>
        <button data-play="${esc(it.uid)}" type="button">Putar</button>
        <button data-remove="${esc(it.uid)}" type="button" aria-label="Hapus dari antrean">✕</button>
      </span></li>`).join('');
  document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=async()=>{ state=await api({action:'remove',uid:b.dataset.remove}); render(); toast('Lagu dihapus dari antrean.'); });
  document.querySelectorAll('[data-up]').forEach(b=>b.onclick=async()=>{ state=await api({action:'move',uid:b.dataset.up,dir:-1}); render(); });
  document.querySelectorAll('[data-down]').forEach(b=>b.onclick=async()=>{ state=await api({action:'move',uid:b.dataset.down,dir:1}); render(); });
  document.querySelectorAll('[data-play]').forEach(b=>b.onclick=async()=>{ state=await api({action:'playAt',uid:b.dataset.play}); render(); toast('Lagu itu diputar di layar utama.'); });
}
function showRemote(){
  $('joinBox').hidden = !!room;
  $('remoteMain').hidden = !room;
  $('roomCode').textContent = room || '—';
  if(room){ localStorage.setItem('kk-room', room); refresh(); }
}
$('joinForm').onsubmit = e=>{
  e.preventDefault();
  room = $('joinInput').value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8);
  if(room.length < 4){ toast('Kode ruangan minimal 4 huruf/angka.'); return; }
  history.replaceState(null,'','?remote=1&room='+room);
  showRemote();
};
$('searchForm').onsubmit = async e=>{
  e.preventDefault();
  const q = $('searchInput').value.trim();
  if(!q) return;
  $('searchHint').textContent = 'Mencari versi karaoke “' + q + '”…';
  $('results').innerHTML = '';
  try{
    const r = await fetch('/api/search?q=' + encodeURIComponent(q));
    const d = await r.json().catch(()=>({}));
    if(!r.ok || !d.items || !d.items.length) throw new Error(d.error || 'Tidak ada hasil. Coba kata lain.');
    $('searchHint').textContent = d.items.length + ' video karaoke ditemukan. Ketuk + Antrean untuk mengirim ke layar utama.';
    $('results').innerHTML = d.items.map((it,i)=>`
      <li><img src="${esc(it.thumbnail)}" alt="" loading="lazy">
        <div class="meta"><b>${esc(it.title)}</b>
        <span>${esc(it.channel || 'YouTube')}${it.duration?' · '+esc(it.duration):''}${it.viewsText?' · '+esc(it.viewsText)+' ditonton':''}</span></div>
        <button data-add="${i}" type="button" class="primary">+ Antrean</button></li>`).join('');
    document.querySelectorAll('[data-add]').forEach(b=>b.onclick=async()=>{
      const it = d.items[+b.dataset.add];
      b.disabled = true; b.textContent = 'Mengirim…';
      try{
        state = await api({action:'add', item:{type:'youtube', id:it.id, title:it.title, sub:it.channel||'YouTube', thumbnail:it.thumbnail, duration:it.duration}});
        render(); b.textContent = 'Masuk antrean';
        toast('Masuk antrean layar utama: ' + it.title);
      }catch(err){ b.disabled=false; b.textContent='+ Antrean'; toast(err.message); }
    });
  }catch(err){ $('searchHint').textContent = err.message; }
};
$('btnNext').onclick = async()=>{ try{ state=await api({action:'command',type:'next'}); render(); toast('Lagu berikutnya diputar di layar utama.'); }catch(e){ toast(e.message); } };
$('btnPlayPause').onclick = async()=>{ try{ state=await api({action:'command',type:'playpause'}); render(); }catch(e){ toast(e.message); } };
showRemote();
setInterval(refresh, 3000);

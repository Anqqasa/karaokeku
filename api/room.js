// Ruangan remote KaraokeKu: keadaan antrean disimpan persisten di
// Vercel Blob (store privat karaokeku-remote), satu berkas JSON per
// kode ruangan. Layar utama (APK) dan remote (HP/laptop) membaca dan
// menulis keadaan yang sama lewat endpoint ini.
const { put, get } = require('@vercel/blob');

const CODE_RE = /^[A-Z0-9]{4,8}$/;
const MAX_QUEUE = 100;

function cleanItem(it) {
  if (!it || typeof it !== 'object') return null;
  const title = String(it.title || '').trim().slice(0, 160);
  if (!title) return null;
  const type = it.type === 'file' ? 'file' : 'youtube';
  const id = String(it.id || '').slice(0, 64);
  if (type === 'youtube' && !/^[A-Za-z0-9_-]{6,20}$/.test(id)) return null;
  return {
    uid: String(it.uid || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8))).slice(0, 40),
    type, id, title,
    sub: String(it.sub || (type === 'youtube' ? 'YouTube' : 'File Saya')).slice(0, 120),
    thumbnail: String(it.thumbnail || '').slice(0, 300),
    duration: String(it.duration || '').slice(0, 20),
    uri: type === 'file' ? String(it.uri || '').slice(0, 500) : undefined,
    fromRemote: !!it.fromRemote
  };
}
function cleanQueue(q) {
  return (Array.isArray(q) ? q : []).map(cleanItem).filter(Boolean).slice(0, MAX_QUEUE);
}
function emptyState(code) {
  return { code, version: 0, queue: [], nowPlaying: null, playing: false,
    command: null, hostSeenAt: 0, updatedAt: Date.now() };
}
async function readState(code) {
  // Gagal membaca TIDAK boleh dianggap ruangan kosong: menulis keadaan
  // kosong akan menghapus antrean yang sebenarnya ada. Lempar error
  // supaya handler menjawab 502 tanpa menulis apa pun.
  const r = await get('rooms/' + code + '.json', { access: 'private', useCache: false });
  if (!r || !r.stream) return emptyState(code);
  const text = await new Response(r.stream).text();
  const s = JSON.parse(text);
  s.queue = cleanQueue(s.queue);
  s.nowPlaying = s.nowPlaying ? cleanItem(s.nowPlaying) : null;
  return s;
}
async function writeState(state) {
  state.version = (state.version || 0) + 1;
  state.updatedAt = Date.now();
  await put('rooms/' + state.code + '.json', JSON.stringify(state), {
    access: 'private', addRandomSuffix: false, allowOverwrite: true,
    contentType: 'application/json', cacheControlMaxAge: 0
  });
  return state;
}
function publicState(s) {
  return { code: s.code, version: s.version, queue: s.queue,
    nowPlaying: s.nowPlaying, playing: !!s.playing,
    command: s.command || null, hostSeenAt: s.hostSeenAt || 0,
    hostOnline: Date.now() - (s.hostSeenAt || 0) < 20000,
    updatedAt: s.updatedAt };
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (!process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID) {
    res.status(503).json({ error: 'Penyimpanan ruangan belum terhubung.' });
    return;
  }
  let body = {};
  if (req.method === 'POST') {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  }
  const code = String((body.code || (req.query && req.query.code) || '')).toUpperCase().trim();
  if (!CODE_RE.test(code)) { res.status(400).json({ error: 'Kode ruangan tidak valid.' }); return; }
  try {
    if (req.method === 'GET') {
      res.status(200).json(publicState(await readState(code)));
      return;
    }
    const action = String(body.action || '');
    const state = await readState(code);

    if (action === 'hostSync') {
      // Penggabungan antrean: lagu yang ditambah layar utama maupun
      // remote sama-sama bertahan, tidak saling menimpa. Penghapusan
      // dari kedua sisi dihormati lewat basis antrean terakhir.
      const base = Number(body.baseVersion || 0);
      const localChanged = !!body.localChanged;
      const before = JSON.stringify([state.queue, state.nowPlaying, state.playing, state.command]);
      if (localChanged) {
        const incoming = cleanQueue(body.queue);
        if (base >= state.version && !Array.isArray(body.baseUids)) {
          state.queue = incoming;
        } else if (base >= state.version) {
          state.queue = incoming;
        } else {
          const baseUids = Array.isArray(body.baseUids) ? body.baseUids.map(String) : [];
          const serverUids = state.queue.map(q => q.uid);
          const incomingUids = incoming.map(q => q.uid);
          const remoteDeleted = baseUids.filter(u => !serverUids.includes(u));
          const localDeleted = baseUids.filter(u => !incomingUids.includes(u));
          const merged = state.queue.filter(q => !localDeleted.includes(q.uid));
          incoming.forEach(q => {
            if (!serverUids.includes(q.uid) && !remoteDeleted.includes(q.uid)) merged.push(q);
          });
          state.queue = cleanQueue(merged);
        }
      }
      state.nowPlaying = body.nowPlaying ? cleanItem(body.nowPlaying) : null;
      state.playing = !!body.playing;
      if (body.ackCommandId && state.command && state.command.id === body.ackCommandId) {
        state.command = null;
      }
      const changed = JSON.stringify([state.queue, state.nowPlaying, state.playing, state.command]) !== before;
      if (changed || Date.now() - (state.hostSeenAt || 0) > 10000) {
        state.hostSeenAt = Date.now();
        await writeState(state);
      }
      res.status(200).json(publicState(state));
      return;
    }
    if (action === 'add') {
      const item = cleanItem(Object.assign({}, body.item, { fromRemote: true }));
      if (!item) { res.status(400).json({ error: 'Lagu tidak valid.' }); return; }
      state.queue = cleanQueue(state.queue.concat([item]));
      await writeState(state);
      res.status(200).json(publicState(state));
      return;
    }
    if (action === 'remove') {
      state.queue = state.queue.filter(q => q.uid !== body.uid);
      await writeState(state);
      res.status(200).json(publicState(state));
      return;
    }
    if (action === 'move') {
      const i = state.queue.findIndex(q => q.uid === body.uid);
      const j = i + (Number(body.dir) < 0 ? -1 : 1);
      if (i >= 0 && j >= 0 && j < state.queue.length) {
        const t = state.queue[i]; state.queue[i] = state.queue[j]; state.queue[j] = t;
      }
      await writeState(state);
      res.status(200).json(publicState(state));
      return;
    }
    if (action === 'playAt') {
      const i = state.queue.findIndex(q => q.uid === body.uid);
      if (i >= 0) {
        const item = state.queue.splice(i, 1)[0];
        state.command = { id: Date.now().toString(36), type: 'playItem', item, at: Date.now() };
        await writeState(state);
      }
      res.status(200).json(publicState(state));
      return;
    }
    if (action === 'command') {
      const type = String(body.type || '');
      if (!['next', 'skip', 'playpause'].includes(type)) {
        res.status(400).json({ error: 'Perintah tidak dikenal.' }); return;
      }
      state.command = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, at: Date.now() };
      await writeState(state);
      res.status(200).json(publicState(state));
      return;
    }
    res.status(400).json({ error: 'Aksi tidak dikenal.' });
  } catch (e) {
    res.status(502).json({ error: 'Ruangan gagal diakses: ' + (e && e.message ? e.message : 'jaringan bermasalah') });
  }
};

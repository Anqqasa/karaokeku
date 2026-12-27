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
  try {
    const r = await get('rooms/' + code + '.json', { access: 'private' });
    if (!r || !r.stream) return emptyState(code);
    const text = await new Response(r.stream).text();
    const s = JSON.parse(text);
    s.queue = cleanQueue(s.queue);
    s.nowPlaying = s.nowPlaying ? cleanItem(s.nowPlaying) : null;
    return s;
  } catch (e) {
    return emptyState(code);
  }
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
      // Layar utama mengirim keadaan antreannya bila berubah lokal;
      // bila versi server lebih baru dari yang diketahui layar utama
      // (remote mengubah antrean), server menang dan dikirim balik.
      const base = Number(body.baseVersion || 0);
      const localChanged = !!body.localChanged;
      if (localChanged && base >= state.version) {
        state.queue = cleanQueue(body.queue);
      }
      state.nowPlaying = body.nowPlaying ? cleanItem(body.nowPlaying) : null;
      state.playing = !!body.playing;
      state.hostSeenAt = Date.now();
      if (body.ackCommandId && state.command && state.command.id === body.ackCommandId) {
        state.command = null;
      }
      await writeState(state);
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

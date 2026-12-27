// KaraokeKu search API (cadangan): mengambil hasil pencarian YouTube dari
// sisi server. Jalur utama aplikasi adalah pencarian dari perangkat
// pengguna karena YouTube menolak sebagian IP server untuk query baru.
// Di sini tetap dicoba ulang sampai 3 kali sebelum menyerah.
function parseViews(text) {
  if (!text) return 0;
  const m = String(text).replace(/\./g, '').match(/([\d,]+)\s*(rb|jt|M|K)?/i);
  if (!m) return 0;
  let n = parseFloat(m[1].replace(',', '.'));
  const suf = (m[2] || '').toLowerCase();
  if (suf === 'rb' || suf === 'k') n *= 1e3;
  if (suf === 'jt' || suf === 'm') n *= 1e6;
  return Math.round(n);
}
function runsText(r) {
  if (!r) return '';
  if (r.simpleText) return r.simpleText;
  if (Array.isArray(r.runs)) return r.runs.map(x => x.text || '').join('');
  return '';
}
function collect(node, out) {
  if (!node || typeof node !== 'object') return;
  if (node.videoRenderer && node.videoRenderer.videoId) out.push(node.videoRenderer);
  for (const v of Object.values(node)) collect(v, out);
}
function norm(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
// Judul lagu persis (segmen sebelum "-") mengalahkan nama penyanyi saja:
// "Nina - .Feast" di atas "Love Moves In... - NINA" untuk q=Nina.
function relevance(title, q) {
  const query = norm(String(q || '').replace(/karaoke/gi, ' '));
  if (!query) return 0;
  const head = norm(String(title || '').split(/\s+[-–—|]\s+/)[0]);
  const whole = norm(title);
  let score = 0;
  if (head === query) score += 100;
  else if (head.startsWith(query + ' ')) score += 90;
  else if ((' ' + head + ' ').includes(' ' + query + ' ')) score += 80;
  const tokens = query.split(' ').filter(t => t.length >= 2);
  if (tokens.length) {
    const headHits = tokens.filter(t => (' ' + head + ' ').includes(' ' + t + ' ')).length;
    const wholeHits = tokens.filter(t => (' ' + whole + ' ').includes(' ' + t + ' ')).length;
    score += Math.round(20 * headHits / tokens.length);
    score += Math.round(5 * wholeHits / tokens.length);
  }
  return score;
}
const isKaraoke = t => /karaoke|instrumental|minus one|no vocal/i.test(t || '');
function sortItems(items) {
  items.sort((a, b) =>
    ((b.embeddable !== false) - (a.embeddable !== false)) ||
    (Math.floor(b.relevance / 30) - Math.floor(a.relevance / 30)) ||
    (isKaraoke(b.title) - isKaraoke(a.title)) ||
    (b.views - a.views) ||
    (b.relevance - a.relevance));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ATTEMPTS = [
  { suffix: '&hl=id&gl=ID',
    ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36' },
  { suffix: '&hl=id&gl=ID&persist_hl=1',
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' },
  { suffix: '&hl=en&gl=ID',
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36' }
];
async function fetchItems(q, query) {
  let lastError = null;
  for (let attempt = 0; attempt < ATTEMPTS.length; attempt++) {
    try {
      const url = 'https://www.youtube.com/results?search_query=' +
        encodeURIComponent(query) + ATTEMPTS[attempt].suffix;
      const r = await fetch(url, {
        headers: {
          'User-Agent': ATTEMPTS[attempt].ua,
          'Accept-Language': 'id-ID,id;q=0.9,en;q=0.6',
          'Accept': 'text/html,application/xhtml+xml',
          'Cookie': 'CONSENT=YES+cb.20240101-00-p0.id+FX+001; SOCS=CAI'
        },
        signal: AbortSignal.timeout(12000)
      });
      if (!r.ok) throw new Error('YouTube menjawab ' + r.status);
      const html = await r.text();
      const m = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
      if (!m) throw new Error('Data hasil pencarian tidak ditemukan.');
      const data = JSON.parse(m[1]);
      const raw = []; collect(data, raw);
      const seen = new Set(); const items = [];
      for (const v of raw) {
        if (seen.has(v.videoId)) continue; seen.add(v.videoId);
        const viewsText = runsText(v.viewCountText) || runsText(v.shortViewCountText);
        const title = runsText(v.title);
        items.push({
          id: v.videoId,
          title,
          channel: runsText(v.ownerText) || runsText(v.shortBylineText),
          duration: runsText(v.lengthText).replace(/^(\d+)\.(\d{2})$/, '$1:$2'),
          views: parseViews(viewsText),
          viewsText: viewsText.replace(/\s*x ditonton$/i, ''),
          thumbnail: 'https://i.ytimg.com/vi/' + v.videoId + '/mqdefault.jpg',
          relevance: relevance(title, q)
        });
      }
      if (!items.length) throw new Error('Data hasil pencarian tidak ditemukan.');
      sortItems(items);
      await Promise.all(items.slice(0, 24).map(async it => {
        try {
          const oe = await fetch('https://www.youtube.com/oembed?url=' +
            encodeURIComponent('https://www.youtube.com/watch?v=' + it.id) + '&format=json',
            { signal: AbortSignal.timeout(5000) });
          it.embeddable = oe.ok;
        } catch (e) { it.embeddable = true; }
      }));
      sortItems(items);
      return items;
    } catch (e) {
      lastError = e;
      if (attempt < ATTEMPTS.length - 1) await sleep(attempt === 0 ? 500 : 1100);
    }
  }
  throw lastError || new Error('jaringan bermasalah');
}
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = String((req.query && req.query.q) || '').trim().slice(0, 120);
  if (!q) { res.status(400).json({ error: 'Kata pencarian kosong.' }); return; }
  const query = /karaoke/i.test(q) ? q : q + ' karaoke';
  try {
    const items = await fetchItems(q, query);
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');
    res.status(200).json({ query: q, source: 'server', count: Math.min(30, items.length), items: items.slice(0, 30) });
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'Pencarian gagal: ' + (e && e.message ? e.message : 'jaringan bermasalah') });
  }
};
module.exports.relevance = relevance;

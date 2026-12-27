// KaraokeKu search API: mengambil hasil pencarian YouTube dari sisi server.
// Jalur tanpa API key; bila nanti ada YouTube Data API key, endpoint ini
// bisa diganti memakai API resmi tanpa mengubah aplikasi.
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
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = String((req.query && req.query.q) || '').trim().slice(0, 120);
  if (!q) { res.status(400).json({ error: 'Kata pencarian kosong.' }); return; }
  const query = /karaoke/i.test(q) ? q : q + ' karaoke';
  const url = 'https://www.youtube.com/results?search_query=' +
    encodeURIComponent(query) + '&hl=id&gl=ID';
  try {
    const r = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9'
      }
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
      items.push({
        id: v.videoId,
        title: runsText(v.title),
        channel: runsText(v.ownerText) || runsText(v.shortBylineText),
        duration: runsText(v.lengthText).replace(/^(\d+)\.(\d{2})$/, '$1:$2'),
        views: parseViews(viewsText),
        viewsText: viewsText.replace(/\s*x ditonton$/i, ''),
        thumbnail: 'https://i.ytimg.com/vi/' + v.videoId + '/mqdefault.jpg'
      });
    }
    const isKaraoke = t => /karaoke|instrumental|minus one|no vocal/i.test(t);
    items.sort((a, b) => (isKaraoke(b.title) - isKaraoke(a.title)) || (b.views - a.views));
    // Saring yang tidak mengizinkan embed (oEmbed menolak) agar pilihan
    // utama tidak gagal diputar di pemutar resmi dalam aplikasi.
    await Promise.all(items.slice(0, 24).map(async it => {
      try {
        const oe = await fetch('https://www.youtube.com/oembed?url=' +
          encodeURIComponent('https://www.youtube.com/watch?v=' + it.id) + '&format=json');
        it.embeddable = oe.ok;
      } catch (e) { it.embeddable = true; }
    }));
    items.sort((a, b) => ((b.embeddable !== false) - (a.embeddable !== false)) ||
      (isKaraoke(b.title) - isKaraoke(a.title)) || (b.views - a.views));
    res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');
    res.status(200).json({ query: q, count: items.length, items: items.slice(0, 30) });
  } catch (e) {
    res.status(502).json({ error: 'Pencarian gagal: ' + (e && e.message ? e.message : 'jaringan bermasalah') });
  }
};

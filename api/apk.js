// Menyajikan APK update utuh dari potongan statis (batas unggah deployment).
// Potongan dibuat oleh scripts/split-apk.sh setiap menerbitkan versi baru.
module.exports = async (req, res) => {
  try {
    const base = 'https://karaokeku-delta.vercel.app/update-parts/part';
    const parts = [];
    for (let i = 0; i < 10; i++) {
      const r = await fetch(base + i + '?v=fe968c2b', { headers: { 'Cache-Control': 'no-cache' } });
      if (!r.ok) break;
      parts.push(Buffer.from(await r.arrayBuffer()));
    }
    if (!parts.length) throw new Error('APK belum tersedia');
    const apk = Buffer.concat(parts);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="KaraokeKu.apk"');
    res.setHeader('Content-Length', apk.length);
    res.status(200).send(apk);
  } catch (e) {
    res.status(502).json({ error: 'APK update gagal disajikan: ' + e.message });
  }
};

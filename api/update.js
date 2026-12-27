// Manifest update KaraokeKu. Cara menerbitkan versi berikutnya: naikkan
// versionCode/versionName di APK, ganti berkas KaraokeKu.apk statis dan
// nilai di bawah ini (termasuk sha256), lalu deploy ulang proyek ini.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 3,
    versionName: '0.1.2',
    notes: 'Pencarian dari perangkatmu sendiri, panel Cari Lagu saat lagu diputar, tombol full screen jelas, garis progres dan sisa waktu, mundur/maju 10 detik, kecepatan putar, backsound piano beranda, animasi halus.',
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: 'eef9a38abae34c792beff64e548193a40e325cd09f726c2b1ecd1f1656a2fb20'
  });
};

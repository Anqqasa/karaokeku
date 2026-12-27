// Manifest update KaraokeKu. Cara menerbitkan versi berikutnya: naikkan
// versionCode/versionName di APK, ganti berkas KaraokeKu.apk statis dan
// nilai di bawah ini (termasuk sha256), lalu deploy ulang proyek ini.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 3,
    versionName: '0.1.2',
    notes: 'Pencarian dari perangkatmu, panel Cari Lagu, tombol jelas, progres dan sisa waktu, mundur/maju 10 detik, kecepatan, backsound piano, animasi halus, remote TV D-pad, pilihan mode DTV/Android/Otomatis, lagu lebih andal mulai diputar.',
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: 'e01d3556f39d40f3c482b7b4f6aa5c4efe968094095cca716e1b262cd98e3086'
  });
};

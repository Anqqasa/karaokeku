// Manifest update KaraokeKu. Cara menerbitkan versi berikutnya: naikkan
// versionCode/versionName di APK, ganti berkas KaraokeKu.apk statis dan
// nilai di bawah ini (termasuk sha256), lalu deploy ulang proyek ini.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 2,
    versionName: '0.1.1',
    notes: 'Pencarian lagu diperbaiki: hasil karaoke tampil sebagai daftar di dalam aplikasi. Kategori bisa dibatalkan dan kolom pencarian bisa dikosongkan. Ada cek update otomatis.',
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: '8a97e3a6f5d483b725d147188bc78051bf5112656e7b8af149709ff6d3c9ad68'
  });
};

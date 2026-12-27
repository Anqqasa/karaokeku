// Manifest update KaraokeKu. Cara menerbitkan versi berikutnya: naikkan
// versionCode/versionName di APK, ganti berkas KaraokeKu.apk statis dan
// nilai di bawah ini (termasuk sha256), lalu deploy ulang proyek ini.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 4,
    versionName: '0.1.3',
    notes: 'Di Android sentuh tidak ada cincin fokus remote lagi (cincin jelas hanya mode DTV/remote), teks kategori tidak terseleksi sendiri, X ganda di kolom pencarian dihapus tinggal X putih KaraokeKu, keyboard benar-benar hilang setelah mencari, dan desain final panggung: tab Antrean di kiri membuka daftar antrean berikutnya bertanda NEXT, tab Cari Lagu di kanan membuka pencarian, panel hanya dibuka salah satu dan kedua tab selalu tersedia.',
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: 'c89bd5aecf9022acc613bd971952ff20d62c43ea3673ac3ad63b33fecb8cea31'
  });
};

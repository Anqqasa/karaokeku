// Manifest update KaraokeKu. Cara menerbitkan versi berikutnya: naikkan
// versionCode/versionName di APK, ganti berkas KaraokeKu.apk statis dan
// nilai di bawah ini (termasuk sha256), lalu deploy ulang proyek ini.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 4,
    versionName: '0.1.3',
    notes: 'Di Android sentuh tidak ada cincin fokus remote lagi (cincin jelas hanya mode DTV/remote), teks kategori tidak terseleksi sendiri, X ganda di kolom pencarian dihapus tinggal X putih KaraokeKu, keyboard benar-benar hilang setelah mencari, dan desain final panggung: tab Antrean di kiri membuka daftar antrean berikutnya bertanda NEXT, tab Cari Lagu di kanan membuka pencarian, panel hanya dibuka salah satu dan kedua tab selalu tersedia. Ikon aplikasi baru bermakna rumah, mikrofon, dan antrean, semboyan karaoke di rumah bergiliran menyanyi, dan pencarian suara bahasa Indonesia: ketuk mikrofon, sebutkan judul lagu, selesai bicara langsung dicari.',
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: 'fe968c2bfe966d8c9edd8adf505d470a9cfd907a4be1d54b7ac52a804cf8751e'
  });
};

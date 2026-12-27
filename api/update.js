// Manifest update KaraokeKu. Cara menerbitkan versi berikutnya: naikkan
// versionCode/versionName di APK, ganti berkas KaraokeKu.apk statis dan
// nilai di bawah ini (termasuk sha256), lalu deploy ulang proyek ini.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 5,
    versionName: '0.1.4',
    notes: 'Beranda baru rak lagu: chip Indonesia/Internasional/Nasional dan kategori, Populer kartu thumbnail besar dengan Lihat Semua, Pilihan Cepat, dan Paling Sering Diputar dari riwayat lokal. Kolom kategori kiri dihapus agar beranda penuh, panel kanan Antrean dan Penilaian tetap. Kontrol panggung disederhanakan satu baris bersih, mengetuk video memunculkan kembali kontrol termasuk menu kecepatan. Backsound piano berganti-ganti bernuansa 10 lagu Indonesia keluarga dan bisa dipilih di Pengaturan.',
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: 'c28d831d778aad5220eeced70c0d0d4a2048004855882e07d75a3a19a65cee84'
  });
};

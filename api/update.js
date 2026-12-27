// Manifest update KaraokeKu. Cara menerbitkan versi berikutnya: naikkan
// versionCode/versionName di APK, ganti berkas KaraokeKu.apk statis dan
// nilai di bawah ini (termasuk sha256), lalu deploy ulang proyek ini.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 6,
    versionName: '0.1.5',
    notes: 'Desain pemutar baru yang bersih: tombol kembali bulat, pill kecepatan 1x, tombol Jeda/Putar bulat besar, Selanjutnya, dan pill kualitas HD. Ketuk video untuk menampilkan/menyembunyikan kontrol, ketuk dua kali sisi kiri/kanan untuk mundur/maju 10 detik. Panel Antrean/Cari Lagu lebih ramping dan tertutup otomatis. Lagu di antrean bisa diketuk untuk langsung diputar dan diurutkan prioritasnya. Backsound piano lembut langsung reff dengan judul lagu tampil, dan bunyi lagi setelah aplikasi dibuka ulang.',
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: 'a654562d7da3186525562c4d65ef602f2a8c943eb7a790de06f3e795d7227576'
  });
};

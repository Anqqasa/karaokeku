// Manifest update KaraokeKu.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 7,
    versionName: '0.1.6',
    notes: [
      { title: 'Baru', items: [
        'Remote HP sekarang berfungsi: scan QR di Pengaturan, pilih lagu dari HP, antreannya langsung masuk ke layar utama.',
        'Dari HP juga bisa menghapus, mengurutkan, dan memutar lagu antrean, plus tombol Selanjutnya dan Putar/Jeda.'
      ]},
      { title: 'Diperbaiki', items: [
        'Penilaian suara lebih akurat dan nilai akhir selalu muncul besar di tengah layar setiap lagu selesai.',
        'Penanda Penilaian aktif di pojok kanan atas selalu tampil selama lagu diputar.'
      ]},
      { title: 'Tampilan', items: [
        'Pengaturan dikelompokkan rapi: Perangkat, Video, Suara, Remote, Izin, dan Aplikasi.',
        'Pemberitahuan update lebih rapi, dan muncul sebagai tanda kecil saat lagu sedang diputar.'
      ]}
    ],
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: '8a729e1b727d01d1e925bd4b37a2966d6f5ac82d90e936afcd521fcd20ad2e5c'
  });
};

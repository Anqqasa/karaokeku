// Manifest update KaraokeKu.
// notes: teks biasa agar aplikasi lama bisa menampilkannya (bukan [object Object]).
// notesGrouped: kelompok Baru/Diperbaiki/Tampilan untuk versi baru.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 9,
    versionName: '0.1.8',
    notes: 'Baru:\n' +
      '• Website remote bisa memindai QR dengan kamera HP.\n' +
      '• Kode ruangan tampil besar di Pengaturan > Remote beserta QR-nya.\n' +
      'Diperbaiki:\n' +
      '• Lagu yang dimasukkan ke antrean tidak hilang lagi, dari layar utama maupun remote.\n' +
      '• Panel antrean tidak cepat tertutup sendiri.\n' +
      'Tampilan:\n' +
      '• Panel antrean, judul pemutar, dan pemberitahuan dibuat clean dan tidak tumpang tindih.\n' +
      '• Area video dibuat sebersih mungkin dari elemen bawaan YouTube.',
    notesGrouped: [
      { title: 'Baru', items: [
        'Website remote bisa memindai QR dengan kamera HP.',
        'Kode ruangan tampil besar di Pengaturan > Remote beserta QR-nya.'
      ]},
      { title: 'Diperbaiki', items: [
        'Lagu yang dimasukkan ke antrean tidak hilang lagi, dari layar utama maupun remote.',
        'Panel antrean tidak cepat tertutup sendiri.'
      ]},
      { title: 'Tampilan', items: [
        'Panel antrean, judul pemutar, dan pemberitahuan dibuat clean dan tidak tumpang tindih.',
        'Area video dibuat sebersih mungkin dari elemen bawaan YouTube.'
      ]}
    ],
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: 'f3b2a6d71042fe470df8ef01219de2cec0db72039f3d2ad8f8c50132e6cc0960'
  });
};

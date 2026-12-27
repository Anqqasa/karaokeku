// Manifest update KaraokeKu.
// notes: teks biasa agar aplikasi lama bisa menampilkannya (bukan [object Object]).
// notesGrouped: kelompok Baru/Diperbaiki/Tampilan untuk versi baru.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 8,
    versionName: '0.1.7',
    notes: 'Diperbaiki:\n' +
      '• Tombol Jeda/Putar sekarang selalu berganti mengikuti keadaan lagu, termasuk lagu berikutnya dan perintah dari remote.\n' +
      '• Lagu berjalan tombolnya Jeda, lagu dijeda tombolnya Putar, berubah seketika saat diketuk.\n' +
      '• Catatan update tampil normal dan tombol Unduh & Pasang tidak macet.',
    notesGrouped: [
      { title: 'Diperbaiki', items: [
        'Tombol Jeda/Putar sekarang selalu berganti mengikuti keadaan lagu, termasuk lagu berikutnya dan perintah dari remote.',
        'Lagu berjalan tombolnya Jeda, lagu dijeda tombolnya Putar, berubah seketika saat diketuk.',
        'Catatan update tampil normal dan tombol Unduh & Pasang tidak macet.'
      ]}
    ],
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: '6eac3aa5ebd712d5ed2073973b7cc5df6da8f043eaf5a5c10b53507bc7b6dd5a'
  });
};

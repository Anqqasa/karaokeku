// Manifest update KaraokeKu.
// notes: teks biasa agar aplikasi lama bisa menampilkannya (bukan [object Object]).
// notesGrouped: kelompok Baru/Diperbaiki/Tampilan untuk versi baru.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 10,
    versionName: '0.1.9',
    notes: 'Diperbaiki:\n• Tombol Putar di panel Antrean langsung melompat dan memutar lagu itu, dari keadaan jeda maupun jalan.\n• Lagu yang dijeda tidak hidup lagi sendiri.\n• Kontrol KaraokeKu tetap tampil saat lagu dijeda.\nTampilan:\n• Tombol Putar antrean dibuat jelas dan clean.\n• Layar memuat dan layar nilai dibuat pekat agar tampilan bawaan YouTube tidak tembus di belakangnya.',
    notesGrouped: [
      { title: 'Diperbaiki', items: ['Tombol Putar di panel Antrean langsung melompat dan memutar lagu itu, dari keadaan jeda maupun jalan.', 'Lagu yang dijeda tidak hidup lagi sendiri.', 'Kontrol KaraokeKu tetap tampil saat lagu dijeda.']},
      { title: 'Tampilan', items: ['Tombol Putar antrean dibuat jelas dan clean.', 'Layar memuat dan layar nilai dibuat pekat agar tampilan bawaan YouTube tidak tembus di belakangnya.']}
    ],
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: '14e768c8468d46f745cc6c14981d414724616706ede326c7b1b6f66fd418f677'
  });
};

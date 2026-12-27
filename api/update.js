// Manifest update KaraokeKu. Cara menerbitkan versi berikutnya: naikkan
// versionCode/versionName di APK, ganti berkas KaraokeKu.apk statis dan
// nilai di bawah ini (termasuk sha256), lalu deploy ulang proyek ini.
module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    versionCode: 3,
    versionName: '0.1.2',
    notes: 'Pencarian diperkuat: dicari dari perangkatmu sendiri dengan coba ulang otomatis, judul lagu persis diutamakan, daftar hasil langsung terlihat.',
    apkUrl: 'https://karaokeku-delta.vercel.app/api/apk',
    sha256: 'ba9eff1658b129d24313837da90cff7130d5ad90917c70fc606492dd0d960024'
  });
};

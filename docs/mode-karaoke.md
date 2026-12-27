# Mode karaoke KaraokeKu

Keputusan Panji, 27 Desember 2026: KaraokeKu punya pilihan mode sumber karaoke, dari YouTube atau dari file sendiri.

## Pilihan mode

Di layar utama dan QR Remote, pengguna memilih salah satu mode sebelum mencari lagu. Mode terakhir yang dipakai diingat per ruangan/akun.

### 1. Mode YouTube

- Katalog besar dari YouTube, diputar lewat pemutar resmi YouTube.
- Pencarian otomatis ditambah kata "karaoke" (dan varian "instrumental"/"minus one" bila perlu) di belakang layar; kata tambahan tidak ditampilkan ke pengguna.
- Hasil diutamakan versi karaoke/instrumental yang bisa diputar di aplikasi, lalu diurutkan dari paling banyak diputar dan paling banyak disukai.
- Diusahakan hasil yang kemungkinan tanpa iklan, tanpa jaminan; iklan mengikuti YouTube kecuali pengguna memakai YouTube Premium.
- Vokal lagu YouTube tidak dihilangkan dengan mengambil audionya. Tombol "Nyanyi tanpa vokal" pada lagu YouTube mencari versi karaoke/instrumentalnya atau memasangkannya dengan file koleksi pengguna.

### 2. Mode File Saya

- Lagu dari file milik pengguna atau sumber berlisensi yang diunggah ke KaraokeKu.
- Pasti tanpa iklan dan bisa disiapkan untuk diputar offline di tablet/TV.
- File yang masih ada vokalnya bisa masuk antrean penghapus vokal (Demucs) di worker terpisah, bukan di Vercel dan bukan di MatePad. Hasil instrumental disimpan sebagai lagu karaoke koleksi.
- Pengguna bisa mengunggah MP3/MP4/MKV dan lirik; KaraokeKu membantu mengisi judul dan penyanyi.

### 3. Mode TikTok (diinginkan Panji, perlu uji teknis)

- Panji mau pencarian lagu langsung di TikTok dari dalam KaraokeKu, bukan tempel/bagikan link video.
- TikTok tidak menyediakan API pencarian publik untuk aplikasi seperti KaraokeKu; API resminya hanya membaca video akun yang login dan memberi izin.
- Jalur yang mungkin: kolom cari KaraokeKu meneruskan kata kunci (otomatis ditambah "karaoke" tanpa ditampilkan) ke halaman pencarian TikTok yang dibuka di dalam aplikasi, pengguna memilih video di sana dan memutarnya lewat pemutar TikTok.
- Batas yang harus diuji: halaman TikTok bisa meminta login/verifikasi, hasil pencarian tidak bisa diambil rapi ke daftar KaraokeKu, dan antrean/Lewati/Putar Berikutnya tidak sekuat Mode YouTube. Jangan memakai scraping/API tidak resmi yang mudah rusak dan melanggar ketentuan TikTok.

## Keputusan iklan dan bentuk aplikasi

- KaraokeKu tidak menanam Brave/add-on pemblokir iklan untuk menghilangkan iklan YouTube. Mode YouTube memakai pemutar resmi; usaha tanpa iklan lewat prioritas hasil yang kemungkinan tanpa iklan, YouTube Premium pengguna, dan Mode File Saya/berlisensi.
- Prototipe web Basic adalah wujud awal untuk dinilai. Aplikasi Android (APK) tahap berikutnya: layar penuh permanen, indikator baterai/jam/WiFi native akurat, izin native.

## Aturan bersama

- Antrean lagu boleh mencampur lagu dari kedua mode; tiap lagu di antrean diberi tanda sumbernya: YouTube atau File Saya.
- Lewati dan Putar Berikutnya bekerja sama di kedua mode.
- Kategori, favorit, playlist, dan riwayat berlaku untuk kedua mode.
- QR Remote mengikuti mode yang sedang aktif di layar utama, dan tamu bisa melihat mode itu sebelum memilih lagu.

## Penilaian menyanyi

Keputusan Panji, 27 Desember 2026: di akhir lagu ada penilaian, aplikasi mendengar pengguna menyanyi.

- Mikrofon perangkat mendengar nyanyian dan memprosesnya lokal di perangkat; suara tidak diunggah.
- Nilai akhir 0–100 dengan rincian ketepatan nada, kestabilan nada, dan keaktifan bernyanyi.
- Versi basic menilai nada yang dinyanyikan dan kestabilannya. Penilaian penuh yang membandingkan dengan melodi asli lagu membutuhkan data melodi/lirik berwaktu per lagu, paling akurat untuk Mode File Saya yang file dan liriknya disiapkan; untuk YouTube/TikTok nilai bersifat perkiraan karena melodi aslinya tidak tersedia resmi.

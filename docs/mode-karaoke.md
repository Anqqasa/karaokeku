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

### Mode TikTok dihapus

Keputusan Panji, 27 Desember 2026: Mode TikTok **dihapus**. KaraokeKu hanya dua mode: YouTube dan File Saya. Tidak ada UI, pencarian, atau kartu TikTok di aplikasi.

## Keputusan iklan dan bentuk aplikasi

- KaraokeKu tidak menanam Brave/add-on pemblokir iklan untuk menghilangkan iklan YouTube. Mode YouTube memakai pemutar resmi; usaha tanpa iklan lewat prioritas hasil yang kemungkinan tanpa iklan, YouTube Premium pengguna, dan Mode File Saya/berlisensi.
- KaraokeKu adalah **aplikasi Android (APK)** yang dipasang di tablet/HP/TV: layar penuh immersive permanen, indikator baterai/jam/WiFi native, izin native. Browser/Vercel hanya untuk remote di ponsel lewat QR di Pengaturan. Prototipe web Basic hanya wujud awal/remote, bukan bentuk utama.

## Aturan bersama

- Antrean lagu boleh mencampur lagu dari kedua mode; tiap lagu di antrean diberi tanda sumbernya: YouTube atau File Saya.
- Lewati dan Putar Berikutnya bekerja sama di kedua mode.
- Kategori, favorit, playlist, dan riwayat berlaku untuk kedua mode.
- QR Remote mengikuti mode yang sedang aktif di layar utama, dan tamu bisa melihat mode itu sebelum memilih lagu.

## Penilaian menyanyi

Keputusan Panji, 27 Desember 2026: di akhir lagu ada penilaian, aplikasi mendengar pengguna menyanyi.

- Mikrofon perangkat mendengar nyanyian dan memprosesnya lokal di perangkat; suara tidak diunggah.
- Nilai akhir 0–100 dengan rincian ketepatan nada, kestabilan nada, dan keaktifan bernyanyi.
- Versi basic menilai nada yang dinyanyikan dan kestabilannya. Penilaian penuh yang membandingkan dengan melodi asli lagu membutuhkan data melodi/lirik berwaktu per lagu, paling akurat untuk Mode File Saya yang file dan liriknya disiapkan; untuk YouTube nilai bersifat perkiraan karena melodi aslinya tidak tersedia resmi.

### Alur penilaian otomatis per lagu

Keputusan Panji, 27 Desember 2026: penilaian tidak manual dan tidak menunggu antrean habis.

- Begitu lagu mulai diputar, penilaian otomatis mendengar (izin mikrofon diminta sekali di awal/pengaturan). Tidak ada tombol meminta penilaian.
- Kalibrasi suara ruangan/musik otomatis di detik-detik awal lagu, dengan peredam gema (AEC) dan peredam bising native agar suara speaker tablet tidak ikut dinilai. Hasil paling akurat memakai headset/mikrofon terpisah.
- Selama lagu berjalan tampil indikator kecil penilaian aktif/nada; video tetap layar penuh.
- Lagu selesai: nilai besar langsung muncul di tengah layar di atas video (tetap immersive), dengan animasi hitung naik, judul lagu, rincian ketepatan/kestabilan/keaktifan, dan bunyi tepuk tangan sintesis lokal yang intensitasnya mengikuti nilai (nilai rendah: penyemangat lembut, tanpa mengejek).
- Beberapa detik kemudian lagu berikutnya di antrean otomatis diputar dan dinilai lagi, begitu seterusnya. Sentuh layar untuk lanjut lebih cepat. Antrean habis: nilai terakhir tetap tampil sampai pengguna kembali memilih lagu.
- Lagu dilewati di tengah: nilai sementara ditampilkan bila nyanyian cukup terdengar; bila terlalu singkat, ada keterangan jelas, tidak diam.
- Di tepi paling bawah video ada strip tulisan berjalan sangat tipis semi-transparan (bukan oranye): label SELANJUTNYA dan judul lagu berikutnya dari antrean asli; antrean kosong tampil "Antrean kosong, pilih lagu berikutnya." Strip tidak menutupi lirik, tombol, atau nilai tengah.
- Pemutar YouTube memenuhi seluruh layar; kontrol bawaan YouTube dimatikan sejauh API resmi mengizinkan (controls=0, fs=0, rel=0, iv_load_policy=3) dan semua tombol adalah tombol KaraokeKu sendiri yang muncul saat disentuh lalu hilang sendiri. Iklan/atribusi YouTube tidak ditutupi overlay.
- Tanpa data contoh: katalog, koleksi, dan antrean yang kosong tampil kosong.

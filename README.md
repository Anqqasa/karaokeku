# KaraokeKu

Fondasi database KaraokeKu, aplikasi karaoke online untuk layar utama TV/tablet dengan desain hijau tua, krem, dan oranye.

Sumber lagu dirancang campuran:

- YouTube resmi untuk katalog besar.
- File karaoke milik pengguna atau sumber berlisensi untuk prioritas tanpa iklan.
- TikTok untuk pencarian karaoke full (dibuka ke pencarian TikTok).

## Prototipe Basic

Versi pertama yang bisa dicoba ada di root folder ini: `index.html`, `styles.css`, `app.js` (web statis, tanpa framework dan tanpa kunci API).

Yang sudah bisa dicoba:

- Pilihan mode **YouTube**, **File Saya**, dan **TikTok**; mode terakhir diingat di perangkat.
- Mode YouTube: katalog contoh lagu karaoke Indonesia bisa dicari dan difilter kategori. Lagu yang ID videonya terverifikasi diputar lewat pemutar resmi YouTube di halaman; lagu lain dibukakan pencarian karaokenya di YouTube. Kata "karaoke" tidak ditampilkan di kolom cari.
- Mode File Saya: tambah file audio/video dari perangkat, langsung bisa diputar di halaman dan masuk antrean. File tidak diunggah ke server.
- Mode TikTok: pencarian diteruskan ke halaman pencarian TikTok (tab baru) dengan tambahan kata karaoke full di belakang layar.
- Antrean campur dari tiga mode dengan tanda sumber, tombol Lewati dan Putar Berikutnya.
- Penilaian nyanyian: mikrofon mendengar suara, nada dideteksi lokal di perangkat (Web Audio API), nilai akhir 0–100 dari ketepatan nada, kestabilan, dan keaktifan bernyanyi. Suara tidak diunggah. Mikrofon hanya jalan di HTTPS/localhost.

Batas jujur prototipe Basic:

- Katalog YouTube masih contoh kurasi, belum pencarian YouTube sungguhan (butuh YouTube Data API).
- Penghapus vokal belum aktif. Nanti diproses worker terpisah (Demucs di laptop/server), bukan di Vercel/tablet.
- Nilai nyanyian masih basic: menilai nada dan kestabilan, belum membandingkan melodi lagu asli.
- QR Remote ada di panel Pengaturan/Izin (tombol QR Remote di header membuka panel langsung ke bagian QR): QR besar dibuat lokal di perangkat (pustaka qrcode-generator berlisensi MIT di `assets/qrcode.js`, tanpa layanan QR pihak ketiga) dan mengarah ke alamat aplikasi yang sedang dibuka ditambah `?remote=1`. Memindai QR membuka KaraokeKu di HP; antrean HP belum tersinkron ke layar utama sampai API/database aktif.
- Database Neon belum dijalankan; fondasinya ada di `db/`.

### Layar penuh, indikator, dan izin

- KaraokeKu **selalu layar penuh** dan tidak ada tombol/pilihan untuk mematikannya. Browser melarang layar penuh otomatis tanpa gestur, jadi aplikasi masuk layar penuh pada sentuhan/klik/tombol pertama pengguna, dan masuk lagi pada interaksi berikutnya bila pengguna keluar (mis. geser tepi layar atau Escape). Geser dari tepi layar bisa memunculkan bilah status sebentar; itu perilaku sistem. Versi terpasang (PWA, `manifest.webmanifest` dengan `display: fullscreen` dan orientasi landscape) langsung layar penuh. APK/native wrapper nanti bisa memakai immersive mode permanen. Belum teruji di MatePad/Galaxy Panji, jadi bilah status tidak dijanjikan hilang di semua perangkat.
- Indikator sendiri di pojok kanan atas: jam lokal, status koneksi (Online/Offline dan tipe jaringan bila browser memberikannya; nama WiFi/SSID tidak diberikan browser), dan baterai bila Battery API tersedia. Di Brave, Battery API cenderung diblokir demi anti-fingerprinting, jadi persen baterai kemungkinan tidak tampil dan bagian baterai disembunyikan; jam dan koneksi tetap tampil. Tidak ada angka baterai palsu.
- Panel **Izin KaraokeKu** (tombol Izin di header, ditawarkan saat pertama dibuka) berisi mikrofon, layar penuh selalu, file lagu, notifikasi, layar tetap menyala (Wake Lock), dan penyimpanan offline, lengkap dengan guna dan statusnya. Pop-up izin browser hanya muncul saat tombol tiap izin ditekan. Tidak meminta kamera, lokasi, atau kontak.

### Catatan Brave dan keputusan iklan YouTube

KaraokeKu bisa dibuka di Brave (basis Chromium) dengan deteksi kemampuan dan fallback jujur, tanpa bergantung pada API khusus Chrome. Bila pemutar YouTube/TikTok tampak kosong karena Shields, longgarkan Shields khusus untuk situs KaraokeKu.

Keputusan arsitektur: KaraokeKu **tidak menanam Brave atau add-on pemblokir iklan** untuk menghilangkan iklan YouTube, dan prototipe ini bukan pembuka Brave. Mode YouTube memakai pemutar resmi YouTube. Usaha tanpa iklan dilakukan lewat prioritas hasil yang kemungkinan tanpa iklan, akun YouTube Premium pengguna, dan Mode File Saya/berlisensi yang pasti tanpa iklan.

Prototipe web Basic ini wujud awal untuk dinilai. Bentuk aplikasi Android (APK) adalah tahap berikutnya agar layar penuh permanen (immersive mode), indikator baterai/jam/WiFi native lebih akurat, dan izin native.

Menjalankan lokal:

```bash
cd karaokeku
python3 -m http.server 8000
# buka http://localhost:8000
```

Pencarian otomatis ditambah kata `karaoke` di belakang layar dan tidak ditampilkan ke pengguna. Hasil pencarian diprioritaskan dari sumber tanpa iklan, lalu diurutkan dari yang paling banyak diputar dan paling banyak disukai. Status iklan YouTube tidak dibuka publik, jadi hasil YouTube hanya bisa diberi tanda kemungkinan tanpa iklan, bukan jaminan.

## Isi folder

```text
karaokeku/
├── index.html
├── styles.css
├── app.js
├── manifest.webmanifest
├── icon.svg
├── icon-192.png
├── icon-512.png
├── README.md
├── docs/
│   ├── desain.md
│   └── mode-karaoke.md
└── db/
    ├── schema.sql
    └── seed.sql
```

## Cara menjalankan di Neon

1. Buat atau buka project Neon PostgreSQL.
2. Buka **SQL Editor**.
3. Salin seluruh isi `db/schema.sql`, lalu jalankan.
4. Salin seluruh isi `db/seed.sql`, lalu jalankan untuk mengisi kategori karaoke.
5. Simpan `DATABASE_URL` hanya di environment variable server, misalnya Vercel Environment Variables. Jangan tulis `DATABASE_URL` di kode, README, GitHub, atau chat.

Schema memakai transaksi dan `CREATE TABLE IF NOT EXISTS`, sehingga relatif aman dijalankan ulang saat fondasi masih dikembangkan. Perubahan struktur besar berikutnya sebaiknya dibuat sebagai file migrasi baru, bukan mengedit database live sembarangan.

## Tabel

| Tabel | Fungsi |
|---|---|
| `users` | Akun pengguna. Password hanya disimpan sebagai `password_hash`. |
| `user_settings` | Tema, bahasa, autoplay, preferensi tanpa iklan, urutan pencarian, volume, dan ukuran lirik. |
| `auth_sessions` | Sesi login. Token acak dikirim ke perangkat, database hanya menyimpan hash token. |
| `password_reset_tokens` | Token reset password sekali pakai, disimpan sebagai hash. |
| `karaoke_rooms` | Ruangan karaoke dan kode ruangan untuk QR Remote. |
| `room_members` | Anggota ruangan, termasuk tamu yang memilih lagu dari HP. |
| `devices` | TV, tablet, HP, browser, atau remote yang terhubung. |
| `categories` | Kategori Dangdut, Koplo, Pop Indonesia, Nostalgia, Duet, Religi, Anak, Daerah, dan Mancanegara. |
| `songs` | Judul, penyanyi, durasi, thumbnail, sumber lagu, data YouTube, jumlah putaran/suka, kemampuan embed, dan perkiraan/observasi iklan. |
| `song_categories` | Hubungan lagu ke satu atau beberapa kategori. |
| `song_files` | Metadata file karaoke sendiri/berlisensi. Binary besar disimpan di penyimpanan file, bukan database. |
| `vocal_removal_jobs` | Antrean dan status penghapusan vokal untuk file milik pengguna. |
| `playlists` | Playlist milik pengguna. |
| `playlist_items` | Isi dan urutan lagu dalam playlist. |
| `favorites` | Lagu favorit pengguna. |
| `queue_items` | Antrean lagu per ruangan: urutan, status, siapa menambahkan, waktu mulai/selesai, dan alasan lewati. |
| `room_playback_state` | Keadaan putar ruangan saat ini untuk sinkronisasi TV/tablet dan remote HP. |
| `play_history` | Riwayat lagu yang diputar, selesai, atau dilewati. |
| `ad_observations` | Catatan apakah iklan benar-benar terlihat saat lagu diputar. |
| `search_cache` | Cache pencarian, termasuk query belakang layar yang ditambah kata `karaoke`. |

## Antrean lagu

Status antrean:

- `queued` — menunggu.
- `playing` — sedang diputar. Database mencegah dua lagu `playing` dalam satu ruangan.
- `played` — selesai diputar.
- `skipped` — dilewati dengan tombol Lewati/Putar Berikutnya.
- `removed` — dihapus dari antrean.

Aplikasi harus mengubah urutan antrean dalam satu transaksi agar posisi aktif tidak bentrok.

## Penghapus vokal

`vocal_removal_jobs` mendukung:

- Status `queued`, `processing`, `completed`, `failed`, dan `cancelled`.
- Model/metode pemisahan vokal.
- File asal, hasil instrumental, dan hasil vokal terpisah bila ada.
- Kualitas `fast`, `balanced`, atau `high`.
- Prioritas antrean, progres, jumlah percobaan, worker, waktu antre/mulai/selesai, kode dan pesan kesalahan.
- Hubungan ke pengguna, lagu, dan file asal/hasil.

Batas jujurnya:

- Penghapus vokal hanya untuk file sendiri atau file berlisensi yang diunggah pengguna.
- Fitur ini bukan untuk mengambil audio YouTube dan bukan untuk membobol iklan YouTube.
- Proses AI penghapus vokal berat untuk MatePad SE 11, sehingga sebaiknya diproses di server atau laptop.
- Hasil instrumental dan vokal disimpan sebagai file terpisah di penyimpanan file. Database hanya menyimpan metadata, hubungan file, dan status proses.

## Keamanan

- Password tidak pernah disimpan polos. Aplikasi harus membuat hash dengan Argon2id atau bcrypt sebelum menyimpan ke `users.password_hash`.
- Token sesi, token reset, token tamu, dan token perangkat harus dibuat acak kuat. Database hanya menyimpan hash-nya.
- Jangan commit `.env`, `DATABASE_URL`, token, password, kunci API, atau data pribadi ke GitHub.
- File lagu besar tidak disimpan sebagai binary di PostgreSQL. Simpan file di penyimpanan lokal/object storage/Google Drive, lalu simpan metadata dan kuncinya di `song_files`.
- Kode ruangan untuk QR Remote bukan pengganti login. Aksi penting seperti mengubah pengaturan, menghapus antrean orang lain, atau mengelola file tetap harus memeriksa pemilik/anggota ruangan di aplikasi.
- Lagu YouTube diputar lewat pemutar resmi YouTube. Database hanya menyimpan metadata seperti `youtube_video_id`, channel, jumlah putaran, dan jumlah suka.

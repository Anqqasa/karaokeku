# KaraokeKu

Aplikasi karaoke Android untuk layar utama tablet/HP/TV, desain hijau tua, krem, dan oranye bakar. **Bentuk utamanya APK** (`android/`); browser/Vercel hanya remote di ponsel lewat QR di Pengaturan. Prototipe web di root folder adalah wujud awal/remote, bukan bentuk utama.

Dua mode saja (Mode TikTok dihapus atas keputusan Panji, 27 Desember 2026):

- **YouTube** resmi untuk katalog besar, diputar layar penuh lewat pemutar resmi dengan tombol KaraokeKu sendiri.
- **File Saya**: file karaoke milik pengguna/sumber berlisensi, pasti tanpa iklan.

## Download

| Platform | Download | Keterangan |
|---|---|---|
| **Android** (HP/tablet) | [**⬇ Download Android**](https://karaokeku-delta.vercel.app/api/apk) | APK KaraokeKu terbaru. Setelah terpasang, update berikutnya dicek otomatis di dalam aplikasi. |
| **TV** (Android TV/Google TV) | [**⬇ Download TV**](https://karaokeku-delta.vercel.app/api/apk) | APK yang sama dengan Android — satu APK mendukung HP, tablet, dan TV. Di TV gunakan mode **DTV** di Pengaturan agar fokus remote sangat jelas. TV non-Android tidak bisa memasang APK langsung. |
| **Windows** | **Download Windows — Coming Soon** | Versi Windows belum tersedia. Untuk sekarang KaraokeKu berjalan di Android dan Android TV/Google TV. |

## APK Android (bentuk utama)

Source di `android/` (package `com.anqqasa.karaokeku`, versi 0.1.4, minSdk 26, tanpa Google Play Services/Firebase). Cara pasang: unduh `KaraokeKu.apk`, buka di tablet/HP, izinkan pemasangan dari sumber ini bila diminta, lalu pasang. APK basic ditandatangani kunci debug KaraokeKu.

Yang berjalan di APK:

- Selalu layar penuh immersive sejak dibuka, tanpa pilihan mematikan; indikator sendiri di pojok kanan atas dari data native: jam, persen baterai + status mengisi, koneksi WiFi/internet (nama WiFi bila sistem mengizinkan).
- Tanpa data contoh: katalog/koleksi/antrean kosong tampil kosong.
- Pencarian YouTube di dalam aplikasi (kata "karaoke" ditambah di belakang layar, tidak ditampilkan); ketuk video pilihan, lagu diputar memenuhi seluruh layar dengan tombol KaraokeKu (Putar/Jeda, Lewati, Berikutnya, Antrean, Kembali, volume) yang hilang sendiri. Kontrol bawaan YouTube dimatikan sejauh API resmi mengizinkan; iklan/atribusi tidak ditutupi.
- Mode File Saya: pemilih file Android, file disalin ke aplikasi, diputar tanpa iklan.
- Antrean campur YouTube + File Saya bertanda sumber, Lewati/Putar Berikutnya, kategori mengisi kata pencarian.
- Strip tulisan berjalan sangat tipis di tepi bawah video: lagu selanjutnya dari antrean asli, semi-transparan, bukan oranye, tidak menutupi lirik/tombol/nilai.
- Penilaian otomatis per lagu mengikuti antrean: lagu diputar langsung dinilai (kalibrasi otomatis + peredam gema/bising native), lagu selesai nilai besar tampil di tengah layar di atas video dengan tepuk tangan sintesis lokal sesuai nilai, lalu lagu berikutnya otomatis diputar dan dinilai lagi. Suara diproses lokal, tidak diunggah.
- Backsound beranda piano akustik hangat: aransemen piano sintesis lokal KaraokeKu bernuansa 10 lagu Indonesia keluarga (Kemesraan, Sepasang Mata Bola, Andaikan Kau Datang, Pergi Untuk Kembali, Madu dan Racun, Kopi Dangdut, Bento, Cinta Kita, Surat Cinta, Kasih Putih) yang berputar bergantian — bukan rekaman atau lirik lagu aslinya. Volume kecil setelah interaksi pertama, fade out saat lagu karaoke diputar agar penilaian bersih, fade in saat kembali ke beranda; lagu backsound tertentu bisa dipilih atau dimatikan di Pengaturan, pilihan diingat.
- Beranda rak lagu: chip Indonesia/Internasional/Nasional + kategori, rak Populer kartu thumbnail resmi (Indonesia 90 lagu pop, Internasional 40, Nasional 36 lagu wajib/daerah; terverifikasi lewat endpoint pencarian KaraokeKu, lagu tanpa URL dicari lewat kata kunci tersembunyi), Pilihan Cepat dua kolom, dan Paling Sering Diputar dari riwayat lokal perangkat. Kolom kategori kiri dihapus agar beranda penuh; panel kanan Antrean + Penilaian tetap.
- Kontrol panggung sederhana satu baris: Mundur 10, Putar/Jeda, Maju 10, Selanjutnya, tombol kecil kecepatan (menu 0,75x/1x/1,25x/1,5x). Mengetuk video memunculkan kembali kontrol.
- Panel kanan kecil saat lagu diputar (tombol Cari Lagu, bisa dibuka-tutup): video menyusut ke sekitar 74% layar, panel 26% berisi cari lagu, hasil kartu kecil, dan antrean; lagu dan penilaian tetap jalan. Kontrol full screen berbentuk kapsul jelas tombol, ada garis progres + sisa waktu, Mundur/Maju 10 detik, dan kecepatan 0,75x-1,5x.
- Pengaturan: daftar izin (mikrofon, file, notifikasi, layar tetap menyala, layar penuh, penyimpanan) dengan status nyata, dan QR Remote ke https://karaokeku-delta.vercel.app/?remote=1.

Batas jujur versi basic:

- Pencarian karaoke dilakukan dari perangkat pengguna lewat jembatan native (IP perangkat) dengan coba ulang otomatis; endpoint server Vercel hanya cadangan karena YouTube menolak sebagian IP server untuk query baru. Belum YouTube Data API.
- Penghapus vokal belum aktif; nanti worker terpisah (Demucs di laptop/server), bukan di Vercel/tablet.
- Nilai nyanyian menilai ketepatan/kestabilan nada, belum membandingkan melodi lagu asli. Paling akurat memakai headset/mikrofon terpisah; speaker tablet bisa ikut terbaca meski peredam gema aktif.
- Sinkronisasi antrean remote HP/laptop belum live; menunggu API/database. Waiting list laptop ditunda atas prioritas Panji.
- Database Neon belum dijalankan; fondasinya ada di `db/`.
- KaraokeKu tidak menanam Brave/add-on pemblokir iklan. Iklan YouTube mengikuti YouTube kecuali YouTube Premium.

Build APK:

```bash
cd android
bash build-manual.sh   # JDK 17 + Android SDK 34; atau ./gradlew assembleDebug
```

## Isi folder

```text
karaokeku/
├── android/            # aplikasi Android (bentuk utama)
├── index.html          # prototipe web / remote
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

## Pencarian lagu (0.1.1)

Pencarian tidak lagi membuka halaman hasil YouTube di WebView (tampil kosong
di perangkat). Aplikasi memanggil `GET /api/search?q=...` di Vercel; server
mengambil hasil pencarian YouTube, menambahkan kata `karaoke` di belakang
layar, menyaring video yang tidak mengizinkan embed, dan mengembalikan JSON
(id, judul, channel, durasi, jumlah ditonton, thumbnail resmi). Hasil tampil
sebagai daftar bernomor di dalam aplikasi. Jalur ini tanpa API key; bila
nanti ada YouTube Data API key, endpoint bisa diganti resmi tanpa mengubah
aplikasi. UI aplikasi dimuat dengan origin https (berkas tetap lokal) karena
pemutar resmi YouTube menolak embed dari origin `file://`.

## Update aplikasi

Aplikasi mengecek `GET /api/update` otomatis setiap dibuka dan lewat tombol
Cek Update di Pengaturan. Bila ada versi lebih baru, APK diunduh di dalam
aplikasi dengan progres, SHA-256 diverifikasi, lalu Android meminta
persetujuan pasang (tidak bisa senyap untuk APK sideload). APK disajikan
`GET /api/apk` dari potongan statis `update-parts/` (batas unggah deployment).

Menerbitkan versi berikutnya:

1. Naikkan `versionCode`/`versionName` (`android/app/build.gradle` dan
   `android/build-manual.sh`), build dengan `bash android/build-manual.sh`
   memakai kunci tanda tangan yang sama agar bisa update menimpa.
2. Salin APK ke `KaraokeKu.apk` di akar repo, jalankan
   `bash scripts/split-apk.sh`.
3. Perbarui `api/update.js`: versionCode, versionName, catatan, sha256 baru.
4. Deploy ulang proyek Vercel `karaokeku` (termasuk `api/` dan
   `update-parts/`), lalu uji `/api/update` dan unduhan `/api/apk`
   (ukuran dan SHA-256 harus cocok).

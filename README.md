# KaraokeKu

Fondasi database KaraokeKu, aplikasi karaoke online untuk layar utama TV/tablet dengan desain hijau tua, krem, dan oranye.

Sumber lagu dirancang campuran:

- YouTube resmi untuk katalog besar.
- File karaoke milik pengguna atau sumber berlisensi untuk prioritas tanpa iklan.

Pencarian otomatis ditambah kata `karaoke` di belakang layar dan tidak ditampilkan ke pengguna. Hasil pencarian diprioritaskan dari sumber tanpa iklan, lalu diurutkan dari yang paling banyak diputar dan paling banyak disukai. Status iklan YouTube tidak dibuka publik, jadi hasil YouTube hanya bisa diberi tanda kemungkinan tanpa iklan, bukan jaminan.

## Isi folder

```text
karaokeku/
├── README.md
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

# Produksi dari File · SIDAPS AI Office

Buka [Ruang Produksi AI Office di PC](http://127.0.0.1:3231/ai-office/#produksi), pilih file lagu, lalu tekan **Buat Video & Shorts**. Judul diisi dari nama file dan bisa disunting. Status, hasil, subtitle, dan unduhan muncul di beranda yang sama. Halaman [AI Office publik](https://studio.sidaps.online/ai-office/) memberi tombol untuk membuka Studio PC. Opsi ini menerima MP3, WAV, M4A, FLAC, OGG, atau AAC hingga 100 MB dan durasi 18 detik sampai 15 menit.

Whisper lokal menyiapkan draf lirik bertiming jika kolom SRT kosong. SRT dapat diberikan sejak awal atau diperbaiki setelah render. Tinjau salah dengar dan waktu lirik sebelum mengunggah. Jika transkripsi tidak menyediakan lirik pada semua potongan, Office menunggu koreksi SRT. Subtitle memakai waktu segmen, bukan sinkronisasi karaoke per kata.

Paket berisi satu lyric video 1280 × 720 dengan visual latar SIDAPS, tiga Shorts 720 × 1280 dari bagian berbeda, dan subtitle tertanam pada keempat video. Setiap MP4 juga punya file SRT. Paket menyertakan TXT lirik, judul/deskripsi untuk video musik dan Shorts, serta manifest dimensi dan timing. Audio sumber tetap digunakan dalam video. Pembuatan karakter penyanyi atau lagu lewat ACE-Step tidak diperlukan untuk alur ini.

Gunakan **Buka YouTube Studio** setelah meninjau hasil. Tautan itu membuka YouTube Studio. Pemilihan file, visibilitas, dan publikasi dilakukan oleh pengguna.

## Data dan verifikasi

Endpoint Express /api/office-production menerima permintaan dari loopback Studio PC dan menolak kiriman lintas situs. Aset publik hanya mengarahkan pengguna ke Studio PC. Audio, antrean, dan versi output tersimpan dalam runtime_data/office-production. Ekspor baru disimpan di folder versi tersendiri. Paket yang sebelumnya berhasil tetap tersedia hingga paket baru lolos pemeriksaan.

Uji memakai file audio yang sudah ada, *Rumah Masih Terang* versi F01. Whisper menyiapkan draf, kemudian satu MP4 horizontal dan tiga MP4 vertikal dirender, diunduh, didekode penuh, dan diputar di Edge. Berkas *Tak Bisa Melupakanmu* belum diberikan. Format output H.264/AAC dan lirik tertanam diperiksa. Uji browser juga memeriksa halaman di 320, 390, dan 1440 piksel. Jalankan regresi dengan `node --test studio-ui/tests/office-production.test.mjs` di Node.js 22.18 atau lebih baru.

Pada checkout Studio PC, letakkan modul officeProduction.ts dan officeLyricVideo.ts di local, gunakan modul Whisper lokal yang sudah tersedia, dan salin aset Office ke web/ai-office. Pasang router dengan `studio.use('/api/office-production', createOfficeProduction(dir('./web/music-frame.webp')))` setelah proteksi dan route Studio. FFmpeg harus menyertakan filter ASS dan enkoder H.264 serta AAC.

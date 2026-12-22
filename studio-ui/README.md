# SIDAPS Studio

Snapshot source antarmuka [SIDAPS Studio](https://studio.sidaps.online/). Kelima ruang kerja tersedia dari beranda: Buat Musik, Music Video Studio, Shorts Studio, AI Office, dan Robot Playlist. Robot Playlist menampilkan contoh banner publik; pustaka audio dan proses ekspor ada di Studio PC. Music Video menggunakan empat tab di bilah bawah pada layar kecil, dengan area sentuh minimal 44 px.

Untuk menerapkan perubahan, salin HTML, CSS, dan aset gambar yang berubah di direktori ini ke path yang sama di direktori aset Studio, lalu gunakan deployment Cloudflare Worker Studio. Halaman editor memakai bundel JavaScript dan aset yang sudah dipublikasikan oleh Studio. Cuplikan suara, bundel editor, dan konfigurasi hosting tetap berasal dari proyek Studio. Source di direktori ini tidak berada di jalur build SIDAPS Portfolio.

Uji tampilan pada lebar 320, 390, 768, dan 1440 px. Periksa tombol navigasi, tautan audisi, fokus keyboard, tab editor seluler, dan preferensi reduced motion.

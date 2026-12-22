# Robot Playlist SIDAPS

Buka [Robot Playlist](https://studio.sidaps.online/ai-office/playlist/) atau tekan **Robot Playlist** di bagian atas AI Office. Dari halaman publik, pilih **Buka Robot Playlist di PC**. Studio PC melayani halaman di `http://127.0.0.1:3231/ai-office/playlist/`.

Robot membaca subfolder koleksi `Music/Audio Sidaps`. Untuk setiap lagu, ia memilih video dari folder **Music Video** atau memakai audio dari folder **Audio** dengan visual SIDAPS. Pindahkan lagu dengan tombol panah dan gunakan kotak centang untuk memilihnya. Klik **Buat Video Playlist**. Hasil bisa diputar di **Riwayat ekspor** dan diunduh sebagai MP4, timestamp YouTube, dan manifest.

Robot menormalkan input menjadi H.264 1080p 30 fps dan AAC stereo 48 kHz, lalu menggabungkannya dan menambahkan chapter. Timestamp memakai durasi segmen hasil ekspor. Musik, video, dan lirik yang tertanam di sumber masuk ke video playlist. Audio-only memakai visual dasar Studio.

Route lokal memeriksa host loopback dan menolak pengiriman lintas situs. Library dan hasil tidak dilayani oleh Cloudflare atau GitHub. Tidak ada aksi publikasi YouTube. Root library dapat dikonfigurasi melalui `SIDAPS_PLAYLIST_LIBRARY` pada PC.

## Source dan pengujian

Di Studio PC, letakkan `playlistRenderer.mjs` dan `playlistStudio.ts` di `local/`. Daftarkan router dengan `studio.use('/api/playlist', createPlaylistStudio(dir('./web/music-frame.webp')))` setelah middleware Studio. Folder `web/ai-office/playlist` dilayani oleh route Office yang sudah ada. FFmpeg dan FFprobe menggunakan konfigurasi Launcher Studio.

Jalankan `node --test studio-ui/tests/playlist.test.mjs`. Pengujian browser mencakup library 10 lagu yang sebenarnya, memindahkan lagu, pilihan semua tanpa mengubah urutan, validasi, dan tampilan desktop serta HP.

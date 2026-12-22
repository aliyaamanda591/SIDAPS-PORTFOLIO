# Robot Playlist SIDAPS

Buka [Robot Playlist](https://studio.sidaps.online/ai-office/playlist/) atau tekan **Robot Playlist** di AI Office. Dari halaman publik, pilih **Buka Robot Playlist di PC**. Studio PC melayani halaman di http://127.0.0.1:3231/ai-office/playlist/.

Centang lagu yang ingin dimasukkan dan gunakan tombol panah untuk menentukan urutannya. Koleksi bawaan diambil dari subfolder Music/Audio Sidaps. Atur akar koleksi memakai SIDAPS_PLAYLIST_LIBRARY bila perlu.

Pilih **Buat Video Playlist** untuk merender banner 1080p berisi judul dan daftar lagu. Robot mengutamakan audio asli dan mengambil audio dari klip jika audio asli tidak tersedia. Lagu diputar berurutan, dan judul lagu aktif disorot. Timestamp dan chapter mengikuti durasi audio yang telah dinormalisasi. Di **Riwayat ekspor**, putar atau unduh MP4, thumbnail JPEG, timestamp YouTube, dan manifest. Hasil ekspor lama tetap tersedia.

Route lokal memeriksa host loopback dan menolak pengiriman lintas situs. Koleksi audio dan hasil ekspor disimpan di PC.

## Source dan pengujian

Letakkan playlistBanner.mjs, playlistRenderer.mjs, dan playlistStudio.ts di local/. Salin aset halaman dari ai-office/playlist ke web/ai-office/playlist. Daftarkan router dengan `studio.use('/api/playlist', createPlaylistStudio(dir('./web/ai-office/playlist/playlist-art.jpg')))` setelah middleware Studio. FFmpeg dan FFprobe memakai konfigurasi Launcher Studio.

Jalankan `node --test studio-ui/tests/playlist.test.mjs`.

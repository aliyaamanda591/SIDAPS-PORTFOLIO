# Vokalis animasi SIDAPS

Buka **Music Video → Karakter** dan pilih **Pria**, **Wanita**, atau **Duet**. Tombol **Putar animasi** menampilkan gerak wajah tanpa audio. Pilih format 16:9 atau 9:16 untuk memeriksa framing.

Proyek baru memakai panggung animasi 2,5D. Renderer mengubah gerak mata dan mulut pada ilustrasi vokalis. Mulut mengikuti timing vokal dan lirik yang tersedia serta pembagian penyanyi untuk duet. Pratinjau proyek dan ekspor MP4 menggunakan fungsi render frame yang sama. Proyek lama mempertahankan renderer yang tersimpan.

File di pc/music/src adalah perubahan terhadap source Music Video yang digunakan Studio PC. Terapkan sesuai path di music/src pada proyek Studio. Bundel Music Video dibuat dengan Vite menggunakan base /music/. Untuk Cloudflare, build dengan VITE_SIDAPS_CLOUDFLARE=1 dan gunakan referensi aset baru dari hasil build dalam music/index.html. Media uji tetap di PC.

# SIDAPS AI Office V0.1

## Buka dan jalankan

Buka [AI Office](https://studio.sidaps.online/ai-office/) atau pilih **AI Office** dari beranda Studio. Klik **Jalankan Demo** untuk membuka proyek *Tak Bisa Melupakanmu*. General Manager menyiapkan alur untuk satu lagu Pop Indonesia Modern dengan M01, satu video musik, tiga Shorts, satu thumbnail, dan materi publikasi. Bagian musik dan paket akhir masing-masing menunggu keputusan CEO. Setelah menyetujui, jalankan demo lagi untuk melanjutkan. Keputusan revisi, penolakan, dan error tersimpan di riwayat.

Untuk memakai Office pada Studio PC, salin folder ai-office ke web/ai-office dan layani direktori itu di /ai-office/ pada aplikasi Express. Checkout PC menyediakan route ini melalui express.static di studio.ts. Launcher Studio yang sudah ada tetap digunakan. Build Cloudflare PC menyalin web/ai-office ke direktori artefak publik. Deploy publik V0.1 memakai snapshot aset Studio aktif dan menambah folder AI Office serta satu tautan beranda.

## Data dan batas integrasi

Proyek, tugas, keputusan, dan preferensi tersimpan di localStorage untuk origin dan profil browser yang sama. Halaman bisa dimuat ulang tanpa menghapus proyek. Setelah refresh, gunakan **Jalankan demo** atau **Langkah berikutnya** untuk melanjutkan. Laporan JSON berisi Project ID, instruksi, penugasan, dependensi, checklist, referensi HTTPS yang dilampirkan CEO, keputusan, dan log. Unduhan laporan merupakan arsip untuk ditinjau di luar browser.

Mode DEMO menjalankan workflow deterministik di browser. Profil 18 staf mensimulasikan pembagian tugas, sedangkan hasilnya berupa checklist yang berlabel DEMO. F01 dan M01 adalah karakter penyanyi, terpisah dari profil staf. Aktivitas yang dimasukkan CEO ditandai sebagai tindakan pengguna. Referensi hasil dapat dilampirkan sebagai tautan HTTPS. Prototipe tidak membuat media dari checklist. Belum ada file benchmark *Tak Bisa Melupakanmu* yang teridentifikasi di keluaran lokal.

Mode Live belum terhubung. Adapter menyediakan akses ke halaman Studio yang sudah ada. Saat dibuka melalui localhost, panel memeriksa status Music Engine, ekspor video musik, dan Shorts melalui tiga endpoint GET baca-saja. Situs publik tidak mencoba mengakses server PC. Ketersediaan layanan PC tidak mengaktifkan agen Live. Tidak ada aksi pembelian kredit, pemanggilan model eksternal, unggahan YouTube, atau penyimpanan kredensial di Office.

## Pengujian

Jalankan `node --test studio-ui/tests/ai-office.test.mjs` pada Node.js 22 atau lebih baru. Tujuh regresi mencakup katalog, dependensi, kedua gerbang CEO, revisi, penolakan, retry, log error, serta batas pemeriksaan API lokal. Browser Edge menguji semua 12 ruangan, 18 profil, pembuatan proyek, perintah manajer, penugasan, prioritas, keputusan CEO, pencatatan error, ekspor JSON aktual, penyimpanan saat refresh, dan layout 320, 390, 768, serta 1440 px. Pemeriksaan produksi membandingkan aset Office dan halaman Studio utama dengan snapshot.

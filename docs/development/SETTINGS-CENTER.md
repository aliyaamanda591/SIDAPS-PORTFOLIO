# Pusat Pengaturan SIDAPS

Halaman Pengaturan menggunakan panel akun yang sudah ada (`#developer`); ID lama tetap dipertahankan untuk kompatibilitas. Preferensi menjadi halaman awal, diikuti akses ke keamanan akun, backup/data, riwayat aktivitas dan fitur pemilik yang sebelumnya tersedia. Bukan perubahan backend, autentikasi, database atau format transaksi.

## Lokasi

- `lib/portfolio/views/settings-preferences.ts`: markup kelompok privasi, bahasa, tema, akun/data dan bantuan.
- `lib/portfolio/views/developer-footer.ts`: profil, navigasi kategori dan semua formulir/data lama tetap ada.
- `lib/portfolio/scripts/hosted-auth.ts`: perubahan hanya pada label tab, pilihan awal `preferences` dan daftar view UI yang diizinkan; handler identitas, penyimpanan, backup dan autentikasi tidak diganti.
- `public/settings-center.js`: memindahkan tombol privasi/tema/bantuan asli beserta listener-nya, mengatur presentasi kartu tema, serta menyimpan konteks URL pengaturan. Tidak membuat permintaan API atau penyimpanan keuangan baru.
- `public/settings-center.css`: tata letak responsif dengan kategori horizontal di HP dan sidebar di desktop. Pratinjau tema berupa HTML/SVG dekoratif, tanpa data akun atau harga pasar.
- `lib/i18n/index.ts`: menyisipkan pemilih bahasa langsung pada slot preferensi. Bar bahasa publik/login tetap di atas. Settings assets hanya dimuat untuk shell dashboard yang memiliki slot tersebut.
- `public/language.js`: mempertahankan `settings=1` ketika mengganti bahasa; terjemahan tetap menggunakan kamus lokal di `public/locales/en.json`.

## Aturan pemeliharaan

Pertahankan ketiga tombol `[data-theme-option]` asli (`system`, `light`, `dark`), ID `balanceVisibilityButton`, handler tombol bantuan, form `cloudPasswordForm`, `devImport`, dan `profileForm`. Jangan membuat state/penyimpanan tema kedua. `theme.js` tetap memiliki pilihan tema dan preferensi `sidaps_appearance_v1`; Settings hanya menyajikan kontrol yang sama.

Nama dan email profil menggunakan `translate=no`. Data anggota lain tidak dibaca oleh halaman ini. Tidak menambahkan kredit AI, pembayaran, tema berbayar, biometrik, status enkripsi, pilihan mata uang baru atau penghapusan akun yang belum tersedia. IDR ditampilkan sebagai informasi, bukan dropdown konversi mata uang.

## Verifikasi

29 tes offline, verifikasi aset/sintaks, dan build diperiksa. TypeScript aplikasi 0 error; folder studio-ui lokal yang terpisah tetap dikecualikan seperti pada laporan sebelumnya. Browser demo memeriksa lebar 320/390/768/1440, tema terang/gelap/sistem, perubahan preferensi sistem, persistensi tema setelah reload, privasi saldo dan shortcut-nya, pergantian bahasa yang tetap di Pengaturan, pembukaan editor profil serta navigasi keamanan dan backup. Tidak ada submit sandi, impor backup, perubahan akun nyata atau transaksi nyata saat QA.

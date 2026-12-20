# Dua bahasa dan SEO internasional

## Struktur dan penggunaan

- Indonesia: `/`, `/tentang-sidaps`, `/blog/cara-mencatat-portofolio-investasi`.
- Inggris: `/en`, `/en/about`, `/en/blog/how-to-track-investment-portfolio`.
- Pemilih ID / EN ada pada halaman publik, login, demo, dan shell akun. Halaman akun memakai `?lang=en` atau `?lang=id`; pilihan eksplisit disimpan di cookie `sidaps_language` (hanya preferensi bahasa, bukan autentikasi). Beranda publik tetap deterministik dari URL, tidak dialihkan berdasarkan negara/IP atau bahasa browser.
- Tombol login/demo berbahasa Inggris membawa `lang=en`. Parameter reset, hash, dan query lain dipertahankan saat memilih bahasa. Tidak ada data transaksi atau token reset yang dikirim ke layanan penerjemah.
- Nilai rupiah, ticker, nama perusahaan, nama pengguna, email, isi catatan pribadi, jadwal WIB, dan format data tersimpan tetap dipertahankan. Bahasa tidak menambahkan bursa asing atau konversi mata uang.

## Peta kode

- `lib/i18n/index.ts`: dekorator HTML terpusat untuk translate statis, tautan, canonical, hreflang dan JSON-LD. Blok script/style/textarea dipertahankan utuh. Nilai option asli dibuat eksplisit sebelum label diterjemahkan.
- `lib/i18n/public-content.ts`: title, description serta isi About/artikel Inggris; tersedia pada respons HTML tanpa JavaScript.
- `public/locales/en.json`: kamus UI lokal. Cari frasa tertentu; tidak perlu membaca seluruh kamus untuk tugas lain.
- `public/i18n-core.mjs`: penerjemah murni yang dipakai server dan browser. Pola dinamis dibatasi ke pesan UI yang dikenali, bukan perubahan bebas pada data pengguna.
- `public/language.js`: tautan pilihan bahasa, label DOM dinamis, placeholder dan pesan dialog bawaan. MutationObserver dijadwalkan per kelompok; tidak polling, tidak menambah library eksternal, tidak menyentuh input.value. Navigasi bahasa sendiri dikecualikan dari penulisan ulang URL.
- `public/language.css`: kontrol bahasa responsif menggunakan tema yang ada.
- `app/en/**/route.ts`: tiga halaman publik Inggris tanpa akses akun/database.
- `app/route.ts`: memilih bahasa presentasi login/demo/dashboard setelah routing yang sudah ada. Tidak mengubah mekanisme autentikasi, penyimpanan atau rumus.
- `scripts/tests/test-i18n.mjs`: regresi URL/metadata/schema dan perlindungan skrip, nilai option, data serta hook DOM.

## SEO dan batas hasil

Setiap pasangan halaman publik memiliki canonical sendiri dan hreflang timbal balik `id`, `en`, `x-default` (Inggris untuk bahasa lain). Sitemap memuat keenam URL publik. Halaman login/reset/demo/akun tetap tidak untuk indeks. Identitas merek serta entity ID website/aplikasi tetap konsisten; tidak membuat entitas perusahaan di negara lain, rating atau akun sosial palsu.

Versi Inggris ditujukan kepada pembaca berbahasa Inggris tanpa mengklaim instrumen luar negeri. Tidak ada kode wilayah Google untuk mengunci peringkat seluruh Asia. Hreflang membantu pemilihan versi bahasa, bukan jaminan peringkat. Lokasi, bahasa dan maksud pencarian dapat menghasilkan urutan berbeda, khususnya karena nama Sidaps juga digunakan organisasi lain.

Referensi Google: [situs multibahasa/multiregional](https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites), [versi lokal/hreflang](https://developers.google.com/search/docs/specialty/international/localized-versions).

## Validasi

29 tes offline dan verifikasi aset/sintaks lulus. TypeScript aplikasi lulus (0 error). Pemeriksaan penuh workspace juga mencakup 10 file pada folder `studio-ui/` yang diabaikan Git dan mempunyai dependensi/tipe proyek terpisah yang belum lengkap; folder itu tidak diubah atau dimasukkan commit. Build aplikasi diuji terpisah. Pemeriksaan browser dan HTTP dicatat setelah penyelesaian; OAuth akun nyata dan pengiriman email tidak diuji pada tugas penerjemahan ini.

Browser Chrome terpisah: halaman Inggris diuji pada lebar 320/390/768/1440px, demo pada 390/1280px, login/About/artikel pada 390px dan beranda Indonesia pada 390px. Tidak ditemukan overflow horizontal atau exception JavaScript. Pergantian ID → EN → ID diuji; penambahan BBCA dan pembelian 100 lembar senilai Rp500.000 berhasil pada mode demo, termasuk mempertahankan teks catatan pengguna. Tidak ada pembelian/penjualan di akun nyata. Sumber kripto eksternal sempat menolak permintaan lokal (403, diteruskan API sebagai 502); penerjemahan tidak mengubah penyedia harga atau mekanisme kegagalannya. Pemeriksaan itu tidak boleh dilaporkan sebagai keberhasilan seluruh API harga.

Jika kamus atau penerjemah browser diperbarui setelah rilis, naikkan versi query aset di `lib/i18n/index.ts` dan `public/language.js` untuk menghindari kamus lama dari cache.

## Rilis produksi yang diverifikasi

- Source fitur: commit GitHub `83cb25f` (main).
- Worker produksi: `sidaps-portfolio`, Cloudflare. Versi baru `2c18ad78-4b45-41c6-8b66-0639e985d20d` diaktifkan pada 100% trafik melalui `wrangler versions upload` lalu `wrangler versions deploy`. Versi sebelumnya `dbceeb5d-d000-46b6-a7be-c9f21705577c` tetap tersedia sebagai riwayat.
- Binding D1 DB, ASSETS, dan nama kedua secret runtime dibandingkan sebelum/sesudah rilis dan tetap sama. Tidak ada migrasi, query penulisan data akun, perubahan DNS, trigger/rute domain, konfigurasi Firebase, atau deployment branch pengaman Sites.
- HTTP produksi: keenam URL publik, robots/sitemap dan aset bahasa 200; canonical/hreflang sesuai pasangan bahasa; login/demo noindex; `/api/state` tanpa akun 401; alias Workers mengarah 301 ke domain utama.
- Matriks browser diulang terhadap `https://sidaps.online`, termasuk perpindahan bahasa dan pembelian contoh BBCA. Seluruh pemeriksaan berhasil tanpa exception JavaScript/overflow horizontal. Pencatatan dilakukan hanya pada demo.
- Push GitHub bukan bukti rilis domain. Periksa status Worker dan HTTP domain sesudahnya. Dua integrasi Vercel juga melaporkan status gagal pada commit fitur; jangan menyebut seluruh pemeriksaan layanan eksternal lulus. Rilis produksi Cloudflare berhasil diverifikasi secara terpisah; konfigurasi Vercel tidak diubah pada tugas ini.

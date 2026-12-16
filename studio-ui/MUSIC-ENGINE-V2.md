# SIDAPS Music Engine V2

## Jalur produksi

Buka halaman Buat Musik melalui launcher Studio PC pada port 3231. Mode Cepat membuat instrumental dari deskripsi. Mode Custom menerima lirik asli, bahasa, genre, arah musik, tipe vokal, durasi, dan satu atau dua variasi. Mode Profesional menambahkan BPM, tangga nada, ketukan target, dan pilihan perencana. Prompt gaya, antara lain instrumen dan teknik vokal, adalah arahan generatif. Bahasa Minang memakai arahan Minangkabau dan transkripsi otomatis, sehingga hasilnya masih eksperimental.

Render vokal memilih perencana 5 Hz jika tersedia. ACE-Step merender vokal, melodi, ritme, dan instrumen sebagai satu campuran. V2 mempertahankan iringan itu dan menghapus penambahan MIDI otomatis di atas campuran. FFmpeg memeriksa sinyal, menyesuaikan gain berdasarkan LUFS dan headroom, lalu menyimpan WAV 24 bit dan MP3. Transkripsi mencocokkan kata dengan lirik asli. Pemeriksaan audio menghasilkan bentuk gelombang, durasi hasil dekode, puncak, dan RMS bagian akhir. Pitch, harmoni, karakter, ketepatan gaya, penutup musikal, dan naturalitas masih memerlukan uji dengar.

Proyek tersimpan otomatis di runtime_data/music-maker/<Project ID>. File proyek ditulis atomik. Arsip hasil lama tetap dibaca dari result.json. Riwayat dapat memuat ulang pengaturan proyek asal dan menghasilkan variasi baru dengan parentId. Browser menyimpan favorit. Antrean lokal memproses satu render pada satu waktu dengan maksimal dua pekerjaan menunggu. Jika Studio berhenti, pekerjaan terputus muncul sebagai gagal dan versi yang sudah lengkap tetap dapat diputar. Luncurkan satu instance PC untuk direktori data ini.

## Syarat sebelum video dan publikasi

Versi siap dievaluasi setelah render. Pemilik mendengarkan audio, mencentang konfirmasi, dan memilih satu versi. API audio untuk impor Music Video memeriksa pilihan tersebut. Thumbnail dan Shorts tersedia dalam alur Music Video yang sudah ada. V2 tidak mengunggah konten ke YouTube. Situs publik melayani audisi dan membuka launcher yang sedang berjalan di PC. Proyek, audio hasil pengguna, dan mesin ACE-Step tetap di loopback.

F01 dan M01 adalah arahan tipe suara, belum punya penguncian identitas suara. Duet, lirik AI, harmoni terpisah, pengaturan cengkok presisi, progresi chord yang terkunci, revisi per bagian, melanjutkan lagu, serta pembatalan render aktif belum tersedia pada jalur produksi. Pengaturan mixing per stem juga belum tersedia. Model tidak menghasilkan stem vokal dan instrumen yang terverifikasi terpisah.

## Audit dan hasil

Komputer uji memakai RTX 3050 dengan 6.144 MiB VRAM menurut nvidia-smi. Versi terpasang memakai acestep.cpp 973517b, Turbo Q4_K_M, VAE, encoder teks Qwen3, serta perencana 5 Hz 0,6B. Bobot lokal menyertakan file lisensi MIT. Tidak ada biaya API untuk render di PC ini. Rendering memakai Vulkan dengan fallback CPU. Model resmi 4B XL memerlukan sekitar 9 GB untuk bobot BF16 berdasarkan dokumentasi proyek, sehingga belum dicoba di GPU ini. Model resmi juga mendokumentasikan repaint dan cover, tetapi runtime dan model produksi SIDAPS baru diuji untuk sintesis dari teks. Migrasi ke runtime resmi memerlukan uji memori, latensi, dan integrasi per fitur. Penggunaan GPU sewaan menambah biaya sesuai penyedia. Tidak ada layanan eksternal yang dihubungkan dalam perubahan ini.

| Karya uji | Profil | Pencocokan lirik |
| --- | --- | --- |
| Rumah Masih Terang · Pop Indonesia · F01 | Langsung, 50 dtk | 3/38 |
| Rumah Masih Terang · Pop Indonesia · F01 | Perencana, 50 dtk | 25/38 |
| Rumah Masih Terang · Pop Indonesia · F01 | Perencana, 90 dtk | 37/38 |
| Pulang ka Ranah · Pop Minang · M01 | Langsung / perencana, 50 dtk | 3/46 dan 6/46 |
| Sampan Pulang · Melayu · F01 | Langsung / perencana, 50 dtk | 6/39 dan 16/39 |
| Kabut Pagi · instrumental | Langsung, 50 dtk | Tidak berlaku |
| Duet pilot · Pop Indonesia | Perencana, 64 dtk | File berhasil dirender. Pemisahan identitas F01 dan M01 belum terverifikasi. |

Pada lagu Pop Indonesia, variasi memakai seed yang berbeda. Varian perencana juga memakai F major eksplisit. Hasil ini membandingkan alur produksi nyata, tanpa mengisolasi dampak tiap parameter. Master lama Terang Dalam Hati mencocokkan 0/15 kata dari lirik berbeda, sehingga hanya dicatat sebagai kondisi awal. Angka transkripsi tidak membuktikan kualitas artistik atau kesiapan komersial. Semua hasil perlu persetujuan manusia.

Referensi: [Panduan ACE-Step](https://github.com/ACE-Music/ACE-Step-1.5/blob/main/docs/en/Tutorial.md), [model dan kebutuhan VRAM](https://github.com/ACE-Music/ACE-Step-1.5), [Suno Simple](https://help.suno.com/en/articles/3726657), [Suno Custom](https://help.suno.com/en/articles/3726721), dan [Suno Replace Section](https://help.suno.com/en/articles/3271873).

Uji PC memproses dua variasi berbeda untuk Pagi di Dermaga dan satu revisi terkait yang menunggu gilirannya. Uji browser memutar proyek nyata dan menolak pengiriman ke Music Video sebelum persetujuan. Empat pasang MP3/WAV awal lulus dekode penuh. Build Studio dan 126 regresi lulus. Mesin belum menilai kelayakan publikasi YouTube.
## Cadangan source

File halaman publik dan CSS/JS berada di studio-ui. File di pc/local dan pc/music/src/components diterapkan pada proyek Studio PC yang sudah ada. File audio, model, runtime_data, kredensial, dan direktori build tidak disertakan. Studio menggunakan domain dan Worker yang sama. Arsip source sebelum pembaruan tersedia di folder kerja lokal sidaps-v8-engine-v2-backup.

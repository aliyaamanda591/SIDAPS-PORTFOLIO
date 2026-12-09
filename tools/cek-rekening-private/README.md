# API daftar penerima privat SIDAPS

Simpan penerima dari demo privat dalam sesi pemilik. BCA, BRI, BNI, Mandiri dan DANA dapat dicari. Nomor lengkap dipakai untuk membentuk pencocokan HMAC dan empat digit terakhir, lalu tidak disimpan. Nama yang ditemukan berasal dari daftar pemilik.

Untuk memakai API dari website lain, jalankan panggilan dari server website itu. Simpan kredensial `OAI-Sites-Authorization` untuk akses Site privat dan kunci pencarian dari menu **Akses API dari website lain** sebagai secret server.

```sh
curl -X POST 'https://sidaps-demo-cek-rekening.dennyasnawi-8670.chatgpt.site/api/recipients/lookup' \
  -H "OAI-Sites-Authorization: Bearer $SIDAPS_SITES_TOKEN" \
  -H "X-Sidaps-Recipient-Key: $SIDAPS_RECIPIENT_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"provider":"bca","number":"0001239001"}'
```

- `200` mengembalikan `status: "listed"`, `name`, `provider` dan `lastFour`.
- `404` dengan `status: "not_listed"` berarti nomor belum ada di daftar pemilik. Status ini tidak menilai validitas rekening pada bank atau DANA.
- `400` berarti format input atau penyedia salah. Kode penyedia yang didukung adalah `bca`, `bri`, `bni`, `mandiri` dan `dana`.
- `401` berarti akses belum tersedia atau kunci salah. Respons dilarang disimpan dalam cache.

Demo privat memakai binding D1 `RECIPIENTS_DB` dan secret `RECIPIENT_LOOKUP_KEY`. Pertahankan nilai secret pencocokan agar data yang sudah tersimpan tetap dapat ditemukan. Jangan menjalankan build Worker ini dari checkout produksi SIDAPS. Build untuk Site demo dilakukan terpisah.

```sh
node --test tools/cek-rekening-private/recipient-directory.test.mjs
```

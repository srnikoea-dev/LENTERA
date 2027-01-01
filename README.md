# Perpustakaan Digital SMP

1. Unggah semua isi folder ini ke repository GitHub (termasuk `.github/workflows/build.yml`).
2. Buka tab Actions, tunggu "Build APK" selesai.
3. Unduh artifact `perpustakaan-apk`, ekstrak, pasang `app-debug.apk`.

Nama sekolah: ubah `NAMA_SEKOLAH` di `www/app.js`.
Sumber buku: SIBI (publik, tidak terdokumentasi resmi) dan Project Gutenberg lewat Gutendex.

## Menambah buku sekolah
Isi `www/koleksi.json` seperti ini (link harus langsung ke file PDF; `image` boleh dikosongkan):

```json
[
  { "title": "Judul buku", "writer": "Penulis", "url": "https://.../buku.pdf", "image": "https://.../sampul.jpg" }
]
```

# LENTERA - Perpustakaan Digital SMPN 6 Sungai Keruh

1. Unggah semua isi folder ini ke repository GitHub (termasuk `.github/workflows/build.yml`).
2. Buka tab Actions, tunggu "Build APK" selesai.
3. Unduh artifact `lentera-apk`, ekstrak, pasang `app-debug.apk`.

Sumber buku: SIBI (publik, tidak terdokumentasi resmi) dan Project Gutenberg lewat Gutendex.

## Menambah buku sekolah
Isi `www/koleksi.json` seperti ini (link harus langsung ke file PDF; `image` boleh dikosongkan):

```json
[
  { "title": "Judul buku", "writer": "Penulis", "url": "https://.../buku.pdf", "image": "https://.../sampul.jpg" }
]
```

Pengumuman: ubah `www/pengumuman.json`. Buku sekolah di `koleksi.json` boleh diberi "category" (Agama Islam, Karya Siswa, dll), "class" (7/8/9), "year", "desc".

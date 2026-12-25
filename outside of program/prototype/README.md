# Prototipe ATLAS 3SIXTY

Prototipe fungsional tampilan baru ATLAS 3SIXTY untuk review bersama klien. Semua layar berjalan sungguhan:
scene baru dari foto 360° sendiri, tag, temuan, tautan scene, simulasi prosedur, laporan PDF, pengguna, dan
pengaturan. Datanya tersimpan di browser (IndexedDB), bukan di `database/database.db`.

Bedanya dengan aplikasi PHP: setiap pemanggilan controller (`getScenes.php`, `tagController.php`, dan
seterusnya) dijawab oleh "server palsu" di `js/fake-server/` yang meniru kontrak PHP-nya. Perbedaan yang
perlu diperhatikan saat porting ada di [PORTING.md](PORTING.md).

## Menjalankan

Butuh PHP (hanya sebagai server berkas statis) dan Chrome atau Edge terbaru. Layar minimal 1280 px.

- Klik dua kali `jalankan.bat`. Browser terbuka ke `http://127.0.0.1:8000/<folder prototipe>/index.html`.
- Atau dari root repo: `php -S 127.0.0.1:8000 -t .` lalu buka `http://127.0.0.1:8000/.prototype/index.html`
  (sesuaikan nama folder bila diganti).

Server dijalankan dari root repo karena prototipe memakai pustaka di `../lib/` (Pannellum, jsPDF,
html2canvas). Membuka `index.html` langsung lewat `file://` tidak bisa memuat panorama; halaman akan
menampilkan pesan untuk menjalankan `jalankan.bat`.

## Akun contoh

| Akun | Kata sandi | Peran | Status |
| --- | --- | --- | --- |
| `admin` | `Admin-Atlas-2026` | Admin | Aktif |
| `insp.statik01`, `insp.rotating02`, `hse.lapangan`, `maint.area2` | `Kontributor-2026` | Kontributor | Aktif |
| `opr.cdu03`, `opr.nht05` | `Pengunjung-2026` | Pengunjung | Aktif |
| `opr.utl02`, `magang.tk01`, `kontraktor.scf` | `Pengunjung-2026` | Pengunjung | Menunggu persetujuan |
| `tamu.vendor` | `Pengunjung-2026` | Pengunjung | Ditolak |

Halaman masuk juga punya tombol akun contoh, jadi kata sandi tidak perlu diketik saat demo.

## Data contoh

- 12 scene memakai 4 panorama grid kalibrasi (`assets/panos/`), lengkap dengan tag, tautan, 16 temuan,
  3 skenario prosedur beserta riwayat run, template laporan, dan pengguna.
- Semua nama orang, alamat email (`@contoh.local`), dan nilai PI adalah contoh. Nilai PI dibuat secara
  simulasi; email tidak benar-benar dikirim dan masuk ke tab Laporan → Kotak keluar (simulasi).
- Perubahan tetap ada setelah halaman dimuat ulang. Untuk kembali ke awal, masuk sebagai admin lalu klik
  **Kembalikan ke data contoh** di bar atas.
- Peta (minimap Viewer, pemilih koordinat di Scene, pembanding EXIF) memakai tile OpenStreetMap, jadi peta
  dasar butuh internet. Tanpa internet, peta menampilkan catatan dan titik scene tetap terlihat.
- Satu titik PI contoh (`UTL.PI3102.PV` di UTL-01) sengaja disimulasikan berhenti update supaya penanda
  nilai basi bisa diperlihatkan.
- Foto 360° klien yang besar diperkecil otomatis ke ukuran tekstur maksimum kartu grafis laptop sebelum
  disimpan. Penyimpanan browser terbatas; bila penuh, simpan gagal dengan pesan yang jelas.

## Menjalankan uji

Butuh Node 24 dan Chrome atau Edge terpasang. Dari root repo:

```
node --test .prototype/tests/unit/*.test.mjs
node --test --test-concurrency=1 .prototype/tests/e2e/*.test.mjs
```

Uji e2e menyalakan `php -S` sendiri di port 8793 dan mengendalikan Chrome tanpa jendela. Peta di uji memakai
tile lokal (`tests/fixtures/tile.png`), jadi uji tidak butuh internet.
`full-flow.test.mjs` menjalankan alur demo dari awal sampai akhir; `every-button.test.mjs` mengaktifkan
setiap kontrol yang terlihat di setiap layar dan gagal bila ada yang tidak berbuat apa-apa.

Screenshot satu atau beberapa rute: `node .prototype/tests/lib/shot.mjs <folder> admin ringkasan,laporan`.

## Kredit

- Foto halaman masuk: "Refinery Tanks 2" oleh Carl Young, CC BY-SA 4.0, via Wikimedia Commons
  (`assets/photos/credits.json`).
- Huruf IBM Plex Sans dan IBM Plex Mono, SIL Open Font License 1.1 (`assets/fonts/OFL.txt`).
- Panorama grid kalibrasi berasal dari repo ini (sebelumnya di `uploads/panos/`).

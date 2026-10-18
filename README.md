# ATLAS 3SIXTY

Aplikasi pemantauan visual 360° untuk **Pertamina HSC RU Balikpapan**. Setiap *scene*
(panorama) dipetakan ke posisi geografis, diberi penanda (tag) dan catatan lapangan
(observation), lalu bisa ditautkan ke data realtime PI Historian, prosedur simulasi
operator, dan laporan otomatis.

Akses masuk dilindungi login dengan tiga peran (admin / contributor / visitor) dan
status akun (pending / approved / rejected).

---

## Tech stack

| Lapisan | Teknologi |
| --- | --- |
| Backend | PHP 8.2, endpoint per fitur berbentuk controller JSON (tanpa framework) |
| Database | SQLite lewat PDO (`database/database.db`), foreign key diaktifkan |
| Frontend | Vanilla JS (tanpa build step), dimuat sebagai script biasa |
| Panorama | Pannellum (lokal di `lib/`) |
| Peta | Leaflet (lokal di `lib/`) + tile OpenStreetMap |
| Data industri | PI Web API lewat curl (`piController.php`) |

Tidak ada Composer maupun `npm install`. Menjalankan = nyalakan server PHP.

---

## Modul

| Halaman | Isi |
| --- | --- |
| **Viewer** | Panorama 360°, penanda tag, minimap + sektor FOV, pencarian tag realtime, popup detail observation, media foto/video dengan lightbox |
| **Config** | CRUD scene: unggah panorama, latitude/longitude, tanggal, default pitch/yaw, pembacaan EXIF dari file gambar |
| **Nav Links** | Manajemen panah penghubung antar scene: label, posisi pin, orientasi kedatangan, filter per scene, simpan massal |
| **Tag Editor** | CRUD tag peralatan (label, posisi, tautan datasheet) + pengaturan PI Historian |
| **Observations** | Catatan lapangan per titik: status, temuan, riwayat perubahan status, lampiran media |
| **Data Manager** | Tiga tab (Nav Links / Tag / Observations) berbagi satu panel: mode seleksi, staging perubahan, Save All, Discard, ekspor CSV |
| **Reports** | Snippet, template, widget, pembuatan PDF, unggah dokumen, riwayat laporan, pengiriman email |
| **Procedures** | Simulator prosedur operator: skenario, langkah, evaluasi urutan, penyimpanan hasil run |
| **Dashboard** | KPI (scene, tag, dokumen, user aktif + ringkasan Pending), rata-rata skor simulasi, tren hasil simulasi |
| **Users** | Khusus admin: daftar akun, tambah akun, ubah role/status, reset password, hapus akun |

---

## Struktur folder

```
rebuildFromZero/
├── index.php                 front controller: pilih halaman lewat ?page=
├── auth.php                  login, register, logout, session_check
├── sessionBootstrap.php      sesi + CSRF + security header + sinkron role/status
├── databaseConnection.php    koneksi SQLite + pembuatan skema
├── router.php                penjaga path untuk server bawaan PHP
├── .htaccess                 padanan router.php untuk Apache
├── *Controller.php           endpoint JSON per modul (config, observation, tag, pi,
│                             navLink, report, procedures, dashboard)
├── getAccounts.php           daftar akun (admin only)
├── userManagement.php        aksi tulis akun (admin only)
├── deleteScene.php           hapus scene
├── partials/                 potongan HTML tiap halaman + navbar + head
├── js/frontend/              logika browser per modul (utils.js dimuat lebih dulu)
├── css/                      style.css (design token) + responsive.css (paling akhir)
├── lib/                      Pannellum dan Leaflet lokal
├── database/                 database.db (jangan diakses lewat HTTP)
└── uploads/                  panos/ dan observations/
```

---

## Menjalankan

### Development (server bawaan PHP)

`router.php` **wajib** disertakan, kalau tidak maka `database/` dan file `.md`
terbuka lewat HTTP:

```bash
cd rebuildFromZero
php -S localhost:8000 router.php
```

Buka `http://localhost:8000/`.

### Akses dari perangkat lain di jaringan lokal

```bash
php -S 0.0.0.0:8000 router.php
```

Lalu buka `http://<IP-mesin>:8000/` dari perangkat lain, dan izinkan port di firewall
(PowerShell sebagai admin):

```powershell
New-NetFirewallRule -DisplayName "ATLAS 3SIXTY LAN" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8000 -Profile Private
```

Catatan: server bawaan PHP hanya memproses satu permintaan pada satu waktu di Windows.
Cukup untuk uji internal, bukan untuk pemakaian bersamaan.

### Production / pemakaian bersama (Apache)

Arahkan `DocumentRoot` ke folder ini dan pastikan `AllowOverride FileInfo` aktif agar
`.htaccess` berlaku. Untuk PHP built-in server, peran `.htaccess` digantikan `router.php`.

### Variabel lingkungan (opsional)

| Nama | Fungsi |
| --- | --- |
| `ATLAS_DB_PATH` | Pindahkan `database.db` ke luar web root, mis. `F:/atlas-data/database.db` |
| `ATLAS_PI_PASSWORD` | Password PI Historian diambil dari environment, bukan dari tabel `settings` |

Skema dan tabel dibuat otomatis saat koneksi pertama, jadi folder kosong pun langsung jalan.

---

## Keamanan

Diterapkan terpusat di `sessionBootstrap.php` yang di-include semua endpoint:

- **CSRF**: token per sesi, wajib untuk semua request selain GET/HEAD/OPTIONS.
  `js/frontend/utils.js` membungkus `fetch` sehingga header `X-CSRF-Token` terkirim
  otomatis; form native (login/register) memakai field `csrf` tersembunyi, dan logout
  menuntut `?csrf=` sehingga tidak bisa dipicu situs lain.
- **Cookie sesi**: `HttpOnly`, `SameSite=Lax`, `Secure` otomatis saat HTTPS.
- **Security header**: `X-Content-Type-Options`, `X-Frame-Options: DENY`,
  `Referrer-Policy`, `Content-Security-Policy: frame-ancestors 'none'`.
- **Hak akses selalu dari database**: role dan status disegarkan tiap request, sehingga
  akun yang ditolak atau dihapus langsung kehilangan akses tanpa perlu logout.
- **Anti brute-force login**: 5 kegagalan per username+IP atau 20 per IP mengunci 15 menit
  (tabel `login_attempts`).
- **Kebijakan password**: minimal 10 karakter, tidak boleh sama dengan username,
  tidak boleh terlalu seragam; username unik tanpa peduli huruf besar/kecil.
- **Validasi unggahan**: panorama harus JPEG/PNG asli (diperiksa dengan `getimagesize`)
  dan maksimal 50 MB; dokumen Reports hanya PDF/CSV/XLSX/TXT/DOCX, `.html` ditolak.
- **Path aman**: URL datasheet/tag hanya `http(s)` atau path relatif (`atlasSafeUrl()`
  di JS, `tagSafeUrl()` di PHP); penghapusan lampiran observation memakai `realpath`
  supaya tidak bisa keluar dari folder tujuan.
- **Tanpa JavaScript inline** pada paginasi daftar akun (celah XSS), dan iframe pratinjau
  Reports memakai `sandbox`.
- **Pesan error** tidak membocorkan detail internal; penyebab asli dicatat ke `error_log`.

### Matriks hak akses

| Aksi | visitor | contributor | admin |
| --- | --- | --- | --- |
| Melihat scene, tag, observation, dashboard | ✔ (approved) | ✔ | ✔ |
| Menyimpan scene / tag / observation / nav link | ✘ | ✔ | ✔ |
| Reports: membuat dan mengirim email | ✘ | ✔ | ✔ |
| Hasil simulasi Procedures | ✔ milik sendiri | ✔ | ✔ |
| Halaman Users (daftar, tambah, reset, hapus) | ✘ | ✘ | ✔ |

---

## Konvensi antarmuka

- Semua umpan balik memakai `atlasToast` (kanan-atas, aksen warna per tipe; success dan
  info hilang sendiri, error dan warning menetap dengan tombol tutup), `atlasConfirm`
  untuk aksi destruktif, dan `atlasPrompt` untuk input nilai.
- Aturan simpan seragam: tidak ada perubahan → "Tidak ada perubahan untuk disimpan";
  berhasil → "{Entitas} berhasil diperbarui / ditambahkan / dihapus" dari backend.
- Seluruh aturan tampilan perangkat ada di `css/responsive.css` yang dimuat paling akhir;
  tabel berubah menjadi kartu pada layar sempit lewat atribut `data-label`.

---

## Riwayat versi

`x.0.0` perubahan signifikan atau fitur baru tersendiri · `0.x.0` penambahan kemampuan ·
`0.0.x` perbaikan bug, UI, dan perubahan kecil.

version 1.0.0

version 2.0.0 
- menambahkan isi halaman config

version 2.1.0 
- menambahkan controller untuk form upload pano

version 2.2.1 
- menambahkan fitur edit data pano dan css

version 2.3.1 
- membenarkan bugs di edit user

version 3.0.0 
- menambahkan prototype viewer pannellum

version 3.1.0 
- membetulkan form config, input latitude dan longitude sebelumnya tidak masuk ke database dan sekarang sudah
- memisahkan file agar kodingan lebih rapi
- membetulkan bug dimana peta leaflet tidak terender

version 3.2.0
- menambahkan opsi pilih scene di halaman viewer
- membetulkan bug dimana pannellum viewer gagal menunjukkan gambar dan harus di fullscreen dulu baru muncul

version 3.2.1
- membetulkan bug "page config ketika edit scene, scene yang terpilih kembali ke yang paling atas. seharusnya simpan scene lalu menetap di scene tersebut"

version 3.2.2
- membetulkan bug "ketika edit data scene dan sudah disimpan, data di viewer belum berubah dan harus di refresh dulu"

version 3.3.0
- menambahkan fitur mengatur default pitch dan yaw lewat viewer

version 4.0.0
- menambahkan fitur add nav links

version 4.1.0
- membetulkan UI nav link dan form nav link

version 5.0.0
- menambahkan observations

version 5.0.1
- menata UI tag observation di viewer 360

version 6.0.0
- menambahkan tabel untuk management Tag, Nav links, dan observations 
- menambahkan form untuk mengisi PI Historian (Belum di test)
- menambahkan Auto Log-out untuk user yang idle

version 7.0.0
- menambahkan halaman Dashboard
- menambahkan halaman Observations
- menambahkan halaman Procedures

version 7.0.1
- membetulkan bug dimana setelah login yang muncul halaman kosong dan bukan dashboard

version 8.0.0
- menambahkan halaman khusus manajemen Nav Links: tab sendiri di navbar, toolbar filter per scene, daftar kartu nav link, form inline untuk pin posisi panah dan orientasi kedatangan, serta simpan massal lewat CSV
- menambahkan endpoint bulk_update nav links dan pengambilan semua nav links sekaligus (sebelumnya harus per scene)

version 9.0.0
- menambahkan halaman Data Manager: satu panel gabungan untuk Tag, Nav Links, dan Observations dengan staging perubahan (baris ditandai saat dirty, lalu Save All / Discard / ekspor CSV)
- menggabungkan tiga halaman manajemen lama menjadi tiga tab yang berbagi satu panel Data Manager

version 9.1.0
- menambahkan dukungan multi-mount untuk Pengaturan PI Historian, sekarang bisa dibuka dari modal Tag Editor maupun dari sidebar Config

version 9.1.1
- menata halaman Config: section Nav Links / Tag / Observation dikeluarkan dari form scene, daftar scene pindah ke kiri dan kartu PI Historian ke sidebar kanan
- memindahkan kartu Pengaturan PI dari Data Manager ke sidebar scene di Config

version 9.1.2
- membetulkan posisi scroll form Config yang melompat ke atas setelah memakai tombol "Atur dari Viewer"

version 9.2.0
- menambahkan statistik user aktif dan KPI scene / tag / dokumen di Dashboard
- menghapus tiga chart Dashboard yang tidak dipakai

version 10.0.0
- menambahkan pembacaan EXIF (koordinat GPS dan tanggal foto) dari file panorama saat upload, lalu dipetakan ke latitude, longitude, dan tanggal scene

version 10.1.0
- menambahkan tombol "Gunakan koordinat & tanggal gambar" dan modal perbandingan nilai EXIF dengan data scene yang sedang diedit
- EXIF tidak lagi mengisi form secara otomatis

version 10.1.1
- membetulkan file panorama scene lama tidak muncul di input choose file sehingga tidak bisa dibaca EXIF-nya
- membuang field file "gaung" dari FormData saat menyimpan agar file panorama yang sudah ada tidak tertimpa

version 11.0.0
- menambahkan unggah media foto dan video pada Observation, lengkap dengan lightbox untuk menampilkannya di viewer

version 11.1.0
- menambahkan pencarian tag realtime di halaman Viewer: ketik label, hasil langsung muncul dan bisa dilompat ke posisinya

version 11.2.0
- menambahkan gambaran sektor FOV (field of view) pada minimap sesuai arah panorama

version 11.2.1
- membetulkan empat endpoint yang belum memiliki guard sesi/role (baca = approved, tulis = admin/contributor)
- membetulkan sel tabel Data Manager yang masih menampilkan input untuk visitor, sekarang read-only

version 12.0.0
- menyatukan design token (warna, radius, bayangan, ukuran target sentuh) dan membangun satu layer responsive di css/responsive.css untuk semua halaman, mencakup ponsel, tablet, laptop, desktop, dan layar lebar
- tabel berubah menjadi kartu pada layar sempit tanpa mengubah markup lama

version 13.0.0
- menambahkan sistem notifikasi universal: toast di kanan-atas dengan aksen warna per tipe (success dan info hilang sendiri, error dan warning menetap dengan tombol tutup) dan modal konfirmasi sebagai pengganti window.alert / window.confirm
- menambahkan aturan simpan universal: "Tidak ada perubahan untuk disimpan" saat data tidak diubah, dan pesan seragam "{Entitas} berhasil diperbarui / ditambahkan / dihapus" dari backend (aksi massal memakai "(N baris)")
- menghapus semua mekanisme pesan lama (pesan inline .formNote, #dmMsg, #userAlertContainer, .te-toast, .ps-toast, .dash-error) dari 16 file JS, 10 controller PHP, dan 4 partial
- membetulkan editor skenario Procedures yang error saat dibuka karena fungsi pengumpul form belum ada, dan kegagalan simpan skenario yang sebelumnya dilaporkan tanpa pesan

version 13.0.1
- membetulkan tombol "Reset Pass" di halaman Users yang tidak bereaksi: dialog input nilai memakai window.prompt yang bisa diblokir senyap oleh browser sehingga mengembalikan null tanpa pesan
- menambahkan modal input universal atlasPrompt (pengganti window.prompt) dan memakainya untuk reset password akun serta pengiriman email uji di Reports

version 13.1.0
- menutup akses HTTP langsung ke database, dokumen Reports, dotfile, dan file .md/.db lewat router.php (php -S) dan .htaccess (Apache); lokasi DB bisa dipindah ke luar web root lewat env ATLAS_DB_PATH
- menambahkan sessionBootstrap.php untuk semua endpoint: cookie sesi HttpOnly + SameSite, security header, token CSRF wajib untuk semua request yang mengubah data, dan role/status user disegarkan dari database setiap request (akun yang ditolak/dihapus langsung kehilangan akses)
- daftar akun (getAccounts.php) hanya untuk admin, paginasinya tidak lagi memakai JavaScript inline (celah XSS)
- menambahkan kebijakan password (min. 10 karakter, tidak sama dengan username), pembatasan percobaan login (5x gagal = kunci 15 menit), dan username unik
- memvalidasi link/datasheet tag (hanya http/https), path lampiran observation, dan isi file panorama; menolak upload dokumen .html di Reports; pengiriman email laporan hanya untuk admin/contributor; run simulasi user lain tidak bisa ditimpa
- pesan error database tidak lagi membocorkan detail internal; Pannellum memakai escapeHTML

version 13.1.1
- menguji seluruh fitur dengan tiga peran akun (admin, contributor, visitor) dan membenarkan semua bug yang ditemukan
- membetulkan tabrakan id field form tag antara modal Data Manager dan halaman Config (id duplikat di DOM): tiap field kini memakai id unik `dmTag*` dan pratinjau nilai PI terikat atribut sehingga berfungsi di kedua tempat
- navbar kini menggulung otomatis ke tab aktif saat tab melebihi lebar layar, dengan gradasi isyarat bahwa masih ada tab di kanan
- `router.php` menjawab 403 bila diakses langsung (sebelumnya fatal error "Cannot redeclare" dan membocorkan path absolut server)
- menyatukan zona waktu: backend menyimpan dan membalas waktu dalam UTC (`gmdate`), browser mengonversi ke waktu lokal lewat `atlasParseDate` / `atlasLocalDateTime`; Dashboard, halaman Users, dan History Reports tidak lagi menampilkan waktu campur zona
- ekspor CSV (Tag Editor dan Data Manager) dilindungi dari formula injection: sel yang diawali `= + - @` diberi prefix apostrof dan tanda kutip di-escape
- Reports lebih ketat: endpoint `log` hanya boleh ditulis admin/contributor, dan kolom Recipients pada history hanya terlihat oleh admin (peran lain menampilkan "—")
- memvalidasi isi file unggahan, bukan hanya ekstensinya: PDF harus berawalan `%PDF-`, DOCX/XLSX harus header ZIP, video observation diperiksa tanda mp4/webm — file palsu yang ekstensinya diubah ditolak
- hasil run simulasi Procedures tidak bisa disimpan menimpa akun lain (jumlah baris 0 → 403 dengan pesan jelas)
- menutup celah HTML di pesan error scene, layar login, dan daftar akun (escape/htmlspecialchars), plus waktu daftar akun dilokalkan di sisi browser

# Buku Panduan Pengguna ATLAS 3SIXTY

| Informasi | Keterangan |
| --- | --- |
| Nama aplikasi | ATLAS 3SIXTY |
| Versi aplikasi | 15.7.1 |
| Tanggal dokumen | 14 November 2026 |
| Untuk | Admin, Kontributor, dan Pengunjung ATLAS 3SIXTY |
| Isi | Panduan memakai seluruh fitur aplikasi langkah demi langkah |

---

## 1. Pengantar

### 1.1 Apa itu ATLAS 3SIXTY

ATLAS 3SIXTY adalah aplikasi web untuk melihat dan merawat lokasi Pertamina HSC RU Balikpapan
dari layar komputer. Lokasi difoto dengan kamera 360°, lalu foto tersebut dapat diputar dan
dijelajahi seperti sedang berdiri di tempat itu.

Di dalam foto tersebut, Anda dapat:

- menunjuk peralatan dan membaca keterangannya,
- melihat angka proses terbaru dari sistem pemantauan,
- mencatat temuan lapangan beserta foto dan videonya,
- berpindah dari satu area ke area lain,
- menyusun laporan, dan
- menjalankan simulasi prosedur untuk pelatihan.

Semua itu dilakukan dari satu aplikasi. Anda tidak perlu membuka banyak file atau bertanya
lewat pesan singkat untuk mengetahui kondisi terbaru.

### 1.2 Untuk siapa aplikasi ini

| Pengguna | Pekerjaan utama di ATLAS |
| --- | --- |
| **Pengunjung** | Melihat panorama, membaca temuan dan laporan, serta menjalankan simulasi. Tidak mengubah data. |
| **Kontributor** | Mencatat dan memperbarui data lapangan: temuan, tag, tautan, dan scene. Dapat mengirim laporan. |
| **Admin** | Mengelola semua hal di atas ditambah akun pengguna, pengaturan, template laporan, dan skenario simulasi. |

Satu orang hanya memegang satu peran. Peran ditentukan oleh admin.

### 1.3 Apa yang bisa Anda lakukan

| Kebutuhan | Fasilitas di ATLAS |
| --- | --- |
| Melihat kondisi suatu area tanpa datang ke lokasi | **Viewer 360°** |
| Mengetahui pekerjaan apa yang harus segera ditindak | **Ringkasan** |
| Mencatat kondisi yang perlu diperbaiki | **Temuan** |
| Mencari keterangan sebuah peralatan | **Tag peralatan** |
| Berpindah antararea di dalam panorama | **Tautan scene** |
| Membuat laporan kondisi | **Laporan** |
| Melatih dan menguji operator | **Prosedur** |
| Mengatur akun dan koneksi aplikasi | **Pengguna** dan **Pengaturan** (khusus admin) |

### 1.4 Cara membaca manual ini

- Nama tombol, menu, dan kolom isian ditulis **tebal**, persis seperti yang terlihat di layar.
- Langkah yang harus dilakukan ditulis bernomor dan diurutkan dari atas ke bawah.
- Kotak **Perlu diingat** berisi hal yang mudah terlewat.
- Tanda “—” pada tabel berarti fitur tersebut tidak tersedia untuk peran itu.
- Anda tidak perlu memahami istilah komputer. Istilah asing yang muncul di layar dijelaskan
  dengan bahasa sehari-hari di [Bagian 3](#3-mengenal-istilah-dalam-atlas).

---

## 2. Daftar Isi

1. [Pengantar](#1-pengantar)
2. [Daftar Isi](#2-daftar-isi)
3. [Mengenal Istilah dalam ATLAS](#3-mengenal-istilah-dalam-atlas)
   - [3.1 Empat istilah utama](#31-empat-istilah-utama)
   - [3.2 Istilah lain yang akan Anda temui](#32-istilah-lain-yang-akan-anda-temui)
4. [Yang Anda Butuhkan](#4-yang-anda-butuhkan)
   - [4.1 Perangkat dan browser](#41-perangkat-dan-browser)
   - [4.2 Akun dan koneksi](#42-akun-dan-koneksi)
   - [4.3 Batas ukuran file](#43-batas-ukuran-file)
5. [Akun dan Hak Akses](#5-akun-dan-hak-akses)
   - [5.1 Tiga peran pengguna](#51-tiga-peran-pengguna)
   - [5.2 Status akun](#52-status-akun)
   - [5.3 Siapa boleh melakukan apa](#53-siapa-boleh-melakukan-apa)
   - [5.4 Membuat akun](#54-membuat-akun)
   - [5.5 Masuk](#55-masuk)
   - [5.6 Keluar](#56-keluar)
   - [5.7 Lupa kata sandi](#57-lupa-kata-sandi)
   - [5.8 Kenapa saya tiba-tiba keluar](#58-kenapa-saya-tiba-tiba-keluar)
   - [5.9 Tidak bisa masuk](#59-tidak-bisa-masuk)
6. [Panduan Cepat](#6-panduan-cepat)
   - [6.1 Tiga puluh detik pertama](#61-tiga-puluh-detik-pertama)
   - [6.2 Untuk Pengunjung](#62-untuk-pengunjung)
   - [6.3 Untuk Kontributor](#63-untuk-kontributor)
   - [6.4 Untuk Admin](#64-untuk-admin)
   - [6.5 Mengenal layar dan menu](#65-mengenal-layar-dan-menu)
   - [6.6 Mencari apa pun dengan cepat](#66-mencari-apa-pun-dengan-cepat)
7. [Fitur](#7-fitur)
   - [7.1 Ringkasan](#71-ringkasan)
   - [7.2 Viewer 360°](#72-viewer-360)
   - [7.3 Temuan](#73-temuan)
   - [7.4 Tag peralatan](#74-tag-peralatan)
   - [7.5 Tautan scene](#75-tautan-scene)
   - [7.6 Scene](#76-scene)
   - [7.7 Laporan](#77-laporan)
   - [7.8 Prosedur](#78-prosedur)
   - [7.9 Pengguna (Admin)](#79-pengguna-admin)
   - [7.10 Pengaturan (Admin)](#710-pengaturan-admin)
8. [Alur Kerja Sehari-hari](#8-alur-kerja-sehari-hari)
   - [8.1 Menyiapkan data dari nol](#81-menyiapkan-data-dari-nol)
   - [8.2 Mencatat temuan saat di lapangan](#82-mencatat-temuan-saat-di-lapangan)
   - [8.3 Membuat dan mengirim laporan](#83-membuat-dan-mengirim-laporan)
   - [8.4 Membuat dan menjalankan simulasi](#84-membuat-dan-menjalankan-simulasi)
   - [8.5 Menghubungkan scene](#85-menghubungkan-scene)
   - [8.6 Mengganti foto panorama](#86-mengganti-foto-panorama)
   - [8.7 Mengelola pengguna](#87-mengelola-pengguna)
9. [Nilai Proses dan Email Laporan](#9-nilai-proses-dan-email-laporan)
   - [9.1 Melihat nilai proses](#91-melihat-nilai-proses)
   - [9.2 Mengirim laporan lewat email](#92-mengirim-laporan-lewat-email)
   - [9.3 Kalau nilai proses atau email bermasalah](#93-kalau-nilai-proses-atau-email-bermasalah)
10. [Penyimpanan, Batas, dan Keamanan](#10-penyimpanan-batas-dan-keamanan)
    - [10.1 Di mana data disimpan](#101-di-mana-data-disimpan)
    - [10.2 Batas ukuran file](#102-batas-ukuran-file)
    - [10.3 Menjaga akun dan data](#103-menjaga-akun-dan-data)
    - [10.4 Tautan laporan publik](#104-tautan-laporan-publik)
    - [10.5 Apa yang ikut terhapus](#105-apa-yang-ikut-terhapus)
    - [10.6 Cadangan data](#106-cadangan-data)
11. [Pertanyaan yang Sering Diajukan](#11-pertanyaan-yang-sering-diajukan)
12. [Jika Ada Masalah](#12-jika-ada-masalah)
    - [12.1 Masuk dan akun](#121-masuk-dan-akun)
    - [12.2 Halaman dan data](#122-halaman-dan-data)
    - [12.3 Unggah file](#123-unggah-file)
    - [12.4 Viewer dan panorama](#124-viewer-dan-panorama)
    - [12.5 Nilai proses](#125-nilai-proses)
    - [12.6 Email laporan](#126-email-laporan)
    - [12.7 Laporan dan PDF](#127-laporan-dan-pdf)
    - [12.8 Simulasi prosedur](#128-simulasi-prosedur)
    - [12.9 Langkah pertama saat ada masalah](#129-langkah-pertama-saat-ada-masalah)
13. [Hubungi Bantuan](#13-hubungi-bantuan)
    - [13.1 Kontak](#131-kontak)
    - [13.2 Tingkat urgensi](#132-tingkat-urgensi)
    - [13.3 Informasi yang perlu disiapkan](#133-informasi-yang-perlu-disiapkan)
    - [13.4 Contoh pesan bantuan](#134-contoh-pesan-bantuan)
    - [13.5 Kalau curiga akun dibobol](#135-kalau-curiga-akun-dibobol)
14. [Tentang Manual](#14-tentang-manual)

---

## 3. Mengenal Istilah dalam ATLAS

### 3.1 Empat istilah utama

Empat istilah berikut muncul di hampir setiap halaman. Pahami empat ini, dan sisa aplikasi akan
terasa mudah.

| Istilah | Arti sederhana | Analogi |
| --- | --- | --- |
| **Scene** | Satu foto panorama 360° dari satu titik lokasi, lengkap dengan nama, area, dan lokasinya di peta. | Satu “kamar” yang bisa Anda masuki dan lihat ke segala arah. |
| **Tag peralatan** | Label yang ditempel pada sebuah benda di dalam panorama, misalnya pompa atau valve. | Stiker nama pada barang di ruangan. |
| **Temuan** | Catatan kondisi yang perlu diperhatikan, misalnya kebocoran atau pagar rusak. | Catatan kuning “perlu diperbaiki” yang ditempel di tempat kejadian. |
| **Tautan scene** | Panah di dalam panorama yang membawa Anda ke scene lain. | Pintu atau lorong menuju ruangan berikutnya. |

Semua data lapangan berada di dalam scene. Artinya, tag, temuan, dan tautan selalu menempel pada
satu panorama tertentu.

### 3.2 Istilah lain yang akan Anda temui

| Istilah di layar | Artinya bagi Anda |
| --- | --- |
| **Panorama** | Foto 360° yang dapat diputar ke kiri, kanan, atas, dan bawah. |
| **Hotspot** | Bulatan atau ikon yang dapat diklik di dalam panorama. |
| **Viewer 360°** | Layar untuk memutar panorama dan membuka hotspot. |
| **Nilai proses** atau **PI** | Angka kondisi operasi yang dikirim sistem pemantauan, misalnya tekanan atau suhu. |
| **Basi** | Angka proses yang sudah lama tidak diperbarui, sehingga mungkin tidak lagi menggambarkan kondisi saat ini. |
| **Skenario** | Satu latihan prosedur yang berisi langkah-langkah dan aturan penilaian. |
| **Run** | Satu kali percobaan menjalankan simulasi, lengkap dengan skor dan status lulus. |
| **Peserta** | Pengguna yang boleh menjalankan skenario tertentu. |
| **Bagian laporan** | Potongan isi laporan, misalnya daftar temuan atau ringkasan tag. |
| **Template** | Susunan bagian yang menjadi kerangka satu laporan. |
| **Grup cakupan** | Pilihan scene yang membatasi isi laporan, misalnya hanya area tertentu. |
| **Pustaka dokumen** | Tempat menyimpan file laporan dan dokumen pendukung di dalam aplikasi. |
| **PIC** | Penanggung jawab yang namanya dicantumkan pada temuan. |
| **Peran** | Tingkat hak akses Anda: Pengunjung, Kontributor, atau Admin. |

---

## 4. Yang Anda Butuhkan

### 4.1 Perangkat dan browser

ATLAS dapat dibuka di komputer, tablet, atau ponsel. Untuk hasil terbaik:

| Kebutuhan | Saran |
| --- | --- |
| Browser | Chrome, Edge, Firefox, atau Safari versi terbaru. |
| Layar | Minimal selebar 360 piksel. Tabel besar dan panorama lebih nyaman di tablet atau komputer. |
| Grafis | Browser harus mengizinkan tampilan grafis 3D. Ini diperlukan agar panorama dapat diputar. |
| Memori | Minimal 4 GB. Panorama berukuran besar lebih lancar dengan 8 GB. |
| Suara dan video | Tidak diperlukan untuk memakai aplikasi. |

**Perlu diingat:** gunakan browser versi terbaru. Browser lama dapat menampilkan halaman yang
tidak rapi atau gagal memutar panorama.

### 4.2 Akun dan koneksi

- Anda memerlukan **akun** yang sudah disetujui admin. Tanpa persetujuan, menu aplikasi tidak
  akan terbuka.
- Anda memerlukan **alamat ATLAS** dari admin, misalnya alamat intranet perusahaan.
- Koneksi ke jaringan kantor atau server ATLAS harus tersedia.
- Koneksi internet hanya diperlukan untuk menampilkan **peta** di layar Scene. Panorama dan
  fitur lain tetap berjalan tanpa internet selama server ATLAS dapat dijangkau.
- Bila koneksi ke server ATLAS terputus, sesi Anda ikut berakhir. Aplikasi menampilkan
  pemberitahuan **Koneksi terputus** yang menutup layar kerja dan menampilkan tulisan
  “Menunggu koneksi…”. Sambungkan kembali perangkat ke jaringan kantor; setelah koneksi
  pulih, aplikasi mengarahkan Anda ke halaman masuk dan Anda harus masuk lagi.
- Pemberitahuan yang sama muncul bila server ATLAS tidak menjawab dalam beberapa detik,
  walaupun jaringan internet lain di komputer Anda masih berjalan. Hubungi admin bila
  server ATLAS memang sedang bermasalah.

### 4.3 Batas ukuran file

Aplikasi membatasi ukuran file agar penyimpanan bersama tetap sehat. Batas ini juga muncul
sebagai petunjuk di formulir unggah.

| Jenis file | Batas |
| --- | --- |
| Foto panorama scene | 50 MB, format JPG atau PNG, bentuknya harus panorama penuh dengan perbandingan lebar dan tinggi 2:1 |
| Foto lampiran temuan | 8 MB per foto, format JPG, PNG, atau WEBP |
| Video lampiran temuan | 25 MB per video, format MP4, WEBM, atau MOV |
| Jumlah lampiran per temuan | Paling banyak 5 file (foto dan video digabung) |
| Datasheet tag | 20 MB, harus PDF |
| Dokumen pustaka laporan | 20 MB per file: PDF, CSV, XLSX, TXT, atau DOCX |
| Total penyimpanan bersama | 2048 MB untuk seluruh unggahan. Bila penuh, hubungi admin. |
| Tautan unduh laporan lewat email | Berlaku 30 hari |

**Perlu diingat:** jika file ditolak, biasanya karena ukuran atau formatnya tidak sesuai. Periksa
pesan yang muncul di layar sebelum mencoba lagi.

---

## 5. Akun dan Hak Akses

### 5.1 Tiga peran pengguna

| Peran | Bisa melihat | Bisa mengubah |
| --- | --- | --- |
| **Pengunjung** | Semua panorama, temuan, laporan, dan prosedur | Tidak ada. Hanya menjalankan simulasi dan mengunduh PDF. |
| **Kontributor** | Semua yang dilihat Pengunjung | Temuan, tag, tautan, dan scene. Dapat mengirim laporan lewat email. |
| **Admin** | Semua halaman | Semua data, akun pengguna, pengaturan, template laporan, dan skenario prosedur. |

Menu **Tag peralatan**, **Tautan scene**, dan **Scene** hanya terlihat untuk Kontributor dan Admin.
Pengunjung tetap dapat melihat isi tag dan tautan dari dalam Viewer.

### 5.2 Status akun

| Status | Arti | Yang Anda lihat |
| --- | --- | --- |
| **Menunggu persetujuan** | Pendaftaran sudah dikirim, tetapi belum disetujui admin. | Halaman pemberitahuan, tanpa menu aplikasi. |
| **Aktif** | Akun sudah disetujui. | Seluruh menu sesuai peran Anda. |
| **Ditolak** | Permintaan akses ditolak. | Halaman pemberitahuan dan tidak dapat masuk. |

Akun yang dibuat langsung oleh admin melalui layar **Pengguna** langsung aktif.

### 5.3 Siapa boleh melakukan apa

| Kegiatan | Pengunjung | Kontributor | Admin |
| --- | :---: | :---: | :---: |
| Melihat Ringkasan, Viewer, Temuan, Laporan, Prosedur | Ya | Ya | Ya |
| Menjalankan simulasi | Ya | Ya | Ya |
| Mengunduh PDF dan mencetak laporan | Ya | Ya | Ya |
| Mencatat dan mengubah temuan | — | Ya | Ya |
| Mengubah scene, tag, dan tautan | — | Ya | Ya |
| Mengirim laporan lewat email | — | Ya | Ya |
| Menyimpan laporan ke pustaka dokumen (tombol **Simpan ke pustaka**) | — | — | Ya |
| Mengatur template dan grup laporan | — | — | Ya |
| Mengatur skenario simulasi | — | — | Ya |
| Menghapus hasil simulasi | — | — | Ya |
| Membuka halaman Pengguna dan Pengaturan | — | — | Ya |

Tombol yang tidak boleh Anda pakai akan disembunyikan atau dinonaktifkan. Bila peran Anda
diubah admin, muat ulang halaman agar menu menyesuaikan. Lampiran PDF yang dikirim bersama
email laporan juga otomatis tersimpan di pustaka dokumen, sehingga Kontributor dapat menambah
isi pustaka lewat jalur email meskipun tombol **Simpan ke pustaka** hanya tersedia untuk Admin.

### 5.4 Membuat akun

1. Buka halaman masuk ATLAS.
2. Pilih tab **Minta akses**.
3. Isi **Nama pengguna**, **Kata sandi**, dan **Ulangi kata sandi**.
4. Pilih **Kirim permintaan**.
5. Tunggu admin menyetujui. Anda dapat mencoba masuk kembali setelah akun disetujui.

Aturan yang perlu dipenuhi:

- Nama pengguna paling banyak 50 karakter dan tidak boleh memakai tanda `<`, `>`, `"`, `'`, atau `&`.
- Nama pengguna harus berbeda dari akun lain, tanpa membedakan huruf besar dan kecil.
- Kata sandi minimal 8 karakter, mengandung minimal 4 karakter yang berbeda, dan tidak sama
  dengan nama pengguna.
- Kedua isian kata sandi harus sama.

**Saran:** gunakan kata sandi yang mudah Anda ingat tetapi sulit ditebak orang lain, misalnya
gabungan beberapa kata ditambah angka. Jangan memakai kata sandi yang sama dengan akun lain.

### 5.5 Masuk

1. Buka alamat ATLAS yang diberikan admin.
2. Isi **Nama pengguna** dan **Kata sandi**.
3. Pilih **Masuk**.
4. Bila akun Anda aktif, aplikasi membuka halaman **Ringkasan**. Akun yang masih menunggu
   persetujuan atau ditolak akan melihat halaman pemberitahuan, bukan menu aplikasi.

Pesan yang mungkin muncul:

| Pesan | Artinya | Yang perlu dilakukan |
| --- | --- | --- |
| “Username atau password salah!” | Nama pengguna dan kata sandi tidak cocok. | Periksa ejaan dan huruf besar/kecil, lalu coba lagi. |
| “Harap isi semua kolom!” | Ada isian yang kosong. | Lengkapi nama pengguna dan kata sandi. |
| “Terlalu banyak percobaan login gagal. Coba lagi dalam 15 menit.” | Anda salah memasukkan kata sandi beberapa kali. | Tunggu 15 menit, lalu coba lagi dengan hati-hati. |
| “Sesi formulir kedaluwarsa, silakan coba lagi.” | Halaman terlalu lama dibiarkan terbuka. | Muat ulang halaman, lalu masuk kembali. |
| “Sesi Anda dihentikan karena akun ini login di tempat lain.” | Akun yang sama dipakai di perangkat lain. | Masuk kembali dan gunakan satu perangkat saja. |
| “Sesi Anda diakhiri karena koneksi terputus.” | Koneksi antara perangkat Anda dan server ATLAS terputus. | Sambungkan kembali jaringan, lalu masuk lagi. |
| “Sesi Anda diakhiri karena server dinyalakan ulang.” | Server ATLAS baru dimulai ulang, misalnya setelah pemeliharaan. | Masuk lagi dengan akun Anda. |

### 5.6 Keluar

1. Lihat sudut kiri bawah layar.
2. Pilih **Keluar** di samping nama Anda.
3. Halaman masuk akan muncul kembali.

Selalu keluar setelah memakai komputer bersama. Menutup seluruh jendela browser juga dapat
mengakhiri sesi Anda.

### 5.7 Lupa kata sandi

ATLAS belum menyediakan pemulihan kata sandi sendiri. Hubungi admin dan minta kata sandi
direset dari layar **Pengguna**. Setelah direset, Anda akan diminta masuk kembali dengan kata
sandi baru dari admin.

### 5.8 Kenapa saya tiba-tiba keluar

Ada beberapa kemungkinan:

- Koneksi ke server ATLAS terputus, walaupun Anda tidak memilih **Keluar**. Aplikasi
  menampilkan pemberitahuan **Koneksi terputus**; setelah jaringan tersambung lagi, Anda
  diarahkan ke halaman masuk dan harus masuk kembali.
- Akun Anda dipakai masuk di perangkat lain. Satu akun hanya dapat aktif di satu perangkat.
- Server ATLAS dimulai ulang, misalnya setelah pemeliharaan. Semua sesi berakhir dan Anda
  perlu masuk lagi.
- Admin mereset kata sandi akun Anda.
- Akun Anda dihapus admin.
- Anda menutup seluruh jendela browser, sehingga sesi berakhir.
- Anda memilih **Keluar**.

ATLAS tidak mengeluarkan Anda hanya karena lama tidak memakai aplikasi. Sesi dapat bertahan
hingga 30 hari selama browser tidak ditutup, akun tidak dipakai di tempat lain, dan server
tidak dimulai ulang.

**Bila pemberitahuan Koneksi terputus muncul:**

1. Jangan panik dan jangan mengulang klik tombol simpan berkali-kali; layar sedang menunggu
   jaringan.
2. Sambungkan kembali perangkat ke jaringan kantor atau jaringan yang dipakai untuk membuka
   ATLAS.
3. Tunggu tulisan berubah menjadi “Koneksi kembali. Mengalihkan ke halaman masuk…”.
4. Masuk lagi dengan nama pengguna dan kata sandi Anda.
5. Periksa pekerjaan yang tadi sedang berjalan. Isian yang belum terkirim ke server akan
   hilang ketika sesi berakhir, jadi perlu diisi ulang.

Menutup jendela browser tidak menghindari langkah ini. Bila tab ditutup saat hubungan masih
terputus, aplikasi tetap meminta Anda masuk lagi ketika dibuka pada kunjungan berikutnya.

### 5.9 Tidak bisa masuk

| Yang terlihat | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| Halaman “Permintaan akses sedang ditinjau” | Akun belum disetujui. | Hubungi admin agar permintaan disetujui. |
| Halaman “Permintaan akses ditolak” | Permintaan ditolak. | Hubungi admin bila ingin ditinjau ulang. |
| Pesan salah kata sandi berulang | Salah ketik atau lupa kata sandi. | Minta admin mereset kata sandi. |
| Pesan tunggu 15 menit | Terlalu banyak percobaan gagal. | Tunggu 15 menit, lalu coba lagi. |
| Halaman terus memuat | Jaringan atau server bermasalah. | Periksa koneksi, muat ulang, lalu hubungi admin bila tetap gagal. |

---

## 6. Panduan Cepat

### 6.1 Tiga puluh detik pertama

Setelah masuk:

1. Anda berada di halaman **Ringkasan**.
2. Lihat kotak angka di bagian atas untuk mengetahui jumlah scene, tag, temuan, dan pengguna.
3. Lihat bagian **Perlu ditindak** untuk mengetahui temuan yang mendesak.
4. Gunakan menu di sisi kiri untuk berpindah halaman.
5. Gunakan kotak pencarian di bagian atas, atau tekan **Ctrl + K**, untuk mencari tag, scene,
   atau temuan.

### 6.2 Untuk Pengunjung

1. Buka **Ringkasan** untuk melihat kondisi umum.
2. Buka **Viewer 360°**, pilih scene, lalu putar panorama.
3. Klik hotspot untuk membaca keterangan tag atau temuan.
4. Buka **Temuan** untuk melihat daftar lengkap dan detailnya.
5. Buka **Laporan** untuk melihat pratinjau, mencetak, atau mengunduh PDF.
6. Buka **Prosedur** untuk menjalankan simulasi.

### 6.3 Untuk Kontributor

1. Periksa **Ringkasan** untuk melihat temuan yang lewat tenggat.
2. Buka **Viewer 360°** untuk memeriksa nilai proses dan mencatat temuan baru.
3. Buka **Temuan** untuk memperbarui status, PIC, dan tenggat.
4. Buka **Tag peralatan** untuk melengkapi datasheet atau keterangan alat.
5. Buka **Laporan** untuk menyusun laporan dan mengirimkannya lewat email.
6. Buka **Prosedur** untuk menjalankan simulasi.

### 6.4 Untuk Admin

1. Buka **Pengguna** dan setujui permintaan akses yang masuk.
2. Buka **Pengaturan** dan pastikan nilai proses serta email laporan sudah diatur.
3. Buka **Scene** untuk memastikan panorama dan lokasi sudah benar.
4. Buka **Tag peralatan** dan **Tautan scene** untuk melengkapi data lapangan.
5. Buka **Laporan**, lalu tab **Kelola**, untuk menyiapkan bagian, template, dan grup cakupan.
6. Buka **Prosedur** untuk menyiapkan skenario simulasi.
7. Periksa **Ringkasan** untuk memastikan seluruh data sudah tampil.

### 6.5 Mengenal layar dan menu

| Bagian layar | Fungsi |
| --- | --- |
| Menu kiri | Berpindah halaman. Menu dikelompokkan menjadi Data lapangan, Pelaporan, dan Admin. Angka kecil di samping **Temuan** menunjukkan jumlah temuan yang belum selesai, dan baris ringkas di bawah menu menunjukkan jumlah scene beserta areanya. |
| Nama dan peran di kiri bawah | Menunjukkan akun yang sedang dipakai, dengan tombol **Keluar**. |
| Kotak pencarian di atas | Mencari tag, scene, atau temuan dari halaman mana pun. |
| Tombol Ctrl + K | Langsung menuju kotak pencarian. |
| Sakelar tema di kanan atas | Sakelar geser dengan ikon matahari untuk tema terang dan bulan untuk tema gelap. Klik atau ketuk untuk berganti; posisi sakelar menunjukkan tema yang aktif dan pilihan diingat browser. |
| Tombol menu di ponsel | Membuka menu kiri yang tersembunyi. |
| Tombol **Muat ulang** di halaman | Memuat ulang data halaman yang sedang dibuka. Tombol ini ada di Ringkasan dan beberapa halaman lain, bukan di menu utama. |

Menu yang terlihat:

- **Ringkasan** dan **Viewer 360°**
- **Data lapangan**: Temuan, Tag peralatan, Tautan scene, Scene
- **Pelaporan**: Laporan, Prosedur
- **Admin**: Pengguna, Pengaturan

### 6.6 Mencari apa pun dengan cepat

1. Tekan **Ctrl + K**, atau klik kotak pencarian di bagian atas.
2. Ketik nomor tag, nama scene, atau judul temuan.
3. Pilih hasil yang muncul.

Pencarian mendahulukan kecocokan persis. Bila hasilnya tag, aplikasi membuka Viewer dan menyorot
tag tersebut. Bila hasilnya scene, Viewer dibuka pada scene itu tanpa menyorot penanda. Bila
hasilnya temuan, aplikasi membuka layar **Temuan** dan menyorot baris temuan itu.

---

## 7. Fitur

### 7.1 Ringkasan

**Gunanya:** melihat kondisi keseluruhan dan mengetahui pekerjaan yang perlu segera ditindak.

**Yang tampil:**

| Bagian | Isi |
| --- | --- |
| Kotak angka di atas | Jumlah scene, tag, temuan, pengguna aktif, dokumen tersimpan, skenario, rata-rata skor simulasi, dan item laporan. |
| **Perlu ditindak** | Temuan yang belum selesai, diurutkan dari tenggat paling dekat. |
| **Temuan per status** | Perbandingan temuan Terbuka, Dikerjakan, dan Selesai. |
| **Tag per scene** | Scene yang memiliki tag paling banyak. |
| **Pengguna per peran** | Jumlah Admin, Kontributor, Pengunjung, dan akun yang menunggu. Hanya tampil untuk admin. |
| **Performa simulasi** | Jumlah skenario, jumlah percobaan, rata-rata skor, dan tingkat kelulusan. |
| **Dokumen tersimpan** | Jumlah file dan folder di pustaka laporan. |
| **Aktivitas terbaru** | Sepuluh kegiatan terakhir, misalnya unggahan, temuan baru, atau laporan. |

**Cara memakai:**

1. Buka **Ringkasan**.
2. Klik salah satu baris di **Perlu ditindak** untuk membuka temuan tersebut di Viewer.
3. Pilih **Lihat semua temuan** untuk pindah ke layar Temuan.
4. Kontributor dan Admin dapat memilih **Catat temuan** untuk langsung mencatat temuan baru.
5. Pilih **Muat ulang** bila data berubah dari perangkat lain.

**Perlu diingat:** angka pengguna aktif menghitung akun yang memakai aplikasi dalam 15 menit
terakhir. Bila halaman gagal dimuat, muncul tombol **Coba lagi**.

### 7.2 Viewer 360°

**Gunanya:** menjelajah panorama, membaca tag dan temuan, melihat nilai proses, dan menambah
penanda.

**Yang tampil:**

- **Panorama** di tengah. Putar dengan menyeret mouse atau menggeser jari.
- Tombol perbesar, perkecil, dan layar penuh.
- **Pita horizon** di bawah: menunjukkan arah mata angin. Klik bagian pita untuk memutar
  pandangan ke arah tersebut. Bila arah utara belum diatur, pita menampilkan pesan
  “Arah utara belum diatur”.
- **Legenda** warna dan ikon: Tag, Temuan, dan Tautan.
- **Panel detail** di kanan: isi tag, temuan, atau langkah simulasi yang dipilih. Panah tautan
  tidak membuka panel; klik panah langsung membawa Anda ke scene tujuan.
- **Posisi di area** di bagian bawah panel kanan: peta kecil yang menunjukkan posisi scene lain.
  Klik scene di peta untuk berpindah. Bagian ini hanya muncul bila scene memiliki koordinat.
- **Temuan di scene ini**: daftar temuan pada scene yang sedang dibuka.
- **Tautan dari scene ini**: daftar tautan keluar beserta tujuan dan labelnya.

**Menjelajah panorama:**

1. Buka **Viewer 360°**.
2. Pilih scene dari daftar atau dari minimap.
3. Seret panorama untuk melihat sekeliling. Gunakan tombol perbesar bila perlu.
4. Klik hotspot:
   - **Tag** menampilkan keterangan alat, datasheet, dan nilai proses.
   - **Temuan** menampilkan detail, lampiran, dan tombol **Buka di Temuan**.
   - **Tautan** membawa Anda ke scene tujuan dengan arah pandangan yang sudah diatur.
5. Tekan **Ctrl + K** bila ingin mencari tag tertentu. Aplikasi akan membuka scene yang tepat
   dan menyorot tag tersebut.

**Membaca panel tag:**

| Bagian | Isi |
| --- | --- |
| Identitas | Nomor tag, ikon, dan keterangan singkat. |
| Data alat | Equipment ID, pabrikan, model, spesifikasi, lokasi, dan tanggal pasang. |
| Datasheet | Tombol untuk membuka atau mengunduh datasheet bila tersedia. |
| Nilai proses | Angka terakhir, satuan, waktu pembaruan, dan tanda bila sudah basi. |
| Tindakan | **Ubah**, **Pindahkan**, dan **Hapus** untuk Kontributor dan Admin. |

**Membaca panel temuan:**

- Judul, jenis, status, PIC, tenggat, dan deskripsi.
- Foto dan video yang dapat dibuka lebih besar.
- Tombol **Buka di Temuan**, **Ubah**, **Pindahkan**, dan **Hapus** untuk Kontributor dan Admin.
  Kontributor dan Admin juga dapat mengganti status langsung dari panel melalui daftar pilihan
  status.

**Mengelola tautan dari panel kanan:**

- Daftar **Tautan dari scene ini** menampilkan tujuan dan label setiap tautan.
- **Ubah**, **Pindahkan**, dan **Hapus** tersedia untuk Kontributor dan Admin.

**Menambah penanda (Kontributor dan Admin):**

1. Buka scene yang dituju.
2. Di toolbar atas panorama, pilih **+ Tag**, **+ Temuan**, atau **+ Tautan**.
3. Klik titik pada panorama tempat penanda akan dipasang.
4. Isi formulir yang muncul.
5. Pilih **Simpan**.

**Mengatur arah utara dan pandangan awal:**

- **Arah ini utara** menetapkan arah kompas berdasarkan pandangan Anda saat ini. Gunakan bila
  arah mata angin pada pita horizon belum tepat.
- **Jadikan pandangan awal** menyimpan arah pandang saat ini sebagai tampilan pertama ketika
  scene dibuka.
- **Atur dari Viewer** pada layar Scene melakukan hal yang sama untuk scene yang sedang diatur.

**Soal kecepatan memuat panorama:**

- Saat pertama kali dibuka, panorama diunduh terlebih dahulu. Muncul tulisan
  “Mengunduh panorama…” beserta bilah kemajuan.
- Setelah pernah dibuka, panorama disimpan sementara di browser. Pemuatan berikutnya lebih
  cepat dan hanya menampilkan “Memuat panorama…”.
- Simpanan sementara ini hanya mempercepat tampilan. Data asli tetap berada di server.

**Perlu diingat:** bila foto panorama tidak ditemukan, muncul pesan agar foto diganti dari layar
**Scene**.

### 7.3 Temuan

**Gunanya:** mencatat dan memantau kondisi lapangan yang perlu diperbaiki.

**Yang tampil:**

- Jumlah temuan yang belum selesai dan yang lewat tenggat.
- Tab **Belum selesai** dan **Selesai**.
- Filter area, scene, jenis, dan kotak pencarian.
- Tombol **Unduh CSV** dan **Catat temuan**.
- Tabel temuan: temuan (judul, jenis, dan PIC), scene, status, dan tenggat.
- Panel detail saat sebuah baris dipilih.

**Mencatat temuan:**

1. Buka **Temuan**, lalu pilih **Catat temuan**. Aplikasi membuka Viewer dalam mode penempatan.
2. Klik lokasi temuan pada panorama. Formulir akan muncul.
3. Isi formulir:

| Isian | Keterangan |
| --- | --- |
| **Judul** | Wajib diisi, paling banyak 200 karakter. |
| **Jenis** | Pilih yang paling sesuai: Integritas aset, Scaffolding, Kontrol akses, Bahaya keselamatan, Lingkungan, Korosi, Bocor/tumpahan, Kerusakan peralatan, Housekeeping, Izin kerja, atau Lainnya. |
| **Status** | Terbuka, Dikerjakan, atau Selesai. |
| **PIC** | Nama penanggung jawab, paling banyak 100 karakter. |
| **Tenggat** | Tanggal batas penyelesaian. |
| **Deskripsi** | Penjelasan kondisi, paling banyak 5000 karakter. |
| **Lampiran** | Paling banyak 5 foto atau video. Foto maksimal 8 MB, video maksimal 25 MB. |

4. Pilih **Simpan**.

**Mengubah status:**

1. Buka detail temuan.
2. Pilih status baru pada daftar status.
3. Pilih **Simpan status**.

**Menghapus temuan:**

1. Buka detail temuan.
2. Pilih **Hapus**, lalu konfirmasi.

**Fitur pendukung:**

- **Unduh CSV** mengunduh daftar temuan sesuai filter yang sedang aktif. File ini dapat dibuka
  di Excel.
- Temuan yang lewat tenggat ditandai merah dan muncul di **Perlu ditindak** pada Ringkasan.
- Temuan berstatus **Selesai** tidak lagi dihitung sebagai pekerjaan aktif dan tidak tampil
  sebagai hotspot di Viewer.

### 7.4 Tag peralatan

**Gunanya:** menyimpan keterangan peralatan pada titik tertentu di panorama.

**Yang tampil:**

- Jumlah tag, jumlah scene, dan jumlah tag yang belum punya datasheet.
- Filter area dan kotak pencarian.
- Tabel: nomor tag, scene, keterangan, pabrikan, model, titik PI, nilai terakhir, dan datasheet.
- Tombol **Unduh CSV** dan **Tambah tag**.

**Menambah tag:**

1. Buka **Tag peralatan** lalu pilih **Tambah tag**. Aplikasi membuka Viewer dalam mode
   penempatan. Bisa juga dimulai dari Viewer atau Scene.
2. Klik titik pada panorama tempat tag akan dipasang. Formulir akan muncul.
   Bila berubah pikiran dan ingin menaruh tag di scene lain, buka scene itu lewat pemilih
   scene; mode penempatan tetap aktif dan tag tersimpan di scene yang Anda pilih.
3. Isi formulir:

| Isian | Keterangan |
| --- | --- |
| **Nomor tag** | Wajib, paling banyak 200 karakter. |
| **Ikon** | Simbol yang tampil di panorama. |
| **Tautan** | Alamat halaman referensi, bila ada. |
| **Keterangan** | Penjelasan singkat tentang alat. |
| **Equipment ID** | Nomor identitas peralatan. |
| **Tanggal pasang** | Tanggal peralatan dipasang. |
| **Pabrikan, Model, Spesifikasi, Lokasi** | Data teknis peralatan. |
| **Titik PI** | Nama titik data proses, bila alat dipantau sistem. |
| **Satuan PI** | Satuan angka, misalnya bar atau °C. |
| **Nama variabel PI** | Nama yang mudah dibaca untuk angka tersebut. |
| **Batas basi PI (menit)** | Batas waktu sebelum angka dianggap lama, 1 sampai 10080 menit. Kosongkan untuk memakai pengaturan umum. |
| **URL datasheet** | Alamat file datasheet di luar aplikasi. |
| **Datasheet (PDF)** | Unggahan file PDF maksimal 20 MB. Bila URL dan file diisi, file yang dipakai. |

4. Pilih **Simpan**.

**Mengubah beberapa tag sekaligus:**

1. Pada tabel, ubah **Keterangan**, **Pabrikan**, atau **Model** langsung di dalam sel.
2. Sel yang berubah akan berwarna kuning.
3. Pilih **Simpan semua** untuk menyimpan seluruh perubahan, atau **Buang perubahan** untuk
   membatalkan.

**Mengunggah datasheet:**

- Pilih **Unggah** atau **Ganti** pada baris tag.
- File harus PDF dan tidak lebih dari 20 MB.
- Bila datasheet diganti, file lama akan dibersihkan bila tidak dipakai data lain.

**Nilai proses:**

- Angka terbaru tampil di tabel bila tag terhubung ke titik PI, disertai waktu **Diperbarui …**
  atau **Tidak update sejak …**.
- Tag tanpa titik PI menampilkan **Tidak terhubung** pada kolom titik PI dan tanda “-” pada nilai.
- Bila pengaturan PI belum diisi, kolom nilai menampilkan **PI belum diatur**.
- Angka yang sudah lama tidak diperbarui ditampilkan merah dengan keterangan
  “Tidak update sejak …”. Angka yang masih baru tampil normal.

### 7.5 Tautan scene

**Gunanya:** membuat “pintu” antarpanorama agar pengguna dapat berpindah area dengan alami.

**Yang tampil:**

- Jumlah tautan dan jumlah scene.
- Peringatan bila ada scene yang tidak dapat dicapai atau tidak dapat ditinggalkan.
- Daftar tautan untuk setiap scene asal.
- Kotak pencarian scene.
- Tombol **Tambah tautan dari [nama scene]**.

**Menambah tautan:**

1. Pilih scene asal.
2. Pilih **Tambah tautan dari [nama scene]**. Aplikasi membuka Viewer dalam mode penempatan.
3. Klik titik pada panorama scene asal untuk memasang pin.
4. Tentukan **Scene tujuan**.
5. Isi **Label panah** bila perlu, misalnya “Ke kolom T-101”.
6. Pilih **Arah panah**: Maju, Kiri, Kanan, Mundur, atau salah satu arah serong.
7. Atur **Pandangan saat tiba**. Bila dikosongkan, scene tujuan akan memakai pandangan
   awalnya sendiri.
8. Pilih **Simpan**.

**Mengubah atau menghapus:**

- Pilih **Ubah** pada baris tautan untuk memperbaiki tujuan, label, atau arah panah.
- Pilih **Hapus** lalu konfirmasi bila tautan tidak diperlukan lagi.
- Posisi pin dapat dipindahkan dari Viewer.

**Perlu diingat:**

- Scene tidak dapat dijadikan tujuan bagi dirinya sendiri.
- Menghapus scene akan menghapus semua tautan yang masuk dan keluar dari scene tersebut.
- Untuk perpindahan dua arah, buat tautan dari scene A ke B dan dari B ke A.

### 7.6 Scene

**Gunanya:** mengelola foto panorama dan keterangan lokasinya.

**Yang tampil:**

- Daftar scene dengan pencarian berdasarkan ID, judul, atau area.
- Panel detail scene.
- Bagian **Tag di scene ini**, **Temuan di scene ini**, dan **Tautan dari scene ini**, masing-
  masing dengan tombol tambah.
- Formulir untuk membuat atau mengubah scene.

**Membuat scene:**

1. Buka **Scene**, lalu pilih **Scene baru**.
2. Pilih foto 360°. Format JPG atau PNG, maksimal 50 MB, dengan bentuk panorama penuh
   (perbandingan lebar dan tinggi 2:1).
3. Isi formulir:

| Isian | Keterangan |
| --- | --- |
| **ID scene** | Wajib dan harus unik tanpa membedakan huruf besar/kecil, misalnya `TK-04`. |
| **Area** | Nama area lokasi. Sebaiknya seragam dengan scene lain. |
| **Judul** | Nama scene yang tampil kepada pengguna. |
| **Latitude dan Longitude** | Koordinat lokasi. Dapat diisi otomatis dari foto atau dengan mengklik peta. |
| **Waktu ambil** | Tanggal dan jam foto diambil. |
| **H.FOV kamera** | Sudut pandang kamera, 1 sampai 360 derajat. Bawaan 90. |
| **Offset utara** | Penyesuaian arah kompas, 0 sampai 359 derajat. Kosongkan bila arah utara belum diukur. |
| **Pandangan awal** | Arah pandang saat scene pertama kali dibuka. |

4. Pilih **Baca GPS & tanggal (EXIF)** untuk membaca koordinat dan waktu dari foto, lalu pilih
   **Gunakan koordinat & tanggal gambar**. Bila isian sudah berisi data, muncul dialog pembanding.
5. Gunakan peta untuk mengoreksi posisi dengan klik atau geser penanda.
6. Untuk scene baru, pilih **Simpan scene**. Untuk scene yang sudah ada, data gambar langsung
   diterapkan dan disimpan; perubahan lain disimpan dengan **Simpan perubahan**.

**Mengubah scene:**

1. Pilih scene dari daftar.
2. Ubah isian yang perlu.
3. Pilih **Ganti foto** bila panorama akan diganti.
4. Gunakan **Atur di Viewer** untuk arah utara dan **Atur dari Viewer** untuk pandangan awal.
5. Pilih **Simpan perubahan**.

**Menghapus scene:**

1. Buka scene yang akan dihapus.
2. Pilih **Hapus scene**, lalu konfirmasi.
3. Seluruh tag, temuan, lampiran, tautan, datasheet, dan foto panorama pada scene tersebut ikut
   terhapus.
4. Tindakan ini tidak dapat dibatalkan.

**Perlu diingat:**

- Peta memerlukan internet. Bila peta kosong, isi koordinat secara manual.
- Data GPS hanya tersedia bila foto aslinya menyimpan lokasi.
- Sebaiknya ID scene tidak diubah setelah dipakai di laporan atau prosedur.

### 7.7 Laporan

**Gunanya:** menyusun laporan dari data yang sudah ada, lalu mencetak, menyimpan, atau
mengirimnya.

**Tab:**

| Tab | Fungsi |
| --- | --- |
| **Susun laporan** | Memilih template dan cakupan, melihat pratinjau, lalu mencetak, mengunduh PDF, mengirim email, atau menyimpan. |
| **Kelola** | Khusus admin. Mengatur template, bagian laporan, dan grup cakupan. |
| **Pustaka dokumen** | Menyimpan dan mengelola PDF laporan serta dokumen pendukung. |
| **Riwayat** | Catatan kegiatan cetak, simpan, dan email, termasuk email yang gagal. |

**Tampilan dokumen:**

- Angka ringkasan memakai warna agar cepat dibaca: **total** abu-abu kebiruan, **terbuka** biru,
  **dikerjakan** kuning, **selesai** hijau, dan **lewat tenggat** merah.
- Kartu angka ringkasan rata kiri dan kanan dengan tabel di bawahnya, sehingga tepi dokumen
  terlihat lurus.
- **Daftar temuan** dan **Ringkasan tag** tampil sebagai tabel bergaris dengan kepala kolom
  berwarna abu-abu muda dan baris selang-seling. Status pada tabel ditampilkan sebagai lencana
  berwarna dengan warna yang sama seperti kartu ringkasan: **terbuka** biru, **dikerjakan**
  kuning, dan **selesai** hijau. Kolom **Scene** cukup lebar sehingga kode scene yang panjang
  seperti `scene_hsc_1306` tetap tampil utuh dan tidak menempel pada garis kolom.
- **Statistik temuan** selalu muncul di atas **Daftar temuan**, walaupun urutan bagian di
  template berbeda.
- Ukuran huruf, tabel, dan kartu statistik dibuat cukup besar sehingga isi halaman terisi
  penuh dari kiri ke kanan dan mudah dibaca. Jarak di dalam sel tabel dibuat ringkas, sehingga
  kolom lebih lega, baris lebih padat, dan lebih banyak temuan terlihat dalam satu halaman.
- Batas kiri dan kanan halaman dibuat sama besar 64 px (sekitar 17 mm), sehingga isi dokumen
  tidak menempel pada tepi kertas dan tidak terpotong. Lebar isi menyesuaikan sendiri dengan
  batas tersebut, jadi tabel, kartu, dan judul tetap sejajar dari halaman pertama sampai
  terakhir. Halaman tetap rata tengah di pratinjau, hasil cetak, maupun PDF.
- Pratinjau selalu memenuhi lebar panelnya, juga saat ukuran tampilan browser bukan 100%
  (misalnya 90%), sehingga proporsi halaman dan marginnya selalu sama dengan hasil cetak.
- Tampilan ini sama pada pratinjau, hasil cetak, PDF, dan lampiran email.
- PDF laporan berisi teks asli, bukan gambar halaman. Teksnya bisa dipilih, disalin, dan
  dicari di pembaca PDF, hurufnya tetap tajam saat diperbesar, dan ukuran berkasnya lebih
  ringan. Hasilnya tetap sama dengan pratinjau, termasuk tabel, warna, dan lencana status.
- Tidak ada pengaturan resolusi atau DPI untuk PDF. Karena halaman tidak disimpan sebagai
  gambar, huruf tetap utuh pada zoom berapa pun dan berkasnya tetap kecil; laporan beberapa
  halaman umumnya hanya puluhan KB.

**Menyusun laporan:**

1. Buka **Laporan**, lalu tab **Susun laporan**.
2. Pilih **Template** di panel kiri. Di bawahnya tampil **Isi template**, yaitu daftar bagian
   yang akan muncul di laporan.
3. Pilih **Grup cakupan** bila laporan hanya boleh memuat area tertentu.
4. Ubah **Judul dokumen** bila perlu.
5. Periksa pratinjau berbentuk halaman A4 di panel kanan.
6. Pilih tindakan yang diinginkan:

| Tindakan | Siapa yang boleh | Hasil |
| --- | --- | --- |
| **Unduh PDF** | Semua pengguna | File PDF diunduh ke perangkat Anda. |
| **Cetak** | Semua pengguna | Jendela cetak browser terbuka dengan ukuran A4. |
| **Kirim email** | Kontributor dan Admin | Laporan dikirim ke alamat yang Anda isi. |
| **Simpan ke pustaka** | Admin | PDF disimpan ke pustaka dokumen di dalam aplikasi. |

Pratinjau, hasil cetak, PDF, isi pustaka, dan lampiran email memakai isi dokumen yang sama.
Email menambahkan bingkai “ATLAS 3SIXTY · Laporan” di atas isi tersebut.

**Mengirim laporan lewat email:**

1. Isi **Penerima**. Bila lebih dari satu, pisahkan dengan koma.
2. **Lampirkan PDF** aktif secara bawaan. Matikan bila PDF tidak ingin dilampirkan.
3. Pilih **Kirim email**.
4. Alamat yang formatnya salah akan ditolak sebelum email dikirim.

**Mengatur isi laporan (Admin):**

Semua pengaturan ada di tab **Kelola**. Tab ini berisi tiga kartu: **Template laporan**,
**Bagian laporan**, dan **Grup cakupan**. Untuk membukanya dari tab **Susun laporan**, pilih
**Kelola** di kanan judul **Template** atau di kanan **Grup cakupan**.

- **Bagian laporan** adalah potongan isi. Pilih jenisnya: Statistik temuan, Daftar temuan,
  Ringkasan tag, atau Catatan. Filter scene, status, dan jenis tersedia sesuai pilihan.
  Kartu ini juga menunjukkan berapa template yang memakai bagian tersebut.
- **Template** adalah susunan bagian. Pilih **Template baru** atau **Ubah** pada baris template.
  Beri nama, lalu centang bagian yang dipakai. Urutan isi mengikuti urutan bagian yang
  tersimpan; saat ini belum ada tombol naik/turun untuk menyusun ulang urutan bagian.
  Apa pun urutannya, **Statistik temuan** tetap tampil di atas **Daftar temuan** di dokumen.
- **Grup cakupan** membatasi laporan pada scene tertentu dan dapat menyimpan daftar penerima
  tetap. Saat cakupan diperluas menjadi semua scene, aplikasi meminta konfirmasi.
- Setiap kartu punya kolom cari sendiri: **Cari template**, **Cari bagian**, dan **Cari grup**.
  Ketik sebagian nama untuk menyaring daftar; bila tidak ada yang cocok, muncul keterangan
  dan tombol tambah tetap tersedia.
- Menghapus template, bagian, atau grup tidak menghapus dokumen yang sudah tersimpan di
  pustaka, dan tidak mengubah laporan yang sudah terkirim.

**Pustaka dokumen:**

- Admin dapat mengunggah PDF, CSV, XLSX, TXT, atau DOCX maksimal 20 MB per file. Beberapa file
  dapat dipilih sekaligus atau ditarik ke kotak unggah.
- Folder diisi bebas. Nama folder yang sudah pernah dipakai muncul sebagai saran.
- Daftar dokumen dapat dicari berdasarkan nama atau folder. Setiap baris menampilkan folder,
  penyimpan, tanggal, dan ukuran file.
- PDF yang dilampirkan pada email laporan juga otomatis tersimpan di pustaka, termasuk email
  yang dikirim Kontributor.
- Dokumen dapat diunduh oleh pengguna yang berhak. Admin dapat menghapus dokumen dari pustaka.
- Menghapus dokumen tidak mengubah email yang sudah terlanjur terkirim.

**Riwayat:**

- Menampilkan jenis kegiatan (**Dikirim**, **Gagal dikirim**, **Disimpan**, **Dicetak atau
  diunduh**), judul laporan, file, pengguna, dan waktu.
- Admin juga melihat kolom **Tujuan**.
- Riwayat dapat dicari dan disaring berdasarkan tanggal, bulan, tahun, atau urutan waktu.

**Tautan publik laporan:**

- Saat **Lampirkan PDF** aktif, email menyertakan tautan untuk mengunduh PDF tanpa perlu masuk
  aplikasi.
- Tautan berlaku 30 hari. Bila lampiran dimatikan, email tidak memiliki tautan unduh.
- Siapa pun yang memiliki tautan dapat mengunduh laporan. Karena itu, jangan meneruskan tautan
  kepada pihak yang tidak berhak.

### 7.8 Prosedur

**Gunanya:** membuat latihan prosedur dan menilai hasil peserta secara otomatis.

**Yang tampil:**

- Ringkasan jumlah percobaan 30 hari terakhir dan jumlah yang lulus. Langkah yang paling sering
  menjadi masalah dihitung dari seluruh riwayat percobaan, bukan hanya 30 hari terakhir.
- Daftar skenario dengan pencarian.
- Detail skenario: pratinjau posisi langkah pada tiap scene yang dipakai, daftar langkah, hasil
  percobaan terakhir, peserta, dan PDF hasil.
- Tombol **Mulai simulasi**.
- Tombol **Skenario baru**, **Ubah**, dan **Hapus** untuk admin.

**Membuat skenario (Admin):**

1. Buka **Prosedur**, lalu pilih **Skenario baru**.
2. Isi **Judul skenario** dan **Deskripsi**.
3. Atur waktu dan penilaian:

| Isian | Arti |
| --- | --- |
| **Batas waktu (menit)** | Kosongkan bila simulasi tidak dibatasi waktu. |
| **Peringatan checkpoint (menit)** | Waktu tersisa saat peserta diberi peringatan. Harus lebih kecil dari batas waktu. |
| **Nilai lulus (%)** | Nilai minimal untuk lulus. Bawaan 80. |
| **Potongan salah pilih (%)** | Pengurangan nilai setiap kali memilih tindakan yang salah. Bawaan 5. |
| **Potongan tidak berurutan (%)** | Pengurangan nilai setiap langkah yang dikerjakan tidak sesuai urutan. Bawaan 20. |
| **Potongan waktu habis (%)** | Pengurangan nilai bila waktu habis. Bawaan 20. |

4. Tentukan **Pengguna terdaftar** bila skenario hanya untuk peserta tertentu. Kosongkan agar
   semua pengguna dapat menjalankan.
5. Pilih **Tambah langkah**. Langkah baru langsung muncul di bawah tanpa memuat ulang halaman,
   sehingga posisi gulir Anda tidak melompat ke atas.
6. Untuk setiap langkah, isi:
   - **Judul langkah** dan **Instruksi**.
   - **Scene titik langkah**: pilih panorama tempat langkah ini berada. Setiap langkah boleh
     memakai scene berbeda, jadi satu skenario dapat memandu peserta berpindah area.
   - **Wajib**: centang bila langkah harus diselesaikan. Langkah wajib menentukan nilai;
     langkah yang tidak dicentang bersifat opsional.
   - **Urutan**: pilih **Harus berurutan** bila langkah ini baru boleh dikerjakan setelah
     langkah sebelumnya selesai, atau **Boleh kapan saja** bila urutannya bebas.
   - **Tempatkan di panorama** untuk menentukan titik yang harus diklik peserta pada scene yang
     dipilih. Bila scene diganti, titik lama dianggap belum ditaruh dan perlu ditempatkan ulang.
     Bila scene yang dipilih belum memiliki foto panorama, pilih scene lain di Viewer lalu klik
     titiknya; langkah otomatis mengikuti scene tempat titik itu dipilih.
   - **Jeda setelah langkah** dan **Pesan selama jeda**, bila diperlukan.
   - Dua tindakan atau lebih, dengan tepat satu tindakan benar.
   - **Umpan balik** untuk menjelaskan mengapa sebuah tindakan benar atau salah.
7. Atur urutan langkah dengan **Naik** dan **Turun**.
8. Pilih **Simpan skenario**.

**Menjalankan simulasi:**

1. Pilih skenario.
2. Pilih **Mulai simulasi**.
3. Ikuti instruksi setiap langkah dan pilih tindakan yang benar pada panorama. Bila langkah
   berada di scene lain, klik langkah pada daftar di panel kanan untuk pindah ke scene-nya.
   Setelah langkah di scene saat ini selesai, aplikasi juga otomatis membuka scene langkah wajib
   berikutnya.
4. Pilih **Selesaikan simulasi** untuk mengakhiri lebih awal, atau biarkan waktu berjalan sampai
   habis. **Batalkan** menghentikan simulasi tanpa menyimpan hasil.
5. Nilai dihitung otomatis setelah simulasi selesai.
6. Hasil muncul di **Run terakhir** dan dapat diunduh sebagai PDF. Gunakan **Ulangi** untuk
   mencoba lagi atau **Kembali ke Prosedur** untuk menutup layar hasil.
7. Bila hasil gagal tersimpan, pilih **Coba simpan lagi**.

**Cara nilai dihitung:**

- Nilai awal adalah persentase langkah wajib yang berhasil diselesaikan.
- Setiap pilihan salah mengurangi nilai sebesar **Potongan salah pilih**, termasuk pilihan salah
  pada langkah opsional.
- Setiap langkah wajib yang bertanda **Harus berurutan** tetapi dikerjakan tidak sesuai urutan
  mengurangi nilai sebesar **Potongan tidak berurutan**. Langkah bertanda **Boleh kapan saja**
  tidak dikenai potongan urutan.
- Bila waktu habis, nilai dikurangi **Potongan waktu habis** dan peserta otomatis tidak lulus.
- Nilai tidak pernah kurang dari 0 atau lebih dari 100.
- Peserta lulus bila tidak melewati batas waktu dan nilainya mencapai **Nilai lulus**.

**Contoh:** ada 4 langkah dan semua diselesaikan. Nilai awal 100. Bila peserta satu kali salah
memilih dengan potongan 5, nilainya menjadi 95. Dengan nilai lulus 80, peserta tetap lulus.

**Melihat hasil:**

- Tabel hasil memuat nama peserta, waktu, durasi, nilai, langkah pertama yang salah, dan status
  lulus.
- Kolom **Langkah pertama salah** juga menyoroti langkah wajib yang belum selesai atau langkah
  yang dikerjakan tidak berurutan, bukan hanya pilihan yang salah.
- Admin dapat menyaring hasil berdasarkan peserta dan menghapus hasil yang tidak valid.
- Tombol **PDF** mengunduh ringkasan satu percobaan.

**Perlu diingat:**

- Hasil percobaan tidak berubah walaupun skenario diedit setelahnya, karena setiap percobaan
  menyimpan salinan skenario saat dimulai.
- Menghapus skenario tidak menghapus hasil percobaan yang sudah tercatat. Skenario yang sudah
  dihapus tetap tampil dari salinan hasil percobaan, dan hasil yang memakai versi skenario lama
  diberi tanda **versi lama**.
- Peserta harus terdaftar, kecuali skenario dibuka untuk semua pengguna.

### 7.9 Pengguna (Admin)

**Gunanya:** mengelola akun dan menentukan siapa boleh melakukan apa.

**Yang tampil:**

- Ringkasan jumlah permintaan yang menunggu dan jumlah akun aktif.
- Kotak **Cari nama akun** dan daftar pilihan **status akun** untuk menyaring tampilan:
  **Semua status**, **Menunggu persetujuan**, **Akun aktif**, atau **Akun ditolak**.
- **Menunggu persetujuan**: daftar akun yang belum disetujui.
- **Akun aktif**: daftar akun yang sudah bisa masuk, dengan pencarian dan halaman. Setiap baris
  menampilkan akun, peran, waktu terakhir aktif, dan tanggal akun dibuat.
- **Akun ditolak**: daftar akun yang ditolak, dengan tombol **Pulihkan**.
- Panel **Tambah akun** dan tabel penjelasan hak setiap peran.

**Menyaring daftar akun:**

1. Pilih salah satu status pada daftar pilihan di samping kotak pencarian.
2. Hanya kelompok akun yang dipilih yang tampil; pilihan **Semua status** menampilkan semuanya
   kembali.
3. Bila kelompok yang dipilih kosong, halaman menampilkan keterangan bahwa tidak ada akun pada
   kelompok tersebut.
4. Pencarian nama tetap berlaku di dalam kelompok yang dipilih. Mengganti status mengembalikan
   daftar akun aktif ke halaman pertama.

**Menyetujui permintaan:**

1. Pada baris akun yang menunggu, pilih peran yang sesuai.
2. Pilih **Setujui**.
3. Akun langsung aktif dan pemiliknya dapat masuk.

**Menolak permintaan:**

1. Pilih **Tolak**, lalu konfirmasi.
2. Akun tidak dapat masuk.
3. Bila berubah pikiran, pilih **Pulihkan** untuk mengembalikannya ke daftar tunggu.

**Menambah akun:**

1. Pilih **Tambah akun**.
2. Isi **Nama pengguna**, **Kata sandi awal**, dan **Peran**.
3. Pilih **Tambah akun**.
4. Sampaikan nama pengguna dan kata sandi kepada pemilik akun melalui saluran yang aman.

**Mengubah peran:**

- Pilih peran baru pada daftar pilihan di baris akun.
- Perubahan berlaku saat pengguna tersebut memuat halaman berikutnya.

**Mereset kata sandi:**

1. Pilih **Reset kata sandi** pada baris akun.
2. Kata sandi sementara akan diusulkan. Anda dapat menggantinya.
3. Konfirmasi.
4. Kata sandi baru hanya ditampilkan sekali. Gunakan tombol **Salin** dan sampaikan kepada
   pemilik akun.

**Menghapus akun:**

1. Pilih **Hapus**, lalu konfirmasi.
2. Akun tidak dapat masuk lagi.
3. Temuan dan laporan yang pernah dibuat tetap tersimpan.

**Perlu diingat:**

- Admin terakhir yang masih aktif tidak dapat dihapus atau diturunkan perannya. Tambahkan admin
  lain terlebih dahulu bila ingin mengganti admin utama.
- Baris akun Anda ditandai **Akun Anda**. Pilihan peran, **Reset kata sandi**, dan **Hapus** tidak
  ditampilkan untuk akun sendiri. Bila perlu mengubahnya, masuk sebagai admin lain.
- Nama pengguna paling banyak 50 karakter dan tidak boleh memakai tanda `<`, `>`, `"`, `'`, atau `&`.
- Reset kata sandi membuat pengguna tersebut harus masuk kembali.

### 7.10 Pengaturan (Admin)

**Gunanya:** menghubungkan ATLAS dengan sumber nilai proses dan layanan email.

Halaman ini hanya dapat dibuka admin. Sebagian besar isian sebaiknya diisi bersama tim TI,
karena nilainya diberikan oleh pengelola sistem terkait.

**Bagian nilai proses (PI):**

| Isian | Keterangan |
| --- | --- |
| **Alamat PI Web API** | Alamat layanan PI yang diberikan tim TI. |
| **Nama pengguna** | Nama akun untuk membaca data PI. |
| **Kata sandi** | Kata sandi akun PI. Tidak ditampilkan kembali setelah disimpan. |
| **Interval baca** | Seberapa sering angka diperbarui, antara 5 detik dan 1 jam. |
| **Nilai dianggap basi setelah** | Batas waktu sebelum angka diberi tanda sudah lama. Bawaan 5 menit. |
| **Abaikan verifikasi sertifikat TLS** | Hanya diaktifkan bila diminta tim TI untuk server internal. |

1. Isi seluruh kolom.
2. Pilih **Simpan**. Perubahan yang belum disimpan tidak dipakai saat pengujian.
3. Pilih **Uji koneksi**.
4. Bila berhasil, angka proses akan tampil di Viewer.

**Bagian email laporan:**

| Isian | Keterangan |
| --- | --- |
| **Host SMTP** | Nama server email dari tim TI. |
| **Port** | Nomor jalur server email. Umumnya 587, 465, atau 25 sesuai petunjuk tim email. Port 465 otomatis memakai koneksi aman SMTPS. |
| **Nama pengguna** | Akun email pengirim. |
| **Kata sandi** | Kata sandi akun email. Tidak ditampilkan kembali. |
| **Alamat pengirim** | Alamat email yang tampil sebagai pengirim. |
| **Pakai TLS (STARTTLS)** | Biarkan aktif bila server email mendukung koneksi aman. |

1. Isi seluruh kolom.
2. Pilih **Simpan**.
3. Pilih **Kirim email uji**.
4. Periksa kotak masuk alamat pengirim.

**Perlu diingat:**

- Bila nilai proses belum diatur, Viewer menampilkan **PI belum dikonfigurasi**. Tag yang tidak
  memiliki titik PI menampilkan **Tag ini tidak terhubung ke titik PI**.
- Bila email belum diatur, tombol **Kirim email** pada laporan tidak akan berhasil.
- Simpan pengaturan sebelum menguji, karena pengujian memakai pengaturan yang tersimpan.

---

## 8. Alur Kerja Sehari-hari

### 8.1 Menyiapkan data dari nol

Langkah ini biasanya dilakukan sekali saat aplikasi mulai dipakai, atau saat ada area baru.

1. **Admin** membuat scene: unggah panorama, isi ID, area, judul, koordinat, waktu ambil, dan
   pandangan awal.
2. Tentukan arah utara dari Viewer agar pita kompas benar.
3. Tambahkan **tag peralatan** pada titik penting. Isi titik PI bila angkanya ingin dipantau.
4. Tambahkan **tautan scene** agar perpindahan antararea masuk akal.
5. Catat **temuan** awal bila ada kondisi yang perlu diperbaiki.
6. Periksa **Ringkasan** untuk memastikan seluruh angka sudah terisi.

### 8.2 Mencatat temuan saat di lapangan

1. Buka **Viewer 360°** dan pilih scene yang sesuai.
2. Pilih **+ Temuan** pada toolbar di atas panorama.
3. Klik lokasi temuan pada panorama.
4. Isi judul, jenis, status, PIC, tenggat, dan deskripsi.
5. Lampirkan foto atau video bila ada.
6. Pilih **Simpan**.
7. Temuan langsung tampil sebagai hotspot dan masuk ke layar **Temuan**.

**Saran:** ambil foto dari beberapa sudut dan tulis deskripsi yang menyebut lokasi serta bagian
alat yang bermasalah. Ini memudahkan orang lain menemukan titiknya.

### 8.3 Membuat dan mengirim laporan

1. Pastikan template dan grup cakupan sudah dibuat admin.
2. Buka **Laporan**, lalu tab **Susun laporan**.
3. Pilih template dan cakupan.
4. Periksa pratinjau.
5. Pilih **Unduh PDF**, **Cetak**, atau **Kirim email**.
6. Bila memilih email, isi penerima dan centang **Lampirkan PDF** bila perlu.
7. Periksa tab **Riwayat** untuk memastikan kegiatan tercatat.

### 8.4 Membuat dan menjalankan simulasi

1. **Admin** membuat skenario: isi judul, batas waktu, dan aturan penilaian.
2. Tambahkan langkah, pilih scene tiap langkah (boleh berbeda-beda), tempatkan hotspot, dan
   tentukan tindakan yang benar.
3. Tentukan peserta bila skenario tidak dibuka untuk semua.
4. Simpan skenario.
5. Peserta membuka **Prosedur**, memilih skenario, lalu **Mulai simulasi**.
6. Setelah selesai, nilai dan status kelulusan muncul di **Run terakhir**.
7. Admin dapat mengunduh PDF hasil atau menghapus hasil yang tidak valid.

### 8.5 Menghubungkan scene

1. Buka **Tautan scene**.
2. Pilih scene asal.
3. Pilih **Tambah tautan dari [nama scene]**.
4. Pilih scene tujuan, arah panah, dan pandangan saat tiba.
5. Tempatkan pin pada panorama.
6. Simpan.
7. Ulangi dari scene tujuan bila perpindahan perlu dua arah.

### 8.6 Mengganti foto panorama

1. Buka **Scene** dan pilih scene.
2. Pilih **Ganti foto**.
3. Pilih panorama baru: JPG atau PNG, maksimal 50 MB, perbandingan 2:1.
4. Sesuaikan arah utara dan pandangan awal bila arah foto berubah.
5. Simpan.
6. Buka Viewer untuk memastikan tag, temuan, dan tautan masih berada di posisi yang benar.

**Perlu diingat:** posisi penanda disimpan sebagai arah derajat, bukan titik pada gambar. Bila
foto baru diambil dari arah yang berbeda, posisi penanda perlu disesuaikan.

### 8.7 Mengelola pengguna

1. Buka **Pengguna**.
2. Setujui permintaan akses yang masuk, atau tambahkan akun baru.
3. Tetapkan peran sesuai pekerjaan pengguna.
4. Saat ada pengguna yang keluar dari tim, hapus akunnya atau turunkan perannya.
5. Data temuan dan laporan yang pernah dibuat tetap tersimpan.

---

## 9. Nilai Proses dan Email Laporan

### 9.1 Melihat nilai proses

Nilai proses adalah angka kondisi operasi yang dikirim sistem pemantauan, misalnya tekanan,
suhu, atau laju alir. ATLAS menampilkan angka tersebut di panel tag pada Viewer dan di tabel
Tag peralatan.

Cara membacanya:

1. Buka Viewer dan klik hotspot tag, atau buka **Tag peralatan**.
2. Lihat bagian nilai proses.
3. Perhatikan angka, satuan, dan waktu pembaruan.
4. Bila angka diberi tanda peringatan merah, artinya angka tersebut sudah lama tidak diperbarui.
   Angka bisa saja masih benar, tetapi tidak lagi menggambarkan kondisi terkini.

**Perlu diingat:** angka diperbarui secara berkala, bukan setiap detik. Jeda pembaruan diatur
admin, mulai dari 5 detik sampai 1 jam. Tag tanpa titik PI tidak memiliki angka.

### 9.2 Mengirim laporan lewat email

1. Buka **Laporan**, lalu **Susun laporan**.
2. Pilih template dan cakupan, lalu periksa pratinjau.
3. Isi **Penerima**. Pisahkan beberapa alamat dengan koma.
4. **Lampirkan PDF** aktif secara bawaan. Matikan bila file tidak ingin ikut dikirim.
5. Pilih **Kirim email**.
6. Periksa tab **Riwayat** untuk memastikan email tercatat.

Saat **Lampirkan PDF** aktif, email juga menyertakan tautan unduh yang berlaku 30 hari. Tautan
ini dapat dibuka tanpa masuk aplikasi, jadi perlakukan seperti dokumen rahasia. Bila lampiran
dimatikan, email tidak memiliki tautan unduh.

### 9.3 Kalau nilai proses atau email bermasalah

| Yang terjadi | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| Angka proses tidak muncul | Tag belum dihubungkan ke titik PI, atau pengaturan belum lengkap. | Periksa titik PI pada tag; hubungi admin. |
| Semua angka kosong | Koneksi ke sistem pemantauan terputus. | Hubungi admin atau tim TI. |
| Angka tidak berubah | Jeda pembaruan sedang berjalan atau sumber data berhenti. | Tunggu satu siklus, lalu hubungi admin bila tetap. |
| Angka berwarna merah | Angka sudah lama tidak diperbarui. | Periksa sumber data; hubungi admin bila perlu. |
| Email tidak terkirim | Pengaturan email belum lengkap atau akun email bermasalah. | Hubungi admin; kegagalan tercatat sebagai **Gagal dikirim** di tab Riwayat. |
| Email masuk ke folder spam | Pengaturan email penerima. | Minta penerima menandai sebagai bukan spam. |
| Lampiran tidak ada | **Lampirkan PDF** dimatikan saat mengirim. | Kirim ulang dengan lampiran aktif. |
| Tautan unduh sudah tidak berlaku | Sudah lebih dari 30 hari. | Kirim ulang laporan. |

---

## 10. Penyimpanan, Batas, dan Keamanan

### 10.1 Di mana data disimpan

Seluruh data ATLAS disimpan di server aplikasi yang dikelola tim TI, bukan di komputer Anda.
Browser hanya menyimpan salinan sementara panorama agar pemuatan berikutnya lebih cepat.

Artinya:

- Anda dapat membuka ATLAS dari perangkat lain dan tetap melihat data yang sama.
- Membersihkan riwayat atau cache browser tidak menghapus data di server.
- Kehilangan perangkat tidak menghilangkan data aplikasi.

### 10.2 Batas ukuran file

Batas lengkap ada di [Bagian 4.3](#43-batas-ukuran-file). Ringkasnya:

- Panorama maksimal 50 MB.
- Foto temuan maksimal 8 MB dan video maksimal 25 MB, paling banyak 5 lampiran.
- Datasheet maksimal 20 MB dan harus PDF.
- Dokumen pustaka maksimal 20 MB per file.
- Penyimpanan bersama memiliki batas total. Bila penuh, unggahan baru akan ditolak dan admin
  perlu menghapus file lama atau meminta penambahan kapasitas.

### 10.3 Menjaga akun dan data

- Jangan membagikan kata sandi kepada siapa pun, termasuk rekan kerja. Setiap orang sebaiknya
  memakai akun sendiri.
- Keluar setelah memakai komputer bersama.
- Jangan meneruskan tautan unduh laporan kepada pihak yang tidak berhak.
- Laporkan segera bila melihat aktivitas yang tidak Anda kenali.
- Jangan mengunggah dokumen rahasia ke pustaka laporan tanpa izin.

Aplikasi sudah menjaga akun Anda dengan beberapa cara:

- Kata sandi tidak disimpan dalam bentuk terbaca.
- Satu akun hanya dapat aktif di satu perangkat pada satu waktu.
- Setelah beberapa kali salah kata sandi, percobaan masuk ditahan sementara.
- Hak akses diperiksa kembali setiap kali Anda membuka data, bukan hanya dari tampilan menu.

### 10.4 Tautan laporan publik

Saat **Lampirkan PDF** aktif saat mengirim, email laporan menyertakan tautan yang dapat dibuka
tanpa login dan berlaku 30 hari. Tautan ini memudahkan penerima membuka laporan, tetapi juga
berarti siapa pun yang memiliki tautan dapat mengunduhnya. Bila lampiran dimatikan, email tidak
memiliki tautan.

**Saran:** kirim hanya kepada penerima yang berhak, dan hindari meneruskan email laporan ke
grup pesan yang luas.

### 10.5 Apa yang ikut terhapus

| Tindakan | Yang ikut terhapus |
| --- | --- |
| Menghapus temuan | Temuan dan lampirannya. |
| Menghapus tag | Tag, datasheet lokal, dan tautan file yang tidak dipakai data lain. |
| Menghapus scene | Seluruh tag, temuan, lampiran, tautan masuk dan keluar, datasheet lokal, dan foto panorama pada scene tersebut. |
| Menghapus skenario | Skenario dan langkahnya. Hasil percobaan yang sudah tercatat tetap ada. |
| Menghapus akun | Akses akun. Temuan dan laporan yang pernah dibuat tetap ada. |

**Perlu diingat:** menghapus scene tidak dapat dibatalkan. Pastikan scene memang tidak diperlukan
sebelum menghapusnya.

### 10.6 Cadangan data

Pencadangan data dilakukan oleh tim TI di server. Anda tidak perlu menyalin file apa pun dari
komputer Anda. Bila memerlukan cadangan untuk keperluan audit atau serah terima, ajukan
permintaan melalui admin.

---

## 11. Pertanyaan yang Sering Diajukan

**Apakah ATLAS bisa dibuka dari ponsel?**
Bisa. Tampilan menyesuaikan ukuran layar. Namun panorama 360° dan tabel besar lebih nyaman
dilihat di tablet atau komputer.

**Mengapa menu Tag, Tautan, dan Scene tidak terlihat?**
Menu tersebut hanya tersedia untuk Kontributor dan Admin. Pengunjung tetap dapat melihat tag
dan tautan dari dalam Viewer.

**Mengapa nilai proses tidak muncul?**
Tag mungkin belum dihubungkan ke titik PI, atau pengaturan nilai proses belum lengkap. Hubungi
admin untuk memeriksa.

**Apa arti angka proses yang berwarna merah?**
Angka tersebut sudah lama tidak diperbarui. Nilainya mungkin masih benar, tetapi perlu
diverifikasi ke sumber data.

**Mengapa saya tiba-tiba keluar?**
Biasanya karena akun yang sama dipakai masuk di perangkat lain. Bisa juga karena admin mereset
kata sandi atau menghapus akun. Sesi tidak berakhir hanya karena Anda lama tidak memakai
aplikasi.

**Bagaimana cara mengganti kata sandi?**
Mintakan reset kepada admin melalui layar **Pengguna**. ATLAS belum menyediakan penggantian
kata sandi sendiri.

**Mengapa laporan tidak bisa dikirim lewat email?**
Pengaturan email mungkin belum lengkap atau akun email bermasalah. Periksa tab **Riwayat**,
lalu hubungi admin.

**Apakah hasil PDF sama dengan yang terlihat di pratinjau?**
Ya. Pratinjau, hasil cetak, PDF, pustaka, dan lampiran email memakai dokumen yang sama. PDF
dibuat dari teks asli, bukan tangkapan layar, sehingga isinya bisa dipilih dan dicari serta
tetap tajam saat diperbesar.

**Apakah resolusi PDF perlu dinaikkan?**
Tidak perlu. PDF tidak menyimpan gambar halaman, jadi tidak ada resolusi atau DPI yang bisa
diatur. Memperbesar tampilan tidak membuat huruf pecah, dan ukuran berkas tetap kecil.

**Mengapa tombol Simpan tidak menyimpan?**
Periksa pesan yang muncul di formulir. Penyebab umum adalah isian wajib yang kosong, angka di
luar rentang, atau penyimpanan bersama yang sudah penuh.

**Mengapa panorama lambat dibuka pertama kali?**
Panorama berukuran besar perlu diunduh terlebih dahulu. Setelah pernah dibuka, pemuatan
berikutnya lebih cepat karena tersimpan sementara di browser.

**Apakah menghapus scene menghapus temuannya?**
Ya. Seluruh tag, temuan, lampiran, tautan, dan datasheet pada scene tersebut ikut terhapus.

**Apakah hasil simulasi berubah bila skenario diedit?**
Tidak. Setiap percobaan menyimpan salinan skenario saat dimulai.

**Bagaimana cara mengubah peserta skenario?**
Admin membuka **Prosedur**, memilih **Ubah** pada skenario, lalu mengatur **Pengguna
terdaftar**. Kosongkan daftar agar semua pengguna dapat menjalankan.

**Mengapa saya tidak bisa menurunkan peran admin?**
Sistem melindungi admin aktif terakhir agar aplikasi selalu memiliki pengelola, dan akun Anda
sendiri tidak dapat diturunkan perannya. Tambahkan admin lain terlebih dahulu, lalu masuk dengan
akun admin tersebut untuk mengubah peran akun Anda.

**Apakah data hilang bila browser dibersihkan?**
Tidak. Yang hilang hanya salinan sementara panorama di browser. Data di server tetap aman.

**Bagaimana cara mencadangkan data?**
Ajukan kepada tim TI melalui admin. Pencadangan dilakukan di server.

**Apakah saya bisa mengubah data sebagai Pengunjung?**
Tidak. Pengunjung hanya dapat melihat data, menjalankan simulasi, mencetak, dan mengunduh PDF.

**Mengapa saya tidak menerima email laporan?**
Periksa folder spam terlebih dahulu. Bila tetap tidak ada, periksa tab **Riwayat** dan hubungi
admin untuk memastikan pengaturan email.

**Apakah aman membuka tautan laporan dari email?**
Aman selama email berasal dari ATLAS dan Anda memang menunggu laporan tersebut. Jangan
meneruskan tautan itu ke orang lain.

**Berapa lama saya bisa tetap masuk?**
Hingga 30 hari, selama browser tidak ditutup dan akun tidak dipakai di perangkat lain. Tidak ada
keluar otomatis karena tidak ada aktivitas.

---

## 12. Jika Ada Masalah

Mulailah dari gejalanya. Sebagian besar masalah dapat diselesaikan sendiri dengan memuat ulang
halaman, memeriksa koneksi, atau memperbaiki isian formulir.

### 12.1 Masuk dan akun

| Gejala | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| “Username atau password salah!” | Salah ketik atau akun belum ada. | Periksa huruf besar/kecil, lalu coba lagi. |
| “Terlalu banyak percobaan login gagal…” | Terlalu sering salah kata sandi. | Tunggu 15 menit, lalu coba lagi. |
| Halaman “Permintaan akses sedang ditinjau” | Akun belum disetujui. | Hubungi admin. |
| Halaman “Permintaan akses ditolak” | Permintaan ditolak. | Hubungi admin untuk peninjauan ulang. |
| Tiba-tiba keluar | Akun dipakai di perangkat lain atau direset admin. | Masuk kembali dan gunakan satu perangkat. |
| Tiba-tiba keluar setelah server dimulai ulang | Server ATLAS baru dinyalakan lagi. | Masuk lagi dengan akun Anda. |
| Pemberitahuan “Koneksi terputus” muncul | Jaringan ke server ATLAS terputus. | Sambungkan kembali jaringan, lalu masuk lagi. |
| “Sesi formulir kedaluwarsa” | Halaman terbuka terlalu lama. | Muat ulang halaman, lalu ulangi. |
| Menu tidak sesuai peran | Peran baru diubah admin. | Muat ulang halaman. |
| Tidak bisa menghapus admin terakhir | Sistem melindungi admin aktif terakhir. | Tambahkan admin lain terlebih dahulu. |

### 12.2 Halaman dan data

| Gejala | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| Halaman kosong atau terus memuat | Koneksi terputus atau server lambat. | Muat ulang halaman; periksa jaringan. |
| “Gagal memuat ringkasan” | Data belum dapat diambil dari server. | Pilih **Coba lagi**; hubungi admin bila berulang. |
| Data tidak berubah setelah disimpan | Tampilan belum dimuat ulang. | Pilih **Muat ulang** atau pindah halaman. |
| Pencarian tidak menemukan data | Ejaan berbeda atau data belum ada. | Coba ID persis; periksa ejaan. |
| Grafik kosong | Belum ada data. | Tambahkan scene, tag, atau temuan. |

### 12.3 Unggah file

| Gejala | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| “Format file tidak valid” | Format tidak didukung atau file rusak. | Gunakan format yang diminta. |
| “Ukuran file panorama maksimal 50 MB” | File terlalu besar. | Perkecil resolusi atau kompres foto. |
| Penyimpanan penuh | Batas penyimpanan bersama tercapai. | Hubungi admin untuk pembersihan atau penambahan kapasitas. |
| Datasheet gagal diunggah | Bukan PDF atau lebih dari 20 MB. | Gunakan PDF yang benar dan lebih kecil. |
| Video tidak terbaca | Format tidak didukung atau file rusak. | Gunakan MP4, WEBM, atau MOV yang valid. |
| File sudah diunggah tetapi tidak tampil | Tampilan belum diperbarui. | Muat ulang halaman. |

### 12.4 Viewer dan panorama

| Gejala | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| Panorama hitam atau kosong | Tampilan 3D browser diblokir, atau file foto hilang. | Izinkan tampilan 3D di browser; hubungi admin bila file hilang. |
| “File panorama scene ini tidak ditemukan” | Foto sudah dihapus atau berpindah. | Unggah ulang foto dari layar **Scene**. |
| Panorama lambat | Foto besar atau koneksi lambat. | Tunggu unduhan selesai; pemuatan berikutnya lebih cepat. |
| Hotspot tidak terlihat | Posisi penanda salah atau temuan sudah Selesai. | Periksa posisi penanda; temuan Selesai tidak tampil. |
| Peta tidak muncul | Tidak ada koneksi internet. | Hubungkan internet, atau isi koordinat manual. |
| Nilai proses tidak berubah | Jeda pembaruan atau sumber data berhenti. | Tunggu satu siklus; hubungi admin bila tetap. |

### 12.5 Nilai proses

| Gejala | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| **Uji koneksi** gagal | Alamat, akun, atau jaringan belum benar. | Periksa bersama tim TI. |
| Semua angka kosong | Tag tidak ditemukan di sistem pemantauan. | Periksa nama titik PI pada tag. |
| Sebagian angka kosong | Sebagian tag belum benar. | Perbaiki tag yang bermasalah. |
| Angka selalu bertanda lama | Sumber data berhenti atau waktu server berbeda. | Hubungi tim TI. |

### 12.6 Email laporan

| Gejala | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| **Kirim email uji** gagal | Pengaturan belum disimpan atau akun email salah. | Simpan pengaturan, lalu uji kembali. |
| Email masuk ke spam | Pengaturan email penerima. | Minta penerima menandai bukan spam. |
| Lampiran tidak ada | **Lampirkan PDF** belum dicentang. | Kirim ulang dengan centang aktif. |
| Penerima ditolak | Format alamat salah. | Perbaiki alamat, pisahkan dengan koma. |
| Tautan unduh kedaluwarsa | Sudah lebih dari 30 hari. | Kirim ulang laporan. |

### 12.7 Laporan dan PDF

| Gejala | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| PDF gagal dibuat | Browser kehabisan memori atau tab ditutup. | Tutup tab lain, lalu coba lagi. |
| Pratinjau kosong | Template belum memiliki bagian. | Minta admin menambahkan bagian ke template. |
| Cetak terpotong | Ukuran kertas atau margin browser tidak sesuai. | Pilih ukuran A4 dan margin bawaan. |
| Dokumen tidak muncul di pustaka | Penyimpanan gagal atau Anda bukan admin. | Periksa pesan di layar; hanya admin dapat menyimpan. |
| Email tercatat **Gagal dikirim** di Riwayat | Pengaturan email atau akun email bermasalah saat pengiriman. | Periksa pesan di layar, lalu hubungi admin. |

### 12.8 Simulasi prosedur

| Gejala | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| **Mulai simulasi** tidak aktif | Scene hilang atau skenario belum punya langkah. | Hubungi admin untuk memperbaiki skenario. |
| Titik langkah tidak muncul | Langkah belum ditempatkan di panorama. | Admin perlu memakai **Tempatkan di panorama**. |
| Nilai 0 | Tidak ada langkah wajib yang selesai. | Perhatikan instruksi dan urutan langkah. |
| Tidak lulus padahal nilai tinggi | Waktu habis. | Ulangi simulasi; minta admin menambah batas waktu bila perlu. |
| Tidak bisa menjalankan skenario | Anda belum terdaftar sebagai peserta. | Minta admin menambahkan Anda. |
| Hasil lama tidak berubah setelah skenario diedit | Setiap percobaan memakai salinan skenario. | Jalankan simulasi baru. |

### 12.9 Langkah pertama saat ada masalah

1. Pastikan Anda sudah masuk dan akun Anda aktif.
2. Muat ulang halaman. Banyak masalah selesai dengan langkah ini.
3. Periksa pesan yang muncul di layar, bukan hanya tombol yang tidak berfungsi.
4. Periksa koneksi jaringan Anda.
5. Coba dari browser lain untuk memastikan masalah bukan pada browser.
6. Tanyakan kepada rekan apakah masalah yang sama terjadi pada mereka.
7. Bila masalah berlanjut, hubungi bantuan dengan informasi di [Bagian 13](#13-hubungi-bantuan).

---

## 13. Hubungi Bantuan

> Bagian ini masih berupa contoh. Lengkapi alamat dan nomor kontak resmi organisasi sebelum
> buku panduan dibagikan kepada pengguna.

### 13.1 Kontak

| Kebutuhan | Hubungi |
| --- | --- |
| Akun, kata sandi, dan cara memakai aplikasi | `[email atau nomor helpdesk aplikasi]` |
| Server, jaringan, atau aplikasi tidak dapat dibuka | `[email atau nomor tim TI]` |
| Permintaan fitur atau perubahan tampilan | `[email pemilik produk]` |
| Dugaan kebocoran akun atau data | `[email atau nomor insiden]` |
| Jam layanan | `[hari dan jam]` |

### 13.2 Tingkat urgensi

| Tingkat | Kondisi | Contoh | Perkiraan respons |
| --- | --- | --- | --- |
| **Mendesak** | Aplikasi tidak dapat dipakai banyak orang. | Server mati, data tidak dapat disimpan. | `[mis. 1 jam]` |
| **Tinggi** | Fitur utama terganggu. | Viewer tidak dapat dibuka, laporan tidak terkirim. | `[mis. 4 jam kerja]` |
| **Sedang** | Sebagian pengguna atau fitur terdampak. | Satu akun tidak dapat masuk, satu tag salah. | `[mis. 1 hari kerja]` |
| **Rendah** | Pertanyaan atau permintaan kecil. | Panduan penggunaan, saran tampilan. | `[mis. 3 hari kerja]` |

### 13.3 Informasi yang perlu disiapkan

Agar masalah lebih cepat ditangani, siapkan:

1. Nama dan peran akun Anda.
2. Waktu kejadian: tanggal, jam, dan zona waktu.
3. Halaman tempat masalah terjadi.
4. Langkah yang Anda lakukan sebelum masalah muncul.
5. Pesan yang tampil di layar, disalin persis.
6. Tangkapan layar bila memungkinkan.
7. Nama dan versi browser.
8. Apakah masalah terjadi hanya pada Anda atau juga pada rekan lain.

### 13.4 Contoh pesan bantuan

```text
Judul     : Tidak bisa menyimpan temuan baru
Pelapor   : [nama, peran, nomor kontak]
Waktu     : [tanggal, jam, zona waktu]
Halaman   : Temuan
Langkah   : 1) Buka Temuan  2) Pilih Catat temuan  3) Isi judul dan deskripsi  4) Pilih Simpan
Kejadian  : Muncul pesan "Penyimpanan upload penuh"
Harapan   : Temuan tersimpan
Browser   : [nama dan versi]
Dampak    : [hanya saya / beberapa rekan]
Lampiran  : [tangkapan layar]
```

### 13.5 Kalau curiga akun dibobol

1. Jangan membagikan tautan atau tangkapan layar yang memuat alamat unduh laporan.
2. Segera hubungi kontak insiden.
3. Minta admin mereset kata sandi akun Anda.
4. Catat waktu, perangkat, dan hal mencurigakan yang Anda lihat.
5. Bila memungkinkan, jangan menutup browser agar bukti di layar tidak hilang sebelum tim TI
   memeriksa.

---

## 14. Tentang Manual

| Informasi | Keterangan |
| --- | --- |
| Versi aplikasi | 15.7.1 |
| Tanggal dokumen | 14 November 2026 |
| Versi manual | 1.0 |
| Pengguna sasaran | Admin, Kontributor, dan Pengunjung |

Manual ini menjelaskan cara memakai aplikasi. Hal-hal teknis seperti pemasangan server,
pencadangan, dan pemeliharaan jaringan dikelola tim TI dan tidak dibahas di sini agar panduan
tetap mudah diikuti.

Bila ada fitur baru atau perubahan aturan, bagian yang terkait akan diperbarui. Sampaikan
masukan atau bagian yang membingungkan melalui kontak bantuan agar manual ini semakin mudah
dipahami.

---

*Buku panduan ini disusun untuk pengguna ATLAS 3SIXTY, bukan untuk teknisi. Istilah di layar
tetap dipertahankan agar mudah dicocokkan saat memakai aplikasi.*

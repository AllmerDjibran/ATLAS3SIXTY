# Buku Panduan Admin ATLAS 3SIXTY

| Informasi | Keterangan |
| --- | --- |
| Nama aplikasi | ATLAS 3SIXTY |
| Versi aplikasi | 17.3.1 |
| Tanggal dokumen | 25 Desember 2026 |
| Untuk | Admin ATLAS 3SIXTY |
| Isi | Panduan memakai seluruh fitur aplikasi ditambah pengelolaan akun, pengaturan, dan pelaporan |
| Versi manual | 5.5 |

---

## Daftar Isi

- [1. Pengantar](#1-pengantar)
   - [1.1 Apa itu ATLAS 3SIXTY](#11-apa-itu-atlas-3sixty)
   - [1.2 Tiga peran pengguna](#12-tiga-peran-pengguna)
   - [1.3 Isi buku ini](#13-isi-buku-ini)
   - [1.4 Halaman yang Anda pakai](#14-halaman-yang-anda-pakai)
   - [1.5 Cara membaca buku ini](#15-cara-membaca-buku-ini)
   - [1.6 Yang perlu disiapkan](#16-yang-perlu-disiapkan)
- [2. Penjelasan](#2-penjelasan)
   - [2.1 Istilah penting](#21-istilah-penting)
   - [2.2 Akun, status, dan sesi](#22-akun-status-dan-sesi)
   - [2.3 Siapa boleh melakukan apa](#23-siapa-boleh-melakukan-apa)
   - [2.4 Layar utama dan pencarian](#24-layar-utama-dan-pencarian)
   - [2.5 Bagaimana data saling terhubung](#25-bagaimana-data-saling-terhubung)
   - [2.6 Batas file dan penyimpanan](#26-batas-file-dan-penyimpanan)
   - [2.7 Nilai proses dan email laporan](#27-nilai-proses-dan-email-laporan)
   - [2.8 Menjaga akun dan data](#28-menjaga-akun-dan-data)
- [3. Tutorial](#3-tutorial)
   - [3.1 Masuk, keluar, dan mengenal Dashboard](#31-masuk-keluar-dan-mengenal-dashboard)
   - [3.2 Menjelajah panorama di 360° Viewer](#32-menjelajah-panorama-di-360-viewer)
   - [3.3 Mencari tag, scene, atau temuan](#33-mencari-tag-scene-atau-temuan)
   - [3.4 Membaca dan menyaring Temuan](#34-membaca-dan-menyaring-temuan)
   - [3.5 Membaca nilai proses di panel tag](#35-membaca-nilai-proses-di-panel-tag)
   - [3.6 Membuka dokumen laporan yang tersimpan](#36-membuka-dokumen-laporan-yang-tersimpan)
   - [3.7 Mencatat dan memperbarui temuan](#37-mencatat-dan-memperbarui-temuan)
   - [3.8 Menambah dan merawat tag peralatan](#38-menambah-dan-merawat-tag-peralatan)
   - [3.9 Membuat tautan antar-scene](#39-membuat-tautan-antar-scene)
   - [3.10 Membuat dan merawat scene](#310-membuat-dan-merawat-scene)
   - [3.11 Menyusun laporan, mencetak, dan mengunduh PDF](#311-menyusun-laporan-mencetak-dan-mengunduh-pdf)
   - [3.12 Mengirim laporan lewat email](#312-mengirim-laporan-lewat-email)
   - [3.13 Menyimpan laporan dan mengelola isinya](#313-menyimpan-laporan-dan-mengelola-isinya)
   - [3.14 Menjalankan simulasi Prosedur](#314-menjalankan-simulasi-prosedur)
   - [3.15 Membuat skenario simulasi](#315-membuat-skenario-simulasi)
   - [3.16 Mengelola akun pengguna](#316-mengelola-akun-pengguna)
   - [3.17 Mengatur nilai proses dan email laporan](#317-mengatur-nilai-proses-dan-email-laporan)
   - [3.18 Membaca log aktivitas](#318-membaca-log-aktivitas)
- [4. Bantuan dan Penanganan Masalah](#4-bantuan-dan-penanganan-masalah)
   - [4.1 Langkah pertama saat ada masalah](#41-langkah-pertama-saat-ada-masalah)
   - [4.2 Masalah umum dan solusinya](#42-masalah-umum-dan-solusinya)
   - [4.3 Arti kode error](#43-arti-kode-error)
   - [4.4 Menghubungi bantuan](#44-menghubungi-bantuan)
   - [4.5 Jika curiga akun dibobol](#45-jika-curiga-akun-dibobol)

## 1. Pengantar

### 1.1 Apa itu ATLAS 3SIXTY

ATLAS 3SIXTY adalah aplikasi web untuk melihat dan merawat lokasi Pertamina HSC RU
Balikpapan tanpa harus datang ke tempatnya. Lokasi dipotret dengan kamera 360°, lalu foto itu
diputar dan dijelajahi seperti sedang berdiri di sana.

Di dalam panorama Anda dapat membaca keterangan peralatan dan nilai proses terbaru, melihat
temuan lapangan beserta foto dan videonya, berpindah antararea, membaca laporan, dan menjalankan
simulasi prosedur. Data lapangan dan laporan disimpan di server ATLAS, sehingga dapat dibuka dari
komputer, tablet, atau ponsel.

### 1.2 Tiga peran pengguna

| Peran | Pekerjaan utama |
| --- | --- |
| **Visitor** | Melihat panorama, temuan, dan laporan; mencetak atau mengunduh PDF; menjalankan simulasi. Tidak mengubah data. |
| **Contributor** | Semua yang dapat dilakukan **Visitor**, ditambah mencatat temuan, merawat tag, tautan, scene, dan mengirim laporan lewat email. |
| **Admin** | Semua yang dapat dilakukan **Contributor**, ditambah mengelola akun, pengaturan, template laporan, skenario simulasi, dan membaca log aktivitas. |

Satu orang memakai satu peran. Peran ditentukan oleh Admin, dan menu yang tampil menyesuaikan
peran tersebut.

### 1.3 Isi buku ini

| Bagian | Isinya |
| --- | --- |
| **1. Pengantar** | Gambaran aplikasi, peran, halaman yang dipakai, dan hal yang perlu disiapkan. |
| **2. Penjelasan** | Istilah, akun dan sesi, hak akses, susunan layar, hubungan antarfitur, serta batas file. |
| **3. Tutorial** | Langkah demi langkah memakai setiap fitur, dari masuk sampai membuat laporan dan simulasi. |
| **4. Bantuan** | Langkah awal saat bermasalah, masalah umum, arti kode error, dan cara menghubungi bantuan. |

Setiap tutorial dapat diikuti sendiri-sendiri. Bila baru pertama kali memakai ATLAS, mulailah dari
Tutorial 3.1, lalu lanjutkan sesuai pekerjaan Anda.

### 1.4 Halaman yang Anda pakai

Halaman berikut tersedia untuk semua peran.

| Halaman | Gunanya |
| --- | --- |
| **Dashboard** | Melihat kondisi keseluruhan dan temuan yang perlu segera ditindak. |
| **360° Viewer** | Menjelajah panorama, membaca tag dan temuan, serta melihat nilai proses. |
| **Observations** | Mencari, menyaring, dan membaca catatan kondisi lapangan. |
| **Reports** | Menyusun laporan dari data yang ada, lalu mencetak atau mengunduh PDF. |
| **Procedures** | Menjalankan simulasi prosedur dan melihat hasilnya. |

Halaman berikut hanya terlihat untuk **Contributor** dan **Admin**.

| Halaman | Gunanya |
| --- | --- |
| **Equipment tags** | Menyimpan keterangan alat, datasheet, dan hubungan ke nilai proses. |
| **Scene links** | Membuat “pintu” perpindahan antarpanorama. |
| **Scenes** | Mengelola foto panorama, lokasi, arah utara, dan pandangan awal. |

Halaman berikut hanya terlihat untuk **Admin**.

| Halaman | Gunanya |
| --- | --- |
| **Users** | Menyetujui, menambah, mengubah, dan menghapus akun. |
| **Activity log** | Membaca jejak audit kegiatan pengguna dan mengekspor catatannya. |
| **Settings** | Menghubungkan nilai proses PI dan email laporan. |

Pengunjung tetap dapat membuka tag dan tautan dari dalam Viewer, walaupun menunya tidak tampil.

### 1.5 Cara membaca buku ini

- Nama menu, tombol, dan kolom isian ditulis **tebal**, persis seperti yang terlihat di layar.
- Langkah kerja ditulis bernomor dan dijalankan dari atas ke bawah.
- Tulisan **Perlu diingat** berisi hal yang mudah terlewat.
- Kolom isian yang wajib diisi ditandai bintang merah (*). Pada formulir yang memakai
  panorama, titik penanda juga wajib ditentukan sebelum menyimpan.
- Tanda “—” pada tabel berarti tindakan tersebut tidak tersedia untuk peran itu.
- Istilah asing dijelaskan dengan bahasa sehari-hari di Bagian 2.1.

### 1.6 Yang perlu disiapkan

1. **Akun yang sudah disetujui.** Akun baru harus disetujui Admin sebelum dapat dipakai.
2. **Alamat ATLAS** dari Admin, misalnya alamat intranet perusahaan.
3. **Browser terbaru:** Chrome, Edge, Firefox, atau Safari. Layar minimal selebar 360 piksel.
4. **Koneksi ke server ATLAS.** Internet hanya diperlukan untuk peta di layar Scene dan Viewer.
5. **Untuk Contributor dan Admin:** file foto panorama, datasheet, atau lampiran yang akan
   diunggah. Batas ukurannya ada di Bagian 2.6.

---

## 2. Penjelasan

### 2.1 Istilah penting

| Istilah | Arti sederhana |
| --- | --- |
| **Scene** | Satu foto panorama 360° dari satu titik lokasi, lengkap dengan nama, area, dan koordinat. |
| **Panorama** | Foto 360° yang dapat diputar ke segala arah. |
| **Hotspot** | Bulatan atau ikon yang dapat diklik di dalam panorama. |
| **Equipment tags** | Label pada sebuah benda di panorama, misalnya pompa atau valve. |
| **Observations** | Catatan kondisi yang perlu diperhatikan, misalnya kebocoran atau pagar rusak. |
| **Scene links** | Panah di dalam panorama yang membawa Anda ke scene lain. |
| **Nilai proses** atau **PI** | Angka kondisi operasi dari sistem pemantauan, misalnya tekanan atau suhu. |
| **Basi** | Nilai proses yang sudah lama tidak diperbarui sehingga tidak menggambarkan kondisi terkini. |
| **Skenario** | Satu latihan prosedur berisi langkah, batas waktu, dan aturan penilaian. |
| **Run** | Satu kali percobaan simulasi, lengkap dengan skor dan status lulus. |
| **Report templates** | Susunan bagian yang menjadi kerangka satu laporan. |
| **Scope group** | Pilihan scene yang membatasi isi laporan. |
| **Document library** | Tempat menyimpan file laporan di dalam aplikasi. |

### 2.2 Akun, status, dan sesi

Setiap akun memiliki status. Status menentukan apakah Anda dapat masuk dan apa yang terlihat.

| Status | Arti | Yang Anda lihat |
| --- | --- | --- |
| **Pending approval** | Pendaftaran belum disetujui Admin. | Halaman pemberitahuan, tanpa menu aplikasi. |
| **Approved** | Akun sudah disetujui. | Seluruh menu sesuai peran. |
| **Rejected** | Permintaan akses ditolak. | Halaman pemberitahuan; tidak dapat masuk. |

Akun yang dibuat Admin lewat layar **Users** langsung aktif.

Sesi ATLAS berlaku hingga 30 hari selama browser tidak ditutup. Tidak ada keluar otomatis karena
lama tidak memakai aplikasi. Sesi berakhir bila Anda memilih **Sign out**, menutup seluruh jendela
browser, akun dipakai masuk di perangkat lain, Admin mereset kata sandi atau menghapus akun,
server dinyalakan ulang, atau koneksi ke server terputus.

**Perlu diingat:** satu akun hanya aktif di satu perangkat. Bila akun dipakai di perangkat lain,
perangkat sebelumnya otomatis keluar. Jangan memakai satu akun bersama-sama.

**Mengatur akun sendiri.** Menu titik tiga (**⋮**) di samping nama Anda membuka tiga pilihan:
**Account settings**, **Help**, dan **Sign out**. **Help** mengunduh buku panduan untuk peran Anda
dalam format Word (DOCX); buku ini hanya bisa diunduh setelah masuk. Di **Account settings** Anda dapat mengganti nama pengguna,
mengunggah foto profil (JPG, PNG, atau WEBP maksimal 2 MB), menghapus foto profil, dan mengganti
kata sandi. Untuk mengganti kata sandi, masukkan dulu kata sandi sekarang; setelah cocok barulah
dua kolom kata sandi baru muncul. Nama baru langsung berlaku untuk masuk dan tampil di sidebar;
mengubah kata sandi tidak mengeluarkan sesi yang sedang Anda pakai.

**Forgot password.** Di layar masuk pilih **Forgot password?**, isi nama pengguna, lalu pilih
**Request password reset**. Permintaan muncul di halaman **Users** milik Admin. Setelah mengirim,
layar menampilkan pesan **Request sent. An admin will set a new password and share it with you.**
Admin akan mereset kata sandi dan menyampaikannya lewat saluran yang aman.

### 2.3 Siapa boleh melakukan apa

| Kegiatan | Visitor | Contributor | Admin |
| --- | :---: | :---: | :---: |
| Melihat Dashboard, Viewer, Observations, Reports, Procedures | Ya | Ya | Ya |
| Mengubah nama, foto profil, dan kata sandi sendiri | Ya | Ya | Ya |
| Menjalankan simulasi | Ya | Ya | Ya |
| Mencetak dan mengunduh PDF laporan | Ya | Ya | Ya |
| Mencatat dan mengubah temuan | — | Ya | Ya |
| Mengubah tag, tautan, dan scene | — | Ya | Ya |
| Mengirim laporan lewat email | — | Ya | Ya |
| Menyimpan laporan ke Document library | — | Ya (lewat **Attach PDF**) | Ya |
| Mengatur template, bagian, dan grup laporan | — | — | Ya |
| Mengatur skenario simulasi dan menghapus hasil | — | — | Ya |
| Membaca Activity log dan mengekspor CSV | — | — | Ya |
| Membuka halaman Users dan Settings | — | — | Ya |

Contributor menyimpan laporan ke Document library secara otomatis saat mengirim email dengan
**Attach PDF** aktif; tombol **Save to library** hanya ada untuk Admin.

Tombol yang tidak boleh dipakai disembunyikan atau dinonaktifkan. Bila peran Anda diubah Admin,
muat ulang halaman agar menu menyesuaikan.

### 2.4 Layar utama dan pencarian

Setelah masuk, Anda berada di halaman **Dashboard**. Susunan layar selalu sama:

- **Menu kiri** untuk berpindah halaman, dikelompokkan menjadi **Field data**, **Reporting**, dan
  **Admin**. Angka di samping **Observations** menunjukkan temuan yang belum selesai.
- **Nama dan peran** di kiri bawah, dengan **Account menu** (**⋮**) untuk membuka
  **Account settings**, **Help** (buku panduan DOCX), dan **Sign out**. Di tablet tombol itu berada di deretan ikon; di ponsel
  berada di dalam menu yang dibuka lewat **☰**.
- **Kotak pencarian** di atas untuk mencari tag, scene, atau temuan. Tekan **Ctrl + K** untuk
  langsung menuju kotak itu.
- **Sakelar tema** di kanan atas untuk mengganti tampilan terang atau gelap. Kedua tema memakai aksen biru untuk tombol utama, menu aktif, dan tautan.
- **Tombol menu** di ponsel untuk membuka menu kiri yang tersembunyi.

Hasil pencarian langsung membuka yang Anda cari: tag disorot di Viewer, scene dibuka di Viewer,
dan temuan dibuka di layar **Observations**.

Setiap daftar pilihan (dropdown), baik di formulir maupun di filter, dapat diketik. Ada dua cara
mencari pilihan:

- **Ketik** sebagian nama di kotaknya. Daftar langsung menyempit ke pilihan yang mengandung
  ketikan itu, tanpa membedakan huruf besar dan kecil.
- **Gulir**: klik kotaknya atau panah di ujungnya untuk membuka seluruh daftar, lalu gulir.

Ketikan langsung menyorot pilihan pertama yang cocok. Tekan Enter atau Tab untuk memilihnya,
pindahkan sorotan dengan tombol panah atas/bawah, atau klik pilihan lain. Saat daftar tertutup,
Enter membukanya; Enter tidak pernah menyimpan formulir. Esc menutup daftar tanpa mengubah
pilihan. Hanya pilihan dari daftar yang diterima: bila Anda keluar dari kotak dengan cara lain,
teks yang sama persis dengan salah satu pilihan dipakai, sedangkan teks lain dikembalikan ke
pilihan sebelumnya. Bila tidak ada yang cocok, daftar menampilkan **No matches**. Daftar berikon, seperti **Type** temuan, **Icon** tag,
dan **Arrow direction** tautan, menampilkan gambar ikonnya di daftar dan di dalam kotak.

Saat membuka halaman atau memuat ulang data, ATLAS menampilkan roda pemuat di tengah layar
sampai data siap. Bilah judul di setiap kartu memakai latar abu-abu seperti navbar agar batas
antarbagian mudah dikenali. Ukuran teks antarmuka terkecil 13 px (isi laporan A4 memakai ukuran
kertas sendiri) dan warna teks sekunder dibuat cukup kontras agar nyaman dibaca dalam sesi panjang.

Di **Scene links**, **Scene**, **Reports**, dan **Procedures**, memilih data atau mengubah
pencarian hanya memperbarui daftar, detail, atau pratinjau yang berkaitan. Setelah menyimpan
atau menghapus, bagian yang berubah diperbarui tanpa membuka ulang seluruh halaman.
Kotak pencarian dan bagian lain yang tidak sedang diganti tetap di tempatnya. Memilih data
lain tetap mengganti isian detail; simpan perubahan yang diperlukan sebelum berpindah data.

ATLAS menyesuaikan susunan layar dengan perangkat yang Anda pakai:

- **Komputer atau laptop** — menu kiri terbuka penuh, dan daftar serta detail tampil
  berdampingan. Roda mouse atau touchpad menggulir halaman, termasuk saat penunjuk berada di
  atas daftar atau tabel; tabel yang lebar tetap dapat digeser mendatar.
- **Tablet** — menu kiri menyusut menjadi deretan ikon. Ketuk ikon untuk berpindah halaman.
- **Ponsel** — menu disembunyikan di balik tombol **☰** di kiri atas. Saat menu dibuka, sisa
  layar meredup; ketuk area gelap itu untuk menutup menu. Di **360° Viewer**, panorama berada
  di atas dan panel detail di bawahnya. Formulir menjadi satu kolom, dan tabel yang lebar dapat
  digeser ke samping.

Di ponsel, ATLAS mengikuti tinggi layar yang benar-benar tersedia. Bilah status di atas serta
tombol navigasi gesture maupun tombol fisik di bawah tidak lagi menutup tombol atau baris
terakhir halaman. Menggeser ke atas atau ke bawah tepat di atas tabel yang bisa digeser ke
samping tetap menggulir halaman; geseran mendatar pada tabel hanya menggeser tabel itu.

Mulai versi ini ATLAS di ponsel digambar pada kanvas yang lebih lebar daripada layar, lalu
browser mengecilkannya sehingga tampilan terasa seperti **zoom sekitar 67 persen**. Isi halaman
jadi lebih lega, kartu ringkasan muat berdampingan, dan tabel tidak perlu banyak digeser. Teks
serta tombol tetap terbaca karena ukurannya ikut menyesuaikan. Ponsel kecil mendapat skala
sedikit lebih kecil (sekitar 59 persen) dan ponsel besar sekitar 70 persen. Anda tetap dapat
mencubit layar untuk memperbesar bagian tertentu. Komputer dan tablet tidak berubah; di sana
tampilan tetap 100 persen.

### 2.5 Bagaimana data saling terhubung

- Satu **scene** menjadi tempat menempelnya tag, temuan, dan tautan.
- **Tag** menyimpan keterangan alat dan dapat dihubungkan ke **nilai proses PI**.
- **Observations** muncul sebagai hotspot di Viewer dan masuk ke laporan.
- **Scene links** menghubungkan panorama satu dengan lainnya.
- **Reports** mengambil data dari scene, tag, dan temuan yang dipilih.
- **Procedures** memakai scene dan titik di panorama sebagai lokasi langkah simulasi.

Karena saling terhubung, satu perubahan dapat terlihat di beberapa tempat. Misalnya, temuan baru
langsung tampil di Viewer, Dashboard, layar **Observations**, dan laporan berikutnya.

### 2.6 Batas file dan penyimpanan

| Jenis file | Batas |
| --- | --- |
| Foto panorama scene | 50 MB, JPG atau PNG, panorama penuh dengan perbandingan 2:1 |
| Foto lampiran temuan | 8 MB per foto |
| Video lampiran temuan | 25 MB per video |
| Lampiran per temuan | Paling banyak 5 foto atau video |
| Datasheet tag | 20 MB, harus PDF |
| Dokumen pustaka laporan | 20 MB per file: PDF, CSV, XLSX, TXT, atau DOCX |
| Total penyimpanan bersama | 2048 MB |
| Tautan unduh laporan lewat email | Berlaku 30 hari |

Bila file ditolak, biasanya ukuran atau formatnya tidak sesuai. Baca pesan di layar sebelum
mencoba lagi.

### 2.7 Nilai proses dan email laporan

**Nilai proses** adalah angka kondisi operasi dari sistem pemantauan PI. Angka ini tampil di panel
tag pada Viewer dan di tabel **Equipment tags**. Nilai diperbarui berkala, bukan setiap detik.
Angka berwarna merah berarti sudah lama tidak diperbarui; nilainya bisa masih benar, tetapi tidak
mencerminkan kondisi terkini.

**Report email** dikirim memakai server email yang diatur Admin. Saat **Attach PDF** aktif,
email menyertakan tautan unduh yang berlaku 30 hari dan dapat dibuka tanpa masuk aplikasi. Siapa
pun yang memiliki tautan itu dapat mengunduh laporan, jadi kirim hanya kepada penerima yang
berhak.

### 2.8 Menjaga akun dan data

- Jangan membagikan kata sandi; setiap orang memakai akun sendiri.
- Jangan memuat ulang halaman berulang kali dengan cepat. Aplikasi membatasi permintaan data agar server tetap melayani semua orang: 10 permintaan per menit untuk tiap jenis data, dan 10 permintaan per menit untuk nilai PI. Bila batas tercapai, layar menampilkan “Too many request. Please wait for N seconds” (**E-104**) atau pesan nilai PI (**E-512**). Tunggu sampai hitungan selesai, lalu pilih **Try again** satu kali.
- Pilih **Sign out** setelah memakai komputer bersama.
- Jangan meneruskan tautan unduh laporan kepada pihak yang tidak berhak.
- Laporkan aktivitas yang tidak Anda kenali kepada Admin.
- Ingat bahwa sebagian penghapusan bersifat permanen.

| Tindakan | Yang ikut terhapus |
| --- | --- |
| Menghapus temuan | Temuan, lampirannya, dan riwayat statusnya. |
| Menghapus tag | Tag, datasheet lokal, dan tautan file yang tidak dipakai data lain. |
| Menghapus scene | Seluruh tag, temuan, lampiran, tautan, datasheet, dan foto panorama pada scene itu. |
| Menghapus skenario | Skenario dan langkahnya; hasil percobaan tetap ada. |
| Menghapus akun | Akses akun; temuan dan laporan yang pernah dibuat tetap ada. |

---

## 3. Tutorial

Bagian ini berisi latihan memakai fitur. Semua tutorial dimulai dari halaman yang disebutkan, dan
Anda dapat berhenti di antaranya tanpa kehilangan data yang sudah disimpan.

### 3.1 Masuk, keluar, dan mengenal Dashboard

**Prasyarat:** alamat aplikasi dan akun aktif sudah disiapkan (1.6).

1. Buka alamat ATLAS yang diberikan Admin.
2. Isi **Username** dan **Password**, lalu pilih **Sign in**. Kedua kolom tampil dengan
   bentuk yang sama; tombol **Show** di dalam kolom kata sandi memperlihatkan isinya bila
   Anda perlu memeriksa ketikan.
3. Bila akun aktif, aplikasi membuka halaman **Dashboard**.
4. Perhatikan kotak angka di bagian atas: **Panorama scenes**, **Equipment tags**, **Observations**,
   **Active users**, **Saved documents**, **Scenarios**, **Average simulation score**, dan **Report items**.
   **Active users** menghitung akun yang disetujui dan memakai aplikasi dalam 15 menit terakhir.
   Admin juga melihat pembandingnya, yaitu jumlah akun yang disetujui (sama dengan **Approved accounts** di **Users**).
5. Baca bagian **Needs action** untuk melihat temuan terdekat tenggat. Klik judul temuan pada
   salah satu baris untuk membuka temuan itu di Viewer, atau pilih **See all observations**.
6. Pilih **Reload** bila data berubah dari perangkat lain.
7. Untuk membuka akun sendiri, pilih titik tiga (**⋮**) di samping nama Anda, lalu pilih
   **Account settings**. Untuk keluar, pilih **Sign out** pada menu yang sama.
8. Di **Account settings**, ubah **Username** lalu pilih **Save username**; nama baru langsung
   tampil di sidebar. Pilih **Upload photo** untuk mengganti foto profil atau **Remove photo** untuk
   kembali memakai inisial nama.
9. Untuk mengganti kata sandi, pilih **Change password**, isi **Current password**, lalu pilih
   **Confirm**. Setelah cocok, isi **New password** dan **Repeat new password**, lalu
   pilih **Save password**. Kata sandi baru minimal 8 karakter, minimal 4 karakter berbeda,
   dan tidak sama dengan nama pengguna.

**Perlu diingat:** bila akun masih menunggu persetujuan, yang tampil adalah halaman pemberitahuan.
Hubungi Admin agar permintaan Anda disetujui. Pilih **Check again** untuk melihat keputusan Admin;
bila sudah disetujui, aplikasi langsung terbuka.

**Bila lupa kata sandi:** pada layar masuk pilih **Forgot password?**. Kolom yang tampil hanya
**Username**. Isi nama pengguna, lalu pilih **Request password reset**. Setelah itu layar
menampilkan **Request sent. An admin will set a new password and share it with you.** Permintaan
masuk ke halaman **Users** milik Admin (3.16); Admin menyetel kata sandi baru lalu
menyampaikannya kepada Anda. Hubungi Admin bila perlu dipercepat.
Anda dapat kembali ke layar masuk lewat **Back to sign in**.

**Bila belum punya akun:** buka halaman masuk, pilih tab **Request access**, isi **Username**,
**Password**, dan **Repeat password**, lalu pilih **Send request**. Permintaan masuk ke
daftar Admin dan harus disetujui sebelum Anda dapat masuk (3.16). Anda belum bisa
memakai aplikasi selama permintaan masih menunggu.

### 3.2 Menjelajah panorama di 360° Viewer

**Prasyarat:** sudah masuk (3.1) dan scene dengan foto panorama sudah dibuat (3.10); untuk berpindah lewat peta, scene perlu koordinat dan tautan (3.9).

1. Pilih **360° Viewer** pada menu kiri.
2. Pilih scene dari pilihan di atas panorama atau dari peta **Position in area**.
3. Seret panorama dengan mouse, atau geser dengan jari, untuk melihat ke segala arah.
4. Gunakan tombol perbesar, perkecil, dan layar penuh di kiri bawah panorama bila perlu.
   Ketiga tombol diletakkan tepat di atas pita horizon sehingga tidak tertutup pita itu,
   baik di komputer maupun di ponsel.
5. Klik pita horizon untuk memutar pandangan ke arah mata angin tertentu.
6. Klik hotspot untuk membuka panel di kanan:
   - **Tag** menampilkan nomor tag, keterangan alat, datasheet, dan nilai proses.
   - **Observations** menampilkan status, PIC, tenggat, deskripsi, serta foto dan video. Penanda temuan
     di panorama memakai ikon sesuai jenisnya. Warna titik status di daftar **Observations in this scene**:
     biru untuk **Open**, kuning untuk **In progress**, dan hijau untuk **Closed**. Tanda
     berbentuk belah ketupat pada pita horizon juga mengikuti warna status itu, sehingga arah
     temuan **Open** tampak biru dan **In progress** kuning.
     Foto dan video tampil sebagai gambar kecil di bawah keterangan. Pilih salah satu untuk
     melihatnya berukuran besar; pada penampil besar tersedia **Previous**, **Next**,
     dan **Close**.
     Daftar **Observations in this scene** menampilkan lima temuan sekaligus. Bila jumlahnya lebih,
     daftar bergulir sendiri sehingga peta **Position in area** di bawahnya tidak terdorong.
   - **Link** tampil sebagai lingkaran putih berisi panah yang menunjuk ke arah yang dipilih pada
     **Arrow direction** (maju, kiri, kanan, mundur, atau serong), dengan nama tautan di bawahnya.
     Klik lingkaran atau namanya untuk langsung pindah ke scene tujuan; panel tidak terbuka.
7. Bila scene memiliki koordinat, klik scene lain pada peta **Position in area** untuk berpindah.

Saat pertama dibuka, panorama diunduh lebih dulu dan muncul tulisan “Downloading panorama…”. Setelah
pernah dibuka, pemuatan berikutnya lebih cepat karena salinan sementara disimpan di browser.

### 3.3 Mencari tag, scene, atau temuan

**Prasyarat:** sudah masuk (3.1) dan sudah ada data yang dapat dicari; tag dan scene dibuka di Viewer (3.2), temuan di layar Temuan (3.4).

1. Tekan **Ctrl + K**, atau klik kotak pencarian di bagian atas.
2. Ketik nomor tag, ID scene, judul scene, atau judul temuan.
3. Pilih hasil yang muncul.
4. Tag dan scene terbuka di Viewer; temuan terbuka di layar **Observations** dengan baris yang disorot.

Bila tidak ada hasil, periksa ejaan atau gunakan ID yang persis, misalnya `TK-04` atau nomor tag
lengkap.

### 3.4 Membaca dan menyaring Temuan

**Prasyarat:** sudah masuk (3.1) dan temuan sudah dicatat (3.7).

1. Pilih **Observations** pada menu kiri.
2. Pilih tab **Not closed**, **Overdue**, **Closed**, atau **All**.
3. Persempit daftar dengan pilihan **All areas**, **All scenes**, **All types**, atau kotak
   pencarian yang bertuliskan **Search title, ID, scene, or PIC**.
4. Klik satu baris untuk membuka panel detail di kanan.
5. Di panel detail, pilih **View in Viewer** untuk melihat lokasi temuan di panorama.
6. Pilih **Download CSV** bila daftar perlu diolah di Excel. Isi CSV mengikuti filter yang aktif
   dan memuat kolom **Found at** (waktu temuan ditemukan). Kolom waktu **Found at** dan
   **Recorded at** memakai jam lokal, sama dengan yang tampil di layar.
7. Bila tidak ada temuan yang cocok, pilih **Clear filters** untuk menghapus semua filter dan
   kembali ke daftar lengkap.

Di ponsel, panel detail tampil di atas tabel daftar temuan sehingga Anda tidak perlu menggulir
melewati daftar untuk membaca detail. Di komputer, bila isi panel lebih tinggi daripada layar,
panel detail bergulir sendiri tanpa menggeser daftar di sebelahnya. Roda mouse tetap menggeser
panel meski penunjuk berada di atas lampiran atau **Status history**; daftar yang sudah mencapai
ujung meneruskan gulir ke panel.

Temuan lewat tenggat ditandai merah dan muncul di **Needs action** pada **Dashboard**. Temuan
**Closed** tidak dihitung aktif dan tidak tampil sebagai hotspot di Viewer. Status ditandai warna
yang sama di seluruh aplikasi: **Open** biru, **In progress** kuning, dan **Closed** hijau.
Ikon di depan judul menunjukkan jenis temuan.

Panel detail membedakan dua waktu: **Found** adalah tanggal dan jam temuan ditemukan di lapangan,
sedangkan **Recorded** adalah siapa dan kapan temuan dimasukkan ke ATLAS. Keduanya bisa berbeda
bila temuan baru dicatat keesokan harinya. Panel temuan di **360° Viewer** juga menampilkan
**Found**.

### 3.5 Membaca nilai proses di panel tag

**Prasyarat:** sudah masuk (3.1) dan tag yang terhubung ke titik PI sudah dipasang pada scene (3.8).

1. Buka **360° Viewer**, pilih scene, lalu klik hotspot bertanda tag pada panorama.
2. Panel kanan menampilkan nomor tag dan tulisan **Equipment tag**, diikuti judul, **Equipment ID**,
   **Manufacturer**, **Model**, **Specification**, **Location**, **Installed**, **Link** dan **PI variable**
   bila diisi, serta **Datasheet**.
3. Gulir ke bagian **PI Historian value**.
4. Bila tag terhubung, Anda melihat angka nilai terakhir beserta satuannya. Di bawahnya tertulis
   keterangan seperti “Updated 12 seconds ago · TAG-01 · read every 60 seconds”.
5. Bila keterangan berubah menjadi “**Not updated since** …” dengan warna merah, nilai yang tampil
   sudah lama tidak diperbarui. Jangan memakainya sebagai dasar keputusan; laporkan kepada Admin
atau tim TI.
6. Bila muncul tulisan “This tag is not linked to a PI point.” atau “PI not configured”, tag itu
   memang belum punya nilai proses. Data lain pada tag tetap dapat dibaca.
7. Bila koneksi ke nilai proses gagal, muncul pesan error dan tombol **Try again**. Tunggu sebentar,
   lalu pilih tombol itu sekali lagi.
8. Klik nama berkas pada **Datasheet** untuk membuka dokumen PDF peralatan di tab baru.

Badge kecil di samping hotspot menampilkan nilai terakhir tanpa harus membuka panel. Badge berubah
merah saat nilainya expired. Bila tag sulit ditemukan di panorama, tekan **Ctrl + K** dan cari nomor
tag-nya.

**Catatan:** integrasi PI Historian masih dalam tahap pengujian. Pembacaan nilai dan **Test connection** sudah
berfungsi, tetapi nama titik, autentikasi, dan jaringan server PI belum dikonfirmasi di lokasi, sehingga nilainya
belum dipakai sebagai dasar keputusan operasional. Pastikan titik PI pada instrumen sudah sesuai dengan tag pada PI
Data Archive Pertamina (misalnya format `CDU.PI1011.PV` atau `\\PTMRU5BPNPPIS01\1:FC0862.PV`). Jika nilai tidak
tampil, periksa status koneksi PI pada menu **Settings** bersama tim TI.

### 3.6 Membuka dokumen laporan yang tersimpan

**Prasyarat:** sudah masuk (3.1) dan Admin sudah menyimpan laporan ke Document library (3.13).

1. Pilih **Reports** pada menu kiri.
2. Buka tab **Document library**. Tab ini berisi dokumen laporan yang pernah disimpan.
3. Ketik nama laporan atau nama folder pada kotak pencarian yang bertuliskan **Search name or folder** untuk mempersempit daftar.
4. Pilih **Download** pada baris yang Anda butuhkan. Berkas dokumen tersimpan ke perangkat Anda.
5. Buka tab **History** untuk melihat catatan penggunaan laporan: **Action**, **Report**, **File**,
   **By**, dan **Time**.
6. Gunakan **History** untuk memastikan laporan mana yang sudah dibuat, dicetak, diunduh, atau
   dikirim, serta siapa yang melakukannya.

Tab **Document library** dan **History** dapat dibaca semua peran: Anda dapat mencari dan
mengunduh. Hanya Admin yang dapat mengunggah atau menghapus dokumen. Catatan **History** tidak
dapat diubah atau dihapus siapa pun.

### 3.7 Mencatat dan memperbarui temuan

**Prasyarat:** sudah masuk (3.1) dan scene dengan panorama sudah dibuat (3.10); tag dan tautan bersifat opsional (3.8, 3.9).

**Mencatat temuan baru:**

1. Buka **Dashboard** atau **Observations**, lalu pilih **Record observation**. Aplikasi membuka Viewer dalam
   mode penempatan.
2. Klik lokasi temuan pada panorama. Anda juga dapat menekan Enter untuk menaruhnya di tengah
   pandangan, atau Esc untuk membatalkan.
3. Isi formulir:

| Isian | Keterangan |
| --- | --- |
| **Title** | Wajib, maksimal 200 karakter. |
| **Type** | Pilih jenis dari daftar berikon. |
| **Status** | **Open**, **In progress**, atau **Closed**. |
| **PIC** | Penanggung jawab temuan. |
| **Due date** | Tanggal batas penyelesaian. |
| **Found** | Tanggal dan jam temuan ditemukan. Terisi waktu sekarang; ubah bila temuan baru dicatat belakangan. Tidak boleh di masa depan atau sebelum tahun 2000. |
| **Description** | Penjelasan kondisi, maksimal 5000 karakter. |
| **Photo or video attachments** | Paling banyak 5 file; foto 8 MB, video 25 MB. |

4. Pilih **Save**. Temuan langsung tampil sebagai hotspot dan masuk ke layar **Observations**.

**Memperbarui temuan:**

1. Buka **Observations**, lalu klik baris temuan.
2. Pada panel detail, pilih status baru pada daftar status, lalu pilih **Save status**.
3. Pilih **Edit** untuk memperbaiki judul, jenis, PIC, tenggat, waktu ditemukan (**Found**),
   deskripsi, atau lampiran. Bila **Found** tidak diubah, waktu yang tersimpan tetap dipakai.
4. Pilih **Delete** bila temuan memang tidak berlaku, lalu konfirmasi.

Riwayat status mencatat siapa yang mengubah dan kapan dan menampilkan lima catatan sekaligus.
Bila catatannya lebih, daftar bergulir sendiri di dalam panel. Gunakan riwayat untuk menelusuri
kembali perubahan sebelum menyimpulkan sesuatu.

**Saran:** ambil foto dari beberapa sudut dan sebutkan lokasi serta bagian alat yang bermasalah di
deskripsi.

### 3.8 Menambah dan merawat tag peralatan

**Prasyarat:** sudah masuk (3.1) dan scene dengan panorama sudah dibuat (3.10).

**Menambah tag:**

1. Buka **Equipment tags**, lalu pilih **Add tag**. Aplikasi membuka Viewer dalam mode
   penempatan.
2. Klik titik pada panorama. Bila ingin memakai scene lain, buka scene itu lewat pemilih scene;
   mode penempatan tetap aktif.
3. Isi formulir:

| Kelompok isian | Keterangan |
| --- | --- |
| **Tag number** | Wajib, maksimal 200 karakter. |
| **Icon, Link, Description** | Simbol di panorama (daftar **Icon** menampilkan gambar setiap simbol), alamat referensi, dan penjelasan singkat alat. |
| **Equipment ID, Install date, Manufacturer, Model, Specification, Location** | Identitas dan data teknis peralatan. |
| **PI point, PI unit, PI variable name** | Titik data proses yang dipantau, satuannya, dan nama yang tampil. |
| **PI stale limit (minutes)** | 1–10080 menit; kosongkan untuk memakai batas dari **Settings**. |
| **URL datasheet, Datasheet (PDF)** | Alamat file atau unggahan PDF maksimal 20 MB; bila keduanya diisi, file yang dipakai. |

4. Pilih **Save**.

Gunakan kotak pencarian, pilihan **All areas**, dan pilihan **All scenes** untuk mempersempit
daftar tag. Kolom **Manufacturer** dan **Model** yang masih kosong menampilkan tulisan abu-abu sebagai
petunjuk.

**Mengubah beberapa tag sekaligus:**

1. Ubah **Description**, **Manufacturer**, atau **Model** langsung di dalam sel tabel, atau klik
   panah di samping nomor tag untuk membuka isian lengkapnya (**Show all data for …**).
2. Baris yang terbuka menampilkan seluruh isian yang bisa disunting: **Tag number**, **Icon**,
   **Equipment ID**, **Install date**, **Specification**, **Location**, **PI point**, **PI unit**,
   **PI variable name**, **PI stale limit (minutes)**, dan **Link**.
3. Isian yang berubah diberi latar sorotan.
4. Pilih **Save all** untuk menyimpan, atau **Discard changes** untuk membatalkan.

**Mengunggah datasheet:** pilih **Upload** pada baris tag, atau **Replace** bila sudah ada. File
harus PDF maksimal 20 MB.

**Membaca nilai proses:** tag yang terhubung ke titik PI menampilkan angka terbaru dan waktu
pembaruan. Tag tanpa titik PI menampilkan **Not linked**, atau **PI not configured** bila pengaturan PI belum diisi.
Bila nilai gagal dibaca, sel menampilkan **PI error** beserta kodenya. Bila dua tag atau lebih gagal,
satu pemberitahuan di atas tabel menyebut jumlah tag dan kodenya (lihat bagian **Arti kode error**); Admin dapat
langsung membuka **Settings** dari pemberitahuan itu.

**Catatan:** integrasi PI Historian masih diuji dan belum diverifikasi pada server PI produksi milik client. Data
titik PI (`pi_tag`), satuan (`pi_unit`), nama variabel (`pi_var_name`), dan batas expired (`pi_stale_minutes`)
langsung tampil pada badge di **360° Viewer** dan tabel **Equipment tags**.

### 3.9 Membuat tautan antar-scene

**Prasyarat:** sudah masuk (3.1) dan minimal dua scene sudah dibuat (3.10).

1. Buka **Scene links**, lalu pilih scene asal. Kotak pencarian, pilihan **All areas**, dan
   pilihan scene mempersempit daftar; memilih scene pada pilihan itu langsung membuka detailnya.
   Di ponsel, detail scene tampil di atas tabel.
2. Pilih **Add link from [ID scene]**.
3. Klik titik pada panorama scene asal untuk memasang pin.
4. Tentukan **Target scene** (wajib), **Arrow label** (misalnya “Ke kolom T-101”), **Arrow direction**, dan
   pandangan saat tiba. Bila pandangan dikosongkan, scene tujuan memakai pandangan awalnya.
   **Arrow direction** punya delapan pilihan: **Forward**, **Left**, **Right**, **Back**, dan empat
   arah serong (**Forward left**, **Forward right**, **Back left**, **Back right**). Panah di
   **360° Viewer** menunjuk ke arah yang dipilih.
5. Pilih **Save**.
6. Untuk perpindahan dua arah, ulangi dari scene tujuan.

Pilih **Edit** pada baris tautan untuk memperbaiki tujuan, label, atau arah. Pilih **Delete** lalu
konfirmasi bila tautan tidak dipakai lagi.

Detail scene menampilkan daftar **Out of this scene** dan **Into this scene**. Keduanya
menampilkan lima baris sekaligus; bila lebih, daftar bergulir sendiri di dalam panel detail.
Bila isi panel detail melebihi tinggi layar, panel bergulir sendiri; setelah daftar mencapai
ujungnya, gulir diteruskan ke panel.

**Perlu diingat:** scene tidak dapat menjadi tujuan bagi dirinya sendiri. Menghapus scene juga
menghapus semua tautan masuk dan keluar dari scene itu.

### 3.10 Membuat dan merawat scene

**Prasyarat:** sudah masuk (3.1) dan foto panorama 2:1 sudah disiapkan; batas ukuran file ada di 2.6.

**Membuat scene:**

1. Buka **Scenes**, lalu pilih **New scene**.
2. Pilih **Upload 360 photo** (wajib untuk scene baru): JPG atau PNG, maksimal 50 MB, panorama penuh 2:1.
3. Isi formulir:

| Isian | Keterangan |
| --- | --- |
| **Scene ID** (wajib) dan **Area** | ID wajib dan unik, misalnya `TK-04`. Area sebaiknya seragam dengan scene lain. |
| **Title** dan **Capture time** | Nama yang tampil dan tanggal/jam foto diambil. |
| **Latitude** dan **Longitude** | Koordinat lokasi; dapat diisi manual atau dengan mengklik peta. |
| **Camera H.FOV (°)** dan **North offset (°)** | H.FOV 1–360 derajat (bawaan 90); offset utara 0–359 derajat. |
| **Initial view** (**Yaw** dan **Pitch**) | Arah pandang saat scene pertama kali dibuka. |

4. Pilih **Read GPS & date (EXIF)** untuk membaca data foto. Bila perlu, pilih **Use image
   coordinates & date**. Untuk scene baru, data mengisi formulir dan Anda masih perlu memilih
   **Save scene**. Untuk scene yang sudah ada dan sudah berisi data, muncul dialog pembanding;
   pilih **Replace with image data** untuk langsung menyimpan.
5. Koreksi posisi di peta bila perlu, lalu pilih **Save scene** atau **Save changes**.

**Mengubah scene:**

1. Pilih scene dari daftar, lalu ubah isian yang perlu.
2. Pilih **Replace photo** bila panorama diganti.
3. Untuk arah utara, pilih **Set in Viewer**; untuk pandangan awal, pilih **Set from Viewer**.
   Putar panorama ke arah yang benar, lalu pilih **This direction is north** atau **Set as initial view**.
4. Pilih **Save changes**.

**Membuka isi scene di Viewer:** di bagian **Tags in this scene** dan **Observations in this
scene**, klik nomor tag atau judul temuan untuk membukanya di **360° Viewer** dengan item itu
terpilih. Di bagian **Links from this scene**, klik nama scene tujuan untuk membuka scene ini di
Viewer dengan pandangan menghadap panah tautan tersebut. Isian formulir tag, temuan, atau tautan
yang sedang terbuka disimpan sebagai draf, jadi tidak hilang saat Anda kembali.

**Menghapus scene:** pilih **Delete scene**, lalu konfirmasi. Seluruh tag, temuan, lampiran,
tautan, datasheet, dan foto panorama pada scene itu ikut terhapus dan tidak dapat dikembalikan.

**Perlu diingat:** peta memerlukan internet. Bila peta kosong, isi koordinat secara manual.
Sebaiknya ID scene tidak diubah setelah dipakai di laporan atau prosedur.

### 3.11 Menyusun laporan, mencetak, dan mengunduh PDF

**Prasyarat:** sudah masuk (3.1) dan data temuan atau tag sudah ada (3.4); template laporan disiapkan Admin (3.13).

1. Buka **Reports**, lalu tab **Compose report**.
2. Pilih **Template** (wajib; tombol aksi nonaktif sebelum template dipilih) di panel kiri. Di bawahnya tampil **Template contents**, yaitu bagian-bagian
   laporan.
3. Pilih **Scope group** bila laporan hanya boleh memuat scene tertentu.
4. Ubah **Document title** bila perlu. Judul ini tampil di bagian atas laporan.
5. Periksa pratinjau A4. Pilih **Preview full size** untuk membacanya pada ukuran sebenarnya di
   jendela lebar; tutup dengan **Close** atau tombol Esc.
6. Pilih **Download PDF** untuk menyimpan file ke perangkat, atau **Print** untuk membuka jendela
   cetak browser dengan ukuran A4.

**Hanya sebagian halaman:** isi **Pages** di panel **Send and save**, misalnya `2` atau `1-2, 4`.
Kosongkan isian itu untuk semua halaman; petunjuk di bawahnya menyebut jumlah halaman pratinjau.
Pilihan ini berlaku untuk setiap tombol di panel itu: **Download PDF**, **Print**, dan, bila
tersedia untuk peran Anda, **Save to library** serta **Send email**.
Halaman terpilih tetap memakai nomor aslinya di kaki halaman (misalnya “Page 2 of 5”), dan nama
file PDF mendapat akhiran seperti `_p2` atau `_p1-2_4`. Bila isian salah, misalnya nomor
melebihi jumlah halaman atau rentang terbalik (`3-1`), pesannya tampil di bawah **Pages** dan
tidak ada yang dicetak, diunduh, disimpan, atau dikirim. Mengganti template mengosongkan
**Pages**, karena nomor halaman template lain berbeda.

Pratinjau, hasil cetak, PDF, isi pustaka, dan lampiran email memakai isi yang sama. PDF dibuat
dari teks asli sehingga dapat dipilih, dicari, dan tetap tajam saat diperbesar.

Bila dokumen lebih panjang dari layar, panel **Template** di kiri dan **Send and save** di kanan
ikut bergulir sehingga tetap terlihat selama Anda memeriksa pratinjau. Di layar yang lebih sempit
dari 1280 px, panel bertumpuk: **Template**, lalu pratinjau, lalu **Send and save**.

**Perlu diingat:** bila template belum punya bagian, pratinjau kosong. Hubungi Admin untuk
melengkapi template.

### 3.12 Mengirim laporan lewat email

**Prasyarat:** laporan sudah disusun (3.11) dan email laporan sudah diatur Admin (3.17).

1. Buka **Reports**, tab **Compose report**, lalu pilih template dan grup cakupan.
2. Isi **Recipients** (wajib); pisahkan beberapa alamat dengan koma.
3. Biarkan **Attach PDF** aktif bila PDF ingin ikut terlampir. Matikan bila hanya ingin mengirim
   email tanpa lampiran. Bila **Pages** hanya memuat sebagian halaman, PDF selalu dilampirkan
   (**Attach PDF** terkunci aktif) dan isi email hanya berupa catatan, misalnya “Page 2 of 5 attached”; isi laporannya
   ada di PDF.
4. Pilih **Send email**. Setelah proses selesai, aplikasi menampilkan **Report sent**
   bila email berhasil, atau **The report could not be sent** beserta alasan dan kode error (misalnya
   **E-709** untuk kegagalan server email) bila pengiriman gagal.
5. Buka tab **History** untuk memastikan email tercatat **Sent** atau **Failed to send**.

Bila **Attach PDF** aktif, PDF otomatis tersimpan di **Document library** dan email menyertakan
tautan unduh yang berlaku 30 hari. Perlakukan tautan itu seperti dokumen rahasia.

### 3.13 Menyimpan laporan dan mengelola isinya

**Prasyarat:** laporan sudah disusun (3.11) dan Anda masuk sebagai Admin (3.1).

**Menyimpan ke pustaka:**

1. Buka **Reports**, tab **Compose report**, lalu pilih template dan grup cakupan.
2. Pilih **Save to library**. PDF masuk ke tab **Document library**.

**Mengatur template, bagian, dan grup:**

1. Buka **Reports**, lalu tab **Templates and groups**. Dari tab **Compose report**, tombol
   **Edit templates** dan **Edit groups** membuka tab yang sama.
2. Pada kartu **Report sections**, pilih **New section**. Isi **Section title** (wajib), pilih **Type**
   (Observation statistics, Observation list, Tag summary, atau Note), lalu atur **Scene**, **Observation status**, dan **Observation type** bila diperlukan. Pilih **Save section**.
3. Pada kartu **Report templates**, pilih **New template**. Isi **Template name** (wajib), centang bagian
   yang dipakai, lalu pilih **Save template**. Urutan bagian mengikuti bagian yang tersimpan.
4. Pada kartu **Scope groups**, pilih **New group**. Isi **Group name** (wajib), pilih **Scenes in the group**,
   dan **Default recipients** bila perlu. Pilih **Save group**.
5. Gunakan kolom pencarian di setiap kartu untuk menemukan data yang sudah banyak.

Menghapus template, bagian, atau grup tidak menghapus dokumen di pustaka dan tidak mengubah
laporan yang sudah terkirim. Memperluas grup ke **All scenes, including scenes added later** meminta konfirmasi.

**Mengelola pustaka dan riwayat:**

- Tab **Document library** menyimpan PDF laporan dan dokumen pendukung. Tarik file ke kotak
  **Upload documents** atau pilih **Upload files**. Isi **Folder** bila perlu, dan cari daftar dengan
  kotak **Search name or folder**.
- Tab **History** mencatat kegiatan **Sent**, **Failed to send**, **Saved**, serta **Printed or downloaded**, lengkap dengan pengguna dan waktu. Kolom **Recipients** hanya terlihat oleh Admin.
- Riwayat dapat dicari dengan kotak **Search report, file, or user**, disaring dengan **Day**, **Month**, dan **Year**, lalu diurutkan **Newest first** atau **Oldest first**.

### 3.14 Menjalankan simulasi Prosedur

**Prasyarat:** sudah masuk (3.1) dan skenario sudah dibuat Admin (3.15); bila skenario terbatas, nama Anda harus terdaftar.

1. Buka **Procedures**, lalu pilih skenario dari daftar. Setiap baris menampilkan nama
   skenario, jumlah langkah, scene, dan rasio lulus (contoh: **3 / 3**).
2. Periksa deskripsi, batas waktu, dan daftar langkah di panel detail.
3. Pilih **Start simulation**.
4. Ikuti instruksi pada panel kanan. Klik nomor langkah di panorama, lalu pilih tindakan yang benar
   pada panel kanan. Bila skenario memakai beberapa scene, klik langkah pada daftar di panel kanan
   untuk berpindah ke scene langkah itu.
5. Pilih **Finish simulation** untuk mengakhiri lebih awal, atau biarkan waktu berjalan.
   **Cancel** menghentikan simulasi tanpa menyimpan hasil.
6. Setelah selesai, nilai dan status kelulusan muncul di panel kanan. Pilih **Back to Procedures**
   agar hasilnya tampil di **All runs**.
7. Pilih **Repeat** untuk mencoba lagi, atau **Back to Procedures**.
8. Buka **PDF** pada daftar hasil bila ringkasan satu percobaan perlu diunduh.

Nilai dihitung otomatis. Nilai awal adalah persentase langkah wajib yang selesai. Pilihan yang
salah, langkah bertanda **Must be in order** yang dikerjakan tidak sesuai urutan, dan waktu habis mengurangi
nilai sesuai pengaturan skenario. Peserta lulus bila waktu tidak habis dan nilainya mencapai ambang **Passing score**.

**Perlu diingat:** bila skenario hanya untuk peserta tertentu, Anda harus terdaftar. Hubungi Admin
bila nama Anda belum ada di daftar peserta.

### 3.15 Membuat skenario simulasi

**Prasyarat:** sudah masuk sebagai Admin (3.1) dan scene dengan panorama sudah dibuat (3.10).

1. Buka **Procedures**, lalu pilih **New scenario**.
2. Isi **Scenario title** (wajib) dan **Description**.
3. Atur waktu dan penilaian:

| Isian | Arti |
| --- | --- |
| **Time limit (minutes)** | Kosongkan bila simulasi tidak dibatasi waktu. |
| **Checkpoint warning (minutes)** | Waktu tersisa saat peserta diberi peringatan; harus lebih kecil dari batas waktu. |
| **Passing score (%)** | Nilai minimal untuk lulus. Bawaan 80. |
| **Wrong choice penalty (%)** | Pengurangan nilai setiap pilihan yang salah. Bawaan 5. |
| **Out-of-order penalty (%)** | Pengurangan nilai setiap langkah yang tidak sesuai urutan. Bawaan 20. |
| **Time-up penalty (%)** | Pengurangan nilai bila waktu habis. Bawaan 20. |

4. Centang **Enrolled users** bila skenario hanya untuk peserta tertentu; kosongkan semua centang
   agar semua pengguna dapat menjalankan.
5. Pilih **Add step**, lalu isi **Step title**, **Instructions** (wajib), **Step point scene**,
   centang **Required** bila menentukan nilai, dan pilih **Order** (**Must be in order** atau **Any time**).
6. Pilih **Place in panorama** (wajib) untuk menentukan titik klik. Bila scene diganti, titik harus
   ditempatkan ulang.
7. Bila perlu, isi **Delay after step (seconds)** dan **Message during delay**.
8. Isi **Action choices (mark the correct one)** (wajib): tambahkan dua tindakan atau lebih, tandai tepat
   satu yang benar, dan isi **Feedback when chosen (optional)**.
9. Atur urutan langkah dengan **Up** dan **Down**. Pilih **Delete step** bila ada langkah yang
   tidak dipakai.
10. Pilih **Save scenario**.

**Memeriksa hasil simulasi:**

1. Pada layar **Procedures**, buka **All runs**. Panel ini memuat semua percobaan skenario
   terpilih; kalimat di bawah judul halaman hanya menghitung 30 hari terakhir.
2. Tabel hasil memuat peserta, waktu, durasi, nilai, langkah pertama yang salah, dan status.
3. Saring hasil berdasarkan peserta, lalu unduh **PDF** bila perlu.
4. Pilih **Delete** untuk membuang hasil yang tidak valid.

Hasil percobaan tidak berubah walaupun skenario diedit setelahnya, karena setiap percobaan
menyimpan salinan skenario saat dimulai. Menghapus skenario tidak menghapus hasil yang sudah
tercatat; hasil itu diberi tanda **old version**.

### 3.16 Mengelola akun pengguna

**Prasyarat:** sudah masuk sebagai Admin (3.1).

1. Buka **Users** pada menu kiri.
2. Untuk menyetujui permintaan, pilih peran pada kolom **Role on approval** di baris akun yang menunggu, lalu
   pilih **Approve**. Pilih **Reject** bila permintaan tidak disetujui. Akun yang ditolak dapat
   dikembalikan ke daftar tunggu dengan **Restore**.
3. Untuk menambah akun, pilih **Add account**, isi **Username**, **Initial password**, dan
   **Role**, lalu pilih **Add account**. Akun baru langsung aktif.
4. Untuk mengubah peran, pilih peran baru pada baris akun, lalu pilih **Change role** pada
   konfirmasi. **Cancel** mengembalikan peran lama. Perubahan berlaku saat pengguna memuat
   halaman berikutnya.
5. Untuk mereset kata sandi, pilih **Reset password**, gunakan atau ganti kata sandi sementara
   yang diusulkan, lalu konfirmasi. Kata sandi baru hanya tampil sekali; gunakan **Copy** dan
   sampaikan lewat saluran yang aman.
6. Permintaan **Forgot password** dari layar masuk tampil paling atas pada bagian **Password reset requests**, lengkap dengan nama akun dan waktu permintaan. Pilih **Reset password**
   untuk membuat kata sandi sementara bagi akun itu, atau **Mark as done** bila kata sandi sudah
   Anda sampaikan. Satu akun hanya punya satu permintaan terbuka; permintaan berulang dalam
   10 menit tidak menambah baris baru.
7. Untuk menghapus akun, pilih **Delete**, lalu konfirmasi. Akun tidak dapat masuk lagi, tetapi
   temuan dan laporan yang pernah dibuatnya tetap tersimpan.
8. Gunakan kotak **Search account name** dan pilihan **All statuses**, **Pending approval**,
   **Approved accounts**, atau **Rejected accounts** untuk menyaring daftar.

Tabel **What each role can do** menjelaskan hak setiap peran. Di ponsel, tabel itu tampil
di atas antrean **Pending approval** agar mudah dibaca lebih dulu.

**Perlu diingat:** Admin aktif terakhir tidak dapat dihapus atau diturunkan perannya. Tambahkan
Admin lain lebih dulu. Baris akun Anda ditandai **Your account**, dan perubahan akun sendiri dilakukan
oleh Admin lain.

### 3.17 Mengatur nilai proses dan email laporan

**Prasyarat:** sudah masuk sebagai Admin (3.1) dan data koneksi PI/email sudah tersedia; penjelasan nilainya ada di 2.7.

**Nilai proses (PI Historian):**

1. Buka **Settings**.
2. Pada bagian **PI Historian**, isi **PI Web API address** (wajib), **Username** (wajib), dan
   **Password** (wajib saat belum pernah disimpan).
3. Atur **Read interval** (5–3600 detik) dan **Values are considered stale after** (bawaan 5 menit).
4. Biarkan **Skip TLS certificate verification** mati, kecuali tim TI meminta untuk server dengan
   sertifikat buatan sendiri.
5. Pilih **Save**, lalu **Test connection**. Pengujian memakai pengaturan yang sudah disimpan.
6. Buka Viewer dan periksa nilai pada tag yang punya titik PI.

**Kompatibilitas:** alamat PI Web API, akun, interval baca, dan pilihan abaikan verifikasi TLS yang
dipakai aplikasi lama dapat dipakai apa adanya. Yang dibutuhkan hanya alamat yang berakhiran
`/piwebapi` dan titik PI pada setiap tag; proxy CORS tidak diperlukan karena server ATLAS yang
menghubungi PI. Kata sandi tetap hanya tersimpan di server.

**Alamat dan pembaruan otomatis:** alamat harus lengkap diawali `http://` atau `https://` dan tidak
boleh memuat nama pengguna atau kata sandi di dalamnya; isi kredensial pada kolom **Username**
dan **Password** yang terpisah. Setelah disimpan, Viewer dan halaman **Equipment tags** membaca ulang nilai
sesuai **Read interval** tanpa perlu memuat ulang halaman, dan perubahan interval langsung berlaku
pada pembacaan berikutnya. Bila server PI sedang tidak dapat dihubungi, nilai terakhir tetap tampil
dengan keterangan **update failed** dan tombol **Try again**. Titik PI yang dibuat ulang di server
dikenali ulang otomatis. Pengguna selain Admin hanya melihat pesan singkat bahwa nilai PI tidak
tersedia dan perlu menghubungi administrator, sedangkan detail teknis ditampilkan untuk Admin.

**Report email:**

1. Pada bagian **Report email**, isi **Host SMTP** (wajib), **Port**, **Username** (wajib),
   **Password** (wajib saat belum pernah disimpan), dan **Sender address** (wajib).
2. Isi **Public app URL (e.g. https://atlas.pertamina.com)** dengan alamat ATLAS yang dapat dibuka
   dari luar jaringan. Alamat ini dipakai untuk tautan unduh laporan di email. Bila kosong,
   aplikasi menampilkan peringatan dan tautan memakai alamat yang sedang Anda buka.
3. Biarkan **Use TLS (STARTTLS)** aktif bila server mendukung koneksi aman. Port 465 otomatis
   memakai SMTPS.
4. Pilih **Save**, lalu **Send test email**. Email uji dikirim ke alamat pengirim.
5. Periksa kotak masuk alamat pengirim, termasuk folder spam.

Kata sandi PI dan email tidak pernah dikirim kembali ke browser. Bila kolom kata sandi dibiarkan
kosong saat menyimpan, kata sandi lama tetap dipakai. Bila pengelola server menyimpan kata sandi
lewat variabel lingkungan (`ATLAS_PI_PASSWORD` atau `ATLAS_SMTP_PASSWORD`), kolom **Password**
dinonaktifkan dan tidak dapat diubah dari aplikasi; hubungi pengelola server untuk menggantinya. Bila PI belum diatur, Viewer menampilkan
**PI not configured**; bila email belum diatur, tombol **Send email** pada laporan tidak berhasil.

**Catatan:** integrasi AVEVA PI Web API masih diuji dan belum diverifikasi pada server PI produksi milik client.
Gunakan tombol **Test connection** untuk memeriksa endpoint `/system/versions` sebelum pembacaan data operasional
dipakai di kilang. Titik PI, autentikasi, dan jaringan server dapat dipantau dari halaman ini.

### 3.18 Membaca log aktivitas

**Prasyarat:** sudah masuk sebagai Admin (3.1).

Halaman **Activity log** mencatat kegiatan penting di aplikasi sehingga Admin dapat menelusuri
siapa melakukan apa dan kapan. Isinya antara lain masuk, percobaan masuk gagal, keluar, perubahan
akun, scene, tautan, tag, temuan, laporan, prosedur, dan pengaturan.

1. Buka **Activity log** pada menu kiri, di kelompok **Admin**.
2. Baca ringkasan di bawah judul: jumlah aktivitas 24 jam terakhir, jumlah yang perlu
   perhatian, dan total catatan tersimpan.
3. Untuk mempersempit daftar, gunakan **Search summary, user, or action**, pilihan
   **Category**, pilihan **Level**, serta isian tanggal **From** dan **To**. Isian tanggal
   tampil sebagai kotak dengan ikon kalender yang seragam dengan kotak pencarian dan pilihan di
   sebelahnya; klik ikon kalender atau ketik tanggal langsung. Pilih **Reset** untuk
   mengembalikan semua filter.
4. Pilih **Details** pada sebuah baris untuk melihat tindakan asli, waktu UTC, ID pengguna,
   perangkat yang dipakai, dan rincian tambahan. Pilih **Close** untuk melipatnya kembali.
5. Gunakan **Previous** dan **Next** di bawah tabel untuk berpindah halaman.
6. Untuk menyimpan catatan yang sedang tampil, pilih **Export CSV**. Berkas CSV mengikuti filter
   yang aktif, berisi paling banyak 10.000 catatan terbaru, dan dapat dibuka di Excel.
   **Time (UTC)** pada CSV dan **Details** memakai UTC, sedangkan kolom waktu di daftar memakai
   waktu setempat komputer Anda.

**Category** berisi kelompok **Sign in & sessions**, **User accounts**, **Scenes**, **Scene links**,
**Equipment tags**, **Observations**, **Reports**, **Procedures**, dan **Settings**. **Level** berisi
**Information**, **Warning**, dan **Critical**; kegiatan berisiko seperti penghapusan, penggantian
peran, reset kata sandi, atau percobaan masuk gagal diberi tingkat **Warning**. Pilihan
**Critical** sudah tersedia untuk kegiatan yang sangat berbahaya, tetapi saat ini belum ada kegiatan
yang dicatat pada tingkat itu sehingga daftarnya bisa kosong.

**Perlu diingat:** halaman ini hanya untuk membaca. Tidak ada tombol hapus atau ubah, dan catatan
audit tidak dapat dihapus dari aplikasi. Waktu di daftar ditampilkan dalam waktu setempat komputer
Anda; **Details** dan **Export CSV** memakai UTC. Kata sandi, token, dan isi cookie tidak pernah
dicatat. Bila aktivitas mencurigakan terlihat, catat waktu dan nama penggunanya, lalu hubungi kontak
insiden di Bagian 4.4.

---

## 4. Bantuan dan Penanganan Masalah

### 4.1 Langkah pertama saat ada masalah

1. Pastikan Anda sudah masuk dan akun Anda aktif.
2. Muat ulang halaman.
3. Baca pesan di layar, bukan hanya tombol yang tidak berfungsi. Hampir semua pesan error diakhiri
   kode berformat **E-###**. Server memakai kode E-1xx sampai E-9xx; pemeriksaan di browser memakai
   kode E-0xx.
4. Periksa koneksi jaringan, lalu coba browser lain.
5. Bila masalah berlanjut, hubungi bantuan dengan informasi di Bagian 4.4.

### 4.2 Masalah umum dan solusinya

| Yang terlihat | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| “Incorrect username or password!” | Salah ketik atau akun belum ada. | Periksa huruf besar/kecil, lalu coba lagi. |
| “Too many failed sign-in attempts…” | Terlalu sering salah kata sandi. | Tunggu 15 menit, lalu coba lagi. |
| “Too many request. Please wait for N seconds” (**E-104**) | Terlalu banyak permintaan dalam waktu singkat. | Tunggu sampai hitungan selesai; pesan lalu berubah menjadi “Too many request. Please press try again.”, lalu pilih **Try again**. |
| Halaman “Access request under review” | Akun belum disetujui. | Hubungi Admin, lalu pilih **Check again**. |
| Halaman “Access request rejected” | Permintaan ditolak. | Hubungi Admin untuk peninjauan ulang. |
| Tiba-tiba keluar | Akun dipakai di perangkat lain, direset Admin, atau koneksi terputus. | Masuk kembali dengan satu perangkat. |
| Halaman kosong, roda pemuat tidak berhenti, atau terus memuat | Koneksi terputus atau server lambat. | Muat ulang; periksa jaringan. |
| Data tidak berubah setelah disimpan | Tampilan belum dimuat ulang. | Muat ulang halaman, atau pilih **Reload** pada **Dashboard**. |
| Pencarian tidak menemukan data | Ejaan berbeda atau data belum ada. | Coba ID persis dan periksa ejaan. |
| Panorama hitam atau kosong | Tampilan 3D diblokir atau file foto hilang. | Izinkan tampilan 3D; hubungi Admin bila file hilang. |
| Peta tidak muncul | Tidak ada koneksi internet. | Hubungkan internet atau isi koordinat manual. |
| Nilai proses tidak muncul atau berwarna merah | Tag belum terhubung, PI belum diatur, atau nilai sudah expired. | Periksa titik PI pada tag; hubungi Admin. |
| Email laporan tidak terkirim | Pengaturan email belum lengkap. | Periksa tab **History**, lalu hubungi Admin. |
| Lampiran email tidak ada | **Attach PDF** dimatikan saat mengirim. | Kirim ulang dengan lampiran aktif. |
| Tautan unduh laporan tidak berlaku | Sudah lebih dari 30 hari. | Kirim ulang laporan. |
| PDF gagal dibuat | Browser kehabisan memori atau tab ditutup. | Tutup tab lain, lalu coba lagi. |
| Cetak terpotong | Ukuran kertas atau margin browser tidak sesuai. | Pilih A4 dan margin bawaan. |

| Yang terlihat | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| “Invalid file format” | Format tidak didukung atau file rusak. | Gunakan format yang diminta. |
| “Panorama files can be at most 50 MB” (**E-008**) | File terlalu besar. | Perkecil resolusi atau kompres foto. |
| Datasheet gagal diunggah | Bukan PDF atau lebih dari 20 MB. | Gunakan PDF yang lebih kecil. |
| Video tidak terbaca | Format tidak didukung atau file rusak. | Gunakan MP4, WEBM, atau MOV yang valid. |
| Penyimpanan penuh | Batas penyimpanan bersama tercapai. | Hubungi Admin untuk pembersihan. |
| Hotspot tidak terlihat | Posisi penanda salah atau temuan sudah **Closed**. | Periksa posisi penanda di Viewer. |
| Titik langkah tidak muncul | Langkah belum ditempatkan Admin. | Hubungi Admin pemilik skenario. |
| Tidak bisa menjalankan skenario | Anda belum terdaftar sebagai peserta. | Minta Admin menambahkan Anda. |

| Yang terlihat | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| **Test connection** gagal | Alamat, akun, atau jaringan PI belum benar. | Periksa bersama tim TI. |
| **Send test email** gagal | Pengaturan belum disimpan atau akun email salah. | Simpan pengaturan, lalu uji kembali. |
| Semua nilai PI kosong | Nama titik PI tidak ditemukan. | Periksa nama titik pada tag. |
| **Start simulation** tidak aktif | Scene hilang atau skenario tanpa langkah. | Perbaiki skenario. |
| Pratinjau laporan kosong | Template belum memiliki bagian. | Tambahkan bagian ke template. |
| Tidak bisa menurunkan peran Admin | Admin aktif terakhir dilindungi. | Tambahkan Admin lain lebih dulu. |
| Tidak bisa mengubah akun sendiri | Perubahan akun sendiri dilakukan Admin lain. | Masuk dengan akun Admin lain. |
| **Activity log** kosong | Belum ada kegiatan yang tercatat sejak aplikasi dipasang. | Lakukan kegiatan seperti masuk atau mengubah data, lalu muat ulang halaman **Activity log**. |

### 4.3 Arti kode error

Pesan error di layar diakhiri kode dalam tanda kurung, misalnya “(Code E-304)”. Kode menunjukkan
bagian aplikasi yang bermasalah dan memudahkan Admin mencari catatan server. Pesan dari pemeriksaan
di browser memakai kode E-0xx. Sebutkan kode ini saat menghubungi bantuan.

| Kelompok | Bagian | Arti umum |
| --- | --- | --- |
| E-0xx | Browser Anda | Jaringan, halaman gagal dimuat, berkas ditolak, atau formulir kedaluwarsa. |
| E-1xx | Sesi dan akun | Masuk, keluar, hak akses, dan kata sandi. |
| E-2xx | Umum | Permintaan tidak dikenal, database, atau data tidak ada. |
| E-3xx | Scene | Simpan scene dan unggah panorama. |
| E-4xx | Tautan scene | Hubungan antar-scene. |
| E-5xx | Tag dan nilai PI | Isian tag, datasheet, dan nilai proses. |
| E-6xx | Temuan | Temuan lapangan dan medianya. |
| E-7xx | Laporan | Dokumen, PDF, dan email laporan. |
| E-8xx | Prosedur | Skenario, langkah, dan simulasi. |
| E-9xx | Users, Settings, dan Activity log | Akun, email, koneksi PI, dan catatan audit. |

**Kode yang paling sering muncul**

| Kode | Arti dan tindakan |
| --- | --- |
| E-001 | Server tidak terjangkau. Periksa jaringan, lalu coba lagi. |
| E-002 | Balasan server tidak terbaca. Muat ulang; hubungi Admin bila berulang. |
| E-003 | Sesi formulir kedaluwarsa. Muat ulang halaman, lalu ulangi. |
| E-004 | Halaman gagal dibuka. Muat ulang; hubungi Admin bila berulang. |
| E-005 | Data halaman gagal dimuat. Muat ulang; periksa koneksi, lalu coba lagi. |
| E-006 | Tindakan di layar gagal diselesaikan, misalnya menyusun laporan atau memeriksa foto. Muat ulang lalu ulangi. |
| E-007 | Panorama gagal dimuat. Periksa berkas foto dan izin tampilan 3D. |
| E-008 | Berkas atau formulir ditolak sebelum dikirim: format salah, panorama lebih dari 50 MB, rasio foto bukan 2:1, lampiran lebih dari 5, atau PDF gagal dibuat. Perbaiki berkas lalu ulangi. |
| E-009 | Alamat layanan tidak valid. Muat ulang halaman; hubungi Admin bila berulang. |
| E-101 | Belum masuk atau sesi berakhir. Masuk lagi. |
| E-102 | Akses ditolak. Minta Admin menyesuaikan peran Anda. |
| E-103 | Akun belum disetujui. Hubungi Admin. |
| E-104 | Akun dipakai di perangkat lain, atau terlalu banyak permintaan dalam waktu singkat. Masuk lagi dengan satu perangkat; bila pesan menyebut sisa detik, tunggu sampai hitungan habis lalu pilih **Try again**. |
| E-105 | Server dinyalakan ulang. Masuk lagi. |
| E-106 | Sesi formulir kedaluwarsa. Muat ulang halaman. |
| E-107 | Akun terkunci sementara. Tunggu 15 menit. |
| E-108 | Nama pengguna atau kata sandi salah. Periksa ejaan. |
| E-115 | Koneksi terputus sehingga sesi berakhir. Sambungkan jaringan, lalu masuk lagi. |
| E-913 | Kata sandi sekarang kosong atau salah. Ketik ulang kata sandi akun Anda. |
| E-914 | Kata sandi baru dan konfirmasi tidak sama. Ketik ulang keduanya. |
| E-915 | Nama pengguna tidak valid. Maksimal 50 karakter tanpa `< > " ' &`. |
| E-916 | Foto profil tidak valid. Gunakan JPG, PNG, atau WEBP maksimal 2 MB. |
| E-917 | Foto profil gagal disimpan. Coba lagi; hubungi Admin bila berulang. |
| E-203 | Kesalahan database. Hubungi Admin dan sebutkan kode ini. |
| E-208 | Penyimpanan unggahan penuh. Hapus media lama atau hubungi Admin. |
| E-509 | Balasan nilai PI tidak valid. Periksa nama titik PI bersama tim TI. |
| E-510 | Kualitas data PI buruk. Hubungi tim TI. |
| E-511 | Permintaan nilai PI ditolak atau gagal di server PI. Periksa nama titik dan koneksi bersama tim TI. |
| E-512 | Terlalu banyak permintaan nilai PI dalam satu menit. Tunggu sesuai jumlah detik di pesan, lalu coba lagi. |
| E-908 | Pengaturan PI tidak valid atau belum diatur. Periksa alamat (http/https tanpa kredensial), akun, dan batas expired. |
| E-909 | Permintaan PI melewati batas waktu. Periksa jaringan/server PI, lalu tekan **Try again**. |

| Kode | Arti dan tindakan |
| --- | --- |
| E-301 | Isian scene tidak valid. Perbaiki kolom yang ditandai. |
| E-302 | Scene tidak ditemukan. Muat ulang; scene mungkin sudah dihapus. |
| E-303 | ID scene sudah dipakai. Gunakan ID yang berbeda. |
| E-304 | Panorama ditolak server saat diunggah. Gunakan JPG/PNG, maks. 50 MB, rasio 2:1. |
| E-401 | Isian tautan tidak valid. Periksa scene asal, tujuan, dan posisi panah. |
| E-403 | Scene tujuan sama dengan scene saat ini. Pilih scene lain. |
| E-501 | Isian tag tidak valid. Periksa label, posisi, dan alamat tautan. |
| E-503 | Datasheet tidak valid. Gunakan PDF maks. 20 MB. |
| E-601 | Isian temuan tidak valid. Periksa judul, deskripsi, PIC, tenggat, dan waktu ditemukan (Found tidak boleh di masa depan atau sebelum tahun 2000). |
| E-602 | Posisi penanda temuan tidak valid. Tentukan ulang dari Viewer. |
| E-605 | Media temuan tidak valid atau terlalu besar. Foto 8 MB; video 25 MB. |
| E-609 | Penyimpanan unggahan penuh. Hapus media lama. |
| E-706 | Penerima email tidak valid atau terlalu banyak. Maksimal 50 penerima. |
| E-708 | Lampiran email tidak valid. Kirim ulang dengan lampiran PDF yang benar. |
| E-709 | Email gagal dikirim; halaman **Reports** menampilkan **The report could not be sent** beserta kode ini. Periksa pengaturan email; hubungi Admin. |
| E-808 | Langkah belum dapat dijalankan. Tunggu jeda selesai. |

| Kode | Arti dan tindakan |
| --- | --- |
| E-701 | Cakupan laporan tidak valid. Pilih scene atau semua scene. |
| E-704 | Dokumen tidak ditemukan. Muat ulang pustaka laporan. |
| E-705 | Tautan unduh kedaluwarsa. Kirim ulang laporan. |
| E-707 | Alamat pengirim belum diatur. Lengkapi **Settings → Report email**. |
| E-710 | Konfigurasi email tidak valid. Perbaiki port atau alamat pengirim. |
| E-712 | Berkas gagal disimpan. Coba lagi. |
| E-801 | Skenario tidak ditemukan atau tanpa langkah. Perbaiki skenario. |
| E-802 | Anda bukan peserta skenario ini. Tambahkan peserta di skenario. |
| E-804 | Isian skenario tidak valid. Perbaiki penilaian, waktu, atau langkah. |
| E-806 | Hasil simulasi lama tidak dapat diubah. Jalankan simulasi baru. |
| E-809 | Modul Prosedur belum siap. Hubungi tim TI untuk migrasi database. |
| E-901 | Isian akun atau kata sandi tidak valid. Periksa kolom yang ditandai. |
| E-902 | Nama pengguna sudah digunakan. Pilih nama lain. |
| E-903 | Peran atau status akun tidak valid. Pilih peran yang tersedia. |
| E-904 | Tidak dapat mengubah akun sendiri. Minta Admin lain. |
| E-905 | Admin aktif terakhir dilindungi. Tambahkan Admin lain dulu. |
| E-907 | Daftar akun gagal dimuat. Muat ulang halaman. |
| E-918 | Permintaan reset tidak ditemukan atau sudah ditangani. Muat ulang halaman **Users**. |
| E-910 | Permintaan nilai PI tidak valid. Maksimal 100 titik per permintaan. |
| E-912 | Filter log tidak valid. Periksa kategori, tingkat, dan rentang tanggal. |

### 4.4 Menghubungi bantuan

| Kebutuhan | Hubungi |
| --- | --- |
| Akun, kata sandi, dan cara memakai aplikasi | `[email atau nomor helpdesk aplikasi]` |
| Server, jaringan, atau aplikasi tidak dapat dibuka | `[email atau nomor tim TI]` |
| Permintaan fitur atau perubahan tampilan | `[email pemilik produk]` |
| Dugaan kebocoran akun atau data | `[email atau nomor insiden]` |

Siapkan informasi berikut agar masalah lebih cepat ditangani:

1. Nama dan peran akun Anda.
2. Waktu kejadian: tanggal, jam, dan zona waktu.
3. Halaman tempat masalah terjadi.
4. Langkah yang Anda lakukan sebelum masalah muncul.
5. Pesan di layar, disalin persis termasuk kode error.
6. Tangkapan layar, nama dan versi browser, serta apakah masalah juga terjadi pada rekan lain.

Contoh pesan bantuan:

```text
Judul    : Tidak bisa menyimpan temuan baru
Pelapor  : [nama, peran, nomor kontak]
Waktu    : [tanggal, jam, zona waktu]
Halaman  : Observations
Langkah  : 1) Buka Observations 2) Pilih Record observation 3) Isi judul 4) Pilih Save
Kejadian : Muncul pesan "Upload storage is full. (Code E-609)"
Harapan  : Temuan tersimpan
Browser  : [nama dan versi]
```

### 4.5 Jika curiga akun dibobol

1. Jangan membagikan tautan atau tangkapan layar yang memuat alamat unduh laporan.
2. Segera hubungi kontak insiden.
3. Minta Admin mereset kata sandi akun Anda.
4. Catat waktu, perangkat, dan hal mencurigakan yang Anda lihat.
5. Bila memungkinkan, jangan menutup browser agar bukti di layar tidak hilang.

---

*Buku ini ditulis untuk pengguna ATLAS 3SIXTY. Istilah di layar dipertahankan agar mudah
dicocokkan saat memakai aplikasi.*

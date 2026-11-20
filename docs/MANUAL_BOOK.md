# Buku Panduan Pengguna ATLAS 3SIXTY

| Informasi | Keterangan |
| --- | --- |
| Nama aplikasi | ATLAS 3SIXTY |
| Versi aplikasi | 16.4.1 |
| Tanggal dokumen | 21 November 2026 |
| Untuk | Admin, Kontributor, dan Pengunjung ATLAS 3SIXTY |
| Isi | Pengantar, penjelasan, tutorial langkah demi langkah, dan bantuan |
| Versi manual | 5.0 (Rilis Final) |

---

## Daftar Isi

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
| **Pengunjung** | Melihat panorama, temuan, dan laporan; mencetak atau mengunduh PDF; menjalankan simulasi. Tidak mengubah data. |
| **Kontributor** | Semua yang dapat dilakukan Pengunjung, ditambah mencatat temuan, merawat tag, tautan, scene, dan mengirim laporan lewat email. |
| **Admin** | Semua yang dapat dilakukan Kontributor, ditambah mengelola akun, pengaturan, template laporan, skenario simulasi, dan membaca log aktivitas. |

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
| **Ringkasan** | Melihat kondisi keseluruhan dan temuan yang perlu segera ditindak. |
| **Viewer 360°** | Menjelajah panorama, membaca tag dan temuan, serta melihat nilai proses. |
| **Temuan** | Mencari, menyaring, dan membaca catatan kondisi lapangan. |
| **Laporan** | Menyusun laporan dari data yang ada, lalu mencetak atau mengunduh PDF. |
| **Prosedur** | Menjalankan simulasi prosedur dan melihat hasilnya. |

<!-- role:kontributor -->

Halaman berikut hanya terlihat untuk **Kontributor** dan **Admin**.

| Halaman | Gunanya |
| --- | --- |
| **Tag peralatan** | Menyimpan keterangan alat, datasheet, dan hubungan ke nilai proses. |
| **Tautan scene** | Membuat “pintu” perpindahan antarpanorama. |
| **Scene** | Mengelola foto panorama, lokasi, arah utara, dan pandangan awal. |

<!-- /role -->

<!-- role:admin -->

Halaman berikut hanya terlihat untuk **Admin**.

| Halaman | Gunanya |
| --- | --- |
| **Pengguna** | Menyetujui, menambah, mengubah, dan menghapus akun. |
| **Log aktivitas** | Membaca jejak audit kegiatan pengguna dan mengekspor catatannya. |
| **Pengaturan** | Menghubungkan nilai proses PI dan email laporan. |

<!-- /role -->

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
5. **Untuk Kontributor dan Admin:** file foto panorama, datasheet, atau lampiran yang akan
   diunggah. Batas ukurannya ada di Bagian 2.6.

---

## 2. Penjelasan

### 2.1 Istilah penting

| Istilah | Arti sederhana |
| --- | --- |
| **Scene** | Satu foto panorama 360° dari satu titik lokasi, lengkap dengan nama, area, dan koordinat. |
| **Panorama** | Foto 360° yang dapat diputar ke segala arah. |
| **Hotspot** | Bulatan atau ikon yang dapat diklik di dalam panorama. |
| **Tag peralatan** | Label pada sebuah benda di panorama, misalnya pompa atau valve. |
| **Temuan** | Catatan kondisi yang perlu diperhatikan, misalnya kebocoran atau pagar rusak. |
| **Tautan scene** | Panah di dalam panorama yang membawa Anda ke scene lain. |
| **Nilai proses** atau **PI** | Angka kondisi operasi dari sistem pemantauan, misalnya tekanan atau suhu. |
| **Basi** | Nilai proses yang sudah lama tidak diperbarui sehingga tidak menggambarkan kondisi terkini. |
| **Skenario** | Satu latihan prosedur berisi langkah, batas waktu, dan aturan penilaian. |
| **Run** | Satu kali percobaan simulasi, lengkap dengan skor dan status lulus. |
| **Template laporan** | Susunan bagian yang menjadi kerangka satu laporan. |
| **Grup cakupan** | Pilihan scene yang membatasi isi laporan. |
| **Pustaka dokumen** | Tempat menyimpan file laporan di dalam aplikasi. |

### 2.2 Akun, status, dan sesi

Setiap akun memiliki status. Status menentukan apakah Anda dapat masuk dan apa yang terlihat.

| Status | Arti | Yang Anda lihat |
| --- | --- | --- |
| **Menunggu persetujuan** | Pendaftaran belum disetujui Admin. | Halaman pemberitahuan, tanpa menu aplikasi. |
| **Aktif** | Akun sudah disetujui. | Seluruh menu sesuai peran. |
| **Ditolak** | Permintaan akses ditolak. | Halaman pemberitahuan; tidak dapat masuk. |

Akun yang dibuat Admin lewat layar **Pengguna** langsung aktif.

Sesi ATLAS berlaku hingga 30 hari selama browser tidak ditutup. Tidak ada keluar otomatis karena
lama tidak memakai aplikasi. Sesi berakhir bila Anda memilih **Keluar**, menutup seluruh jendela
browser, akun dipakai masuk di perangkat lain, Admin mereset kata sandi atau menghapus akun,
server dinyalakan ulang, atau koneksi ke server terputus.

**Perlu diingat:** satu akun hanya aktif di satu perangkat. Bila akun dipakai di perangkat lain,
perangkat sebelumnya otomatis keluar. Jangan memakai satu akun bersama-sama.

**Mengatur akun sendiri.** Menu titik tiga (**⋮**) di samping nama Anda membuka dua pilihan:
**Pengaturan akun** dan **Keluar**. Di **Pengaturan akun** Anda dapat mengganti nama pengguna,
mengunggah foto profil (JPG, PNG, atau WEBP maksimal 2 MB), menghapus foto profil, dan mengganti
kata sandi. Untuk mengganti kata sandi, masukkan dulu kata sandi sekarang; setelah cocok barulah
dua kolom kata sandi baru muncul. Nama baru langsung berlaku untuk masuk dan tampil di sidebar;
mengubah kata sandi tidak mengeluarkan sesi yang sedang Anda pakai.

**Lupa kata sandi.** Di layar masuk pilih **Lupa kata sandi?**, isi nama pengguna, lalu pilih
**Minta reset password**. Permintaan muncul di halaman **Pengguna** milik Admin. Setelah mengirim,
layar menampilkan pesan **Permintaan sudah dikirim, mohon hubungi admin untuk mempercepat proses.**
Admin akan mereset kata sandi dan menyampaikannya lewat saluran yang aman.

### 2.3 Siapa boleh melakukan apa

| Kegiatan | Pengunjung | Kontributor | Admin |
| --- | :---: | :---: | :---: |
| Melihat Ringkasan, Viewer, Temuan, Laporan, Prosedur | Ya | Ya | Ya |
| Mengubah nama, foto profil, dan kata sandi sendiri | Ya | Ya | Ya |
| Menjalankan simulasi | Ya | Ya | Ya |
| Mencetak dan mengunduh PDF laporan | Ya | Ya | Ya |
| Mencatat dan mengubah temuan | — | Ya | Ya |
| Mengubah tag, tautan, dan scene | — | Ya | Ya |
| Mengirim laporan lewat email | — | Ya | Ya |
| Menyimpan laporan ke pustaka dokumen | — | Ya (lewat **Lampirkan PDF**) | Ya |
| Mengatur template, bagian, dan grup laporan | — | — | Ya |
| Mengatur skenario simulasi dan menghapus hasil | — | — | Ya |
| Membaca log aktivitas dan mengekspor CSV | — | — | Ya |
| Membuka halaman Pengguna dan Pengaturan | — | — | Ya |

Kontributor menyimpan laporan ke Pustaka secara otomatis saat mengirim email dengan
**Lampirkan PDF** aktif; tombol **Simpan ke pustaka** hanya ada untuk Admin.

Tombol yang tidak boleh dipakai disembunyikan atau dinonaktifkan. Bila peran Anda diubah Admin,
muat ulang halaman agar menu menyesuaikan.

### 2.4 Layar utama dan pencarian

Setelah masuk, Anda berada di halaman **Ringkasan**. Susunan layar selalu sama:

- **Menu kiri** untuk berpindah halaman, dikelompokkan menjadi Data lapangan, Pelaporan, dan
  Admin. Angka di samping **Temuan** menunjukkan temuan yang belum selesai.
- **Nama dan peran** di kiri bawah, dengan tombol titik tiga (**⋮**) untuk membuka
  **Pengaturan akun** dan **Keluar**. Di tablet tombol itu berada di deretan ikon; di ponsel
  berada di dalam menu yang dibuka lewat **☰**.
- **Kotak pencarian** di atas untuk mencari tag, scene, atau temuan. Tekan **Ctrl + K** untuk
  langsung menuju kotak itu.
- **Sakelar tema** di kanan atas untuk mengganti tampilan terang atau gelap.
- **Tombol menu** di ponsel untuk membuka menu kiri yang tersembunyi.

Hasil pencarian langsung membuka yang Anda cari: tag disorot di Viewer, scene dibuka di Viewer,
dan temuan dibuka di layar Temuan.

Di **Tautan scene**, **Scene**, **Laporan**, dan **Prosedur**, memilih data atau mengubah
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
  layar meredup; ketuk area gelap itu untuk menutup menu. Di **Viewer 360°**, panorama berada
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
- **Temuan** muncul sebagai hotspot di Viewer dan masuk ke laporan.
- **Tautan scene** menghubungkan panorama satu dengan lainnya.
- **Laporan** mengambil data dari scene, tag, dan temuan yang dipilih.
- **Prosedur** memakai scene dan titik di panorama sebagai lokasi langkah simulasi.

Karena saling terhubung, satu perubahan dapat terlihat di beberapa tempat. Misalnya, temuan baru
langsung tampil di Viewer, Ringkasan, layar Temuan, dan laporan berikutnya.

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
tag pada Viewer dan di tabel **Tag peralatan**. Nilai diperbarui berkala, bukan setiap detik.
Angka berwarna merah berarti sudah lama tidak diperbarui; nilainya bisa masih benar, tetapi tidak
mencerminkan kondisi terkini.

**Email laporan** dikirim memakai server email yang diatur Admin. Saat **Lampirkan PDF** aktif,
email menyertakan tautan unduh yang berlaku 30 hari dan dapat dibuka tanpa masuk aplikasi. Siapa
pun yang memiliki tautan itu dapat mengunduh laporan, jadi kirim hanya kepada penerima yang
berhak.

### 2.8 Menjaga akun dan data

- Jangan membagikan kata sandi; setiap orang memakai akun sendiri.
- Pilih **Keluar** setelah memakai komputer bersama.
- Jangan meneruskan tautan unduh laporan kepada pihak yang tidak berhak.
- Laporkan aktivitas yang tidak Anda kenali kepada Admin.
- Ingat bahwa sebagian penghapusan bersifat permanen.

| Tindakan | Yang ikut terhapus |
| --- | --- |
| Menghapus temuan | Temuan dan lampirannya. |
| Menghapus tag | Tag, datasheet lokal, dan tautan file yang tidak dipakai data lain. |
| Menghapus scene | Seluruh tag, temuan, lampiran, tautan, datasheet, dan foto panorama pada scene itu. |
| Menghapus skenario | Skenario dan langkahnya; hasil percobaan tetap ada. |
| Menghapus akun | Akses akun; temuan dan laporan yang pernah dibuat tetap ada. |

---

## 3. Tutorial

Bagian ini berisi latihan memakai fitur. Semua tutorial dimulai dari halaman yang disebutkan, dan
Anda dapat berhenti di antaranya tanpa kehilangan data yang sudah disimpan.

### 3.1 Masuk, keluar, dan mengenal Ringkasan

**Prasyarat:** alamat aplikasi dan akun aktif sudah disiapkan ({{ref:siap}}).

1. Buka alamat ATLAS yang diberikan Admin.
2. Isi **Nama pengguna** dan **Kata sandi**, lalu pilih **Masuk**. Kedua kolom tampil dengan
   bentuk yang sama; tombol **Tampilkan** di dalam kolom kata sandi memperlihatkan isinya bila
   Anda perlu memeriksa ketikan.
3. Bila akun aktif, aplikasi membuka halaman **Ringkasan**.
4. Perhatikan kotak angka di bagian atas: jumlah scene, tag, temuan, pengguna aktif, dokumen,
   skenario, item laporan, dan hasil simulasi.
5. Baca bagian **Perlu ditindak** untuk melihat temuan terdekat tenggat. Klik salah satu baris
   untuk membuka temuan itu di Viewer, atau pilih **Lihat semua temuan**.
6. Pilih **Muat ulang** bila data berubah dari perangkat lain.
7. Untuk membuka akun sendiri, pilih titik tiga (**⋮**) di samping nama Anda, lalu pilih
   **Pengaturan akun**. Untuk keluar, pilih **Keluar** pada menu yang sama.
8. Di **Pengaturan akun**, ubah **Nama pengguna** lalu pilih **Simpan nama**; nama baru langsung
   tampil di sidebar. Pilih **Unggah foto** untuk mengganti foto profil atau **Hapus foto** untuk
   kembali memakai inisial nama.
9. Untuk mengganti kata sandi, pilih **Ubah kata sandi**, isi **Kata sandi sekarang**, lalu pilih
   **Konfirmasi**. Setelah cocok, isi **Kata sandi baru** dan **Ulangi kata sandi baru**, lalu
   pilih **Simpan kata sandi**. Kata sandi baru minimal 8 karakter, minimal 4 karakter berbeda,
   dan tidak sama dengan nama pengguna.

**Perlu diingat:** bila akun masih menunggu persetujuan, yang tampil adalah halaman pemberitahuan.
Hubungi Admin agar permintaan Anda disetujui.

**Bila lupa kata sandi:** pada layar masuk pilih **Lupa kata sandi?**. Kolom yang tampil hanya
**Nama pengguna**. Isi nama pengguna, lalu pilih **Minta reset password**. Setelah itu layar
menampilkan **Permintaan sudah dikirim, mohon hubungi admin untuk mempercepat proses.** Permintaan
masuk ke halaman **Pengguna** milik Admin ({{ref:pengguna}}); hubungi Admin bila perlu dipercepat.
Anda dapat kembali ke layar masuk lewat **Kembali ke halaman masuk**.

**Bila belum punya akun:** buka halaman masuk, pilih tab **Minta akses**, isi **Nama pengguna**,
**Kata sandi**, dan **Ulangi kata sandi**, lalu pilih **Kirim permintaan**. Permintaan masuk ke
daftar Admin dan harus disetujui sebelum Anda dapat masuk ({{ref:pengguna}}). Anda belum bisa
memakai aplikasi selama permintaan masih menunggu.

### 3.2 Menjelajah panorama di Viewer 360°

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan scene dengan foto panorama sudah dibuat ({{ref:scene}}); untuk berpindah lewat peta, scene perlu koordinat dan tautan ({{ref:tautan}}).

1. Pilih **Viewer 360°** pada menu kiri.
2. Pilih scene dari daftar di atas panorama atau dari peta **Posisi di area**.
3. Seret panorama dengan mouse, atau geser dengan jari, untuk melihat ke segala arah.
4. Gunakan tombol perbesar, perkecil, dan layar penuh di kiri bawah panorama bila perlu.
   Ketiga tombol diletakkan tepat di atas **pita horizon** sehingga tidak tertutup pita itu,
   baik di komputer maupun di ponsel.
5. Klik **pita horizon** untuk memutar pandangan ke arah mata angin tertentu.
6. Klik hotspot untuk membuka panel di kanan:
   - **Tag** menampilkan nomor tag, keterangan alat, datasheet, dan nilai proses.
   - **Temuan** menampilkan status, PIC, tenggat, deskripsi, serta foto dan video. Penanda temuan
     di panorama memakai ikon sesuai jenisnya. Warna titik status di daftar **Temuan di scene ini**:
     biru untuk **Terbuka**, kuning untuk **Dikerjakan**, dan hijau untuk **Selesai**. Tanda
     berbentuk belah ketupat pada **pita horizon** juga mengikuti warna status itu, sehingga arah
     temuan **Terbuka** tampak biru dan **Dikerjakan** kuning.
     Foto dan video tampil sebagai gambar kecil di bawah keterangan. Pilih salah satu untuk
     melihatnya berukuran besar; pada penampil besar tersedia **Sebelumnya**, **Berikutnya**,
     dan **Tutup**.
     Daftar **Temuan di scene ini** menampilkan lima temuan sekaligus. Bila jumlahnya lebih,
     daftar bergulir sendiri sehingga peta **Posisi di area** di bawahnya tidak terdorong.
   - **Tautan** langsung membawa Anda ke scene tujuan; panel tidak terbuka.
7. Bila scene memiliki koordinat, klik scene lain pada peta **Posisi di area** untuk berpindah.

Saat pertama dibuka, panorama diunduh lebih dulu dan muncul tulisan “Mengunduh panorama…”. Setelah
pernah dibuka, pemuatan berikutnya lebih cepat karena salinan sementara disimpan di browser.

### 3.3 Mencari tag, scene, atau temuan

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan sudah ada data yang dapat dicari; tag dan scene dibuka di Viewer ({{ref:viewer}}), temuan di layar Temuan ({{ref:temuan}}).

1. Tekan **Ctrl + K**, atau klik kotak pencarian di bagian atas.
2. Ketik nomor tag, ID scene, judul scene, atau judul temuan.
3. Pilih hasil yang muncul.
4. Tag dan scene terbuka di Viewer; temuan terbuka di layar **Temuan** dengan baris yang disorot.

Bila tidak ada hasil, periksa ejaan atau gunakan ID yang persis, misalnya `TK-04` atau nomor tag
lengkap.

### 3.4 Membaca dan menyaring Temuan

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan temuan sudah dicatat ({{ref:catat}}).

1. Pilih **Temuan** pada menu kiri.
2. Pilih tab **Belum selesai**, **Lewat tenggat**, **Selesai**, atau **Semua**.
3. Persempit daftar dengan pilihan **Semua area**, **Semua scene**, **Semua jenis**, atau kotak
   pencarian yang bertuliskan **Cari judul, ID, scene, atau PIC**.
4. Klik satu baris untuk membuka panel detail di kanan.
5. Di panel detail, pilih **Lihat di Viewer** untuk melihat lokasi temuan di panorama.
6. Pilih **Unduh CSV** bila daftar perlu diolah di Excel. Isi CSV mengikuti filter yang aktif.
7. Pilih **Hapus filter** untuk kembali ke daftar lengkap.

Di ponsel, panel detail tampil di atas tabel daftar temuan sehingga Anda tidak perlu menggulir
melewati daftar untuk membaca detail. Di komputer, bila isi panel lebih tinggi daripada layar,
panel detail bergulir sendiri tanpa menggeser daftar di sebelahnya. Roda mouse tetap menggeser
panel meski penunjuk berada di atas lampiran atau **Riwayat status**; daftar yang sudah mencapai
ujung meneruskan gulir ke panel.

Temuan lewat tenggat ditandai merah dan muncul di **Perlu ditindak** pada Ringkasan. Temuan
**Selesai** tidak dihitung aktif dan tidak tampil sebagai hotspot di Viewer. Status ditandai warna
yang sama di seluruh aplikasi: **Terbuka** biru, **Dikerjakan** kuning, dan **Selesai** hijau.
Ikon di depan judul menunjukkan jenis temuan.

<!-- book:pengunjung -->

### 3.5 Membaca nilai proses di panel tag

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan tag yang terhubung ke titik PI sudah dipasang pada scene ({{ref:tag}}).

1. Buka **Viewer 360°**, pilih scene, lalu klik hotspot bertanda tag pada panorama.
2. Panel kanan menampilkan nomor tag dan tulisan **Tag peralatan**, diikuti judul, **Equipment ID**,
   **Pabrikan**, **Model**, **Spesifikasi**, **Lokasi**, tanggal **Dipasang**, **Variabel PI**, dan
   **Datasheet**.
3. Gulir ke bagian **Nilai PI Historian**.
4. Bila tag terhubung, Anda melihat angka nilai terakhir beserta satuannya. Di bawahnya tertulis
   keterangan seperti “Diperbarui 12 detik lalu · TAG-01 · dibaca tiap 60 detik”.
5. Bila keterangan berubah menjadi “**Tidak update sejak** …” dengan warna merah, nilai yang tampil
   sudah lama tidak diperbarui. Jangan memakainya sebagai dasar keputusan; laporkan ke Admin.
6. Bila muncul tulisan “Tag ini tidak terhubung ke titik PI.” atau “PI belum dikonfigurasi”, tag itu
   memang belum punya nilai proses. Data lain pada tag tetap dapat dibaca.
7. Bila koneksi ke nilai proses gagal, muncul pesan error dan tombol **Coba lagi**. Tunggu sebentar,
   lalu pilih tombol itu sekali lagi.
8. Klik nama berkas pada **Datasheet** untuk membuka dokumen PDF peralatan di tab baru.

Badge kecil di samping hotspot menampilkan nilai terakhir tanpa harus membuka panel. Badge berubah
merah saat nilainya expired. Bila tag sulit ditemukan di panorama, tekan **Ctrl + K** dan cari nomor
tag-nya.

**Catatan:** integrasi nilai proses PI Historian telah terhubung secara penuh. Pastikan titik PI pada instrumen telah disesuaikan dengan tag pada PI Data Archive Pertamina (misalnya format `CDU.PI1011.PV` atau `\\PTMRU5BPNPPIS01\1:FC0862.PV`). Jika nilai tidak tampil, periksa status koneksi PI pada menu Pengaturan bersama tim TI.

### 3.6 Membuka dokumen laporan yang tersimpan

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan Admin sudah menyimpan laporan ke Pustaka dokumen ({{ref:pustaka}}).

1. Pilih **Laporan** pada menu kiri.
2. Buka tab **Pustaka dokumen**. Tab ini berisi PDF laporan yang pernah disimpan.
3. Ketik nama laporan atau nama folder pada kotak pencarian yang bertuliskan **Cari nama atau
   folder** untuk mempersempit daftar.
4. Pilih **Unduh** pada baris yang Anda butuhkan. Berkas PDF tersimpan ke perangkat Anda.
5. Buka tab **Riwayat** untuk melihat catatan penggunaan laporan: **Aksi**, **Laporan**, **Berkas**,
   **Oleh**, dan **Waktu**.
6. Gunakan **Riwayat** untuk memastikan laporan mana yang sudah dibuat, dicetak, diunduh, atau
   dikirim, serta siapa yang melakukannya.

Tab **Pustaka dokumen** dan **Riwayat** bersifat baca saja bagi Pengunjung: Anda dapat mencari,
membuka, dan mengunduh, tetapi tidak dapat menghapus dokumen atau mengubah catatan.

<!-- /book -->

<!-- role:kontributor -->

### 3.5 Mencatat dan memperbarui temuan

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan scene dengan panorama sudah dibuat ({{ref:scene}}); tag dan tautan bersifat opsional ({{ref:tag}}, {{ref:tautan}}).

**Mencatat temuan baru:**

1. Buka **Ringkasan** atau **Temuan**, lalu pilih **Catat temuan**. Aplikasi membuka Viewer dalam
   mode penempatan.
2. Klik lokasi temuan pada panorama. Anda juga dapat menekan Enter untuk menaruhnya di tengah
   pandangan, atau Esc untuk membatalkan.
3. Isi formulir:

| Isian | Keterangan |
| --- | --- |
| **Judul** | Wajib, maksimal 200 karakter. |
| **Jenis** | Pilih jenis dari daftar berikon. |
| **Status** | Terbuka, Dikerjakan, atau Selesai. |
| **PIC dan Tenggat** | Penanggung jawab dan tanggal batas penyelesaian. |
| **Deskripsi** | Penjelasan kondisi, maksimal 5000 karakter. |
| **Lampiran foto atau video** | Paling banyak 5 file; foto 8 MB, video 25 MB. |

4. Pilih **Simpan**. Temuan langsung tampil sebagai hotspot dan masuk ke layar **Temuan**.

**Memperbarui temuan:**

1. Buka **Temuan**, lalu klik baris temuan.
2. Pada panel detail, pilih status baru pada daftar status, lalu pilih **Simpan status**.
3. Pilih **Ubah** untuk memperbaiki judul, jenis, PIC, tenggat, deskripsi, atau lampiran.
4. Pilih **Hapus** bila temuan memang tidak berlaku, lalu konfirmasi.

Riwayat status mencatat siapa yang mengubah dan kapan dan menampilkan lima catatan sekaligus.
Bila catatannya lebih, daftar bergulir sendiri di dalam panel. Gunakan riwayat untuk menelusuri
kembali perubahan sebelum menyimpulkan sesuatu.

**Saran:** ambil foto dari beberapa sudut dan sebutkan lokasi serta bagian alat yang bermasalah di
deskripsi.

### 3.6 Menambah dan merawat tag peralatan

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan scene dengan panorama sudah dibuat ({{ref:scene}}).

**Menambah tag:**

1. Buka **Tag peralatan**, lalu pilih **Tambah tag**. Aplikasi membuka Viewer dalam mode
   penempatan.
2. Klik titik pada panorama. Bila ingin memakai scene lain, buka scene itu lewat pemilih scene;
   mode penempatan tetap aktif.
3. Isi formulir:

| Kelompok isian | Keterangan |
| --- | --- |
| **Nomor tag** | Wajib, maksimal 200 karakter. |
| **Ikon, Tautan, Keterangan** | Simbol di panorama, alamat referensi, dan penjelasan singkat alat. |
| **Equipment ID, Tanggal pasang, Pabrikan, Model, Spesifikasi, Lokasi** | Identitas dan data teknis peralatan. |
| **Titik PI, Satuan PI, Nama variabel PI** | Titik data proses yang dipantau, satuannya, dan nama yang tampil. |
| **Batas expired PI (menit)** | 1–10080 menit; kosongkan untuk memakai batas dari Pengaturan. |
| **Datasheet** | URL file atau unggahan PDF maksimal 20 MB; bila keduanya diisi, file yang dipakai. |

4. Pilih **Simpan**.

Gunakan kotak pencarian, pilihan **Semua area**, dan pilihan **Semua scene** untuk mempersempit
daftar tag. Kolom **Pabrikan** dan **Model** yang masih kosong menampilkan tulisan abu-abu sebagai
petunjuk.

**Mengubah beberapa tag sekaligus:**

1. Ubah **Keterangan**, **Pabrikan**, atau **Model** langsung di dalam sel tabel, atau klik
   panah di samping nomor tag untuk membuka baris **Semua data**.
2. Baris **Semua data** menampilkan seluruh isian yang bisa disunting: nomor tag, ikon,
   Equipment ID, tanggal pasang, spesifikasi, lokasi, titik PI, satuan PI, nama variabel PI,
   batas expired PI, dan tautan.
3. Isian yang berubah ditandai kuning.
4. Pilih **Simpan semua** untuk menyimpan, atau **Buang perubahan** untuk membatalkan.

**Mengunggah datasheet:** pilih **Unggah** pada baris tag, atau **Ganti** bila sudah ada. File
harus PDF maksimal 20 MB.

**Membaca nilai proses:** tag yang terhubung ke titik PI menampilkan angka terbaru dan waktu
pembaruan. Tag tanpa titik PI menampilkan **Tidak terhubung**, atau **PI belum diatur** bila
Pengaturan PI masih kosong.

**Catatan:** integrasi PI Historian telah siap produksi. Data titik PI (`pi_tag`), satuan (`pi_unit`), nama variabel (`pi_var_name`), dan batas waktu expired (`pi_stale_minutes`) akan langsung disinkronkan ke badge realtime pada Viewer 360° dan tabel monitoring Tag.

### 3.7 Membuat tautan antar-scene

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan minimal dua scene sudah dibuat ({{ref:scene}}).

1. Buka **Tautan scene**, lalu pilih scene asal. Kotak pencarian, pilihan **Semua area**, dan
   pilihan scene mempersempit daftar; memilih scene pada pilihan itu langsung membuka detailnya.
   Di ponsel, detail scene tampil di atas tabel.
2. Pilih **Tambah tautan dari [nama scene]**.
3. Klik titik pada panorama scene asal untuk memasang pin.
4. Tentukan **Scene tujuan** (wajib), **Label panah** (misalnya “Ke kolom T-101”), **Arah panah**, dan
   pandangan saat tiba. Bila pandangan dikosongkan, scene tujuan memakai pandangan awalnya.
5. Pilih **Simpan**.
6. Untuk perpindahan dua arah, ulangi dari scene tujuan.

Pilih **Ubah** pada baris tautan untuk memperbaiki tujuan, label, atau arah. Pilih **Hapus** lalu
konfirmasi bila tautan tidak dipakai lagi.

Detail scene menampilkan daftar **Keluar dari scene ini** dan **Masuk ke scene ini**. Keduanya
menampilkan lima baris sekaligus; bila lebih, daftar bergulir sendiri di dalam panel detail.
Bila isi panel detail melebihi tinggi layar, panel bergulir sendiri; setelah daftar mencapai
ujungnya, gulir diteruskan ke panel.

**Perlu diingat:** scene tidak dapat menjadi tujuan bagi dirinya sendiri. Menghapus scene juga
menghapus semua tautan masuk dan keluar dari scene itu.

### 3.8 Membuat dan merawat scene

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan foto panorama 2:1 sudah disiapkan; batas ukuran file ada di {{ref:batas}}.

**Membuat scene:**

1. Buka **Scene**, lalu pilih **Scene baru**.
2. Pilih **Unggah Foto 360** (wajib untuk scene baru): JPG atau PNG, maksimal 50 MB, panorama penuh 2:1.
3. Isi formulir:

| Isian | Keterangan |
| --- | --- |
| **ID scene dan Area** | ID wajib dan unik, misalnya `TK-04`. Area sebaiknya seragam dengan scene lain. |
| **Judul dan Waktu ambil** | Nama yang tampil dan tanggal/jam foto diambil. |
| **Latitude dan Longitude** | Koordinat lokasi; dapat diisi manual atau dengan mengklik peta. |
| **H.FOV kamera dan Offset utara** | H.FOV 1–360 derajat (bawaan 90); offset utara 0–359 derajat. |
| **Pandangan awal** | Arah pandang saat scene pertama kali dibuka. |

4. Pilih **Baca GPS & tanggal (EXIF)** untuk mengambil data dari foto, lalu pilih **Gunakan
   koordinat & tanggal gambar**. Bila isian sudah berisi data, muncul dialog pembanding.
5. Koreksi posisi di peta bila perlu, lalu pilih **Simpan scene**.

**Mengubah scene:**

1. Pilih scene dari daftar, lalu ubah isian yang perlu.
2. Pilih **Ganti foto** bila panorama diganti.
3. Untuk arah utara dan pandangan awal, gunakan **Atur dari Viewer**: putar panorama ke arah yang
   benar, lalu pilih **Arah ini utara** atau **Jadikan pandangan awal**.
4. Pilih **Simpan perubahan**.

**Menghapus scene:** pilih **Hapus scene**, lalu konfirmasi. Seluruh tag, temuan, lampiran,
tautan, datasheet, dan foto panorama pada scene itu ikut terhapus dan tidak dapat dikembalikan.

**Perlu diingat:** peta memerlukan internet. Bila peta kosong, isi koordinat secara manual.
Sebaiknya ID scene tidak diubah setelah dipakai di laporan atau prosedur.

<!-- /role -->

### 3.9 Menyusun laporan, mencetak, dan mengunduh PDF

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan data temuan atau tag sudah ada ({{ref:temuan}}); template laporan disiapkan Admin ({{ref:pustaka}}).

1. Buka **Laporan**, lalu tab **Susun laporan**.
2. Pilih **Template** (wajib; tombol aksi nonaktif sebelum template dipilih) di panel kiri. Di bawahnya tampil **Isi template**, yaitu bagian-bagian
   laporan.
3. Pilih **Grup cakupan** bila laporan hanya boleh memuat scene tertentu.
4. Ubah **Judul dokumen** bila perlu. Judul ini tampil di bagian atas laporan.
5. Periksa pratinjau A4 di panel kanan.
6. Pilih **Unduh PDF** untuk menyimpan file ke perangkat, atau **Cetak** untuk membuka jendela
   cetak browser dengan ukuran A4.

Pratinjau, hasil cetak, PDF, isi pustaka, dan lampiran email memakai isi yang sama. PDF dibuat
dari teks asli sehingga dapat dipilih, dicari, dan tetap tajam saat diperbesar.

Bila dokumen lebih panjang dari layar, panel **Template** di kiri dan **Kirim dan simpan** di kanan
ikut bergulir sehingga tetap terlihat selama Anda memeriksa pratinjau.

**Perlu diingat:** bila template belum punya bagian, pratinjau kosong. Hubungi Admin untuk
melengkapi template.

<!-- role:kontributor -->

### 3.10 Mengirim laporan lewat email

**Prasyarat:** laporan sudah disusun ({{ref:laporan}}) dan email laporan sudah diatur Admin ({{ref:pengaturan}}).

1. Buka **Laporan**, tab **Susun laporan**, lalu pilih template dan grup cakupan.
2. Isi **Penerima** (wajib); pisahkan beberapa alamat dengan koma.
3. Biarkan **Lampirkan PDF** aktif bila PDF ingin ikut terlampir. Matikan bila hanya ingin mengirim
   email tanpa lampiran.
4. Pilih **Kirim email**. Setelah proses selesai, aplikasi menampilkan **Laporan sudah terkirim**
   bila email berhasil, atau **Laporan gagal terkirim** beserta alasan dan kode galat (misalnya
   **E-709** untuk kegagalan server email) bila pengiriman gagal.
5. Buka tab **Riwayat** untuk memastikan email tercatat **Dikirim** atau **Gagal dikirim**.

Bila **Lampirkan PDF** aktif, PDF otomatis tersimpan di **Pustaka dokumen** dan email menyertakan
tautan unduh yang berlaku 30 hari. Perlakukan tautan itu seperti dokumen rahasia.

<!-- /role -->

<!-- role:admin -->

### 3.11 Menyimpan laporan dan mengelola isinya

**Prasyarat:** laporan sudah disusun ({{ref:laporan}}) dan Anda masuk sebagai Admin ({{ref:masuk}}).

**Menyimpan ke pustaka:**

1. Buka **Laporan**, tab **Susun laporan**, lalu pilih template dan grup cakupan.
2. Pilih **Simpan ke pustaka**. PDF masuk ke tab **Pustaka dokumen**.

**Mengatur template, bagian, dan grup:**

1. Buka **Laporan**, lalu tab **Kelola**.
2. Pada kartu **Bagian laporan**, pilih **Bagian baru**. Isi **Judul bagian** (wajib), pilih **Jenis**
   (Statistik temuan, Daftar temuan, Ringkasan tag, atau Catatan), lalu atur **Scene**, **Status
   temuan**, dan **Jenis temuan** bila diperlukan. Pilih **Simpan bagian**.
3. Pada kartu **Template laporan**, pilih **Template baru**. Isi **Nama template** (wajib), centang bagian
   yang dipakai, lalu pilih **Simpan template**. Urutan bagian mengikuti bagian yang tersimpan.
4. Pada kartu **Grup cakupan**, pilih **Grup baru**. Isi **Nama grup** (wajib), pilih **Scene dalam grup**,
   dan **Penerima tetap** bila perlu. Pilih **Simpan grup**.
5. Gunakan kolom pencarian di setiap kartu untuk menemukan data yang sudah banyak.

Menghapus template, bagian, atau grup tidak menghapus dokumen di pustaka dan tidak mengubah
laporan yang sudah terkirim. Memperluas grup ke **Semua scene** meminta konfirmasi.

**Mengelola pustaka dan riwayat:**

- Tab **Pustaka dokumen** menyimpan PDF laporan dan dokumen pendukung. Pilih **Unggah Berkas**
  atau tarik file ke kotak unggah. Folder diisi bebas, dan daftar dapat dicari dengan **Cari dokumen**.
- Tab **Riwayat** mencatat kegiatan **Dikirim**, **Gagal dikirim**, **Disimpan**, serta **Dicetak
  atau diunduh**, lengkap dengan pengguna dan waktu. Kolom **Tujuan** hanya terlihat oleh Admin.
- Riwayat dapat dicari dengan **Cari riwayat** dan diurutkan **Terbaru dulu** atau **Terlama
  dulu**.

<!-- /role -->

### 3.12 Menjalankan simulasi Prosedur

**Prasyarat:** sudah masuk ({{ref:masuk}}) dan skenario sudah dibuat Admin ({{ref:skenario}}); bila skenario terbatas, nama Anda harus terdaftar.

1. Buka **Prosedur**, lalu pilih skenario dari daftar.
2. Periksa deskripsi, batas waktu, dan daftar langkah di panel detail.
3. Pilih **Mulai simulasi**.
4. Ikuti instruksi pada panel kanan. Klik nomor langkah di panorama, lalu pilih tindakan yang benar
   pada panel kanan. Bila langkah berada di scene lain, klik langkah itu untuk berpindah scene.
5. Pilih **Selesaikan simulasi** untuk mengakhiri lebih awal, atau biarkan waktu berjalan.
   **Batalkan** menghentikan simulasi tanpa menyimpan hasil.
6. Setelah selesai, nilai dan status kelulusan muncul di **Run terakhir**.
7. Pilih **Ulangi** untuk mencoba lagi, atau **Kembali ke Prosedur**.
8. Buka **PDF** pada daftar hasil bila ringkasan satu percobaan perlu diunduh.

Nilai dihitung otomatis. Nilai awal adalah persentase langkah wajib yang selesai. Pilihan yang
salah, langkah **Harus berurutan** yang dikerjakan tidak sesuai urutan, dan waktu habis mengurangi
nilai sesuai pengaturan skenario. Peserta lulus bila waktu tidak habis dan nilainya mencapai
**Nilai lulus**.

**Perlu diingat:** bila skenario hanya untuk peserta tertentu, Anda harus terdaftar. Hubungi Admin
bila nama Anda belum ada di daftar peserta.

<!-- role:admin -->

### 3.13 Membuat skenario simulasi

**Prasyarat:** sudah masuk sebagai Admin ({{ref:masuk}}) dan scene dengan panorama sudah dibuat ({{ref:scene}}).

1. Buka **Prosedur**, lalu pilih **Skenario baru**.
2. Isi **Judul skenario** (wajib) dan **Deskripsi**.
3. Atur waktu dan penilaian:

| Isian | Arti |
| --- | --- |
| **Batas waktu (menit)** | Kosongkan bila simulasi tidak dibatasi waktu. |
| **Peringatan checkpoint (menit)** | Waktu tersisa saat peserta diberi peringatan; harus lebih kecil dari batas waktu. |
| **Nilai lulus (%)** | Nilai minimal untuk lulus. Bawaan 80. |
| **Potongan salah pilih (%)** | Pengurangan nilai setiap pilihan yang salah. Bawaan 5. |
| **Potongan tidak berurutan (%)** | Pengurangan nilai setiap langkah yang tidak sesuai urutan. Bawaan 20. |
| **Potongan waktu habis (%)** | Pengurangan nilai bila waktu habis. Bawaan 20. |

4. Tentukan **Pengguna terdaftar** bila skenario hanya untuk peserta tertentu; kosongkan atau pilih
   **Semua pengguna** agar semua dapat menjalankan.
5. Pilih **Tambah langkah**, lalu isi **Judul langkah**, **Instruksi** (wajib), **Scene titik langkah**,
   centang **Wajib** bila menentukan nilai, dan pilih **Urutan** (**Harus berurutan** atau **Boleh
   kapan saja**).
6. Pilih **Tempatkan di panorama** (wajib) untuk menentukan titik klik. Bila scene diganti, titik harus
   ditempatkan ulang.
7. Bila perlu, isi **Jeda setelah langkah (detik)** dan **Pesan selama jeda**.
8. Isi **Pilihan tindakan (tandai yang benar)** (wajib): tambahkan dua tindakan atau lebih, tandai tepat
   satu yang benar, dan isi **Umpan balik bila dipilih (opsional)**.
9. Atur urutan langkah dengan **Naik** dan **Turun**. Pilih **Hapus langkah** bila ada langkah yang
   tidak dipakai.
10. Pilih **Simpan skenario**.

**Memeriksa hasil simulasi:**

1. Pada layar **Prosedur**, buka **Run terakhir**.
2. Tabel hasil memuat peserta, waktu, durasi, nilai, langkah pertama yang salah, dan status.
3. Saring hasil berdasarkan peserta, lalu unduh **PDF** bila perlu.
4. Pilih **Hapus** untuk membuang hasil yang tidak valid.

Hasil percobaan tidak berubah walaupun skenario diedit setelahnya, karena setiap percobaan
menyimpan salinan skenario saat dimulai. Menghapus skenario tidak menghapus hasil yang sudah
tercatat; hasil itu diberi tanda **versi lama**.

### 3.14 Mengelola akun pengguna

**Prasyarat:** sudah masuk sebagai Admin ({{ref:masuk}}).

1. Buka **Pengguna** pada menu kiri.
2. Untuk menyetujui permintaan, pilih **Peran saat disetujui** pada baris akun yang menunggu, lalu
   pilih **Setujui**. Pilih **Tolak** bila permintaan tidak disetujui. Akun yang ditolak dapat
   dikembalikan ke daftar tunggu dengan **Pulihkan**.
3. Untuk menambah akun, pilih **Tambah akun**, isi **Nama pengguna**, **Kata sandi awal**, dan
   **Peran**, lalu pilih **Tambah akun**. Akun baru langsung aktif.
4. Untuk mengubah peran, pilih peran baru pada baris akun. Perubahan berlaku saat pengguna memuat
   halaman berikutnya.
5. Untuk mereset kata sandi, pilih **Reset kata sandi**, gunakan atau ganti kata sandi sementara
   yang diusulkan, lalu konfirmasi. Kata sandi baru hanya tampil sekali; gunakan **Salin** dan
   sampaikan lewat saluran yang aman.
6. Permintaan **Lupa kata sandi** dari layar masuk tampil paling atas pada bagian **Permintaan
   reset kata sandi**, lengkap dengan nama akun dan waktu permintaan. Pilih **Reset kata sandi**
   untuk membuat kata sandi sementara bagi akun itu, atau **Tandai selesai** bila kata sandi sudah
   Anda sampaikan. Satu akun hanya punya satu permintaan terbuka; permintaan berulang dalam
   10 menit tidak menambah baris baru.
7. Untuk menghapus akun, pilih **Hapus**, lalu konfirmasi. Akun tidak dapat masuk lagi, tetapi
   temuan dan laporan yang pernah dibuatnya tetap tersimpan.
8. Gunakan kotak **Cari nama akun** dan pilihan **Semua status**, **Menunggu persetujuan**,
   **Akun aktif**, atau **Akun ditolak** untuk menyaring daftar.

Tabel **Yang bisa dilakukan tiap peran** menjelaskan hak setiap peran. Di ponsel, tabel itu tampil
di atas antrean **Menunggu persetujuan** agar mudah dibaca lebih dulu.

**Perlu diingat:** Admin aktif terakhir tidak dapat dihapus atau diturunkan perannya. Tambahkan
Admin lain lebih dulu. Baris akun Anda ditandai **Akun Anda**, dan perubahan akun sendiri dilakukan
oleh Admin lain.

### 3.15 Mengatur nilai proses dan email laporan

**Prasyarat:** sudah masuk sebagai Admin ({{ref:masuk}}) dan data koneksi PI/email sudah tersedia; penjelasan nilainya ada di {{ref:nilai}}.

**Nilai proses (PI Historian):**

1. Buka **Pengaturan**.
2. Pada bagian **PI Historian**, isi **Alamat PI Web API** (wajib), **Nama pengguna** (wajib), dan
   **Kata sandi** (wajib saat belum pernah disimpan).
3. Atur **Interval baca** (5–3600 detik) dan **Nilai dianggap expired setelah** (bawaan 5 menit).
4. Biarkan **Abaikan verifikasi sertifikat TLS** mati, kecuali tim TI meminta untuk server dengan
   sertifikat buatan sendiri.
5. Pilih **Simpan**, lalu **Uji koneksi**. Pengujian memakai pengaturan yang sudah disimpan.
6. Buka Viewer dan periksa nilai pada tag yang punya titik PI.

**Kompatibilitas:** alamat PI Web API, akun, interval baca, dan pilihan abaikan verifikasi TLS yang
dipakai aplikasi lama dapat dipakai apa adanya. Yang dibutuhkan hanya alamat yang berakhiran
`/piwebapi` dan titik PI pada setiap tag; proxy CORS tidak diperlukan karena server ATLAS yang
menghubungi PI. Kata sandi tetap hanya tersimpan di server.

**Alamat dan pembaruan otomatis:** alamat harus lengkap diawali `http://` atau `https://` dan tidak
boleh memuat nama pengguna atau kata sandi di dalamnya; isi kredensial pada kolom **Nama pengguna**
dan **Kata sandi** yang terpisah. Setelah disimpan, Viewer dan halaman **Tag** membaca ulang nilai
sesuai **Interval baca** tanpa perlu memuat ulang halaman, dan perubahan interval langsung berlaku
pada pembacaan berikutnya. Bila server PI sedang tidak dapat dihubungi, nilai terakhir tetap tampil
dengan keterangan **gagal diperbarui** dan tombol **Coba lagi**. Titik PI yang dibuat ulang di server
dikenali ulang otomatis. Pengguna selain Admin hanya melihat pesan singkat bahwa nilai PI tidak
tersedia dan perlu menghubungi administrator, sedangkan detail teknis ditampilkan untuk Admin.

**Email laporan:**

1. Pada bagian **Email laporan**, isi **Host SMTP** (wajib), **Port**, **Nama pengguna** (wajib),
   **Kata sandi** (wajib saat belum pernah disimpan), dan **Alamat pengirim** (wajib).
2. Biarkan **Pakai TLS (STARTTLS)** aktif bila server mendukung koneksi aman. Port 465 otomatis
   memakai SMTPS.
3. Pilih **Simpan**, lalu **Kirim email uji**.
4. Periksa kotak masuk alamat pengirim, termasuk folder spam.

Kata sandi PI dan email tidak pernah dikirim kembali ke browser. Bila kolom kata sandi dibiarkan
kosong saat menyimpan, kata sandi lama tetap dipakai. Bila pengelola server menyimpan kata sandi
lewat variabel lingkungan (`ATLAS_PI_PASSWORD` atau `ATLAS_SMTP_PASSWORD`), kolom **Kata sandi**
dinonaktifkan dan tidak dapat diubah dari aplikasi; hubungi pengelola server untuk menggantinya. Bila PI belum diatur, Viewer menampilkan
**PI belum dikonfigurasi**; bila email belum diatur, **Kirim email** pada laporan tidak berhasil.

**Catatan:** integrasi AVEVA PI Web API telah terhubung secara penuh. Gunakan tombol **Uji koneksi** untuk memverifikasi ketersediaan endpoint `/system/versions` sebelum mengaktifkan pembacaan data operasional di kilang. Titik PI, autentikasi, dan jaringan server dapat dipantau langsung melalui halaman ini.

### 3.16 Membaca log aktivitas

**Prasyarat:** sudah masuk sebagai Admin ({{ref:masuk}}).

Halaman **Log aktivitas** mencatat kegiatan penting di aplikasi sehingga Admin dapat menelusuri
siapa melakukan apa dan kapan. Isinya antara lain masuk, percobaan masuk gagal, keluar, perubahan
akun, scene, tautan, tag, temuan, laporan, prosedur, dan pengaturan.

1. Buka **Log aktivitas** pada menu kiri, di kelompok **Admin**.
2. Baca ringkasan di bawah judul: jumlah aktivitas **24 jam terakhir**, jumlah yang perlu
   perhatian, dan total catatan tersimpan.
3. Untuk mempersempit daftar, gunakan **Cari ringkasan, pengguna, atau tindakan**, pilihan
   **Kategori**, pilihan **Tingkat**, serta isian tanggal **Dari** dan **Sampai**. Isian tanggal
   tampil sebagai kotak dengan ikon kalender yang seragam dengan kotak pencarian dan pilihan di
   sebelahnya; klik ikon kalender atau ketik tanggal langsung. Pilih **Atur ulang** untuk
   mengembalikan semua filter.
4. Pilih **Detail** pada sebuah baris untuk melihat tindakan asli, waktu UTC, ID pengguna,
   perangkat yang dipakai, dan rincian tambahan. Pilih **Tutup** untuk melipatnya kembali.
5. Gunakan **Sebelumnya** dan **Berikutnya** di bawah tabel untuk berpindah halaman.
6. Untuk menyimpan catatan yang sedang tampil, pilih **Ekspor CSV**. Berkas CSV mengikuti filter
   yang aktif, berisi paling banyak 10.000 catatan terbaru, dan dapat dibuka di Excel.
   **Waktu (UTC)** pada CSV dan **Detail** memakai UTC, sedangkan kolom waktu di daftar memakai
   waktu setempat komputer Anda.

**Kategori** berisi kelompok **Masuk & sesi**, **Akun pengguna**, **Scene**, **Tautan scene**,
**Tag peralatan**, **Temuan**, **Laporan**, **Prosedur**, dan **Pengaturan**. **Tingkat** berisi
**Informasi**, **Peringatan**, dan **Kritis**; kegiatan berisiko seperti penghapusan, penggantian
peran, reset kata sandi, atau percobaan masuk gagal diberi tingkat **Peringatan**. Pilihan
**Kritis** sudah tersedia untuk kegiatan yang sangat berbahaya, tetapi saat ini belum ada kegiatan
yang dicatat pada tingkat itu sehingga daftarnya bisa kosong.

**Perlu diingat:** halaman ini hanya untuk membaca. Tidak ada tombol hapus atau ubah, dan catatan
audit tidak dapat dihapus dari aplikasi. Waktu di daftar ditampilkan dalam waktu setempat komputer
Anda; **Detail** dan **Ekspor CSV** memakai UTC. Kata sandi, token, dan isi cookie tidak pernah
dicatat. Bila aktivitas mencurigakan terlihat, catat waktu dan nama penggunanya, lalu hubungi kontak
insiden di Bagian 4.4.

<!-- /role -->

---

## 4. Bantuan dan Penanganan Masalah

### 4.1 Langkah pertama saat ada masalah

1. Pastikan Anda sudah masuk dan akun Anda aktif.
2. Muat ulang halaman.
3. Baca pesan di layar, bukan hanya tombol yang tidak berfungsi. Pesan error dari server diakhiri
   kode berformat **E-###**; pesan pemeriksaan formulir di layar kadang tampil tanpa kode.
4. Periksa koneksi jaringan, lalu coba browser lain.
5. Bila masalah berlanjut, hubungi bantuan dengan informasi di Bagian 4.4.

### 4.2 Masalah umum dan solusinya

| Yang terlihat | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| “Username atau password salah!” | Salah ketik atau akun belum ada. | Periksa huruf besar/kecil, lalu coba lagi. |
| “Terlalu banyak percobaan login gagal…” | Terlalu sering salah kata sandi. | Tunggu 15 menit, lalu coba lagi. |
| Halaman “Permintaan akses sedang ditinjau” | Akun belum disetujui. | Hubungi Admin. |
| Halaman “Permintaan akses ditolak” | Permintaan ditolak. | Hubungi Admin untuk peninjauan ulang. |
| Tiba-tiba keluar | Akun dipakai di perangkat lain, direset Admin, atau koneksi terputus. | Masuk kembali dengan satu perangkat. |
| Halaman kosong atau terus memuat | Koneksi terputus atau server lambat. | Muat ulang; periksa jaringan. |
| Data tidak berubah setelah disimpan | Tampilan belum dimuat ulang. | Pilih **Muat ulang**. |
| Pencarian tidak menemukan data | Ejaan berbeda atau data belum ada. | Coba ID persis dan periksa ejaan. |
| Panorama hitam atau kosong | Tampilan 3D diblokir atau file foto hilang. | Izinkan tampilan 3D; hubungi Admin bila file hilang. |
| Peta tidak muncul | Tidak ada koneksi internet. | Hubungkan internet atau isi koordinat manual. |
| Nilai proses tidak muncul atau berwarna merah | Tag belum terhubung, PI belum diatur, atau nilai sudah expired. | Periksa titik PI pada tag; hubungi Admin. |
| Email laporan tidak terkirim | Pengaturan email belum lengkap. | Periksa tab **Riwayat**, lalu hubungi Admin. |
| Lampiran email tidak ada | **Lampirkan PDF** dimatikan saat mengirim. | Kirim ulang dengan lampiran aktif. |
| Tautan unduh laporan tidak berlaku | Sudah lebih dari 30 hari. | Kirim ulang laporan. |
| PDF gagal dibuat | Browser kehabisan memori atau tab ditutup. | Tutup tab lain, lalu coba lagi. |
| Cetak terpotong | Ukuran kertas atau margin browser tidak sesuai. | Pilih A4 dan margin bawaan. |

<!-- role:kontributor -->

| Yang terlihat | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| “Format file tidak valid” | Format tidak didukung atau file rusak. | Gunakan format yang diminta. |
| “Ukuran file panorama maksimal 50 MB” | File terlalu besar. | Perkecil resolusi atau kompres foto. |
| Datasheet gagal diunggah | Bukan PDF atau lebih dari 20 MB. | Gunakan PDF yang lebih kecil. |
| Video tidak terbaca | Format tidak didukung atau file rusak. | Gunakan MP4, WEBM, atau MOV yang valid. |
| Penyimpanan penuh | Batas penyimpanan bersama tercapai. | Hubungi Admin untuk pembersihan. |
| Hotspot tidak terlihat | Posisi penanda salah atau temuan sudah Selesai. | Periksa posisi penanda di Viewer. |
| Titik langkah tidak muncul | Langkah belum ditempatkan Admin. | Hubungi Admin pemilik skenario. |
| Tidak bisa menjalankan skenario | Anda belum terdaftar sebagai peserta. | Minta Admin menambahkan Anda. |

<!-- /role -->

<!-- role:admin -->

| Yang terlihat | Kemungkinan penyebab | Yang perlu dilakukan |
| --- | --- | --- |
| **Uji koneksi** gagal | Alamat, akun, atau jaringan PI belum benar. | Periksa bersama tim TI. |
| **Kirim email uji** gagal | Pengaturan belum disimpan atau akun email salah. | Simpan pengaturan, lalu uji kembali. |
| Semua nilai PI kosong | Nama titik PI tidak ditemukan. | Periksa nama titik pada tag. |
| **Mulai simulasi** tidak aktif | Scene hilang atau skenario tanpa langkah. | Perbaiki skenario. |
| Pratinjau laporan kosong | Template belum memiliki bagian. | Tambahkan bagian ke template. |
| Tidak bisa menurunkan peran Admin | Admin aktif terakhir dilindungi. | Tambahkan Admin lain lebih dulu. |
| Tidak bisa mengubah akun sendiri | Perubahan akun sendiri dilakukan Admin lain. | Masuk dengan akun Admin lain. |
| **Log aktivitas** kosong | Belum ada kegiatan yang tercatat sejak aplikasi dipasang. | Lakukan kegiatan seperti masuk atau mengubah data, lalu pilih **Muat ulang**. |

<!-- /role -->

### 4.3 Arti kode error

Pesan error dari server diakhiri kode dalam tanda kurung, misalnya “(Kode E-304)”. Kode menunjukkan
bagian aplikasi yang bermasalah dan memudahkan Admin mencari catatan server. Pesan pemeriksaan
formulir di layar kadang tampil tanpa kode; perbaiki kolom yang ditandai lalu kirim ulang. Sebutkan
kode ini saat menghubungi bantuan.

| Kelompok | Bagian | Arti umum |
| --- | --- | --- |
| E-0xx | Browser Anda | Jaringan, balasan server rusak, atau halaman gagal dimuat. |
| E-1xx | Sesi dan akun | Masuk, keluar, hak akses, dan kata sandi. |
| E-2xx | Umum | Permintaan tidak dikenal, database, atau data tidak ada. |
| E-3xx | Scene | Simpan scene dan unggah panorama. |
| E-4xx | Tautan scene | Hubungan antar-scene. |
| E-5xx | Tag dan nilai PI | Isian tag, datasheet, dan nilai proses. |
| E-6xx | Temuan | Temuan lapangan dan medianya. |
| E-7xx | Laporan | Dokumen, PDF, dan email laporan. |
| E-8xx | Prosedur | Skenario, langkah, dan simulasi. |
| E-9xx | Pengguna, Pengaturan, dan Log aktivitas | Akun, email, koneksi PI, dan catatan audit. |

**Kode yang paling sering muncul**

| Kode | Arti dan tindakan |
| --- | --- |
| E-001 | Server tidak terjangkau. Periksa jaringan, lalu coba lagi. |
| E-002 | Balasan server tidak terbaca. Muat ulang; hubungi Admin bila berulang. |
| E-003 | Sesi formulir kedaluwarsa. Muat ulang halaman, lalu ulangi. |
| E-004 | Halaman gagal dimuat. Muat ulang; hubungi Admin bila berulang. |
| E-007 | Panorama gagal dimuat. Periksa berkas foto dan izin tampilan 3D. |
| E-101 | Belum masuk atau sesi berakhir. Masuk lagi. |
| E-102 | Akses ditolak. Minta Admin menyesuaikan peran Anda. |
| E-103 | Akun belum disetujui. Hubungi Admin. |
| E-104 | Akun dipakai di perangkat lain. Masuk lagi dengan satu perangkat. |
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
| E-908 | Pengaturan PI tidak valid atau belum diatur. Periksa alamat (http/https tanpa kredensial), akun, dan batas expired. |
| E-909 | Permintaan PI melewati batas waktu. Periksa jaringan/server PI, lalu tekan **Coba lagi**. |

<!-- role:kontributor -->

| Kode | Arti dan tindakan |
| --- | --- |
| E-301 | Isian scene tidak valid. Perbaiki kolom yang ditandai. |
| E-302 | Scene tidak ditemukan. Muat ulang; scene mungkin sudah dihapus. |
| E-303 | ID scene sudah dipakai. Gunakan ID yang berbeda. |
| E-304 | Panorama gagal diunggah. Gunakan JPG/PNG, maks. 50 MB, rasio 2:1. |
| E-401 | Isian tautan tidak valid. Periksa scene asal, tujuan, dan posisi panah. |
| E-403 | Scene tujuan sama dengan scene saat ini. Pilih scene lain. |
| E-501 | Isian tag tidak valid. Periksa label, posisi, dan alamat tautan. |
| E-503 | Datasheet tidak valid. Gunakan PDF maks. 20 MB. |
| E-601 | Isian temuan tidak valid. Periksa judul, deskripsi, PIC, dan tenggat. |
| E-602 | Posisi penanda temuan tidak valid. Tentukan ulang dari Viewer. |
| E-605 | Media temuan tidak valid atau terlalu besar. Foto 8 MB; video 25 MB. |
| E-609 | Penyimpanan unggahan penuh. Hapus media lama. |
| E-706 | Penerima email tidak valid atau terlalu banyak. Maksimal 50 penerima. |
| E-708 | Lampiran email tidak valid. Kirim ulang dengan lampiran PDF yang benar. |
| E-709 | Email gagal dikirim; halaman Laporan menampilkan **Laporan gagal terkirim** beserta kode ini. Periksa pengaturan email; hubungi Admin. |
| E-808 | Langkah belum dapat dijalankan. Tunggu jeda selesai. |

<!-- /role -->

<!-- role:admin -->

| Kode | Arti dan tindakan |
| --- | --- |
| E-701 | Cakupan laporan tidak valid. Pilih scene atau semua scene. |
| E-704 | Dokumen tidak ditemukan. Muat ulang pustaka laporan. |
| E-705 | Tautan unduh kedaluwarsa. Kirim ulang laporan. |
| E-707 | Alamat pengirim belum diatur. Lengkapi **Pengaturan → Email laporan**. |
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
| E-918 | Permintaan reset tidak ditemukan atau sudah ditangani. Muat ulang halaman Pengguna. |
| E-910 | Permintaan nilai PI tidak valid. Maksimal 100 titik per permintaan. |
| E-912 | Filter log tidak valid. Periksa kategori, tingkat, dan rentang tanggal. |

<!-- /role -->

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
Halaman  : Temuan
Langkah  : 1) Buka Temuan 2) Pilih Catat temuan 3) Isi judul 4) Pilih Simpan
Kejadian : Muncul pesan "Penyimpanan upload penuh (Kode E-609)"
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

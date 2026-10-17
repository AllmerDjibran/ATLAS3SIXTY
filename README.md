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

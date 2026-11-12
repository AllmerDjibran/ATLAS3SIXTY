# Audit Bug ATLAS 3SIXTY — UI Baru

Tanggal audit: **12 November 2026**  
Objek: kode aplikasi pada working tree saat audit, bukan hanya kode pada commit terakhir.  
Jenis pekerjaan: audit dan dokumentasi. Perbaikan untuk seluruh temuan kemudian diterapkan dan diuji pada hari yang sama; status per temuan ada di [§8](#8-status-perbaikan-per-temuan).

## 1. Ringkasan

Ditemukan **34 temuan aktif**: **11 P1**, **18 P2**, dan **5 P3**. Tingkat keparahan memperhitungkan dampak bila kondisi pemicunya terjadi, bukan perkiraan frekuensi kejadian di produksi.

Prioritas terbesar adalah integritas data scene, autentikasi/sesi, penilaian simulasi, penghapusan file yang masih direferensikan, dan cakupan penerima laporan. Sebagian bug hanya muncul saat koneksi lambat, perpindahan halaman cepat, perubahan konfigurasi, atau penggunaan beberapa sesi; karena itu alur normal dapat terlihat baik.

Bug awal tombol **Baca GPS & tanggal** pada scene yang sudah memiliki panorama **tidak lagi muncul pada jalur normal kode saat ini**: EXIF gambar tersimpan berhasil dibaca dalam uji browser. Masih ada kekurangan pada penanganan unduhan/error EXIF yang dicatat terpisah sebagai BUG-22.

Perbaikan seluruh temuan sudah diterapkan dan diverifikasi pada suite otomatis setelah audit; rinciannya ada di §8. Aplikasi live pada port 8000, database live, dan berkas upload pengguna tetap tidak digunakan untuk uji mutasi. Tidak dilakukan commit, push, pengiriman email nyata, atau perubahan konfigurasi PI/SMTP produksi.

## 2. Metode, cakupan, dan arti status

### Metode

- Pemeriksaan statis hubungan JavaScript–PHP–SQLite: input form, kontrak API, pembatasan akses, identitas pemilik data, penyimpanan file, dan siklus halaman asinkron.
- Browser Chrome pada salinan aplikasi, database fixture, dan upload sementara yang terisolasi.
- Pengujian waktu penyelesaian request dengan penundaan respons terkontrol. Ini mereproduksi kondisi balapan tanpa memperlambat layanan live.
- Pengujian fungsi/mock untuk sebagian logika simulasi. Mock tidak dianggap bukti bahwa seluruh jalur UI/backend sudah diuji.
- Pengujian regresi yang sudah tersedia dalam proyek.

### Cakupan

| Area | Pemeriksaan yang dilakukan |
|---|---|
| Masuk, pendaftaran, sesi, role | Suite autentikasi, navigasi guest, kontrak sesi, pencabutan sesi dan pembatasan API |
| Ringkasan dan pencarian global | Pembukaan halaman, pencarian temuan lintas/sesama halaman, pengukuran overflow |
| Scene | EXIF gambar tersimpan, foto pengganti, draf, navigasi Viewer, kontrak unggah dan simpan |
| Viewer, Tag, Tautan, Temuan | Pembukaan panorama, editor dan pergantian scene, hotspot/horizon, pemilihan titik, kontrak CRUD/file |
| Prosedur | Alur run, penilaian, simpan gagal, enrollment, identitas pemilik, perubahan skenario dan riwayat |
| Laporan | Scope grup, template/bagian, preview/cetak/PDF, email, riwayat dan pustaka dokumen |
| Pengguna dan Pengaturan | Render, pencarian, kontrak API akses, konfigurasi email dan PI |
| Backend dan penyimpanan | Controller utama, transaksi penghapusan scene, referensi file, kuota/orphan, sesi dan API |
| Integrasi PI | Siklus request/timer Viewer dan penanganan pergantian halaman; bukan konektivitas ke PI produksi |

Ini audit lintas modul, **bukan klaim setiap baris kode, library vendor, browser, dan kombinasi input telah diperiksa**. Tidak dilakukan pentest infrastruktur, uji beban baru, pemeriksaan server email eksternal, ataupun uji cetak fisik.

### Hasil regresi

| Perintah | Hasil |
|---|---|
| `bash tests/run.sh` | 15 pemeriksaan JavaScript dan 340 pemeriksaan API lulus; 0 gagal |
| `node --test --test-concurrency=1 tests/e2e/auth.test.mjs tests/e2e/scene-layout.test.mjs tests/e2e/smoke.test.mjs` | 14 uji browser lulus; 0 gagal |
| Probe audit browser tambahan | Reproduksi terisolasi yang dirangkum pada tiap temuan; eksekusi akhir selesai tanpa error harness |

Semua 10 rute admin berhasil dibuka berurutan tanpa error console pada alur pembukaan normal: Ringkasan, Scene, Tag, Tautan, Temuan, Laporan, Prosedur, Pengguna, Pengaturan, Viewer. Ini tidak berarti seluruh tombol/subfitur di masing-masing rute bebas bug. Probe audit bersifat sementara; langkah reproduksi di bawah menjadi catatan permanennya, bukan tambahan suite regresi yang sudah di-commit.

**Hasil regresi setelah perbaikan (12 November 2026):**

| Perintah | Hasil |
|---|---|
| `bash tests/run.sh` | 18 pemeriksaan JavaScript dan 367 pemeriksaan API lulus; 0 gagal |
| `node --test` pada setiap berkas `tests/e2e/*.test.mjs` (7 berkas, dijalankan berurutan) | 51 uji browser lulus; 0 gagal (auth 8, backend 16, prosedur 2, laporan 6, scene 4, asap 2, UI 13) |
| `node tests/js/utils.test.js` | 3 tes baru untuk `psScore`/`psFirstProblem` (BUG-05) lulus |

Setiap perbaikan didahului uji reproduksi yang semula gagal, kecuali dicatat lain pada §8. Uji berjalan pada salinan aplikasi, database fixture, dan `uploads/` sementara; tidak ada request ke server email atau PI eksternal.

### Status verifikasi

- **B — Browser:** gejala direproduksi di browser terisolasi; cakupan tepatnya dijelaskan pada temuan.
- **D — Browser dengan delay:** gejala direproduksi dengan penundaan/hasil request terkontrol; bukan pengukuran frekuensi di produksi.
- **M — Fungsi/mock:** perilaku fungsi atau state diuji di harness, tanpa mengklaim pengujian end-to-end.
- **S — Statis:** alur bermasalah teridentifikasi dari kode dan kontrak; skenario reproduksi belum dijalankan end-to-end.

**P1 — Tinggi:** integritas/kehilangan data, kontrol sesi/otorisasi, atau gangguan besar pada fungsi inti.  
**P2 — Sedang:** fungsi tidak andal, hasil menyesatkan, atau alur kerja terganggu dalam kondisi tertentu.  
**P3 — Rendah:** kekurangan performa, metadata, atau gangguan yang lebih terbatas.

## 3. Daftar temuan

Kolom **Status** di bawah adalah status verifikasi saat audit (B/D/M/S). Status perbaikan dan bukti ujinya ada di §8.

| ID | Prioritas | Status | Bug |
|---|---|---|---|
| BUG-01 | P1 | B | Halaman login memuat ulang sendiri sekitar setiap 10 detik |
| BUG-02 | P1 | B/S | Editor Viewer dapat menyimpan tag/temuan ke scene yang salah |
| BUG-03 | P1 | D | Request scene lama menimpa data scene baru di Viewer |
| BUG-04 | P1 | D | Render halaman lama menimpa halaman yang sedang aktif |
| BUG-05 | P1 | M/S | Melewati langkah opsional menyebabkan penalti urutan |
| BUG-06 | P1 | S | Backend mempercayai skor/kelulusan dari client dan tidak memeriksa enrollment saat menyimpan run |
| BUG-07 | P1 | M/S | Run dianggap selesai sebelum berhasil disimpan; kegagalan tidak dapat dicoba ulang |
| BUG-08 | P2 | S | Riwayat run lama ditafsirkan memakai skenario terbaru |
| BUG-09 | P1 | S | Logout sesi lama dapat mengosongkan token sesi terbaru |
| BUG-10 | P1 | S | Username yang dipakai ulang mewarisi kepemilikan/enrollment prosedur |
| BUG-11 | P1 | S | File bersama dapat dihapus walaupun masih dipakai data lain |
| BUG-12 | P2 | S | Datasheet tidak masuk perhitungan penyimpanan dan pembersihan orphan |
| BUG-13 | P2 | S | Error upload saat edit scene dapat dilaporkan sebagai simpan berhasil |
| BUG-14 | P2 | B/S | Draf Scene dan foto pengganti hilang setelah navigasi ke Viewer |
| BUG-15 | P2 | S | Refresh rute yang sama melewati konfirmasi keluar simulasi |
| BUG-16 | P2 | B | Pencarian temuan kedua pada halaman Temuan tidak memperbarui detail |
| BUG-17 | P2 | D/S | Pencarian tabel menghancurkan input setiap mengetik satu karakter |
| BUG-18 | P2 | B | Listener horizon bertumpuk setelah pergantian scene |
| BUG-19 | P2 | D | Respons PI setelah keluar Viewer memicu error JavaScript |
| BUG-20 | P2 | B/S | Operasi pemilihan titik tidak selesai bila keluar melalui navigasi lain |
| BUG-21 | P2 | S | Kegagalan API ditampilkan sebagai data kosong/konfigurasi kosong |
| BUG-22 | P3 | S | Pembacaan EXIF mengunduh seluruh gambar sebelum memberi status; error menyesatkan |
| BUG-23 | P3 | S | URL blob preview panorama tidak dilepas |
| BUG-24 | P2 | B | Ringkasan meluber horizontal pada lebar tablet dan ponsel |
| BUG-25 | P2 | S | Riwayat email mencatat kegagalan sebagai terkirim dan menduplikasi sukses |
| BUG-26 | P2 | S | Lampiran PDF yang diminta dapat dilewati diam-diam saat pengiriman email |
| BUG-27 | P2 | S | Simpan pengaturan SMTP menghapus public base URL yang tidak ditampilkan form |
| BUG-28 | P2 | S | Jalur cetak dan PDF tidak konsisten; pemotongan PDF dapat membelah baris |
| BUG-29 | P3 | S | Cetak sesaat setelah mengubah judul dapat memakai preview lama |
| BUG-30 | P2 | S | Mengedit nama/deskripsi template dapat mengubah urutan bagian |
| BUG-31 | P1 | S | Grup terbatas dapat berubah menjadi semua scene setelah scene terakhirnya dihapus |
| BUG-32 | P3 | S | Submit berulang dapat membuat template/bagian/grup baru ganda |
| BUG-33 | P2 | S | API daftar akun tidak memberi respons JSON error untuk pemanggil UI baru yang tidak berhak |
| BUG-34 | P3 | S | Kolom “Disimpan oleh” tidak pernah mendapat metadata pembuat dari API pustaka |

## 4. Rincian bug

### BUG-01 — Halaman login memuat ulang sendiri

**P1 · B**

- **Pemicu/reproduksi:** buka halaman login sebagai guest dan biarkan tab terlihat sekitar 10 detik. Uji mencatat navigasi ulang setelah sekitar **9,9 detik** dari pemasangan penanda halaman.
- **Penyebab:** halaman selalu memasang objek `ATLAS_SESSION`, termasuk `{id:0, role:'guest'}`. Script penjaga sesi hanya memeriksa keberadaan objek, lalu menganggap hasil `session_check` guest yang tidak valid sebagai alasan redirect.
- **Gangguan:** input login/pendaftaran dan fokus dapat ter-reset saat pengguna sedang mengisi; layar seperti terus menyegarkan dirinya sendiri.
- **Risiko lanjutan:** pengguna lambat mengetik atau pengguna perangkat bantu kesulitan masuk/mendaftar; request sesi berulang tidak diperlukan. Ini bukan idle timeout pengguna yang sudah login.
- **Bukti:** [index.php:26–31,55–65](../index.php#L26), [js/frontend/session-idle.js:13–60](../js/frontend/session-idle.js#L13).
- **Arah perbaikan:** aktifkan penjaga sesi hanya untuk sesi login nyata, tetap mempertahankan pemeriksaan login ganda bagi pengguna yang sudah masuk.

### BUG-02 — Editor menyimpan entitas ke scene yang salah

**P1 · B untuk tag; S untuk jalur serupa**

- **Pemicu/reproduksi:** buka form edit tag di Viewer pada scene A, pindah ke scene B tanpa menutup editor, ubah deskripsi, lalu simpan. Dalam fixture, tag ID 1 berpindah dari **scene 1 ke scene 2**, terkonfirmasi melalui API setelah simpan.
- **Penyebab:** editor lama tetap aktif, tetapi submit mengambil `V.state.scene.id` saat ini, bukan scene asal entitas. Form temuan menggunakan pola yang sama; operasi pemindahan hotspot juga mengambil scene aktif.
- **Gangguan:** tag/temuan dapat berpindah lokasi tanpa maksud pengguna, dengan koordinat panorama yang tidak sesuai.
- **Risiko lanjutan:** hasil pencarian, kelompok laporan per scene, konteks temuan, dan pemetaan tag PI dapat menunjuk aset/lokasi yang salah. Perubahan sudah tersimpan, bukan sekadar tampilan.
- **Bukti:** [js/atlas/viewer-edit.js:144–170](../js/atlas/viewer-edit.js#L144), [js/atlas/viewer-edit.js:247–257](../js/atlas/viewer-edit.js#L247), [js/atlas/viewer.js:403](../js/atlas/viewer.js#L403).
- **Batas/koreksi:** form edit tautan biasa menangkap data awal melalui `linkData`; jangan menganggap semua form tautan mempunyai gejala submit yang sama. Jalur pemindahan titik perlu diuji tersendiri.
- **Arah perbaikan:** ikat editor pada scene asal dan tangani pergantian scene secara eksplisit sebelum melanjutkan edit.

### BUG-03 — Data scene lama menimpa scene baru

**P1 · D**

- **Pemicu/reproduksi:** tahan respons data scene B, buka scene C sampai selesai, kemudian lepaskan respons B. Hasil uji: `state.scene.id = 3`, tetapi seluruh tag dan temuan yang termuat berasal dari **scene 2**.
- **Penyebab:** `state.scene` diubah sebelum `loadSceneData()` selesai. Fungsi pemuatan langsung menulis state bersama; token pembatalan baru dibuat sesudah penulisan data tersebut.
- **Gangguan:** judul/scene aktif, hotspot, panorama, dan panel detail dapat tidak sinkron.
- **Risiko lanjutan:** pengguna dapat melihat atau mengedit entitas yang keliru; bila digabung BUG-02, salah konteks dapat menjadi korupsi hubungan data tersimpan.
- **Bukti:** [js/atlas/viewer.js:47–55](../js/atlas/viewer.js#L47), [js/atlas/viewer.js:332–368](../js/atlas/viewer.js#L332).
- **Arah perbaikan:** buat token permintaan sejak awal perpindahan; jangan menerapkan data, panorama, atau callback dari permintaan yang sudah kedaluwarsa.

### BUG-04 — Halaman lama menimpa halaman aktif

**P1 · D**

- **Pemicu/reproduksi:** perlambat pemuatan Scene, pindah ke Pengguna, lalu biarkan respons Scene selesai. Pada uji, URL dan `dataset.route` tetap **pengguna**, tetapi DOM berisi **form Scene**, bukan tabel pengguna.
- **Penyebab:** semua renderer memakai elemen `appSheet` yang sama. Token router hanya menjaga penetapan `dataset.route`, bukan perubahan DOM oleh renderer atau blok error yang sudah kedaluwarsa.
- **Gangguan:** menu, URL, judul, dan isi halaman tidak cocok; kontrol halaman lama bisa muncul setelah pengguna beralih konteks.
- **Risiko lanjutan:** salah operasi, hilangnya input pada halaman baru, serta bug turunan yang sulit direproduksi di jaringan cepat.
- **Bukti:** [js/atlas/router.js:101–118](../js/atlas/router.js#L101), [js/atlas/scene-page.js:170–183](../js/atlas/scene-page.js#L170).
- **Arah perbaikan:** pastikan hanya render aktif yang boleh memasang DOM dan listener; batalkan atau abaikan hasil renderer lama.

### BUG-05 — Langkah opsional tetap dihitung sebagai penghalang urutan

**P1 · M/S**

- **Pemicu/reproduksi:** skenario berisi satu langkah opsional di awal, disusul dua langkah wajib berurutan. Lewati yang opsional, selesaikan dua langkah wajib dengan benar; gunakan penalti urutan 20 dan ambang lulus 80.
- **Penyebab:** peringatan urutan mengabaikan langkah opsional, tetapi pengisian `inOrder` mensyaratkan seluruh langkah sebelumnya selesai, termasuk yang opsional.
- **Gangguan:** uji logika menghasilkan **skor 60 dan tidak lulus**, meskipun seluruh langkah wajib dilakukan sesuai urutan.
- **Risiko lanjutan:** penilaian peserta dan statistik langkah bermasalah menjadi tidak adil; hasil evaluasi pelatihan tidak dapat dipercaya.
- **Bukti:** [js/atlas/procedure-run.js:49–51,81–90](../js/atlas/procedure-run.js#L49), [js/atlas/procedure-score.js:8–31](../js/atlas/procedure-score.js#L8).
- **Arah perbaikan:** samakan definisi pendahulu wajib pada peringatan, pencatatan urutan, dan penghitungan skor.

### BUG-06 — Nilai dan hak mengikuti skenario tidak divalidasi saat simpan run

**P1 · S**

- **Pemicu:** pengguna terautentikasi dan approved, membawa CSRF valid, mengirim hasil run langsung ke API. Pengetahuan ID skenario diperlukan bila skenario tidak ada dalam daftar enrollment pengguna.
- **Penyebab:** backend memeriksa keberadaan skenario, rentang skor, dan kepemilikan ID run, tetapi menerima `score`, `passed`, `stepResults`, serta waktu dari client tanpa verifikasi kesesuaian. Pembatasan enrollment ada pada GET skenario, tidak pada `save_run`.
- **Gangguan:** data kelulusan dapat tidak sesuai tindakan peserta; skenario terbatas dapat menerima run dari peserta yang tidak terdaftar.
- **Risiko lanjutan:** integritas bukti pelatihan, statistik kelulusan, dan riwayat evaluasi terganggu. Ini bukan akses anonim atau bypass CSRF.
- **Bukti:** [proceduresController.php:84–106](../proceduresController.php#L84), [proceduresController.php:167–224](../proceduresController.php#L167).
- **Arah perbaikan:** periksa enrollment saat menyimpan dan validasi hasil terhadap skenario di server. Menghitung ulang skor saja belum membuktikan tindakan benar-benar dilakukan bila seluruh bukti tindakan masih berasal dari client.

### BUG-07 — Hasil simulasi hilang bila penyimpanan gagal

**P1 · M/S**

- **Pemicu/reproduksi:** selesaikan run, lalu buat request `save_run` gagal karena koneksi/server. Probe fungsi menemukan satu upaya simpan, status selesai tetap aktif, dan tidak ada jalur coba ulang.
- **Penyebab:** `finished`, hasil akhir, dan pelepasan leave guard diterapkan sebelum respons penyimpanan diterima. Kegagalan hanya menghasilkan toast.
- **Gangguan:** nilai terlihat di layar tetapi tidak tercatat. Tombol yang tersedia hanya mengulang atau kembali, bukan menyimpan ulang hasil yang sama.
- **Risiko lanjutan:** peserta kehilangan bukti penyelesaian dan perlu mengulang pekerjaan; evaluator tidak melihat hasil yang peserta kira sudah masuk.
- **Bukti:** [js/atlas/procedure-run.js:99–112](../js/atlas/procedure-run.js#L99), [js/atlas/procedure-run.js:122–134](../js/atlas/procedure-run.js#L122).
- **Arah perbaikan:** bedakan selesai dikerjakan dari berhasil tersimpan, pertahankan hasil sampai ada konfirmasi server, dan sediakan retry dengan ID run yang sama.

### BUG-08 — Perubahan skenario mengubah makna riwayat lama

**P2 · S**

- **Pemicu/reproduksi:** simpan run, kemudian ubah urutan, hapus, atau ganti instruksi langkah pada skenario yang sama. Buka evaluasi atau PDF run lama.
- **Penyebab:** skenario diperbarui tanpa versi/snapshot. Tampilan dan PDF memasangkan hasil langkah lama dengan `p.steps[i]` dari definisi terbaru.
- **Gangguan:** kesalahan peserta dapat ditampilkan dengan instruksi yang berbeda dari instruksi ketika simulasi dikerjakan.
- **Risiko lanjutan:** bukti historis dan perbandingan hasil antar peserta menjadi menyesatkan. Skor lama tidak otomatis berubah, tetapi interpretasinya berubah.
- **Bukti:** [proceduresController.php:149–163](../proceduresController.php#L149), [js/atlas/procedures-page.js:73–84](../js/atlas/procedures-page.js#L73), [js/atlas/procedures-page.js:124–145](../js/atlas/procedures-page.js#L124).
- **Arah perbaikan:** simpan versi/snapshot skenario pada run dan hubungkan hasil dengan ID langkah, bukan hanya indeks.

### BUG-09 — Logout sesi lama menghapus token sesi terbaru

**P1 · S**

- **Pemicu/reproduksi konseptual:** buat beberapa sesi untuk akun yang sama. Setelah sesi terbaru masuk, lakukan logout manual dari salah satu sesi lama yang belum diproses oleh pemeriksaan login ganda.
- **Penyebab:** logout manual dijalankan sebelum guard konkurensi dan mengosongkan `users.session_token` berdasarkan username saja. Pemeriksa sesi menerima token database `NULL` tanpa menolak ketidakcocokan.
- **Gangguan:** sesi lama dapat mengubah penanda milik sesi terbaru. Sesi lama lain yang belum dihancurkan berpotensi kembali lolos pemeriksaan.
- **Risiko lanjutan:** kebijakan satu sesi aktif/pencabutan sesi tidak andal. Prasyaratnya sesi lama beserta CSRF yang masih tersedia; bukan login tanpa kredensial. Skenario tiga browser belum diuji end-to-end.
- **Bukti:** [auth.php:95–137](../auth.php#L95), [auth.php:273–294](../auth.php#L273), [sessionBootstrap.php:89–105](../sessionBootstrap.php#L89).
- **Arah perbaikan:** cabut token secara bersyarat hanya bila cocok dengan token sesi pemanggil, dan tetapkan arti token kosong secara tegas.

### BUG-10 — Pemakaian ulang username mewariskan data prosedur

**P1 · S**

- **Pemicu/reproduksi:** admin menghapus akun, lalu membuat akun berbeda memakai username yang sama; atau mengganti username melalui API lalu menggunakan kembali nama lama.
- **Penyebab:** enrollment, pencipta skenario, dan kepemilikan run memakai string username. Perubahan/penghapusan akun tidak memisahkan identitas historis itu dari pemilik nama berikutnya.
- **Gangguan:** akun baru dapat melihat riwayat run lama dan mendapat enrollment yang sebenarnya ditujukan bagi akun sebelumnya; validasi pemilik run juga menggunakan nama yang sama.
- **Risiko lanjutan:** kebocoran riwayat antar orang, atribusi evaluasi salah, dan potensi penimpaan run lama. Membutuhkan pengelolaan/pemakaian ulang akun oleh admin, bukan pendaftaran biasa yang menabrak username aktif.
- **Bukti:** [userManagement.php:54–90](../userManagement.php#L54), [userManagement.php:124–146](../userManagement.php#L124), [proceduresController.php:84–106,201–224](../proceduresController.php#L84).
- **Arah perbaikan:** gunakan ID pengguna yang stabil untuk otorisasi/kepemilikan dan simpan nama historis hanya sebagai label.

### BUG-11 — File masih dipakai entitas lain tetapi ikut dihapus

**P1 · S**

- **Pemicu/reproduksi:** dua tag pada scene berbeda merujuk path datasheet lokal yang sama. Hapus salah satu scene. Pola sejenis ada pada lampiran temuan bersama.
- **Penyebab:** setelah transaksi penghapusan, file dihapus langsung dari daftar path entitas yang dihapus tanpa memeriksa referensi yang masih hidup pada entitas lain. API memungkinkan referensi path lokal yang sudah ada.
- **Gangguan:** entitas yang tidak dihapus tetap menyimpan path, tetapi dokumen/lampirannya tidak ada lagi.
- **Risiko lanjutan:** kehilangan datasheet atau bukti inspeksi lintas scene; pemulihan memerlukan salinan lain/backup. Transaksi database tidak mengembalikan file yang sudah dihapus.
- **Bukti:** [deleteScene.php:78–112](../deleteScene.php#L78), [tagController.php:257–275](../tagController.php#L257), [observationController.php:262–290](../observationController.php#L262).
- **Batas:** upload baru biasa menghasilkan nama unik, sehingga butuh kondisi berbagi path. Penghapusan file produksi tidak dilakukan untuk membuktikannya.
- **Arah perbaikan:** hapus fisik hanya bila tidak tersisa referensi valid ke path tersebut.

### BUG-12 — Datasheet luput dari kuota dan orphan cleanup

**P2 · S**

- **Pemicu:** unggah datasheet PDF berulang, termasuk unggahan yang kemudian tidak dipakai tag.
- **Penyebab:** pemeriksaan kuota dipanggil saat unggah datasheet, tetapi daftar direktori/referensi yang dihitung hanya panorama dan media temuan, bukan datasheet/tag.
- **Gangguan:** angka pemakaian dan keputusan kuota tidak mencerminkan total file yang dikelola. Datasheet tak terpakai tidak tertangani oleh pemindai orphan tersebut.
- **Risiko lanjutan:** pertumbuhan ruang disk yang tidak terlihat dapat mengganggu unggah lain, penulisan database, atau backup jika disk akhirnya penuh. Tidak dilakukan pengujian memenuhi disk.
- **Bukti:** [uploadMaintenance.php:16–21](../uploadMaintenance.php#L16), [uploadMaintenance.php:95–109](../uploadMaintenance.php#L95), [uploadMaintenance.php:197–211](../uploadMaintenance.php#L197), [tagController.php:144](../tagController.php#L144).
- **Arah perbaikan:** satukan cakupan direktori, referensi, statistik, dan kuota untuk semua kategori upload yang memang berada dalam kebijakan kuota.

### BUG-13 — Upload panorama gagal tetapi edit dilaporkan berhasil

**P2 · S**

- **Pemicu/reproduksi:** edit scene dengan file pengganti yang menghasilkan error PHP seperti `UPLOAD_ERR_INI_SIZE` atau `UPLOAD_ERR_PARTIAL`, sementara field POST tetap diterima.
- **Penyebab:** controller hanya memproses file dengan `UPLOAD_ERR_OK`; error file wajib ditolak hanya pada pembuatan scene baru. Saat edit, panorama lama dipertahankan lalu metadata dapat disimpan dengan pesan sukses.
- **Gangguan:** pengguna mengira gambar baru tersimpan padahal yang dipakai masih gambar lama.
- **Risiko lanjutan:** metadata tanggal/GPS/judul baru dapat tidak sesuai panorama aktual. Tidak semua deployment terkena batas ukuran yang sama; kondisi `post_max_size` yang membuang seluruh POST bukan skenario ini.
- **Bukti:** [configFormController.php:135–186](../configFormController.php#L135), [configFormController.php:194–230](../configFormController.php#L194).
- **Arah perbaikan:** bedakan tidak memilih file dari memilih file yang gagal diunggah, dan tolak penyimpanan ambigu dengan pesan upload yang sesuai.

### BUG-14 — Navigasi Scene–Viewer membuang draf dan file pengganti

**P2 · B/S**

- **Pemicu/reproduksi:** pilih foto pengganti, ubah judul tanpa menyimpan, tekan pengaturan pandangan melalui Viewer, lalu kembali ke Scene. Dalam uji, preview `blob:` hilang dan judul kembali ke nilai tersimpan.
- **Penyebab:** render Scene selalu mengosongkan `prepared`, `lastFile`, dan metadata EXIF, lalu membangun form dari database; tombol navigasi tidak menjaga draf atau meminta konfirmasi.
- **Gangguan:** isian dan pemilihan file hilang ketika menggunakan alur pengaturan panorama yang tersedia di form itu sendiri. Pemilihan scene lain juga merender ulang tanpa penjagaan draf.
- **Risiko lanjutan:** pekerjaan perlu diulang; pengguna dapat menyimpan sebagian konfigurasi dengan foto lama karena mengira pilihan sebelumnya masih aktif. Database lama tidak otomatis terhapus.
- **Bukti:** [js/atlas/scene-page.js:170–181](../js/atlas/scene-page.js#L170), [js/atlas/scene-page.js:203–216](../js/atlas/scene-page.js#L203).
- **Arah perbaikan:** pertahankan draf beserta File selama alur tersebut, atau wajibkan keputusan simpan/buang sebelum navigasi.

### BUG-15 — Refresh rute yang sama melewati leave guard simulasi

**P2 · S**

- **Pemicu/reproduksi:** mulai simulasi di Viewer, lalu gunakan pencarian global untuk tag/scene yang mengarah ke Viewer lagi.
- **Penyebab:** pencarian melakukan `AtlasShell.refresh()` bila sudah di Viewer. Router hanya menjalankan leave guard ketika nama rute berubah; unmount simulasi membuang run yang belum selesai.
- **Gangguan:** simulasi hilang tanpa dialog konfirmasi, walaupun keluar melalui rute lain mempunyai peringatan.
- **Risiko lanjutan:** kehilangan kemajuan dan pengulangan pelatihan. Ini berbeda dari run selesai yang gagal disimpan pada BUG-07.
- **Bukti:** [js/atlas/dashboard-page.js:113–118](../js/atlas/dashboard-page.js#L113), [js/atlas/router.js:88–103](../js/atlas/router.js#L88), [js/atlas/procedure-run.js:37–41](../js/atlas/procedure-run.js#L37).
- **Arah perbaikan:** jalankan penjagaan pada operasi yang akan menghancurkan state aktif, bukan hanya perubahan nama rute.

### BUG-16 — Pencarian global tidak memperbarui detail Temuan pada rute yang sama

**P2 · B**

- **Pemicu/reproduksi:** cari ID temuan A dari Ringkasan, lalu cari ID temuan B ketika sudah di halaman Temuan. Pencarian pertama berhasil; pencarian kedua tetap menampilkan detail A.
- **Penyebab:** `AtlasObservations.focus()` hanya mengganti state, sedangkan penetapan hash `#temuan` yang sama tidak memicu render baru. Selain itu, kode pengosongan input mencari elemen `q`, padahal input shell bernama `shellSearchInput`.
- **Gangguan:** hasil visual tidak mengikuti query baru; teks query juga tetap tertinggal meskipun kode bermaksud membersihkannya.
- **Risiko lanjutan:** pengguna dapat membaca atau menindaklanjuti temuan yang salah jika mengira detail sudah berubah.
- **Bukti:** [js/atlas/dashboard-page.js:99–118](../js/atlas/dashboard-page.js#L99), [js/atlas/observations-page.js:12](../js/atlas/observations-page.js#L12), [partials/navbar.php:85–86](../partials/navbar.php#L85).
- **Arah perbaikan:** perbarui detail ketika target berada di rute aktif dan gunakan ID input shell yang benar. Pencarian dari Ringkasan tidak boleh dilaporkan rusak secara umum.

### BUG-17 — Pencarian tabel menghapus input selama request

**P2 · D untuk Pengguna; S untuk pola halaman lain**

- **Pemicu/reproduksi:** ketik satu karakter pada pencarian Pengguna ketika respons API tertunda. Uji menemukan `userQ` tidak ada dan seluruh `appSheet` kosong sampai request selesai.
- **Penyebab:** handler `input` menjalankan refresh seluruh rute; router menghapus DOM, renderer memuat data lagi, kemudian mencoba mengembalikan fokus. Pola serupa ada pada Tag, Temuan, dan Prosedur.
- **Gangguan:** karakter berikutnya dapat tidak masuk, fokus/posisi kursor terganggu, dan tampilan berkedip pada koneksi lambat.
- **Risiko lanjutan:** pencarian sulit digunakan, request bertambah, serta lebih banyak kesempatan memicu BUG-04. Draf perubahan pada halaman terkait perlu diuji khusus, bukan otomatis dianggap hilang semua.
- **Bukti:** [js/atlas/users-page.js:118](../js/atlas/users-page.js#L118), [js/atlas/tags-page.js:83](../js/atlas/tags-page.js#L83), [js/atlas/observations-page.js:129](../js/atlas/observations-page.js#L129), [js/atlas/router.js:101–112](../js/atlas/router.js#L101).
- **Arah perbaikan:** pertahankan input/DOM utama dan perbarui bagian hasil; hindari memuat ulang seluruh halaman untuk setiap karakter.

### BUG-18 — Satu klik horizon memicu banyak perubahan arah

**P2 · B**

- **Pemicu/reproduksi:** buka Viewer, berpindah scene dua kali, lalu klik pita horizon sekali. Uji mencatat **3 pemanggilan `lookAt`**, dengan yaw **137, 168, dan 180**.
- **Penyebab:** inisialisasi `atlasHorizon` menambah listener click pada elemen yang sama, tanpa mekanisme pelepasan listener lama. Closure lama masih menyimpan north offset scene sebelumnya.
- **Gangguan:** klik menjalankan beberapa perintah arah yang saling berbeda; animasi/performa navigasi dapat tidak stabil.
- **Risiko lanjutan:** handler dan referensi lama terus bertambah selama sesi Viewer panjang. Arah akhir yang terlihat masih dapat benar, jadi tidak setiap klik berakhir pada arah salah.
- **Bukti:** [js/atlas/horizon.js:56–73](../js/atlas/horizon.js#L56), [js/atlas/viewer.js:177](../js/atlas/viewer.js#L177), [js/atlas/viewer.js:368](../js/atlas/viewer.js#L368).
- **Arah perbaikan:** gunakan satu instance yang di-update atau lepaskan listener ketika instance diganti.

### BUG-19 — Callback PI berjalan setelah Viewer dibongkar

**P2 · D**

- **Pemicu/reproduksi:** tahan hasil batch PI, pindah dari Viewer ke Ringkasan, lalu lepaskan hasil. Uji menghasilkan `TypeError: Cannot read properties of null (reading 'pollInterval')`.
- **Penyebab:** unmount mengosongkan `piCfg`, tetapi `startPi()` yang masih menunggu respons hanya mengecek identitas scene. `state.scene` tetap ada sehingga pemeriksaan lolos dan `piCfg.pollInterval` diakses.
- **Gangguan:** lifecycle polling berhenti melalui exception; console berisi error dari halaman yang sudah ditinggalkan.
- **Risiko lanjutan:** polling/retry menjadi tidak andal ketika pengguna cepat berpindah halaman. Ini bukan bukti kerusakan nilai di server PI.
- **Bukti:** [js/atlas/viewer.js:300–315](../js/atlas/viewer.js#L300), [js/atlas/viewer.js:422–430](../js/atlas/viewer.js#L422).
- **Arah perbaikan:** kaitkan hasil request dan pembuatan timer dengan token lifecycle Viewer aktif, bukan hanya scene ID.

### BUG-20 — Pemilihan titik tidak selesai saat pengguna pergi lewat rute lain

**P2 · B/S**

- **Pemicu/reproduksi:** mulai `requestPick`, lalu pilih menu Temuan tanpa memakai tombol selesai/batal picker. Probe browser menemukan promise tetap belum selesai setelah perpindahan; pemeriksaan kode menunjukkan unmount tidak memanggil resolver-nya.
- **Penyebab:** unmount hanya menghapus `mode` dan `arrival`, bukan menyelesaikan/membatalkan `pick` yang tertunda.
- **Gangguan:** pemanggil yang menunggu pilihan tidak menerima titik maupun pembatalan; state picker lama dapat tertinggal.
- **Risiko lanjutan:** kelanjutan editor tertahan atau operasi picker berikutnya menimpa resolver lama. Aplikasi secara keseluruhan masih dapat dinavigasi; bukan seluruh browser hang.
- **Bukti:** [js/atlas/viewer-edit.js:257–265](../js/atlas/viewer-edit.js#L257).
- **Arah perbaikan:** selesaikan promise dengan hasil pembatalan ketika lifecycle pemilihan berakhir melalui jalur mana pun.

### BUG-21 — Error jaringan/API tersamarkan sebagai data kosong

**P2 · S**

- **Pemicu:** salah satu API daftar/config gagal saat halaman dimuat, misalnya timeout, HTTP 500, atau akses yang baru dicabut.
- **Penyebab:** sejumlah renderer mengganti respons gagal menjadi `[]` atau `{}` lalu melanjutkan tampilan normal, tanpa membedakannya dari database yang benar-benar kosong.
- **Gangguan:** Viewer dapat menyatakan “Belum ada scene”; daftar/statistik terlihat kosong; Pengaturan dapat terlihat belum dikonfigurasi.
- **Risiko lanjutan:** diagnosis salah, keputusan operasional berdasarkan angka nol, atau penggantian konfigurasi dari nilai form kosong jika pengguna mencoba menyimpan. Tidak ada bukti data server otomatis terhapus hanya karena GET gagal.
- **Bukti:** [js/atlas/viewer.js:397–400](../js/atlas/viewer.js#L397), [js/atlas/scene-page.js:53–58](../js/atlas/scene-page.js#L53), [js/atlas/settings-page.js:11–16](../js/atlas/settings-page.js#L11), [js/atlas/reports-page.js:157–163](../js/atlas/reports-page.js#L157).
- **Arah perbaikan:** bedakan state loading, sukses-kosong, dan gagal; jangan aktifkan simpan berbasis konfigurasi yang gagal dimuat.

### BUG-22 — EXIF lambat tanpa status awal dan pesan error salah

**P3 · S; jalur sukses EXIF tersimpan sudah diuji B**

- **Pemicu:** baca EXIF panorama tersimpan berukuran besar pada cold cache/koneksi lambat, atau ketika file tidak dapat diunduh.
- **Penyebab:** `sourceFile()` mengambil seluruh blob, padahal parser hanya membaca 131.072 byte awal. Pesan “Membaca EXIF...” baru muncul setelah unduhan selesai. Tidak ada deduplikasi permintaan saat klik berulang sebelum `lastFile` tersedia.
- **Gangguan:** tombol tampak tidak merespons; kegagalan fetch diubah menjadi “Pilih file gambar terlebih dahulu” walaupun scene sudah memiliki gambar.
- **Risiko lanjutan:** konsumsi jaringan/memori yang tidak perlu dan percobaan unggah ulang akibat diagnosis keliru. Cache HTTP dapat mengurangi jaringan, sehingga unduhan ulang penuh tidak pasti terjadi pada setiap klik.
- **Bukti:** [js/atlas/scene-page.js:258–277](../js/atlas/scene-page.js#L258), [js/atlas/exif.js:7–9](../js/atlas/exif.js#L7).
- **Arah perbaikan:** tampilkan status sejak awal, cegah request ganda, bedakan error sumber, dan optimalkan pengambilan metadata tanpa merusak kompatibilitas sumber gambar.

### BUG-23 — URL blob preview tidak dilepas

**P3 · S**

- **Pemicu:** pilih/ganti beberapa panorama besar, berpindah halaman, lalu mengulanginya tanpa me-reload dokumen browser.
- **Penyebab:** preview dibuat dengan `URL.createObjectURL(prepared.blob)` tanpa pasangan `revokeObjectURL` pada penggantian atau pelepasan preview.
- **Gangguan:** browser dapat mempertahankan blob meskipun elemen gambar sudah dibuang.
- **Risiko lanjutan:** konsumsi memori meningkat pada sesi editing panjang; dapat memperburuk kelambatan di perangkat bermemori kecil. Besar pertumbuhan RAM belum diukur.
- **Bukti:** [js/atlas/scene-page.js:356–375](../js/atlas/scene-page.js#L356), [js/atlas/scene-page.js:170–175](../js/atlas/scene-page.js#L170).
- **Arah perbaikan:** simpan URL preview aktif dan lepaskan saat tidak lagi digunakan, tanpa melepaskan URL yang masih sedang dibaca gambar.

### BUG-24 — Ringkasan meluber horizontal

**P2 · B**

- **Pemicu/reproduksi:** buka Ringkasan dengan data fixture pada beberapa lebar viewport.
- **Hasil ukur:** lebar 1440 px tidak meluber; pada 1024 px area isi memiliki client/scroll width **771/814**; pada 768 px **679/753**; pada 390 px **357/476**.
- **Gangguan:** konten Ringkasan melebihi bidang tersedia masing-masing sekitar 43, 74, dan 119 px; pengguna harus menghadapi konten melebar/scroll horizontal, bukan tata letak yang menyesuaikan.
- **Risiko lanjutan:** label atau angka sulit dibaca pada tablet/ponsel; keterpakaian dashboard menurun. Pengukuran ini hanya membuktikan Ringkasan pada fixture tersebut, bukan semua halaman mobile.
- **Bukti:** geometri DOM pada browser; aturan terkait [css/atlas-pages.css:955–960](../css/atlas-pages.css#L955) mempertahankan diagram dan legenda berdampingan dengan ukuran minimum masing-masing.
- **Arah perbaikan:** tinjau titik responsif dan minimum width kartu/legenda, sambil menjaga susunan desktop.

### BUG-25 — Riwayat email tidak mencerminkan hasil pengiriman

**P2 · S**

- **Pemicu/reproduksi:** SMTP gagal; atau kirim email laporan yang berhasil dari UI.
- **Penyebab:** backend menulis log `email` sebelum mengecek `$sent`. UI menerjemahkan seluruh aksi itu sebagai “Dikirim”; Pengaturan memakainya untuk “Terakhir terkirim”. Pada sukses, frontend menambahkan log email kedua sesudah backend mencatatnya.
- **Gangguan:** gagal kirim tampak sebagai terkirim di riwayat, sedangkan satu sukses dapat muncul dua kali.
- **Risiko lanjutan:** admin mengira penerima sudah diberi tahu atau laporan telah dikirim dua kali; jejak audit tidak dapat dipakai untuk memastikan hasil. Duplikasi log bukan bukti email fisik terkirim dua kali.
- **Bukti:** [reportController.php:410–418](../reportController.php#L410), [js/atlas/reports-page.js:153](../js/atlas/reports-page.js#L153), [js/atlas/reports-page.js:306–308](../js/atlas/reports-page.js#L306), [js/atlas/settings-page.js:15,43](../js/atlas/settings-page.js#L15).
- **Batas:** tidak mengirim email nyata dalam audit; pembuktian berasal dari urutan kontrol/log kode.
- **Arah perbaikan:** catat sekali di server dengan status hasil; bedakan upaya, gagal, dan diterima SMTP. Diterima SMTP pun belum menjamin email sampai ke inbox.

### BUG-26 — Lampiran hilang diam-diam saat server mengirim email

**P2 · S**

- **Pemicu:** client meminta lampiran PDF, tetapi file sudah tidak ada, tidak valid, atau melewati batas pada saat pengiriman.
- **Penyebab:** validasi attachment hanya meninggalkan `$attach = null`; proses email tetap berlanjut dan dapat menjawab sukses tanpa menjelaskan kegagalan lampiran.
- **Gangguan:** penerima menerima email tanpa PDF yang diminta. Badan email yang dibuat sebelumnya bahkan dapat menyatakan PDF terlampir.
- **Risiko lanjutan:** distribusi dokumen tidak lengkap dan penerima kehilangan bukti laporan; pengirim salah mengira pengiriman lengkap.
- **Bukti:** [reportController.php:342–350](../reportController.php#L342), [reportController.php:400–418](../reportController.php#L400), [js/atlas/reports-page.js:87–93](../js/atlas/reports-page.js#L87).
- **Koreksi penting:** frontend sudah membatalkan kirim bila upload awal gagal. Bug ini ada pada validasi attachment server saat kirim, bukan setiap kegagalan upload.
- **Arah perbaikan:** bila lampiran secara eksplisit diminta tetapi tidak dapat digunakan, gagalkan pengiriman atau minta persetujuan pengiriman tanpa lampiran.

### BUG-27 — Simpan SMTP mengosongkan public base URL

**P2 · S**

- **Pemicu/reproduksi:** konfigurasi telah memiliki `rp_public_base`, lalu admin mengubah salah satu field SMTP melalui Pengaturan dan menyimpan.
- **Penyebab:** form tidak mengirim `public_base`; backend menafsirkan field yang tidak ada sebagai string kosong dan selalu menimpanya.
- **Gangguan:** basis URL publik yang sebelumnya disetel menghilang tanpa kontrol/indikasi pada form.
- **Risiko lanjutan:** URL unduhan/share yang dihasilkan setelah itu dapat mengikuti host request internal atau reverse proxy yang tidak tepat. **URL lama yang sudah diberikan tidak otomatis berubah** hanya karena nilai ini dikosongkan.
- **Bukti:** [js/atlas/settings-page.js:80–81](../js/atlas/settings-page.js#L80), [reportController.php:433–444](../reportController.php#L433), [reportController.php:242–251](../reportController.php#L242).
- **Arah perbaikan:** jangan menghapus field konfigurasi yang tidak ada dalam payload, atau tampilkan dan kirim field itu secara eksplisit.

### BUG-28 — Cetak dan PDF tidak identik; PDF memotong gambar tanpa memahami baris

**P2 · S**

- **Pemicu/reproduksi yang perlu pengujian visual lanjutan:** buat laporan beberapa halaman; bandingkan preview/cetak browser dengan PDF unduhan/pustaka/lampiran email.
- **Penyebab:** cetak menggunakan HTML iframe dengan margin A4 16/14 mm; PDF menggunakan canvas, margin sisi 10 mm, dan header/footer tersendiri. Canvas dipotong tiap tinggi tetap, bukan batas baris/section.
- **Gangguan:** keluaran tidak mempunyai tata letak/pagination identik. Pada konten yang jatuh di batas potong, satu baris teks/tabel dapat terbelah; pengulangan header tabel juga tidak dihasilkan dari potongan bitmap.
- **Risiko lanjutan:** pembaca membandingkan dokumen dengan nomor halaman/tata letak berbeda dan sulit membaca batas halaman. Satu fungsi body bersama tidak menjamin hasil akhir identik.
- **Bukti:** [js/atlas/reports-page.js:74–83](../js/atlas/reports-page.js#L74), [js/atlas/reports-page.js:110–140](../js/atlas/reports-page.js#L110), [js/atlas/reports-page.js:338–343](../js/atlas/reports-page.js#L338).
- **Batas:** perbedaan pipeline/parameter terverifikasi dari kode; dialog print, cetak fisik, dan PDF panjang belum dibandingkan secara visual dalam audit ini. Tidak ada klaim semua PDF sekarang terpotong.
- **Arah perbaikan:** gunakan artefak/pagination yang konsisten untuk jalur keluaran yang harus sama, dengan pengujian laporan panjang.

### BUG-29 — Cetak cepat dapat memakai judul lama

**P3 · S**

- **Pemicu/reproduksi:** ubah judul laporan, lalu tekan Cetak sebelum debounce preview 300 ms selesai.
- **Penyebab:** state judul sudah berubah, tetapi iframe masih berisi dokumen lama dan masih ditandai ready. Penandaan belum siap baru dilakukan saat `showPreview()` mulai.
- **Gangguan:** dokumen yang dicetak dapat memiliki judul/isi preview lama, sementara metadata log memakai judul baru.
- **Risiko lanjutan:** ketidaksesuaian label dokumen dengan jejak audit; memerlukan waktu klik yang cukup dekat dengan perubahan judul.
- **Bukti:** [js/atlas/reports-page.js:251–256](../js/atlas/reports-page.js#L251), [js/atlas/reports-page.js:277](../js/atlas/reports-page.js#L277), [js/atlas/reports-page.js:338–343](../js/atlas/reports-page.js#L338).
- **Arah perbaikan:** batalkan kesiapan preview segera ketika input berubah, lalu pastikan versi dokumen yang dicetak sesuai state yang terakhir.

### BUG-30 — Mengedit template mengubah urutan bagian tanpa diminta

**P2 · S**

- **Pemicu/reproduksi:** template tersimpan mempunyai `snippetIds` dalam urutan B,A, sedangkan daftar global bagian berurutan A,B. Edit hanya nama atau deskripsi lalu simpan.
- **Penyebab:** checkbox ditampilkan menurut daftar global, dan submit membangun kembali `snippetIds` menurut urutan DOM. Urutan lama template tidak dipertahankan.
- **Gangguan:** isi laporan berganti urutan walaupun pengguna tidak sedang mengubah susunan bagian.
- **Risiko lanjutan:** format laporan baku berubah pada dokumen berikutnya; peninjau dapat salah mengira template lama masih dipakai utuh.
- **Bukti:** [js/atlas/reports-page.js:64](../js/atlas/reports-page.js#L64), [js/atlas/reports-page.js:350–357](../js/atlas/reports-page.js#L350), [js/atlas/reports-page.js:425–432](../js/atlas/reports-page.js#L425).
- **Batas:** perlu template dengan urutan berbeda dari daftar global, misalnya data yang sudah tersimpan sebelumnya; bukan setiap edit pasti mengubah urutan.
- **Arah perbaikan:** pertahankan urutan bagian yang masih terpilih dan lakukan perubahan urutan hanya melalui tindakan eksplisit.

### BUG-31 — Cakupan grup meluas menjadi semua scene setelah edit

**P1 · S**

- **Pemicu/reproduksi:** grup hanya berisi scene A; scene A dihapus. Admin membuka edit grup, mengubah nama/penerima, lalu menyimpan tanpa memilih scene lain.
- **Penyebab:** checkbox hanya berisi scene yang masih ada, sehingga ID A menghilang dari payload dan `sceneIds` menjadi `[]`. Pada fungsi scope, array kosong berarti **semua scene**, bukan tidak ada scene.
- **Gangguan:** grup yang sebelumnya terbatas berubah menjadi lintas seluruh scene akibat perubahan yang tampaknya tidak terkait cakupan.
- **Risiko lanjutan:** laporan ke penerima tetap grup berpotensi memuat data dari lokasi yang tidak dimaksudkan. Tidak ada email nyata dikirim untuk menguji dampak ini; risiko muncul ketika laporan kemudian dibuat/dikirim.
- **Bukti:** [js/atlas/reports-page.js:10–15](../js/atlas/reports-page.js#L10), [js/atlas/reports-page.js:363–371](../js/atlas/reports-page.js#L363), [js/atlas/reports-page.js:470–478](../js/atlas/reports-page.js#L470).
- **Batas:** penghapusan scene saja belum otomatis membuat semua scene masuk; perlu penyimpanan kembali grup yang kehilangan seluruh pilihan validnya. Pilihan kosong yang memang disengaja bukan bug.
- **Arah perbaikan:** bedakan “semua scene” dari “cakupan kosong/tidak valid”, dan minta konfirmasi bila scope akan meluas.

### BUG-32 — Submit berulang membuat entri laporan baru ganda

**P3 · S**

- **Pemicu/reproduksi:** pada form template/bagian/grup baru, klik Simpan lagi ketika request pertama masih berjalan.
- **Penyebab:** ID baru dibuat dari waktu pada setiap submit dan tombol/handler tidak dikunci selama request. Dua submit pada waktu berbeda dapat menghasilkan dua ID berbeda untuk isian yang sama.
- **Gangguan:** daftar berisi entri yang tampak duplikat; pilihan template/grup menjadi membingungkan.
- **Risiko lanjutan:** pengguna mengedit entri yang salah atau harus membersihkan duplikasi. Ini tidak sama dengan tombol Kirim laporan, yang sudah memakai penguncian busy pada alur normal.
- **Bukti:** [js/atlas/reports-page.js:425–432](../js/atlas/reports-page.js#L425), [js/atlas/reports-page.js:446–455](../js/atlas/reports-page.js#L446), [js/atlas/reports-page.js:470–478](../js/atlas/reports-page.js#L470).
- **Arah perbaikan:** satu ID per draf dan satu submit aktif sampai ada respons.

### BUG-33 — Kontrak error daftar akun tidak cocok dengan UI baru

**P2 · S**

- **Pemicu:** pengguna tidak berhak meminta `getAccounts.php?format=json`; contoh nyata yang relevan ialah admin diturunkan role oleh sesi admin lain sementara halaman masih terbuka.
- **Penyebab:** guard mengirim JSON 401/403 hanya bila parameter `ajax` ada. UI baru memakai `format=json`, sehingga jalur penolakan dapat kembali tanpa body dengan HTTP 200. Renderer kemudian mengasumsikan respons sukses mempunyai `data` array.
- **Gangguan:** halaman Pengguna dapat gagal pada `.filter` alih-alih menampilkan pesan akses ditolak yang tepat.
- **Risiko lanjutan:** error sulit didiagnosis dan shell tampak rusak saat perubahan hak akses. Backend tetap menolak pemberian daftar akun; **ini bukan kebocoran data akun**.
- **Bukti:** [getAccounts.php:10–32](../getAccounts.php#L10), [js/atlas/users-page.js:21–28](../js/atlas/users-page.js#L21).
- **Arah perbaikan:** samakan negosiasi respons JSON untuk permintaan sukses maupun gagal dan tangani hilangnya otorisasi di UI.

### BUG-34 — Kolom pembuat dokumen selalu kosong

**P3 · S**

- **Pemicu/reproduksi:** simpan/unggah dokumen, kemudian lihat kolom “Disimpan oleh” di Pustaka.
- **Penyebab:** frontend membaca `created_by`, tetapi `rpDocs()` hanya mengeluarkan metadata nama/folder/ukuran/mtime/path dari filesystem, tanpa identitas pembuat.
- **Gangguan:** kolom ditampilkan tetapi nilainya selalu `-` untuk data dari API ini.
- **Risiko lanjutan:** penelusuran siapa yang menyimpan dokumen tidak tersedia dari pustaka; tanggal filesystem tidak dapat menggantikan identitas pembuat.
- **Bukti:** [reportController.php:189–204](../reportController.php#L189), [js/atlas/reports-page.js:501–503](../js/atlas/reports-page.js#L501).
- **Arah perbaikan:** simpan metadata pembuat untuk dokumen baru bila memang diperlukan, dan jangan mengarang pembuat untuk file historis yang tidak mempunyai data tersebut.

## 5. Temuan sebelumnya yang dikoreksi atau tidak dihitung sebagai bug aktif

| Dugaan | Hasil pemeriksaan ulang |
|---|---|
| Baca EXIF scene tersimpan selalu meminta memilih gambar | **Sudah tidak terjadi pada jalur sukses saat ini.** Browser berhasil membaca GPS/tanggal dari panorama tersimpan. BUG-22 membahas cold fetch/error, bukan mengulang bug lama. |
| Pencarian temuan dari Ringkasan selalu gagal | **Tidak benar.** Navigasi dan detail pertama berhasil; kegagalan yang terbukti ialah pencarian berikutnya pada rute Temuan yang sama, BUG-16. |
| Lampiran lama hilang karena detail belum selesai diambil ketika editor dibuka | **Tidak terbukti pada kontrak saat ini.** Daftar temuan sudah menyertakan seluruh path media melalui `media_paths` dan `obsDecorate()`. Probe yang menunggu fetch detail tidak memicu request itu karena media sudah tersedia. Tidak dihitung sebagai bug. Bukti: [observationController.php:48–56,115–120](../observationController.php#L48). |
| Nilai tanggal dengan pemisah spasi pasti ditolak `datetime-local` | **Tidak terkonfirmasi di Chrome uji.** `2026-10-28 09:15` dinormalisasi menjadi `2026-10-28T09:15`. Bukan bug aktif berdasarkan bukti ini. |
| `auth-page.js` yang tidak terhubung merusak layar login | Modul tersebut tidak dimuat oleh entry point saat ini; keberadaan kode tidak aktif bukan bukti bug runtime. |
| Setiap rute yang dilarang meninggalkan hash yang salah | **Tidak benar secara umum.** Router mengganti hash untuk rute yang ada tetapi tidak diizinkan; fallback untuk hash yang sama sekali tidak dikenal adalah kasus berbeda, tidak diprioritaskan dalam daftar utama. |
| Nilai `h_fov` pasti harus menjadi zoom awal Viewer | Viewer memakai nilai tetap, tetapi field form juga berlabel sebagai metadata kamera. Perlu penetapan arti produk sebelum menyebutnya bug; tidak dihitung. |
| Draf Laporan yang bertahan setelah pindah halaman pasti bug | Persistensi state dapat disengaja. Tidak ada bukti cukup untuk menyebut seluruh persistensi draf sebagai bug. |
| Hilangnya `public_base` mengubah semua tautan lama | Tidak. Dampak langsungnya pada pembuatan URL berikutnya; BUG-27 telah dibatasi sesuai itu. |
| Semua form edit tautan ikut memindahkan scene saat submit | Tidak boleh digeneralisasi: form tautan menangkap data awal, berbeda dari form tag/temuan. BUG-02 menyebut cakupan yang terverifikasi. |
| Upload awal PDF gagal tetapi UI tetap mengirim email | UI sudah menghentikan jalur ketika upload gagal. Yang masih bermasalah ialah attachment yang ditolak/hilang pada tahap server mengirim, BUG-26. |

## 6. Area yang masih perlu uji lanjutan

Area berikut **tidak menambah hitungan 34 temuan**:

1. Lampiran temuan yang sedang diunggah bersamaan dengan submit form: perlu uji delay khusus untuk memastikan penguncian simpan dan sinkronisasi path.
2. PDF laporan sangat panjang, kartu statistik hasil html2canvas, font, dan klien email berbeda: perlu perbandingan artefak visual. Tidak menyimpulkan bahwa angka PDF hilang hanya karena pernah ada masalah sejenis.
3. Race sesi pada BUG-09: perlu pengujian beberapa browser/session cookie dengan assertion token database pada fixture.
4. Integrasi PI nyata: autentikasi, proxy/TLS, timeout, nilai basi, dan kegagalan jaringan ke PI produksi belum diuji dalam audit ini.
5. Penyimpanan bersama file pada BUG-11: perlu fixture dua pemilik referensi dan uji penghapusan untuk setiap jalur scene/tag/temuan.
6. Cakupan role dan mobile: suite role dasar lulus, tetapi seluruh operasi untuk setiap peran dan seluruh halaman pada semua ukuran layar belum diuji.
7. Keamanan umum: pemeriksaan endpoint bukan sertifikasi bebas XSS, SQL injection, kebocoran informasi, atau masalah konfigurasi server. Tidak ditemukan bukti dalam audit ini bukan jaminan ketiadaan bug.

## 7. Urutan penanganan yang disarankan

1. **Hentikan salah konteks/data dan gangguan akses:** BUG-01 sampai BUG-04, lalu BUG-09 sampai BUG-11.
2. **Amankan hasil dan hak simulasi:** BUG-05 sampai BUG-08 serta BUG-15; buat uji skenario opsional, save gagal, enrollment, dan revisi skenario.
3. **Cegah perluasan distribusi laporan:** BUG-31; kemudian benahi status pengiriman/lampiran dan konfigurasi pada BUG-25 sampai BUG-27.
4. **Benahi keandalan alur kerja:** BUG-12 sampai BUG-14, BUG-16 sampai BUG-21, BUG-24 dan BUG-33.
5. **Lengkapi konsistensi keluaran dan efisiensi:** BUG-22, BUG-23, BUG-28 sampai BUG-30, BUG-32 dan BUG-34.

Setiap perbaikan sebaiknya disertai uji reproduksi yang semula gagal, lalu suite regresi penuh. Uji mutasi data, file, email, sesi, dan PI tetap dilakukan di lingkungan terisolasi; jangan menjalankan skenario penghapusan atau gangguan jaringan terhadap aplikasi live.

## 8. Status perbaikan per temuan

Perbaikan diterapkan setelah audit dengan perubahan sekecil mungkin, tanpa dependensi baru dan tanpa mengubah kontrak data yang tidak terkait. Seluruh **34 temuan ditutup** dan diverifikasi pada suite regresi; tabel di bawah menghubungkan tiap temuan dengan perubahan dan bukti ujinya. Rincian gejala dan risiko tetap dipertahankan pada §4.

| ID | Status | Perubahan inti | Bukti uji |
|---|---|---|---|
| BUG-01 | Selesai | Polling sesi hanya aktif untuk sesi login dan tidak menavigasi ulang tamu; tab tersembunyi dan request yang masih berjalan dilewati. [index.php](../index.php), [js/frontend/session-idle.js](../js/frontend/session-idle.js) | `ui-audit.test.mjs` — BUG-01 |
| BUG-02 | Selesai | Editor/pindah ditutup saat scene berganti; simpan memakai scene yang tertangkap saat form dibuat dan menolak bila sudah tidak aktif. [js/atlas/viewer-edit.js](../js/atlas/viewer-edit.js), [js/atlas/entity-forms.js](../js/atlas/entity-forms.js) | `ui-audit.test.mjs` — BUG-02 |
| BUG-03 | Selesai | Setiap fetch scene membawa token scene dan urutan request; respons basi diabaikan. [js/atlas/viewer.js](../js/atlas/viewer.js) | `ui-audit.test.mjs` — BUG-03 |
| BUG-04 | Selesai | Router memakai token render per halaman; respons halaman lama tidak lagi menimpa rute aktif. [js/atlas/router.js](../js/atlas/router.js), [js/atlas/bridge.js](../js/atlas/bridge.js) | `ui-audit.test.mjs` — BUG-04 |
| BUG-05 | Selesai | Langkah opsional yang dilewati tidak dihitung sebagai pelanggaran urutan atau masalah pertama; skor server juga hanya mewajibkan langkah `required`. [js/atlas/procedure-score.js](../js/atlas/procedure-score.js), [proceduresController.php](../proceduresController.php) | `utils.test.js` — 2 tes BUG-05; `api.sh` — skenario langkah opsional; `procedures-audit.test.mjs` |
| BUG-06 | Selesai | Run dimulai dan dinilai di server: snapshot skenario, ID run server, validasi enrollment berbasis ID, dan skor/kelulusan kanonis; skor dari klien diabaikan. [proceduresController.php](../proceduresController.php) | `api.sh` — `data.run.score = 100`; `procedures-audit.test.mjs` |
| BUG-07 | Selesai | Hasil simulasi berstatus belum tersimpan sampai server mengonfirmasi, dengan tombol ulang; pembatalan/keluar tidak menyimpan hasil, dan leave guard aktif selama run. [js/atlas/procedure-run.js](../js/atlas/procedure-run.js), [js/atlas/procedures-page.js](../js/atlas/procedures-page.js), [js/atlas/router.js](../js/atlas/router.js) | `procedures-audit.test.mjs` — 2 tes |
| BUG-08 | Selesai | Riwayat dan PDF memakai snapshot definisi saat run; run dengan versi berbeda diberi label “versi lama” tanpa mengubah isinya. [js/atlas/procedures-page.js](../js/atlas/procedures-page.js) | `procedures-audit.test.mjs`; `api.sh` — snapshot lama dipertahankan |
| BUG-09 | Selesai | Logout dan heartbeat memakai compare-and-swap pada `session_token`, sehingga sesi lama tidak mencabut token sesi baru; token NULL ditolak. [auth.php](../auth.php), [sessionBootstrap.php](../sessionBootstrap.php) | `backend-audit.test.mjs` — 2 tes BUG-09 |
| BUG-10 | Selesai | Run baru memiliki `user_id` dan enrollment disimpan sebagai ID; run lama tanpa pemilik tidak diwariskan ke akun bernama sama dan ditolak saat disimpan. [proceduresController.php](../proceduresController.php), [procedureSchema.php](../procedureSchema.php) | `api.sh` — run legacy tidak muncul dan `save_run` 403 |
| BUG-11 | Selesai | Penghapusan file melewati pemeriksaan referensi bersama untuk panorama, lampiran, dan datasheet; file hanya hilang saat referensi terakhir dilepas. [uploadMaintenance.php](../uploadMaintenance.php), [deleteScene.php](../deleteScene.php), [tagController.php](../tagController.php), [observationController.php](../observationController.php) | `backend-audit.test.mjs` — 5 tes BUG-11 |
| BUG-12 | Selesai | Datasheet masuk kuota penyimpanan, kategori upload, daftar referensi, dan pembersihan orphan. [uploadMaintenance.php](../uploadMaintenance.php), [tagController.php](../tagController.php) | `backend-audit.test.mjs` — BUG-12 |
| BUG-13 | Selesai | Upload panorama pengganti divalidasi sebelum perubahan scene; kegagalan membatalkan seluruh perubahan. [configFormController.php](../configFormController.php) | `backend-audit.test.mjs` — BUG-13 |
| BUG-14 | Selesai | Draf dan foto pengganti disimpan selama perpindahan Scene–Viewer, bukan dibuang saat halaman dibongkar. [js/atlas/scene-page.js](../js/atlas/scene-page.js), [js/atlas/bridge.js](../js/atlas/bridge.js) | `ui-audit.test.mjs` — BUG-14/23 |
| BUG-15 | Selesai | Refresh rute yang sama memakai leave guard yang sama dengan navigasi lain; batal mempertahankan run. [js/atlas/router.js](../js/atlas/router.js), [js/atlas/procedure-run.js](../js/atlas/procedure-run.js) | `ui-audit.test.mjs` — BUG-15 |
| BUG-16 | Selesai | Pencarian global pada rute Temuan yang sama memperbarui daftar dan detail, bukan hanya hasil pertama. [js/atlas/observations-page.js](../js/atlas/observations-page.js), [js/atlas/router.js](../js/atlas/router.js) | `ui-audit.test.mjs` — BUG-16 |
| BUG-17 | Selesai | Pencarian tabel merender ulang baris tanpa memuat ulang API, sehingga fokus, caret, dan draf form tetap. [js/atlas/users-page.js](../js/atlas/users-page.js), [js/atlas/tags-page.js](../js/atlas/tags-page.js), [js/atlas/observations-page.js](../js/atlas/observations-page.js) | `ui-audit.test.mjs` — BUG-17 |
| BUG-18 | Selesai | Listener horizon tidak bertumpuk setelah pergantian scene; satu klik menghasilkan satu perubahan arah. [js/atlas/horizon.js](../js/atlas/horizon.js) | `ui-audit.test.mjs` — BUG-18 |
| BUG-19 | Selesai | Callback PI diikat ke token lifecycle Viewer; hasil setelah unmount diabaikan dan tidak menyentuh state kosong. [js/atlas/viewer.js](../js/atlas/viewer.js) | `ui-audit.test.mjs` — BUG-19/20 |
| BUG-20 | Selesai | Pemilihan titik diselesaikan dengan pembatalan saat Viewer dibongkar lewat jalur mana pun. [js/atlas/viewer-edit.js](../js/atlas/viewer-edit.js), [js/atlas/viewer.js](../js/atlas/viewer.js) | `ui-audit.test.mjs` — BUG-19/20 |
| BUG-21 | Selesai | Daftar dan konfigurasi membedakan loading, sukses-kosong, dan gagal; kegagalan menampilkan pesan serta tombol coba lagi, dan form simpan tidak diaktifkan dari konfigurasi yang gagal dimuat. [js/atlas/scene-page.js](../js/atlas/scene-page.js), [js/atlas/settings-page.js](../js/atlas/settings-page.js), [js/atlas/reports-page.js](../js/atlas/reports-page.js) | `ui-audit.test.mjs` — BUG-21; `reports-audit.test.mjs` — BUG-21/25 |
| BUG-22 | Selesai | Status muncul sejak klik, request ganda dideduplikasi, EXIF hanya mengambil 128 KiB pertama lewat `Range`, dan error fetch dibedakan dari “pilih gambar dulu”. [js/atlas/scene-page.js](../js/atlas/scene-page.js), [js/atlas/exif.js](../js/atlas/exif.js) | `ui-audit.test.mjs` — BUG-22 |
| BUG-23 | Selesai | URL blob preview aktif dilepas saat diganti atau ketika halaman ditinggalkan. [js/atlas/scene-page.js](../js/atlas/scene-page.js) | `ui-audit.test.mjs` — BUG-14/23 |
| BUG-24 | Selesai | Titik responsif Ringkasan diperbaiki; tidak ada overflow horizontal pada 1440, 1024, 768, dan 390 px. [css/atlas-pages.css](../css/atlas-pages.css) | `ui-audit.test.mjs` — BUG-24 |
| BUG-25 | Selesai | Log email ditulis sekali oleh server berdasarkan hasil SMTP sebenarnya; klien tidak dapat memalsukan status terkirim. [reportController.php](../reportController.php) | `backend-audit.test.mjs` — BUG-25; `reports-audit.test.mjs` — BUG-21/25 |
| BUG-26 | Selesai | Lampiran divalidasi sebelum SMTP dimulai; lampiran invalid menolak pengiriman, lampiran valid ikut terkirim. [reportController.php](../reportController.php) | `backend-audit.test.mjs` — BUG-26 |
| BUG-27 | Selesai | `public_base` yang tidak dikirim form dipertahankan; nilai kosong eksplisit menghapusnya. [reportController.php](../reportController.php), [js/atlas/reports-page.js](../js/atlas/reports-page.js) | `backend-audit.test.mjs` — BUG-27 |
| BUG-28 | Selesai | Pratinjau, cetak, PDF, dan email memakai satu sumber dokumen dengan paginasi A4 tetap; header tabel berulang dan baris tidak terpotong, dengan pesan jelas bila satu bagian terlalu tinggi. [js/atlas/reports-page.js](../js/atlas/reports-page.js) | `reports-audit.test.mjs` — BUG-28 |
| BUG-29 | Selesai | Cetak menunggu dokumen terbaru setelah judul diubah; tidak memakai iframe lama. [js/atlas/reports-page.js](../js/atlas/reports-page.js) | `reports-audit.test.mjs` — BUG-29 |
| BUG-30 | Selesai | Urutan bagian template yang sudah tersimpan dipertahankan saat nama/deskripsi diedit; hanya tindakan eksplisit yang mengubah urutan. [js/atlas/reports-page.js](../js/atlas/reports-page.js) | `reports-audit.test.mjs` — BUG-30 |
| BUG-31 | Selesai | Cakupan kosong dibedakan dari “semua scene”; perluasan ke semua scene meminta konfirmasi eksplisit dan diverifikasi server. [js/atlas/reports-page.js](../js/atlas/reports-page.js), [reportController.php](../reportController.php) | `backend-audit.test.mjs` — BUG-31; `reports-audit.test.mjs` — BUG-31 |
| BUG-32 | Selesai | Satu ID per draf dan satu submit aktif sampai respons diterima, termasuk saat retry setelah respons hilang. [js/atlas/reports-page.js](../js/atlas/reports-page.js) | `reports-audit.test.mjs` — BUG-32 |
| BUG-33 | Selesai | `format=json` selalu memperoleh JSON dengan status 401/403/500 yang benar; UI menampilkan pesan alih-alih gagal pada `.filter`. [getAccounts.php](../getAccounts.php), [js/atlas/users-page.js](../js/atlas/users-page.js) | `backend-audit.test.mjs` — BUG-33 |
| BUG-34 | Selesai | Dokumen baru menyimpan metadata pembuat di server; dokumen historis tanpa metadata tetap ditampilkan tidak diketahui, bukan dikarang. [reportController.php](../reportController.php), [js/atlas/reports-page.js](../js/atlas/reports-page.js) | `backend-audit.test.mjs` — BUG-34 |

### Perubahan skema dan migrasi

Perubahan skema bersifat aditif pada `procedure_runs`:

- `user_id` — identitas pemilik run (BUG-10);
- `scenario_snapshot` — definisi skenario saat run (BUG-06, BUG-08);
- `run_state` — pembeda run aktif/tersimpan;
- `action_log` — log idempoten aksi simulasi (`requestId`);
- indeks `idx_proc_runs_user_id`.

Database baru mendapat kolom tersebut dari `CREATE TABLE` di [procedureSchema.php](../procedureSchema.php). Database yang sudah ada **tidak berubah otomatis** dan `ATLAS_DB_VERSION` tetap 4; jalankan migrasi pada salinan database, bukan saat aplikasi live menulis:

```bash
php tools/migrate_procedures.php --db=path/database.db --backup=path/backup-baru.db
```

Migrasi membuat backup baru lebih dulu, hanya menambah kolom/indeks, dan **tidak** memetakan username lama ke `user_id`. Run lama tetap tanpa pemilik dan tanpa snapshot; keduanya tidak diwariskan ke akun baru. Metadata pembuat dokumen (BUG-34) disimpan di tabel `settings` dengan kunci `rp_doc_meta:<folder>/<file>`, jadi tidak memerlukan perubahan skema.

### Batasan yang tersisa

- Run prosedur lama tanpa `scenario_snapshot` masih ditampilkan memakai definisi skenario saat ini; tidak ada cara merekonstruksi definisi yang tidak pernah disimpan. Run lama juga tidak mendapat `user_id` dan tidak dapat disimpan ulang.
- Verifikasi email memakai server SMTP loopback palsu. Perilaku server email eksternal (TLS, kuota, penolakan penerima) tidak diuji dalam audit ini.
- Dokumen laporan yang sudah ada sebelum perbaikan tetap tanpa pembuat karena metadata tersebut tidak pernah dicatat.
- Uji responsif hanya mengukur Ringkasan pada empat lebar; halaman lain belum diukur ulang secara sistematis.
- Uji file bersama memakai fixture terisolasi; operasi nyata pada `uploads/` produksi dengan path duplikat tetap memerlukan pengawasan operasional.
- Pengujian EXIF memakai gambar fixture. Server yang mengabaikan `Range` tetap mengirim lebih banyak data, tetapi klien berhenti membaca setelah 128 KiB.
- Integrasi PI tetap belum diuji terhadap server PI produksi (autentikasi, proxy/TLS, timeout jaringan nyata).

### Verifikasi akhir

Seluruh uji dijalankan pada salinan aplikasi dengan database fixture dan `uploads/` sementara:

- `bash tests/run.sh` — 18 tes JavaScript dan 367 tes API, 0 gagal.
- `node --test` pada setiap berkas `tests/e2e/*.test.mjs` — 51 uji browser, 0 gagal.
- Tidak ada perubahan pada aplikasi live port 8000, database live, maupun upload pengguna; tidak ada commit, push, email nyata, atau koneksi PI produksi.

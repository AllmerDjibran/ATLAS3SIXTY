# Audit Keamanan ATLAS 3SIXTY

Tanggal audit: **12 November 2026**  
Objek: kode aplikasi pada working tree saat audit.  
Jenis pekerjaan: audit statis menyeluruh, verifikasi temuan pada salinan terisolasi, lalu perbaikan yang tidak mengubah UX.

## 1. Ringkasan

Audit mencakup sesi/autentikasi, otorisasi seluruh endpoint, validasi input, SQL, unggahan, penyajian file, XSS/CSRF di frontend, dan header keamanan.

**Tidak ditemukan** SQL injection, bypass autentikasi/otorisasi, bypass CSRF, stored XSS, atau path traversal yang dapat dieksploitasi pada konfigurasi saat ini. Semua query dinamis memakai prepared statement atau daftar kolom tetap; unggahan divalidasi tipe dan diberi nama acak; operasi hapus/saji file dibatasi `realpath`; skor simulasi dihitung ulang di server.

Ditemukan **4 kelompok kelemahan**: 1 prioritas tinggi, 2 sedang, 1 rendah. Seluruhnya sudah diperbaiki dan diuji ulang kecuali satu rekomendasi CSP yang sengaja ditunda agar tidak merusak inline script.

## 2. Metode dan isolasi

- Pembacaan kode seluruh controller PHP, `router.php`, `.htaccess`, `sessionBootstrap.php`, `auth.php`, serta modul `js/atlas/*.js`.
- Verifikasi perilaku pada salinan aplikasi + database sementara + `uploads/` kosong. Aplikasi live pada port 8000, database live, dan file upload pengguna tidak disentuh.
- Uji HTTP terarah untuk akses file sensitif, header respons, CSRF, dan otorisasi per peran.
- Suite regresi proyek: unit JavaScript, integrasi API, dan e2e browser.
- Tidak ada pengujian konektivitas PI atau pengiriman email nyata (sesuai batasan).

## 3. Temuan dan status

| ID | Prioritas | Temuan | Dampak | Status |
|---|---|---|---|---|
| SEC-01 | Tinggi | `tools/audit_uploads.php` dan `tests/fixtures/{seed,seed_demo,json_get}.php` dapat dieksekusi lewat HTTP | Pada `php -S`, `$argv` kosong sehingga operasi CLI tidak berjalan, tetapi warning/fatal membocorkan path absolut server; pada konfigurasi SAPI lain berpotensi menjalankan alat CLI | **Diperbaiki** |
| SEC-02 | Sedang | `piController.php`: `action=test` dapat dipanggil semua user approved; GET settings membocorkan `baseUrl`/`username`/`hasPassword`/`insecureTls`; `action=batch` menerima path tag PI bebas | User non-admin dapat memicu koneksi keluar dengan kredensial tersimpan, membaca detail server, dan memindai tag PI lain | **Diperbaiki** |
| SEC-03 | Sedang | `userManagement.php`: tidak ada proteksi admin aktif terakhir; username dari tambah/ubah akun tidak mengikuti aturan pendaftaran | Risiko aplikasi tanpa admin; username dapat berisi karakter kontrol/HTML yang tidak konsisten dengan jalur registrasi | **Diperbaiki** |
| SEC-04 | Rendah | Header `X-Powered-By` membocorkan versi PHP; CSP belum membatasi `script-src` | Membantu fingerprinting; tanpa `script-src`, pertahanan berlapis terhadap XSS lebih lemah | **Sebagian diperbaiki** |

### Perbaikan yang diterapkan

- **SEC-01**
  - Guard `PHP_SAPI !== 'cli'` (HTTP 404) pada `tools/audit_uploads.php` dan tiga fixture pengujian.
  - `router.php` dan `.htaccess` memblokir seluruh isi `tests/` dan `tools/` lebih awal dengan HTTP 403, bukan hanya skrip berekstensi. Satu pengecualian disengaja: `tests/fixtures/tile.png` tetap dapat diakses untuk e2e.
- **SEC-02**
  - `action=test` hanya untuk admin.
  - GET settings untuk non-admin hanya mengembalikan `pollInterval` dan `staleMinutes` (dibutuhkan Viewer); detail koneksi hanya untuk admin.
  - `action=batch` non-admin dibatasi ke `pi_tag` yang terdaftar pada tabel `tags`; path lain dikembalikan sebagai error per tag tanpa pernah dikirim ke PI.
- **SEC-03**
  - `umAssertAdminRemains()` menolak penurunan/penghapusan admin aktif terakhir (409).
  - `umUsernameError()` menyamakan aturan username manajemen pengguna dengan pendaftaran: maksimal 50 karakter, tanpa karakter kontrol atau `& < > " '`.
- **SEC-04**
  - `header_remove('X-Powered-By')` pada bootstrap sesi, `router.php` (termasuk aset statis), dan `Header always unset X-Powered-By` di Apache.
  - `script-src` belum ditambahkan karena halaman memakai inline script; perlu refactor nonce/hash terlebih dahulu (lihat §5).

## 4. Verifikasi

| Pemeriksaan | Hasil |
|---|---|
| `php -l` seluruh file yang diubah | Lulus |
| HTTP `tools/audit_uploads.php`, `tests/fixtures/{seed,seed_demo,json_get}.php`, `tests/fixtures/demo-data.json`, `tests/README.md` | 403 |
| HTTP `tests/fixtures/tile.png` | 200 (aset e2e tetap tersedia) |
| Header `X-Powered-By` pada halaman PHP dan aset statis | Tidak ada |
| `add_user` dengan username `bad<script>` | 422 |
| Tambah admin kedua, turunkan/pulihkan role | Sukses; penurunan akun sendiri tetap 409 |
| Unit JavaScript | 18/18 lulus |
| Integrasi API | 370/370 lulus |
| e2e browser (auth/smoke, backend, procedures, reports, scene layout, UI) | 51/51 lulus |

## 5. Rekomendasi lanjutan

1. **CSP `script-src`** — pindahkan inline script ke file atau gunakan nonce per request; setelah itu tambahkan `script-src 'self' 'nonce-…'` dan `connect-src 'self'`.
2. **`rp_public_base`** — set di produksi agar tautan laporan yang dikirim email tidak bergantung pada header `Host`.
3. **HTTPS** — pastikan deployment produksi memakai HTTPS agar cookie sesi otomatis `Secure`.
4. **Least privilege PI** — gunakan akun PI khusus baca untuk aplikasi, bukan akun administratif.
5. **Rotasi kredensial** — bila `ATLAS_PI_PASSWORD` atau password SMTP pernah terekspos, ganti dan simpan hanya di environment.

## 6. Risiko yang diterima (by design)

| Risiko | Catatan |
|---|---|
| Token CSRF logout tampil di URL (`auth.php?logout=true&csrf=…`) | Diperlukan agar logout berupa tautan GET; `Referrer-Policy: strict-origin-when-cross-origin` membatasi kebocoran lintas origin, dan token tetap wajib. |
| Registrasi memberi tahu bila username sudah terdaftar | Konsekuensi UX formulir pendaftaran; rate limit login tidak membatasi enumerasi ini. Bila perlu, pesan dapat diseragamkan. |
| Tautan share laporan bersifat capability URL (32 hex, 30 hari, PDF saja) | Memang publik tanpa login; endpoint share memakai CSP `default-src 'none'` dan hanya menyajikan PDF di dalam `data/reports`. |
| `js/atlas/auth-page.js` tidak dimuat aplikasi | Kode prototipe mati; tidak menimbulkan risiko aktif, kandidat dihapus pada pembersihan berikutnya. |

## 7. Batasan

- Audit ini tidak menggantikan pentest dinamis penuh, pemindaian dependensi, atau uji infrastruktur (TLS, WAF, backup).
- Tidak ada commit/push; perubahan hanya ada di working tree.

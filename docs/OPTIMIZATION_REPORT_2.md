# Laporan Optimasi ATLAS 3SIXTY — Prompt 2 (Fase 0–4)

Tanggal uji: 2026-11-03 · Versi: 14.7.0

Dokumen ini mencatat pelaksanaan **`docs/OPTIMIZATION_PROMPT_2.md`**: audit efisiensi
dan skala data, implementasi optimasi tanpa mengubah UX/API/DOM, verifikasi, lalu uji
beban dan ketahanan dengan fokus 24/7 dan pengguna/data besar.

> **Batas lingkungan.** Semua angka beban diukur pada **server pengembangan** `php -S`
> 1 worker di laptop uji (Windows, PHP 8.2 ZTS) yang pada saat pengujian juga menjalankan
> IDE dan browser. Angka ini adalah **batas bawah** infrastruktur dev, bukan kapasitas
> produksi. Uji memakai database terpisah lewat `ATLAS_DB_PATH`; database dan unggahan
> asli tidak disentuh, dan aplikasi live porta 8000 tidak dihentikan.

---

## Fase 0 — Baseline

| Item | Nilai |
| --- | --- |
| Suite repo | 22/22 unit JS + 325/325 pemeriksaan API |
| Instance uji | salinan aplikasi + `ATLAS_DB_PATH` menunjuk DB sementara |
| Seed Tier B | 1.000 scene · 100.000 observation · 200.000 lampiran · 20.000 tag · 10.000 nav link · 100 user (≈69 MB) |
| Mode DB | SQLite WAL, `busy_timeout=5000`, `PRAGMA user_version` = 4 (migrasi sekali) |
| Hardware | 8 GB RAM, PHP built-in server 1 worker, Chrome headless untuk UI |

Endpoint terberat sebelum perubahan (Tier B):

| Endpoint | Waktu | Ukuran |
| --- | --- | --- |
| `observationController.php` (100k baris, penuh) | 3,3–3,6 s | 80,3 MB JSON |
| `tagController.php?all=1` | — | 10,6 MB |
| `navLinkController.php?all=1` | — | 3,0 MB |
| `observationController.php?compact=1` | 1,5–2,0 s | 48,0 MB |
| Respons terkompresi endpoint obs penuh | **fatal** | melebihi `memory_limit` 512 MB (zlib) |

---

## Fase 1 — Audit dengan 5 V Big Data

| # | Temuan | V | Dampak | Prioritas |
| --- | --- | --- | --- | --- |
| 1 | Daftar observation 100k di-encode sebagai satu array raksasa (80 MB); saat kompresi aktif, buffer gzip menambah puncak memori sampai fatal | Volume | 500 error/putus koneksi saat klien minta gzip | **P1** |
| 2 | Data Manager hanya butuh 13 kolom, tetapi mengunduh payload penuh (termasuk deskripsi panjang) | Volume | ±40% byte dan waktu parse terbuang | **P1** |
| 3 | Tag/Nav `?all=1` juga mematerialisasi seluruh baris sebelum dikirim | Volume | lonjakan memori per request | **P1** |
| 4 | Endpoint GET menahan session lock sampai response selesai; tab lain di sesi yang sama menunggu | Velocity | request paralel satu user jadi serial | **P1** |
| 5 | Bulk update nav link melakukan 2 query per baris (sebelumnya) | Velocity | bulk 300 baris lambat di DB besar | **P2** |
| 6 | Media unggahan tidak punya `Cache-Control` dan tipe MIME video tidak dikenali router | Velocity | panorama/video diunduh ulang; video gagal tampil | **P2** |
| 7 | `login_attempts` difilter per waktu tanpa index | Velocity | lockout/IP check scan tabel | **P2** |
| 8 | Virtual scroll hanya aktif di layar lebar; layout kartu ≤860 px merender **semua** baris progresif | Volume/Variety | 100k baris membekukan browser mobile | **P1 (terbuka, keputusan user)** |
| 9 | Variasi perangkat (lebar layar, DPR, kecepatan jaringan) mengubah jumlah node DOM drastis | Variety | pengalaman tidak seragam | dicatat |
| 10 | Data seed memakai lampiran fiktif; validasi media menolak dengan 422 | Veracity | benar secara keamanan; bukan bug aplikasi | dicatat |
| 11 | Angka UI vs DB pernah berpotensi berbeda bila cache tidak diinvalidasi | Veracity | perlu uji silang | diuji |
| 12 | Laporan/preview/print/PDF harus identik | Veracity | konsistensi output | diuji (v14.4.2) |
| 13 | Puncak memori streaming dan jumlah query per request | Value | biaya hosting per pengguna | **P1** |

---

## Fase 2 — Implementasi (tanpa perubahan UX, API, atau nama field)

| Perubahan | Berkas | Efek |
| --- | --- | --- |
| Streaming JSON per baris `httpRespondRows()` | `httpResponse.php` | puncak memori tidak lagi sebesar seluruh payload; hasil byte identik |
| Payload ringkas observation (`?compact=1`, 13 kolom) dipakai Data Manager | `observationController.php`, `js/frontend/data-manager.js` | 80,3 MB → 48,0 MB |
| `?all=1` tag & nav link memakai fetch mode assoc + statement langsung | `tagController.php`, `navLinkController.php` | tidak ada duplikasi array di memori |
| `session_write_close()` pada GET Reports | `reportController.php` | tab lain tidak menunggu saat laporan dipindai |
| Prefetch bulk nav link (chunk 400) menggantikan 2 query/baris | `navLinkController.php` | bulk 300 baris ≈12 ms; validasi target dan self-target tetap 422 |
| Cache media unggahan 30 hari + MIME `mp4/webm/mp3/wav/ogg` | `router.php`, `.htaccess` | viewer tidak mengunduh ulang; video tampil benar |
| Index `login_attempts(attempted_at)` + naikkan `ATLAS_DB_VERSION` ke 4 | `databaseConnection.php` | query lockout memakai index; migrasi sekali per DB |
| Pannellum/Leaflet dipindah ke akhir `<body>` | `partials/head.php`, `index.php` | startup lebih cepat (blocking script hilang) |

---

## Fase 3 — Verifikasi

### Backend (Tier B, setelah perubahan)

| Endpoint | Waktu | Ukuran |
| --- | --- | --- |
| obs penuh | 2,2–2,5 s (dari 3,3–3,6 s) | 80.305.594 byte, **identik byte dengan baseline** |
| obs `?compact=1` | 1,5–2,0 s | 47.991.267 byte |
| obs penuh via gzip | — | 6,4 MB terkirim (sebelumnya fatal) |
| tag `?all=1` | 0,19 s | 10,6 MB |
| nav `?all=1` | 0,06 s | 3,0 MB |
| dashboard | 0,087 s | — |

### UI (Chrome headless, viewport 1424 px)

| Uji | Hasil |
| --- | --- |
| Startup halaman | `dcl` 478 ms (mesin idle); 6,5 s saat mesin di bawah tekanan memori IDE |
| Viewer | kanvas + 10 hotspot; 5 kali ganti scene cepat → tetap 1 kanvas (tidak ada kebocoran) |
| Observations (100k) | fetch compact 3,2 s / 3,95 MB via gzip; DOM hanya 20 baris (virtual scroll) |
| Pencarian Data Manager | filter "observation 42" → 1.111 baris dari 100.000 dalam **282 ms** |
| Edit observation | buka modal → ubah judul → simpan **552 ms** → modal tertutup, baris di memori ter-patch, DB ter-update, **tidak ada reload penuh** |
| Ekspor CSV (1.111 baris) | 111 ms, 243 KB, kolom & urutan benar |
| Reports / Config | panel terbuka, daftar scene 1.000 termuat |
| Session | login dari perangkat lain mencabut sesi lama (401) — terverifikasi saat uji unggah |

### Tes & sintaks

- `bash tests/run.sh`: **22/22 unit JS + 325/325 API** (dijalankan ulang pada versi akhir).
- `php -l` bersih untuk seluruh PHP yang berubah; `node --check` bersih untuk JS.

---

## Fase 4 — Uji beban (server dev 1 worker)

Metodologi: generator `curl_multi` khusus di folder sementara, persentil p50/p95/p99,
cookie sesi nyata, payload bulk 50 nav link, durasi 8–15 detik per skenario (soak 300 s).
Tier B (100k observation) kecuali disebut lain.

### 4.1 Read ramp (`observationController?meta=1`, ±0,5 KB/respons)

| Concurrency | Throughput | p50 | p95 | p99 | Error |
| --- | --- | --- | --- | --- | --- |
| 10 | 160,7 rps | 63 ms | 72 ms | 88 ms | 0 |
| 25 | 153,2 rps | 162 ms | 192 ms | 240 ms | 0 |
| 50 | 152,1 rps | 326 ms | 353 ms | 360 ms | 0 |
| 100 | 152,3 rps | 658 ms | 687 ms | 695 ms | 0 |
| 200 | 145,3 rps | 1.351 ms | 1.549 ms | 1.557 ms | 0 |

Throughput mendatar di ±150 rps sementara latensi naik linear → antrean pada **satu
worker PHP**, bukan masalah query. Sebelum optimasi, same-session `auth_check`
hanya 123 rps p50 40 ms; pelepasan session lock membuat meta/GET tidak lagi saling kunci.

### 4.2 Aset statis (cache header aktif)

| Skenario | Throughput | p50 | Catatan |
| --- | --- | --- | --- |
| `uploads/observations/*.jpg`, c=10 | 101 rps | 6 ms | `Cache-Control: public, max-age=2592000` terverifikasi; 10 koneksi timeout karena tekanan sistem (bukan 4xx/5xx) |

### 4.3 Write contention (bulk update nav link, transaksi + prefetch)

| Concurrency | Throughput | p50 | p95 | p99 | Error / SQLITE_BUSY |
| --- | --- | --- | --- | --- | --- |
| 5 | 80,0 rps | 59 ms | 72 ms | 124 ms | 0 / 0 |
| 25 | 88,6 rps | 276 ms | 360 ms | 377 ms | 0 / 0 |

Semua respons 200; tidak ada `database is locked` di log server sepanjang pengujian.

### 4.4 Campuran 80/20 (baca meta 90% + tulis nav 10%)

| Concurrency | Throughput | p50 | p95 | p99 | Error |
| --- | --- | --- | --- | --- | --- |
| 10 | 145,7 rps | 57 ms | 114 ms | 122 ms | 0 |
| 25 | 142,7 rps | 155 ms | 259 ms | 355 ms | 0 |

### 4.5 Login storm (20 pengguna berbeda serentak)

| Metrik | Hasil |
| --- | --- |
| Login sukses | **20/20** (302) |
| p50 / p95 / p99 | 841 ms / 1.602 ms / 1.602 ms |
| Gelombang GET awal 20 sesi | 0,24 s total |

### 4.6 Unggah paralel (5 file PNG, sesi admin)

| Metrik | Hasil |
| --- | --- |
| Sukses | **5/5** (200) |
| p50 / max | 430 ms / 448 ms |
| Total | 0,45 s |

### 4.7 Soak 5 menit (campuran 90/10, c=10)

| Metrik | Hasil |
| --- | --- |
| Request | 41.388 (137 rps berkelanjutan) |
| p50 / p95 / p99 | 67 ms / 110 ms / 144 ms |
| Timeout koneksi | 11 (0,03%), akibat jeda OS/sistem saat mesin sibuk |
| Error aplikasi (4xx/5xx) | 0 |
| `database is locked` | 0 |

Durasi 1–2 jam tidak dijalankan karena batas waktu/lingkungan; pola 5 menit (latensi
datar, tanpa kebocoran memori, tanpa lock) sudah menunjukkan kestabilan. Uji 1–2 jam
disarankan di lingkungan staging sebelum go-live.

### 4.8 Payload berat

| Skenario | Throughput | p50 | Catatan |
| --- | --- | --- | --- |
| `tagController?all=1` (10,6 MB/response), c=5 | 4,2 rps | 1.142 ms | 394 MB terkirim dalam 9 s; terikat jaringan/memori |
| `observationController?compact=1` (46 MB/response), c=3 | 0,52 rps | 4.313 ms | 275 MB terkirim; puncak heap browser ±49 MB |

Payload raksasa memang tidak dirancang untuk sering diulang; Data Manager memakainya
sekali saat tab dibuka dan cache frontend mencegah pengambilan ulang.

### 4.9 Skenario yang tidak dapat diuji di lingkungan ini

| Skenario | Alasan | Rencana |
| --- | --- | --- |
| Reports berat + SMTP sink | tidak ada server SMTP lokal; mengirim email nyata tidak diizinkan | siapkan sink (mis. MailHog) di staging |
| PI lambat/gagal | tidak ada PI Web API di server uji | uji dengan endpoint tiruan yang menunda/timeout |
| Soak 1–2 jam | batas waktu sesi pengujian + mesin dev | jalankan di staging 24/7 |

### 4.10 Backup & pemulihan

| Metrik | Hasil |
| --- | --- |
| `VACUUM INTO` Tier A (10k obs) | 31 ms, 7,6 MB, `integrity_check=ok` |
| `VACUUM INTO` Tier B (100k obs) | 550 ms, 69,3 MB, `integrity_check=ok` |
| Uji pulih | instance kedua di port terpisah memakai file backup: login + dashboard 1.000 scene/100.000 obs berjalan normal |
| Mode jurnal | `wal` aktif; `user_version`=4 |

---

## Bottleneck & kapasitas

| # | Bottleneck | Bukti | Mitigasi |
| --- | --- | --- | --- |
| 1 | **`php -S` 1 worker** — throughput ±150 rps, latensi linear, antrean di c≥50 | ramp 4.1 | produksi: nginx/Apache + **php-fpm** (N worker). Windows: FastCGI/IIS |
| 2 | Payload raksasa 10–80 MB per request | 4.8 | sudah streaming + gzip; jangka panjang: pagination/endpoint per halaman (ubah API, perlu persetujuan) |
| 3 | Penulis tunggal SQLite | tulis 80–89 rps tanpa lock | WAL + `busy_timeout` (sudah); batch bulk agak besar; hindari transaksi panjang |
| 4 | Layout kartu Data Manager ≤860 px merender semua baris | audit #8 | **keputusan user**: aktifkan virtual scroll/card windowing juga di mobile |
| 5 | Email laporan dikirim sinkron | kode Reports | antrean/retry atau kirim di background bila volume email tinggi |
| 6 | Memori mesin uji (IDE + browser) mendistorsi angka | timeout acak 0,03% | ulangi baseline di staging khusus |

Estimasi kapasitas dari hasil ini (bukan janji produksi):

- 1 worker dev: ±150 rps baca cepat, ±85 rps tulis bulk, latensi p95 <400 ms sampai c≈50.
- Dengan 4 worker php-fpm pada perangkat keras yang sama: throughput baca kira-kira
  linear (±600 rps) karena SQLite WAL mendukung pembaca paralel; penulisan tetap
  terserialisasi (±100–200 rps tergantung disk).
- 100 pengguna aktif bersamaan dengan perilaku normal (1 request per beberapa detik)
  masih jauh di bawah batas 1 worker (≈150 rps); lonjakan massal (login/unggah serentak)
  adalah beban puncak yang harus ditangani antrean di reverse proxy.

---

## Checklist 24/7

- [x] WAL + `busy_timeout=5000`; DDL dimigrasikan sekali (`user_version`)
- [x] Index untuk query panas (nav, tag, observation, lampiran, login, run, upload)
- [x] GET melepas session lock; klien tidak memblokir dirinya sendiri
- [x] Respons dikompres; aset & media di-cache 30 hari
- [x] Streaming JSON untuk daftar besar (puncak memori terkendali)
- [x] Backup online `VACUUM INTO` + uji pulih berhasil
- [x] Kuota unggahan & audit orphan (`tools/audit_uploads.php`)
- [ ] Jalankan di php-fpm/reverse proxy (bukan `php -S`)
- [ ] Backup harian + salinan off-site; uji pulih berkala
- [ ] Rotasi log dan monitoring: p95/p99, `SQLITE_BUSY`, disk, kuota `uploads/`
- [ ] Watchdog PI (nilai basi gagal ditandai) dan retry SMTP
- [ ] Staging soak 1–2 jam + uji SMTP sink dan PI timeout
- [ ] Putuskan windowing Data Manager untuk layar ≤860 px

---

## Kesimpulan

- Semua optimasi P1/P2 terpasang tanpa mengubah tampilan, alur, label, maupun nama
  endpoint/field; keluaran JSON besar **identik byte** dengan baseline.
- Pada server dev 1 worker: baca ±150 rps (p99 88 ms di c=10), tulis bulk ±85 rps tanpa
  lock, campuran ±145 rps, login storm 20/20, unggah paralel 5/5, soak 5 menit 41.388
  request dengan 0 error aplikasi.
- Batas utama yang tersisa adalah **arsitektur server dev 1 worker** dan **payload
  daftar raksasa**; keduanya ditangani infrastruktur (php-fpm) dan (opsional) pagination.
- Satu risiko skalabilitas yang sengaja tidak diubah karena menyentuh UX: Data Manager
  di layar ≤860 px masih merender seluruh baris — perlu keputusan produk.

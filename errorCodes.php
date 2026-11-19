<?php
// ==========================================
// REGISTRI KODE GALAT ATLAS 3SIXTY
// Setiap respons JSON berstatus error mendapat field "code" berformat E-###.
// Kode dipakai juga di buku panduan (bagian "Kode galat") agar pengguna bisa
// menyebutkannya saat menghubungi admin.
//
//   E-0xx  klien / browser (jaringan, balasan rusak, render halaman)
//   E-1xx  sesi, masuk, dan hak akses
//   E-2xx  galat umum (metode, isi permintaan, database, data tidak ditemukan)
//   E-3xx  Scene (simpan, hapus, unggah panorama)
//   E-4xx  Tautan scene
//   E-5xx  Tag peralatan dan nilai PI
//   E-6xx  Temuan (observation) dan medianya
//   E-7xx  Laporan, dokumen, dan email
//   E-8xx  Prosedur (skenario, langkah, simulasi)
//   E-9xx  Pengguna, Pengaturan (email/PI), dan Log aktivitas
//
// Beberapa kode sengaja tidak lewat atlasErrorCode() karena bukan bagian dari
// envelope JSON; jangan dihapus dari panduan meski tidak ada di tabel berikut:
//   E-107, E-108  auth.php (pesan masuk, disimpan di sesi)
//   E-115         partials/loginAndRegisterPage.php (pemberitahuan sesi offline)
//   E-509..E-511  piController.php (galat per titik PI di dalam larik data)
//   E-001..E-007  js/atlas/bridge.js, utils.js, viewer.js (pesan sisi browser)
// ==========================================

// Pesan yang maknanya sama di semua modul.
const ATLAS_ERROR_COMMON = [
    'Silakan login terlebih dahulu.' => 'E-101',
    'Akses ditolak.' => 'E-102',
    'Akses ditolak. Akun Anda belum disetujui.' => 'E-103',
    'Akun Anda belum disetujui.' => 'E-103',
    'Akses ditolak. Silakan login dengan akun yang sudah disetujui.' => 'E-103',
    'Akses ditolak. Hanya admin dan contributor yang dapat menyimpan scene.' => 'E-102',
    'Akses ditolak. Hanya admin dan contributor yang dapat menghapus scene.' => 'E-102',
    'Akses ditolak. Hanya admin yang dapat mengelola akun.' => 'E-102',
    'Hanya admin yang dapat menyimpan skenario.' => 'E-102',
    'Hanya admin yang dapat menyimpan konfigurasi email.' => 'E-102',
    'Hanya admin yang dapat mengunggah dokumen.' => 'E-102',
    'Hanya admin yang dapat menguji koneksi PI.' => 'E-102',
    'Hanya admin yang dapat mengubah pengaturan PI.' => 'E-102',
    'Hanya admin yang dapat mengubah data Reports.' => 'E-102',
    'Hanya admin yang dapat menghapus.' => 'E-102',
    'Hanya admin yang dapat menghapus dokumen.' => 'E-102',
    'Hanya admin yang dapat melihat konfigurasi email.' => 'E-102',
    'Hanya admin yang dapat melihat daftar user.' => 'E-102',
    'Hanya admin yang dapat melihat log aktivitas.' => 'E-102',
    'Hanya admin dan contributor yang dapat menyiapkan lampiran laporan.' => 'E-102',
    'Hanya admin dan contributor yang dapat menulis log laporan.' => 'E-102',
    'Hanya admin dan contributor yang dapat mengubah observation.' => 'E-102',
    'Hanya admin dan contributor yang dapat mengirim email laporan.' => 'E-102',
    'Hanya admin/contributor yang dapat mengubah tag.' => 'E-102',
    'Hanya admin/contributor yang dapat menghapus tag.' => 'E-102',
    'Anda tidak punya akses ke modul procedures.' => 'E-102',
    'Anda tidak punya akses untuk membaca tag.' => 'E-102',
    'Sesi Anda berakhir karena akun ini login di perangkat lain.' => 'E-104',
    'Server dinyalakan ulang. Silakan masuk kembali.' => 'E-105',
    'Sesi formulir kedaluwarsa. Muat ulang halaman lalu coba lagi.' => 'E-106',
    'Metode request tidak didukung.' => 'E-201',
    'Aksi POST tidak dikenal.' => 'E-201',
    'Aksi PI tidak dikenal.' => 'E-201',
    'Action tidak dikenal.' => 'E-201',
    'Aksi tidak dikenal.' => 'E-201',
    'Aksi JSON tidak dikenal.' => 'E-201',
    'Parameter what tidak dikenal.' => 'E-201',
    'Body JSON tidak valid.' => 'E-202',
    'Terjadi kesalahan pada database.' => 'E-203',
    'Terjadi kesalahan pada server.' => 'E-203',
    'Koneksi database gagal. Hubungi administrator.' => 'E-204',
    'Data tidak ditemukan (mungkin sudah dihapus).' => 'E-205',
    'Gagal menyusun statistik.' => 'E-207',
    'Penyimpanan upload penuh. Hapus media lama atau hubungi administrator.' => 'E-208',
];

// Pesan khusus per modul; dipakai lebih dulu daripada peta umum.
const ATLAS_ERROR_BY_MODULE = [
    'scene' => [
        'Nilai $key harus berupa angka.' => 'E-301',
        'Format tanggal capture tidak valid.' => 'E-301',
        'Scene ID wajib diisi.' => 'E-301',
        'Latitude harus berada di antara -90 dan 90.' => 'E-301',
        'Longitude harus berada di antara -180 dan 180.' => 'E-301',
        'Default pitch harus berada di antara -90 dan 90.' => 'E-301',
        'HFOV harus berada di antara 1 dan 360 derajat.' => 'E-301',
        'Offset utara harus berada di antara 0 dan 359 derajat.' => 'E-301',
        'ID Scene tidak valid.' => 'E-301',
        'Scene tidak ditemukan.' => 'E-302',
        'ID scene "$sceneId" sudah dipakai scene lain.' => 'E-303',
        'Unggah panorama gagal (kode ' => 'E-304',
        'Format file tidak valid. Hanya diizinkan JPG, JPEG, dan PNG.' => 'E-304',
        'Ukuran file panorama maksimal 50 MB.' => 'E-304',
        'File bukan gambar JPG/PNG yang valid.' => 'E-304',
        'Tipe konten file tidak sesuai (harus JPG/PNG).' => 'E-304',
        'Gagal memindahkan file yang diupload.' => 'E-304',
        'File panorama wajib diupload dan tidak boleh error.' => 'E-305',
        'Scene gagal diperbarui.' => 'E-306',
        'Gagal memuat daftar scene.' => 'E-307',
        'Penyimpanan upload penuh. Hapus panorama lama atau hubungi administrator.' => 'E-208',
    ],
    'tautan' => [
        'Scene ID tidak valid.' => 'E-401',
        'Scene asal dan Scene tujuan wajib diisi.' => 'E-401',
        'Pitch harus -90..90 dan yaw harus berupa angka.' => 'E-401',
        'Simbol arah tidak valid.' => 'E-401',
        'ID Nav link tidak valid.' => 'E-401',
        'Scene asal tidak ditemukan (mungkin sudah dihapus).' => 'E-402',
        'Scene tujuan tidak ditemukan (mungkin sudah dihapus).' => 'E-402',
        'Scene tujuan tidak boleh sama dengan scene saat ini.' => 'E-403',
        'Tidak ada perubahan untuk disimpan.' => 'E-404',
        'Nav link tidak ditemukan atau tidak ada perubahan yang disimpan.' => 'E-405',
        'Nav link tidak ditemukan (mungkin sudah dihapus sebelumnya).' => 'E-405',
    ],
    'tag' => [
        'Scene ID tidak valid.' => 'E-502',
        'Scene tidak valid.' => 'E-502',
        'Scene tidak ditemukan (mungkin sudah dihapus).' => 'E-502',
        'Label tag wajib diisi.' => 'E-501',
        'Pitch harus -90..90 dan yaw harus berupa angka.' => 'E-501',
        'Batas stale PI harus 1..10080 menit atau dikosongkan.' => 'E-501',
        'Posisi pitch/yaw belum ditentukan. Atur posisi tag dari viewer terlebih dahulu.' => 'E-501',
        'Link dan datasheet harus berupa alamat http:// atau https://.' => 'E-501',
        'Tidak ada file datasheet yang diunggah.' => 'E-503',
        'Ukuran datasheet maksimal 20 MB.' => 'E-503',
        'Datasheet harus berupa file PDF.' => 'E-503',
        'File bukan PDF yang valid.' => 'E-503',
        'Tipe konten file tidak sesuai (harus PDF).' => 'E-503',
        'Gagal membuat folder datasheet.' => 'E-504',
        'Gagal menyimpan datasheet.' => 'E-504',
        'Penyimpanan upload penuh. Hapus media lama atau hubungi administrator.' => 'E-508',
        'Tidak ada perubahan untuk disimpan.' => 'E-505',
        'Tag tidak ditemukan (mungkin sudah dihapus).' => 'E-506',
        'Tag tidak ditemukan (mungkin sudah dihapus sebelumnya).' => 'E-506',
        'ID tag tidak valid.' => 'E-507',
    ],
    'temuan' => [
        'Judul wajib diisi.' => 'E-601',
        'Judul maksimal 200 karakter.' => 'E-601',
        'Deskripsi maksimal 5000 karakter.' => 'E-601',
        'PIC maksimal 100 karakter.' => 'E-601',
        'Format due date tidak valid.' => 'E-601',
        'Posisi marker (pitch/yaw) wajib ditentukan dari viewer.' => 'E-602',
        'Pitch harus berada di antara -90 dan 90.' => 'E-602',
        'Posisi pitch/yaw harus berupa angka.' => 'E-602',
        'Status tidak valid.' => 'E-603',
        'Status observation tidak valid.' => 'E-603',
        'Tipe observation tidak dikenal.' => 'E-603',
        'Scene tidak ditemukan.' => 'E-604',
        'Ukuran foto maksimal 8 MB.' => 'E-605',
        'Format foto harus JPG, PNG, atau WEBP.' => 'E-605',
        'Tipe konten foto tidak sesuai dengan ekstensinya.' => 'E-605',
        'Format tidak didukung. Foto: JPG/PNG/WEBP. Video: MP4/WEBM/MOV.' => 'E-605',
        'Ukuran video maksimal 25 MB.' => 'E-605',
        'File bukan video yang valid.' => 'E-605',
        'Tidak ada file yang diunggah.' => 'E-605',
        'Gagal membuat folder upload media.' => 'E-606',
        'Gagal menyimpan media yang diunggah.' => 'E-606',
        'Observation tidak ditemukan.' => 'E-607',
        'Observation yang akan diedit tidak ditemukan.' => 'E-607',
        'Tidak ada perubahan untuk disimpan.' => 'E-608',
        'Penyimpanan upload penuh. Hapus media lama atau hubungi administrator.' => 'E-609',
        'Aksi tidak dikenal.' => 'E-610',
    ],
    'laporan' => [
        'Cakupan scene wajib dinyatakan.' => 'E-701',
        'Id scene tidak valid.' => 'E-701',
        'Pilih scene atau nyatakan cakupan semua scene secara eksplisit.' => 'E-701',
        'Konfirmasi diperlukan untuk memperluas cakupan ke semua scene.' => 'E-701',
        'Id tidak valid.' => 'E-703',
        'Payload tanpa id.' => 'E-703',
        'Dokumen tidak ditemukan.' => 'E-704',
        'Tautan unduh tidak valid atau sudah kedaluwarsa.' => 'E-705',
        'Tidak ada penerima email.' => 'E-706',
        'Maksimal 50 penerima per email.' => 'E-706',
        'Alamat "From" belum dikonfigurasi — buka Email Setup (admin).' => 'E-707',
        'Alamat "From" tidak valid.' => 'E-707',
        'Lampiran tidak valid. Email tidak dikirim.' => 'E-708',
        'Lampiran PDF tidak ditemukan atau tidak valid. Email tidak dikirim.' => 'E-708',
        'Lampiran email harus berkas PDF.' => 'E-708',
        'Port SMTP harus berada di antara 1 dan 65535.' => 'E-710',
        'Public base URL tidak valid (harus URL lengkap).' => 'E-710',
        'Ukuran file maksimal 20 MB.' => 'E-711',
        'Isi file tidak sesuai dengan ekstensinya.' => 'E-711',
        'Gagal menyimpan file.' => 'E-712',
        'Aksi log tidak valid. Status email dicatat oleh server.' => 'E-713',
        'Parameter what tidak dikenal.' => 'E-713',
    ],
    'prosedur' => [
        'Skenario tidak ditemukan.' => 'E-801',
        'Skenario belum memiliki langkah.' => 'E-801',
        'Data tidak ditemukan (mungkin sudah dihapus).' => 'E-801',
        'Anda tidak terdaftar pada skenario ini.' => 'E-802',
        'Hasil simulasi ini bukan milik akun ini.' => 'E-802',
        'Run tidak ditemukan. Mulai simulasi melalui server terlebih dahulu.' => 'E-803',
        'ID run wajib diisi.' => 'E-803',
        'Nilai penilaian harus 0 sampai 100.' => 'E-804',
        'Batas waktu harus positif.' => 'E-804',
        'Checkpoint harus lebih kecil dari batas waktu.' => 'E-804',
        'Daftar langkah tidak valid.' => 'E-804',
        'ID langkah harus unik.' => 'E-804',
        'Setiap langkah perlu pilihan tindakan dengan tepat satu jawaban benar.' => 'E-804',
        'Label tindakan wajib diisi.' => 'E-804',
        'Jeda harus 0 sampai 600 detik.' => 'E-804',
        'Daftarkan peserta menggunakan ID akun, bukan username.' => 'E-805',
        'Daftar ID peserta tidak valid.' => 'E-805',
        'ID peserta tidak valid.' => 'E-805',
        'Cakupan peserta tidak valid.' => 'E-805',
        'Konfirmasi diperlukan untuk membuka skenario kepada semua pengguna.' => 'E-805',
        'Run historis tanpa snapshot tidak dapat diubah.' => 'E-806',
        'Pilihan tindakan tidak valid.' => 'E-807',
        'ID tindakan sudah digunakan untuk pilihan lain.' => 'E-807',
        'Tunggu jeda langkah sebelumnya selesai.' => 'E-808',
        'Langkah ini sudah selesai.' => 'E-808',
        'Modul Prosedur memerlukan migrasi database oleh admin sebelum digunakan.' => 'E-809',
        'Data skenario tidak dikirim.' => 'E-810',
        'ID dan judul skenario wajib diisi.' => 'E-810',
        'ID tidak valid.' => 'E-810',
        'Parameter what tidak dikenal.' => 'E-811',
        'Action tidak dikenal.' => 'E-811',
    ],
    'pengguna' => [
        'Username dan password wajib diisi.' => 'E-901',
        'Data tidak valid.' => 'E-901',
        'ID atau password baru tidak valid.' => 'E-901',
        'ID user tidak valid.' => 'E-901',
        'Role tidak valid.' => 'E-903',
        'Role atau status tidak valid.' => 'E-903',
        'Username sudah digunakan.' => 'E-902',
        'Username sudah digunakan oleh akun lain.' => 'E-902',
        'Anda tidak dapat mengubah role atau status akun sendiri.' => 'E-904',
        'Anda tidak dapat menghapus akun Anda sendiri.' => 'E-904',
        'Tidak dapat menurunkan atau menghapus admin aktif terakhir.' => 'E-905',
        'Akun tidak ditemukan.' => 'E-906',
        'Daftar akun tidak bisa dimuat. Coba lagi.' => 'E-907',
        'Password minimal 8 karakter.' => 'E-901',
        'Password tidak boleh sama dengan username.' => 'E-901',
        'Password terlalu mudah ditebak, gunakan kombinasi karakter yang lebih beragam.' => 'E-901',
        'Kategori log tidak valid.' => 'E-912',
        'Tingkat log tidak valid.' => 'E-912',
        'Format tanggal log tidak valid (YYYY-MM-DD).' => 'E-912',
        'Rentang tanggal log tidak valid.' => 'E-912',
        'Aksi tidak dikenali.' => 'E-201',
    ],
    'akun' => [
        'Kata sandi sekarang wajib diisi.' => 'E-913',
        'Kata sandi sekarang salah.' => 'E-913',
        'Kata sandi baru dan konfirmasi tidak sama.' => 'E-914',
        'Username wajib diisi.' => 'E-915',
        'Username maksimal 50 karakter dan tidak boleh mengandung karakter < > " \' &.' => 'E-915',
        'Username sudah digunakan oleh akun lain.' => 'E-902',
        'Tidak ada foto profil yang diunggah.' => 'E-916',
        'Ukuran foto profil maksimal 2 MB.' => 'E-916',
        'Format foto profil harus JPG, PNG, atau WEBP.' => 'E-916',
        'Isi foto profil tidak sesuai dengan formatnya.' => 'E-916',
        'Gagal membuat folder foto profil.' => 'E-917',
        'Gagal menyimpan foto profil.' => 'E-917',
        'ID permintaan tidak valid.' => 'E-918',
        'Permintaan reset tidak ditemukan (mungkin sudah ditangani).' => 'E-918',
        'Akun tidak ditemukan.' => 'E-906',
    ],
    'pengaturan' => [
        'Base URL tidak valid (harus URL lengkap dengan http:// atau https://, mis. https://server/piwebapi).' => 'E-908',
        'Base URL PI tidak boleh memuat nama pengguna atau kata sandi.' => 'E-908',
        'Password PI dikelola lewat environment ATLAS_PI_PASSWORD dan tidak dapat diubah dari sini.' => 'E-908',
        'Batas stale default harus 1..10080 menit.' => 'E-908',
        'Gagal terhubung ke PI Web API: batas waktu permintaan terlampaui.' => 'E-909',
        'Field paths harus berupa array.' => 'E-910',
        'Maksimal 100 tag per permintaan batch.' => 'E-910',
        'Aksi PI tidak dikenal.' => 'E-911',
    ],
];

// Awalan pesan dinamis (pesan dibangun dengan variabel).
const ATLAS_ERROR_PREFIX_BY_MODULE = [
    'scene' => [
        'Nilai ' => 'E-301',
        'ID scene "' => 'E-303',
        'Unggah panorama gagal' => 'E-304',
    ],
    'temuan' => [
        'Gagal mengunggah media' => 'E-606',
        'Maksimal ' => 'E-605',
        'Media tidak valid: ' => 'E-605',
    ],
    'laporan' => [
        'Alamat email tidak valid:' => 'E-706',
        'Email gagal dikirim:' => 'E-709',
        'File tidak diterima (kode error' => 'E-711',
        'Ekstensi tidak diizinkan:' => 'E-711',
    ],
    'pengguna' => [
        'Username ' => 'E-901',
        'Password ' => 'E-901',
    ],
    'akun' => [
        // Kebijakan kata sandi (pv_passwordPolicyError) memakai awalan "Password ".
        'Password ' => 'E-901',
    ],
];

// Akhiran pesan dinamis; mis. "<label> tidak ditemukan (mungkin sudah dihapus)."
const ATLAS_ERROR_SUFFIX = [
    ' tidak ditemukan (mungkin sudah dihapus).' => 'E-205',
];

function atlasErrorModule(string $script = ''): string
{
    $file = basename($script !== '' ? $script : (string) ($_SERVER['SCRIPT_FILENAME'] ?? ''));
    $map = [
        'configFormController.php' => 'scene',
        'deleteScene.php' => 'scene',
        'getScenes.php' => 'scene',
        'navLinkController.php' => 'tautan',
        'tagController.php' => 'tag',
        'observationController.php' => 'temuan',
        'reportController.php' => 'laporan',
        'proceduresController.php' => 'prosedur',
        'getAccounts.php' => 'pengguna',
        'userManagement.php' => 'pengguna',
        'activityLogController.php' => 'pengguna',
        'piController.php' => 'pengaturan',
        'accountController.php' => 'akun',
        'passwordResetController.php' => 'akun',
    ];
    return $map[$file] ?? 'umum';
}

function atlasErrorFallback(string $module): string
{
    $map = [
        'scene' => 'E-399',
        'tautan' => 'E-499',
        'tag' => 'E-599',
        'temuan' => 'E-699',
        'laporan' => 'E-799',
        'prosedur' => 'E-899',
        'pengguna' => 'E-999',
        'pengaturan' => 'E-998',
        'akun' => 'E-919',
    ];
    return $map[$module] ?? 'E-299';
}

function atlasErrorCode(string $message, string $script = ''): string
{
    $text = trim($message);
    $module = atlasErrorModule($script);

    if (isset(ATLAS_ERROR_BY_MODULE[$module][$text])) {
        return ATLAS_ERROR_BY_MODULE[$module][$text];
    }
    if (isset(ATLAS_ERROR_COMMON[$text])) {
        return ATLAS_ERROR_COMMON[$text];
    }
    foreach (ATLAS_ERROR_PREFIX_BY_MODULE[$module] ?? [] as $prefix => $code) {
        if ($prefix !== '' && strpos($text, $prefix) === 0) {
            return $code;
        }
    }
    foreach (ATLAS_ERROR_SUFFIX as $suffix => $code) {
        if ($suffix !== '' && substr($text, -strlen($suffix)) === $suffix) {
            return $code;
        }
    }
    return atlasErrorFallback($module);
}

// Menyisipkan "code" pada payload error tanpa mengubah kunci lain.
function atlasWithErrorCode(array $payload, string $script = ''): array
{
    if (($payload['status'] ?? '') !== 'error' || isset($payload['code'])) {
        return $payload;
    }
    $payload['code'] = atlasErrorCode((string) ($payload['message'] ?? ''), $script);
    return $payload;
}

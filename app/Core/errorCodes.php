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
//   E-115         views/partials/loginAndRegisterPage.php (pemberitahuan sesi offline)
//   E-509..E-511  piController.php (galat per titik PI di dalam larik data)
//   E-001..E-007  js/atlas/bridge.js, utils.js, viewer.js (pesan sisi browser)
// ==========================================

// Pesan yang maknanya sama di semua modul.
const ATLAS_ERROR_COMMON = [
    'Please sign in first.' => 'E-101',
    'Access denied.' => 'E-102',
    'Access denied. Your account has not been approved yet.' => 'E-103',
    'Your account has not been approved yet.' => 'E-103',
    'Access denied. Please sign in with an approved account.' => 'E-103',
    'Access denied. Only admins and contributors can save scenes.' => 'E-102',
    'Access denied. Only admins and contributors can delete scenes.' => 'E-102',
    'Access denied. Only admins can manage accounts.' => 'E-102',
    'Only admins can save scenarios.' => 'E-102',
    'Only admins can save the email configuration.' => 'E-102',
    'Only admins can upload documents.' => 'E-102',
    'Only admins can test the PI connection.' => 'E-102',
    'Only admins can change PI settings.' => 'E-102',
    'Only admins can change Reports data.' => 'E-102',
    'Only admins can delete.' => 'E-102',
    'Only admins can delete documents.' => 'E-102',
    'Only admins can view the email configuration.' => 'E-102',
    'Only admins can view the user list.' => 'E-102',
    'Only admins can view the activity log.' => 'E-102',
    'Only admins can manage the activity log.' => 'E-102',
    'Only admins and contributors can prepare report attachments.' => 'E-102',
    'Only admins and contributors can write report logs.' => 'E-102',
    'Only admins and contributors can change observations.' => 'E-102',
    'Only admins and contributors can send report emails.' => 'E-102',
    'Only admins/contributors can change tags.' => 'E-102',
    'Only admins/contributors can delete tags.' => 'E-102',
    'You do not have access to the procedures module.' => 'E-102',
    'You do not have access to read tags.' => 'E-102',
    'Your session ended because this account signed in on another device.' => 'E-104',
    'The server was restarted. Please sign in again.' => 'E-105',
    'Form session expired. Reload the page and try again.' => 'E-106',
    'Request method not supported.' => 'E-201',
    'Unknown POST action.' => 'E-201',
    'Unknown PI action.' => 'E-201',
    'Unknown action.' => 'E-201',
    'Unknown action.' => 'E-201',
    'Unknown JSON action.' => 'E-201',
    'Unknown "what" parameter.' => 'E-201',
    'Invalid JSON body.' => 'E-202',
    'A database error occurred.' => 'E-203',
    'A server error occurred.' => 'E-203',
    'Database connection failed. Contact the administrator.' => 'E-204',
    'Data not found (it may have been deleted).' => 'E-205',
    'Could not compile statistics.' => 'E-207',
    'Upload storage is full. Delete old media or contact the administrator.' => 'E-208',
];

// Pesan khusus per modul; dipakai lebih dulu daripada peta umum.
const ATLAS_ERROR_BY_MODULE = [
    'scene' => [
        'Value $key must be a number.' => 'E-301',
        'Invalid capture date format.' => 'E-301',
        'Scene ID is required.' => 'E-301',
        'Latitude must be between -90 and 90.' => 'E-301',
        'Longitude must be between -180 and 180.' => 'E-301',
        'Default pitch must be between -90 and 90.' => 'E-301',
        'HFOV must be between 1 and 360 degrees.' => 'E-301',
        'North offset must be between 0 and 359 degrees.' => 'E-301',
        'Invalid scene ID.' => 'E-301',
        'Scene not found.' => 'E-302',
        'Scene ID "$sceneId" is already used by another scene.' => 'E-303',
        'Panorama upload failed (code ' => 'E-304',
        'Invalid file format. Only JPG, JPEG, and PNG are allowed.' => 'E-304',
        'Panorama files can be at most 50 MB.' => 'E-304',
        'The file is not a valid JPG/PNG image.' => 'E-304',
        'File content type does not match (must be JPG/PNG).' => 'E-304',
        'Could not move the uploaded file.' => 'E-304',
        'A panorama file is required and must upload without errors.' => 'E-305',
        'Scene could not be updated.' => 'E-306',
        'Could not load the scene list.' => 'E-307',
        'Upload storage is full. Delete old panoramas or contact the administrator.' => 'E-208',
    ],
    'tautan' => [
        'Invalid scene ID.' => 'E-401',
        'Source scene and target scene are required.' => 'E-401',
        'Pitch must be -90..90 and yaw must be a number.' => 'E-401',
        'Invalid direction symbol.' => 'E-401',
        'Invalid nav link ID.' => 'E-401',
        'Source scene not found (it may have been deleted).' => 'E-402',
        'Target scene not found (it may have been deleted).' => 'E-402',
        'The target scene cannot be the current scene.' => 'E-403',
        'No changes to save.' => 'E-404',
        'Nav link not found or no changes were saved.' => 'E-405',
        'Nav link not found (it may have already been deleted).' => 'E-405',
    ],
    'tag' => [
        'Invalid scene ID.' => 'E-502',
        'Invalid scene.' => 'E-502',
        'Scene not found (it may have been deleted).' => 'E-502',
        'Tag label is required.' => 'E-501',
        'Pitch must be -90..90 and yaw must be a number.' => 'E-501',
        'PI stale limit must be 1..10080 minutes or left empty.' => 'E-501',
        'Pitch/yaw position not set. Set the tag position from the viewer first.' => 'E-501',
        'Link and datasheet must be http:// or https:// addresses.' => 'E-501',
        'No datasheet file was uploaded.' => 'E-503',
        'Datasheets can be at most 20 MB.' => 'E-503',
        'The datasheet must be a PDF file.' => 'E-503',
        'The file is not a valid PDF.' => 'E-503',
        'File content type does not match (must be PDF).' => 'E-503',
        'Could not create the datasheet folder.' => 'E-504',
        'Could not save the datasheet.' => 'E-504',
        'Upload storage is full. Delete old media or contact the administrator.' => 'E-508',
        'No changes to save.' => 'E-505',
        'Tag not found (it may have been deleted).' => 'E-506',
        'Tag not found (it may have already been deleted).' => 'E-506',
        'Invalid tag ID.' => 'E-507',
    ],
    'temuan' => [
        'Title is required.' => 'E-601',
        'Title can be at most 200 characters.' => 'E-601',
        'Description can be at most 5000 characters.' => 'E-601',
        'PIC can be at most 100 characters.' => 'E-601',
        'Invalid due date format.' => 'E-601',
    'Invalid found date format.' => 'E-601',
    'The found date cannot be in the future.' => 'E-601',
    'The found date cannot be before 2000.' => 'E-601',
        'The marker position (pitch/yaw) must be set from the viewer.' => 'E-602',
        'Pitch must be between -90 and 90.' => 'E-602',
        'Pitch/yaw position must be numbers.' => 'E-602',
        'Invalid status.' => 'E-603',
        'Invalid observation status.' => 'E-603',
        'Unknown observation type.' => 'E-603',
        'Scene not found.' => 'E-604',
        'Photos can be at most 8 MB.' => 'E-605',
        'Photos must be JPG, PNG, or WEBP.' => 'E-605',
        'Photo content type does not match its extension.' => 'E-605',
        'Unsupported format. Photos: JPG/PNG/WEBP. Videos: MP4/WEBM/MOV.' => 'E-605',
        'Videos can be at most 25 MB.' => 'E-605',
        'The file is not a valid video.' => 'E-605',
        'No file was uploaded.' => 'E-605',
        'Could not create the media upload folder.' => 'E-606',
        'Could not save the uploaded media.' => 'E-606',
        'Observation not found.' => 'E-607',
        'The observation to edit was not found.' => 'E-607',
        'No changes to save.' => 'E-608',
        'Upload storage is full. Delete old media or contact the administrator.' => 'E-609',
        'Unknown action.' => 'E-610',
    ],
    'laporan' => [
        'Scene scope must be stated.' => 'E-701',
        'Invalid scene ID.' => 'E-701',
        'Choose scenes or explicitly select all scenes.' => 'E-701',
        'Confirmation is required to extend the scope to all scenes.' => 'E-701',
        'Invalid ID.' => 'E-703',
        'Payload has no id.' => 'E-703',
        'Document not found.' => 'E-704',
        'The download link is invalid or has expired.' => 'E-705',
        'No email recipients.' => 'E-706',
        'At most 50 recipients per email.' => 'E-706',
        'The "From" address is not configured — open Email Setup (admin).' => 'E-707',
        'Invalid "From" address.' => 'E-707',
        'Invalid attachment. Email not sent.' => 'E-708',
        'PDF attachment not found or invalid. Email not sent.' => 'E-708',
        'Email attachments must be PDF files.' => 'E-708',
        'SMTP port must be between 1 and 65535.' => 'E-710',
        'Invalid public base URL (must be a full URL).' => 'E-710',
        'Files can be at most 20 MB.' => 'E-711',
        'File content does not match its extension.' => 'E-711',
        'Could not save the file.' => 'E-712',
        'Invalid log action. Email status is recorded by the server.' => 'E-713',
        'Unknown "what" parameter.' => 'E-713',
    ],
    'prosedur' => [
        'Scenario not found.' => 'E-801',
        'The scenario has no steps yet.' => 'E-801',
        'Data not found (it may have been deleted).' => 'E-801',
        'You are not enrolled in this scenario.' => 'E-802',
        'This simulation result does not belong to this account.' => 'E-802',
        'Run not found. Start the simulation through the server first.' => 'E-803',
        'Run ID is required.' => 'E-803',
        'Scoring values must be 0 to 100.' => 'E-804',
        'The time limit must be positive.' => 'E-804',
        'The checkpoint must be less than the time limit.' => 'E-804',
        'Invalid step list.' => 'E-804',
        'Step IDs must be unique.' => 'E-804',
        'Each step needs action choices with exactly one correct answer.' => 'E-804',
        'Action label is required.' => 'E-804',
        'The delay must be 0 to 600 seconds.' => 'E-804',
        'Enroll participants by account ID, not username.' => 'E-805',
        'Invalid participant ID list.' => 'E-805',
        'Invalid participant ID.' => 'E-805',
        'Invalid participant scope.' => 'E-805',
        'Confirmation is required to open the scenario to all users.' => 'E-805',
        'Historical runs without a snapshot cannot be changed.' => 'E-806',
        'Invalid action choice.' => 'E-807',
        'The action ID is already used by another choice.' => 'E-807',
        'Wait for the previous step delay to finish.' => 'E-808',
        'This step is already complete.' => 'E-808',
        'The Procedures module needs a database migration by an admin before use.' => 'E-809',
        'Scenario data was not sent.' => 'E-810',
        'Scenario ID and title are required.' => 'E-810',
        'Invalid ID.' => 'E-810',
        'Unknown "what" parameter.' => 'E-811',
        'Unknown action.' => 'E-811',
    ],
    'pengguna' => [
        'Username and password are required.' => 'E-901',
        'Invalid data.' => 'E-901',
        'Invalid ID or new password.' => 'E-901',
        'Invalid user ID.' => 'E-901',
        'Invalid role.' => 'E-903',
        'Invalid role or status.' => 'E-903',
        'Username is already taken.' => 'E-902',
        'Username is already used by another account.' => 'E-902',
        'You cannot change the role or status of your own account.' => 'E-904',
        'You cannot delete your own account.' => 'E-904',
        'Cannot demote or delete the last active admin.' => 'E-905',
        'Admin accounts can only have their role changed or be deleted.' => 'E-904',
        'Account not found.' => 'E-906',
        'The account list could not be loaded. Try again.' => 'E-907',
        'Password must be at least 8 characters.' => 'E-901',
        'Password cannot be the same as the username.' => 'E-901',
        'Password is too easy to guess; use a more varied mix of characters.' => 'E-901',
        'Invalid log category.' => 'E-912',
        'Invalid log level.' => 'E-912',
        'Invalid log date format (YYYY-MM-DD).' => 'E-912',
        'Invalid log date range.' => 'E-912',
        'Unknown action.' => 'E-201',
    ],
    'akun' => [
        'Current password is required.' => 'E-913',
        'Current password is incorrect.' => 'E-913',
        'New password and confirmation do not match.' => 'E-914',
        'Username is required.' => 'E-915',
        'Username can be at most 50 characters and cannot contain < > " \' &.' => 'E-915',
        'Username is already used by another account.' => 'E-902',
        'No profile photo was uploaded.' => 'E-916',
        'Profile photos can be at most 2 MB.' => 'E-916',
        'Profile photos must be JPG, PNG, or WEBP.' => 'E-916',
        'Profile photo content does not match its format.' => 'E-916',
        'Could not create the profile photo folder.' => 'E-917',
        'Could not save the profile photo.' => 'E-917',
        'Invalid request ID.' => 'E-918',
        'Reset request not found (it may have been handled already).' => 'E-918',
        'Admin accounts can only have their role changed or be deleted.' => 'E-904',
        'Account not found.' => 'E-906',
    ],
    'pengaturan' => [
        'Invalid base URL (must be a full URL with http:// or https://, e.g. https://server/piwebapi).' => 'E-908',
        'The PI base URL cannot contain a username or password.' => 'E-908',
        'The PI password is managed through the ATLAS_PI_PASSWORD environment variable and cannot be changed here.' => 'E-908',
        'The default stale limit must be 1..10080 minutes.' => 'E-908',
        'Could not connect to PI Web API: the request timed out.' => 'E-909',
        'Field paths must be an array.' => 'E-910',
        'At most 100 tags per batch request.' => 'E-910',
        'Unknown PI action.' => 'E-911',
    ],
];

// Awalan pesan dinamis (pesan dibangun dengan variabel).
const ATLAS_ERROR_PREFIX_BY_MODULE = [
    'scene' => [
        'Value ' => 'E-301',
        'Scene ID "' => 'E-303',
        'Panorama upload failed' => 'E-304',
    ],
    'temuan' => [
        'Could not upload media' => 'E-606',
        'At most ' => 'E-605',
        'Invalid media: ' => 'E-605',
    ],
    'laporan' => [
        'Invalid email address:' => 'E-706',
        'Email could not be sent:' => 'E-709',
        'File not accepted (error code' => 'E-711',
        'Extension not allowed:' => 'E-711',
    ],
    'pengguna' => [
        'Username ' => 'E-901',
        'Password ' => 'E-901',
    ],
    'akun' => [
        // Kebijakan kata sandi (pv_passwordPolicyError) memakai awalan "Password ".
        'Password ' => 'E-901',
    ],
    'pengaturan' => [
        // Pembatasan permintaan PI (piController.php): pesan memuat jumlah detik, jadi dicocokkan lewat awalan.
        'Too many PI requests.' => 'E-512',
    ],
];

// Akhiran pesan dinamis; mis. "<label> not found (it may have been deleted)."
const ATLAS_ERROR_SUFFIX = [
    ' not found (it may have been deleted).' => 'E-205',
];

function atlasErrorModule(string $script = ''): string
{
    $file = basename($script !== '' ? $script : (defined('ATLAS_ROUTE_SCRIPT') ? ATLAS_ROUTE_SCRIPT : (string) ($_SERVER['SCRIPT_FILENAME'] ?? '')));
    $map = [
        'ConfigFormController.php' => 'scene',
        'DeleteSceneController.php' => 'scene',
        'GetScenesController.php' => 'scene',
        'NavLinkController.php' => 'tautan',
        'TagController.php' => 'tag',
        'ObservationController.php' => 'temuan',
        'ReportController.php' => 'laporan',
        'ProceduresController.php' => 'prosedur',
        'GetAccountsController.php' => 'pengguna',
        'UserManagementController.php' => 'pengguna',
        'ActivityLogController.php' => 'pengguna',
        'PiController.php' => 'pengaturan',
        'AccountController.php' => 'akun',
        'PasswordResetController.php' => 'akun',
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

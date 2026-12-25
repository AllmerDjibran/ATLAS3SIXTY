<?php
// Konfigurasi koneksi MySQL bawaan (gaya template conn.php).
// Nilai di sini dapat ditimpa variabel lingkungan ATLAS_DB_* (lihat .env.example).
// Alat outside of program/tools/detect_mysql_port.php --save menulis ulang 'db_port' di sini.
return [
    'db_host' => '127.0.0.1',
    'db_port' => '3306',
    'db_user' => 'root',
    'db_pass' => '',
    'db_name' => 'atlas_3sixty',
];

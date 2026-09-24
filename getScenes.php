<?php
require_once __DIR__ . '/databaseConnection.php';
$pdo = getDBConnection();

try {
    $stmt =$pdo->query("SELECT * FROM scenes ORDER BY id DESC");
    $scenes =$stmt->fetchAll(PDO::FETCH_ASSOC);

    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'status' => 'success',
        'data' => $scenes
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]);
}
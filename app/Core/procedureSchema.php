<?php
function psMigrateSchema(PDO $pdo): void {
    $columns = [
        'procedures' => [
            'created_by_id' => 'INTEGER',
            'enrolled_ids' => 'MEDIUMTEXT',
            'enrollment_scope' => 'VARCHAR(32)',
        ],
        'procedure_runs' => [
            'user_id' => 'INTEGER',
            'scenario_snapshot' => 'MEDIUMTEXT',
            'run_state' => "VARCHAR(16) NOT NULL DEFAULT 'legacy'",
            'wait_until' => 'DOUBLE',
            'action_log' => 'MEDIUMTEXT',
        ],
    ];
    foreach ($columns as $table => $additions) {
        $existing = array_column($pdo->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_ASSOC), 'Field');
        foreach ($additions as $name => $type) {
            if (!in_array($name, $existing, true)) $pdo->exec("ALTER TABLE $table ADD COLUMN $name $type");
        }
    }
    if (!$pdo->query("SHOW INDEX FROM procedure_runs WHERE Key_name = 'idx_proc_runs_user_id'")->fetch()) {
        $pdo->exec('CREATE INDEX idx_proc_runs_user_id ON procedure_runs(user_id, run_state)');
    }
}

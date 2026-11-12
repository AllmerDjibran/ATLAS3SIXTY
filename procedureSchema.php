<?php
function psMigrateSchema(PDO $pdo): void {
    $columns = [
        'procedures' => [
            'created_by_id' => 'INTEGER',
            'enrolled_ids' => 'TEXT',
            'enrollment_scope' => 'TEXT',
        ],
        'procedure_runs' => [
            'user_id' => 'INTEGER',
            'scenario_snapshot' => 'TEXT',
            'run_state' => "TEXT NOT NULL DEFAULT 'legacy'",
            'wait_until' => 'REAL',
            'action_log' => 'TEXT',
        ],
    ];
    foreach ($columns as $table => $additions) {
        $existing = array_column($pdo->query("PRAGMA table_info($table)")->fetchAll(PDO::FETCH_ASSOC), 'name');
        foreach ($additions as $name => $type) {
            if (!in_array($name, $existing, true)) $pdo->exec("ALTER TABLE $table ADD COLUMN $name $type");
        }
    }
    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_proc_runs_user_id ON procedure_runs(user_id, run_state)');
}

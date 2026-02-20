const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const config = require('../config');

const dbDir = path.dirname(config.databasePath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(config.databasePath);

db.exec(`
  CREATE TABLE IF NOT EXISTS load_tests (
    id TEXT PRIMARY KEY,
    target_url TEXT NOT NULL,
    http_method TEXT NOT NULL,
    request_count INTEGER NOT NULL,
    concurrency_level INTEGER NOT NULL,
    headers TEXT,
    payload TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    started_at INTEGER,
    completed_at INTEGER,
    total_requests INTEGER DEFAULT 0,
    successful_requests INTEGER DEFAULT 0,
    failed_requests INTEGER DEFAULT 0,
    total_response_time_ms REAL DEFAULT 0,
    min_response_time_ms REAL,
    max_response_time_ms REAL,
    p50_response_time_ms REAL,
    p95_response_time_ms REAL,
    p99_response_time_ms REAL,
    throughput_per_sec REAL,
    error_rate REAL,
    status_code_counts TEXT,
    job_id TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_load_tests_status ON load_tests(status);
  CREATE INDEX IF NOT EXISTS idx_load_tests_http_method ON load_tests(http_method);
  CREATE INDEX IF NOT EXISTS idx_load_tests_target_url ON load_tests(target_url);
  CREATE INDEX IF NOT EXISTS idx_load_tests_created_at ON load_tests(created_at);
  CREATE INDEX IF NOT EXISTS idx_load_tests_error_rate ON load_tests(error_rate);
  CREATE INDEX IF NOT EXISTS idx_load_tests_throughput ON load_tests(throughput_per_sec);
`);

console.log('Database initialized at', config.databasePath);
db.close();

const Database = require('better-sqlite3');
const config = require('../config');
const path = require('path');
const fs = require('fs');

const dbDir = path.dirname(config.databasePath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(config.databasePath);

// Enable WAL mode for better concurrency
db.pragma('journal_mode = WAL');
// Increase timeout to 10 seconds
db.pragma('busy_timeout = 10000');

module.exports = db;

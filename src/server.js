const app = require('./app');
const config = require('./config');
const db = require('./db/database');

// Ensure DB is reachable (sync)
db.prepare('SELECT 1').get();

const server = app.listen(config.port, () => {
  console.log(`Load Testing API listening on port ${config.port}`);
});

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});

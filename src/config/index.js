require('dotenv').config();

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  databasePath: process.env.DATABASE_PATH || './data/loadtests.db',
  maxConcurrentJobs: parseInt(process.env.MAX_CONCURRENT_JOBS || '150', 10),
  maxRequestsPerTest: parseInt(process.env.MAX_REQUESTS_PER_TEST || '50000', 10),
};

const { Queue, Worker } = require('bullmq');
const IORedis = require('ioredis');
const config = require('../config');
const loadTestRepository = require('../repositories/loadTestRepository');
const { executeLoadTest } = require('../services/loadTestRunner');

const connection = new IORedis(config.redisUrl, {
  maxRetriesPerRequest: null,
  enableReadyCheck: true,
  retryStrategy(times) {
    return Math.min(times * 200, 3000);
  },
});

const QUEUE_NAME = 'load-tests';

const loadTestQueue = new Queue(QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    removeOnComplete: { count: 1000 },
    removeOnFail: { count: 500 },
    attempts: 1,
  },
});

function createWorker() {
  return new Worker(
    QUEUE_NAME,
    async (job) => {
      const { testId } = job.data;
      const test = loadTestRepository.getById(testId);
      if (!test) {
        throw new Error(`Load test not found: ${testId}`);
      }
      if (test.status !== 'pending' && test.status !== 'running') {
        return { skipped: true, status: test.status };
      }

      loadTestRepository.updateProgress(testId, {
        status: 'running',
        started_at: Date.now(),
        job_id: job.id,
      });

      await job.updateProgress(0);

      await executeLoadTest(testId, test, (progress) => {
        if (progress.completed !== undefined) {
          job.updateProgress(Math.round((progress.completed / progress.total_requests) * 100));
        }
      });

      return loadTestRepository.getById(testId);
    },
    {
      connection,
      concurrency: config.maxConcurrentJobs,
    }
  );
}

async function addLoadTestJob(testId) {
  const job = await loadTestQueue.add('run', { testId }, { jobId: testId });
  return job;
}

async function getJobState(jobId) {
  const job = await loadTestQueue.getJob(jobId);
  if (!job) return null;
  const state = await job.getState();
  const progress = job.progress;
  return { state, progress };
}

module.exports = {
  loadTestQueue,
  createWorker,
  addLoadTestJob,
  getJobState,
  connection,
};

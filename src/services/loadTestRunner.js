const axios = require('axios');
const config = require('../config');
const loadTestRepository = require('../repositories/loadTestRepository');

function percentile(sortedArr, p) {
  if (!sortedArr.length) return null;
  const index = Math.ceil((p / 100) * sortedArr.length) - 1;
  return sortedArr[Math.max(0, index)];
}

async function runSingleRequest(testId, requestConfig) {
  const start = Date.now();
  try {
    const response = await axios({
      url: requestConfig.url,
      method: requestConfig.method,
      headers: requestConfig.headers || {},
      data: requestConfig.payload,
      timeout: 30000,
      validateStatus: () => true,
    });
    const duration = Date.now() - start;
    return {
      statusCode: response.status,
      durationMs: duration,
      success: response.status >= 200 && response.status < 400,
    };
  } catch (err) {
    const duration = Date.now() - start;
    return {
      statusCode: err.response?.status || 0,
      durationMs: duration,
      success: false,
      error: err.code || err.message,
    };
  }
}

function runInBatches(arr, concurrency, fn) {
  return new Promise((resolve, reject) => {
    const results = [];
    let index = 0;

    function runNext() {
      if (index >= arr.length) {
        if (results.length === arr.length) resolve(results);
        return;
      }
      const currentIndex = index++;
      const item = arr[currentIndex];
      fn(item, currentIndex)
        .then((r) => {
          results[currentIndex] = r;
          runNext();
        })
        .catch((err) => {
          results[currentIndex] = { success: false, error: err.message, durationMs: 0, statusCode: 0 };
          runNext();
        });
    }

    const workers = Math.min(concurrency, arr.length);
    for (let i = 0; i < workers; i++) runNext();
  });
}

async function executeLoadTest(testId, testConfig, onProgress) {
  const {
    target_url,
    http_method,
    request_count,
    concurrency_level,
    headers = {},
    payload,
  } = testConfig;

  const cappedRequests = Math.min(
    request_count,
    config.maxRequestsPerTest
  );
  const concurrency = Math.min(concurrency_level, 2000);

  const requestConfig = {
    url: target_url,
    method: http_method,
    headers: typeof headers === 'object' ? headers : {},
    payload: payload,
  };

  const startTime = Date.now();
  const requestIndices = Array.from({ length: cappedRequests }, (_, i) => i);
  let completed = 0;
  let successfulSoFar = 0;
  let failedSoFar = 0;
  const progressInterval = Math.max(1, Math.floor(cappedRequests / 50));

  const results = await runInBatches(
    requestIndices,
    concurrency,
    async () => {
      const result = await runSingleRequest(testId, requestConfig);
      completed++;
      if (result.success) successfulSoFar++;
      else failedSoFar++;
      if (onProgress && completed % progressInterval === 0) {
        onProgress({
          total_requests: cappedRequests,
          completed,
          successful_requests: successfulSoFar,
          failed_requests: failedSoFar,
        });
      }
      return result;
    }
  );

  const successful = results.filter((r) => r.success).length;
  const failed = results.length - successful;
  const durations = results.map((r) => r.durationMs).filter((n) => typeof n === 'number');
  const sortedDurations = durations.slice().sort((a, b) => a - b);
  const totalTimeSec = (Date.now() - startTime) / 1000;

  const statusCodeCounts = {};
  results.forEach((r) => {
    const code = r.statusCode || 'error';
    statusCodeCounts[code] = (statusCodeCounts[code] || 0) + 1;
  });

  const metrics = {
    status: 'completed',
    completed_at: Date.now(),
    total_requests: cappedRequests,
    successful_requests: successful,
    failed_requests: failed,
    total_response_time_ms: durations.reduce((a, b) => a + b, 0),
    min_response_time_ms: sortedDurations[0] ?? null,
    max_response_time_ms: sortedDurations[sortedDurations.length - 1] ?? null,
    p50_response_time_ms: percentile(sortedDurations, 50),
    p95_response_time_ms: percentile(sortedDurations, 95),
    p99_response_time_ms: percentile(sortedDurations, 99),
    throughput_per_sec: totalTimeSec > 0 ? cappedRequests / totalTimeSec : 0,
    error_rate: cappedRequests > 0 ? (failed / cappedRequests) * 100 : 0,
    status_code_counts: statusCodeCounts,
  };

  loadTestRepository.updateProgress(testId, metrics);
  if (onProgress) onProgress(metrics);
  return metrics;
}

module.exports = {
  executeLoadTest,
  runSingleRequest,
};

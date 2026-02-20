const express = require('express');
const { v4: uuidv4 } = require('uuid');
const loadTestRepository = require('../repositories/loadTestRepository');
const { addLoadTestJob, getJobState } = require('../queue/loadTestQueue');
const config = require('../config');

const router = express.Router();
router.use(express.json({ limit: '1mb' }));

function validateSubmit(body) {
  const { target_url, http_method, request_count, concurrency_level } = body;
  const errors = [];
  if (!target_url || typeof target_url !== 'string') errors.push('target_url is required and must be a string');
  if (!http_method || typeof http_method !== 'string') errors.push('http_method is required');
  if (loadTestRepository.ALLOWED_METHODS.indexOf(http_method.toUpperCase()) === -1) {
    errors.push(`http_method must be one of: ${loadTestRepository.ALLOWED_METHODS.join(', ')}`);
  }
  const rc = parseInt(request_count, 10);
  if (isNaN(rc) || rc < 1) errors.push('request_count must be a positive number');
  if (rc > config.maxRequestsPerTest) errors.push(`request_count cannot exceed ${config.maxRequestsPerTest}`);
  const cl = parseInt(concurrency_level, 10);
  if (isNaN(cl) || cl < 1) errors.push('concurrency_level must be a positive number');
  return { errors, request_count: rc, concurrency_level: cl };
}

// Submit load test
router.post('/submit', async (req, res) => {
  try {
    const validation = validateSubmit(req.body);
    if (validation.errors.length) {
      return res.status(400).json({ error: 'Validation failed', details: validation.errors });
    }

    const id = uuidv4();
    const test = loadTestRepository.create({
      id,
      target_url: req.body.target_url.trim(),
      http_method: req.body.http_method.toUpperCase(),
      request_count: validation.request_count,
      concurrency_level: validation.concurrency_level,
      headers: req.body.headers || {},
      payload: req.body.payload,
    });

    await addLoadTestJob(id);

    res.status(202).json({
      message: 'Load test submitted',
      test_id: id,
      status: 'pending',
      test: formatTest(test),
    });
  } catch (err) {
    console.error('Submit error:', err);
    res.status(500).json({ error: 'Failed to submit load test', message: err.message });
  }
});

// Get status and results by test id
router.get('/status/:id', async (req, res) => {
  try {
    const test = loadTestRepository.getById(req.params.id);
    if (!test) {
      return res.status(404).json({ error: 'Load test not found', test_id: req.params.id });
    }

    let jobState = null;
    if (test.job_id) {
      jobState = await getJobState(test.id);
    }

    const response = {
      test_id: test.id,
      status: test.status,
      created_at: test.created_at,
      started_at: test.started_at,
      completed_at: test.completed_at,
      ...(test.status === 'completed' && {
        results: {
          total_requests: test.total_requests,
          successful_requests: test.successful_requests,
          failed_requests: test.failed_requests,
          total_response_time_ms: test.total_response_time_ms,
          min_response_time_ms: test.min_response_time_ms,
          max_response_time_ms: test.max_response_time_ms,
          p50_response_time_ms: test.p50_response_time_ms,
          p95_response_time_ms: test.p95_response_time_ms,
          p99_response_time_ms: test.p99_response_time_ms,
          throughput_per_sec: test.throughput_per_sec,
          error_rate: test.error_rate,
          status_code_counts: test.status_code_counts,
        },
      }),
      ...(jobState && test.status === 'running' && {
        progress_percent: jobState.progress,
      }),
    };

    res.json(response);
  } catch (err) {
    console.error('Status error:', err);
    res.status(500).json({ error: 'Failed to get status', message: err.message });
  }
});

// List and filter tests
// Query params: http_method, url, error_rate_min, error_rate_max, throughput_min, throughput_max
router.get('/tests', (req, res) => {
  try {
    const filters = {};
    if (req.query.http_method) filters.http_method = req.query.http_method;
    if (req.query.url) filters.url = req.query.url;
    if (req.query.error_rate_min !== undefined) filters.error_rate_min = parseFloat(req.query.error_rate_min);
    if (req.query.error_rate_max !== undefined) filters.error_rate_max = parseFloat(req.query.error_rate_max);
    if (req.query.throughput_min !== undefined) filters.throughput_min = parseFloat(req.query.throughput_min);
    if (req.query.throughput_max !== undefined) filters.throughput_max = parseFloat(req.query.throughput_max);

    const tests = loadTestRepository.list(filters);
    res.json({
      total: tests.length,
      tests: tests.map(formatTest),
    });
  } catch (err) {
    console.error('List error:', err);
    res.status(500).json({ error: 'Failed to list tests', message: err.message });
  }
});

function formatTest(t) {
  const base = {
    id: t.id,
    target_url: t.target_url,
    http_method: t.http_method,
    request_count: t.request_count,
    concurrency_level: t.concurrency_level,
    status: t.status,
    created_at: t.created_at,
    started_at: t.started_at,
    completed_at: t.completed_at,
  };
  if (t.status === 'completed') {
    base.total_requests = t.total_requests;
    base.successful_requests = t.successful_requests;
    base.failed_requests = t.failed_requests;
    base.throughput_per_sec = t.throughput_per_sec;
    base.error_rate = t.error_rate;
    base.min_response_time_ms = t.min_response_time_ms;
    base.max_response_time_ms = t.max_response_time_ms;
    base.p50_response_time_ms = t.p50_response_time_ms;
    base.p95_response_time_ms = t.p95_response_time_ms;
    base.p99_response_time_ms = t.p99_response_time_ms;
    base.status_code_counts = t.status_code_counts;
  }
  return base;
}

module.exports = router;

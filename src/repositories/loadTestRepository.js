const db = require('../db/database');

const ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

function create(test) {
  const id = test.id;
  const headers = test.headers ? JSON.stringify(test.headers) : null;
  const payload = test.payload !== undefined ? JSON.stringify(test.payload) : null;
  const now = Date.now();

  db.prepare(`
    INSERT INTO load_tests (
      id, target_url, http_method, request_count, concurrency_level,
      headers, payload, status, created_at, total_requests
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0)
  `).run(
    id,
    test.target_url,
    test.http_method.toUpperCase(),
    test.request_count,
    test.concurrency_level,
    headers,
    payload,
    now
  );
  return getById(id);
}

function getById(id) {
  const row = db.prepare('SELECT * FROM load_tests WHERE id = ?').get(id);
  return row ? rowToTest(row) : null;
}

function updateProgress(id, progress) {
  const fields = [];
  const values = [];
  if (progress.status !== undefined) {
    fields.push('status = ?');
    values.push(progress.status);
  }
  if (progress.started_at !== undefined) {
    fields.push('started_at = ?');
    values.push(progress.started_at);
  }
  if (progress.completed_at !== undefined) {
    fields.push('completed_at = ?');
    values.push(progress.completed_at);
  }
  if (progress.total_requests !== undefined) {
    fields.push('total_requests = ?');
    values.push(progress.total_requests);
  }
  if (progress.successful_requests !== undefined) {
    fields.push('successful_requests = ?');
    values.push(progress.successful_requests);
  }
  if (progress.failed_requests !== undefined) {
    fields.push('failed_requests = ?');
    values.push(progress.failed_requests);
  }
  if (progress.total_response_time_ms !== undefined) {
    fields.push('total_response_time_ms = ?');
    values.push(progress.total_response_time_ms);
  }
  if (progress.min_response_time_ms !== undefined) {
    fields.push('min_response_time_ms = ?');
    values.push(progress.min_response_time_ms);
  }
  if (progress.max_response_time_ms !== undefined) {
    fields.push('max_response_time_ms = ?');
    values.push(progress.max_response_time_ms);
  }
  if (progress.p50_response_time_ms !== undefined) {
    fields.push('p50_response_time_ms = ?');
    values.push(progress.p50_response_time_ms);
  }
  if (progress.p95_response_time_ms !== undefined) {
    fields.push('p95_response_time_ms = ?');
    values.push(progress.p95_response_time_ms);
  }
  if (progress.p99_response_time_ms !== undefined) {
    fields.push('p99_response_time_ms = ?');
    values.push(progress.p99_response_time_ms);
  }
  if (progress.throughput_per_sec !== undefined) {
    fields.push('throughput_per_sec = ?');
    values.push(progress.throughput_per_sec);
  }
  if (progress.error_rate !== undefined) {
    fields.push('error_rate = ?');
    values.push(progress.error_rate);
  }
  if (progress.status_code_counts !== undefined) {
    fields.push('status_code_counts = ?');
    values.push(typeof progress.status_code_counts === 'string' ? progress.status_code_counts : JSON.stringify(progress.status_code_counts));
  }
  if (progress.job_id !== undefined) {
    fields.push('job_id = ?');
    values.push(progress.job_id);
  }
  if (fields.length === 0) return getById(id);
  values.push(id);
  db.prepare(`UPDATE load_tests SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  return getById(id);
}

function list(filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.http_method) {
    conditions.push('http_method = ?');
    params.push(filters.http_method.toUpperCase());
  }
  if (filters.url) {
    conditions.push('target_url LIKE ?');
    params.push(`%${filters.url}%`);
  }
  if (filters.error_rate_min !== undefined) {
    conditions.push('error_rate >= ?');
    params.push(filters.error_rate_min);
  }
  if (filters.error_rate_max !== undefined) {
    conditions.push('error_rate <= ?');
    params.push(filters.error_rate_max);
  }
  if (filters.throughput_min !== undefined) {
    conditions.push('throughput_per_sec >= ?');
    params.push(filters.throughput_min);
  }
  if (filters.throughput_max !== undefined) {
    conditions.push('throughput_per_sec <= ?');
    params.push(filters.throughput_max);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `SELECT * FROM load_tests ${where} ORDER BY created_at DESC`;
  const rows = params.length ? db.prepare(sql).all(...params) : db.prepare(sql).all();
  return Array.isArray(rows) ? rows.map(rowToTest).filter(t => t !== null) : [];
}

function rowToTest(row) {
  if (!row) return null;
  const test = { ...row };
  if (row.headers) test.headers = JSON.parse(row.headers);
  else test.headers = null;
  if (row.payload) test.payload = JSON.parse(row.payload);
  else test.payload = null;
  if (row.status_code_counts) test.status_code_counts = JSON.parse(row.status_code_counts);
  else test.status_code_counts = null;
  return test;
}

module.exports = {
  create,
  getById,
  updateProgress,
  list,
  ALLOWED_METHODS,
};

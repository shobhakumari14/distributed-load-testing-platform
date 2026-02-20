# Distributed Load Testing Platform

A system that allows multiple users to execute concurrent load tests against target APIs, with each test potentially running thousands of requests. Results are stored for analysis. No UI—API only.

## Features

- **Submit load test configs**: target URL, HTTP method (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS), request count, concurrency level, headers, payload
- **Real-time progress**: check status and progress of running tests
- **Stored metrics**: response times (min/max/p50/p95/p99), status codes, error rate, throughput
- **Query with filters**: by HTTP method, URL, error rate range, throughput range
- **Scale**: handle 100+ concurrent load tests; each test can spawn 1000+ parallel requests
- **Graceful degradation**: configurable limits and timeouts under resource constraints

## Prerequisites

- **Node.js** 18+
- **Redis** (for job queue)—e.g. `docker run -d -p 6379:6379 redis:alpine`

## Setup

```bash
# Install dependencies
npm install

# Create .env (optional; defaults work with local Redis)
cp .env.example .env

# Initialize SQLite database
npm run init-db
```

## Running

You need **two processes**: the API server and the worker that runs the load tests.

**Terminal 1 – API server**
```bash
npm start
# or with auto-reload: npm run dev

# running redis through docker
docker run -d -p 6379:6379 redis:alpine
```

**Terminal 2 – Worker**
```bash
npm run worker
# or with auto-reload: npm run dev:worker
```

API base URL: `http://localhost:3000` (or `PORT` from `.env`).

## API Reference

Base path: `/api`.

### 1. Submit a load test

**POST** `/api/submit`

**Body (JSON):**
- `target_url` (string, required) – URL to hit
- `http_method` (string, required) – GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS
- `request_count` (number, required) – total requests to send
- `concurrency_level` (number, required) – parallel requests
- `headers` (object, optional) – e.g. `{ "Authorization": "Bearer xyz", "Content-Type": "application/json" }`
- `payload` (object/string, optional) – body for POST/PUT/PATCH

**Example:**
```bash
curl -X POST http://localhost:3000/api/submit \
  -H "Content-Type: application/json" \
  -d '{
    "target_url": "https://httpbin.org/get",
    "http_method": "GET",
    "request_count": 100,
    "concurrency_level": 10
  }'

  #Or use Invoke-WebRequest for clearer syntax:
  Invoke-WebRequest -Uri "http://localhost:3000/api/submit" `
  -Method POST `
  -Headers @{"Content-Type"="application/json"} `
  -Body '{
    "target_url": "https://httpbin.org/get",
    "http_method": "GET",
    "request_count": 100,
    "concurrency_level": 10
  }'
```

**Response (202):**
```json
{
  "message": "Load test submitted",
  "test_id": "uuid-here",
  "status": "pending",
  "test": { "id": "...", "target_url": "...", "http_method": "GET", ... }
}
```

### 2. Check status and get results

**GET** `/api/status/:id`

Returns current status. When `status` is `completed`, includes full results (metrics).

**Example:**
```bash
curl http://localhost:3000/api/status/YOUR_TEST_ID

#or
Invoke-WebRequest -Uri "http://localhost:3000/api/status/test-id"
```

**Response (running):**
```json
{
  "test_id": "...",
  "status": "running",
  "created_at": 1234567890,
  "started_at": 1234567891,
  "progress_percent": 45
}
```
#first verify the server is running by testing the health endpoint:
```Invoke-WebRequest -Uri "http://localhost:3000/health"```

**Response (completed):**
```json
{
  "test_id": "...",
  "status": "completed",
  "created_at": 1234567890,
  "started_at": 1234567891,
  "completed_at": 1234567900,
  "results": {
    "total_requests": 100,
    "successful_requests": 98,
    "failed_requests": 2,
    "total_response_time_ms": 12345,
    "min_response_time_ms": 50,
    "max_response_time_ms": 500,
    "p50_response_time_ms": 120,
    "p95_response_time_ms": 250,
    "p99_response_time_ms": 400,
    "throughput_per_sec": 10.5,
    "error_rate": 2,
    "status_code_counts": { "200": 98, "500": 2 }
  }
}
```

### 3. List and filter tests

**GET** `/api/tests`

**Query parameters (all optional):**
- `http_method` – filter by method (e.g. GET, POST)
- `url` – substring match on target URL
- `error_rate_min` – error rate ≥ value (e.g. `30` for “error rate ≥ 30%”)
- `error_rate_max` – error rate ≤ value
- `throughput_min` – throughput (req/s) ≥ value (e.g. `50` for “throughput > 50”)
- `throughput_max` – throughput ≤ value

**Examples:**
```bash
# All tests
curl http://localhost:3000/api/tests

# GET only
curl "http://localhost:3000/api/tests?http_method=GET"

# URL contains "httpbin"
curl "http://localhost:3000/api/tests?url=httpbin"

# Error rate > 30%
curl "http://localhost:3000/api/tests?error_rate_min=30"

# Throughput > 50 req/s
curl "http://localhost:3000/api/tests?throughput_min=50"

# Combined
curl "http://localhost:3000/api/tests?http_method=POST&error_rate_min=10&throughput_min=20"
```

**Response:**
```json
{
  "total": 5,
  "tests": [
    {
      "id": "...",
      "target_url": "https://httpbin.org/post",
      "http_method": "POST",
      "request_count": 1000,
      "concurrency_level": 50,
      "status": "completed",
      "created_at": 1234567890,
      "throughput_per_sec": 75.2,
      "error_rate": 1.5,
      ...
    }
  ]
}
```

## Health check

**GET** `/health`  
Returns `{ "status": "ok", "service": "load-testing-api" }`.

## Configuration (.env)

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | API server port | 3000 |
| `REDIS_URL` | Redis connection URL | redis://localhost:6379 |
| `DATABASE_PATH` | SQLite file path | ./data/loadtests.db |
| `MAX_CONCURRENT_JOBS` | Max concurrent load tests in worker | 150 |
| `MAX_REQUESTS_PER_TEST` | Cap on requests per test (graceful degradation) | 50000 |

## Non-functional behaviour

- **100+ concurrent load tests**: BullMQ worker processes jobs from Redis; concurrency is set via `MAX_CONCURRENT_JOBS` (default 150).
- **1000+ parallel requests per test**: Each test runs requests in batches with the given `concurrency_level` (capped internally for safety).
- **Graceful degradation**: Request count per test is capped by `MAX_REQUESTS_PER_TEST`; timeouts and connection handling avoid runaway resource use.

## Bonus: Scaling to 5–10M requests and rate limiting

To handle **5–10M total requests** efficiently and add **request queuing and rate limiting per test**, you would:

1. **Distributed workers** – Run multiple worker processes/nodes consuming from the same Redis queue so many tests and millions of requests are spread across machines.
2. **Database** – Move from SQLite to **PostgreSQL** (or similar) with connection pooling; partition or shard results tables by time/test_id if needed.
3. **Metrics storage** – For very high volume, write aggregated metrics (e.g. percentiles, counts) to a time-series store (e.g. **TimescaleDB**, **InfluxDB**) or a data lake, and keep only summary rows in the main DB.
4. **Request queuing per test** – Inside each test run, use a bounded queue (e.g. in-memory or Redis-backed) to feed requests to a fixed pool of HTTP clients so you never spawn millions of concurrent sockets; process in chunks (e.g. 1k–10k at a time) and aggregate.
5. **Rate limiting per test** – Before sending each request (or each batch), enforce a per-test rate limit (e.g. tokens per second) using a token bucket or sliding window, backed by Redis for multi-worker consistency. This caps throughput per test and protects the target API and your own system.
6. **Backpressure** – If the system is overloaded, queue new test submissions and/or lower worker concurrency dynamically based on CPU/memory or queue depth.

## License

MIT

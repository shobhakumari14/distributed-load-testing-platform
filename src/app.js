const express = require('express');
const loadTestsRouter = require('./routes/loadTests');

const app = express();
app.use(express.json());

app.get('/', (req, res) => {
  res.json({
    message: 'Distributed Load Testing Platform API',
    version: '1.0.0',
    Developer: 'Shobha Kumari',
    endpoints: {
      health: '/health',
      submit_test: 'POST /api/submit',
      check_status: 'GET /api/status/:id',
      list_tests: 'GET /api/tests',
      documentation: 'See README.md for full API documentation'
    }
  });
});

app.use('/api', loadTestsRouter);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'load-testing-api' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;

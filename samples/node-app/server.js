const express = require('express');
const app = express();

const port = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send('Hello from Pushr Node App!');
});

app.get('/health', (req, res) => {
  if (process.env.FAIL_HEALTH === 'true') {
    return res.status(500).json({ status: 'error', reason: 'FAIL_HEALTH active' });
  }
  res.status(200).json({ status: 'ok', app: 'node-app' });
});

app.get('/env', (req, res) => {
  res.json({
    FEATURE_FLAG: process.env.FEATURE_FLAG || null,
    APP_ENV: process.env.APP_ENV || null,
  });
});

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Node app listening on port ${port}`);
});

process.on('SIGTERM', () => {
  server.close(() => {
    process.exit(0);
  });
});

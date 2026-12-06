require('dotenv').config();
const app = require('./app');
const pool = require('./config/db');

const port = Number(process.env.PORT) || 5000;
const server = app.listen(port, () => {
  console.log(`MediCare API listening on port ${port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received; closing MediCare API`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

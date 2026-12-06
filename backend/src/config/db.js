const { Pool, types } = require('pg');

// PostgreSQL DATE values are calendar dates, not timestamps. Preserve their
// YYYY-MM-DD representation so JSON clients do not apply timezone conversion.
types.setTypeParser(1082, (value) => value);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (error) => {
  console.error('Unexpected idle PostgreSQL client error:', error);
});

module.exports = pool;

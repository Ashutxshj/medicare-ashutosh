const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const AppError = require('../utils/AppError');

module.exports = async (req, res, next) => {
  const authorization = req.get('authorization') || '';
  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) return next(new AppError('Authentication required', 401));

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
    if (!payload.id || !payload.role || !payload.email) throw new Error('Invalid token payload');
  } catch {
    return next(new AppError('Invalid or expired authentication token', 401));
  }

  try {
    const { rows } = await pool.query(
      'SELECT id, email, role, is_active FROM users WHERE id = $1',
      [Number(payload.id)],
    );
    const account = rows[0];
    if (!account || !account.is_active) return next(new AppError('Account is unavailable', 401));
    if (account.role !== payload.role || account.email !== payload.email) {
      return next(new AppError('Authentication token is no longer valid', 401));
    }
    req.user = { id: account.id, email: account.email, role: account.role };
    return next();
  } catch (error) {
    return next(error);
  }
};

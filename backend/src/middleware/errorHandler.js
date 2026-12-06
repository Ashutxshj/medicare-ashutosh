module.exports = (error, req, res, next) => {
  if (res.headersSent) return next(error);

  let status = error.status || error.statusCode || 500;
  let message = error.message || 'Internal server error';

  if (error.code === '23505') {
    status = 409;
    message = 'A record with these details already exists';
  } else if (error.code === '23503' || error.code === '23514' || error.code === '22P02') {
    status = 400;
    message = 'The supplied data is invalid';
  }

  if (status >= 500) console.error(error);
  res.status(status).json({
    message: status >= 500 && process.env.NODE_ENV === 'production' ? 'Internal server error' : message,
    status,
    timestamp: new Date().toISOString(),
  });
};

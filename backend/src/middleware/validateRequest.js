const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

module.exports = (req, res, next) => {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    return next(new AppError(result.array({ onlyFirstError: true })[0].msg, 400));
  }
  return next();
};

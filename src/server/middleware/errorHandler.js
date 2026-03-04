'use strict';

const logger = require('../../utils/logger');

function errorHandler(err, req, res, next) {
  logger.error('Unhandled error:', err);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    error: {
      message: err.message || 'Internal Server Error',
      status,
    },
  });
}

module.exports = errorHandler;

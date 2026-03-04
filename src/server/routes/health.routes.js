'use strict';

const express = require('express');

function createHealthRouter(cluster) {
  const router = express.Router();

  router.get('/', async (req, res, next) => {
    try {
      const stats = await cluster.getStats();
      res.json({
        status: 'ok',
        nodeCount: stats.nodeCount,
        uptime: process.uptime(),
        stats,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/nodes', async (req, res, next) => {
    try {
      const stats = await cluster.getStats();
      res.json({ nodes: stats.nodes });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = createHealthRouter;

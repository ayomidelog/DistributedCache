'use strict';

const express = require('express');

function createCacheRouter(cluster) {
  const router = express.Router();

  router.get('/:key', async (req, res, next) => {
    try {
      const { key } = req.params;
      const value = await cluster.get(key);
      if (value === undefined) {
        return res.status(404).json({ error: 'Key not found' });
      }
      res.json({ key, value });
    } catch (err) {
      next(err);
    }
  });

  function parseTtl(ttl) {
    if (ttl === undefined || ttl === null) return { value: null, error: null };
    const ttlNumber = Number(ttl);
    if (!Number.isInteger(ttlNumber) || ttlNumber <= 0) {
      return { value: null, error: 'ttl must be a positive integer' };
    }
    return { value: ttlNumber, error: null };
  }

  router.post('/', async (req, res, next) => {
    try {
      const { key, value, ttl } = req.body;
      if (!key) {
        return res.status(400).json({ error: 'key is required' });
      }
      if (value === undefined) {
        return res.status(400).json({ error: 'value is required' });
      }
      const { value: normalizedTtl, error: ttlError } = parseTtl(ttl);
      if (ttlError) return res.status(400).json({ error: ttlError });
      await cluster.set(key, value, normalizedTtl);
      res.status(201).json({ key, value, ttl: normalizedTtl });
    } catch (err) {
      next(err);
    }
  });

  router.put('/:key', async (req, res, next) => {
    try {
      const { key } = req.params;
      const { value, ttl } = req.body;
      if (value === undefined) {
        return res.status(400).json({ error: 'value is required' });
      }
      const { value: normalizedTtl, error: ttlError } = parseTtl(ttl);
      if (ttlError) return res.status(400).json({ error: ttlError });
      await cluster.set(key, value, normalizedTtl);
      res.json({ key, value, ttl: normalizedTtl });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:key', async (req, res, next) => {
    try {
      const { key } = req.params;
      const deleted = await cluster.delete(key);
      if (!deleted) {
        return res.status(404).json({ error: 'Key not found' });
      }
      res.json({ key, deleted: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = createCacheRouter;

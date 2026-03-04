'use strict';

const express = require('express');
const CacheCluster = require('../cache/CacheCluster');
const createCacheRouter = require('./routes/cache.routes');
const createHealthRouter = require('./routes/health.routes');
const errorHandler = require('./middleware/errorHandler');
const requestLogger = require('./middleware/requestLogger');
const logger = require('../utils/logger');

const env = process.env.NODE_ENV || 'development';
let config;
try {
  config = require(`../../config/${env}`);
} catch (_) {
  const logger = require('../utils/logger');
  logger.warn(`No config found for NODE_ENV="${env}", falling back to default`);
  config = require('../../config/default');
}

class CacheServer {
  constructor(options = {}) {
    this.port = options.port || process.env.PORT || config.server.basePort;
    this.nodeId = options.nodeId || process.env.NODE_ID || 'node-1';
    this.app = express();
    this.cluster = options.cluster || new CacheCluster({
      replicaCount: config.cluster.replicaCount,
      virtualNodes: config.cluster.virtualNodes,
    });
    this.server = null;
    this._setup();
  }

  _setup() {
    this.app.use(express.json());
    this.app.use(requestLogger);
    this.app.use('/cache', createCacheRouter(this.cluster));
    this.app.use('/health', createHealthRouter(this.cluster));
    this.app.use(errorHandler);
  }

  async start() {
    return new Promise((resolve) => {
      this.server = this.app.listen(this.port, () => {
        logger.info(`CacheServer ${this.nodeId} listening on port ${this.port}`);
        resolve(this.server);
      });
    });
  }

  async stop() {
    if (this.server) {
      return new Promise((resolve, reject) => {
        this.server.close((err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    }
  }

  getApp() {
    return this.app;
  }
}

module.exports = CacheServer;

if (require.main === module) {
  const server = new CacheServer();
  const nodeId = process.env.NODE_ID || 'node-1';
  const nodePort = parseInt(process.env.PORT || config.server.basePort, 10);
  const redisHost = process.env.REDIS_HOST;
  const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
  const redisOptions = redisHost ? { host: redisHost, port: redisPort } : undefined;

  server.cluster.addNode(nodeId, { host: 'localhost', port: nodePort, redisOptions });

  const peerNodes = process.env.PEER_NODES;
  if (peerNodes) {
    for (const peer of peerNodes.split(',')) {
      const parts = peer.trim().split(':');
      if (parts.length === 3) {
        const [peerId, peerHost, peerPortStr] = parts;
        server.cluster.addNode(peerId, { host: peerHost, port: parseInt(peerPortStr, 10) });
      }
    }
  }

  server.start().catch((err) => {
    logger.error('Failed to start server:', err);
    process.exit(1);
  });
}

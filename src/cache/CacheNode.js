'use strict';

const EventEmitter = require('events');
const LRUCache = require('./LRUCache');
const logger = require('../utils/logger');

class CacheNode extends EventEmitter {
  constructor(nodeId, options = {}) {
    super();
    this.id = nodeId;
    this.host = options.host || 'localhost';
    this.port = options.port || 3001;
    this.status = 'active';
    this.lruCache = new LRUCache(options.capacity || 1000);
    this.redis = null;
    this.startTime = Date.now();

    if (options.redisOptions) {
      try {
        const Redis = require('ioredis');
        this.redis = new Redis(options.redisOptions);
        this.redis.on('error', (err) => {
          logger.error(`Redis error on node ${nodeId}:`, err);
        });
      } catch (err) {
        logger.error(`Failed to initialize Redis for node ${nodeId}:`, err);
      }
    }
  }

  async get(key) {
    if (this.status !== 'active') return undefined;
    const cached = this.lruCache.get(key);
    if (cached !== undefined) return cached;
    if (this.redis) {
      try {
        const val = await this.redis.get(key);
        if (val !== null) {
          const parsed = JSON.parse(val);
          let remainingTtl = null;
          try {
            const pttl = await this.redis.pttl(key);
            if (pttl > 0) {
              remainingTtl = pttl;
            }
            if (pttl === -2) return undefined;
          } catch (pttlErr) {
            logger.error(`Redis pttl error on node ${this.id}:`, pttlErr);
          }
          this.lruCache.set(key, parsed.value, remainingTtl);
          return parsed.value;
        }
      } catch (err) {
        logger.error(`Redis get error on node ${this.id}:`, err);
      }
    }
    return undefined;
  }

  async set(key, value, ttl = null) {
    if (this.status === 'inactive') return false;
    const evictionsBefore = this.lruCache.getStats().evictions;
    this.lruCache.set(key, value, ttl);
    if (this.lruCache.getStats().evictions > evictionsBefore) {
      this.emit('eviction', { nodeId: this.id });
    }
    if (this.redis) {
      try {
        const payload = JSON.stringify({ value, ttl });
        if (ttl) {
          await this.redis.set(key, payload, 'PX', ttl);
        } else {
          await this.redis.set(key, payload);
        }
      } catch (err) {
        logger.error(`Redis set error on node ${this.id}:`, err);
      }
    }
    return true;
  }

  async delete(key) {
    const deleted = this.lruCache.delete(key);
    if (this.redis) {
      try {
        await this.redis.del(key);
      } catch (err) {
        logger.error(`Redis del error on node ${this.id}:`, err);
      }
    }
    return deleted;
  }

  async has(key) {
    return this.lruCache.has(key);
  }

  async clear() {
    this.lruCache.clear();
    if (this.redis) {
      try {
        await this.redis.flushdb();
      } catch (err) {
        logger.error(`Redis flushdb error on node ${this.id}:`, err);
      }
    }
  }

  async keys() {
    return this.lruCache.keys();
  }

  getRemainingTTL(key) {
    return this.lruCache.getRemainingTTL(key);
  }

  setStatus(status) {
    const prev = this.status;
    this.status = status;
    this.emit('statusChange', { nodeId: this.id, from: prev, to: status });
  }

  getStats() {
    const cacheStats = this.lruCache.getStats();
    return {
      nodeId: this.id,
      host: this.host,
      port: this.port,
      status: this.status,
      uptime: Date.now() - this.startTime,
      ...cacheStats,
    };
  }

  async disconnect() {
    if (this.redis) {
      await this.redis.quit();
    }
  }
}

module.exports = CacheNode;

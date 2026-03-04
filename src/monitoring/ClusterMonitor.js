'use strict';

const EventEmitter = require('events');
const logger = require('../utils/logger');

class ClusterMonitor extends EventEmitter {
  constructor(cluster, options = {}) {
    super();
    this.cluster = cluster;
    this.interval = options.interval || 5000;
    this.timer = null;
    this.nodeHealth = new Map();
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this._checkHealth(), this.interval);
    if (this.timer.unref) this.timer.unref();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async _checkHealth() {
    const nodeIds = this.cluster.getNodeIds();
    for (const nodeId of nodeIds) {
      const node = this.cluster.getNode(nodeId);
      if (!node) continue;
      const wasHealthy = this.nodeHealth.get(nodeId) !== false;
      const isHealthy = node.status === 'active';
      this.nodeHealth.set(nodeId, isHealthy);
      if (wasHealthy && !isHealthy) {
        this.emit('nodeDown', { nodeId });
        logger.warn(`Node ${nodeId} is down`);
      } else if (!wasHealthy && isHealthy) {
        this.emit('nodeUp', { nodeId });
        logger.info(`Node ${nodeId} is back up`);
      }
    }
    const stats = await this.cluster.getStats();
    this.emit('healthCheck', stats);
  }

  async getClusterHealth() {
    const stats = await this.cluster.getStats();
    const healthyNodes = stats.nodes.filter(n => n.status === 'active').length;
    return {
      healthy: healthyNodes === stats.nodeCount,
      nodeCount: stats.nodeCount,
      healthyNodes,
      stats,
    };
  }
}

module.exports = ClusterMonitor;

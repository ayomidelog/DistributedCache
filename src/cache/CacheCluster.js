'use strict';

const EventEmitter = require('events');
const ConsistentHash = require('./ConsistentHash');
const CacheNode = require('./CacheNode');
const ReplicationManager = require('../replication/ReplicationManager');
const RebalanceManager = require('../replication/RebalanceManager');
const logger = require('../utils/logger');

class CacheCluster extends EventEmitter {
  constructor(options = {}) {
    super();
    this.options = options;
    this.replicaCount = options.replicaCount || 2;
    this.virtualNodes = options.virtualNodes || 150;
    this.consistentHash = new ConsistentHash({ virtualNodes: this.virtualNodes });
    this.nodes = new Map();
    this.replicationManager = new ReplicationManager(this.consistentHash, {
      replicaCount: this.replicaCount,
    });
    this.rebalanceManager = new RebalanceManager(this.consistentHash, {
      replicaCount: this.replicaCount,
    });
  }

  addNode(nodeId, options = {}) {
    if (this.nodes.has(nodeId)) return this.nodes.get(nodeId);
    const node = new CacheNode(nodeId, options);
    this.nodes.set(nodeId, node);
    this.consistentHash.addNode(nodeId);
    this.replicationManager.registerNode(nodeId, node);
    this.rebalanceManager.registerNode(nodeId, node);
    node.on('eviction', (data) => this.emit('eviction', data));
    node.on('statusChange', (data) => this.emit('nodeStatusChange', data));
    this.emit('nodeAdded', { nodeId });
   
    this.rebalanceManager.rebalanceOnAdd(nodeId).catch((err) =>
      logger.warn(`rebalanceOnAdd error for ${nodeId}:`, err)
    );
    return node;
  }

  async removeNode(nodeId) {
    const node = this.nodes.get(nodeId);
    if (!node) return;
    
    node.setStatus('inactive');
    this.consistentHash.removeNode(nodeId);
    await this.rebalanceManager.rebalanceOnRemove(nodeId);
    this.replicationManager.unregisterNode(nodeId);
    this.rebalanceManager.unregisterNode(nodeId);
    this.nodes.delete(nodeId);
    await node.disconnect();
    this.emit('nodeRemoved', { nodeId });
  }

  _getPrimaryNode(key) {
    const nodeId = this.consistentHash.getNode(key);
    return nodeId ? this.nodes.get(nodeId) : null;
  }

  _getReplicaNodes(key) {
    const nodeIds = this.consistentHash.getReplicationNodes(key, this.replicaCount);
    return nodeIds.map(id => this.nodes.get(id)).filter(Boolean);
  }

  async get(key) {
    
    const nodeIds = this.consistentHash.getReplicationNodes(key, this.replicaCount);
    for (const nodeId of nodeIds) {
      const node = this.nodes.get(nodeId);
      if (node && node.status === 'active') {
        const value = await node.get(key);
        if (value !== undefined) return value;
      }
    }
    return undefined;
  }

  async set(key, value, ttl = null) {
    const result = await this.replicationManager.replicate(key, value, ttl);
    return result.succeeded.length > 0;
  }

  async delete(key) {
    const nodeIds = this.consistentHash.getReplicationNodes(key, this.replicaCount);
    const results = await Promise.allSettled(
      nodeIds.map(async (nodeId) => {
        const node = this.nodes.get(nodeId);
        if (node && node.status === 'active') {
          return node.delete(key);
        }
        return false;
      })
    );
    return results.some(r => r.status === 'fulfilled' && r.value);
  }

  async has(key) {
    const nodeIds = this.consistentHash.getReplicationNodes(key, this.replicaCount);
    for (const nodeId of nodeIds) {
      const node = this.nodes.get(nodeId);
      if (node && node.status === 'active') {
        if (await node.has(key)) return true;
      }
    }
    return false;
  }

  getNodeIds() {
    return Array.from(this.nodes.keys());
  }

  getNode(nodeId) {
    return this.nodes.get(nodeId);
  }

  getTargetNode(key) {
    return this.consistentHash.getNode(key);
  }

  async getStats() {
    const nodeStats = [];
    for (const [nodeId, node] of this.nodes) {
      nodeStats.push(node.getStats());
    }
    const totals = nodeStats.reduce(
      (acc, s) => {
        acc.hits += s.hits || 0;
        acc.misses += s.misses || 0;
        acc.evictions += s.evictions || 0;
        acc.size += s.size || 0;
        return acc;
      },
      { hits: 0, misses: 0, evictions: 0, size: 0 }
    );
    const total = totals.hits + totals.misses;
    return {
      nodeCount: this.nodes.size,
      replicaCount: this.replicaCount,
      virtualNodes: this.virtualNodes,
      nodes: nodeStats,
      totals: {
        ...totals,
        hitRate: total > 0 ? totals.hits / total : 0,
      },
    };
  }
}

module.exports = CacheCluster;

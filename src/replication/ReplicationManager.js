'use strict';

const EventEmitter = require('events');
const logger = require('../utils/logger');

class ReplicationManager extends EventEmitter {
  constructor(consistentHash, options = {}) {
    super();
    this.consistentHash = consistentHash;
    this.replicaCount = options.replicaCount || 2;
    this.nodes = new Map();
  }

  registerNode(nodeId, nodeInstance) {
    this.nodes.set(nodeId, nodeInstance);
  }

  unregisterNode(nodeId) {
    this.nodes.delete(nodeId);
  }

  async replicate(key, value, ttl = null) {
    const targetNodeIds = this.consistentHash.getReplicationNodes(key, this.replicaCount);
    const results = await Promise.allSettled(
      targetNodeIds.map(async (nodeId) => {
        const node = this.nodes.get(nodeId);
        if (node && node.status === 'active') {
          await node.set(key, value, ttl);
          return nodeId;
        }
        throw new Error(`Node ${nodeId} not available`);
      })
    );
    const succeeded = results.filter(r => r.status === 'fulfilled').map(r => r.value);
    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length > 0) {
      logger.warn(`Replication failed for ${failed.length} nodes for key ${key}`);
    }
    return { succeeded, failed: failed.map(f => f.reason?.message) };
  }

  async handleNodeFailure(failedNodeId) {
    logger.info(`Handling failure of node ${failedNodeId}`);
    this.consistentHash.removeNode(failedNodeId);
    this.nodes.delete(failedNodeId);
    this.emit('nodeFailure', { nodeId: failedNodeId });
    let rereplicatedCount = 0;
    for (const [donorId, donor] of this.nodes) {
      if (!donor || donor.status !== 'active') continue;
      const keys = await donor.keys();
      for (const key of keys) {
        const targetNodeIds = this.consistentHash.getReplicationNodes(key, this.replicaCount);
        for (const targetId of targetNodeIds) {
          if (targetId === donorId) continue;
          const targetNode = this.nodes.get(targetId);
          if (!targetNode || targetNode.status !== 'active') continue;
          const existing = await targetNode.get(key);
          if (existing !== undefined) continue;
          const value = await donor.get(key);
          if (value === undefined) continue;
          const remainingTtl = typeof donor.getRemainingTTL === 'function'
            ? donor.getRemainingTTL(key)
            : null;
          await targetNode.set(key, value, remainingTtl);
          rereplicatedCount++;
        }
      }
    }
    this.emit('reReplication', { failedNodeId, rereplicatedCount });
    return rereplicatedCount;
  }

  getReplicaNodes(key) {
    return this.consistentHash.getReplicationNodes(key, this.replicaCount);
  }
}

module.exports = ReplicationManager;

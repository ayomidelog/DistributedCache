'use strict';

const EventEmitter = require('events');
const logger = require('../utils/logger');

class RebalanceManager extends EventEmitter {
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

  async rebalanceOnAdd(newNodeId) {
    logger.info(`Rebalancing after adding node ${newNodeId}`);
    const newNode = this.nodes.get(newNodeId);
    if (!newNode) return { moved: 0 };
    let moved = 0;
    for (const [existingNodeId, existingNode] of this.nodes) {
      if (existingNodeId === newNodeId) continue;
      if (existingNode.status !== 'active') continue;
      const keys = await existingNode.keys();
      for (const key of keys) {
        const targetNodeId = this.consistentHash.getNode(key);
        if (targetNodeId === newNodeId) {
          const value = await existingNode.get(key);
          if (value !== undefined) {
            await newNode.set(key, value);
            await existingNode.delete(key);
            moved++;
          }
        }
      }
    }
    this.emit('rebalanced', { newNodeId, moved });
    return { moved };
  }

  async rebalanceOnRemove(removedNodeId) {
    logger.info(`Rebalancing after removing node ${removedNodeId}`);
    const removedNode = this.nodes.get(removedNodeId);
    if (!removedNode) return { moved: 0 };
    let moved = 0;
    const keys = await removedNode.keys();
    for (const key of keys) {
      const value = await removedNode.get(key);
      if (value === undefined) continue;
      const targetNodeId = this.consistentHash.getNode(key);
      const targetNode = this.nodes.get(targetNodeId);
      if (targetNode && targetNode.status === 'active' && targetNodeId !== removedNodeId) {
        await targetNode.set(key, value);
        moved++;
      }
    }
    this.emit('rebalanced', { removedNodeId, moved });
    return { moved };
  }

  async getDistribution() {
    const distribution = {};
    for (const [nodeId, node] of this.nodes) {
      const keys = await node.keys();
      distribution[nodeId] = keys.length;
    }
    return distribution;
  }
}

module.exports = RebalanceManager;

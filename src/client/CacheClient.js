'use strict';

const ConsistentHash = require('../cache/ConsistentHash');
const logger = require('../utils/logger');

let axios;
function getAxios() {
  if (!axios) axios = require('axios');
  return axios;
}

class CacheClient {
  constructor(nodes, options = {}) {
    this.options = options;
    this.replicaCount = options.replicaCount || 1;

    if (
      nodes &&
      typeof nodes === 'object' &&
      typeof nodes.get === 'function' &&
      typeof nodes.set === 'function' &&
      typeof nodes.delete === 'function' &&
      typeof nodes.getTargetNode === 'function' &&
      typeof nodes.getNodeIds === 'function'
    ) {
      this.cluster = nodes;
      this.directCluster = true;
      return;
    }

    this.directCluster = false;
    this.nodes = new Map();
    this.consistentHash = new ConsistentHash({
      virtualNodes: options.virtualNodes || 150,
    });

    if (Array.isArray(nodes)) {
      for (const n of nodes) {
        this.addNode(n);
      }
    }
  }

  addNode(nodeInfo) {
    this.nodes.set(nodeInfo.id, nodeInfo);
    this.consistentHash.addNode(nodeInfo.id);
  }

  removeNode(nodeId) {
    this.nodes.delete(nodeId);
    this.consistentHash.removeNode(nodeId);
  }

  _getReplicaNodeIds(key) {
    return this.consistentHash.getReplicationNodes(key, this.replicaCount);
  }

  async get(key) {
    if (this.directCluster) {
      return this.cluster.get(key);
    }
    const nodeIds = this._getReplicaNodeIds(key);
    if (!nodeIds || nodeIds.length === 0) throw new Error('No nodes available');

    for (const nodeId of nodeIds) {
      const nodeInfo = this.nodes.get(nodeId);
      if (!nodeInfo) continue;
      try {
        if (nodeInfo.node) {
          const val = await nodeInfo.node.get(key);
          if (val !== undefined) return val;
          continue;
        }
        const url = `http://${nodeInfo.host}:${nodeInfo.port}/cache/${encodeURIComponent(key)}`;
        const response = await getAxios().get(url, { timeout: this.options.timeout || 5000 });
        return response.data.value;
      } catch (err) {
        if (err.response && err.response.status === 404) return undefined;
        logger.warn(`Node ${nodeId} unavailable for get, trying replica: ${err.message}`);
      }
    }
    return undefined;
  }

  async set(key, value, ttl = null) {
    if (this.directCluster) {
      return this.cluster.set(key, value, ttl);
    }
    const nodeIds = this._getReplicaNodeIds(key);
    if (!nodeIds || nodeIds.length === 0) throw new Error('No nodes available');

    for (const nodeId of nodeIds) {
      const nodeInfo = this.nodes.get(nodeId);
      if (!nodeInfo) continue;
      try {
        if (nodeInfo.node) {
          return nodeInfo.node.set(key, value, ttl);
        }
        const url = `http://${nodeInfo.host}:${nodeInfo.port}/cache/${encodeURIComponent(key)}`;
        await getAxios().put(url, { value, ttl }, { timeout: this.options.timeout || 5000 });
        return true;
      } catch (err) {
        logger.warn(`Node ${nodeId} unavailable for set, trying replica: ${err.message}`);
      }
    }
    throw new Error(`All replicas unavailable for key: ${key}`);
  }

  async delete(key) {
    if (this.directCluster) {
      return this.cluster.delete(key);
    }
    const nodeIds = this._getReplicaNodeIds(key);
    if (!nodeIds || nodeIds.length === 0) throw new Error('No nodes available');

    for (const nodeId of nodeIds) {
      const nodeInfo = this.nodes.get(nodeId);
      if (!nodeInfo) continue;
      try {
        if (nodeInfo.node) {
          return nodeInfo.node.delete(key);
        }
        const url = `http://${nodeInfo.host}:${nodeInfo.port}/cache/${encodeURIComponent(key)}`;
        await getAxios().delete(url, { timeout: this.options.timeout || 5000 });
        return true;
      } catch (err) {
        logger.warn(`Node ${nodeId} unavailable for delete, trying replica: ${err.message}`);
      }
    }
    return false;
  }

  getTargetNode(key) {
    if (this.directCluster) {
      return this.cluster.getTargetNode(key);
    }
    return this.consistentHash.getNode(key);
  }

  getNodeList() {
    if (this.directCluster) {
      return this.cluster.getNodeIds();
    }
    return Array.from(this.nodes.keys());
  }
}

module.exports = CacheClient;

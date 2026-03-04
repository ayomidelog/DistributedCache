'use strict';

const { fnv1a, virtualNodeKey } = require('../utils/hash');

class ConsistentHash {
  constructor(options = {}) {
    this.virtualNodes = options.virtualNodes || 150;
    this.hashFunction = options.hashFunction || fnv1a;
    this.ring = [];
    this.nodeSet = new Set();
  }

  _getHash(key) {
    return this.hashFunction(String(key));
  }

  addNode(nodeId) {
    if (this.nodeSet.has(nodeId)) return;
    this.nodeSet.add(nodeId);
    for (let i = 0; i < this.virtualNodes; i++) {
      const vkey = virtualNodeKey(nodeId, i);
      const hash = this._getHash(vkey);
      this.ring.push({ hash, nodeId });
    }
    this.ring.sort((a, b) => a.hash - b.hash);
  }

  removeNode(nodeId) {
    if (!this.nodeSet.has(nodeId)) return;
    this.nodeSet.delete(nodeId);
    this.ring = this.ring.filter((entry) => entry.nodeId !== nodeId);
  }

  _findIndex(hash) {
    let lo = 0, hi = this.ring.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.ring[mid].hash < hash) lo = mid + 1;
      else hi = mid;
    }
    return lo % this.ring.length;
  }

  getNode(key) {
    if (this.ring.length === 0) return null;
    const hash = this._getHash(key);
    const idx = this._findIndex(hash);
    return this.ring[idx].nodeId;
  }

  getNodes(key, count) {
    if (this.ring.length === 0) return [];
    const hash = this._getHash(key);
    const startIdx = this._findIndex(hash);
    const seen = new Set();
    const result = [];
    for (let i = 0; i < this.ring.length && result.length < count; i++) {
      const idx = (startIdx + i) % this.ring.length;
      const nodeId = this.ring[idx].nodeId;
      if (!seen.has(nodeId)) {
        seen.add(nodeId);
        result.push(nodeId);
      }
    }
    return result;
  }

  getReplicationNodes(key, replicaCount) {
    return this.getNodes(key, replicaCount);
  }

  getNodeList() {
    return Array.from(this.nodeSet);
  }

  getVirtualNodeCount() {
    return this.ring.length;
  }
}

module.exports = ConsistentHash;

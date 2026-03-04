'use strict';

class LRUNode {
  constructor(key, value, ttl = null) {
    this.key = key;
    this.value = value;
    this.expiresAt = ttl ? Date.now() + ttl : null;
    this.prev = null;
    this.next = null;
  }

  isExpired() {
    return this.expiresAt !== null && Date.now() > this.expiresAt;
  }
}

class LRUCache {
  constructor(capacity = 1000) {
    this.capacity = capacity;
    this.map = new Map();
    this.head = new LRUNode(null, null);
    this.tail = new LRUNode(null, null);
    this.head.next = this.tail;
    this.tail.prev = this.head;
    this.stats = { hits: 0, misses: 0, evictions: 0 };
  }

  _addToFront(node) {
    node.next = this.head.next;
    node.prev = this.head;
    this.head.next.prev = node;
    this.head.next = node;
  }

  _removeNode(node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
  }

  _moveToFront(node) {
    this._removeNode(node);
    this._addToFront(node);
  }

  get(key) {
    if (!this.map.has(key)) {
      this.stats.misses++;
      return undefined;
    }
    const node = this.map.get(key);
    if (node.isExpired()) {
      this._removeNode(node);
      this.map.delete(key);
      this.stats.misses++;
      return undefined;
    }
    this._moveToFront(node);
    this.stats.hits++;
    return node.value;
  }

  set(key, value, ttl = null) {
    if (this.map.has(key)) {
      const node = this.map.get(key);
      node.value = value;
      node.expiresAt = ttl ? Date.now() + ttl : null;
      this._moveToFront(node);
    } else {
      if (this.map.size >= this.capacity) {
        const lru = this.tail.prev;
        this._removeNode(lru);
        this.map.delete(lru.key);
        this.stats.evictions++;
      }
      const node = new LRUNode(key, value, ttl);
      this.map.set(key, node);
      this._addToFront(node);
    }
  }

  delete(key) {
    if (!this.map.has(key)) return false;
    const node = this.map.get(key);
    this._removeNode(node);
    this.map.delete(key);
    return true;
  }

  has(key) {
    if (!this.map.has(key)) return false;
    const node = this.map.get(key);
    if (node.isExpired()) {
      this._removeNode(node);
      this.map.delete(key);
      return false;
    }
    return true;
  }

  clear() {
    this.map.clear();
    this.head.next = this.tail;
    this.tail.prev = this.head;
  }

  size() {
    return this.map.size;
  }

  keys() {
    const result = [];
    let current = this.head.next;
    while (current !== this.tail) {
      if (!current.isExpired()) {
        result.push(current.key);
      }
      current = current.next;
    }
    return result;
  }

  getRemainingTTL(key) {
    if (!this.map.has(key)) return null;
    const node = this.map.get(key);
    if (node.expiresAt === null) return null;
    const remaining = node.expiresAt - Date.now();
    return remaining > 0 ? remaining : 0;
  }

  getStats() {
    const total = this.stats.hits + this.stats.misses;
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      evictions: this.stats.evictions,
      hitRate: total > 0 ? this.stats.hits / total : 0,
      size: this.map.size,
      capacity: this.capacity,
    };
  }
}

module.exports = LRUCache;

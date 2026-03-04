'use strict';

/**
 * FNV-1a 32-bit hash function
 */
function fnv1a(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = (hash * 16777619) >>> 0;
  }
  return hash;
}

/**
 * Generate a hash in range [0, max)
 */
function hashInRange(str, max) {
  return fnv1a(str) % max;
}

/**
 * Generate a hash string for virtual node keys
 */
function virtualNodeKey(nodeId, index) {
  return `${nodeId}:vnode:${index}`;
}

module.exports = { fnv1a, hashInRange, virtualNodeKey };

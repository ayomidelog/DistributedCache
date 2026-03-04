'use strict';

const LRUCache = require('../../src/cache/LRUCache');

function zipfSample(numKeys, skew = 1.0) {
  let denom = 0;
  for (let i = 1; i <= numKeys; i++) denom += 1 / Math.pow(i, skew);
  const rand = Math.random();
  let cumulative = 0;
  for (let i = 1; i <= numKeys; i++) {
    cumulative += (1 / Math.pow(i, skew)) / denom;
    if (rand <= cumulative) return i - 1;
  }
  return numKeys - 1;
}

describe('Cache Hit Rate Simulation', () => {
  test('Zipf distribution achieves >= 90% hit rate with top 20% pre-populated', () => {
    const numKeys = 1000;
    const numRequests = 10000;
    const cacheCapacity = 250; // enough to hold top 25%
    const cache = new LRUCache(cacheCapacity);

    // Pre-populate top 20% most popular keys
    for (let i = 0; i < 200; i++) {
      cache.set(`key-${i}`, `value-${i}`);
    }

    let hits = 0;
    let misses = 0;

    for (let r = 0; r < numRequests; r++) {
      const keyIdx = zipfSample(numKeys, 1.5);
      const key = `key-${keyIdx}`;
      const val = cache.get(key);
      if (val !== undefined) {
        hits++;
      } else {
        misses++;
        cache.set(key, `value-${keyIdx}`);
      }
    }

    const hitRate = hits / numRequests;
    if (process.env.CACHE_SIMULATION_LOG) {
      console.log(`Simulation: hits=${hits}, misses=${misses}, hitRate=${(hitRate * 100).toFixed(2)}%`);
    }
    expect(hitRate).toBeGreaterThanOrEqual(0.90);
  });

  test('Cache performance degrades gracefully under uniform distribution', () => {
    const numKeys = 1000;
    const numRequests = 5000;
    const cache = new LRUCache(100); // small cache

    let hits = 0;
    for (let r = 0; r < numRequests; r++) {
      const key = `key-${Math.floor(Math.random() * numKeys)}`;
      const val = cache.get(key);
      if (val !== undefined) {
        hits++;
      } else {
        cache.set(key, `value-${key}`);
      }
    }

    // With uniform distribution and small cache, hit rate should still be > 5%
    const hitRate = hits / numRequests;
    expect(hitRate).toBeGreaterThan(0.05);
  });
});

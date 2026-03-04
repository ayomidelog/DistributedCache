'use strict';

const ConsistentHash = require('../../src/cache/ConsistentHash');

describe('ConsistentHash', () => {
  let hash;

  beforeEach(() => {
    hash = new ConsistentHash({ virtualNodes: 150 });
  });

  test('addNode adds node to ring', () => {
    hash.addNode('node-1');
    expect(hash.getNodeList()).toContain('node-1');
    expect(hash.getVirtualNodeCount()).toBe(150);
  });

  test('removeNode removes node from ring', () => {
    hash.addNode('node-1');
    hash.addNode('node-2');
    hash.removeNode('node-1');
    expect(hash.getNodeList()).not.toContain('node-1');
    expect(hash.getVirtualNodeCount()).toBe(150);
  });

  test('getNode returns consistent result for same key', () => {
    hash.addNode('node-1');
    hash.addNode('node-2');
    hash.addNode('node-3');
    const node1 = hash.getNode('my-key');
    const node2 = hash.getNode('my-key');
    expect(node1).toBe(node2);
  });

  test('getNode returns null when ring is empty', () => {
    expect(hash.getNode('key')).toBeNull();
  });

  test('virtual nodes distribute keys evenly across 5 nodes', () => {
    for (let i = 1; i <= 5; i++) hash.addNode(`node-${i}`);
    const counts = {};
    for (let i = 1; i <= 5; i++) counts[`node-${i}`] = 0;
    for (let i = 0; i < 1000; i++) {
      const node = hash.getNode(`key-${i}`);
      counts[node]++;
    }
    // Each node should get between 10% and 30% of keys
    for (let i = 1; i <= 5; i++) {
      const pct = counts[`node-${i}`] / 1000;
      expect(pct).toBeGreaterThan(0.08);
      expect(pct).toBeLessThan(0.30);
    }
  });

  test('removing 1 of 5 nodes migrates less than 40% of keys', () => {
    for (let i = 1; i <= 5; i++) hash.addNode(`node-${i}`);
    const before = {};
    for (let i = 0; i < 1000; i++) {
      before[`key-${i}`] = hash.getNode(`key-${i}`);
    }
    hash.removeNode('node-3');
    let changed = 0;
    for (let i = 0; i < 1000; i++) {
      if (hash.getNode(`key-${i}`) !== before[`key-${i}`]) changed++;
    }
    expect(changed / 1000).toBeLessThan(0.40);
  });

  test('getReplicationNodes returns correct count of distinct nodes', () => {
    for (let i = 1; i <= 5; i++) hash.addNode(`node-${i}`);
    const nodes = hash.getReplicationNodes('key', 3);
    expect(nodes).toHaveLength(3);
    expect(new Set(nodes).size).toBe(3);
  });

  test('duplicate addNode is idempotent', () => {
    hash.addNode('node-1');
    hash.addNode('node-1');
    expect(hash.getVirtualNodeCount()).toBe(150);
  });
});

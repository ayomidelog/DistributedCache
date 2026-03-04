'use strict';

const CacheCluster = require('../../src/cache/CacheCluster');

describe('CacheCluster Integration', () => {
  let cluster;

  beforeEach(() => {
    cluster = new CacheCluster({ replicaCount: 2, virtualNodes: 150 });
    for (let i = 1; i <= 5; i++) {
      cluster.addNode(`node-${i}`, { capacity: 1000 });
    }
  });

  afterEach(async () => {
    for (const nodeId of cluster.getNodeIds()) {
      const node = cluster.getNode(nodeId);
      if (node) await node.disconnect();
    }
  });

  test('add 5 nodes and verify they are registered', () => {
    expect(cluster.getNodeIds()).toHaveLength(5);
  });

  test('set and get keys across cluster', async () => {
    await cluster.set('key1', 'value1');
    await cluster.set('key2', 'value2');
    await cluster.set('key3', 'value3');
    expect(await cluster.get('key1')).toBe('value1');
    expect(await cluster.get('key2')).toBe('value2');
    expect(await cluster.get('key3')).toBe('value3');
  });

  test('remove a node and data still accessible via replicas', async () => {
    // Set keys so they are replicated across 2 nodes
    const testKeys = [];
    for (let i = 0; i < 20; i++) {
      const key = `test-key-${i}`;
      await cluster.set(key, `value-${i}`);
      testKeys.push(key);
    }

    // Find which node is primary for key-0
    const primaryNode = cluster.getTargetNode('test-key-0');
    await cluster.removeNode(primaryNode);

    // Data should still be accessible from replicas
    let accessible = 0;
    for (const key of testKeys) {
      const val = await cluster.get(key);
      if (val !== undefined) accessible++;
    }
    // Most keys should still be accessible (replicated)
    expect(accessible).toBeGreaterThan(testKeys.length * 0.7);
  });

  test('delete removes key from cluster', async () => {
    await cluster.set('del-key', 'to-delete');
    expect(await cluster.get('del-key')).toBe('to-delete');
    await cluster.delete('del-key');
    expect(await cluster.get('del-key')).toBeUndefined();
  });

  test('cluster stats returns correct structure', async () => {
    await cluster.set('stat-key', 'stat-value');
    const stats = await cluster.getStats();
    expect(stats.nodeCount).toBe(5);
    expect(stats.replicaCount).toBe(2);
    expect(stats.nodes).toHaveLength(5);
    expect(stats.totals).toBeDefined();
  });

  test('has returns true for existing key', async () => {
    await cluster.set('exists', 'yes');
    expect(await cluster.has('exists')).toBe(true);
    expect(await cluster.has('not-exists')).toBe(false);
  });
});

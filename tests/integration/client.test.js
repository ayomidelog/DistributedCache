'use strict';

const CacheCluster = require('../../src/cache/CacheCluster');
const CacheClient = require('../../src/client/CacheClient');

describe('CacheClient Integration', () => {
  let cluster, client;

  beforeEach(() => {
    cluster = new CacheCluster({ replicaCount: 2, virtualNodes: 150 });
    for (let i = 1; i <= 5; i++) {
      cluster.addNode(`node-${i}`, { capacity: 1000 });
    }
    client = new CacheClient(cluster);
  });

  afterEach(async () => {
    for (const nodeId of cluster.getNodeIds()) {
      const node = cluster.getNode(nodeId);
      if (node) await node.disconnect();
    }
  });

  test('client routes get/set to cluster', async () => {
    await client.set('client-key', 'client-value');
    const val = await client.get('client-key');
    expect(val).toBe('client-value');
  });

  test('client delete works', async () => {
    await client.set('del-key', 'val');
    await client.delete('del-key');
    expect(await client.get('del-key')).toBeUndefined();
  });

  test('client uses consistent hashing - same key goes to same node', async () => {
    // With direct node references, test that routing is consistent
    const nodeA = client.getTargetNode('routing-test');
    const nodeB = client.getTargetNode('routing-test');
    expect(nodeA).toBe(nodeB);
  });

  test('client getNodeList returns all nodes', () => {
    const nodes = client.getNodeList();
    expect(nodes).toHaveLength(5);
  });

  test('client can handle multiple keys', async () => {
    const pairs = Array.from({ length: 20 }, (_, i) => [`k${i}`, `v${i}`]);
    for (const [k, v] of pairs) {
      await client.set(k, v);
    }
    for (const [k, v] of pairs) {
      expect(await client.get(k)).toBe(v);
    }
  });

  test('client with direct node references routes correctly', () => {
    const CacheNode = require('../../src/cache/CacheNode');
    const ConsistentHash = require('../../src/cache/ConsistentHash');
    const nodes = [
      { id: 'n1', node: new CacheNode('n1') },
      { id: 'n2', node: new CacheNode('n2') },
      { id: 'n3', node: new CacheNode('n3') },
    ];
    const directClient = new CacheClient(nodes);
    expect(directClient.getTargetNode('any-key')).toBeTruthy();
    expect(['n1', 'n2', 'n3']).toContain(directClient.getTargetNode('any-key'));
  });
});

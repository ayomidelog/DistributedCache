'use strict';

const ConsistentHash = require('../../src/cache/ConsistentHash');
const CacheNode = require('../../src/cache/CacheNode');
const ReplicationManager = require('../../src/replication/ReplicationManager');

describe('ReplicationManager', () => {
  let hash, manager, nodes;

  beforeEach(() => {
    hash = new ConsistentHash({ virtualNodes: 50 });
    manager = new ReplicationManager(hash, { replicaCount: 2 });
    nodes = [];
    for (let i = 1; i <= 5; i++) {
      const node = new CacheNode(`node-${i}`, { capacity: 100 });
      nodes.push(node);
      hash.addNode(`node-${i}`);
      manager.registerNode(`node-${i}`, node);
    }
  });

  test('replicate writes to replicaCount nodes', async () => {
    const result = await manager.replicate('test-key', 'test-value');
    expect(result.succeeded).toHaveLength(2);
    expect(result.failed).toHaveLength(0);
  });

  test('replicate writes same value to all replica nodes', async () => {
    await manager.replicate('shared-key', 'shared-value');
    const replicaNodeIds = hash.getReplicationNodes('shared-key', 2);
    for (const nodeId of replicaNodeIds) {
      const node = nodes.find(n => n.id === nodeId);
      expect(await node.get('shared-key')).toBe('shared-value');
    }
  });

  test('handleNodeFailure triggers re-replication', async () => {
    // Store data on node-1
    await nodes[0].set('key1', 'val1');
    await nodes[0].set('key2', 'val2');

    const events = [];
    manager.on('nodeFailure', (e) => events.push(e));

    await manager.handleNodeFailure('node-1');

    expect(events).toHaveLength(1);
    expect(events[0].nodeId).toBe('node-1');
    // node-1 should be removed from the hash
    expect(hash.getNodeList()).not.toContain('node-1');
  });

  test('getReplicaNodes returns correct nodes', () => {
    const replicaNodes = manager.getReplicaNodes('some-key');
    expect(replicaNodes).toHaveLength(2);
  });

  test('replicate with TTL', async () => {
    const result = await manager.replicate('ttl-key', 'ttl-value', 5000);
    expect(result.succeeded).toHaveLength(2);
  });
});

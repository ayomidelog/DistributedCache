'use strict';

const CacheNode = require('../../src/cache/CacheNode');

describe('CacheNode', () => {
  let node;

  beforeEach(() => {
    node = new CacheNode('test-node', { capacity: 100 });
  });

  test('basic get/set/delete without Redis', async () => {
    await node.set('key1', 'value1');
    expect(await node.get('key1')).toBe('value1');
    await node.delete('key1');
    expect(await node.get('key1')).toBeUndefined();
  });

  test('get returns undefined for missing key', async () => {
    expect(await node.get('nonexistent')).toBeUndefined();
  });

  test('set returns false when node is inactive', async () => {
    node.setStatus('inactive');
    const result = await node.set('key', 'value');
    expect(result).toBe(false);
  });

  test('get returns undefined when node is inactive', async () => {
    await node.set('key', 'value');
    node.setStatus('inactive');
    expect(await node.get('key')).toBeUndefined();
  });

  test('status changes emit statusChange event', () => {
    const events = [];
    node.on('statusChange', (e) => events.push(e));
    node.setStatus('draining');
    node.setStatus('inactive');
    expect(events).toHaveLength(2);
    expect(events[0].to).toBe('draining');
    expect(events[1].to).toBe('inactive');
  });

  test('stats returned correctly', async () => {
    await node.set('a', 1);
    await node.get('a'); // hit
    await node.get('b'); // miss
    const stats = node.getStats();
    expect(stats.nodeId).toBe('test-node');
    expect(stats.status).toBe('active');
    expect(stats.hits).toBe(1);
    expect(stats.misses).toBe(1);
  });

  test('eviction event emitted when cache is full', async () => {
    const smallNode = new CacheNode('small', { capacity: 2 });
    const events = [];
    smallNode.on('eviction', (e) => events.push(e));
    await smallNode.set('a', 1);
    await smallNode.set('b', 2);
    await smallNode.set('c', 3); // should trigger eviction
    expect(events.length).toBeGreaterThan(0);
  });

  test('clear removes all items', async () => {
    await node.set('a', 1);
    await node.set('b', 2);
    await node.clear();
    expect(await node.get('a')).toBeUndefined();
    expect(await node.get('b')).toBeUndefined();
  });

  test('keys returns all stored keys', async () => {
    await node.set('key1', 'v1');
    await node.set('key2', 'v2');
    const keys = await node.keys();
    expect(keys).toContain('key1');
    expect(keys).toContain('key2');
  });

  test('has returns true for existing key', async () => {
    await node.set('x', 42);
    expect(await node.has('x')).toBe(true);
    expect(await node.has('y')).toBe(false);
  });
});

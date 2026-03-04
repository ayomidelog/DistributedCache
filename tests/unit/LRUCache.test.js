'use strict';

const LRUCache = require('../../src/cache/LRUCache');

describe('LRUCache', () => {
  let cache;

  beforeEach(() => {
    cache = new LRUCache(3);
  });

  test('basic set and get', () => {
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.get('a')).toBe(1);
    expect(cache.get('b')).toBe(2);
  });

  test('returns undefined for missing key', () => {
    expect(cache.get('missing')).toBeUndefined();
  });

  test('delete removes key', () => {
    cache.set('a', 1);
    expect(cache.delete('a')).toBe(true);
    expect(cache.get('a')).toBeUndefined();
  });

  test('delete returns false for missing key', () => {
    expect(cache.delete('nonexistent')).toBe(false);
  });

  test('evicts LRU item when at capacity', () => {
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    // Access 'a' to make it recently used
    cache.get('a');
    // Add 'd' - should evict 'b' (LRU)
    cache.set('d', 4);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
    expect(cache.get('d')).toBe(4);
  });

  test('eviction count is tracked', () => {
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    cache.set('d', 4); // evicts 'a'
    expect(cache.getStats().evictions).toBe(1);
  });

  test('TTL expiry', async () => {
    cache.set('temp', 'value', 50); // 50ms TTL
    expect(cache.get('temp')).toBe('value');
    await new Promise(r => setTimeout(r, 100));
    expect(cache.get('temp')).toBeUndefined();
  });

  test('stats tracking - hits and misses', () => {
    cache.set('a', 1);
    cache.get('a'); // hit
    cache.get('a'); // hit
    cache.get('b'); // miss
    const stats = cache.getStats();
    expect(stats.hits).toBe(2);
    expect(stats.misses).toBe(1);
    expect(stats.hitRate).toBeCloseTo(2/3, 2);
  });

  test('clear removes all items', () => {
    cache.set('a', 1);
    cache.set('b', 2);
    cache.clear();
    expect(cache.size()).toBe(0);
    expect(cache.get('a')).toBeUndefined();
  });

  test('size returns correct count', () => {
    expect(cache.size()).toBe(0);
    cache.set('a', 1);
    cache.set('b', 2);
    expect(cache.size()).toBe(2);
  });

  test('keys returns all non-expired keys', () => {
    cache.set('a', 1);
    cache.set('b', 2);
    const keys = cache.keys();
    expect(keys).toContain('a');
    expect(keys).toContain('b');
  });

  test('has returns true for existing key', () => {
    cache.set('a', 1);
    expect(cache.has('a')).toBe(true);
  });

  test('has returns false for expired key', async () => {
    cache.set('a', 1, 50);
    await new Promise(r => setTimeout(r, 100));
    expect(cache.has('a')).toBe(false);
  });

  test('update existing key moves to front', () => {
    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);
    cache.set('a', 10); // update 'a'
    cache.set('d', 4); // should evict 'b' not 'a'
    expect(cache.get('a')).toBe(10);
    expect(cache.get('b')).toBeUndefined();
  });
});

'use strict';

const EventEmitter = require('events');

class MetricsCollector extends EventEmitter {
  constructor(options = {}) {
    super();
    this.windowSize = options.windowSize || 60000;
    this.metrics = {
      requests: [],
      latencies: [],
      errors: 0,
    };
    this.startTime = Date.now();
  }

  recordRequest(type, latencyMs, hit = false) {
    const now = Date.now();
    this.metrics.requests.push({ type, latencyMs, hit, timestamp: now });
    this.metrics.latencies.push({ latencyMs, timestamp: now });
    this._cleanup(now);
  }

  recordError() {
    this.metrics.errors++;
  }

  _cleanup(now) {
    const cutoff = now - this.windowSize;
    this.metrics.requests = this.metrics.requests.filter(r => r.timestamp > cutoff);
    this.metrics.latencies = this.metrics.latencies.filter(l => l.timestamp > cutoff);
  }

  getMetrics() {
    const now = Date.now();
    this._cleanup(now);
    const requests = this.metrics.requests;
    const total = requests.length;
    const hits = requests.filter(r => r.hit).length;
    const latencies = this.metrics.latencies.map(l => l.latencyMs);
    const avgLatency = latencies.length > 0
      ? latencies.reduce((a, b) => a + b, 0) / latencies.length
      : 0;
    const sortedLatencies = [...latencies].sort((a, b) => a - b);
    const p99 = sortedLatencies.length > 0
      ? sortedLatencies[Math.floor(sortedLatencies.length * 0.99)]
      : 0;
    return {
      totalRequests: total,
      hitRate: total > 0 ? hits / total : 0,
      avgLatencyMs: avgLatency,
      p99LatencyMs: p99,
      errors: this.metrics.errors,
      uptime: Date.now() - this.startTime,
    };
  }

  reset() {
    this.metrics = { requests: [], latencies: [], errors: 0 };
    this.startTime = Date.now();
  }
}

module.exports = MetricsCollector;

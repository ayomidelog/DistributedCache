module.exports = {
  cluster: {
    nodeCount: 5,
    replicaCount: 3,
    virtualNodes: 200,
  },
  cache: {
    defaultCapacity: 10000,
    defaultTTL: 86400000,
  },
  server: {
    basePort: 3001,
  },
  monitoring: {
    healthCheckInterval: 10000,
  },
};

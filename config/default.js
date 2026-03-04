module.exports = {
  cluster: {
    nodeCount: 5,
    replicaCount: 2,
    virtualNodes: 150,
  },
  cache: {
    defaultCapacity: 1000,
    defaultTTL: 3600000,
  },
  server: {
    basePort: 3001,
  },
  monitoring: {
    healthCheckInterval: 5000,
  },
};


// PM2 process definition for the PetsMandi API.
// Start with: pm2 start deploy/ecosystem.config.cjs

module.exports = {
  apps: [
    {
      name: 'petsmandi-api',
      cwd: './server',
      script: 'server.js',

      // Use one process initially.
      // Socket.IO and in-memory login counters are not cluster-safe.
      instances: 1,
      exec_mode: 'fork',

      max_memory_restart: '300M',

      env: {
        NODE_ENV: 'production'
      },

      autorestart: true,
      restart_delay: 3000,
      time: true
    }
  ]
};

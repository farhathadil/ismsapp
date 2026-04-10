module.exports = {
  apps: [
    {
      name: 'isms-tracker-api',
      cwd: '/opt/isms-tracker/backend',
      script: 'dist/server.js',
      interpreter: '/usr/local/bin/node',
      env: {
        NODE_ENV: 'production',
      },
      autorestart: true,
      max_restarts: 10,
    },
  ],
};

process.on('unhandledRejection', (err) => {
  console.error('Background error (server kept running):', err && (err.code || err.message));
});

const env = require('./config/env');
const app = require('./app');
const expiryJob = require('./services/expiryJob');

app.listen(env.PORT, () => {
  console.log(`LoadNest API listening on :${env.PORT}`);
  expiryJob.start();
});
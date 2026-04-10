import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { startCronJobs } from './cron/jobs.js';
import { app } from './app.js';

async function bootstrap() {
  await fs.mkdir(path.join(process.cwd(), 'uploads-temp'), { recursive: true });
  await fs.mkdir(env.UPLOAD_ROOT, { recursive: true });
  await pool.query('SELECT 1');

  app.listen(env.PORT, env.HOST, () => {
    console.log(`ISMS tracker API running on ${env.HOST}:${env.PORT}`);
  });
  startCronJobs();
}

bootstrap().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});

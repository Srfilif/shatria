import 'reflect-metadata';
import fs from 'node:fs';
import path from 'node:path';

const envFile = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(envFile)) {
  try {
    process.loadEnvFile(envFile);
  } catch (error) {
    console.warn(`[api] could not load ${envFile}`, error);
  }
}

async function main(): Promise<void> {
  const { createApiApplication } = await import('./bootstrap');
  const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
  const app = await createApiApplication();
  await app.listen(port);
  console.log(`[api] listening on http://localhost:${port}`);
}

main().catch(error => {
  console.error('[api] failed to start', error);
  process.exit(1);
});

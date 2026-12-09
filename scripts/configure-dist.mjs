import { access, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { readRuntimeConfig } from '../src/config/runtime.js';

try {
  const { values } = parseArgs({ options: {
    env: { type: 'string' },
    api: { type: 'string' },
    name: { type: 'string', default: 'Fulfillment Management' },
    'log-level': { type: 'string' },
    'api-timeout-seconds': { type: 'string' },
    'api-long-timeout-seconds': { type: 'string' },
  } });
  if (!values.env || !values.api) {
    throw new Error('Usage: npm run configure -- --env <local|uat|production> --api <API URL> [--name <app name>] [--log-level <debug|info|warn|error>] [--api-timeout-seconds 30] [--api-long-timeout-seconds 120]');
  }
  const config = readRuntimeConfig({ APP_ENV: values.env, API_BASE_URL: values.api, APP_NAME: values.name, LOG_LEVEL: values['log-level'],
    API_TIMEOUT_SECONDS: values['api-timeout-seconds'] === undefined ? undefined : Number(values['api-timeout-seconds']),
    API_LONG_TIMEOUT_SECONDS: values['api-long-timeout-seconds'] === undefined ? undefined : Number(values['api-long-timeout-seconds']) });
  await access(new URL('../dist/index.html', import.meta.url));
  await writeFile(new URL('../dist/config.js', import.meta.url), `// Runtime configuration for this deployment.\nwindow.__RUNTIME_CONFIG__ = ${JSON.stringify(config, null, 2)};\n`, 'utf8');
  console.log(`Configured dist/config.js for ${config.APP_ENV}: ${config.API_BASE_URL}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

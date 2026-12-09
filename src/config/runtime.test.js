import { afterEach, describe, expect, it, vi } from 'vitest';
import { readRuntimeConfig } from './runtime';

const config = { APP_ENV: 'local', API_BASE_URL: 'https://localhost:7066', APP_NAME: 'Fulfillment Management' };
const local = { hostname: 'localhost' };
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('runtime configuration', () => {
  it('uses runtime settings despite conflicting build variables', async () => {
    const original = window.__RUNTIME_CONFIG__;
    window.__RUNTIME_CONFIG__ = { APP_ENV: 'uat', API_BASE_URL: 'https://api.example.test/base///', APP_NAME: 'UAT workspace' };
    vi.stubEnv('VITE_API_BASE_URL', 'https://wrong-api.example.test');
    vi.stubEnv('VITE_APP_NAME', 'Wrong name');
    try {
      vi.resetModules();
      const { API_ENDPOINTS } = await import('./api');
      const { APP_CONFIG } = await import('./app');
      expect(API_ENDPOINTS.AUTH.LOGIN).toBe('https://api.example.test/base/User/login');
      expect(APP_CONFIG).toMatchObject({ NAME: 'UAT workspace', ENVIRONMENT: 'uat', LOG_LEVEL: 'info' });
    } finally { window.__RUNTIME_CONFIG__ = original; }
  });
  it('allows a local backend when the frontend is opened locally', () => {
    expect(readRuntimeConfig(config, local)).toMatchObject({ API_BASE_URL: 'https://localhost:7066', LOG_LEVEL: 'debug' });
  });
  it('defaults and configures request timeouts independently of session durations', () => {
    expect(readRuntimeConfig(config, local)).toMatchObject({ API_TIMEOUT_SECONDS: 30, API_LONG_TIMEOUT_SECONDS: 120 });
    expect(readRuntimeConfig({ ...config, API_TIMEOUT_SECONDS: 45, API_LONG_TIMEOUT_SECONDS: 180 }, local))
      .toMatchObject({ API_TIMEOUT_SECONDS: 45, API_LONG_TIMEOUT_SECONDS: 180 });
  });
  it.each([0, -1, 1.5, 601, '30', null])('rejects an invalid request timeout: %j', value => {
    for (const key of ['API_TIMEOUT_SECONDS', 'API_LONG_TIMEOUT_SECONDS']) {
      expect(() => readRuntimeConfig({ ...config, [key]: value }, local)).toThrow(key);
    }
  });
  it.each([null, {}, { ...config, APP_ENV: 'staging' }, { ...config, API_BASE_URL: '' },
    { ...config, API_BASE_URL: '/api' }, { ...config, API_BASE_URL: 'ftp://api.example.test' },
    { ...config, APP_NAME: ' ' }, { ...config, LOG_LEVEL: 'silent' },
    { ...config, API_BASE_URL: 'https://user:pass@api.example.test' }])('rejects incomplete or invalid configuration: %j', value => {
    expect(() => readRuntimeConfig(value, local)).toThrow();
  });
  it.each(['uat', 'production'])('rejects loopback API URLs in %s', environment => {
    for (const url of ['https://localhost:7066', 'http://127.0.0.1:7066', 'http://[::1]:7066', 'http://app.localhost:7066']) {
      expect(() => readRuntimeConfig({ ...config, APP_ENV: environment, API_BASE_URL: url }, local)).toThrow(/localhost/);
    }
  });
  it('blocks an unchanged local config when the frontend is deployed remotely', () => {
    expect(() => readRuntimeConfig(config, { hostname: 'fulfillment.example.test' })).toThrow(/localhost/);
  });
  it('allows a reachable local API over the LAN', () => {
    expect(readRuntimeConfig({ ...config, API_BASE_URL: 'http://192.168.1.20:7066' }, { hostname: '192.168.1.20' }).APP_ENV).toBe('local');
  });
});

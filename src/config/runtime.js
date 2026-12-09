const environments = ['local', 'uat', 'production'];
const logLevels = ['debug', 'info', 'warn', 'error'];
function timeoutSeconds(config, key, fallback) {
  const value = config[key] === undefined ? fallback : config[key];
  if (!Number.isInteger(value) || value < 1 || value > 600) {
    throw new Error(`${key} ใน config.js ต้องเป็นจำนวนเต็มระหว่าง 1 ถึง 600 วินาที`);
  }
  return value;
}
const isLoopback = hostname => hostname === 'localhost' || hostname.endsWith('.localhost')
  || /^127\./.test(hostname) || hostname === '[::1]' || hostname === '::1';

export function readRuntimeConfig(config = globalThis.window?.__RUNTIME_CONFIG__, location = globalThis.location) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('ไม่พบการตั้งค่าระบบ กรุณาตรวจสอบไฟล์ config.js');
  }
  const environment = String(config.APP_ENV || '').trim().toLowerCase();
  if (!environments.includes(environment)) throw new Error('APP_ENV ใน config.js ต้องเป็น local, uat หรือ production');
  const apiBaseUrl = typeof config.API_BASE_URL === 'string' ? config.API_BASE_URL.trim().replace(/\/+$/, '') : '';
  let api;
  try { api = new URL(apiBaseUrl); } catch { throw new Error('กรุณาระบุ API_BASE_URL ที่ถูกต้องใน config.js'); }
  if (!['http:', 'https:'].includes(api.protocol) || api.username || api.password || api.search || api.hash) {
    throw new Error('API_BASE_URL ใน config.js ต้องเป็น URL แบบ HTTP/HTTPS โดยไม่มี credentials, query หรือ hash');
  }
  if (isLoopback(api.hostname) && (environment !== 'local' || (location?.hostname && !isLoopback(location.hostname)))) {
    throw new Error('config.js ยังชี้ API ไป localhost กรุณากำหนด API URL ของ server นี้');
  }
  const name = typeof config.APP_NAME === 'string' ? config.APP_NAME.trim() : '';
  if (!name) throw new Error('กรุณาระบุ APP_NAME ใน config.js');
  const logLevel = String(config.LOG_LEVEL || (environment === 'local' ? 'debug' : 'info')).trim().toLowerCase();
  if (!logLevels.includes(logLevel)) throw new Error('LOG_LEVEL ใน config.js ต้องเป็น debug, info, warn หรือ error');
  return Object.freeze({ APP_ENV: environment, API_BASE_URL: apiBaseUrl, APP_NAME: name, LOG_LEVEL: logLevel,
    API_TIMEOUT_SECONDS: timeoutSeconds(config, 'API_TIMEOUT_SECONDS', 30),
    API_LONG_TIMEOUT_SECONDS: timeoutSeconds(config, 'API_LONG_TIMEOUT_SECONDS', 120) });
}

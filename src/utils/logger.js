import { API_BASE_URL, API_TIMEOUT_MS } from '../config/api';
import { APP_CONFIG } from '../config/app';
import { withRequestTimeout } from '../api/requestTimeout';

const LOG_LEVELS = Object.freeze({ debug: 10, info: 20, warn: 30, error: 40 });
const SENSITIVE_KEY_PATTERN = /authorization|cookie|password|passwd|secret|token|credential|customer|email|phone|address|remark|search/i;
const configuredLevel = APP_CONFIG.LOG_LEVEL;
const minimumLevel = LOG_LEVELS[configuredLevel] || LOG_LEVELS.debug;
const IMPORTANT_EVENTS = new Set([
  'auth.login_succeeded',
  'auth.logout',
  'orders.completion_succeeded',
  'orders.cancellation_succeeded',
  'pick_list.generation_succeeded',
  'pick_list.reprint_ready',
  'pick_list.revised_reprint_ready',
  'shipping_label.generation_succeeded',
  'shipping_label.reprint_ready',
]);

const createId = prefix => {
  const value = globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${value}`;
};
const sessionId = createId('web');
const logEndpoint = `${API_BASE_URL}/api/frontend-logs`;
const pending = [];
let flushTimer;
let sending = false;

const getUser = () => {
  try {
    const user = JSON.parse(localStorage.getItem('currentUser') || 'null');
    return {
      userId: Number.isSafeInteger(user?.user_id) && user.user_id > 0 ? user.user_id : null,
      username: typeof user?.username === 'string' ? user.username : null,
    };
  } catch {
    return { userId: null, username: null };
  }
};

const flushLogs = async () => {
  if (sending || !pending.length) return;
  sending = true;
  const batch = pending.splice(0, 20);
  try {
    const response = await withRequestTimeout(undefined, API_TIMEOUT_MS, signal => fetch(logEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
      keepalive: true,
      signal,
    }));
    if (response.status === 429 || response.status >= 500) pending.unshift(...batch);
  } catch {
    pending.unshift(...batch);
  } finally {
    sending = false;
    if (pending.length > 200) pending.splice(0, pending.length - 200);
    if (pending.length) scheduleFlush(5_000);
  }
};

const scheduleFlush = delay => {
  if (flushTimer || typeof window === 'undefined') return;
  flushTimer = window.setTimeout(() => {
    flushTimer = undefined;
    void flushLogs();
  }, delay);
};

const sanitize = (value, seen = new WeakSet()) => {
  if (value instanceof Error) return { name: value.name, message: value.message, stack: value.stack };
  if (value === null || value === undefined || typeof value !== 'object') return value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  if (Array.isArray(value)) return value.slice(0, 50).map(item => sanitize(item, seen));
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [
    key,
    SENSITIVE_KEY_PATTERN.test(key) ? '[REDACTED]' : sanitize(item, seen),
  ]));
};

const write = (level, event, context = {}) => {
  if (LOG_LEVELS[level] < minimumLevel) return;
  const user = getUser();
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    sessionId,
    ...user,
    context: sanitize(context),
  };
  const output = console[level] || console.log;
  output(`[${level.toUpperCase()}] ${event}`, entry);
  if (typeof window !== 'undefined' && (LOG_LEVELS[level] >= LOG_LEVELS.warn || IMPORTANT_EVENTS.has(event))) {
    pending.push(entry);
    if (pending.length > 200) pending.shift();
    scheduleFlush(pending.length >= 20 ? 0 : 2_000);
  }
};

export const logger = {
  debug: (event, context) => write('debug', event, context),
  info: (event, context) => write('info', event, context),
  warn: (event, context) => write('warn', event, context),
  error: (event, error, context = {}) => write('error', event, { ...context, error }),
  createRequestId: () => createId('req'),
};

export const registerGlobalErrorLogging = () => {
  if (typeof window === 'undefined') return;
  window.addEventListener('pagehide', () => {
    if (!pending.length || !navigator.sendBeacon) return;
    const batch = pending.splice(0, 20);
    const payload = new Blob([JSON.stringify(batch)], { type: 'application/json' });
    if (!navigator.sendBeacon(logEndpoint, payload)) pending.unshift(...batch);
  });
  window.addEventListener('error', event => logger.error('app.unhandled_error', event.error || new Error(event.message), {
    source: event.filename,
    line: event.lineno,
    column: event.colno,
  }));
  window.addEventListener('unhandledrejection', event => logger.error(
    'app.unhandled_promise_rejection',
    event.reason instanceof Error ? event.reason : new Error(String(event.reason)),
  ));
};

import { logger } from '../utils/logger';
import { expireSession, SESSION_EXPIRED_MESSAGE, ABSOLUTE_EXPIRED_CODE, requireReauthentication, requiresReauthentication } from '../utils/session';
import { createApiError } from './error';
import { API_TIMEOUT_MS } from '../config/api';
import { withRequestTimeout } from './requestTimeout';

const getRequestMetadata = (input, init = {}) => {
  const rawUrl = typeof input === 'string' ? input : input?.url || '';
  let path = rawUrl;
  try {
    path = new URL(rawUrl, globalThis.location?.origin || 'http://localhost').pathname;
  } catch {
    path = String(rawUrl).split('?')[0];
  }
  path = path
    .replace(/(\/api\/reports\/pick-lists)\/[^/]+$/, '$1/:id')
    .replace(/(\/api\/reports\/shipping-labels)\/[^/]+$/, '$1/:id');
  return { method: String(init.method || 'GET').toUpperCase(), path };
};

export async function fetchApi(input, init, readResponse = response => response) {
  const { auth = true, timeoutMs = API_TIMEOUT_MS, ...requestInit } = init || {};
  const requestId = logger.createRequestId();
  const startedAt = performance.now();
  const request = getRequestMetadata(input, requestInit);
  const callerSignal = requestInit.signal ?? (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined);
  const headers = new Headers(requestInit.headers || (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined));
  headers.set('X-Request-ID', requestId);
  const token = localStorage.getItem('token');
  if (auth && token && !headers.has('Authorization')) headers.set('Authorization', 'Bearer ' + token);
  const requestToken = /^Bearer\s+(.+)$/i.exec(headers.get('Authorization') || '')?.[1];
  if (auth && requiresReauthentication(requestToken)) {
    requireReauthentication(requestToken);
    throw Object.assign(new Error('กรุณายืนยันรหัสผ่านเพื่อทำงานต่อ'), { status: 401, code: ABSOLUTE_EXPIRED_CODE });
  }
  logger.debug('api.request_started', { requestId, ...request });
  try {
    return await withRequestTimeout(callerSignal, timeoutMs, async signal => {
      const response = await fetch(input, { ...requestInit, headers, signal });
      signal.throwIfAborted();
      const context = {
        requestId,
        ...request,
        status: response.status,
        ok: response.ok,
        durationMs: Math.round(performance.now() - startedAt),
      };
      if (response.ok) logger.info('api.request_completed', context);
      else logger.warn('api.request_rejected', context);
      if (auth && response.status === 401) {
        // Integrations can relay an upstream seller's 401. Only the backend's
        // session rejection should sign the warehouse user out in that case.
        const integrationRequest = request.path.includes('/integrations/');
        const body = await response.clone().json().catch(() => null);
        signal.throwIfAborted();
        const sessionRejection = ['session_invalid', 'session_idle_expired', ABSOLUTE_EXPIRED_CODE].includes(body?.code);
        if (!integrationRequest || sessionRejection || body?.message === SESSION_EXPIRED_MESSAGE) {
          if (body?.code === ABSOLUTE_EXPIRED_CODE) requireReauthentication(requestToken, body.session);
          else expireSession(requestToken);
          throw createApiError(response, SESSION_EXPIRED_MESSAGE, body);
        }
      }
      const result = await readResponse(response);
      signal.throwIfAborted();
      return result;
    });
  } catch (error) {
    if (error.status) throw error;
    const context = {
      requestId,
      ...request,
      durationMs: Math.round(performance.now() - startedAt),
      aborted: error?.name === 'AbortError',
    };
    if (error?.code === 'request_timeout') logger.warn('api.request_timed_out', { ...context, timeoutMs });
    else if (error?.name === 'AbortError') logger.debug('api.request_aborted', context);
    else logger.error('api.request_failed', error, context);
    if (error instanceof TypeError) {
      throw new Error(
        'ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง หากยังพบปัญหา โปรดติดต่อผู้ดูแลระบบ',
        { cause: error },
      );
    }

    throw error;
  }
}



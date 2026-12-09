export const SESSION_EXPIRED_EVENT = 'fulfillment:session-expired';
export const SESSION_EXPIRED_MESSAGE = 'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่';
export const SESSION_TIMING_EVENT = 'fulfillment:session-timing';
export const SESSION_REAUTH_EVENT = 'fulfillment:session-reauthentication';
export const SESSION_UPDATED_EVENT = 'fulfillment:session-updated';
export const ABSOLUTE_EXPIRED_CODE = 'session_absolute_expired';

export function getSessionTiming() {
  try {
    const saved = JSON.parse(localStorage.getItem('sessionInfo'));
    return saved?.token === localStorage.getItem('token') ? saved : null;
  } catch { return null; }
}

export function saveSessionTiming(token, timing) {
  if (!timing || localStorage.getItem('token') !== token) return;
  const absolute = Date.parse(timing.absoluteExpiresAt);
  const idle = Date.parse(timing.idleExpiresAt);
  const server = Date.parse(timing.serverTime);
  if (![absolute, idle, server].every(Number.isFinite)) return;
  // Ignore responses that arrive out of order.
  const previous = getSessionTiming();
  if (previous && previous.serverTime > server) return;
  localStorage.setItem('sessionInfo', JSON.stringify({ token, absolute, idle, serverTime: server,
    offset: server - Date.now(), idleTimeout: timing.idleTimeoutSeconds * 1000,
    absoluteTimeout: Number.isFinite(timing.absoluteTimeoutSeconds) && timing.absoluteTimeoutSeconds > 0
      ? timing.absoluteTimeoutSeconds * 1000 : previous?.absoluteTimeout ?? null,
    idleWarning: timing.idleWarningSeconds * 1000, absoluteWarning: timing.absoluteWarningSeconds * 1000 }));
  window.dispatchEvent(new Event(SESSION_TIMING_EVENT));
}

export function requiresReauthentication(token = localStorage.getItem('token')) {
  const timing = getSessionTiming();
  return Boolean(token && timing?.token === token && (localStorage.getItem('reauthenticationToken') === token
    || Date.now() + timing.offset >= timing.absolute));
}

export function requireReauthentication(token, timing) {
  if (!token || localStorage.getItem('token') !== token) return false;
  saveSessionTiming(token, timing);
  localStorage.setItem('reauthenticationToken', token);
  window.dispatchEvent(new Event(SESSION_REAUTH_EVENT));
  return true;
}

export function clearSession() {
  localStorage.removeItem('token');
  localStorage.removeItem('currentUser');
  localStorage.removeItem('sessionInfo');
  localStorage.removeItem('sessionActivity');
  localStorage.removeItem('reauthenticationToken');
}

export function expireSession(requestToken) {
  // A late rejection from a previous login must not clear a newer session.
  if (!requestToken || localStorage.getItem('token') !== requestToken) return false;
  clearSession();
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  return true;
}

import { API_ENDPOINTS } from '../config';
import { fetchApi } from './client';
import { requestJson } from './request';
import { logger } from '../utils/logger';
import { clearSession, expireSession, saveSessionTiming, SESSION_UPDATED_EVENT } from '../utils/session';
import { objectOf, optional, textFields, isPositiveInteger, isNonEmptyString, isCount, isDateString } from './validation';

const sessionTiming = objectOf({ serverTime: isDateString, idleExpiresAt: isDateString, absoluteExpiresAt: isDateString,
  idleTimeoutSeconds: isPositiveInteger, absoluteTimeoutSeconds: optional(isPositiveInteger),
  idleWarningSeconds: isCount, absoluteWarningSeconds: isCount });
const profileFields = { user_id: isPositiveInteger, username: isNonEmptyString, role: isNonEmptyString,
  ...textFields(['first_name', 'last_name', 'email', 'name']), session: sessionTiming };
const profile = objectOf(profileFields);
const issuedSession = objectOf({ ...profileFields, token: isNonEmptyString });

/**
 * เรียก API เพื่อ login
 * @param {string} username
 * @param {string} password
 * @returns {Promise<object>} Issued session and user profile.
 */
export async function login(username, password) {
  const data = await requestJson(API_ENDPOINTS.AUTH.LOGIN, {
    auth: false,
    method: 'POST',
    json: { username, password },
    errorMessage: 'Login failed',
    validate: issuedSession,
  });

  localStorage.setItem('currentUser', JSON.stringify(data));
  if (data.token) localStorage.setItem('token', data.token);
  else localStorage.removeItem('token');
  localStorage.removeItem('sessionInfo');
  localStorage.removeItem('sessionActivity');
  localStorage.removeItem('reauthenticationToken');
  saveSessionTiming(data.token, data.session);

  return data;
}

/**
 * Logout — ลบ token ออก
 */
export function logout() {
  if (getToken()) void fetchApi(API_ENDPOINTS.AUTH.LOGOUT, { auth: false, method: 'POST', headers: { Authorization: `Bearer ${getToken()}` } }).catch(() => {});
  clearSession();
}

export function expireInactiveSession(token) {
  if (getToken() !== token) return;
  void fetchApi(API_ENDPOINTS.AUTH.LOGOUT, { auth: false, method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  expireSession(token);
}

/**
 * ดึง token ที่เก็บไว้
 * @returns {string|null}
 */
export function getToken() {
  return localStorage.getItem('token');
}

export function getCurrentUser() {
  const value = localStorage.getItem('currentUser');
  if (!value) return null;

  try {
    return JSON.parse(value);
  } catch {
    logger.warn('auth.session_invalid', { reason: 'invalid_saved_user' });
    localStorage.removeItem('currentUser');
    return null;
  }
}

export async function refreshCurrentUser(signal) {
  const token = getToken();
  const user = await requestJson(API_ENDPOINTS.AUTH.ME, {
    signal, errorMessage: 'ไม่สามารถตรวจสอบสิทธิ์ได้ กรุณาลองใหม่',
    validate: profile,
  });
  if (signal?.aborted || getToken() !== token) throw new DOMException('Session check cancelled', 'AbortError');
  localStorage.setItem('currentUser', JSON.stringify(user));
  saveSessionTiming(token, user.session);
  return user;
}

export async function recordActivity() {
  const token = getToken();
  const data = await requestJson(API_ENDPOINTS.AUTH.ACTIVITY, {
    method: 'POST', errorMessage: 'ไม่สามารถต่อเวลาใช้งานได้ กรุณาลองใหม่',
    validate: objectOf({ session: sessionTiming }),
  });
  saveSessionTiming(token, data.session);
  return data;
}

export async function reauthenticate(password) {
  const token = getToken();
  let data;
  try {
    data = await requestJson(API_ENDPOINTS.AUTH.REAUTHENTICATE, {
      auth: false, method: 'POST', headers: { Authorization: `Bearer ${token}` },
      json: { password }, allowEmpty: true,
      errorMessage: 'ไม่สามารถยืนยันรหัสผ่านได้ กรุณาลองใหม่',
      validate: issuedSession,
    });
  } catch (error) {
    if (error.code === 'session_idle_expired' || error.code === 'session_invalid') expireSession(token);
    throw error;
  }
  if (getToken() !== token) throw new DOMException('Session changed', 'AbortError');
  localStorage.setItem('token', data.token);
  localStorage.setItem('currentUser', JSON.stringify(data));
  localStorage.removeItem('reauthenticationToken');
  localStorage.removeItem('sessionActivity');
  localStorage.removeItem('sessionInfo');
  saveSessionTiming(data.token, data.session);
  window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: data }));
  return data;
}

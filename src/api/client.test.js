import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchApi } from './client';
import { SESSION_EXPIRED_EVENT, SESSION_EXPIRED_MESSAGE, SESSION_REAUTH_EVENT } from '../utils/session';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'req-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

beforeEach(() => localStorage.clear());

describe('fetchApi', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns the original response when the request succeeds', async () => {
    const response = new Response('{}', { status: 200 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    await expect(fetchApi('/Order')).resolves.toBe(response);
    const options = fetch.mock.calls[0][1];
    expect(options.headers.get('X-Request-ID')).toMatch(/^req-/);
  });

  it('converts a browser network error to a user-friendly message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchApi('/Order')).rejects.toThrow(
      'ไม่สามารถเชื่อมต่อระบบได้ กรุณาลองใหม่อีกครั้ง หากยังพบปัญหา โปรดติดต่อผู้ดูแลระบบ',
    );
  });

  it('does not hide non-network errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected failure')));
    await expect(fetchApi('/Order')).rejects.toThrow('Unexpected failure');
  });

  it('clears an expired session and retains status when the response is not JSON', async () => {
    localStorage.setItem('token', 'expired');
    localStorage.setItem('currentUser', '{}');
    const expired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    try {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Unauthorized', { status: 401 })));
      await expect(fetchApi('/Order')).rejects.toMatchObject({ status: 401, message: SESSION_EXPIRED_MESSAGE });
      expect(localStorage.getItem('token')).toBeNull();
      expect(localStorage.getItem('currentUser')).toBeNull();
      expect(expired).toHaveBeenCalledOnce();
      expect(fetch).toHaveBeenCalledOnce();
    } finally { window.removeEventListener(SESSION_EXPIRED_EVENT, expired); }
  });

  it('emits only one expiry notification for simultaneous rejected requests', async () => {
    localStorage.setItem('token', 'expired');
    const expired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    try {
      vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('{}', { status: 401 })));
      const results = await Promise.allSettled([fetchApi('/Order'), fetchApi('/api/reports/pick-lists/PL-1')]);
      expect(results.every(result => result.status === 'rejected' && result.reason.status === 401)).toBe(true);
      expect(expired).toHaveBeenCalledOnce();
    } finally { window.removeEventListener(SESSION_EXPIRED_EVENT, expired); }
  });

  it('does not invalidate a newer login when an old request returns 401', async () => {
    localStorage.setItem('token', 'old');
    let resolve;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise(done => { resolve = done; })));
    const result = fetchApi('/Order');
    localStorage.setItem('token', 'new');
    localStorage.setItem('currentUser', '{"username":"new-user"}');
    resolve(new Response('{}', { status: 401 }));
    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(localStorage.getItem('token')).toBe('new');
    expect(JSON.parse(localStorage.getItem('currentUser')).username).toBe('new-user');
  });

  it('keeps the session on a permissions rejection', async () => {
    localStorage.setItem('token', 'valid');
    const response = new Response('{}', { status: 403 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    await expect(fetchApi('/api/user-management')).resolves.toBe(response);
    expect(localStorage.getItem('token')).toBe('valid');
  });

  it('keeps the warehouse session when Amaze rejects seller authentication', async () => {
    localStorage.setItem('token', 'valid');
    const response = new Response('{"succeeded":false,"message":"Seller token expired"}', { status: 401 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));
    await expect(fetchApi('/integrations/amaze/orders')).resolves.toBe(response);
    expect((await response.json()).message).toBe('Seller token expired');
    expect(localStorage.getItem('token')).toBe('valid');
  });

  it('expires the warehouse session when an integration request is rejected by the backend session filter', async () => {
    localStorage.setItem('token', 'expired');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: SESSION_EXPIRED_MESSAGE }), { status: 401 })));
    await expect(fetchApi('/integrations/orders/channels')).rejects.toMatchObject({ status: 401, message: SESSION_EXPIRED_MESSAGE });
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('requests password reauthentication for an absolute-expired session without clearing it', async () => {
    localStorage.setItem('token', 'absolute-expired');
    const reauth = vi.fn();
    window.addEventListener(SESSION_REAUTH_EVENT, reauth);
    try {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 'session_absolute_expired', message: 'Confirm password' }), { status: 401 })));
      await expect(fetchApi('/integrations/orders/channels')).rejects.toMatchObject({ status: 401, code: 'session_absolute_expired' });
      expect(localStorage.getItem('token')).toBe('absolute-expired');
      expect(localStorage.getItem('reauthenticationToken')).toBe('absolute-expired');
      expect(reauth).toHaveBeenCalledOnce();
    } finally { window.removeEventListener(SESSION_REAUTH_EVENT, reauth); }
  });

  it('does not lock a fresh token when an old request returns absolute expiry', async () => {
    localStorage.setItem('token', 'old');
    let resolve;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise(done => { resolve = done; })));
    const pending = fetchApi('/Order');
    localStorage.setItem('token', 'renewed');
    resolve(new Response('{"code":"session_absolute_expired"}', { status: 401 }));
    await expect(pending).rejects.toMatchObject({ code: 'session_absolute_expired' });
    expect(localStorage.getItem('reauthenticationToken')).toBeNull();
    expect(localStorage.getItem('token')).toBe('renewed');
  });

  it('does not confuse a provider session-expired code with a warehouse rejection', async () => {
    localStorage.setItem('token', 'valid');
    const result = new Response('{"code":"session_expired","message":"Seller session expired"}', { status: 401 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(result));
    await expect(fetchApi('/integrations/amaze/orders')).resolves.toBe(result);
    expect(localStorage.getItem('token')).toBe('valid');
  });
});

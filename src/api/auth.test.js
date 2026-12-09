import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { login, logout, refreshCurrentUser, reauthenticate } from './auth';
import { sessionTiming } from '../test/apiFixtures';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'req-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());
describe('Backend sessions', () => {
  it('saves the issued login token and sends it when refreshing the current user', async () => {
    const server = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ token: 'issued-token', user_id: 2, username: 'admin', role_id: 1, role: 'Admin', session: sessionTiming() })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user_id: 2, username: 'renamed', first_name: 'Updated', last_name: 'Surname', role_id: 2, role: 'User', session: sessionTiming() })));
    vi.stubGlobal('fetch', server);
    await login('admin', 'password');
    expect(localStorage.getItem('token')).toBe('issued-token');
    const user = await refreshCurrentUser();
    expect(server.mock.calls[1][1].headers.get('Authorization')).toBe('Bearer issued-token');
    expect(user.username).toBe('renamed');
    expect(JSON.parse(localStorage.getItem('currentUser'))).toMatchObject({ first_name: 'Updated', last_name: 'Surname', role_id: 2, role: 'User' });
  });
  it('revokes the server session with its token before clearing local session', () => {
    localStorage.setItem('token', 'issued-token');
    localStorage.setItem('currentUser', '{}');
    const server = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', server);
    logout();
    expect(server.mock.calls[0][0]).toMatch(/\/User\/logout$/);
    expect(server.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer issued-token');
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('currentUser')).toBeNull();
  });

  it('shows an incorrect-password error without attaching or clearing a saved session', async () => {
    localStorage.setItem('token', 'saved');
    const server = vi.fn().mockResolvedValue(new Response('{"message":"Incorrect password"}', { status: 401 }));
    vi.stubGlobal('fetch', server);
    await expect(login('admin', 'wrong')).rejects.toMatchObject({ status: 401, message: 'Incorrect password' });
    expect(server.mock.calls[0][1].headers.has('Authorization')).toBe(false);
    expect(server.mock.calls[0][1]).not.toHaveProperty('auth');
    expect(localStorage.getItem('token')).toBe('saved');
  });

  it('does not restore a cached user after the session expired while reading /me', async () => {
    localStorage.setItem('token', 'expired');
    let resolveUser;
    const user = new Promise(resolve => { resolveUser = resolve; });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: () => user }));
    const pending = refreshCurrentUser();
    localStorage.removeItem('token');
    localStorage.removeItem('currentUser');
    resolveUser({ user_id: 2, username: 'old-user', role: 'User', session: sessionTiming() });
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(localStorage.getItem('currentUser')).toBeNull();
  });

  it('requires a full login if reauthentication finds an idle-expired session', async () => {
    localStorage.setItem('token', 'idle-expired');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"code":"session_idle_expired","message":"Login again"}', { status: 401 })));
    await expect(reauthenticate('correct')).rejects.toMatchObject({ code: 'session_idle_expired' });
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('does not overwrite a newer login with a late password confirmation', async () => {
    localStorage.setItem('token', 'old');
    let resolve;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise(done => { resolve = done; })));
    const pending = reauthenticate('correct');
    localStorage.setItem('token', 'new-login');
    resolve(new Response(JSON.stringify({ token: 'late-renewal', user_id: 2, username: 'old-user', role: 'User', session: sessionTiming() })));
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(localStorage.getItem('token')).toBe('new-login');
  });
});



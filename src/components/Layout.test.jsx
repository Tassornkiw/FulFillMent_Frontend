import { useEffect, useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logout, refreshCurrentUser } from '../api/auth';
import Layout from './Layout';
import AdminRoute from './AdminRoute';
import { SESSION_UPDATED_EVENT } from '../utils/session';

vi.mock('../api/auth', () => ({
  getToken: () => localStorage.getItem('token'),
  refreshCurrentUser: vi.fn(),
  logout: vi.fn(() => localStorage.removeItem('token')),
}));

const loadChild = vi.fn();
const user = { user_id: 1, username: 'admin', role: 'Admin' };
function ProtectedPage({ name }) {
  const [draft, setDraft] = useState('');
  useEffect(() => { loadChild(name); }, [name]);
  return <><p>{name}</p><input aria-label={`${name} draft`} value={draft} onChange={event => setDraft(event.target.value)} /></>;
}
function workspace(path = '/orders') {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route element={<Layout />}>
      <Route path="/orders" element={<ProtectedPage name="Orders workspace" />} />
      <Route path="/order-integration" element={<ProtectedPage name="Integration workspace" />} />
      <Route element={<AdminRoute />}><Route path="/users" element={<ProtectedPage name="Users workspace" />} /></Route>
    </Route>
    <Route path="/login" element={<p>Login screen</p>} />
  </Routes></MemoryRouter>);
}
function pendingSession() {
  let resolve, reject;
  const promise = new Promise((accept, fail) => { resolve = accept; reject = fail; });
  refreshCurrentUser.mockReturnValueOnce(promise);
  return { resolve, reject };
}
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem('token', 'issued-token');
});

describe('Layout session gate', () => {
  it('does not mount the protected page until the session is verified', async () => {
    const pending = pendingSession();
    workspace();
    expect(screen.getByRole('status')).toHaveTextContent('กำลังตรวจสอบการเข้าสู่ระบบ');
    expect(loadChild).not.toHaveBeenCalled();
    await act(async () => { pending.resolve(user); });
    expect(screen.getByText('Orders workspace')).toBeInTheDocument();
    expect(loadChild).toHaveBeenCalledWith('Orders workspace');
  });

  it('redirects an expired session without mounting the protected page', async () => {
    const pending = pendingSession();
    workspace();
    await act(async () => { pending.reject(Object.assign(new Error('Expired'), { status: 401 })); });
    expect(await screen.findByText('Login screen')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
    expect(logout).not.toHaveBeenCalled();
    expect(loadChild).not.toHaveBeenCalled();
  });

  it('keeps the page blocked on connection failure and allows retry', async () => {
    refreshCurrentUser.mockRejectedValueOnce(new Error('เชื่อมต่อไม่ได้'));
    workspace();
    expect(await screen.findByRole('alert')).toHaveTextContent('เชื่อมต่อไม่ได้');
    expect(loadChild).not.toHaveBeenCalled();
    const pending = pendingSession();
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(loadChild).not.toHaveBeenCalled();
    await act(async () => { pending.resolve(user); });
    expect(screen.getByText('Orders workspace')).toBeInTheDocument();
  });

  it('verifies the next route before mounting its protected page', async () => {
    refreshCurrentUser.mockResolvedValueOnce(user);
    workspace();
    await screen.findByText('Orders workspace');
    const pending = pendingSession();
    await userEvent.click(screen.getByRole('link', { name: 'Order Integration' }));
    await waitFor(() => expect(refreshCurrentUser).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Integration workspace')).not.toBeInTheDocument();
    expect(loadChild).not.toHaveBeenCalledWith('Integration workspace');
    await act(async () => { pending.resolve(user); });
    expect(screen.getByText('Integration workspace')).toBeInTheDocument();
  });

  it.each(['/orders', '/users'])('retains a controlled draft on %s through renewal, failed verification and retry', async path => {
    refreshCurrentUser.mockResolvedValueOnce(user);
    const name = path === '/users' ? 'Users workspace' : 'Orders workspace';
    const input = userEvent.setup();
    workspace(path);
    const draft = await screen.findByLabelText(`${name} draft`);
    await input.type(draft, 'งานที่ยังไม่บันทึก');
    const pending = pendingSession();
    await act(async () => {
      localStorage.setItem('token', 'renewed-token');
      window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: { ...user, token: 'renewed-token' } }));
    });
    const dialog = screen.getByRole('dialog', { name: 'ตรวจสอบการเข้าสู่ระบบ' });
    expect(dialog).toHaveTextContent('กำลังตรวจสอบการเข้าสู่ระบบ');
    expect(draft.closest('.app-layout')).toHaveAttribute('inert');
    expect(draft).toHaveValue('งานที่ยังไม่บันทึก');
    expect(screen.getByLabelText(`${name} draft`)).toBe(draft);
    await input.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBe(dialog);
    await act(async () => { pending.reject(new Error('เชื่อมต่อไม่ได้')); });
    expect(screen.getByRole('alert')).toHaveTextContent('เชื่อมต่อไม่ได้');
    expect(draft.isConnected).toBe(true);
    const retry = pendingSession();
    await input.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('กำลังตรวจสอบการเข้าสู่ระบบ');
    expect(draft.isConnected).toBe(true);
    await act(async () => { retry.resolve(user); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText(`${name} draft`)).toBe(draft);
    expect(draft).toHaveValue('งานที่ยังไม่บันทึก');
    expect(draft.closest('.app-layout')).not.toHaveAttribute('inert');
    expect(loadChild.mock.calls.filter(([loaded]) => loaded === name)).toHaveLength(1);
  });

  it('still returns to login if the renewed session is rejected by the backend', async () => {
    refreshCurrentUser.mockResolvedValueOnce(user);
    workspace();
    await screen.findByText('Orders workspace');
    const pending = pendingSession();
    await act(async () => {
      localStorage.setItem('token', 'renewed-token');
      window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: { ...user, token: 'renewed-token' } }));
    });
    await act(async () => { pending.reject(Object.assign(new Error('Expired'), { status: 401 })); });
    expect(await screen.findByText('Login screen')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
    expect(screen.queryByLabelText('Orders workspace draft')).not.toBeInTheDocument();
  });

  it('applies revoked Admin permissions when a profile retry succeeds', async () => {
    refreshCurrentUser.mockResolvedValueOnce(user);
    workspace('/users');
    await screen.findByText('Users workspace');
    const pending = pendingSession();
    await act(async () => {
      localStorage.setItem('token', 'renewed-token');
      window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: { ...user, token: 'renewed-token' } }));
    });
    await act(async () => { pending.reject(new Error('เชื่อมต่อไม่ได้')); });
    expect(screen.getByLabelText('Users workspace draft').isConnected).toBe(true);
    refreshCurrentUser.mockResolvedValue({ ...user, role: 'User' });
    await userEvent.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    expect(await screen.findByText('Orders workspace')).toBeInTheDocument();
    expect(screen.queryByLabelText('Users workspace draft')).not.toBeInTheDocument();
  });
});

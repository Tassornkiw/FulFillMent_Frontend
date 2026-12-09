import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import Layout from './Layout';
import LoginPage from '../pages/LoginPage';
import { getOrders, completeOrders } from '../features/orders/api/orders';
import { printShippingLabels } from '../features/orders/api/reports';
import { getOrderIntegrationChannels } from '../features/order-integration/api/orderIntegration';
import { loadManagement } from '../features/user-management/api/userManagement';
import { SESSION_EXPIRED_MESSAGE } from '../utils/session';
import { sessionTiming } from '../test/apiFixtures';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'req-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

function ApiActionPage({ action }) {
  return <button onClick={() => { void action().catch(() => {}); }}>Run action</button>;
}
const actions = [
  ['Orders load', () => getOrders()],
  ['Complete Orders', () => completeOrders([7])],
  ['Shipping Label generation', () => printShippingLabels([7])],
  ['Integration channels', () => getOrderIntegrationChannels()],
  ['User Management', () => loadManagement()],
];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('token', 'expired-after-check');
  vi.stubGlobal('fetch', vi.fn(async url => {
    if (new URL(url).pathname === '/User/me') return new Response(JSON.stringify({ user_id: 1, username: 'admin', role: 'Admin', session: sessionTiming() }));
    if (new URL(url).pathname === '/User/activity') return new Response(JSON.stringify({ session: sessionTiming() }));
    return new Response(JSON.stringify({ message: SESSION_EXPIRED_MESSAGE }), { status: 401 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('session expiry during protected page usage', () => {
  it.each(actions)('returns to login when %s is rejected, without retry or logout requests', async (_name, action) => {
    render(<MemoryRouter initialEntries={['/orders']}><Routes>
      <Route element={<Layout />}><Route path="/orders" element={<ApiActionPage action={action} />} /></Route>
      <Route path="/login" element={<LoginPage />} />
    </Routes></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'Run action' }));
    expect(await screen.findByRole('button', { name: 'เข้าสู่ระบบ' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(SESSION_EXPIRED_MESSAGE);
    expect(screen.queryByRole('button', { name: 'Run action' })).not.toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('currentUser')).toBeNull();
    await waitFor(() => expect(fetch.mock.calls.filter(([url]) => new URL(url).pathname !== '/User/activity')).toHaveLength(2));
    expect(fetch.mock.calls.some(([url]) => String(url).includes('/User/logout'))).toBe(false);
  });
});

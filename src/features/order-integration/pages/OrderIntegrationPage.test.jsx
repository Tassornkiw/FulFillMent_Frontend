import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from '../../../components/Layout';
import OrderIntegrationPage from './OrderIntegrationPage';
import { saveSessionTiming, SESSION_UPDATED_EVENT } from '../../../utils/session';

vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'integration-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const user = { user_id: 1, username: 'warehouse.user', role: 'User' };
const channel = { integrationChannelId: 7, integrationCode: 'AMAZE', integrationName: 'Amaze', sourceChannelCode: 'AXTRA_MALL', sourceChannelName: 'Axtra Mall',
  canFetchOrders: true, fetchPath: '/integrations/amaze/orders' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const timing = () => ({ serverTime: new Date().toISOString(), idleExpiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
  absoluteExpiresAt: new Date(Date.now() + 16 * 3_600_000).toISOString(), idleTimeoutSeconds: 1800, absoluteTimeoutSeconds: 57600,
  idleWarningSeconds: 120, absoluteWarningSeconds: 600 });
let server;
let initialChannels;
let channelRequests;
beforeEach(() => {
  localStorage.clear(); localStorage.setItem('token', 'old-token');
  localStorage.setItem('currentUser', JSON.stringify(user));
  channelRequests = [];
  server = vi.fn(async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path === '/User/me') return json({ ...user, session: timing() });
    if (path === '/User/activity') return json({ session: timing() });
    if (path === '/User/reauthenticate') return json({ ...user, token: 'new-token', session: timing() });
    if (path === '/integrations/orders/channels') {
      channelRequests.push(options);
      if (channelRequests.length === 1) return new Promise(resolve => { initialChannels = resolve; });
      return json({ succeeded: true, data: [channel] });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  vi.stubGlobal('fetch', server);
});
afterEach(() => { vi.unstubAllGlobals(); });
function workspace() {
  return render(<MemoryRouter initialEntries={['/order-integration']}><Routes><Route element={<Layout />}>
    <Route path='/order-integration' element={<OrderIntegrationPage />} />
  </Route><Route path='/login' element={<p>Login screen</p>} /></Routes></MemoryRouter>);
}
async function renewInAnotherTab() {
  await act(async () => {
    localStorage.setItem('token', 'new-token');
    localStorage.setItem('currentUser', JSON.stringify({ ...user, token: 'new-token' }));
    localStorage.removeItem('reauthenticationToken');
    saveSessionTiming('new-token', timing());
    window.dispatchEvent(new StorageEvent('storage', { key: 'token' }));
  });
}

describe('Integration channel loading after session renewal', () => {
  it('shows a channel validation error without losing input and recovers on Retry', async () => {
    workspace();
    const from = await screen.findByLabelText('UPDATED FROM');
    const input = userEvent.setup();
    await input.type(from, '07/10/2026 08:00');
    await act(async () => { initialChannels(json({ data: [{ ...channel, integrationName: {} }] })); });
    expect(await screen.findByRole('alert')).toHaveTextContent('รูปแบบข้อมูลช่องทางขาย');
    expect(from).toHaveValue('07/10/2026 08:00');
    expect(channelRequests).toHaveLength(1);
    await input.click(screen.getByRole('button', { name: 'Retry' }));
    await screen.findByRole('button', { name: 'Fetch orders' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('UPDATED FROM')).toBe(from);
    expect(from).toHaveValue('07/10/2026 08:00');
  });
  it.each(['password', 'another tab'])('recovers the channel read after renewal by %s and preserves input', async renewal => {
    workspace();
    const input = userEvent.setup();
    const from = await screen.findByLabelText('UPDATED FROM');
    const to = screen.getByLabelText('UPDATED TO');
    const preview = screen.getByLabelText('JSON response จาก Amaze');
    await input.type(from, '06/10/2026 08:00');
    await input.type(to, '06/10/2026 17:00');
    fireEvent.change(preview, { target: { value: '{"succeeded":true,"data":[]}' } });
    const draft = preview.value;
    await act(async () => { initialChannels(json({ code: 'session_absolute_expired', message: 'กรุณายืนยันรหัสผ่าน', session: timing() }, 401)); });
    expect(screen.getByRole('dialog', { name: 'ยืนยันรหัสผ่านเพื่อทำงานต่อ' })).toBeInTheDocument();
    if (renewal === 'password') {
      await input.type(screen.getByLabelText('รหัสผ่าน'), 'correct');
      await input.click(screen.getByRole('button', { name: 'ยืนยันและทำงานต่อ' }));
    } else await renewInAnotherTab();
    await screen.findByRole('button', { name: 'Fetch orders' });
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('UPDATED FROM')).toBe(from);
    expect(from).toHaveValue('06/10/2026 08:00');
    expect(to).toHaveValue('06/10/2026 17:00');
    expect(screen.getByLabelText('JSON response จาก Amaze')).toBe(preview);
    expect(preview).toHaveValue(draft);
    expect(channelRequests).toHaveLength(2);
    expect(channelRequests[1].headers.get('Authorization')).toBe('Bearer new-token');
    expect(server.mock.calls.some(([url]) => ['/integrations/amaze/orders', '/integrations/amaze/orders/preview'].includes(new URL(url).pathname))).toBe(false);
    const calls = channelRequests.length;
    await act(async () => { window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: { ...user, token: 'new-token' } })); });
    expect(channelRequests).toHaveLength(calls);
  });

  it('ignores a late channel response from the previous token', async () => {
    workspace();
    await screen.findByLabelText('UPDATED FROM');
    await waitFor(() => expect(channelRequests).toHaveLength(1));
    await renewInAnotherTab();
    await screen.findByRole('button', { name: 'Fetch orders' });
    expect(channelRequests[0].signal.aborted).toBe(true);
    await act(async () => { initialChannels(json({ succeeded: true, data: [{ ...channel, integrationName: 'Stale provider' }] })); });
    expect(screen.queryByText('Stale provider')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fetch orders' })).toBeInTheDocument();
    expect(channelRequests).toHaveLength(2);
  });
});

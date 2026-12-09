import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from './ErrorBoundary';
import Layout from './Layout';
import { logger } from '../utils/logger';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'boundary-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('../api/auth', () => ({
  getToken: () => localStorage.getItem('token'),
  refreshCurrentUser: async () => ({ user_id: 1, username: 'warehouse.user', role: 'User' }),
  getCurrentUser: () => ({ username: 'warehouse.user' }), logout: vi.fn(), recordActivity: vi.fn(), reauthenticate: vi.fn(), expireInactiveSession: vi.fn(),
}));
const failure = new Error('Internal private detail');
function Broken() { throw failure; }
function BrokenEffect() { useEffect(() => { throw failure; }, []); return <p>Initial content</p>; }
function DraftPage() {
  const [broken, setBroken] = useState(false);
  if (broken) return <Broken />;
  return <><input aria-label="Draft" defaultValue="unsaved" /><button onClick={() => setBroken(true)}>Trigger render failure</button>
    {createPortal(<p>Order dialog content</p>, document.body)}</>;
}
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); localStorage.setItem('token', 'valid-token');
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('render error containment', () => {
  it.each([Broken, BrokenEffect])('shows a recoverable fallback for a component/lifecycle failure', Page => {
    render(<ErrorBoundary scope="app"><Page /></ErrorBoundary>);
    expect(screen.getByRole('alert')).toHaveTextContent('ไม่สามารถแสดงหน้านี้ได้');
    expect(screen.getByRole('button', { name: 'โหลดหน้าใหม่' })).toBeInTheDocument();
    expect(screen.queryByText('Internal private detail')).not.toBeInTheDocument();
    expect(logger.error).toHaveBeenCalledWith('app.render_failed', failure, expect.objectContaining({ scope: 'app' }));
  });

  it('keeps the shell usable, cleans crashed page portals and recovers on navigation', async () => {
    render(<MemoryRouter initialEntries={['/orders']}><Routes><Route element={<Layout />}>
      <Route path="/orders" element={<DraftPage />} />
      <Route path="/order-integration" element={<p>Integration workspace</p>} />
    </Route></Routes></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Trigger render failure' }));
    expect(screen.getByRole('alert')).toHaveTextContent('ไม่สามารถแสดงหน้านี้ได้');
    expect(screen.getByLabelText('Signed in as warehouse.user')).toBeInTheDocument();
    expect(screen.queryByText('Order dialog content')).not.toBeInTheDocument();
    expect(localStorage.getItem('token')).toBe('valid-token');
    expect(logger.error).toHaveBeenCalledWith('app.render_failed', failure, expect.objectContaining({ scope: '/orders' }));
    await user.click(screen.getByRole('link', { name: 'Order Integration' }));
    expect(await screen.findByText('Integration workspace')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Order List' }));
    expect(await screen.findByLabelText('Draft')).toBeInTheDocument();
  });

  it('does not automatically remount the failed page or replay actions', async () => {
    let renders = 0;
    function FailedPage() { renders++; return <Broken />; }
    const { rerender } = render(<ErrorBoundary scope="page"><FailedPage /></ErrorBoundary>);
    const before = renders;
    rerender(<ErrorBoundary scope="page"><FailedPage /></ErrorBoundary>);
    await act(async () => {});
    expect(renders).toBe(before);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});

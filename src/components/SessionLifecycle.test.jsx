import { act, fireEvent, render, screen, cleanup, within } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Layout from './Layout';
import { saveSessionTiming, getSessionTiming, SESSION_REAUTH_EVENT, SESSION_TIMING_EVENT } from '../utils/session';
import { fetchApi } from '../api/client';
import OrderStatusActionModal from '../features/orders/components/OrderStatusActionModal';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'req-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const start = Date.parse('2026-10-05T00:00:00Z');
const minute = 60_000;
const hour = 60 * minute;
const user = { user_id: 2, username: 'qa.user', role: 'User' };
let absolute;
let requests;
let policy;
const timing = (expiry = absolute, idle = Date.now() + policy.idleTimeoutSeconds * 1000) => ({
  serverTime: new Date(Date.now()).toISOString(), idleExpiresAt: new Date(idle).toISOString(),
  absoluteExpiresAt: new Date(expiry).toISOString(), ...policy,
});
const response = (body, status = 200) => new Response(JSON.stringify(body), { status });
function DraftPage() {
  const [orderOpen, setOrderOpen] = useState(false);
  const [remark, setRemark] = useState('');
  return <>
    <input aria-label="งานที่ยังไม่บันทึก" defaultValue="draft" />
    <button onClick={() => setOrderOpen(true)}>Open cancellation</button>
    {orderOpen && <OrderStatusActionModal cancellingOrder={{ orderId: 1, sourceOrderNo: 'QA-1', status: 'Pending' }}
      orderActionMode="cancel" cancellationRemark={remark} setCancellationRemark={setRemark}
      setCancellationError={() => {}} closeCancelOrder={() => setOrderOpen(false)} confirmCancelOrder={() => {}} />}
  </>;
}
async function mount(options) {
  const view = render(<MemoryRouter initialEntries={['/orders']}><Routes>
    <Route element={<Layout />}><Route path="/orders" element={<DraftPage />} /></Route>
    <Route path="/login" element={<p>Login screen</p>} />
  </Routes></MemoryRouter>, options);
  await act(async () => {});
  expect(screen.getByLabelText('งานที่ยังไม่บันทึก')).toBeInTheDocument();
  return view;
}
async function jump(time) {
  vi.setSystemTime(time);
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
}
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(start);
  policy = { idleTimeoutSeconds: 1800, absoluteTimeoutSeconds: 16 * 3600, idleWarningSeconds: 120, absoluteWarningSeconds: 600 };
  absolute = start + 16 * hour;
  localStorage.clear(); localStorage.setItem('token', 'old-token');
  localStorage.setItem('currentUser', JSON.stringify(user));
  requests = vi.fn(async (url, init) => {
    const path = new URL(url).pathname;
    if (path === '/User/me') return response({ ...user, session: timing() });
    if (path === '/User/activity') return response({ session: timing() });
    if (path === '/User/logout') return new Response(null, { status: 204 });
    if (path === '/User/reauthenticate') {
      if (JSON.parse(init.body).password !== 'correct') return response({ code: 'reauthentication_failed', message: 'รหัสผ่านไม่ถูกต้อง' }, 401);
      absolute = Date.now() + policy.absoluteTimeoutSeconds * 1000;
      return response({ ...user, token: 'new-token', session: timing() });
    }
    return response({});
  });
  vi.stubGlobal('fetch', requests);
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const touches = () => requests.mock.calls.filter(([url]) => new URL(url).pathname === '/User/activity');

describe('session lifecycle in the mounted application', () => {
  it('preserves an open Order dialog and draft when profile verification fails after password renewal', async () => {
    await mount();
    const draft = screen.getByLabelText('งานที่ยังไม่บันทึก');
    fireEvent.change(draft, { target: { value: 'unsaved warehouse work' } });
    fireEvent.click(screen.getByRole('button', { name: 'Open cancellation' }));
    const orderDialog = screen.getByRole('dialog', { name: 'Cancel Order' });
    const remark = within(orderDialog).getByRole('textbox');
    fireEvent.change(remark, { target: { value: 'เหตุผลที่ยังไม่บันทึก' } });
    const orderOverlay = orderDialog.parentElement;
    vi.setSystemTime(start + 16 * hour);
    act(() => saveSessionTiming('old-token', timing()));
    const backend = requests.getMockImplementation();
    let profileCalls = 0;
    let resolveProfile;
    requests.mockImplementation((url, init) => {
      if (new URL(url).pathname === '/User/me' && init.headers.get('Authorization') === 'Bearer new-token') {
        profileCalls++;
        if (profileCalls === 1) return Promise.resolve(response({ message: 'Profile temporarily unavailable' }, 503));
        return new Promise(resolve => { resolveProfile = resolve; });
      }
      return backend(url, init);
    });
    fireEvent.change(screen.getByLabelText('รหัสผ่าน'), { target: { value: 'correct' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ยืนยันและทำงานต่อ' })));
    const verification = screen.getByRole('dialog', { name: 'ตรวจสอบการเข้าสู่ระบบ' });
    expect(within(verification).getByRole('alert')).toHaveTextContent('Profile temporarily unavailable');
    expect(draft.isConnected).toBe(true);
    expect(draft).toHaveValue('unsaved warehouse work');
    expect(orderDialog.isConnected).toBe(true);
    expect(remark).toHaveValue('เหตุผลที่ยังไม่บันทึก');
    expect(orderOverlay).toHaveAttribute('inert');
    await act(async () => fireEvent.click(within(verification).getByRole('button', { name: 'ลองใหม่' })));
    expect(within(verification).getByRole('status')).toHaveTextContent('กำลังตรวจสอบการเข้าสู่ระบบ');
    expect(orderOverlay).toHaveAttribute('inert');
    await act(async () => { resolveProfile(response({ ...user, session: timing() })); });
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.queryByRole('dialog', { name: 'ตรวจสอบการเข้าสู่ระบบ' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Cancel Order' })).toBe(orderDialog);
    expect(screen.getByLabelText('งานที่ยังไม่บันทึก')).toBe(draft);
    expect(draft).toHaveValue('unsaved warehouse work');
    expect(remark).toHaveValue('เหตุผลที่ยังไม่บันทึก');
    expect(orderOverlay).not.toHaveAttribute('inert');
    expect(draft.closest('.app-layout')).not.toHaveAttribute('inert');
    expect(remark).toHaveFocus();
    expect(localStorage.getItem('token')).toBe('new-token');
    expect(profileCalls).toBe(2);
  });

  it('uses the backend idle timeout and warning instead of a fixed thirty-minute policy', async () => {
    policy.idleTimeoutSeconds = 45 * 60;
    policy.idleWarningSeconds = 3 * 60;
    await mount();
    await jump(start + 30 * minute);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(localStorage.getItem('token')).toBe('old-token');
    await jump(start + 42 * minute);
    expect(screen.getByRole('dialog')).toHaveTextContent('ใกล้ครบ 45 นาที');
    expect(screen.getByRole('dialog')).not.toHaveTextContent('30 นาที');
    await jump(start + 45 * minute);
    expect(screen.getByText('Login screen')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
  });

  it('uses a changed backend lifetime and warning for text, expiry and password renewal', async () => {
    policy.absoluteTimeoutSeconds = 4 * 3600;
    policy.absoluteWarningSeconds = 20 * 60;
    absolute = start + 4 * hour;
    await mount();
    const draft = screen.getByLabelText('งานที่ยังไม่บันทึก');
    fireEvent.change(draft, { target: { value: 'configurable policy draft' } });
    vi.setSystemTime(start + 4 * hour - 20 * minute);
    act(() => saveSessionTiming('old-token', timing()));
    expect(screen.getByRole('dialog')).toHaveTextContent('อีก 20 นาทีจะครบ 4 ชั่วโมง');
    expect(screen.getByRole('dialog')).not.toHaveTextContent('16 ชั่วโมง');
    vi.setSystemTime(start + 4 * hour);
    act(() => saveSessionTiming('old-token', timing()));
    expect(screen.getByRole('dialog')).toHaveTextContent('ครบ 4 ชั่วโมงแล้ว');
    expect(screen.queryByRole('button', { name: 'ไว้ก่อน' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('รหัสผ่าน'), { target: { value: 'correct' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ยืนยันและทำงานต่อ' })));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getSessionTiming().absoluteTimeout).toBe(4 * hour);
    expect(getSessionTiming().absolute).toBe(start + 8 * hour);
    expect(screen.getByLabelText('งานที่ยังไม่บันทึก')).toBe(draft);
    expect(draft).toHaveValue('configurable policy draft');
  });

  it('shows a generic lifetime for an older backend that does not send the policy duration', async () => {
    delete policy.absoluteTimeoutSeconds;
    await mount();
    vi.setSystemTime(start + 16 * hour);
    act(() => saveSessionTiming('old-token', timing()));
    expect(screen.getByRole('dialog')).toHaveTextContent('ครบ ระยะเวลาที่กำหนดแล้ว');
    expect(screen.getByRole('dialog')).not.toHaveTextContent('16 ชั่วโมง');
    expect(screen.queryByRole('button', { name: 'ไว้ก่อน' })).not.toBeInTheDocument();
  });

  it('sends one activity request under StrictMode and stops timers and listeners after unmounting', async () => {
    const view = await mount({ wrapper: StrictMode });
    expect(touches()).toHaveLength(0);
    await act(async () => fireEvent.keyDown(screen.getByLabelText('งานที่ยังไม่บันทึก'), { key: 'a' }));
    expect(touches()).toHaveLength(1);
    // Leave another input queued by the one-minute activity throttle.
    fireEvent.keyDown(document, { key: 'b' });
    const lastActivity = localStorage.getItem('sessionActivity');
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
    const requestCount = requests.mock.calls.length;
    vi.setSystemTime(start + minute);
    await act(async () => {
      fireEvent.keyDown(document, { key: 'c' });
      fireEvent(window, new Event('focus'));
      fireEvent(document, new Event('visibilitychange'));
      window.dispatchEvent(new StorageEvent('storage', { key: 'sessionActivity' }));
      window.dispatchEvent(new Event(SESSION_TIMING_EVENT));
      window.dispatchEvent(new Event(SESSION_REAUTH_EVENT));
      await vi.advanceTimersByTimeAsync(minute);
    });
    expect(requests).toHaveBeenCalledTimes(requestCount);
    expect(touches()).toHaveLength(1);
    expect(localStorage.getItem('sessionActivity')).toBe(lastActivity);
  });

  it('ignores input in a hidden tab and checks the idle deadline when it becomes visible', async () => {
    await mount();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      await act(async () => fireEvent.keyDown(document, { key: 'a' }));
      expect(touches()).toHaveLength(0);
      vi.setSystemTime(start + 31 * minute);
      visibility.mockReturnValue('visible');
      await act(async () => fireEvent(document, new Event('visibilitychange')));
      expect(screen.getByText('Login screen')).toBeInTheDocument();
      expect(localStorage.getItem('token')).toBeNull();
      expect(touches()).toHaveLength(0);
    } finally {
      visibility.mockRestore();
    }
  });

  it('keeps confirmation open while a password request is pending and rejects repeated submits', async () => {
    await mount();
    const draft = screen.getByLabelText('งานที่ยังไม่บันทึก');
    fireEvent.change(draft, { target: { value: 'unsaved work' } });
    vi.setSystemTime(start + 16 * hour - 10 * minute);
    act(() => saveSessionTiming('old-token', timing()));
    let finishRenewal;
    const originalRequest = requests.getMockImplementation();
    requests.mockImplementation((url, init) => new URL(url).pathname === '/User/reauthenticate'
      ? new Promise(resolve => { finishRenewal = resolve; }) : originalRequest(url, init));
    const password = screen.getByLabelText('รหัสผ่าน');
    fireEvent.change(password, { target: { value: 'correct' } });
    await act(async () => fireEvent.submit(password.closest('form')));
    expect(screen.getByRole('button', { name: 'กำลังตรวจสอบ…' })).toBeDisabled();
    await act(async () => fireEvent.submit(password.closest('form')));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(draft.closest('.app-layout')).toHaveAttribute('inert');
    expect(requests.mock.calls.filter(([url]) => new URL(url).pathname === '/User/reauthenticate')).toHaveLength(1);
    absolute = Date.now() + 16 * hour;
    await act(async () => finishRenewal(response({ ...user, token: 'new-token', session: timing() })));
    expect(localStorage.getItem('token')).toBe('new-token');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('งานที่ยังไม่บันทึก')).toBe(draft);
    expect(draft).toHaveValue('unsaved work');
    expect(draft.closest('.app-layout')).not.toHaveAttribute('inert');
  });

  it('freezes background portals added during a warning and restores focus and prior inert state after dismissal', async () => {
    await mount();
    const draft = screen.getByLabelText('งานที่ยังไม่บันทึก');
    draft.focus();
    const alreadyInert = document.createElement('div');
    alreadyInert.setAttribute('inert', '');
    document.body.append(alreadyInert);
    const laterPortal = document.createElement('div');
    try {
      vi.setSystemTime(start + 16 * hour - 10 * minute);
      act(() => saveSessionTiming('old-token', timing()));
      await act(async () => {
        document.body.append(laterPortal);
        await vi.advanceTimersByTimeAsync(1);
      });
      expect(laterPortal).toHaveAttribute('inert');
      const password = screen.getByLabelText('รหัสผ่าน');
      expect(password).toHaveFocus();
      expect(password.closest('.session-overlay')).not.toHaveAttribute('inert');
      fireEvent.keyDown(document, { key: 'Escape' });
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(laterPortal).not.toHaveAttribute('inert');
      expect(alreadyInert).toHaveAttribute('inert');
      expect(draft).toHaveFocus();
    } finally {
      laterPortal.remove();
      alreadyInert.remove();
    }
  });

  it('warns after 28 idle minutes, logs out at 30, and never renews from passive timers', async () => {
    await mount();
    await jump(start + 28 * minute);
    expect(screen.getByRole('dialog')).toHaveTextContent('ยังใช้งานระบบอยู่ไหม');
    expect(touches()).toHaveLength(0);
    await jump(start + 30 * minute);
    expect(screen.getByText('Login screen')).toBeInTheDocument();
    expect(localStorage.getItem('token')).toBeNull();
    expect(touches()).toHaveLength(0);
    expect(requests.mock.calls.some(([url]) => new URL(url).pathname === '/User/logout')).toBe(true);
  });

  it('continues from the idle warning with genuine user action', async () => {
    await mount();
    await jump(start + 28 * minute);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ใช้งานต่อ' })));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(touches()).toHaveLength(1);
    await jump(start + 40 * minute);
    expect(localStorage.getItem('token')).toBe('old-token');
    expect(touches()).toHaveLength(1);
  });

  it('sends activity at most once per minute, then stops when there are no further inputs', async () => {
    await mount();
    fireEvent.keyDown(screen.getByLabelText('งานที่ยังไม่บันทึก'), { key: 'a' });
    await act(async () => {});
    expect(touches()).toHaveLength(1);
    for (let index = 0; index < 10; index++) fireEvent.keyDown(document, { key: 'b' });
    await jump(start + minute);
    expect(touches()).toHaveLength(2);
    await jump(start + 5 * minute);
    expect(touches()).toHaveLength(2);
  });

  it('does not revive a timed-out session when a suspended tab receives input', async () => {
    await mount();
    vi.setSystemTime(start + 31 * minute);
    await act(async () => fireEvent.pointerDown(document));
    expect(screen.getByText('Login screen')).toBeInTheDocument();
    expect(touches()).toHaveLength(0);
  });

  it('uses activity from another tab without sending a passive heartbeat', async () => {
    await mount();
    vi.setSystemTime(start + 20 * minute);
    localStorage.setItem('sessionActivity', JSON.stringify({ token: 'old-token', at: Date.now() }));
    act(() => saveSessionTiming('old-token', timing()));
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'sessionActivity' })));
    await jump(start + 35 * minute);
    expect(screen.queryByText('Login screen')).not.toBeInTheDocument();
    expect(touches()).toHaveLength(0);
    await jump(start + 50 * minute);
    expect(screen.getByText('Login screen')).toBeInTheDocument();
  });

  it('warns ten minutes before 16 hours and reauthenticates without replacing the draft element', async () => {
    await mount();
    const draft = screen.getByLabelText('งานที่ยังไม่บันทึก');
    fireEvent.change(draft, { target: { value: 'unsaved warehouse work' } });
    vi.setSystemTime(start + 16 * hour - 10 * minute);
    act(() => saveSessionTiming('old-token', timing()));
    expect(screen.getByRole('dialog')).toHaveTextContent('อีก 10 นาที');
    expect(draft.closest('.app-layout')).toHaveAttribute('inert');
    fireEvent.change(screen.getByLabelText('รหัสผ่าน'), { target: { value: 'wrong' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ยืนยันและทำงานต่อ' })));
    expect(screen.getByRole('alert')).toHaveTextContent('รหัสผ่านไม่ถูกต้อง');
    expect(localStorage.getItem('token')).toBe('old-token');
    fireEvent.change(screen.getByLabelText('รหัสผ่าน'), { target: { value: 'correct' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ยืนยันและทำงานต่อ' })));
    expect(localStorage.getItem('token')).toBe('new-token');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('งานที่ยังไม่บันทึก')).toBe(draft);
    expect(draft).toHaveValue('unsaved warehouse work');
    expect(draft.closest('.app-layout')).not.toHaveAttribute('inert');
    expect(getSessionTiming().absolute).toBeGreaterThan(start + 16 * hour);
  });

  it('requires reauthentication at 16 hours, preserves work, and blocks protected requests', async () => {
    await mount();
    const draft = screen.getByLabelText('งานที่ยังไม่บันทึก');
    vi.setSystemTime(start + 16 * hour);
    act(() => saveSessionTiming('old-token', timing()));
    expect(screen.getByRole('dialog')).toHaveTextContent('ครบ 16 ชั่วโมงแล้ว');
    expect(screen.queryByRole('button', { name: 'ไว้ก่อน' })).not.toBeInTheDocument();
    const before = requests.mock.calls.length;
    await expect(fetchApi('https://localhost:7066/Order')).rejects.toMatchObject({ code: 'session_absolute_expired' });
    expect(requests).toHaveBeenCalledTimes(before);
    expect(screen.getByLabelText('งานที่ยังไม่บันทึก')).toBe(draft);
    expect(localStorage.getItem('token')).toBe('old-token');
  });

  it('does not use the wrong account when the token changes in another tab', async () => {
    await mount();
    localStorage.setItem('token', 'different-user');
    localStorage.setItem('currentUser', JSON.stringify({ user_id: 99, username: 'other' }));
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'token' })));
    expect(screen.getByText('Login screen')).toBeInTheDocument();
  });

  it('ignores old activity bound to a different token', async () => {
    localStorage.setItem('sessionActivity', JSON.stringify({ token: 'previous-login', at: start + hour }));
    await mount();
    await jump(start + 30 * minute);
    expect(screen.getByText('Login screen')).toBeInTheDocument();
  });

  it('does not keep a server-expired session alive with input during a network failure', async () => {
    await mount();
    requests.mockImplementation(async url => new URL(url).pathname === '/User/activity'
      ? Promise.reject(new TypeError('offline')) : new Response(null, { status: 204 }));
    vi.setSystemTime(start + 27 * minute);
    await act(async () => fireEvent.keyDown(document, { key: 'a' }));
    expect(touches()).toHaveLength(1);
    await jump(start + 28 * minute);
    expect(screen.getByRole('dialog')).toHaveTextContent('ยังใช้งานระบบอยู่ไหม');
    expect(screen.getByRole('alert')).toHaveTextContent('ไม่สามารถเชื่อมต่อระบบได้');
    await jump(start + 30 * minute);
    expect(screen.getByText('Login screen')).toBeInTheDocument();
    expect(touches()).toHaveLength(1);
  });

  it('keeps an actual Order cancellation portal and its typed remark intact through reauthentication', async () => {
    await mount();
    fireEvent.click(screen.getByRole('button', { name: 'Open cancellation' }));
    const remark = screen.getByPlaceholderText('ระบุเหตุผลในการยกเลิก...');
    fireEvent.change(remark, { target: { value: 'ลูกค้าต้องการแก้ไขคำสั่งซื้อ' } });
    vi.setSystemTime(start + 16 * hour - 10 * minute);
    act(() => saveSessionTiming('old-token', timing()));
    expect(remark.closest('.cancel-order-backdrop')).toHaveAttribute('inert');
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(screen.getByLabelText('รหัสผ่าน')).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'ยืนยันรหัสผ่านเพื่อทำงานต่อ' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Cancel Order' })).toBeInTheDocument();
    vi.setSystemTime(start + 16 * hour);
    act(() => saveSessionTiming('old-token', timing()));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'ยืนยันรหัสผ่านเพื่อทำงานต่อ' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('รหัสผ่าน'), { target: { value: 'correct' } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'ยืนยันและทำงานต่อ' })));
    expect(screen.getByPlaceholderText('ระบุเหตุผลในการยกเลิก...')).toBe(remark);
    expect(remark).toHaveValue('ลูกค้าต้องการแก้ไขคำสั่งซื้อ');
    expect(remark.closest('.cancel-order-backdrop')).not.toHaveAttribute('inert');
    expect(screen.getByRole('dialog', { name: 'Cancel Order' })).toBeInTheDocument();
  });

  it('renews the same account from another tab without replacing this tab’s draft', async () => {
    await mount();
    const draft = screen.getByLabelText('งานที่ยังไม่บันทึก');
    fireEvent.change(draft, { target: { value: 'working in this tab' } });
    localStorage.setItem('token', 'new-tab-token');
    localStorage.setItem('currentUser', JSON.stringify(user));
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: 'token' })));
    expect(screen.getByLabelText('งานที่ยังไม่บันทึก')).toBe(draft);
    expect(draft).toHaveValue('working in this tab');
  });
});

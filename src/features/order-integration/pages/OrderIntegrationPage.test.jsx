import { act, render, screen, waitFor } from '@testing-library/react';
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
    await screen.findByRole('button', { name: 'Sync orders' });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('UPDATED FROM')).toBe(from);
    expect(from).toHaveValue('07/10/2026 08:00');
  });
  it.each(['password', 'another tab'])('recovers the channel read after renewal by %s and preserves input', async renewal => {
    workspace();
    const input = userEvent.setup();
    const from = await screen.findByLabelText('UPDATED FROM');
    const to = screen.getByLabelText('UPDATED TO');
    await input.type(from, '06/10/2026 08:00');
    await input.type(to, '06/10/2026 17:00');
    await act(async () => { initialChannels(json({ code: 'session_absolute_expired', message: 'กรุณายืนยันรหัสผ่าน', session: timing() }, 401)); });
    expect(screen.getByRole('dialog', { name: 'ยืนยันรหัสผ่านเพื่อทำงานต่อ' })).toBeInTheDocument();
    if (renewal === 'password') {
      await input.type(screen.getByLabelText('รหัสผ่าน'), 'correct');
      await input.click(screen.getByRole('button', { name: 'ยืนยันและทำงานต่อ' }));
    } else await renewInAnotherTab();
    await screen.findByRole('button', { name: 'Sync orders' });
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByLabelText('UPDATED FROM')).toBe(from);
    expect(from).toHaveValue('06/10/2026 08:00');
    expect(to).toHaveValue('06/10/2026 17:00');
    expect(channelRequests).toHaveLength(2);
    expect(channelRequests[1].headers.get('Authorization')).toBe('Bearer new-token');
    expect(server.mock.calls.some(([url]) => new URL(url).pathname === '/integrations/amaze/orders/sync')).toBe(false);
    const calls = channelRequests.length;
    await act(async () => { window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: { ...user, token: 'new-token' } })); });
    expect(channelRequests).toHaveLength(calls);
  });

  it('ignores a late channel response from the previous token', async () => {
    workspace();
    await screen.findByLabelText('UPDATED FROM');
    await waitFor(() => expect(channelRequests).toHaveLength(1));
    await renewInAnotherTab();
    await screen.findByRole('button', { name: 'Sync orders' });
    expect(channelRequests[0].signal.aborted).toBe(true);
    await act(async () => { initialChannels(json({ succeeded: true, data: [{ ...channel, integrationName: 'Stale provider' }] })); });
    expect(screen.queryByText('Stale provider')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sync orders' })).toBeInTheDocument();
    expect(channelRequests).toHaveLength(2);
  });
});

describe('Amaze live order sync', () => {
  const miraklChannel = {
    integrationChannelId: 8, integrationCode: 'MIRAKL', integrationName: 'Mirakl',
    sourceChannelCode: 'MAKRO', sourceChannelName: 'Makro', canFetchOrders: false, fetchPath: null,
  };
  const page1Response = {
    integrationChannelId: 7, warehouseId: 1, pagesFetched: 1, fetchedCount: 1, totalItems: 2,
    createdCount: 1, updatedCount: 0, promotedCount: 0, cancelledCount: 0, skippedCount: 0,
    reviewCount: 0, failedCount: 0,
    issues: [{ code: 'more_pages_remaining', severity: 'warning', path: 'total_items', message: 'ดึงข้อมูลมาได้ 1 จากทั้งหมด 2 รายการ' }],
    orders: [
      {
        index: 0, orderId: 101, orderNo: 'ORD2026121000001', externalOrderId: 'amz-uuid-1',
        externalOrderNo: 'AMZ-ORD-001', displayOrderNo: '26120936066MAXFJ', action: 'Created',
        previousStatus: null, currentStatus: 'Pending', sourceStatus: 'confirmed',
        externalPackageNo: 'PKG-001', trackingNo: 'TH123456', requiresReview: false, issues: [], error: null,
      },
    ],
  };
  const page2Response = {
    integrationChannelId: 7, warehouseId: 1, pagesFetched: 1, fetchedCount: 1, totalItems: 2,
    createdCount: 0, updatedCount: 1, promotedCount: 1, cancelledCount: 0, skippedCount: 0,
    reviewCount: 1, failedCount: 0,
    issues: [],
    orders: [
      {
        index: 0, orderId: 102, orderNo: 'ORD2026121000002', externalOrderId: 'amz-uuid-2',
        externalOrderNo: 'AMZ-ORD-002', displayOrderNo: 'AMZ-ORD-002', action: 'PromotedToPending',
        previousStatus: 'Awaiting Confirmation', currentStatus: 'Pending', sourceStatus: 'confirmed',
        externalPackageNo: 'PKG-002', trackingNo: null, requiresReview: true,
        issues: [{ code: 'sku_unmatched', severity: 'review', path: 'data[0]', message: 'ไม่พบ SKU ใน Master' }], error: null,
      },
    ],
  };

  it('requires confirmation before syncing and allows cancelling without calling the API', async () => {
    const syncCalls = [];
    server.mockImplementation(async (url, options = {}) => {
      const path = new URL(url).pathname;
      if (path === '/User/me') return json({ ...user, session: timing() });
      if (path === '/User/activity') return json({ session: timing() });
      if (path === '/integrations/orders/channels') return json({ succeeded: true, data: [channel, miraklChannel] });
      if (path === '/integrations/amaze/orders/sync') {
        syncCalls.push(JSON.parse(options.body));
        return json(page1Response);
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    workspace();
    const input = userEvent.setup();
    await input.click(await screen.findByRole('button', { name: 'Sync orders' }));

    const dialog = screen.getByRole('dialog', { name: 'ยืนยันการซิงก์ Orders' });
    expect(dialog).toHaveTextContent('ไม่ได้ระบุช่วงวันและเวลา');
    await input.click(screen.getByRole('button', { name: 'ยกเลิก' }));

    expect(screen.queryByRole('dialog', { name: 'ยืนยันการซิงก์ Orders' })).not.toBeInTheDocument();
    expect(syncCalls).toHaveLength(0);
  });

  it('syncs Amaze orders page-by-page after confirmation and aggregates results across pages', async () => {
    const syncCalls = [];
    server.mockImplementation(async (url, options = {}) => {
      const path = new URL(url).pathname;
      if (path === '/User/me') return json({ ...user, session: timing() });
      if (path === '/User/activity') return json({ session: timing() });
      if (path === '/integrations/orders/channels') return json({ succeeded: true, data: [channel, miraklChannel] });
      if (path === '/integrations/amaze/orders/sync') {
        const body = JSON.parse(options.body);
        syncCalls.push(body);
        return json(body.query?.page === '1' ? page1Response : page2Response);
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    workspace();
    const input = userEvent.setup();
    const syncButton = await screen.findByRole('button', { name: 'Sync orders' });
    expect(screen.getAllByRole('button', { name: 'Sync orders' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Coming soon' })).toBeDisabled();

    await input.type(screen.getByLabelText('UPDATED FROM'), '06/10/2026 08:00');
    await input.type(screen.getByLabelText('UPDATED TO'), '06/10/2026 17:00');
    await input.click(syncButton);

    const dialog = screen.getByRole('dialog', { name: 'ยืนยันการซิงก์ Orders' });
    expect(dialog).toHaveTextContent('06/10/2026 08:00 – 06/10/2026 17:00');
    await input.click(screen.getByRole('button', { name: 'ยืนยันการซิงก์' }));

    expect(await screen.findByText(/ซิงก์ข้อมูลจาก Amaze \/ Axtra Mall เสร็จสิ้น \(มีรายการต้องตรวจสอบหรือยังดึงไม่ครบ\)/)).toBeInTheDocument();
    expect(syncCalls).toEqual([
      {
        integrationChannelId: 7,
        fetchAllPages: false,
        pageSize: 50,
        query: {
          page: '1',
          updated_from: new Date('2026-10-06T08:00').toISOString(),
          updated_to: new Date('2026-10-06T17:00').toISOString(),
        },
      },
      {
        integrationChannelId: 7,
        fetchAllPages: false,
        pageSize: 50,
        query: {
          page: '2',
          updated_from: new Date('2026-10-06T08:00').toISOString(),
          updated_to: new Date('2026-10-06T17:00').toISOString(),
        },
      },
    ]);
    expect(screen.getByText('AMZ-ORD-001')).toBeInTheDocument();
    expect(screen.getByText('AMZ-ORD-002')).toBeInTheDocument();
    expect(screen.queryByText('26120936066MAXFJ')).not.toBeInTheDocument();
    expect(screen.queryByText(/ORD2026121000001/)).not.toBeInTheDocument();
    expect(screen.getByText('สร้าง Order ใหม่')).toBeInTheDocument();
    expect(screen.getByText('ย้ายเข้า Pending')).toBeInTheDocument();
    expect(screen.getByText('Package: PKG-001')).toBeInTheDocument();
    expect(screen.getByText('Tracking: TH123456')).toBeInTheDocument();
    expect(screen.getByText('ไม่พบ SKU ใน Master')).toBeInTheDocument();
    expect(screen.queryByText(/ดึงข้อมูลมาได้ 1 จากทั้งหมด 2 รายการ/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ไปที่หน้า Orders' })).toHaveAttribute('href', '/orders');

    await input.click(screen.getByRole('button', { name: 'ล้างผลลัพธ์' }));
    expect(screen.queryByText('AMZ-ORD-001')).not.toBeInTheDocument();
  });

  it('allows stopping after the current page finishes and disables controls while syncing', async () => {
    let resolvePage1;
    let syncAttempts = 0;
    server.mockImplementation(async (url) => {
      const path = new URL(url).pathname;
      if (path === '/User/me') return json({ ...user, session: timing() });
      if (path === '/User/activity') return json({ session: timing() });
      if (path === '/integrations/orders/channels') return json({ succeeded: true, data: [channel] });
      if (path === '/integrations/amaze/orders/sync') {
        syncAttempts += 1;
        return new Promise(resolve => { resolvePage1 = resolve; });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    workspace();
    const input = userEvent.setup();
    await input.click(await screen.findByRole('button', { name: 'Sync orders' }));
    await input.click(screen.getByRole('button', { name: 'ยืนยันการซิงก์' }));

    expect(await screen.findByRole('button', { name: 'Syncing p.1…' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Fetch orders' })).not.toBeInTheDocument();
    await input.click(screen.getByRole('button', { name: 'หยุดซิงก์' }));
    expect(screen.getByRole('button', { name: 'กำลังหยุด…' })).toBeDisabled();

    await act(async () => { resolvePage1(json(page1Response)); });

    expect(await screen.findByText(/หยุดการซิงก์ข้อมูลจาก Amaze \/ Axtra Mall หลังจบหน้าที่ 1/)).toBeInTheDocument();
    expect(screen.getByText('AMZ-ORD-001')).toBeInTheDocument();
    expect(syncAttempts).toBe(1);
  });

  it('shows failed order warnings without duplicating error messages and handles empty results accurately', async () => {
    const failedResponse = {
      integrationChannelId: 7, warehouseId: 1, pagesFetched: 1, fetchedCount: 1, totalItems: 1,
      createdCount: 0, updatedCount: 0, promotedCount: 0, cancelledCount: 0, skippedCount: 0,
      reviewCount: 1, failedCount: 1, issues: [],
      orders: [
        {
          index: 0, orderId: null, orderNo: null, externalOrderId: 'amz-uuid-err',
          externalOrderNo: 'AMZ-ORD-ERR', displayOrderNo: 'AMZ-ORD-ERR', action: 'Failed',
          previousStatus: null, currentStatus: null, sourceStatus: 'confirmed',
          externalPackageNo: null, trackingNo: null, requiresReview: true,
          issues: [{ code: 'sync_rejected', severity: 'review', path: 'data[0]', message: 'Order must contain at least one item' }],
          error: 'Order must contain at least one item',
        },
      ],
    };
    const emptyResponse = {
      integrationChannelId: 7, warehouseId: 1, pagesFetched: 1, fetchedCount: 0, totalItems: 0,
      createdCount: 0, updatedCount: 0, promotedCount: 0, cancelledCount: 0, skippedCount: 0,
      reviewCount: 0, failedCount: 0, issues: [], orders: [],
    };
    let call = 0;
    server.mockImplementation(async (url) => {
      const path = new URL(url).pathname;
      if (path === '/User/me') return json({ ...user, session: timing() });
      if (path === '/User/activity') return json({ session: timing() });
      if (path === '/integrations/orders/channels') return json({ succeeded: true, data: [channel] });
      if (path === '/integrations/amaze/orders/sync') {
        call += 1;
        return json(call === 1 ? failedResponse : emptyResponse);
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    workspace();
    const input = userEvent.setup();
    await input.click(await screen.findByRole('button', { name: 'Sync orders' }));
    await input.click(screen.getByRole('button', { name: 'ยืนยันการซิงก์' }));

    expect(await screen.findByText(/ซิงก์เสร็จสิ้น แต่มี 1 รายการที่บันทึกล้มเหลว/)).toBeInTheDocument();
    expect(screen.getAllByText('Order must contain at least one item')).toHaveLength(1);

    await input.click(screen.getByRole('button', { name: 'Sync orders' }));
    await input.click(screen.getByRole('button', { name: 'ยืนยันการซิงก์' }));

    expect(await screen.findByText('ไม่พบรายการ Order จาก Amaze')).toBeInTheDocument();
    expect(screen.queryByText(/ในช่วงเวลาที่เลือก/)).not.toBeInTheDocument();
  });

  it('shows uncertain sync guidance on 5xx without replaying, keeping earlier pages visible and date filters intact', async () => {
    let syncAttempts = 0;
    server.mockImplementation(async (url, options = {}) => {
      const path = new URL(url).pathname;
      if (path === '/User/me') return json({ ...user, session: timing() });
      if (path === '/User/activity') return json({ session: timing() });
      if (path === '/integrations/orders/channels') return json({ succeeded: true, data: [channel] });
      if (path === '/integrations/amaze/orders/sync') {
        syncAttempts += 1;
        const body = JSON.parse(options.body);
        if (body.query?.page === '1') return json(page1Response);
        return json({ message: 'Amaze API ไม่ตอบสนอง' }, 502);
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    workspace();
    const input = userEvent.setup();
    const syncButton = await screen.findByRole('button', { name: 'Sync orders' });
    const from = screen.getByLabelText('UPDATED FROM');
    await input.type(from, '06/10/2026 08:00');
    await input.click(syncButton);
    await input.click(screen.getByRole('button', { name: 'ยืนยันการซิงก์' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('ผลลัพธ์การซิงก์หน้าที่ 2 ไม่แน่นอน');
    expect(alert).toHaveTextContent('Amaze API ไม่ตอบสนอง');
    expect(alert).toHaveTextContent('ตรวจสอบที่หน้า Orders');
    expect(screen.getByText('AMZ-ORD-001')).toBeInTheDocument();
    expect(screen.getByText(/การซิงก์หยุดชะงักที่หน้าที่ 2/)).toBeInTheDocument();
    expect(syncAttempts).toBe(2);
    expect(from).toHaveValue('06/10/2026 08:00');
  });
});

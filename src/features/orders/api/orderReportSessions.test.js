import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelOrder, completeOrders, getOrders, moveOrderBackToPending } from './orders';
import { printPickList, printShippingLabels } from './reports';
import { orderChange } from '../../../test/apiFixtures';

vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'req-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

const mutations = [
  ['complete', () => completeOrders([7]), { orderIds: [7] }],
  ['cancel', () => cancelOrder(7, 'test reason'), { orderId: 7, remark: 'test reason' }],
  ['move back', () => moveOrderBackToPending(7, 'test reason'), { orderId: 7, remark: 'test reason' }],
  ['Pick List', () => printPickList([7]), { orderIds: [7], warehouseId: 1 }],
  ['Shipping Label', () => printShippingLabels([7]), { orderIds: [7] }],
];

describe('Order and Report session identity', () => {
  it.each(mutations)('%s sends bearer token without trusting a locally forged user ID', async (_name, call, body) => {
    localStorage.setItem('token', 'server-issued-token');
    localStorage.setItem('currentUser', JSON.stringify({ user_id: 999, role: 'Admin' }));
    const report = ['Pick List', 'Shipping Label'].includes(_name);
    const server = vi.fn().mockResolvedValue(new Response(report ? '%PDF-synthetic' : JSON.stringify({ ...orderChange, completedCount: 1 }),
      { headers: report ? { 'Content-Type': 'application/pdf', 'X-Pick-List-Number': 'PL-QA', 'X-Shipping-Label-Count': '1' }
        : { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', server);
    await call();
    const request = server.mock.calls[0][1];
    expect(request.headers.get('Authorization')).toBe('Bearer server-issued-token');
    expect(JSON.parse(request.body)).toEqual(body);
    expect(JSON.parse(request.body)).not.toHaveProperty('userId');
  });

  it('uses the session token even when no cached user profile is present', async () => {
    localStorage.setItem('token', 'server-issued-token');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"completedCount":1}')));
    await expect(completeOrders([7])).resolves.toEqual({ completedCount: 1 });
  });

  it('shows the server session error for a rejected mutation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'Session หมดอายุ กรุณาเข้าสู่ระบบใหม่' }), { status: 401 })));
    await expect(cancelOrder(7, 'test reason')).rejects.toThrow('Session หมดอายุ');
  });

  it.each([
    ['Orders', () => getOrders()],
    ['Shipping Label', () => printShippingLabels([7])],
    ['Pick List', () => printPickList([7])],
  ])('%s preserves a non-session HTTP error status', async (_name, call) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"message":"Conflict"}', { status: 409 })));
    await expect(call()).rejects.toMatchObject({ status: 409, message: 'Conflict' });
  });
});

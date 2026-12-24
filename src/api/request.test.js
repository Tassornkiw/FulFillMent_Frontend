import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { completeOrders, getOrders } from '../features/orders/api/orders';
import { getPickListPdf, printPickList, printShippingLabels } from '../features/orders/api/reports';
import { deleteManagement, saveManagement } from '../features/user-management/api/userManagement';
import { getOrderIntegrationChannels, syncAmazeOrders } from '../features/order-integration/api/orderIntegration';
import { orderList, managementSnapshot } from '../test/apiFixtures';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'req-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('token', 'first-token');
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

describe('shared request handling across API modules', () => {
  it('serializes mutations and uses the current token for each API call after renewal', async () => {
    fetch.mockResolvedValueOnce(new Response('{"completedCount":1}'))
      .mockResolvedValueOnce(new Response(JSON.stringify(managementSnapshot)));
    await completeOrders([7]);
    localStorage.setItem('token', 'renewed-token');
    await saveManagement('users', { id: 'qa/user', username: 'qa.user', password: '', name: 'unused' }, false);
    const first = fetch.mock.calls[0][1];
    const second = fetch.mock.calls[1][1];
    expect(first.headers.get('Authorization')).toBe('Bearer first-token');
    expect(second.headers.get('Authorization')).toBe('Bearer renewed-token');
    expect(first.headers.get('Content-Type')).toBe('application/json');
    expect(second.headers.get('Content-Type')).toBe('application/json');
    expect(JSON.parse(first.body)).toEqual({ orderIds: [7] });
    expect(JSON.parse(second.body)).toEqual({ id: 'qa/user', username: 'qa.user' });
    expect(second.method).toBe('PUT');
    expect(fetch.mock.calls[1][0]).toMatch(/\/users\/qa%2Fuser$/);
    for (const [, options] of fetch.mock.calls) {
      expect(options).not.toHaveProperty('json');
      expect(options).not.toHaveProperty('errorMessage');
      expect(options).not.toHaveProperty('allowEmpty');
      expect(options).not.toHaveProperty('checkSucceeded');
      expect(options).not.toHaveProperty('validate');
      expect(options).not.toHaveProperty('invalidResponseMessage');
    }
  });

  it('preserves trimmed filters, page and sort values in the Orders query', async () => {
    const body = { ...orderList, pagination: { page: 3, pageSize: 20, totalCount: 60, totalPages: 3 } };
    fetch.mockResolvedValue(new Response(JSON.stringify(body)));
    await expect(getOrders({ search: '  A&B  ', productTypes: 4, productTypesOrMore: true,
      dateFrom: '2026-10-05', dateTo: '2026-10-05', status: 'picking', sortBy: 'updatedDate',
      sortDirection: 'asc', page: 3, pageSize: 20 })).resolves.toEqual(body);
    const query = new URL(fetch.mock.calls[0][0]).searchParams;
    expect(Object.fromEntries(query)).toEqual({ search: 'A&B', productTypes: '4', productTypesOrMore: 'true',
      dateFrom: '2026-10-05', dateTo: '2026-10-05', status: 'picking', sortBy: 'updatedDate',
      sortDirection: 'asc', page: '3', pageSize: '20' });
    expect(fetch.mock.calls[0][1]).not.toHaveProperty('body');
  });

  it('rejects a missing management snapshot after deleting a user', async () => {
    fetch.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(deleteManagement('users', 7)).rejects.toMatchObject({ code: 'invalid_response' });
    expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'DELETE' });
  });

  it.each([
    ['JSON', () => completeOrders([7])],
    ['PDF', () => printShippingLabels([7])],
  ])('retains validation details and error codes for a rejected %s request', async (_type, call) => {
    const details = { code: 'validation_failed', errors: { orderIds: ['Order is unavailable'], status: ['Status changed'] } };
    fetch.mockResolvedValue(new Response(JSON.stringify(details), { status: 400 }));
    await expect(call()).rejects.toMatchObject({ status: 400, code: 'validation_failed',
      message: 'Order is unavailable Status changed', details });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['JSON', () => completeOrders([7]), 'ไม่สามารถเปลี่ยนสถานะ Order เป็น Completed ได้'],
    ['PDF', () => printShippingLabels([7]), 'ไม่สามารถสร้าง Shipping Label ได้'],
  ])('retains the fallback and HTTP status when a %s request returns HTML', async (_type, call, message) => {
    fetch.mockResolvedValue(new Response('<html>Service unavailable</html>', { status: 503 }));
    await expect(call()).rejects.toMatchObject({ status: 503, message });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('rejects an integration business failure returned with HTTP 200', async () => {
    fetch.mockResolvedValue(new Response('{"succeeded":false,"message":"Sync failed"}'));
    const signal = new AbortController().signal;
    await expect(syncAmazeOrders({ integrationChannelId: 5, integrationCode: 'AMAZE', sourceChannelCode: 'AXTRA_MALL', canFetchOrders: true, integrationName: 'Amaze' }, {}, signal))
      .rejects.toMatchObject({ status: 200, message: 'Sync failed' });
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(false);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ integrationChannelId: 5, fetchAllPages: true });
    expect(localStorage.getItem('token')).toBe('first-token');
  });

  it('reports seller authentication failure without clearing the warehouse session', async () => {
    fetch.mockResolvedValue(new Response('{"succeeded":false,"message":"Seller token expired"}', { status: 401 }));
    await expect(syncAmazeOrders({ integrationChannelId: 7, integrationCode: 'AMAZE', sourceChannelCode: 'AXTRA_MALL', canFetchOrders: true, integrationName: 'Amaze' },
      { updatedFrom: '2026-10-05T10:00:00+07:00', updatedTo: '2026-10-05T11:00:00+07:00' }))
      .rejects.toMatchObject({ status: 401, message: 'Seller token expired' });
    expect(localStorage.getItem('token')).toBe('first-token');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
      integrationChannelId: 7,
      fetchAllPages: true,
      query: { updated_from: '2026-10-05T03:00:00.000Z', updated_to: '2026-10-05T04:00:00.000Z' },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('retains channel data validation after a successful response', async () => {
    fetch.mockResolvedValue(new Response('{"succeeded":true,"data":{}}'));
    await expect(getOrderIntegrationChannels()).rejects.toThrow('รูปแบบข้อมูลช่องทางขายไม่ถูกต้อง');
  });

  it('returns the Pick List PDF and its number from the response headers', async () => {
    fetch.mockResolvedValue(new Response('%PDF-current', { headers: { 'Content-Type': 'application/pdf', 'X-Pick-List-Number': 'PL-7' } }));
    const result = await printPickList([7]);
    expect(result.pickListNo).toBe('PL-7');
    expect(result.pdf.type).toBe('application/pdf');
    expect(await result.pdf.text()).toBe('%PDF-current');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ orderIds: [7], warehouseId: 1 });
  });

  it.each([
    [{ 'X-Shipping-Label-Count': '2' }, 2],
  ])('returns the validated shipping label count from headers', async (headers, count) => {
    fetch.mockResolvedValue(new Response('%PDF-labels', { headers: { ...headers, 'Content-Type': 'application/pdf' } }));
    const result = await printShippingLabels([7, 8]);
    expect(result.count).toBe(count);
    expect(await result.pdf.text()).toBe('%PDF-labels');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ orderIds: [7, 8] });
  });

  it('propagates cancellation without regenerating or repeating a PDF request', async () => {
    const controller = new AbortController();
    const aborted = new DOMException('Cancelled', 'AbortError');
    controller.abort(aborted);
    await expect(getPickListPdf('PL-7', controller.signal)).rejects.toBe(aborted);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([{}, { 'X-Shipping-Label-Count': '5' }, { 'X-Shipping-Label-Count': 'invalid' }])('rejects missing or mismatched shipping label count %j', async headers => {
    fetch.mockResolvedValue(new Response('%PDF-labels', { headers: { ...headers, 'Content-Type': 'application/pdf' } }));
    await expect(printShippingLabels([7, 8])).rejects.toMatchObject({ code: 'invalid_response', outcomeUnknown: true });
  });
});

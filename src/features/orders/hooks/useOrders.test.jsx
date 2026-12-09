import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useOrders } from './useOrders';
import { API_TIMEOUT_MS } from '../../../config/api';
import { logger } from '../../../utils/logger';
import { orderList, orderRow } from '../../../test/apiFixtures';

vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'orders-load-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear(); localStorage.setItem('token', 'valid-session');
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const response = orders => new Response(JSON.stringify({ ...orderList, orders: orders.map(value => ({ ...orderRow, ...value })) }));

describe('Orders list request lifetime', () => {
  it('shows a readable error for malformed Orders and recovers after refresh', async () => {
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ ...orderList, orders: {} })))
      .mockResolvedValueOnce(response([]));
    const filters = { page: 1 };
    const { result } = renderHook(() => useOrders(filters));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toContain('รูปแบบข้อมูล');
    expect(result.current.orders).toEqual([]);
    expect(fetch).toHaveBeenCalledOnce();
    await act(async () => { result.current.refresh(); });
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
  });
  it('aborts superseded filters and ignores their late errors', async () => {
    let finishOld;
    fetch.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }))
      .mockResolvedValueOnce(response([{ orderId: 2 }]));
    const { result, rerender } = renderHook(filters => useOrders(filters), { initialProps: { search: 'old' } });
    expect(fetch).toHaveBeenCalledOnce();
    rerender({ search: 'new' });
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    await waitFor(() => expect(result.current.orders).toEqual([{ ...orderRow, orderId: 2 }]));
    await act(async () => { finishOld(new Response('{"message":"Old failure"}', { status: 503 })); });
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(false);
    expect(result.current.orders).toEqual([{ ...orderRow, orderId: 2 }]);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('aborts the current read when the page unmounts', async () => {
    fetch.mockImplementation(() => new Promise(() => {}));
    const filters = { page: 1 };
    const { unmount } = renderHook(() => useOrders(filters));
    unmount();
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => {});
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('ends the loading state after timeout and allows an explicit refresh', async () => {
    vi.useFakeTimers();
    fetch.mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce(response([{ orderId: 3 }]));
    const filters = { page: 1 };
    const { result } = renderHook(() => useOrders(filters));
    await act(async () => { await vi.advanceTimersByTimeAsync(API_TIMEOUT_MS); });
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toContain('ระบบตอบกลับช้าเกินไป');
    expect(fetch).toHaveBeenCalledOnce();
    await act(async () => { result.current.refresh(); });
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.orders).toEqual([{ ...orderRow, orderId: 3 }]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

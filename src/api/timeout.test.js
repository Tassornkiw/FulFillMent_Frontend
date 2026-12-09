import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchApi } from './client';
import { requestJson, requestBlob } from './request';
import { completeOrders } from '../features/orders/api/orders';
import { printPickList } from '../features/orders/api/reports';
import { fetchIntegrationOrders, previewAmazeOrders } from '../features/order-integration/api/orderIntegration';
import { API_TIMEOUT_MS, API_LONG_TIMEOUT_MS } from '../config/api';
import { logger } from '../utils/logger';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'timeout-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  vi.useFakeTimers(); vi.clearAllMocks();
  localStorage.clear(); localStorage.setItem('token', 'valid-session');
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const never = () => new Promise(() => {});

describe('API request deadlines and cancellation', () => {
  it.each([
    ['normal API', () => fetchApi('/Order'), API_TIMEOUT_MS],
    ['mutation', () => completeOrders([7]), API_TIMEOUT_MS],
    ['PDF', () => printPickList([7]), API_LONG_TIMEOUT_MS],
    ['integration fetch', () => fetchIntegrationOrders({ canFetchOrders: true, fetchPath: '/integrations/amaze/orders', integrationName: 'Amaze' }, {}), API_LONG_TIMEOUT_MS],
    ['integration preview', () => previewAmazeOrders(7, {}), API_LONG_TIMEOUT_MS],
  ])('bounds a stalled %s without retrying or clearing the session', async (_kind, request, deadline) => {
    fetch.mockImplementation(never);
    const result = request().catch(error => error);
    await vi.advanceTimersByTimeAsync(deadline - 1);
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    const error = await result;
    expect(error).toMatchObject({ name: 'TimeoutError', code: 'request_timeout', timeoutMs: deadline });
    expect(error.message).toContain('ตรวจสอบข้อมูลล่าสุด');
    expect(fetch.mock.calls[0][1].signal.reason).toBe(error);
    expect(fetch).toHaveBeenCalledOnce();
    expect(localStorage.getItem('token')).toBe('valid-session');
    expect(logger.warn).toHaveBeenCalledWith('api.request_timed_out', expect.objectContaining({ timeoutMs: deadline }));
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ['JSON', () => requestJson('/Order', { timeoutMs: 100 }), { ok: true, status: 200, json: never }],
    ['nullable JSON', () => requestJson('/Order', { timeoutMs: 100, allowEmpty: true }), { ok: true, status: 200, json: never }],
    ['PDF', () => requestBlob('/report', { timeoutMs: 100 }), { ok: true, status: 200, headers: new Headers({ 'Content-Type': 'application/pdf' }), blob: never }],
    ['HTTP error body', () => requestJson('/Order', { timeoutMs: 100 }), { ok: false, status: 503, json: never }],
    ['session error body', () => requestJson('/Order', { timeoutMs: 100 }), { ok: false, status: 401, clone: () => ({ json: never }) }],
  ])('keeps the deadline active while reading %s', async (_kind, request, response) => {
    fetch.mockResolvedValue(response);
    const result = request().catch(error => error);
    await vi.advanceTimersByTimeAsync(100);
    expect(await result).toMatchObject({ code: 'request_timeout' });
    expect(localStorage.getItem('token')).toBe('valid-session');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('forwards external cancellation while reading a body and removes its listener', async () => {
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    fetch.mockResolvedValue({ ok: true, status: 200, json: never });
    const result = requestJson('/Order', { signal: controller.signal }).catch(error => error);
    await vi.advanceTimersByTimeAsync(0);
    const reason = new DOMException('Page changed', 'AbortError');
    controller.abort(reason);
    expect(await result).toBe(reason);
    expect(fetch.mock.calls[0][1].signal.reason).toBe(reason);
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('cleans the deadline after success and failure without aborting a completed request', async () => {
    fetch.mockResolvedValueOnce(new Response('{}')).mockRejectedValueOnce(new TypeError('offline'));
    await expect(requestJson('/Order')).resolves.toEqual({});
    await expect(requestJson('/Order')).rejects.toThrow('ไม่สามารถเชื่อมต่อระบบได้');
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(API_LONG_TIMEOUT_MS);
    expect(fetch.mock.calls.every(([, options]) => !options.signal.aborted)).toBe(true);
  });

  it('honors cancellation on a Request object', async () => {
    const controller = new AbortController();
    const request = new Request('https://api.example.test/Order', { signal: controller.signal });
    fetch.mockImplementation(never);
    const result = fetchApi(request).catch(error => error);
    controller.abort();
    expect(await result).toMatchObject({ name: 'AbortError' });
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('ignores a late session rejection after timeout', async () => {
    let resolveBody;
    const body = new Promise(resolve => { resolveBody = resolve; });
    fetch.mockResolvedValue({ ok: false, status: 401, clone: () => ({ json: () => body }) });
    const result = requestJson('/Order', { timeoutMs: 100 }).catch(error => error);
    await vi.advanceTimersByTimeAsync(100);
    expect(await result).toMatchObject({ code: 'request_timeout' });
    resolveBody({ code: 'session_absolute_expired' });
    await vi.advanceTimersByTimeAsync(0);
    expect(localStorage.getItem('token')).toBe('valid-session');
    expect(localStorage.getItem('reauthenticationToken')).toBeNull();
  });
});

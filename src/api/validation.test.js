import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { login, refreshCurrentUser, recordActivity, reauthenticate } from './auth';
import { getOrders, completeOrders, cancelOrder, moveOrderBackToPending } from '../features/orders/api/orders';
import { loadManagement, saveManagement, deleteManagement } from '../features/user-management/api/userManagement';
import { getOrderIntegrationChannels, previewAmazeOrders, fetchIntegrationOrders } from '../features/order-integration/api/orderIntegration';
import { orderList, orderRow, orderChange, managementSnapshot, integrationChannel, previewResult, previewOrder } from '../test/apiFixtures';
import { SESSION_UPDATED_EVENT } from '../utils/session';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'validation-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
const profile = { user_id: 1, username: 'warehouse.user', role: 'User' };
const timing = { serverTime: '2026-10-07T00:00:00Z', idleExpiresAt: '2026-10-07T00:30:00Z', absoluteExpiresAt: '2026-10-07T16:00:00Z',
  idleTimeoutSeconds: 1800, absoluteTimeoutSeconds: 57600, idleWarningSeconds: 120, absoluteWarningSeconds: 600 };
const json = body => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
beforeEach(() => {
  localStorage.clear(); localStorage.setItem('token', 'valid-token'); localStorage.setItem('currentUser', JSON.stringify(profile));
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

describe('API success response validation', () => {
  it.each([
    ['Orders list', () => getOrders(), { ...orderList, orders: 'invalid' }],
    ['Orders row', () => getOrders(), { ...orderList, orders: [null] }],
    ['Order ID', () => getOrders(), { ...orderList, orders: [{ ...orderRow, orderId: '7' }] }],
    ['Order items', () => getOrders(), { ...orderList, orders: [{ ...orderRow, items: {} }] }],
    ['Order item label', () => getOrders(), { ...orderList, orders: [{ ...orderRow, items: [{ productName: {}, quantity: 1 }] }] }],
    ['Order tracking', () => getOrders(), { ...orderList, orders: [{ ...orderRow, trackingNumbers: 'ABC' }] }],
    ['Order total', () => getOrders(), { ...orderList, orders: [{ ...orderRow, total: 'NaN' }] }],
    ['Order customer', () => getOrders(), { ...orderList, orders: [{ ...orderRow, customer: {} }] }],
    ['tab count', () => getOrders(), { ...orderList, tabs: { ...orderList.tabs, all: -1 } }],
    ['paging', () => getOrders(), { ...orderList, pagination: { ...orderList.pagination, pageSize: 0 } }],
    ['page range', () => getOrders(), { ...orderList, pagination: { ...orderList.pagination, page: 3 } }],
    ['complete result', () => completeOrders([7]), {}],
    ['cancel result', () => cancelOrder(7, 'reason'), { ...orderChange, requiresReprint: 'false' }],
    ['move-back result', () => moveOrderBackToPending(7, 'reason'), null],
    ['management list', () => loadManagement(), { users: {}, roles: [] }],
    ['management user', () => loadManagement(), { users: [{ id: '1', username: 'test', firstName: 'Test', roleId: '1', status: {} }], roles: [] }],
    ['management role', () => loadManagement(), { users: [], roles: [{ id: '1', name: {}, system: true }] }],
    ['management save', () => saveManagement('users', { username: 'test' }, true), null],
    ['management delete', () => deleteManagement('users', 1), {}],
    ['channel list', () => getOrderIntegrationChannels(), { data: null }],
    ['channel name', () => getOrderIntegrationChannels(), { data: [{ ...integrationChannel, integrationName: {} }] }],
    ['channel enabled', () => getOrderIntegrationChannels(), { data: [{ ...integrationChannel, canFetchOrders: 'true' }] }],
    ['Preview rows', () => previewAmazeOrders(7, {}), { ...previewResult, orders: {} }],
    ['Preview packages', () => previewAmazeOrders(7, {}), { ...previewResult, orders: [{ ...previewOrder, packages: null }] }],
    ['Preview tracking', () => previewAmazeOrders(7, {}), { ...previewResult, orders: [{ ...previewOrder, packages: [{ items: [], trackingNumbers: {} }] }] }],
    ['Preview issue', () => previewAmazeOrders(7, {}), { ...previewResult, issues: [{ message: {} }] }],
    ['raw provider response', () => fetchIntegrationOrders(integrationChannel, {}), null],
  ])('rejects malformed %s without replaying the action or changing the session', async (_name, action, data) => {
    fetch.mockResolvedValue(json(data));
    await expect(action()).rejects.toMatchObject({ name: 'ApiResponseError', code: 'invalid_response' });
    expect(fetch).toHaveBeenCalledOnce();
    expect(localStorage.getItem('token')).toBe('valid-token');
    expect(JSON.parse(localStorage.getItem('currentUser'))).toEqual(profile);
  });

  it.each([
    ['login without token', () => login('test', 'password'), profile],
    ['profile with invalid role', () => refreshCurrentUser(), { ...profile, role: {}, session: timing }],
    ['login with invalid timing', () => login('test', 'password'), { ...profile, token: 'new-token', session: { ...timing, idleTimeoutSeconds: '1800' } }],
    ['activity with invalid deadline', () => recordActivity(), { session: { ...timing, idleExpiresAt: 'invalid-date' } }],
    ['renewal without token', () => reauthenticate('password'), profile],
    ['login without timing', () => login('test', 'password'), { ...profile, token: 'new-token' }],
    ['profile without timing', () => refreshCurrentUser(), profile],
    ['renewal without timing', () => reauthenticate('password'), { ...profile, token: 'new-token' }],
    ['profile with malformed policy duration', () => refreshCurrentUser(), { ...profile, session: { ...timing, absoluteTimeoutSeconds: '16 hours' } }],
  ])('rejects %s before updating storage or notifying pages', async (_name, action, data) => {
    const updated = vi.fn();
    window.addEventListener(SESSION_UPDATED_EVENT, updated);
    try {
      fetch.mockResolvedValue(json(data));
      await expect(action()).rejects.toMatchObject({ code: 'invalid_response' });
      expect(localStorage.getItem('token')).toBe('valid-token');
      expect(JSON.parse(localStorage.getItem('currentUser'))).toEqual(profile);
      expect(localStorage.getItem('sessionInfo')).toBeNull();
      expect(updated).not.toHaveBeenCalled();
    } finally { window.removeEventListener(SESSION_UPDATED_EVENT, updated); }
  });

  it.each([
    ['Orders', () => getOrders(), orderList],
    ['management', () => loadManagement(), managementSnapshot],
    ['channels', () => getOrderIntegrationChannels(), { data: [] }],
    ['Preview', () => previewAmazeOrders(7, {}), previewResult],
    ['nullable Order fields', () => getOrders(), { ...orderList, orders: [{ ...orderRow, customer: null, pickListNo: null, sourceStatus: null }] }],
  ])('accepts valid empty/nullable %s and additional Backend fields', async (_name, action, data) => {
    fetch.mockResolvedValue(json({ ...data, futureField: { enabled: true } }));
    await expect(action()).resolves.toBeDefined();
  });

  it('accepts a fully nested Preview with nullable provider labels', async () => {
    const data = { ...previewResult, returnedCount: 1, orders: [{ ...previewOrder, packages: [{ packageNumber: null,
      trackingNumbers: ['ABC'], items: [{ productName: null, sku: null, sellerSku: 'SKU', quantity: null }] }],
    requests: [{ type: null, status: 'confirmed', reason: null }], issues: [{ message: 'Check status' }] }] };
    fetch.mockResolvedValue(json(data));
    await expect(previewAmazeOrders(7, {})).resolves.toEqual(data);
  });

  it('accepts an issued session and stores the validated timing', async () => {
    fetch.mockResolvedValue(json({ ...profile, token: 'new-token', session: timing }));
    await login('test', 'password');
    expect(localStorage.getItem('token')).toBe('new-token');
    expect(JSON.parse(localStorage.getItem('sessionInfo'))).toMatchObject({ token: 'new-token', idleTimeout: 1800_000, absoluteTimeout: 57600_000 });
  });

  it.each(['<html>Proxy error</html>', '{invalid', ''])('turns a malformed JSON success into a readable API error', async body => {
    fetch.mockResolvedValue(new Response(body));
    await expect(getOrders()).rejects.toMatchObject({ code: 'invalid_response', message: expect.stringContaining('รูปแบบข้อมูล') });
  });
});

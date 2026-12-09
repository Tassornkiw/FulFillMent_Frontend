import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { completeOrders } from '../features/orders/api/orders';
import { printPickList } from '../features/orders/api/reports';
import { pendingMutations, getMutationOperation, acknowledgeMutation } from './mutation';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'mutation-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
beforeEach(() => {
  localStorage.clear(); localStorage.setItem('token', 'session');
  localStorage.setItem('currentUser', JSON.stringify({ user_id: 2 }));
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

it('recovers a lost response by reading the durable operation without replaying the POST', async () => {
  fetch.mockRejectedValueOnce(new TypeError('connection dropped'));
  const failure = await completeOrders([104]).catch(error => error);
  expect(failure).toMatchObject({ outcomeUnknown: true, operationId: expect.any(String) });
  const sentId = fetch.mock.calls[0][1].headers.get('X-Operation-ID');
  expect(sentId).toMatch(/^[a-f0-9]{12}4[a-f0-9]{3}[89ab][a-f0-9]{15}$/);
  expect(pendingMutations()[0]).toMatchObject({ id: sentId, ownerId: 2, orderIds: [104] });
  await expect(completeOrders([104])).rejects.toMatchObject({ code: 'mutation_pending' });
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ operationId: sentId,
    state: 'Succeeded', httpStatus: 200, result: { completedCount: 1 } })));
  await expect(getMutationOperation(sentId)).resolves.toMatchObject({ state: 'Succeeded' });
  expect(fetch.mock.calls[1][1].method).toBeUndefined();
  expect(pendingMutations()).toHaveLength(1);
  acknowledgeMutation(sentId);
  expect(pendingMutations()).toHaveLength(0);
});

it('keeps malformed successful documents pending and never reports generation success', async () => {
  fetch.mockResolvedValue(new Response('<html>fallback</html>', { headers: { 'Content-Type': 'text/html' } }));
  await expect(printPickList([7])).rejects.toMatchObject({ code: 'invalid_response', outcomeUnknown: true });
  expect(pendingMutations()).toHaveLength(1);
});

it('does not treat a cancelled connection as proof that the business command was rejected', async () => {
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'request_cancelled', message: 'Connection cancelled' }), { status: 499 }));
  await expect(completeOrders([104])).rejects.toMatchObject({ outcomeUnknown: true, code: 'request_cancelled' });
  expect(pendingMutations()).toHaveLength(1);
  await expect(completeOrders([104])).rejects.toMatchObject({ code: 'mutation_pending' });
  expect(fetch).toHaveBeenCalledOnce();
});

it('removes a definitively rejected command and scopes pending recovery to the logged-in user', async () => {
  fetch.mockResolvedValueOnce(new Response('{"message":"State conflict"}', { status: 409 }));
  await expect(completeOrders([104])).rejects.toMatchObject({ status: 409 });
  expect(pendingMutations()).toHaveLength(0);
  fetch.mockRejectedValueOnce(new TypeError('offline'));
  await completeOrders([104]).catch(() => {});
  localStorage.setItem('currentUser', JSON.stringify({ user_id: 3 }));
  expect(pendingMutations()).toHaveLength(0);
  localStorage.setItem('currentUser', JSON.stringify({ user_id: 2 }));
  expect(pendingMutations()).toHaveLength(1);
});

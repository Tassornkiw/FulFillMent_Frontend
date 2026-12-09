import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { completeOrders } from '../api/orders';
import { useMutationRecovery } from './useMutationRecovery';
import { pendingMutations } from '../../../api/mutation';

vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'recovery-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
beforeEach(() => {
  localStorage.clear(); localStorage.setItem('token', 'session');
  localStorage.setItem('currentUser', JSON.stringify({ user_id: 2 }));
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

it('keeps mutations paused until a terminal outcome and a successful list refresh, without replaying the command', async () => {
  fetch.mockRejectedValueOnce(new TypeError('connection dropped'));
  await completeOrders([104]).catch(() => {});
  const id = pendingMutations()[0].id;
  const response = state => new Response(JSON.stringify({ operationId: id, state, httpStatus: state === 'Running' ? null : 200,
    result: state === 'Running' ? null : { completedCount: 1 } }));
  fetch.mockResolvedValueOnce(response('Running'));
  const { result, unmount } = renderHook(useMutationRecovery);
  await waitFor(() => expect(result.current.results[id]?.state).toBe('Running'));
  expect(result.current.resolved).toBe(false);
  expect(result.current.blocked).toBe(true);
  fetch.mockResolvedValueOnce(response('Succeeded'));
  act(() => result.current.checkAgain());
  await waitFor(() => expect(result.current.resolved).toBe(true));
  const recovered = vi.fn();
  await act(() => result.current.acknowledge(vi.fn().mockResolvedValue(false), recovered));
  expect(result.current.blocked).toBe(true);
  expect(recovered).not.toHaveBeenCalled();
  await act(() => result.current.acknowledge(vi.fn().mockResolvedValue(true), recovered));
  expect(result.current.blocked).toBe(false);
  expect(recovered).toHaveBeenCalledOnce();
  expect(fetch.mock.calls.filter(([, options]) => options.method === 'POST')).toHaveLength(1);
  unmount();
});

it('retains an Unknown outcome across a mounted page and prevents acknowledging it', async () => {
  fetch.mockRejectedValueOnce(new TypeError('offline'));
  await completeOrders([104]).catch(() => {});
  const id = pendingMutations()[0].id;
  fetch.mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ operationId: id, state: 'Unknown', httpStatus: 503, result: {} }))));
  const first = renderHook(useMutationRecovery);
  await waitFor(() => expect(first.result.current.results[id]?.state).toBe('Unknown'));
  first.unmount();
  const second = renderHook(useMutationRecovery);
  await waitFor(() => expect(second.result.current.results[id]?.state).toBe('Unknown'));
  const refresh = vi.fn();
  await act(() => second.result.current.acknowledge(refresh, vi.fn()));
  expect(refresh).not.toHaveBeenCalled();
  expect(second.result.current.blocked).toBe(true);
});

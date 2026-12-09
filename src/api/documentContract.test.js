import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { requestBlob } from './request';
import { printPickList } from '../features/orders/api/reports';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'document-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
beforeEach(() => { localStorage.clear(); vi.stubGlobal('fetch', vi.fn()); });
afterEach(() => vi.unstubAllGlobals());

it.each([
  ['text/html', '<html>fallback</html>'], ['application/pdf', ''],
  ['application/pdf', 'not a PDF'], ['application/json', '{}'],
])('rejects an invalid successful document %s / %s', async (type, content) => {
  fetch.mockResolvedValue(new Response(content, { headers: { 'Content-Type': type } }));
  await expect(requestBlob('/document')).rejects.toMatchObject({ code: 'invalid_response' });
});

it('rejects a generated Pick List whose number header is absent', async () => {
  fetch.mockResolvedValue(new Response('%PDF-valid', { headers: { 'Content-Type': 'application/pdf' } }));
  await expect(printPickList([7])).rejects.toMatchObject({ code: 'invalid_response', outcomeUnknown: true });
});

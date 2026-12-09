import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPickListPdf, printPickList, regeneratePickList } from './reports';
import { API_ENDPOINTS } from '../../../config';

vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'req-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

describe('Pick List report recovery', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('token', 'qa-session');
    vi.stubGlobal('fetch', vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it('exposes the existing list number when initial PDF generation fails', async () => {
    fetch.mockResolvedValue(new Response(JSON.stringify({ message: 'PDF failed', pickListNo: 'PL-1', reportState: 'Failed' }), { status: 503 }));
    await expect(printPickList([1])).rejects.toMatchObject({ pickListNo: 'PL-1', reportState: 'Failed' });
  });

  it('Reprint recovers a stale or failed PDF using the same list number and session', async () => {
    const pdf = new Blob(['%PDF-current revision'], { type: 'application/pdf' });
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'pick_list_document_not_ready' }), { status: 409 }))
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'Content-Type': 'application/pdf', 'X-Pick-List-Number': 'PL-1' }), blob: async () => pdf });
    const signal = new AbortController().signal;
    await expect(getPickListPdf('PL-1', signal)).resolves.toBe(pdf);
    expect(fetch).toHaveBeenNthCalledWith(2, `${API_ENDPOINTS.REPORTS.PICK_LIST('PL-1')}/regenerate`,
      expect.objectContaining({ method: 'POST', signal: expect.any(AbortSignal) }));
    expect(fetch.mock.calls.every(([, options]) => !options.signal.aborted)).toBe(true);
    expect(fetch.mock.calls[1][1].headers.get('Authorization')).toBe('Bearer qa-session');
  });

  it.each([404, 500])('does not regenerate on HTTP %s', async status => {
    fetch.mockResolvedValue(new Response(JSON.stringify({ message: 'Unavailable' }), { status }));
    await expect(getPickListPdf('PL-1')).rejects.toThrow('Unavailable');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the list number when an explicit retry also fails', async () => {
    fetch.mockResolvedValue(new Response(JSON.stringify({ message: 'Retry failed' }), { status: 503 }));
    await expect(regeneratePickList('PL-1')).rejects.toMatchObject({ pickListNo: 'PL-1', message: 'Retry failed' });
  });
});

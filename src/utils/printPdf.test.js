import { afterEach, describe, expect, it, vi } from 'vitest';
import { openPdfPrintDialog } from './printPdf';

afterEach(() => {
  document.querySelectorAll('.pick-print-frame').forEach(frame => frame.remove());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function mockUrls() {
  vi.stubGlobal('URL', {
    createObjectURL: vi.fn(() => 'blob:document'),
    revokeObjectURL: vi.fn(),
  });
}

describe('openPdfPrintDialog', () => {
  it('opens print and releases the document after the retention period', () => {
    vi.useFakeTimers();
    mockUrls();
    const onOpened = vi.fn();
    openPdfPrintDialog(new Blob(), { title: 'Pick List', onOpened });
    const frame = document.querySelector('iframe');
    const print = vi.spyOn(frame.contentWindow, 'print').mockImplementation(() => {});
    vi.spyOn(frame.contentWindow, 'focus').mockImplementation(() => {});
    frame.onload();
    expect(frame.title).toBe('Pick List');
    expect(print).toHaveBeenCalledOnce();
    expect(onOpened).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(60_000);
    expect(frame.isConnected).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:document');
  });

  it('reports print failures and still releases resources', () => {
    vi.useFakeTimers();
    mockUrls();
    const onError = vi.fn();
    openPdfPrintDialog(new Blob(), { onError });
    const frame = document.querySelector('iframe');
    vi.spyOn(frame.contentWindow, 'focus').mockImplementation(() => {});
    vi.spyOn(frame.contentWindow, 'print').mockImplementation(() => { throw new Error('blocked'); });
    frame.onload();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'blocked' }));
    vi.advanceTimersByTime(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
  });

  it('releases resources when the document cannot load', () => {
    mockUrls();
    const onError = vi.fn();
    openPdfPrintDialog(new Blob(), { onError });
    document.querySelector('iframe').onerror();
    expect(onError).toHaveBeenCalledOnce();
    expect(document.querySelector('iframe')).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledOnce();
  });
});

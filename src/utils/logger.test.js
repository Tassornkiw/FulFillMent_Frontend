import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from './logger';

describe('frontend log delivery', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sends only important events and warnings, with sensitive fields redacted', async () => {
    vi.useFakeTimers();
    const send = vi.fn().mockResolvedValue({ status: 202 });
    vi.stubGlobal('fetch', send);

    logger.debug('api.request_started');
    logger.info('orders.load_succeeded');
    logger.info('orders.completion_succeeded', { completedCount: 2 });
    logger.warn('api.request_rejected', { status: 500, authorization: 'Bearer private' });

    await vi.advanceTimersByTimeAsync(2_000);

    expect(send).toHaveBeenCalledOnce();
    const events = JSON.parse(send.mock.calls[0][1].body);
    expect(events.map(entry => entry.event)).toEqual([
      'orders.completion_succeeded',
      'api.request_rejected',
    ]);
    expect(events[1].context.authorization).toBe('[REDACTED]');
  });
});

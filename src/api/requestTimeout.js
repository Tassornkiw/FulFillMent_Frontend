/** Bound the entire operation, including response body reads, and forward caller cancellation. */
export async function withRequestTimeout(signal, timeoutMs, operation) {
  const controller = new AbortController();
  const onCancel = () => controller.abort(signal.reason);
  const timeoutError = Object.assign(new Error('ระบบตอบกลับช้าเกินไป กรุณาตรวจสอบข้อมูลล่าสุดก่อนลองอีกครั้ง'), {
    name: 'TimeoutError', code: 'request_timeout', timeoutMs,
  });
  let timer;
  let onAbort;
  try {
    if (signal?.aborted) onCancel();
    else signal?.addEventListener('abort', onCancel, { once: true });
    controller.signal.throwIfAborted();
    const aborted = new Promise((_, reject) => {
      onAbort = () => reject(controller.signal.reason);
      controller.signal.addEventListener('abort', onAbort, { once: true });
    });
    timer = setTimeout(() => controller.abort(timeoutError), timeoutMs);
    // The race also settles promptly if a response reader ignores the signal.
    return await Promise.race([operation(controller.signal), aborted]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onCancel);
    controller.signal.removeEventListener('abort', onAbort);
  }
}

// Keep the frame alive while the browser print dialog is open.
export function openPdfPrintDialog(pdf, { title, onError, onOpened } = {}) {
  const url = URL.createObjectURL(pdf);
  const frame = document.createElement('iframe');
  const cleanup = () => {
    frame.remove();
    URL.revokeObjectURL(url);
  };
  frame.className = 'pick-print-frame';
  frame.title = title || 'PDF print document';
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
      onOpened?.();
    } catch (error) {
      onError?.(error);
    } finally {
      window.setTimeout(cleanup, 60_000);
    }
  };
  frame.onerror = () => {
    cleanup();
    onError?.(new Error('Unable to load PDF print document'));
  };
  try {
    document.body.appendChild(frame);
  } catch (error) {
    cleanup();
    throw error;
  }
}

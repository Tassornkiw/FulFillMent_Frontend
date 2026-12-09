import { useEffect, useId, useRef } from 'react';

const activeDialogIds = [];
let openDialogCount = 0;

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const isFocusable = element => {
  if (element.tabIndex < 0 || element.matches(':disabled') || element.closest('[hidden], [inert]')) return false;
  for (let node = element; node; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
  }
  return true;
};

export function useDialogAccessibility({ isOpen, onClose }) {
  const dialogRef = useRef(null);
  const dialogId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousFocus = document.activeElement;
    const id = dialogId;
    activeDialogIds.push(id);
    openDialogCount += 1;
    document.body.classList.add('modal-open');

    const focusInitialElement = () => {
      const dialog = dialogRef.current;
      if (!dialog) return;
      const initialFocus = [...dialog.querySelectorAll('[data-dialog-initial-focus]')].find(isFocusable);
      (initialFocus || dialog).focus();
    };
    const focusTimer = window.setTimeout(focusInitialElement, 0);

    const onKeyDown = event => {
      if (activeDialogIds.at(-1) !== id) return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }

      if (event.key !== 'Tab') return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusableElements = [...dialog.querySelectorAll(focusableSelector)]
        .filter(isFocusable);

      if (focusableElements.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusableElements[0];
      const last = focusableElements.at(-1);
      const outsideControls = !focusableElements.includes(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || outsideControls)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || outsideControls)) {
        event.preventDefault();
        first.focus();
      }
    };

    const onFocusIn = event => {
      const dialog = dialogRef.current;
      if (activeDialogIds.at(-1) !== id || !dialog || dialog.contains(event.target)) return;
      const first = [...dialog.querySelectorAll(focusableSelector)].find(isFocusable);
      (first || dialog).focus();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
      const index = activeDialogIds.lastIndexOf(id);
      if (index >= 0) activeDialogIds.splice(index, 1);
      openDialogCount -= 1;
      if (openDialogCount === 0) document.body.classList.remove('modal-open');
      previousFocus?.focus?.();
    };
  }, [dialogId, isOpen]);

  return dialogRef;
}

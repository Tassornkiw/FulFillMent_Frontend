import { useEffect, useRef } from 'react';
import { useDialogAccessibility } from './useDialogAccessibility';

export function useSessionDialog({ isOpen, onClose, onBlockedChange }) {
  const overlayRef = useRef(null);
  // Order dialogs use portals outside Layout. Freeze those controls too, retaining
  // their nodes and React state until the session dialog is closed.
  useEffect(() => {
    if (!isOpen) return undefined;
    const previousFocus = document.activeElement;
    const previous = new Map();
    const freeze = () => {
      for (const element of document.body.children) {
        if (element === overlayRef.current || previous.has(element)) continue;
        previous.set(element, element.hasAttribute('inert'));
        element.setAttribute('inert', '');
      }
    };
    freeze();
    const observer = new MutationObserver(freeze);
    observer.observe(document.body, { childList: true });
    return () => {
      observer.disconnect();
      for (const [element, wasInert] of previous) if (!wasInert) element.removeAttribute('inert');
      window.setTimeout(() => { if (previousFocus?.isConnected) previousFocus.focus(); }, 0);
    };
  }, [isOpen]);

  const dialogRef = useDialogAccessibility({ isOpen, onClose });
  useEffect(() => { onBlockedChange(isOpen); }, [isOpen, onBlockedChange]);

  return { overlayRef, dialogRef };
}

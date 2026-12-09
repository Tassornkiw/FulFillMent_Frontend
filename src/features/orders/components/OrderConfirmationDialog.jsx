import { createPortal } from 'react-dom';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';

export default function OrderConfirmationDialog({ titleId, busy, onClose, className = '', children }) {
  const dialogRef = useDialogAccessibility({ isOpen: true, onClose: () => { if (!busy) onClose(); } });
  return createPortal(
    <div className="pick-confirm-backdrop" role="presentation" onMouseDown={event => {
      if (event.target === event.currentTarget && !busy) onClose();
    }}>
      <section ref={dialogRef} tabIndex="-1" className={`pick-confirm-dialog${className ? ` ${className}` : ''}`}
        role="dialog" aria-modal="true" aria-labelledby={titleId}>
        {children}
      </section>
    </div>,
    document.body,
  );
}

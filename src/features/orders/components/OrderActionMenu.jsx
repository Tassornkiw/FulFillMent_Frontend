import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

function OrderActionMenu({ menu, onClose, onView, onCancel, onMoveBack }) {
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menu) return undefined;
    const closeOutside = event => {
      if (!event.target.closest('.order-action-trigger') && !event.target.closest('.order-action-popover')) onClose();
    };
    const closeOnEscape = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      menu.trigger?.focus();
      onClose();
    };
    const closeOnViewportChange = () => onClose();
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', closeOnViewportChange);
    window.addEventListener('scroll', closeOnViewportChange, true);
    const timer = window.setTimeout(() => menuRef.current?.querySelector('[role="menuitem"]')?.focus(), 0);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', closeOnViewportChange);
      window.removeEventListener('scroll', closeOnViewportChange, true);
      window.clearTimeout(timer);
    };
  }, [menu, onClose]);

  if (!menu) return null;
  const moveFocus = event => {
    const items = [...event.currentTarget.querySelectorAll('[role="menuitem"]')];
    const index = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    } else if (event.key === 'Home') { event.preventDefault(); items[0]?.focus(); }
    else if (event.key === 'End') { event.preventDefault(); items.at(-1)?.focus(); }
    else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); menu.trigger?.focus(); onClose(); }
  };
  return createPortal(<div ref={menuRef} className="order-action-popover" role="menu" aria-label={`Actions for order ${menu.order.sourceOrderNo || '—'}`} style={{ top: menu.top, right: menu.right }} onKeyDown={moveFocus}>
    <button type="button" role="menuitem" onClick={() => onView(menu)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s3.7-6 10-6 10 6 10 6-3.7 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>View details</button>
    {menu.order.status === 'Picking' && <button type="button" role="menuitem" onClick={() => onMoveBack(menu)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-2" /></svg>Move back to Pending</button>}
    {!['Cancelled', 'Completed'].includes(menu.order.status) && <button type="button" role="menuitem" className="danger" onClick={() => onCancel(menu)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.6 2.5 17.1A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.9L13.7 3.6a2 2 0 0 0-3.4 0Z" /></svg>Cancel order</button>}
  </div>, document.body);
}

export default OrderActionMenu;

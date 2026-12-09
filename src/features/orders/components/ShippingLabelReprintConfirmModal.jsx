import OrderConfirmationDialog from './OrderConfirmationDialog';
import { getChannelClass } from '../../../utils/orderPresentation';

export default function ShippingLabelReprintConfirmModal({ selectedOrders, isReprintingShippingLabel, onClose, onConfirm }) {
  return (
    <OrderConfirmationDialog titleId="shipping-label-reprint-confirm-title" busy={isReprintingShippingLabel} onClose={onClose}>
    <div className="pick-confirm-icon shipping-print-confirm-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M7 8V3h10v5M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1-2 2h-2" />
        <rect x="7" y="14" width="10" height="7" rx="1" />
      </svg>
    </div>
    <div className="pick-confirm-copy">
      <span className="pick-confirm-eyebrow">Confirmation</span>
      <h2 id="shipping-label-reprint-confirm-title">Reprint Shipping Label?</h2>
      <p>ยืนยันการพิมพ์ใบปะหน้าของ {selectedOrders.length} {selectedOrders.length === 1 ? 'Order' : 'Orders'} ที่เลือกซ้ำอีกครั้ง ระบบจะรวมเอกสารเดิมไว้ในไฟล์ PDF เดียว</p>
    </div>
    <div className="reprint-document-card">
      <span>Shipping Labels ที่จะพิมพ์ซ้ำ</span>
      <strong>{selectedOrders.length} {selectedOrders.length === 1 ? 'Order' : 'Orders'}</strong>
      <small>รวมเป็นเอกสาร PDF เดียว</small>
    </div>
    <div className="reprint-order-section">
      <span className="reprint-order-heading">Selected Orders</span>
      <div className="reprint-order-list">
        {selectedOrders.map(order => (
          <div className="reprint-order-row" key={order.orderId}>
            <strong>{order.sourceOrderNo || '—'}</strong>
            <span className={getChannelClass(order.channel)}>{order.channel || '-'}</span>
          </div>
        ))}
      </div>
    </div>
    <div className="pick-confirm-notice">
      <span>!</span>
      <p>การพิมพ์ซ้ำจะไม่สร้างใบปะหน้าใหม่ และจะไม่เปลี่ยนสถานะ Order</p>
    </div>
    <div className="pick-confirm-actions">
      <button type="button" className="pick-confirm-back" data-dialog-initial-focus disabled={isReprintingShippingLabel} onClick={() => onClose()}>Cancel</button>
      <button type="button" className="pick-confirm-submit" disabled={isReprintingShippingLabel} onClick={() => {
        onClose();
        onConfirm();
      }}>{isReprintingShippingLabel ? 'Loading Shipping Label...' : 'Confirm & Reprint'}</button>
    </div>
    </OrderConfirmationDialog>
  );
}

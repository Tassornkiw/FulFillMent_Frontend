import OrderConfirmationDialog from './OrderConfirmationDialog';
import { getChannelClass } from '../../../utils/orderPresentation';

export default function CompleteOrdersConfirmModal({ selectedOrders, isCompletingOrders, onClose, onConfirm }) {
  return (
    <OrderConfirmationDialog titleId="complete-confirm-title" busy={isCompletingOrders} onClose={onClose} className="complete-confirm-dialog">
    <div className="pick-confirm-icon complete-confirm-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="m5 12 4 4L19 6" />
      </svg>
    </div>
    <div className="pick-confirm-copy">
      <span className="pick-confirm-eyebrow complete-confirm-eyebrow">Complete orders</span>
      <h2 id="complete-confirm-title">Mark {selectedOrders.length} {selectedOrders.length === 1 ? 'order' : 'orders'} as completed?</h2>
      <p>ยืนยันว่า Pack สินค้าเสร็จและขนส่งรับสินค้าแล้ว จึงเปลี่ยนรายการที่เลือกจาก Shipping เป็น Completed</p>
    </div>
    <div className="shipping-print-confirm-summary complete-confirm-summary">
      <div className="shipping-print-summary-icon complete-summary-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
          <path d="m5 12 4 4L19 6" />
          <circle cx="12" cy="12" r="10" />
        </svg>
      </div>
      <div>
        <span>Selected Orders</span>
        <strong>{selectedOrders.length}</strong>
        <small>รายการ</small>
      </div>
      <div>
        <span>New Status</span>
        <strong className="shipping-status-preview complete-status-preview"><i /> Completed</strong>
        <small>เสร็จสมบูรณ์</small>
      </div>
    </div>
    <div className="complete-confirm-orders" aria-label="Orders to complete">
      <div className="complete-confirm-orders-head">
        <span>Selected Orders</span>
        <strong>{selectedOrders.length}</strong>
      </div>
      <div className="complete-confirm-orders-list">
        {selectedOrders.map(order => (
          <div className="complete-confirm-order" key={order.orderId}>
            <div>
              <strong>{order.sourceOrderNo || '—'}</strong>
              <span>{order.customer}</span>
            </div>
            <span className={getChannelClass(order.channel)}>{order.channel}</span>
          </div>
        ))}
      </div>
    </div>
    <div className="pick-confirm-notice complete-confirm-notice">
      <span>!</span>
      <p>เฉพาะ Order ที่อยู่ในสถานะ Shipping เท่านั้นที่สามารถเปลี่ยนเป็น Completed ได้ ระบบจะบันทึกเวลาและผู้ดำเนินการไว้</p>
    </div>
    <div className="pick-confirm-actions">
      <button
        type="button"
        className="pick-confirm-back"
        data-dialog-initial-focus
        disabled={isCompletingOrders}
        onClick={() => onClose()}
      >
        Cancel
      </button>
      <button
        type="button"
        className="pick-confirm-submit complete-confirm-submit"
        disabled={isCompletingOrders}
        onClick={onConfirm}
      >
        {isCompletingOrders ? 'Completing...' : 'Mark as Complete'}
      </button>
    </div>
    </OrderConfirmationDialog>
  );
}

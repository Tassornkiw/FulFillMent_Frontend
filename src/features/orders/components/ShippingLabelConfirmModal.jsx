import OrderConfirmationDialog from './OrderConfirmationDialog';
import { needsAmazeWaybill } from '../hooks/useOrderReports';

export default function ShippingLabelConfirmModal({ selectedOrders, isPrintingLabels, shippingLabelProgress = '', pickingActionError, onClose, onConfirm }) {
  const missingAmazeWaybillCount = selectedOrders.filter(needsAmazeWaybill).length;

  return (
    <OrderConfirmationDialog titleId="shipping-print-confirm-title" busy={isPrintingLabels} onClose={onClose}>
    <div className="pick-confirm-icon shipping-print-confirm-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
        <path d="M7 8V3h10v5M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
        <rect x="7" y="14" width="10" height="7" rx="1" />
      </svg>
    </div>
    <div className="pick-confirm-copy">
      <span className="pick-confirm-eyebrow">Confirmation</span>
      <h2 id="shipping-print-confirm-title">Generate Shipping Labels?</h2>
      <p>ยืนยันการสร้างใบปะหน้าสำหรับ {selectedOrders.length} {selectedOrders.length === 1 ? 'Order' : 'Orders'} ที่เลือก เมื่อสร้างเอกสารสำเร็จสถานะจะเปลี่ยนเป็น Shipping จากนั้นระบบจะเปิดหน้าต่างพิมพ์</p>
    </div>
    <div className="shipping-print-confirm-summary">
      <div className="shipping-print-summary-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
          <path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z" />
          <circle cx="7" cy="18" r="2" />
          <circle cx="18" cy="18" r="2" />
        </svg>
      </div>
      <div>
        <span>Selected Orders</span>
        <strong>{selectedOrders.length}</strong>
        <small>รายการ</small>
      </div>
      <div>
        <span>New Status</span>
        <strong className="shipping-status-preview"><i /> Shipping</strong>
        <small>กำลังจัดส่ง</small>
      </div>
    </div>
    <div className="pick-confirm-notice">
      <span>!</span>
      <p>
        {missingAmazeWaybillCount > 0
          ? `พบ ${missingAmazeWaybillCount} รายการจาก Amaze ที่ยังไม่มีเลขพัสดุ ระบบจะสร้าง Waybill อัตโนมัติ (เลือกรอบนัดรับเร็วที่สุด) และดึงใบปะหน้าจาก Amaze ก่อนเปลี่ยนสถานะเป็น Shipping`
          : 'กรุณาตรวจสอบรายการอีกครั้งก่อนสร้างเอกสาร ระบบจะเปลี่ยนสถานะ Order เป็น Shipping เมื่อสร้างใบปะหน้าสำเร็จ การยกเลิกหน้าต่างพิมพ์จะไม่ย้อนสถานะ'}
      </p>
    </div>
    {shippingLabelProgress && (
      <p className="shipping-print-confirm-progress" role="status">{shippingLabelProgress}</p>
    )}
    {pickingActionError && (
      <p className="shipping-print-confirm-error" role="alert">{pickingActionError}</p>
    )}
    <div className="pick-confirm-actions">
      <button
        type="button"
        className="pick-confirm-back"
        data-dialog-initial-focus
        disabled={isPrintingLabels}
        onClick={() => onClose()}
      >
        Cancel
      </button>
      <button
        type="button"
        className="pick-confirm-submit"
        disabled={isPrintingLabels}
        onClick={onConfirm}
      >
        {isPrintingLabels ? (shippingLabelProgress || 'Creating Labels...') : 'Generate & Open Print'}
      </button>
    </div>
    </OrderConfirmationDialog>
  );
}

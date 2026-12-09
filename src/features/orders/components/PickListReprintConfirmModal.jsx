import OrderConfirmationDialog from './OrderConfirmationDialog';
import { getChannelClass } from '../../../utils/orderPresentation';

export default function PickListReprintConfirmModal({ selectedPickingGroups, isReprinting, onClose, onConfirm }) {
  return (
    <OrderConfirmationDialog titleId="pick-list-reprint-confirm-title" busy={isReprinting} onClose={onClose}>
    <div className="pick-confirm-icon" aria-hidden="true">▤</div>
    <div className="pick-confirm-copy">
      <span className="pick-confirm-eyebrow">Confirmation</span>
      <h2 id="pick-list-reprint-confirm-title">Reprint Pick List?</h2>
      <p>ยืนยันการพิมพ์ Pick List <strong>{selectedPickingGroups[0].pickListNo}</strong> ซ้ำอีกครั้ง ระบบจะเปิดหน้าต่างพิมพ์เอกสารฉบับปัจจุบัน</p>
    </div>
    <div className="reprint-document-card">
      <span>Pick List ที่จะพิมพ์ซ้ำ</span>
      <strong>{selectedPickingGroups[0].pickListNo}</strong>
      <small>{selectedPickingGroups[0].document?.documentOrderCount != null
        ? `${selectedPickingGroups[0].document.documentOrderCount} Orders ทั้งเอกสาร`
        : 'พิมพ์เอกสารทั้งใบ · จำนวน Orders ทั้งเอกสารยังไม่พร้อม'}</small>
      {selectedPickingGroups[0].document?.revision && <small>Revision {selectedPickingGroups[0].document.revision}</small>}
    </div>
    <div className="reprint-order-section">
      <span className="reprint-order-heading">Orders ที่ตรงตัวกรองในหน้าจอนี้ ({selectedPickingGroups[0].orders.length})</span>
      <div className="reprint-order-list">
        {selectedPickingGroups[0].orders.map(order => (
          <div className="reprint-order-row" key={order.orderId}>
            <strong>{order.sourceOrderNo || '—'}</strong>
            <span className={getChannelClass(order.channel)}>{order.channel || '-'}</span>
          </div>
        ))}
      </div>
    </div>
    <div className="pick-confirm-notice">
      <span>!</span>
      <p>พิมพ์ Pick List ฉบับปัจจุบันทั้งใบ รวม Orders ที่ไม่แสดงตามตัวกรอง การพิมพ์ซ้ำจะไม่เปลี่ยนสถานะ Order หรือสร้าง Pick List ใหม่</p>
    </div>
    <div className="pick-confirm-actions">
      <button type="button" className="pick-confirm-back" data-dialog-initial-focus disabled={isReprinting} onClick={() => onClose()}>Cancel</button>
      <button type="button" className="pick-confirm-submit" disabled={isReprinting} onClick={() => {
        onClose();
        onConfirm();
      }}>{isReprinting ? 'Loading Pick List...' : 'Confirm & Reprint'}</button>
    </div>
    </OrderConfirmationDialog>
  );
}

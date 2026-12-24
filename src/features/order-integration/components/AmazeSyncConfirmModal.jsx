import { createPortal } from 'react-dom';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';
import { formatLocalDateTime } from '../../../utils/localDateTime';
import { SYNC_PAGE_SIZE } from '../hooks/useOrderIntegration';

export default function AmazeSyncConfirmModal({ channel, updatedFrom, updatedTo, busy, onConfirm, onCancel }) {
  const dialogRef = useDialogAccessibility({
    isOpen: Boolean(channel),
    onClose: () => { if (!busy) onCancel(); },
  });

  if (!channel) return null;

  const hasRange = Boolean(updatedFrom || updatedTo);
  const rangeText = hasRange
    ? `${updatedFrom ? formatLocalDateTime(updatedFrom) : 'ไม่จำกัด'} – ${updatedTo ? formatLocalDateTime(updatedTo) : 'ไม่จำกัด'}`
    : null;

  return createPortal(
    <div
      className="integration-confirm-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        ref={dialogRef}
        tabIndex="-1"
        className="integration-confirm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="amaze-sync-confirm-title"
      >
        <h2 id="amaze-sync-confirm-title">ยืนยันการซิงก์ Orders</h2>
        <p className="integration-confirm-summary">
          ช่องทาง: <strong>{channel.integrationName} / {channel.sourceChannelName}</strong>
        </p>

        {hasRange ? (
          <p className="integration-confirm-range">
            ช่วงเวลาอัปเดต: <strong>{rangeText}</strong>
          </p>
        ) : (
          <div className="integration-confirm-warning" role="note">
            ไม่ได้ระบุช่วงวันและเวลา ระบบจะทยอยดึงรายการทั้งหมดจาก Amaze ทีละหน้า (หน้าละ {SYNC_PAGE_SIZE} รายการ) และบันทึกลงฐานข้อมูลจริง
          </div>
        )}

        <p className="integration-confirm-note">
          Order ที่มีอยู่ในระบบแล้วจะไม่ถูกสร้างซ้ำ และจะไม่เขียนทับสถานะคลังที่กำลังดำเนินการ (Picking / Printing Labels / Shipping / Completed)
        </p>

        <div className="integration-confirm-actions">
          <button
            className="integration-button integration-button-quiet"
            type="button"
            disabled={busy}
            onClick={onCancel}
          >
            ยกเลิก
          </button>
          <button
            className="integration-button integration-button-primary"
            type="button"
            disabled={busy}
            onClick={() => onConfirm(channel)}
          >
            ยืนยันการซิงก์
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

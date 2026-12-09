import { createPortal } from 'react-dom';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';
import { getChannelClass, getStatusColor } from '../../../utils/orderPresentation';
import { getCurrentUser } from '../../../api/auth';

export default function OrderStatusActionModal({ cancellingOrder, orderActionMode, cancellationResult, cancellationRemark, cancellationError, isCancellingOrder, isReprinting, closeCancelOrder, setCancellationRemark, setCancellationError, printRevisedPickList, confirmCancelOrder, mutationBlocked = false }) {
const cancelDialogRef = useDialogAccessibility({ isOpen: true, onClose: closeCancelOrder });
return createPortal(
            <div className="cancel-order-backdrop" role="presentation" onMouseDown={event => {
              if (event.target === event.currentTarget) closeCancelOrder();
            }}>
              <section ref={cancelDialogRef} tabIndex="-1" className={`cancel-order-dialog ${orderActionMode === 'move-back' ? 'move-back-dialog' : ''}`} role="dialog" aria-modal="true" aria-labelledby="cancel-order-title">
                <header className="cancel-order-header">
                  <span className="cancel-order-warning-icon" aria-hidden="true">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M12 9v4M12 17h.01" />
                      <path d="M10.3 3.6 2.5 17.1A2 2 0 0 0 4.2 20h15.6a2 2 0 0 0 1.7-2.9L13.7 3.6a2 2 0 0 0-3.4 0Z" />
                    </svg>
                  </span>
                  <h2 id="cancel-order-title">{orderActionMode === 'move-back' ? (cancellationResult ? 'Moved back to Pending' : 'Move back to Pending') : (cancellationResult ? 'Order Cancelled' : 'Cancel Order')}</h2>
                  <button type="button" className="cancel-order-close" aria-label="Close" disabled={isCancellingOrder || isReprinting} onClick={closeCancelOrder} data-dialog-initial-focus>×</button>
                </header>

                <div className="cancel-order-body">
                  {cancellationResult ? (
                    <>
                      <div className="cancel-order-success">
                        <span>✓</span>
                        <div>
                          <strong>{orderActionMode === 'move-back' ? `ย้าย ${cancellingOrder.sourceOrderNo || '—'} กลับ Pending เรียบร้อยแล้ว` : `ยกเลิก ${cancellingOrder.sourceOrderNo || '—'} เรียบร้อยแล้ว`}</strong>
                          <p>ระบบบันทึกเหตุผล เวลา และผู้ดำเนินการไว้แล้ว</p>
                        </div>
                      </div>
                      {cancellationResult.reportMessage && <p role="status">{cancellationResult.reportMessage}</p>}
                      {cancellationResult.requiresReprint && (
                        <div className="cancel-order-revision-card">
                          <span>Pick List ฉบับแก้ไข</span>
                          <strong>{cancellationResult.pickListNo}</strong>
                          <p>Revision {cancellationResult.pickListRevision} · นำ Order {orderActionMode === 'move-back' ? 'ที่ย้อนกลับ' : 'ที่ยกเลิก'}ออกและคำนวณยอดสินค้าใหม่แล้ว</p>
                          <div className="cancel-order-revision-notice">กรุณาเลิกใช้ Pick List ฉบับเดิม และส่งฉบับแก้ไขให้ทีมคลัง</div>
                        </div>
                      )}
                      {cancellationResult.pickListCancelled && (
                        <div className="cancel-order-revision-card">
                          <strong>{cancellationResult.pickListNo}</strong>
                          <p>Pick List นี้ไม่มี Order เหลืออยู่ ระบบจึงยกเลิก Pick List แล้ว</p>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="cancel-order-intro">{orderActionMode === 'move-back'
                        ? 'ย้าย Order นี้จาก Picking กลับไป Pending ใช่หรือไม่? ระบบจะบันทึกเหตุผล ผู้ดำเนินการ และเวลาไว้'
                        : 'คุณต้องการยกเลิก Order นี้ใช่หรือไม่? ระบบจะบันทึกเหตุผล ผู้ดำเนินการ และเวลาที่ยกเลิกไว้'}</p>
                      <div className="cancel-order-summary">
                        <div><span>Order Number</span><strong>{cancellingOrder.sourceOrderNo || '—'}</strong></div>
                        <span className={`status-badge ${getStatusColor(cancellingOrder.status)}`}>
                          <span className="status-dot" />{cancellingOrder.status}
                        </span>
                        <div><span>Customer</span><strong>{cancellingOrder.customer}</strong></div>
                        <div className="cancel-order-channel">
                          <span>Channel</span><span className={getChannelClass(cancellingOrder.channel)}>{cancellingOrder.channel}</span>
                        </div>
                      </div>
                      {cancellingOrder.status === 'Picking' && (
                        <div className="cancel-order-picking-notice">
                          <strong>Order นี้อยู่ใน Pick List {cancellingOrder.pickListNo}</strong>
                          <p>เมื่อยืนยัน ระบบจะนำ Order ออกจาก Pick List คำนวณยอดเบิกใหม่ และ{orderActionMode === 'move-back' ? 'สร้าง Revision ให้รายการที่เหลือ หากไม่เหลือ Order จะปิด Pick List นี้' : 'สร้าง Revision ใหม่ด้วยเลข Pick List เดิม'}</p>
                        </div>
                      )}
                      <label className="cancel-order-remark">
                        <span>{orderActionMode === 'move-back' ? 'Reason' : 'Cancellation Remark'} <i>*</i></span>
                        <textarea autoFocus rows="4" maxLength="100" placeholder={orderActionMode === 'move-back' ? 'ระบุเหตุผลที่ย้ายกลับ Pending...' : 'ระบุเหตุผลในการยกเลิก...'}
                          value={cancellationRemark} onChange={event => {
                            setCancellationRemark(event.target.value);
                            if (event.target.value.trim()) setCancellationError('');
                          }} />
                        <small>{cancellationRemark.length}/100</small>
                      </label>
                      <div className="cancel-order-audit">
                        <span>By: <strong>{getCurrentUser()?.username || 'Current User'}</strong></span>
                        <span>Date/Time: <strong>{new Date().toLocaleString('en-GB')}</strong></span>
                      </div>
                    </>
                  )}
                  {cancellationError && <p className="cancel-order-error" role="alert">{cancellationError}</p>}
                </div>

                <footer className="cancel-order-actions">
                  <button type="button" className="cancel-order-back" disabled={isCancellingOrder || isReprinting} onClick={closeCancelOrder}>
                    {cancellationResult ? 'Close' : 'Go Back'}
                  </button>
                  {cancellationResult?.requiresReprint ? (
                    <button type="button" className="cancel-order-print" disabled={isReprinting} onClick={printRevisedPickList}>
                      {isReprinting ? 'Preparing...' : 'Print Revised Pick List'}
                    </button>
                  ) : !cancellationResult ? (
                    <button type="button" className="cancel-order-confirm" disabled={isCancellingOrder || mutationBlocked} onClick={confirmCancelOrder}>
                      {isCancellingOrder ? (orderActionMode === 'move-back' ? 'Moving...' : 'Cancelling...') : (orderActionMode === 'move-back' ? 'Confirm Move Back' : 'Confirm Cancellation')}
                    </button>
                  ) : null}
                </footer>
              </section>
            </div>,
            document.body
          );
}

export default function OrdersSelectionToolbar({ activeTab, selection, reports, actions, mutationBlocked, pickingActionError }) {
  const { orders: selectedOrders, pickLists: selectedPickingGroups, shippingLabelLimit, shippingSelectionTooLarge } = selection;
  const { setIsPickListOpen, isReprinting, isReprintingShippingLabel, isPrintingLabels, setIsPickListReprintConfirmOpen, setIsShippingLabelReprintConfirmOpen, setIsShippingPrintConfirmOpen } = reports;
  const { setIsCompleteConfirmOpen } = actions;
  if (!['pending', 'picking', 'shipping'].includes(activeTab) || selectedOrders.length === 0) return null;
  return (
<div className="selection-toolbar" role="status">
              {activeTab === 'pending' ? (
                <>
                  <strong>{selectedOrders.length} orders selected</strong>
                  <button type="button" className="btn-print-pick" disabled={mutationBlocked} onClick={() => setIsPickListOpen(true)}>▤&nbsp; Preview Pick List</button>
                </>
              ) : activeTab === 'picking' ? (
                <>
                  <span className="visually-hidden">{selectedPickingGroups.length} Pick Lists selected</span>
                  <button
                    type="button"
                    className="btn-reprint-pick"
                    disabled={isReprinting || selectedPickingGroups.length !== 1}
                    onClick={() => setIsPickListReprintConfirmOpen(true)}
                    title={selectedPickingGroups.length !== 1 ? 'Select one Pick List to reprint' : ''}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                      <path d="M1.5 12s3.8-6 10.5-6 10.5 6 10.5 6-3.8 6-10.5 6S1.5 12 1.5 12Z" />
                      <circle cx="12" cy="12" r="2.8" />
                    </svg>
                    {isReprinting ? 'Loading Pick List...' : 'Reprint Pick List'}
                  </button>
                  <button
                    type="button"
                    className="btn-shipping-label"
                    disabled={isPrintingLabels || mutationBlocked || shippingSelectionTooLarge}
                    onClick={() => setIsShippingPrintConfirmOpen(true)}
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                      <path d="M7 8V3h10v5M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                      <rect x="7" y="14" width="10" height="7" rx="1" />
                    </svg>
                    {isPrintingLabels ? 'Creating Labels...' : 'Generate Shipping Label'}
                  </button>
                  {selectedPickingGroups.length > 1 && (
                    <span className="picking-action-hint">เลือก 1 Pick List สำหรับ Reprint</span>
                  )}
                  <span className="picking-action-hint">เลือก {selectedOrders.length} Orders · สร้าง Label ได้ครั้งละไม่เกิน {shippingLabelLimit} Orders</span>
                  {shippingSelectionTooLarge && <span className="picking-action-error" role="alert">กรุณาเลือกไม่เกิน {shippingLabelLimit} Orders โดยเลือกหรือนำรายการย่อยออกจาก Pick List</span>}
                  {pickingActionError && (
                    <span className="picking-action-error" role="alert">{pickingActionError}</span>
                  )}
                </>
              ) : (
                <>
                  <strong>{selectedOrders.length} orders selected</strong>
                  <button
                    type="button"
                    className="btn-reprint-shipping-label"
                    disabled={isReprintingShippingLabel || shippingSelectionTooLarge}
                    onClick={() => setIsShippingLabelReprintConfirmOpen(true)}
                  >
                    {isReprintingShippingLabel ? 'Loading Shipping Label...' : 'Reprint Shipping Label'}
                  </button>
                  <button type="button" className="btn-mark-complete" disabled={mutationBlocked} onClick={() => setIsCompleteConfirmOpen(true)}>
                    Mark as Complete
                  </button>
                  {shippingSelectionTooLarge && <span className="picking-action-error" role="alert">Reprint Shipping Label ได้ครั้งละไม่เกิน {shippingLabelLimit} Orders</span>}
                  {pickingActionError && (
                    <span className="picking-action-error" role="alert">{pickingActionError}</span>
                  )}
                </>
              )}
            </div>
  );
}

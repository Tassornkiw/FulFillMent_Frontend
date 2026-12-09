import { openPdfPrintDialog } from '../../../utils/printPdf';
import { useMemo, useState } from 'react';
import { APP_CONFIG } from '../../../config/app';
import { printPickList as requestPickListPrint, regeneratePickList } from '../api/reports';
import { logger } from '../../../utils/logger';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';
import { formatMoney, formatQuantity } from '../../../utils/numberFormat';
import { formatLocalDateTime } from '../../../utils/localDateTime';
import { getOrderProducts, getProductKey } from '../utils/orderProducts';

function PickListModal({ orders, onClose, onGenerated, onPrintError, onRecoveryClose, mutationBlocked = false }) {
  const [isPrinting, setIsPrinting] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [printError, setPrintError] = useState('');
  const [recoveryPickListNo, setRecoveryPickListNo] = useState('');
  const closeModal = () => {
    if (isPrinting) return;
    if (recoveryPickListNo) onRecoveryClose?.(recoveryPickListNo);
    onClose();
  };
  const dialogRef = useDialogAccessibility({ isOpen: true, onClose: closeModal });
  const confirmDialogRef = useDialogAccessibility({ isOpen: isConfirmOpen, onClose: () => { if (!isPrinting) setIsConfirmOpen(false); } });
  const createdAt = useMemo(() => new Date(), []);
  const productSummary = useMemo(() => {
    const summary = new Map();
    orders.flatMap(getOrderProducts).forEach(product => {
      const key = getProductKey(product);
      const current = summary.get(key) || { ...product, quantity: 0 };
      current.quantity += product.quantity;
      summary.set(key, current);
    });
    return [...summary.values()].sort((left, right) => left.name.localeCompare(right.name));
  }, [orders]);
  const total = orders.reduce((sum, order) => sum + Number(order.total || 0), 0);
  const formattedDate = createdAt.toLocaleString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const printPickList = async () => {
    if (isPrinting || (mutationBlocked && !recoveryPickListNo)) return;
    const orderCount = orders.length;
    const orderIds = orders.map(order => order.orderId);
    let generated = false;
    setIsConfirmOpen(false);
    setIsPrinting(true);
    setPrintError('');

    try {
      const { pdf, pickListNo } = recoveryPickListNo
        ? await regeneratePickList(recoveryPickListNo)
        : await requestPickListPrint(orderIds);
      generated = true;
      logger.info('pick_list.generation_succeeded', { orderCount, orderIds, productTypeCount: productSummary.length, pickListNo });
      onGenerated?.(pickListNo);
      openPdfPrintDialog(pdf, {
        title: 'Pick List print document',
        onError: printError => {
          logger.error('pick_list.print_failed', printError, { orderIds, pickListNo });
          onPrintError?.('สร้าง Pick List สำเร็จแล้ว แต่เปิดหน้าต่างพิมพ์ไม่ได้ กรุณาไปที่ Picking แล้วเลือก Reprint Pick List');
        }
      });
    } catch (requestError) {
      logger.error(generated ? 'pick_list.print_setup_failed' : 'pick_list.generation_failed', requestError, { orderCount, orderIds });
      if (generated) onPrintError?.('สร้าง Pick List สำเร็จแล้ว แต่เปิดหน้าต่างพิมพ์ไม่ได้ กรุณาไปที่ Picking แล้วเลือก Reprint Pick List');
      else {
        if (requestError.pickListNo) setRecoveryPickListNo(requestError.pickListNo);
        setPrintError(requestError.message || 'ไม่สามารถสร้าง Pick List สำหรับพิมพ์ได้');
        if (requestError.outcomeUnknown && !requestError.pickListNo) onClose();
      }
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="pick-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeModal(); }}>
      <section ref={dialogRef} tabIndex="-1" className="pick-modal" role="dialog" aria-modal="true" aria-labelledby="pick-list-title">
        <header className="pick-modal-header">
          <div className="pick-modal-heading">
            <span className="pick-document-icon" aria-hidden="true">▤</span>
            <div><strong>Pick List Preview</strong><small>{orders.length} orders · {productSummary.length} product types · {formattedDate}</small></div>
          </div>
          <button type="button" className="pick-close" onClick={closeModal} disabled={isPrinting} aria-label="ปิด" data-dialog-initial-focus>×</button>
        </header>

        <div className="pick-modal-body">
          <div className="pick-title-row">
            <div><h2 id="pick-list-title">Pick List</h2><p>{formattedDate}</p></div>
            <div className="pick-lot"><span>LOT NUMBER</span><strong>{recoveryPickListNo || 'PREVIEW'}</strong><small>{orders.length} orders</small></div>
          </div>

          <h3>PRODUCT SUMMARY</h3>
          <div className="pick-summary-table">
            <div className="pick-summary-head"><span>PRODUCT NAME</span><span>TOTAL QTY</span><span>UNIT</span></div>
            {productSummary.map(product => <div className="pick-summary-row" key={getProductKey(product)}><span>{product.name}<small className="pick-product-sku">SKU: {product.sku || '-'}</small></span><strong>{formatQuantity(product.quantity)}</strong><span>{product.unit || '-'}</span></div>)}
          </div>

          <h3>ORDER DETAIL</h3>
          <div className="pick-order-list">
            <div className="pick-order-head"><span>#</span><span>ORDER</span><span>DATE</span><span>CHANNEL</span><span>CUSTOMER</span><span>PRODUCTS</span><span>AMOUNT (THB)</span><span>✓</span></div>
            {orders.map((order, index) => (
              <div className="pick-order-row" key={order.orderId}>
                <span>{index + 1}</span><strong>{order.sourceOrderNo || '—'}</strong><span>{formatLocalDateTime(order.date)}</span><span><b className="pick-channel">{order.channel}</b></span><span>{order.customer}</span>
                <span className="pick-order-products">{getOrderProducts(order).map(item => <span className="pick-order-product" key={item.id}><small>{`${item.name} ${formatQuantity(item.quantity)} ${item.unit}`.trim()}</small><small className="pick-product-sku">SKU: {item.sku || '-'}</small></span>)}</span>
                <strong className="pick-amount">{formatMoney(order.total)}</strong><span className="pick-check" />
              </div>
            ))}
            <div className="pick-total"><span>TOTAL</span><strong>{formatMoney(total)}</strong></div>
          </div>
          <div className="pick-meta"><span>{APP_CONFIG.NAME} · Pick List Preview</span><span>Previewed {formattedDate}</span></div>
        </div>

        <footer className="pick-modal-footer">
          <div className="pick-footer-note"><p>เมื่อสร้าง Pick List ระบบจะย้าย Order ไปสถานะ Picking หาก PDF ยังไม่พร้อม สามารถกดสร้างเอกสารซ้ำได้</p>{printError && <span className="pick-print-error" role="alert">{printError}</span>}</div>
          <div>
            <button type="button" className="pick-cancel" onClick={closeModal} disabled={isPrinting}>Cancel</button>
            <button
              type="button"
              className="pick-print"
              disabled={isPrinting || (mutationBlocked && !recoveryPickListNo)}
              onClick={() => {
                setPrintError('');
                if (recoveryPickListNo) void printPickList();
                else setIsConfirmOpen(true);
              }}
            >
              {isPrinting ? 'กำลังสร้างเอกสาร...' : recoveryPickListNo ? 'Retry Pick List PDF' : '▣  Generate Pick List'}
            </button>
          </div>
        </footer>

        {isConfirmOpen && (
          <div
            className="pick-confirm-backdrop"
            role="presentation"
            onMouseDown={event => {
              if (event.target === event.currentTarget) setIsConfirmOpen(false);
            }}
          >
            <section
              ref={confirmDialogRef}
              tabIndex="-1"
              className="pick-confirm-dialog"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="pick-confirm-title"
              aria-describedby="pick-confirm-description"
            >
              <span className="pick-confirm-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                  <rect x="6" y="14" width="12" height="8" rx="1" />
                  <path d="M18 12h.01" />
                </svg>
              </span>
              <div className="pick-confirm-copy">
                <span className="pick-confirm-eyebrow">Final confirmation</span>
                <h2 id="pick-confirm-title">Generate this Pick List?</h2>
                <p id="pick-confirm-description">
                  กรุณาตรวจสอบข้อมูลอีกครั้งก่อนสร้างเอกสาร เมื่อสำเร็จระบบจะเปลี่ยนสถานะและเปิดหน้าต่างพิมพ์
                </p>
              </div>

              <div className="pick-confirm-summary">
                <div><span>Orders</span><strong>{orders.length}</strong></div>
                <div><span>Product types</span><strong>{productSummary.length}</strong></div>
                <div><span>Total</span><strong>฿{formatMoney(total)}</strong></div>
              </div>

              <div className="pick-confirm-notice">
                <span aria-hidden="true">!</span>
                <p>เมื่อสร้าง Pick List ระบบจะย้าย Order ทั้งหมดไปสถานะ Picking การยกเลิกหน้าต่างพิมพ์จะไม่ย้อนสถานะ</p>
              </div>

              <div className="pick-confirm-actions">
                <button type="button" className="pick-confirm-back" onClick={() => setIsConfirmOpen(false)} data-dialog-initial-focus>Back</button>
                <button type="button" className="pick-confirm-submit" disabled={mutationBlocked} onClick={printPickList}>Generate &amp; Open Print</button>
              </div>
            </section>
          </div>
        )}
      </section>
    </div>
  );
}

export default PickListModal;

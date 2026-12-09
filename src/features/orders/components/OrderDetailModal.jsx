import { useMemo } from 'react';
import { useDialogAccessibility } from '../../../hooks/useDialogAccessibility';
import { getChannelClass, getStatusColor, getStatusLabel } from '../../../utils/orderPresentation';
import { formatMoney, formatQuantity } from '../../../utils/numberFormat';
import { getOrderProducts } from '../utils/orderProducts';

function OrderDetailModal({ order, onClose }) {
  const dialogRef = useDialogAccessibility({ isOpen: true, onClose });
  const products = useMemo(() => getOrderProducts(order), [order]);

  return (
    <div
      className="order-detail-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section ref={dialogRef} tabIndex="-1" className="order-detail-modal" role="dialog" aria-modal="true" aria-labelledby="order-detail-title">
        <header className="order-detail-header">
          <div>
            <span className="order-detail-eyebrow">Order detail</span>
            <h2 id="order-detail-title">{order.sourceOrderNo || '—'}</h2>
            <p>{order.date}</p>
          </div>
          <button type="button" className="order-detail-close" onClick={onClose} aria-label="Close order detail" data-dialog-initial-focus>×</button>
        </header>

        <div className="order-detail-body">
          <dl className="order-detail-facts">
            <div>
              <dt>Channel</dt>
              <dd><span className={getChannelClass(order.channel)}>{order.channel || '-'}</span></dd>
            </div>
            <div>
              <dt>Customer</dt>
              <dd>{order.customer || '-'}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>
                <span className={'status-badge ' + getStatusColor(order.status)}>
                  <span className="status-dot" />{getStatusLabel(order.status) || '-'}
                </span>
              </dd>
            </div>
            <div><dt>Source Status</dt><dd>{order.sourceStatus || '-'}</dd></div>
            <div><dt>Sync ล่าสุด</dt><dd>{order.lastSyncDate || '-'}</dd></div>
            {order.pickListNo && (
              <div>
                <dt>Pick List No.</dt>
                <dd className="order-detail-pick-number">{order.pickListNo}</dd>
              </div>
            )}
          </dl>

          {order.status === 'Cancelled' && (
            <section className="order-cancellation-detail" aria-labelledby="order-cancellation-title">
              <div className="order-cancellation-title">
                <span className="order-cancellation-icon" aria-hidden="true">!</span>
                <h3 id="order-cancellation-title">Cancellation Details</h3>
              </div>
              <dl>
                <div>
                  <dt>Reason</dt>
                  <dd>{order.cancelledReason || '-'}</dd>
                </div>
                <div>
                  <dt>Cancelled By</dt>
                  <dd>{order.cancelledBy || '-'}</dd>
                </div>
                <div>
                  <dt>Cancelled Date</dt>
                  <dd>{order.cancelledDate ? new Date(order.cancelledDate).toLocaleString('en-GB') : '-'}</dd>
                </div>
              </dl>
            </section>
          )}

          <section className="order-detail-products" aria-labelledby="order-products-title">
            <div className="order-products-heading">
              <h3 id="order-products-title">Products</h3>
              <span>{products.length} {products.length === 1 ? 'item' : 'items'}</span>
            </div>
            <div className="order-products-table">
              <div className="order-products-head">
                <span>Product</span><span>Qty</span><span>Unit</span>
              </div>
              {products.map(product => (
                <div className="order-product-row" key={product.id ?? product.name}>
                  <div className="order-detail-product-info">
                    <strong>{product.name}</strong>
                    {product.sku && <small>SKU: {product.sku}</small>}
                  </div>
                  <span>{formatQuantity(product.quantity)}</span>
                  <span>{product.unit || '-'}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="order-detail-total">
            <span>Total Amount</span>
            <strong>฿{formatMoney(order.total)}</strong>
          </div>
        </div>

        <footer className="order-detail-footer">
          <button type="button" onClick={onClose}>Close</button>
        </footer>
      </section>
    </div>
  );
}

export default OrderDetailModal;

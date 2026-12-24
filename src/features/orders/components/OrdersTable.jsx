import React from 'react';
import { getStatusColor, getStatusLabel, getChannelClass } from '../../../utils/orderPresentation';
import { formatMoney, formatQuantity } from '../../../utils/numberFormat';
import { formatLocalDateTime } from '../../../utils/localDateTime';
import { getOrderProducts } from '../utils/orderProducts';
function isOutsideDateRange(orderDate, dateFrom, dateTo) {
  if (!orderDate || (!dateFrom && !dateTo)) return false;
  const match = String(orderDate).match(/^(\d{4}-\d{2}-\d{2})/);
  if (!match) return false;
  const day = match[1];
  return (Boolean(dateFrom) && day < dateFrom) || (Boolean(dateTo) && day > dateTo);
}

export default function OrdersTable({ displayedOrders, activeTab, pickingGroups, selectedOrderIds, sortConfig, actionMenu, changeSort, toggleOrder, togglePickListOrders, setSelectedOrderIds, toggleActionMenu, dateFrom = '', dateTo = '' }) {
  const canSelectOrders = ['pending', 'picking', 'shipping'].includes(activeTab);
  const showSelectionColumn = canSelectOrders;
  const selectableOrders = canSelectOrders ? displayedOrders : [];
  const allSelected = selectableOrders.length > 0 && selectableOrders.every(order => selectedOrderIds.has(order.orderId));
  const someSelected = selectableOrders.some(order => selectedOrderIds.has(order.orderId));
  const sortHeader = (label, key, className = '') => (
    <th className={className} aria-sort={sortConfig.key === key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className={`table-sort-button ${sortConfig.key === key ? 'active' : ''}`} onClick={() => changeSort(key)}>
        <span>{label}</span>
        <span className="table-sort-icon" aria-hidden="true">
          {sortConfig.key === key ? (sortConfig.direction === 'asc' ? '↑' : '↓') : '↕'}
        </span>
      </button>
    </th>
  );

  const renderOrderRow = (order, isGrouped = false) => {
    const items = getOrderProducts(order);
    return (
    <tr
      key={order.orderId}
      className={[
        selectedOrderIds.has(order.orderId) ? 'order-selected' : '',
        isGrouped ? 'pick-list-order-row' : '',
      ].filter(Boolean).join(' ')}
    >
      {showSelectionColumn && (
        <td className="selection-cell">
          <input
            type="checkbox"
            className="order-checkbox"
            aria-label={`Select order ${order.sourceOrderNo || '—'}`}
            checked={selectedOrderIds.has(order.orderId)}
            disabled={!canSelectOrders || order.status !== ({ pending: 'Pending', picking: 'Picking', shipping: 'Shipping' }[activeTab])}
            onChange={() => toggleOrder(order.orderId)}
          />
        </td>
      )}
      <td className="font-medium text-dark order-id-cell">{order.sourceOrderNo || '—'}</td>
      <td className="order-date-cell">
        <div>{formatLocalDateTime(order.date)}</div>
        {isGrouped && isOutsideDateRange(order.date, dateFrom, dateTo) && (
          <span className="order-out-of-range-badge">นอกช่วงวันที่</span>
        )}
      </td>
      <td className="order-channel-cell"><span className={getChannelClass(order.channel)}>{order.channel}</span></td>
      <td className="font-medium text-dark order-customer-cell">{order.customer}</td>
      <td className="order-products-cell">
        <div className="order-product-list">
          {items.map((item, index) => (
            <div className="order-product-item" key={item.id ?? index}>
              <div className="order-product-main">
                <span className="order-product-name" title={item.name}>{item.name}</span>
                <span className="mobile-product-quantity">{formatQuantity(item.quantity)} {item.unit}</span>
              </div>
              {item.sku && <span className="order-product-sku" title={`SKU: ${item.sku}`}>SKU: {item.sku}</span>}
            </div>
          ))}
        </div>
      </td>
      <td className="order-quantity-cell">
        <div className="order-quantity-list">
          {items.map((item, index) => (
            <div className="order-quantity-item" key={item.id ?? index}>
              {`${formatQuantity(item.quantity)} ${item.unit}`.trim()}
            </div>
          ))}
        </div>
      </td>
      <td className="text-right font-medium text-dark order-total-cell">
        {formatMoney(order.total)}
      </td>
      <td className="order-tracking-cell">
        {order.trackingNumbers?.length ? order.trackingNumbers.map(tracking => (
          <div key={tracking}>{tracking}</div>
        )) : '-'}
      </td>
      <td className="order-updated-date-cell">{formatLocalDateTime(order.updatedDate)}</td>
      <td className="order-status-cell">
        <span className={`status-badge ${getStatusColor(order.status)}`}>
          <span className="status-dot"></span>{getStatusLabel(order.status)}
        </span>
      </td>
      <td className="text-center order-action-cell">
        <button
          type="button"
          className="order-action-trigger"
          aria-label={`Open actions for order ${order.sourceOrderNo || '—'}`}
          aria-haspopup="menu"
          aria-expanded={actionMenu?.order.orderId === order.orderId}
          onClick={event => toggleActionMenu(event, order)}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="12" cy="19" r="1.8" />
          </svg>
        </button>
      </td>
    </tr>
    );
  };
return (
              <table className={`orders-table ${showSelectionColumn ? 'with-selection' : 'without-selection'}`}>
                <thead>
                  <tr>
                    {showSelectionColumn && (
                    <th className="selection-cell">
                      {activeTab !== 'picking' && (
                        <input
                          type="checkbox"
                          className="order-checkbox"
                          aria-label="Select all orders"
                          checked={allSelected}
                          ref={node => { if (node) node.indeterminate = someSelected && !allSelected; }}
                          disabled={!canSelectOrders || selectableOrders.length === 0}
                          onChange={event => setSelectedOrderIds(
                            event.target.checked ? new Set(selectableOrders.map(order => order.orderId)) : new Set()
                          )}
                        />
                      )}
                    </th>
                    )}
                    {sortHeader(activeTab === 'picking' ? 'PICK LIST NO. / ORDER #' : 'ORDER #', 'sourceOrderNo')}
                    {sortHeader('ORDER DATE', 'date')}
                    {sortHeader('CHANNEL', 'channel')}
                    {sortHeader('CUSTOMER', 'customer')}
                    {sortHeader('PRODUCTS', 'products')}
                    <th className="order-quantity-header">QTY / UNIT</th>
                    {sortHeader('TOTAL (THB)', 'total', 'text-right')}
                    <th className="order-tracking-header">TRACKING No.</th>
                    {sortHeader('UPDATED DATE', 'updatedDate', 'order-updated-date-header')}
                    {sortHeader('STATUS', 'status')}
                    <th className="text-center order-action-cell"><span className="visually-hidden">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {displayedOrders.length === 0 ? (
                    <tr>
                      <td colSpan={showSelectionColumn ? 12 : 11} className="text-center text-gray" style={{ padding: '40px 20px' }}>
                        ไม่พบข้อมูล Orders
                      </td>
                    </tr>
                  ) : activeTab === 'picking' ? (
                    pickingGroups.map(group => (
                      <React.Fragment key={group.key}>
                        <tr className="pick-list-group-row">
                          <td className="selection-cell">
                            <input
                              type="checkbox"
                              className="order-checkbox pick-list-checkbox"
                              aria-label={`Select Pick List ${group.pickListNo}`}
                              checked={group.orders.length > 0 && group.orders.every(order => selectedOrderIds.has(order.orderId))}
                              ref={node => {
                                if (node) {
                                  const groupHasSelection = group.orders.some(order => selectedOrderIds.has(order.orderId));
                                  node.indeterminate = groupHasSelection && !group.orders.every(order => selectedOrderIds.has(order.orderId));
                                }
                              }}
                              onChange={event => togglePickListOrders(group.orders, event.target.checked)}
                            />
                          </td>
                          <td colSpan="2" className="pick-list-group-identity">
                            <span>Pick List</span>
                            <strong>{group.pickListNo}</strong>
                          </td>
                          <td colSpan="4" className="pick-list-group-summary">
                            <span className="pick-list-order-count">{group.orders.length} {group.orders.length === 1 ? 'order' : 'orders'}</span>
                            {group.document?.documentOrderCount != null && <span className="picking-action-hint">ตรงตัวกรอง {group.orders.length} · ทั้งเอกสาร {group.document.documentOrderCount} Orders</span>}
                            <span className="pick-list-products">{Array.from(group.products.values()).map(product =>
                              `${product.name} (SKU: ${product.sku || '-'}) ×${formatQuantity(product.quantity)}${product.unit ? ` ${product.unit}` : ''}`
                            ).join(' · ')}</span>
                          </td>
                          <td className="text-right pick-list-group-total">
                            <small>Group total</small>
                            ฿{formatMoney(group.total)}
                          </td>
                          <td colSpan="4"></td>
                        </tr>
                        {group.orders.map(order => renderOrderRow(order, true))}
                      </React.Fragment>
                    ))
                  ) : (
                    displayedOrders.map(order => renderOrderRow(order))
                  )}
                </tbody>
              </table>
);
}

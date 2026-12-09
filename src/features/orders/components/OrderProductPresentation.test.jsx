import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OrdersTable from './OrdersTable';
import OrderDetailModal from './OrderDetailModal';
import PickListModal from './PickListModal';

describe('consistent Order product presentation', () => {
  it.each([
    { items: [{ productName: 'Rice', sku: 'RICE', quantity: 0, unit: 'kg' }], quantity: '0' },
    { products: ['Rice 1234.5678 kg'], quantity: '1,234.568' },
  ])('uses the same quantity and money precision in table, detail and Pick List ($quantity)', data => {
    const order = { orderId: 1, sourceOrderNo: 'SOURCE-1', status: 'Pending', total: 1234.567, ...data };
    const { container } = render(<>
      <OrdersTable displayedOrders={[order]} activeTab="all" pickingGroups={[]} selectedOrderIds={new Set()}
        sortConfig={{}} changeSort={vi.fn()} toggleOrder={vi.fn()} togglePickListOrders={vi.fn()}
        setSelectedOrderIds={vi.fn()} toggleActionMenu={vi.fn()} />
      <OrderDetailModal order={order} onClose={vi.fn()} />
      <PickListModal orders={[order]} onClose={vi.fn()} />
    </>);
    expect(container.querySelector('.order-product-name')).toHaveTextContent('Rice');
    expect(container.querySelector('.order-quantity-item')).toHaveTextContent(`${data.quantity} kg`);
    expect(container.querySelector('.order-product-row > span')).toHaveTextContent(data.quantity);
    expect(container.querySelector('.pick-summary-row strong')).toHaveTextContent(data.quantity);
    for (const selector of ['.order-total-cell', '.order-detail-total strong', '.pick-amount']) {
      expect(container.querySelector(selector)).toHaveTextContent('1,234.57');
    }
  });
});

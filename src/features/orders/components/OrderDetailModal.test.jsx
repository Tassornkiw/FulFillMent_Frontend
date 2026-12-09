import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import OrderDetailModal from './OrderDetailModal';

describe('OrderDetailModal identity', () => {
  it('shows the source number and SKU without exposing the internal number', () => {
    render(<OrderDetailModal onClose={vi.fn()} order={{
      orderId: 101, internalOrderNo: 'INTERNAL-001', sourceOrderNo: 'SOURCE-001',
      date: '2026-09-26 10:00', channel: 'Axtra Mall', customer: 'Customer', status: 'Pending', total: 120,
      items: [{ orderItemId: 1, productName: 'Product', sku: 'SKU-001', quantity: 2, unit: 'box' }],
    }} />);
    expect(screen.getByRole('heading', { name: 'SOURCE-001' })).toBeInTheDocument();
    expect(screen.getByText('SKU: SKU-001')).toBeInTheDocument();
    expect(screen.queryByText('INTERNAL-001')).not.toBeInTheDocument();
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { printPickList, regeneratePickList } from '../api/reports';
import PickListModal from './PickListModal';

vi.mock('../api/reports', () => ({ printPickList: vi.fn(), regeneratePickList: vi.fn() }));

const order = {
  orderId: 101, internalOrderNo: 'ORD-001', sourceOrderNo: 'AX-001', date: '2026-09-19 09:00', channel: 'Axtra Mall', customer: 'Test Customer', total: 120,
  items: [{ orderItemId: 1, productName: 'Test Product', sku: 'TEST-SKU-001', quantity: 2, unit: 'ชิ้น' }],
};

describe('PickListModal', () => {
  it('retries the durable list after a PDF failure without creating another list', async () => {
    printPickList.mockRejectedValue(Object.assign(new Error('PDF failed'), { pickListNo: 'PL-RECOVER' }));
    regeneratePickList.mockResolvedValue({ pdf: new Blob(['recovered']), pickListNo: 'PL-RECOVER' });
    const onGenerated = vi.fn();
    const user = userEvent.setup();
    render(<PickListModal orders={[order]} onClose={vi.fn()} onGenerated={onGenerated} />);
    await user.click(screen.getByRole('button', { name: /Generate Pick List/ }));
    await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));
    expect(await screen.findByText('PL-RECOVER')).toBeInTheDocument();
    expect(onGenerated).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Retry Pick List PDF' }));
    await waitFor(() => expect(onGenerated).toHaveBeenCalledWith('PL-RECOVER'));
    expect(printPickList).toHaveBeenCalledTimes(1);
    expect(regeneratePickList).toHaveBeenCalledWith('PL-RECOVER');
  });

  it('refreshes the page with the recovery number when a failed generation is closed', async () => {
    printPickList.mockRejectedValue(Object.assign(new Error('PDF failed'), { pickListNo: 'PL-RECOVER' }));
    const onGenerated = vi.fn();
    const onRecoveryClose = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<PickListModal orders={[order]} onClose={onClose} onGenerated={onGenerated} onRecoveryClose={onRecoveryClose} />);
    await user.click(screen.getByRole('button', { name: /Generate Pick List/ }));
    await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));
    await screen.findByText('PL-RECOVER');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onRecoveryClose).toHaveBeenCalledWith('PL-RECOVER');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onGenerated).not.toHaveBeenCalled();
  });

  it('blocks every close path while generation is pending', async () => {
    printPickList.mockReturnValue(new Promise(() => {}));
    const onClose = vi.fn();
    const user = userEvent.setup();
    const { container } = render(<PickListModal orders={[order]} onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: /Generate Pick List/ }));
    await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));
    await user.click(screen.getByRole('button', { name: 'ปิด' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.mouseDown(container.querySelector('.pick-modal-backdrop'));
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(printPickList).toHaveBeenCalledTimes(1);
  });

  it('reports print setup failure through the page callback after generation', async () => {
    printPickList.mockResolvedValue({ pdf: new Blob(['pdf']), pickListNo: 'PL-0001' });
    URL.createObjectURL.mockImplementation(() => { throw new Error('print unavailable'); });
    const onPrintError = vi.fn();
    const onGenerated = vi.fn();
    const user = userEvent.setup();
    render(<PickListModal orders={[order]} onClose={vi.fn()} onGenerated={onGenerated} onPrintError={onPrintError} />);
    await user.click(screen.getByRole('button', { name: /Generate Pick List/ }));
    await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));
    await waitFor(() => expect(onPrintError).toHaveBeenCalledWith(expect.stringContaining('Reprint Pick List')));
    expect(onGenerated).toHaveBeenCalledWith('PL-0001');
  });
  it('shows SKU in both summary and order detail without merging different SKUs', () => {
    const secondOrder = { ...order, orderId: 102, items: [{ ...order.items[0], sku: 'TEST-SKU-002' }] };
    render(<PickListModal orders={[order, secondOrder]} onClose={vi.fn()} />);
    expect(screen.getAllByText('SKU: TEST-SKU-001')).toHaveLength(2);
    expect(screen.getAllByText('SKU: TEST-SKU-002')).toHaveLength(2);
  });

  it('does not combine distinct products whose identities contain separators', () => {
    const { container } = render(<PickListModal orders={[{ ...order, items: [
      { productName: 'B', sku: 'SKU::A', quantity: 2, unit: 'box' },
      { productName: 'A::B', sku: 'SKU', quantity: 3, unit: 'box' },
    ] }]} onClose={vi.fn()} />);
    const rows = container.querySelectorAll('.pick-summary-row');
    expect(rows).toHaveLength(2);
    expect([...rows].map(row => row.querySelector('strong').textContent)).toEqual(['3', '2']);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('URL', { ...URL, createObjectURL: vi.fn(() => 'blob:test-pick-list'), revokeObjectURL: vi.fn() });
  });

  it('reports generation success as soon as the backend returns the document', async () => {
    printPickList.mockResolvedValue({ pdf: new Blob(['pdf'], { type: 'application/pdf' }), pickListNo: 'PL-0001' });
    const onGenerated = vi.fn();
    const user = userEvent.setup();
    render(<PickListModal orders={[order]} onClose={vi.fn()} onGenerated={onGenerated} />);
    await user.click(screen.getByRole('button', { name: /Generate Pick List/ }));
    await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));
    await waitFor(() => expect(onGenerated).toHaveBeenCalledWith('PL-0001'));
    expect(printPickList).toHaveBeenCalledWith([101]);
  });
});

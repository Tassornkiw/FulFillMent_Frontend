import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OrdersPage from './OrdersPage';
import { getOrders } from '../api/orders';
import { ensureAmazeWaybills, printShippingLabels } from '../api/reports';
import { emptyTabs } from '../../../test/apiFixtures';

vi.mock('../api/orders', () => ({ getOrders: vi.fn(), completeOrders: vi.fn(), cancelOrder: vi.fn(), moveOrderBackToPending: vi.fn() }));
vi.mock('../api/reports', () => ({
  ensureAmazeWaybills: vi.fn(),
  getPickListPdf: vi.fn(),
  getShippingLabelPdfs: vi.fn(),
  printShippingLabels: vi.fn(),
}));
vi.mock('../../../utils/printPdf', () => ({ openPdfPrintDialog: vi.fn() }));
vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'waybill-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

describe('Amaze 2-step automatic Waybill + Shipping Label flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('automatically creates Amaze waybills for orders without trackingNumbers before printing labels', async () => {
    const orders = [
      { orderId: 101, sourceOrderNo: 'AMZ-ORD-101', channel: 'Axtra Mall', status: 'Picking', total: 120, pickListNo: 'PL-AMZ-1', trackingNumbers: [], items: [] },
      { orderId: 102, sourceOrderNo: 'AMZ-ORD-102', channel: 'Axtra Mall', status: 'Picking', total: 240, pickListNo: 'PL-AMZ-1', trackingNumbers: ['WB-EXISTING-102'], items: [] },
    ];
    getOrders.mockResolvedValue({
      orders,
      tabs: { ...emptyTabs, all: 2, picking: 2 },
      workflowPolicy: { maxShippingLabelOrders: 50 },
      pickLists: [{ pickListNo: 'PL-AMZ-1', documentOrderCount: 2, revision: 1 }],
    });
    ensureAmazeWaybills.mockResolvedValue({
      totalCount: 1,
      createdCount: 1,
      alreadyReadyCount: 0,
      skippedCount: 0,
      failedCount: 0,
      results: [{ orderId: 101, sourceOrderNo: 'AMZ-ORD-101', status: 'Created', trackingNo: 'WB-NEW-101', labelUrl: 'https://s3.example/wb-101.pdf', error: null }],
    });
    printShippingLabels.mockResolvedValue({ pdf: new Blob(['%PDF-1.4']), count: 2 });

    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('AMZ-ORD-101');
    await user.click(screen.getByRole('button', { name: /^Picking/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select Pick List PL-AMZ-1' }));
    await user.click(screen.getByRole('button', { name: 'Generate Shipping Label' }));

    expect(screen.getByText(/พบ 1 รายการจาก Amaze ที่ยังไม่มีเลขพัสดุ/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));

    await waitFor(() => expect(ensureAmazeWaybills).toHaveBeenCalledWith([101]));
    await waitFor(() => expect(printShippingLabels).toHaveBeenCalledWith([101, 102]));
  });

  it('stops before printing labels and refreshes when an Amaze waybill fails partially', async () => {
    const orders = [
      { orderId: 201, sourceOrderNo: 'AMZ-ORD-201', channel: 'Axtra Mall', status: 'Picking', total: 100, pickListNo: 'PL-AMZ-2', trackingNumbers: [], items: [] },
      { orderId: 202, sourceOrderNo: 'AMZ-ORD-202', channel: 'Axtra Mall', status: 'Picking', total: 200, pickListNo: 'PL-AMZ-2', trackingNumbers: [], items: [] },
    ];
    getOrders.mockResolvedValue({
      orders,
      tabs: { ...emptyTabs, all: 2, picking: 2 },
      workflowPolicy: { maxShippingLabelOrders: 50 },
      pickLists: [{ pickListNo: 'PL-AMZ-2', documentOrderCount: 2, revision: 1 }],
    });
    ensureAmazeWaybills.mockResolvedValue({
      totalCount: 2,
      createdCount: 1,
      alreadyReadyCount: 0,
      skippedCount: 0,
      failedCount: 1,
      results: [
        { orderId: 201, sourceOrderNo: 'AMZ-ORD-201', status: 'Created', trackingNo: 'WB-201', labelUrl: 'https://s3.example/201.pdf', error: null },
        { orderId: 202, sourceOrderNo: 'AMZ-ORD-202', status: 'Failed', trackingNo: null, labelUrl: null, error: 'No time slots available' },
      ],
    });

    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('AMZ-ORD-201');
    await user.click(screen.getByRole('button', { name: /^Picking/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select Pick List PL-AMZ-2' }));
    await user.click(screen.getByRole('button', { name: 'Generate Shipping Label' }));
    await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));

    await waitFor(() => expect(ensureAmazeWaybills).toHaveBeenCalledWith([201, 202]));
    expect(printShippingLabels).not.toHaveBeenCalled();
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some(el => /สร้าง Waybill สำเร็จ 1 รายการ แต่ไม่สำเร็จ 1 รายการ.*AMZ-ORD-202/.test(el.textContent))).toBe(true);
  });

  it('skips ensureAmazeWaybills when all selected Amaze orders already have trackingNumbers', async () => {
    const orders = [
      { orderId: 301, sourceOrderNo: 'AMZ-ORD-301', channel: 'Axtra Mall', status: 'Picking', total: 100, pickListNo: 'PL-AMZ-3', trackingNumbers: ['WB-301'], items: [] },
    ];
    getOrders.mockResolvedValue({
      orders,
      tabs: { ...emptyTabs, all: 1, picking: 1 },
      workflowPolicy: { maxShippingLabelOrders: 50 },
      pickLists: [{ pickListNo: 'PL-AMZ-3', documentOrderCount: 1, revision: 1 }],
    });
    printShippingLabels.mockResolvedValue({ pdf: new Blob(['%PDF-1.4']), count: 1 });

    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('AMZ-ORD-301');
    await user.click(screen.getByRole('button', { name: /^Picking/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select Pick List PL-AMZ-3' }));
    await user.click(screen.getByRole('button', { name: 'Generate Shipping Label' }));
    await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));

    await waitFor(() => expect(printShippingLabels).toHaveBeenCalledWith([301]));
    expect(ensureAmazeWaybills).not.toHaveBeenCalled();
  });
});

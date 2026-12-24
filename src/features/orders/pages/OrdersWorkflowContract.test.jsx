import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OrdersPage from './OrdersPage';
import { getOrders } from '../api/orders';
import { getShippingLabelPdfs, printShippingLabels } from '../api/reports';
import { emptyTabs } from '../../../test/apiFixtures';
import fixtures from '../../../test/contracts/orderWorkflow.json';

vi.mock('../api/orders', () => ({ getOrders: vi.fn(), completeOrders: vi.fn(), cancelOrder: vi.fn(), moveOrderBackToPending: vi.fn() }));
vi.mock('../api/reports', () => ({ getPickListPdf: vi.fn(), getShippingLabelPdfs: vi.fn(), printShippingLabels: vi.fn() }));
vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'workflow-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });

it('blocks 51 Orders and lets a user select 50 from a large Pick List', async () => {
  const orders = Array.from({ length: 51 }, (_, index) => ({ orderId: index + 1, sourceOrderNo: `QA-${index + 1}`,
    status: 'Picking', total: 10, pickListNo: 'PL-LARGE', items: [] }));
  getOrders.mockResolvedValue({ orders, tabs: { ...emptyTabs, all: 51, picking: 51 },
    workflowPolicy: { maxShippingLabelOrders: 50 }, pickLists: [{ pickListNo: 'PL-LARGE', documentOrderCount: 51, revision: 1 }] });
  const user = userEvent.setup();
  render(<OrdersPage />);
  await screen.findByText('QA-1');
  await user.click(screen.getByRole('button', { name: /^Picking/ }));
  await user.click(await screen.findByRole('checkbox', { name: 'Select Pick List PL-LARGE' }));
  expect(screen.getByRole('button', { name: 'Generate Shipping Label' })).toBeDisabled();
  expect(printShippingLabels).not.toHaveBeenCalled();
  await user.click(screen.getByRole('checkbox', { name: 'Select order QA-51' }));
  expect(screen.getByRole('button', { name: 'Generate Shipping Label' })).toBeEnabled();
  printShippingLabels.mockResolvedValue({ pdf: new Blob(['pdf']) });
  await user.click(screen.getByRole('button', { name: 'Generate Shipping Label' }));
  await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));
  await waitFor(() => expect(printShippingLabels).toHaveBeenCalledWith(Array.from({ length: 50 }, (_, index) => index + 1)));
});

it('confirms the whole document while listing only filtered members', async () => {
  getOrders.mockResolvedValue(fixtures.filteredPickingOrders);
  const user = userEvent.setup(); render(<OrdersPage />);
  await screen.findByText('QA-SOURCE-103');
  await user.click(screen.getByRole('button', { name: /^Picking/ }));
  await user.click(await screen.findByRole('checkbox', { name: 'Select Pick List PL-QA-MIXED' }));
  await user.click(screen.getByRole('button', { name: 'Reprint Pick List' }));
  expect(screen.getByText('2 Orders ทั้งเอกสาร')).toBeInTheDocument();
  expect(screen.getByText('Orders ที่ตรงตัวกรองในหน้าจอนี้ (1)')).toBeInTheDocument();
  expect(screen.getByText(/รวม Orders ที่ไม่แสดงตามตัวกรอง/)).toBeInTheDocument();
});

it('uses the server limit for Shipping reprints while preserving larger Complete selections', async () => {
  const orders = Array.from({ length: 51 }, (_, index) => ({ orderId: index + 1, sourceOrderNo: `QA-${index + 1}`,
    status: 'Shipping', total: 10, items: [] }));
  getOrders.mockResolvedValue({ orders, tabs: { ...emptyTabs, all: 51, shipping: 51 },
    workflowPolicy: { maxShippingLabelOrders: 50 }, pickLists: [] });
  const user = userEvent.setup(); render(<OrdersPage />);
  await screen.findByText('QA-1');
  await user.click(screen.getByRole('button', { name: /^Shipping/ }));
  await user.click(screen.getByRole('checkbox', { name: 'Select all orders' }));
  expect(screen.getByRole('button', { name: 'Reprint Shipping Label' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Mark as Complete' })).toBeEnabled();
  expect(getShippingLabelPdfs).not.toHaveBeenCalled();
  await user.click(screen.getByRole('checkbox', { name: 'Select order QA-51' }));
  expect(screen.getByRole('button', { name: 'Reprint Shipping Label' })).toBeEnabled();
});

it('marks sibling Picking orders outside the active date filter with an out-of-range badge', async () => {
  const orders = [
    { orderId: 201, sourceOrderNo: 'EXT-DAY1', status: 'Picking', date: '2020-01-01 10:15:00', total: 285, pickListNo: 'PL-MULTI-DAY', items: [] },
    { orderId: 202, sourceOrderNo: 'EXT-TODAY', status: 'Picking', date: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')} 09:45:00`, total: 345, pickListNo: 'PL-MULTI-DAY', items: [] },
  ];
  getOrders.mockResolvedValue({
    orders,
    tabs: { ...emptyTabs, all: 1, picking: 1 },
    workflowPolicy: { maxShippingLabelOrders: 50 },
    pickLists: [{ pickListNo: 'PL-MULTI-DAY', documentOrderCount: 2, revision: 1 }],
  });
  const user = userEvent.setup();
  render(<OrdersPage />);
  await screen.findByText('EXT-DAY1');
  await user.click(screen.getByRole('button', { name: /^Picking/ }));
  const badges = await screen.findAllByText('นอกช่วงวันที่');
  expect(badges).toHaveLength(1);
});

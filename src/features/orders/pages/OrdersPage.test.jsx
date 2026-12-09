import { act, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getOrders, completeOrders, cancelOrder, moveOrderBackToPending } from '../api/orders';
import { getPickListPdf, printShippingLabels } from '../api/reports';
import * as pdfPrinting from '../../../utils/printPdf';
import { SESSION_UPDATED_EVENT } from '../../../utils/session';
import OrdersPage from './OrdersPage';

vi.mock('../api/orders', () => ({ getOrders: vi.fn(), completeOrders: vi.fn(), cancelOrder: vi.fn(), moveOrderBackToPending: vi.fn() }));
vi.mock('../../../api/auth', () => ({ getCurrentUser: vi.fn(() => ({ user_id: 1, username: 'admin' })) }));
vi.mock('../api/reports', () => ({ getPickListPdf: vi.fn(), getShippingLabelPdf: vi.fn(), getShippingLabelPdfs: vi.fn(), printShippingLabels: vi.fn() }));
vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'req-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const emptyTabs = { all: 0, awaitingConfirmation: 0, pending: 0, picking: 0, shipping: 0, completed: 0, cancelled: 0 };

describe('OrdersPage', () => {
  it.each([
    {
      name: 'separates different SKUs and adds matching SKU quantities across orders',
      items: [
        [{ productName: 'เสื้อยืด', sku: 'SHIRT-BLACK', quantity: 2, unit: 'ตัว' }],
        [{ productName: 'เสื้อยืด', sku: 'SHIRT-WHITE', quantity: 3, unit: 'ตัว' },
          { productName: 'เสื้อยืด', sku: ' SHIRT-BLACK ', quantity: 0.5, unit: 'ตัว' }],
      ],
      expected: 'เสื้อยืด (SKU: SHIRT-BLACK) ×2.5 ตัว · เสื้อยืด (SKU: SHIRT-WHITE) ×3 ตัว',
    },
    {
      name: 'keeps different names and units separate for the same SKU',
      items: [[
        { productName: 'สินค้า', sku: 'SKU-1', quantity: 2, unit: 'ชิ้น' },
        { productName: 'สินค้า', sku: 'SKU-1', quantity: 3, unit: 'กล่อง' },
        { productName: 'อีกสินค้า', sku: 'SKU-1', quantity: 1, unit: 'ชิ้น' },
      ]],
      expected: 'สินค้า (SKU: SKU-1) ×2 ชิ้น · สินค้า (SKU: SKU-1) ×3 กล่อง · อีกสินค้า (SKU: SKU-1) ×1 ชิ้น',
    },
    {
      name: 'retains name and unit grouping when SKU is missing',
      items: [
        [{ productName: 'สินค้าเดิม', quantity: 2, unit: 'ชิ้น' }],
        [{ productName: 'สินค้าเดิม', sku: null, quantity: 3, unit: 'ชิ้น' },
          { productName: 'สินค้าอื่น', sku: '', quantity: 1, unit: 'ชิ้น' }],
      ],
      expected: 'สินค้าเดิม (SKU: -) ×5 ชิ้น · สินค้าอื่น (SKU: -) ×1 ชิ้น',
    },
  ])('Picking summary $name', async ({ items, expected }) => {
    const orders = items.map((products, index) => ({ orderId: index + 1, sourceOrderNo: `SOURCE-${index + 1}`,
      status: 'Picking', pickListNo: 'PL-SKU', total: 100, items: products }));
    getOrders.mockResolvedValue({ orders, tabs: { ...emptyTabs, all: orders.length, picking: orders.length } });
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('SOURCE-1');
    await user.click(screen.getByRole('button', { name: /^Picking/ }));
    const group = (await screen.findByText('PL-SKU')).closest('tr');
    expect(group.querySelector('.pick-list-products')).toHaveTextContent(expected);
  });

  it('shows held orders in All and Awaiting without warehouse selection and displays source sync details', async () => {
    const held = { orderId: 501, sourceOrderNo: 'HELD-501', status: 'Awaiting Confirmation', channel: 'Mirakl', sourceStatus: 'QA_UNCONFIRMED',
      lastSyncDate: '2026-10-03 10:30', customer: 'Held Customer', total: 10, items: [] };
    getOrders.mockResolvedValue({ orders: [held], tabs: { ...emptyTabs, all: 1, awaitingConfirmation: 1 } });
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('HELD-501');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Unconfirmed/ }));
    await waitFor(() => expect(getOrders.mock.lastCall[0].status).toBe('awaitingConfirmation'));
    expect(screen.getByText(/รอการยืนยันจากช่องทางต้นทาง/)).toHaveTextContent('ยังไม่สามารถสร้าง Pick List หรือ Shipping Label');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Preview Pick List' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Generate Shipping Label' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open actions for order HELD-501' }));
    await user.click(screen.getByRole('menuitem', { name: 'View details' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Source Status')).toBeInTheDocument();
    expect(within(dialog).getByText('Mirakl')).toBeInTheDocument();
    expect(within(dialog).getByText('QA_UNCONFIRMED')).toBeInTheDocument();
    expect(within(dialog).getByText('2026-10-03 10:30')).toBeInTheDocument();
  });
  it.each([
    ['Cancel order', 'Confirm Cancellation', cancelOrder],
    ['Move back to Pending', 'Confirm Move Back', moveOrderBackToPending],
  ])('keeps the revised Pick List dialog open while loading after %s', async (action, confirmation, mutation) => {
    const order = { orderId: 101, sourceOrderNo: 'SOURCE-101', status: 'Picking', pickListNo: 'PL-001', customer: 'Customer', total: 120, items: [] };
    getOrders.mockResolvedValue({ orders: [order], tabs: { ...emptyTabs, all: 1, picking: 1 } });
    mutation.mockResolvedValue({ requiresReprint: true, pickListNo: 'PL-001', pickListRevision: 2 });
    let rejectPdf;
    getPickListPdf.mockImplementationOnce(() => new Promise((resolve, reject) => { rejectPdf = reject; }));
    const user = userEvent.setup();
    render(<OrdersPage />);
    await user.click(await screen.findByRole('button', { name: 'Open actions for order SOURCE-101' }));
    await user.click(screen.getByRole('menuitem', { name: action }));
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'แก้ไขรายการ');
    await user.click(screen.getByRole('button', { name: confirmation }));
    await user.click(await screen.findByRole('button', { name: 'Print Revised Pick List' }));
    const dialog = screen.getByRole('dialog');
    const closeButtons = within(dialog).getAllByRole('button', { name: 'Close', exact: true });
    closeButtons.forEach(button => expect(button).toBeDisabled());
    await user.click(closeButtons[0]);
    await user.keyboard('{Escape}');
    await user.click(dialog.parentElement);
    expect(screen.getByRole('dialog')).toBe(dialog);
    await act(async () => { rejectPdf(new Error('โหลดเอกสารไม่สำเร็จ')); });
    expect(within(dialog).getByRole('alert')).toHaveTextContent('โหลดเอกสารไม่สำเร็จ');
    closeButtons.forEach(button => expect(button).toBeEnabled());
    await user.click(closeButtons[0]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('defaults to today and sorts Updated Date on the server in both directions', async () => {
    getOrders.mockResolvedValue({ orders: [], tabs: emptyTabs });
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('ไม่พบข้อมูล Orders');
    expect(screen.getByLabelText('ORDER DATE FROM')).toHaveValue(today);
    expect(screen.getByLabelText('ORDER DATE TO')).toHaveValue(today);
    expect(getOrders.mock.calls[0][0]).toMatchObject({ dateFrom: today, dateTo: today });
    await user.click(screen.getByRole('button', { name: /UPDATED DATE/ }));
    await waitFor(() => expect(getOrders.mock.lastCall[0]).toMatchObject({ sortBy: 'updatedDate', sortDirection: 'desc' }));
    await user.click(screen.getByRole('button', { name: /UPDATED DATE/ }));
    await waitFor(() => expect(getOrders.mock.lastCall[0]).toMatchObject({ sortBy: 'updatedDate', sortDirection: 'asc' }));
  });
  it('refreshes generated shipping labels even when print setup fails', async () => {
    const order = { orderId: 101, sourceOrderNo: 'SOURCE-101', date: '2026-09-26', channel: 'Makro', customer: 'Customer', total: 120, status: 'Picking', pickListNo: 'PL-001', items: [] };
    getOrders.mockResolvedValue({ orders: [order], tabs: { ...emptyTabs, all: 1, picking: 1 } });
    printShippingLabels.mockResolvedValue({ pdf: new Blob(['pdf']) });
    const originalCreate = URL.createObjectURL;
    URL.createObjectURL = vi.fn(() => { throw new Error('print unavailable'); });
    try {
      const user = userEvent.setup();
      render(<OrdersPage />);
      await screen.findByText('SOURCE-101');
      await user.click(screen.getByRole('button', { name: /^Picking/ }));
      await user.click(await screen.findByRole('checkbox', { name: 'Select Pick List PL-001' }));
      await user.click(screen.getByRole('button', { name: 'Generate Shipping Label' }));
      const callsBefore = getOrders.mock.calls.length;
      await user.click(screen.getByRole('button', { name: 'Generate & Open Print' }));
      expect(await screen.findByText(/สร้าง Shipping Label สำเร็จแล้ว แต่เปิดหน้าต่างพิมพ์ไม่ได้/)).toBeInTheDocument();
      await waitFor(() => expect(getOrders.mock.calls.length).toBeGreaterThan(callsBefore));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(printShippingLabels).toHaveBeenCalledWith([101]);
    } finally { URL.createObjectURL = originalCreate; }
  });
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ['Cancel order', 'Confirm Cancellation', cancelOrder],
    ['Move back to Pending', 'Confirm Move Back', moveOrderBackToPending],
  ])('closes the result for %s only after the revised PDF opens, without repeating the mutation', async (action, confirmation, mutation) => {
    const order = { orderId: 101, sourceOrderNo: 'SOURCE-101', status: 'Picking', pickListNo: 'PL-001',
      customer: 'Customer', total: 120, items: [] };
    getOrders.mockResolvedValue({ orders: [order], tabs: { ...emptyTabs, all: 1, picking: 1 } });
    mutation.mockResolvedValue({ orderId: 101, requiresReprint: true, pickListNo: 'PL-001', pickListRevision: 2 });
    const pdf = new Blob(['pdf'], { type: 'application/pdf' });
    getPickListPdf.mockResolvedValueOnce(pdf);
    let printOptions;
    const printSpy = vi.spyOn(pdfPrinting, 'openPdfPrintDialog').mockImplementationOnce((blob, options) => {
      printOptions = options;
    });
    try {
      const user = userEvent.setup();
      render(<OrdersPage />);
      await user.click(await screen.findByRole('button', { name: 'Open actions for order SOURCE-101' }));
      await user.click(screen.getByRole('menuitem', { name: action }));
      await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'แก้ไขรายการ');
      await user.click(screen.getByRole('button', { name: confirmation }));
      await user.click(await screen.findByRole('button', { name: 'Print Revised Pick List' }));
      expect(printSpy).toHaveBeenCalledWith(pdf, expect.objectContaining({ title: 'Revised Pick List PL-001' }));
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      await act(async () => printOptions.onOpened());
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mutation).toHaveBeenCalledTimes(1);
      expect(mutation).toHaveBeenCalledWith(101, 'แก้ไขรายการ');
      expect(getPickListPdf).toHaveBeenCalledTimes(1);
      await user.click(screen.getByRole('button', { name: 'Open actions for order SOURCE-101' }));
      await user.click(screen.getByRole('menuitem', { name: action }));
      expect(within(screen.getByRole('dialog')).getByRole('textbox')).toHaveValue('');
      expect(screen.queryByRole('button', { name: 'Print Revised Pick List' })).not.toBeInTheDocument();
    } finally {
      printSpy.mockRestore();
    }
  });

  it('preserves completion confirmation and selection across session renewal until the user retries', async () => {
    const order = { orderId: 101, sourceOrderNo: 'SOURCE-101', status: 'Shipping', customer: 'Customer', total: 120, items: [] };
    getOrders.mockResolvedValue({ orders: [order], tabs: { ...emptyTabs, all: 1, shipping: 1 } });
    completeOrders
      .mockRejectedValueOnce(Object.assign(new Error('กรุณายืนยันรหัสผ่านอีกครั้ง'), { code: 'session_absolute_expired' }))
      .mockResolvedValueOnce({ completedCount: 1 });
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('SOURCE-101');
    await user.click(screen.getByRole('button', { name: /^Shipping/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select order SOURCE-101' }));
    await user.click(screen.getByRole('button', { name: 'Mark as Complete' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Mark as Complete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('กรุณายืนยันรหัสผ่านอีกครั้ง');
    await act(async () => window.dispatchEvent(new Event(SESSION_UPDATED_EVENT)));
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(screen.getByRole('checkbox', { name: 'Select order SOURCE-101' })).toBeChecked();
    expect(completeOrders).toHaveBeenCalledTimes(1);
    await user.click(within(dialog).getByRole('button', { name: 'Mark as Complete' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(completeOrders).toHaveBeenCalledTimes(2);
    expect(completeOrders.mock.calls.map(([ids]) => ids)).toEqual([[101], [101]]);
    expect(screen.getByRole('checkbox', { name: 'Select order SOURCE-101' })).not.toBeChecked();
  });

  it('requests the orders again when the user presses retry', async () => {
    getOrders
      .mockRejectedValueOnce(new Error('ไม่สามารถเชื่อมต่อระบบได้'))
      .mockResolvedValueOnce({ orders: [], tabs: emptyTabs });
    const user = userEvent.setup();
    render(<OrdersPage />);
    expect(await screen.findByText(/ไม่สามารถเชื่อมต่อระบบได้/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    expect(await screen.findByText('ไม่พบข้อมูล Orders')).toBeInTheDocument();
    expect(getOrders).toHaveBeenCalledTimes(2);
  });

  it('selects a numeric ID independently when source order numbers are duplicated', async () => {
    const fixture = orderId => ({ orderId, internalOrderNo: `INTERNAL-${orderId}`, sourceOrderNo: 'SOURCE-SAME',
      date: '2026-09-26 10:00', updatedDate: '2026-09-26 11:30', trackingNumbers: orderId === 101 ? ['TRACK-001', 'TRACK-002'] : [], channel: orderId === 101 ? 'Axtra Mall' : 'Makro', customer: `Customer ${orderId}`,
      total: 120, status: 'Shipping', items: [{ orderItemId: orderId, productName: 'Test Product', sku: 'SKU-001', quantity: 1, unit: 'box' }] });
    getOrders.mockResolvedValue({ orders: [fixture(101), fixture(102)], tabs: { ...emptyTabs, all: 2, shipping: 2 } });
    completeOrders.mockResolvedValue({ completedCount: 1 });
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findAllByText('SOURCE-SAME');
    expect(screen.getByRole('columnheader', { name: 'UPDATED DATE' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'TRACKING No.' })).toBeInTheDocument();
    expect(screen.getByText('TRACK-001')).toBeInTheDocument();
    expect(screen.getByText('TRACK-002')).toBeInTheDocument();
    expect(screen.getAllByText('26/09/2026 11:30')).toHaveLength(2);
    expect(screen.getAllByText('26/09/2026 10:00')).toHaveLength(2);
    expect(screen.queryByText('INTERNAL-101')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Shipping/ }));
    const checkboxes = await screen.findAllByRole('checkbox', { name: 'Select order SOURCE-SAME' });
    await user.click(checkboxes[1]);
    expect(checkboxes[0]).not.toBeChecked();
    expect(checkboxes[1]).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Mark as Complete' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('SOURCE-SAME')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Mark as Complete' }));
    await waitFor(() => expect(completeOrders).toHaveBeenCalledWith([102]));
  });

  it.each(['Shipping', 'Picking'])('uses the corrected page after a %s mutation removes the last page, without fetching twice', async tab => {
    let totalCount = 41;
    getOrders.mockImplementation(async query => {
      const totalPages = Math.max(1, Math.ceil(totalCount / query.pageSize));
      const page = Math.min(query.page, totalPages);
      const order = { orderId: page, sourceOrderNo: `PAGE-${page}`, status: tab, pickListNo: `PL-${page}`, customer: 'Customer', total: 120, items: [] };
      return { orders: [order], tabs: { ...emptyTabs, all: totalCount, [tab.toLowerCase()]: totalCount },
        pagination: { page, pageSize: query.pageSize, totalCount, totalPages } };
    });
    completeOrders.mockImplementation(async () => { totalCount -= 1; return { completedCount: 1 }; });
    cancelOrder.mockImplementation(async () => { totalCount -= 1; return { orderId: 5 }; });
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('PAGE-1');
    await user.click(screen.getByRole('button', { name: new RegExp(`^${tab}`) }));
    await screen.findByRole('checkbox', { name: tab === 'Shipping' ? 'Select order PAGE-1' : 'Select Pick List PL-1' });
    await user.click(within(screen.getByRole('navigation', { name: 'Orders pagination' })).getByRole('button', { name: '5', exact: true }));
    await screen.findByText('PAGE-5');
    const callsBefore = getOrders.mock.calls.length;
    if (tab === 'Shipping') {
      await user.click(screen.getByRole('checkbox', { name: 'Select order PAGE-5' }));
      await user.click(screen.getByRole('button', { name: 'Mark as Complete' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark as Complete' }));
    } else {
      await user.click(screen.getByRole('button', { name: 'Open actions for order PAGE-5' }));
      await user.click(screen.getByRole('menuitem', { name: 'Cancel order' }));
      await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'ลูกค้าขอยกเลิก');
      await user.click(screen.getByRole('button', { name: 'Confirm Cancellation' }));
      await screen.findByText('PAGE-4');
      // The result dialog belongs to the committed action, even though its order
      // disappeared from this page. Pagination correction must retain it.
      expect(screen.getByRole('dialog')).toHaveTextContent('Order Cancelled');
      await user.click(within(screen.getByRole('dialog')).getAllByRole('button', { name: 'Close', exact: true })[0]);
    }
    await screen.findByText('PAGE-4');
    let pagination = screen.getByRole('navigation', { name: 'Orders pagination' });
    expect(within(pagination).getByRole('button', { name: '4', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(pagination).toHaveTextContent('แสดง 31–40 จาก 40');
    expect(within(pagination).getByRole('button', { name: 'Next page' })).toBeDisabled();
    expect(getOrders).toHaveBeenCalledTimes(callsBefore + 1);
    // Clicking the current page is a no-op, rather than another request for the
    // page the frontend mistakenly thought was different.
    await user.click(within(pagination).getByRole('button', { name: '4', exact: true }));
    expect(getOrders).toHaveBeenCalledTimes(callsBefore + 1);
    if (tab === 'Shipping') {
      await user.click(screen.getByRole('checkbox', { name: 'Select order PAGE-4' }));
      await user.click(screen.getByRole('button', { name: 'Mark as Complete' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark as Complete' }));
      await screen.findByText('แสดง 31–39 จาก 39 รายการ');
      expect(getOrders.mock.lastCall[0]).toMatchObject({ page: 4, status: 'shipping' });
      expect(getOrders).toHaveBeenCalledTimes(callsBefore + 2);
    }
    pagination = screen.getByRole('navigation', { name: 'Orders pagination' });
    await user.click(within(pagination).getByRole('button', { name: 'Previous page' }));
    await screen.findByText('PAGE-3');
    expect(getOrders.mock.lastCall[0].page).toBe(3);
    await user.click(within(screen.getByRole('navigation', { name: 'Orders pagination' })).getByRole('button', { name: 'Next page' }));
    await screen.findByText('PAGE-4');
    expect(getOrders.mock.lastCall[0].page).toBe(4);
  });

  it('retries a failed page load and adopts the corrected page without another request', async () => {
    let fifthPageAttempts = 0;
    getOrders.mockImplementation(async query => {
      if (query.page === 5 && ++fifthPageAttempts === 1) throw new Error('Temporary load failure');
      const page = query.page === 5 ? 4 : query.page;
      const totalCount = fifthPageAttempts > 0 ? 40 : 41;
      return { orders: [], tabs: emptyTabs, pagination: { page, pageSize: 10, totalCount, totalPages: Math.ceil(totalCount / 10) } };
    });
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('ไม่พบข้อมูล Orders');
    await user.click(within(screen.getByRole('navigation', { name: 'Orders pagination' })).getByRole('button', { name: '5', exact: true }));
    await screen.findByText(/Temporary load failure/);
    await user.click(screen.getByRole('button', { name: 'ลองใหม่' }));
    await screen.findByText('แสดง 31–40 จาก 40 รายการ');
    expect(getOrders).toHaveBeenCalledTimes(3);
    await user.click(within(screen.getByRole('navigation', { name: 'Orders pagination' })).getByRole('button', { name: '4', exact: true }));
    expect(getOrders).toHaveBeenCalledTimes(3);
  });

  it('ignores a late page correction from an old tab after the user switches filters', async () => {
    let resolveOldPage;
    getOrders.mockImplementation(query => {
      if (query.page === 5) return new Promise(resolve => { resolveOldPage = resolve; });
      return Promise.resolve({ orders: [], tabs: { ...emptyTabs, all: 41, pending: 41 },
        pagination: { page: query.page, pageSize: 10, totalCount: 41, totalPages: 5 } });
    });
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('ไม่พบข้อมูล Orders');
    await user.click(within(screen.getByRole('navigation', { name: 'Orders pagination' })).getByRole('button', { name: '5', exact: true }));
    await waitFor(() => expect(resolveOldPage).toBeTypeOf('function'));
    await user.click(screen.getByRole('button', { name: /^Pending/ }));
    await screen.findByText('ไม่พบข้อมูล Orders');
    const callsBefore = getOrders.mock.calls.length;
    await act(async () => resolveOldPage({ orders: [], tabs: emptyTabs,
      pagination: { page: 4, pageSize: 10, totalCount: 40, totalPages: 4 } }));
    const pagination = screen.getByRole('navigation', { name: 'Orders pagination' });
    expect(within(pagination).getByRole('button', { name: '1', exact: true })).toHaveAttribute('aria-current', 'page');
    expect(pagination).toHaveTextContent('แสดง 1–10 จาก 41');
    expect(getOrders).toHaveBeenCalledTimes(callsBefore);
    expect(getOrders.mock.lastCall[0]).toMatchObject({ page: 1, status: 'pending' });
  });

  it('shows an empty list and hides pagination after the final order leaves Shipping', async () => {
    let totalCount = 1;
    const order = { orderId: 1, sourceOrderNo: 'FINAL-ORDER', status: 'Shipping', customer: 'Customer', total: 10, items: [] };
    getOrders.mockImplementation(async () => ({ orders: totalCount ? [order] : [], tabs: { ...emptyTabs, all: totalCount, shipping: totalCount },
      pagination: { page: 1, pageSize: 10, totalCount, totalPages: 1 } }));
    completeOrders.mockImplementation(async () => { totalCount = 0; return { completedCount: 1 }; });
    const user = userEvent.setup();
    render(<OrdersPage />);
    await screen.findByText('FINAL-ORDER');
    await user.click(screen.getByRole('button', { name: /^Shipping/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select order FINAL-ORDER' }));
    await user.click(screen.getByRole('button', { name: 'Mark as Complete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark as Complete' }));
    await screen.findByText('ไม่พบข้อมูล Orders');
    expect(screen.queryByRole('navigation', { name: 'Orders pagination' })).not.toBeInTheDocument();
    expect(getOrders).toHaveBeenCalledTimes(3);
  });
});

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { previewAmazeOrders } from '../api/orderIntegration';
import AmazeOrderPreviewPanel from './AmazeOrderPreviewPanel';

vi.mock('../api/orderIntegration', () => ({ previewAmazeOrders: vi.fn() }));
const channels = [{ integrationChannelId: 5, integrationCode: 'AMAZE', sourceChannelCode: 'AXTRA_MALL', integrationName: 'Amaze', sourceChannelName: 'Axtra Mall' }];
const response = { succeeded: true, data: [{ id: 'QA-1', status: 'cancelled', order_request: [{ status: 'confirmed', request_type: 'cancel' }] }] };
const preview = { returnedCount: 1, reviewCount: 0, businessRowsWritten: 0, issues: [], orders: [{ index: 0, displayOrderNo: 'QA-1', sourceStatus: 'cancelled', mappedStatus: 'Cancelled', proposedStatus: 'Cancelled',
  proposedAction: 'HistoricalCancellation', requiresReview: false, actualItemCount: 0, packages: [], requests: [], issues: [] }] };

describe('AmazeOrderPreviewPanel', () => {
  beforeEach(() => vi.clearAllMocks());
  it('previews supplied JSON without fetching from a provider and labels zero business writes', async () => {
    previewAmazeOrders.mockResolvedValue(preview);
    const user = userEvent.setup();
    render(<AmazeOrderPreviewPanel channels={channels} />);
    fireEvent.change(screen.getByLabelText('JSON response จาก Amaze'), { target: { value: JSON.stringify(response) } });
    await user.click(screen.getByRole('button', { name: 'Preview JSON' }));
    await waitFor(() => expect(previewAmazeOrders).toHaveBeenCalledWith(5, response, expect.any(AbortSignal)));
    expect(await screen.findByText(/บันทึก Order จริง 0 รายการ/)).toBeInTheDocument();
    const row = screen.getByText('QA-1').closest('tr');
    expect(within(row).getByText('cancelled')).toBeInTheDocument();
    expect(within(row).getByText('รายการยกเลิกย้อนหลัง')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /บันทึก|Import|Sync/ })).not.toBeInTheDocument();
  });
  it('rejects invalid JSON locally and clears previous preview on input change', async () => {
    previewAmazeOrders.mockResolvedValue(preview);
    const user = userEvent.setup();
    render(<AmazeOrderPreviewPanel channels={channels} />);
    const input = screen.getByLabelText('JSON response จาก Amaze');
    fireEvent.change(input, { target: { value: JSON.stringify(response) } });
    await user.click(screen.getByRole('button', { name: 'Preview JSON' }));
    await screen.findByText('QA-1');
    fireEvent.change(input, { target: { value: '{bad' } });
    expect(screen.queryByText('QA-1')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Preview JSON' }));
    expect(screen.getByRole('alert')).toHaveTextContent('JSON ไม่ถูกต้อง');
    expect(previewAmazeOrders).toHaveBeenCalledTimes(1);
  });
  it('prevents duplicate submissions and input changes while a preview is running', async () => {
    let resolve;
    previewAmazeOrders.mockImplementation(() => new Promise(done => { resolve = done; }));
    const user = userEvent.setup();
    render(<AmazeOrderPreviewPanel channels={channels} />);
    fireEvent.change(screen.getByLabelText('JSON response จาก Amaze'), { target: { value: JSON.stringify(response) } });
    await user.click(screen.getByRole('button', { name: 'Preview JSON' }));
    expect(screen.getByRole('button', { name: 'กำลัง Preview…' })).toBeDisabled();
    expect(screen.getByLabelText('JSON response จาก Amaze')).toBeDisabled();
    expect(screen.getByLabelText('ช่องทางสำหรับ Preview')).toBeDisabled();
    await act(async () => resolve(preview));
    expect(await screen.findByRole('button', { name: 'Preview JSON' })).toBeEnabled();
  });
  it('loads a JSON file and prevents oversized files from retaining old input', async () => {
    const user = userEvent.setup();
    render(<AmazeOrderPreviewPanel channels={channels} />);
    const file = new File([JSON.stringify(response)], 'sample.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: async () => JSON.stringify(response) });
    await user.upload(screen.getByLabelText('เลือกไฟล์ JSON หรือ TXT'), file);
    expect(screen.getByLabelText('JSON response จาก Amaze')).toHaveValue(JSON.stringify(response));
    const large = new File(['large'], 'large.json', { type: 'application/json' });
    Object.defineProperty(large, 'size', { value: 9 * 1024 * 1024 });
    await user.upload(screen.getByLabelText('เลือกไฟล์ JSON หรือ TXT'), large);
    expect(screen.getByRole('alert')).toHaveTextContent('ไม่เกิน 8 MiB');
    expect(screen.getByRole('button', { name: 'Preview JSON' })).toBeDisabled();
  });
  it('requires an active supported channel and shows backend validation errors', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<AmazeOrderPreviewPanel channels={[]} />);
    fireEvent.change(screen.getByLabelText('JSON response จาก Amaze'), { target: { value: JSON.stringify(response) } });
    expect(screen.getByRole('button', { name: 'Preview JSON' })).toBeDisabled();
    rerender(<AmazeOrderPreviewPanel channels={channels} />);
    previewAmazeOrders.mockRejectedValue(new Error('ช่องทางนี้ไม่ได้เปิดใช้งาน'));
    await user.click(screen.getByRole('button', { name: 'Preview JSON' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ช่องทางนี้ไม่ได้เปิดใช้งาน');
  });
});

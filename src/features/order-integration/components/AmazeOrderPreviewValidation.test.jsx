import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import AmazeOrderPreviewPanel from './AmazeOrderPreviewPanel';
import { integrationChannel, previewResult } from '../../../test/apiFixtures';

vi.mock('../../../utils/logger', () => ({ logger: { createRequestId: () => 'preview-validation-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
beforeEach(() => { localStorage.clear(); localStorage.setItem('token', 'valid-token'); vi.stubGlobal('fetch', vi.fn()); });
afterEach(() => vi.unstubAllGlobals());

it('retains supplied JSON after a malformed Preview and recovers only on an explicit submission', async () => {
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ ...previewResult, orders: {} })))
    .mockResolvedValueOnce(new Response(JSON.stringify(previewResult)));
  render(<AmazeOrderPreviewPanel channels={[integrationChannel]} />);
  const user = userEvent.setup();
  const input = screen.getByLabelText('JSON response จาก Amaze');
  const draft = '{"succeeded":true,"data":[]}';
  fireEvent.change(input, { target: { value: draft } });
  await user.click(screen.getByRole('button', { name: 'Preview JSON' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('รูปแบบข้อมูล');
  expect(input).toHaveValue(draft);
  expect(fetch).toHaveBeenCalledOnce();
  expect(screen.getByRole('button', { name: 'Preview JSON' })).toBeEnabled();
  await user.click(screen.getByRole('button', { name: 'Preview JSON' }));
  expect(await screen.findByText(/Preview 0 รายการ/)).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(input).toHaveValue(draft);
  expect(fetch).toHaveBeenCalledTimes(2);
});

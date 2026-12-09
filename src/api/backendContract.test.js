import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import fixtures from '../test/contracts/orderWorkflow.json';
import { getOrders } from '../features/orders/api/orders';
import { buildPickingGroups } from '../features/orders/utils/pickingGroups';
import { formatQuantity } from '../utils/numberFormat';
import { getMutationOperation } from './mutation';

vi.mock('../utils/logger', () => ({ logger: { createRequestId: () => 'contract-test', debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
beforeEach(() => { localStorage.clear(); vi.stubGlobal('fetch', vi.fn()); });
afterEach(() => vi.unstubAllGlobals());

it('accepts the actual backend empty-page response and resolves page N to one', async () => {
  fetch.mockResolvedValue(new Response(JSON.stringify(fixtures.emptyOrders)));
  await expect(getOrders({ page: 9, search: 'QA-NO-MATCH' })).resolves.toMatchObject({
    orders: [], pagination: { page: 1, totalPages: 1, totalCount: 0 },
  });
});

it('uses backend document membership separately from matched Picking selection', async () => {
  fetch.mockResolvedValue(new Response(JSON.stringify(fixtures.filteredPickingOrders)));
  const data = await getOrders({ status: 'picking', search: 'QA-SOURCE-103' });
  const groups = buildPickingGroups(data.orders, data.pickLists);
  expect(groups[0].document).toMatchObject({ documentOrderCount: 2, matchedOrderCount: 1, actionableOrderIds: [103] });
  expect(groups[0].orders.map(order => order.orderId)).toEqual([103]);
  expect(data.workflowPolicy.maxShippingLabelOrders).toBe(50);
});

it('accepts the backend durable outcome and matches quantity formatting in reports', async () => {
  fetch.mockResolvedValue(new Response(JSON.stringify(fixtures.operation)));
  await expect(getMutationOperation(fixtures.operation.operationId)).resolves.toMatchObject({ state: 'Succeeded' });
  fixtures.quantities.forEach(item => expect(formatQuantity(item.value)).toBe(item.pdfText));
});

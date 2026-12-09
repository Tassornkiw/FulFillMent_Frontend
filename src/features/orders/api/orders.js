// ============================================
// Orders API — เรียก Backend สำหรับจัดการ Orders
// ============================================

import { API_ENDPOINTS } from '../../../config';
import { requestJson } from '../../../api/request';
import { requestMutationJson } from '../../../api/mutation';
import { objectOf, arrayOf, optional, nullable, textFields, isString, isNonEmptyString,
  isNumber, isCount, isPositiveInteger, isBoolean } from '../../../api/validation';

const orderItem = objectOf({ productName: isString, quantity: isNumber, ...textFields(['sku', 'unit']),
  orderItemId: optional(isPositiveInteger) });
const order = objectOf({ orderId: isPositiveInteger, sourceOrderNo: isString, status: isNonEmptyString,
  total: isNumber, items: arrayOf(orderItem), products: optional(arrayOf(isString)), trackingNumbers: optional(arrayOf(isString)),
  ...textFields(['date', 'updatedDate', 'channel', 'customer', 'pickListNo', 'sourceStatus', 'lastSyncDate',
    'cancelledReason', 'cancelledBy', 'cancelledDate']) });
const tabCounts = objectOf(Object.fromEntries(['all', 'awaitingConfirmation', 'pending', 'picking', 'shipping', 'completed', 'cancelled']
  .map(key => [key, isCount])));
const pagination = objectOf({ page: isPositiveInteger, pageSize: isPositiveInteger, totalCount: isCount, totalPages: isPositiveInteger });
const pickListGroup = objectOf({ pickListNo: isNonEmptyString, revision: nullable(isPositiveInteger),
  documentOrderCount: nullable(isCount), matchedOrderCount: isCount, actionableOrderIds: arrayOf(isPositiveInteger) });
const orderList = value => objectOf({ orders: arrayOf(order), tabs: tabCounts, pagination,
  pickLists: optional(arrayOf(pickListGroup)), workflowPolicy: optional(objectOf({ maxShippingLabelOrders: isPositiveInteger })) })(value)
  && value.pagination.page <= value.pagination.totalPages;
const changeResult = objectOf({ orderId: isPositiveInteger, previousStatus: isNonEmptyString,
  requiresReprint: isBoolean, pickListCancelled: isBoolean, reportReady: isBoolean,
  pickListRevision: nullable(isPositiveInteger), ...textFields(['pickListNo', 'reportMessage', 'newStatus']) });

/**
 * ดึงรายการ Orders ทุกสถานะจาก Backend
 * @param {{search?: string, dateFrom?: string, dateTo?: string, productTypes?: string|number, productTypesOrMore?: boolean, status?: string, sortBy?: string, sortDirection?: string, page?: number, pageSize?: number}} filters
 * @returns {Promise<{ orders: Array, tabs: object, pagination: object }>}
 */
export async function getOrders(filters = {}, signal) {
  const query = new URLSearchParams();
  if (filters.search?.trim()) query.set('search', filters.search.trim());
  if (filters.dateFrom) query.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) query.set('dateTo', filters.dateTo);
  if (filters.productTypes) query.set('productTypes', String(filters.productTypes));
  if (filters.productTypesOrMore) query.set('productTypesOrMore', 'true');
  if (filters.status) query.set('status', filters.status);
  if (filters.sortBy) query.set('sortBy', filters.sortBy);
  if (filters.sortDirection) query.set('sortDirection', filters.sortDirection);
  query.set('page', String(filters.page || 1));
  query.set('pageSize', String(filters.pageSize || 10));

  const queryString = query.toString();
  const url = `${API_ENDPOINTS.ORDERS.ALL}${queryString ? `?${queryString}` : ''}`;

  return requestJson(url, {
    signal, errorMessage: 'Failed to fetch orders',
    validate: orderList,
  });
}

export async function completeOrders(orderIds) {
  return requestMutationJson(`${API_ENDPOINTS.ORDERS.ALL}/complete`, {
    method: 'POST',
    json: { orderIds },
    errorMessage: 'ไม่สามารถเปลี่ยนสถานะ Order เป็น Completed ได้',
    validate: objectOf({ completedCount: isCount }),
  });
}

export async function cancelOrder(orderId, remark) {
  return requestMutationJson(`${API_ENDPOINTS.ORDERS.ALL}/cancel`, {
    method: 'POST',
    json: { orderId, remark },
    errorMessage: 'ไม่สามารถยกเลิก Order ได้',
    validate: changeResult,
  });
}

export async function moveOrderBackToPending(orderId, remark) {
  return requestMutationJson(`${API_ENDPOINTS.ORDERS.ALL}/move-back-to-pending`, {
    method: 'POST',
    json: { orderId, remark },
    errorMessage: 'ไม่สามารถย้าย Order กลับ Pending ได้',
    validate: changeResult,
  });
}


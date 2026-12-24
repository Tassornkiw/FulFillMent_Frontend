import { API_BASE_URL, API_LONG_TIMEOUT_MS } from '../../../config';
import { requestJson } from '../../../api/request';
import { objectOf, arrayOf, textFields, isString, isCount, isPositiveInteger, isNonEmptyString,
  isBoolean, optional, nullable } from '../../../api/validation';

const channel = objectOf({ integrationChannelId: isPositiveInteger, integrationCode: isNonEmptyString,
  sourceChannelCode: isNonEmptyString, canFetchOrders: isBoolean, ...textFields(['integrationName', 'sourceChannelName', 'fetchPath']) });
const issue = objectOf({ message: isString });
const syncOrderOutcome = objectOf({
  index: isCount,
  orderId: optional(nullable(isPositiveInteger)),
  action: isNonEmptyString,
  requiresReview: isBoolean,
  ...textFields(['orderNo', 'externalOrderId', 'externalOrderNo', 'displayOrderNo',
    'previousStatus', 'currentStatus', 'sourceStatus', 'externalPackageNo', 'trackingNo', 'error']),
  issues: arrayOf(issue),
});
const syncResult = objectOf({
  integrationChannelId: optional(nullable(isPositiveInteger)),
  warehouseId: optional(nullable(isPositiveInteger)),
  pagesFetched: isCount,
  fetchedCount: isCount,
  totalItems: optional(nullable(isCount)),
  createdCount: isCount,
  updatedCount: isCount,
  promotedCount: isCount,
  cancelledCount: isCount,
  skippedCount: isCount,
  reviewCount: isCount,
  failedCount: isCount,
  orders: arrayOf(syncOrderOutcome),
  issues: arrayOf(issue),
});

export function canSyncAmazeChannel(channel) {
  return Boolean(channel?.canFetchOrders && channel.integrationCode === 'AMAZE' && channel.sourceChannelCode === 'AXTRA_MALL');
}

function request(url, options = {}) {
  return requestJson(url, { ...options, allowEmpty: true, checkSucceeded: true });
}

export async function getOrderIntegrationChannels(signal) {
  const body = await request(`${API_BASE_URL}/integrations/orders/channels`, {
    signal, errorMessage: 'ไม่สามารถโหลดช่องทางขายได้',
    validate: objectOf({ data: arrayOf(channel) }), invalidResponseMessage: 'รูปแบบข้อมูลช่องทางขายไม่ถูกต้อง กรุณาลองโหลดใหม่',
  });
  return body.data;
}

export async function syncAmazeOrders(channel, { updatedFrom, updatedTo, page, pageSize, fetchAllPages = true } = {}, signal) {
  if (!canSyncAmazeChannel(channel)) {
    throw new Error('ช่องทางนี้ยังไม่รองรับการซิงก์ Orders');
  }
  const query = {};
  if (page != null) query.page = String(page);
  if (updatedFrom) query.updated_from = new Date(updatedFrom).toISOString();
  if (updatedTo) query.updated_to = new Date(updatedTo).toISOString();
  const payload = {
    integrationChannelId: channel.integrationChannelId,
    fetchAllPages,
    ...(pageSize != null ? { pageSize } : {}),
    ...(Object.keys(query).length > 0 ? { query } : {}),
  };
  return request(`${API_BASE_URL}/integrations/amaze/orders/sync`, {
    method: 'POST',
    signal,
    timeoutMs: API_LONG_TIMEOUT_MS,
    json: payload,
    errorMessage: `ไม่สามารถซิงก์ Orders จาก ${channel.integrationName} ได้`,
    validate: syncResult,
    invalidResponseMessage: 'รูปแบบผลลัพธ์การซิงก์ Orders ไม่ถูกต้อง กรุณาตรวจสอบรายการ Order ก่อนลองใหม่',
  });
}

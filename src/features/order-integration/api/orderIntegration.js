import { API_BASE_URL, API_LONG_TIMEOUT_MS } from '../../../config';
import { requestJson } from '../../../api/request';
import { objectOf, arrayOf, textFields, isObject, isString, isNumber, isCount, isPositiveInteger, isNonEmptyString,
  isBoolean, optional, nullable } from '../../../api/validation';

const channel = objectOf({ integrationChannelId: isPositiveInteger, integrationCode: isNonEmptyString,
  sourceChannelCode: isNonEmptyString, canFetchOrders: isBoolean, ...textFields(['integrationName', 'sourceChannelName', 'fetchPath']) });
const issue = objectOf({ message: isString });
const previewItem = objectOf({ ...textFields(['productName', 'sku', 'sellerSku']), quantity: optional(nullable(isNumber)) });
const previewPackage = objectOf({ ...textFields(['packageNumber']), trackingNumbers: arrayOf(isString), items: arrayOf(previewItem) });
const previewOrder = objectOf({ index: isCount, actualItemCount: isCount, requiresReview: isBoolean, proposedAction: isNonEmptyString,
  ...textFields(['displayOrderNo', 'sourceOrderNo', 'externalOrderId', 'sourceStatus', 'mappedStatus', 'existingStatus', 'proposedStatus']),
  packages: arrayOf(previewPackage), requests: arrayOf(objectOf(textFields(['type', 'status', 'reason']))), issues: arrayOf(issue) });
const preview = objectOf({ returnedCount: isCount, reviewCount: isCount, businessRowsWritten: isCount,
  orders: arrayOf(previewOrder), issues: arrayOf(issue) });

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

export async function previewAmazeOrders(integrationChannelId, responseBody, signal) {
  return request(`${API_BASE_URL}/integrations/amaze/orders/preview`, {
    method: 'POST', signal, timeoutMs: API_LONG_TIMEOUT_MS, json: { integrationChannelId, response: responseBody },
    errorMessage: 'ไม่สามารถ Preview ข้อมูล Amaze ได้',
    validate: preview,
  });
}

export async function fetchIntegrationOrders(channel, { updatedFrom, updatedTo }) {
  if (!channel.canFetchOrders || !channel.fetchPath?.startsWith('/integrations/')) {
    throw new Error('ช่องทางนี้ยังไม่รองรับการดึง Orders');
  }
  const query = new URLSearchParams();
  // datetime-local uses the user's local timezone; send unambiguous UTC instants.
  if (updatedFrom) query.set('updated_from', new Date(updatedFrom).toISOString());
  if (updatedTo) query.set('updated_to', new Date(updatedTo).toISOString());
  const url = `${API_BASE_URL}${channel.fetchPath}${query.size ? `?${query}` : ''}`;
  return request(url, {
    method: 'GET', timeoutMs: API_LONG_TIMEOUT_MS,
    errorMessage: `ไม่สามารถดึง Orders จาก ${channel.integrationName} ได้`,
    // This endpoint relays provider JSON. Its internal order structure is not our local Orders contract.
    validate: isObject,
  });
}

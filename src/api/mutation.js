import { API_BASE_URL } from '../config/api';
import { requestBlob, requestJson } from './request';
import { objectOf, nullable, isObject, isNonEmptyString, isCount } from './validation';

export const MUTATIONS_UPDATED_EVENT = 'fulfillment:mutations-updated';
const STORAGE_KEY = 'fulfillment.pending-mutations.v1';
const active = new Set();

function ownerId() {
  try { return JSON.parse(localStorage.getItem('currentUser'))?.user_id ?? null; }
  catch { return null; }
}
function saved() {
  try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY)); return Array.isArray(value) ? value : []; }
  catch { return []; }
}
function update(change) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(change(saved())));
  window.dispatchEvent(new Event(MUTATIONS_UPDATED_EVENT));
}
export function pendingMutations() {
  return saved().filter(item => item.ownerId === ownerId() && !active.has(item.id));
}
export function acknowledgeMutation(id) { update(items => items.filter(item => item.id !== id)); }

async function mutate(request, input, options) {
  options?.signal?.throwIfAborted();
  if (pendingMutations().length) {
    throw Object.assign(new Error('กรุณาตรวจสอบผลรายการก่อนหน้าก่อนทำรายการใหม่'), { code: 'mutation_pending', status: 409 });
  }
  // getRandomValues also works when the intranet is served over plain HTTP.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const id = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const headers = new Headers(options.headers);
  headers.set('X-Operation-ID', id);
  const record = { id, ownerId: ownerId(), path: new URL(input).pathname,
    orderIds: options.json?.orderIds ?? (options.json?.orderId ? [options.json.orderId] : []), startedAt: Date.now() };
  // Persist before dispatch so a reload can recover a command whose response was lost.
  active.add(id);
  let dispatched = false;
  try {
    update(items => [...items, record]);
    dispatched = true;
    const result = await request(input, { ...options, headers });
    acknowledgeMutation(id);
    return result;
  } catch (error) {
    const uncertain = dispatched && (!error.status || error.status >= 500
      || error.code === 'mutation_already_started' || error.code === 'request_cancelled');
    if (!dispatched) {
      throw Object.assign(new Error('ไม่สามารถบันทึกข้อมูลการตรวจสอบงานได้ กรุณาตรวจพื้นที่เก็บข้อมูลของเบราว์เซอร์'),
        { code: 'mutation_not_sent', status: 400, cause: error });
    }
    if (!uncertain) acknowledgeMutation(id);
    else {
      error.operationId = id;
      error.outcomeUnknown = true;
    }
    throw error;
  } finally {
    active.delete(id);
    window.dispatchEvent(new Event(MUTATIONS_UPDATED_EVENT));
  }
}

export const requestMutationJson = (input, options) => mutate(requestJson, input, options);
export const requestMutationBlob = (input, options) => mutate(requestBlob, input, options);

export function getMutationOperation(id, signal) {
  return requestJson(`${API_BASE_URL}/api/operations/${encodeURIComponent(id)}`, { signal,
    validate: objectOf({ operationId: isNonEmptyString,
      state: value => ['Running', 'Succeeded', 'Rejected', 'Unknown'].includes(value),
      httpStatus: nullable(isCount), result: nullable(isObject) }),
    errorMessage: 'ไม่สามารถตรวจสอบผลรายการได้ กรุณาลองตรวจสอบอีกครั้ง',
  });
}

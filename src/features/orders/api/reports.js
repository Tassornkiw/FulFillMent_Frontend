import { API_ENDPOINTS } from '../../../config';
import { requestBlob } from '../../../api/request';
import { requestMutationBlob } from '../../../api/mutation';
const pickListHeaders = headers => Boolean(headers.get('X-Pick-List-Number')?.trim());

export async function printPickList(orderIds, signal) {
  try {
    const { blob: pdf, headers } = await requestMutationBlob(API_ENDPOINTS.REPORTS.PICK_LISTS, {
      method: 'POST', json: { orderIds, warehouseId: 1 }, signal,
      errorMessage: 'ไม่สามารถสร้าง Pick List ได้',
      validateHeaders: pickListHeaders,
    });
    return { pdf, pickListNo: headers.get('X-Pick-List-Number') };
  } catch (failure) {
    if (failure.details !== undefined) {
      failure.pickListNo = failure.details?.pickListNo;
      failure.reportState = failure.details?.reportState;
    }
    throw failure;
  }
}

export async function getPickListPdf(pickListNo, signal) {
  try {
    const { blob } = await requestBlob(API_ENDPOINTS.REPORTS.PICK_LIST(pickListNo), {
      signal, errorMessage: 'ไม่สามารถโหลด Pick List เดิมได้',
    });
    return blob;
  } catch (failure) {
    if (failure.status === 409 && failure.code === 'pick_list_document_not_ready') {
      return (await regeneratePickList(pickListNo, signal)).pdf;
    }
    throw failure;
  }
}

export async function regeneratePickList(pickListNo, signal) {
  try {
    const { blob: pdf, headers } = await requestBlob(`${API_ENDPOINTS.REPORTS.PICK_LIST(pickListNo)}/regenerate`, {
      method: 'POST', signal, errorMessage: 'ไม่สามารถสร้าง PDF ของ Pick List เดิมได้',
      validateHeaders: pickListHeaders,
    });
    return { pdf, pickListNo: headers.get('X-Pick-List-Number') };
  } catch (failure) {
    if (failure.details !== undefined) failure.pickListNo = failure.details?.pickListNo || pickListNo;
    throw failure;
  }
}

export async function printShippingLabels(orderIds, signal) {
  const { blob: pdf, headers } = await requestMutationBlob(API_ENDPOINTS.REPORTS.SHIPPING_LABELS, {
    method: 'POST', json: { orderIds }, signal,
    errorMessage: 'ไม่สามารถสร้าง Shipping Label ได้',
    validateHeaders: headers => /^\d+$/.test(headers.get('X-Shipping-Label-Count') || '')
      && Number(headers.get('X-Shipping-Label-Count')) === orderIds.length,
  });
  return { pdf, count: Number(headers.get('X-Shipping-Label-Count')) };
}

export async function getShippingLabelPdf(orderId, signal) {
  const { blob } = await requestBlob(API_ENDPOINTS.REPORTS.SHIPPING_LABEL(orderId), {
    signal, errorMessage: 'ไม่สามารถโหลด Shipping Label เดิมได้',
  });
  return blob;
}

export async function getShippingLabelPdfs(orderIds, signal) {
  const { blob } = await requestBlob(API_ENDPOINTS.REPORTS.SHIPPING_LABEL_REPRINT, {
    method: 'POST', json: { orderIds }, signal,
    errorMessage: 'ไม่สามารถโหลด Shipping Label เดิมได้',
  });
  return blob;
}

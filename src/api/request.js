import { fetchApi } from './client';
import { createApiError } from './error';
import { API_LONG_TIMEOUT_MS } from '../config/api';
import { invalidResponse } from './validation';

const DEFAULT_ERROR_MESSAGE = 'ไม่สามารถดำเนินการได้ กรุณาลองใหม่';

function sendRequest(input, { json, ...init }, readResponse) {
  if (json !== undefined) {
    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    init.headers = headers;
    init.body = JSON.stringify(json);
  }
  return fetchApi(input, init, readResponse);
}

/** Read JSON, retaining the nullable response contract of endpoints that allow empty bodies. */
export async function requestJson(input, {
  errorMessage = DEFAULT_ERROR_MESSAGE, allowEmpty = false, checkSucceeded = false,
  validate, invalidResponseMessage, ...init
} = {}) {
  return sendRequest(input, init, async response => {
    // These legacy endpoints treat an empty or non-JSON success body as null.
    let body;
    try { body = await response.json(); }
    catch (error) {
      if (error.name !== 'SyntaxError') throw error;
      if (!response.ok || allowEmpty) body = null;
      else throw invalidResponse(invalidResponseMessage, error);
    }
    if (!response.ok || (checkSucceeded && body?.succeeded === false)) {
      throw createApiError(response, errorMessage, body);
    }
    if (validate && !validate(body)) throw invalidResponse(invalidResponseMessage);
    return body;
  });
}

/** Read a document along with the response headers used for its number or count. */
export async function requestBlob(input, { errorMessage = DEFAULT_ERROR_MESSAGE, timeoutMs = API_LONG_TIMEOUT_MS, validateHeaders, ...init } = {}) {
  return sendRequest(input, { ...init, timeoutMs }, async response => {
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw createApiError(response, errorMessage, body);
    }
    const mime = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    if (mime !== 'application/pdf' || (validateHeaders && !validateHeaders(response.headers))) {
      throw invalidResponse('เอกสารจากระบบไม่ถูกต้อง กรุณาตรวจสอบผลรายการก่อนลองใหม่');
    }
    const blob = await response.blob();
    if (blob.size < 5 || await blob.slice(0, 5).text() !== '%PDF-') {
      throw invalidResponse('ไฟล์ PDF จากระบบไม่ถูกต้อง กรุณาตรวจสอบผลรายการก่อนลองใหม่');
    }
    return { blob, headers: response.headers };
  });
}

export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export const isString = value => typeof value === 'string';
export const isNonEmptyString = value => isString(value) && value.trim().length > 0;
export const isNumber = value => typeof value === 'number' && Number.isFinite(value);
export const isCount = value => Number.isSafeInteger(value) && value >= 0;
export const isPositiveInteger = value => Number.isSafeInteger(value) && value > 0;
export const isBoolean = value => typeof value === 'boolean';
export const isDateString = value => isString(value) && Number.isFinite(Date.parse(value));
export const optional = check => value => value === undefined || check(value);
export const nullable = check => value => value === null || check(value);
export const arrayOf = check => value => Array.isArray(value) && value.every(check);
// Extra fields are allowed so additive Backend changes do not break the client.
export const objectOf = fields => value => isObject(value)
  && Object.entries(fields).every(([key, check]) => check(value[key]));
export const textFields = keys => Object.fromEntries(keys.map(key => [key, optional(nullable(isString))]));

export function invalidResponse(message = 'รูปแบบข้อมูลจากระบบไม่ถูกต้อง กรุณาลองโหลดใหม่', cause) {
  return Object.assign(new Error(message, cause ? { cause } : undefined), {
    name: 'ApiResponseError', code: 'invalid_response',
  });
}

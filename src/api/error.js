export function createApiError(response, fallback, details) {
  const message = details?.message
    || Object.values(details?.errors || {}).flat().join(' ')
    || fallback;
  const error = new Error(message);
  error.status = response.status;
  if (details !== undefined) error.details = details;
  if (details?.code !== undefined) error.code = details.code;
  return error;
}

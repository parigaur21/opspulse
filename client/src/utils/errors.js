/** Turns any API/network error into a human-readable message. */
export function getErrorMessage(error, fallback = 'Something went wrong') {
  if (error?.response?.data?.error?.message) return error.response.data.error.message;
  if (error?.code === 'ECONNABORTED') return 'The server took too long to respond';
  if (error?.request && !error.response) return 'Cannot reach the server. Is the API running?';
  return error?.message || fallback;
}

/** Converts the API's validation details into { fieldName: message }. */
export function getFieldErrors(error) {
  const details = error?.response?.data?.error?.details || [];
  return Object.fromEntries(details.map((d) => [d.field, d.message]));
}

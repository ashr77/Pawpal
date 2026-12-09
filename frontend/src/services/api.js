// Central API service with credentials: 'include' for session cookies

export async function apiRequest(endpoint, options = {}) {
  const defaultHeaders = {
    'Content-Type': 'application/json',
  };

  const config = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
    credentials: 'include', // essential for express-session cookie sharing
  };

  const response = await fetch(endpoint, config);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    // Prefer the field-level validation messages over the generic "Validation failed".
    const detailMsg = Array.isArray(data.details) && data.details.length
      ? data.details.map((d) => d.message).join(' ')
      : '';
    const errorMsg = (data.error === 'Validation failed' && detailMsg) || data.error || detailMsg || 'Request failed';
    const error = new Error(errorMsg);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

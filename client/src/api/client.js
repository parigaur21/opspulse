import axios from 'axios';

const TOKEN_KEY = 'opspulse_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

export const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 10000,
});

// Attach the JWT to every request.
http.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// If the session expires, clear it and tell the app (AuthContext listens).
http.interceptors.response.use(
  (res) => res,
  (error) => {
    const isAuthCall = error.config?.url?.startsWith('/auth/');
    if (error.response?.status === 401 && !isAuthCall) {
      tokenStore.clear();
      window.dispatchEvent(new Event('auth:expired'));
    }
    return Promise.reject(error);
  }
);

// Small typed-ish wrappers so components never build URLs by hand.
export const authApi = {
  login: (data) => http.post('/auth/login', data).then((r) => r.data),
  register: (data) => http.post('/auth/register', data).then((r) => r.data),
  me: () => http.get('/auth/me').then((r) => r.data.user),
};

export const servicesApi = {
  list: () => http.get('/services').then((r) => r.data.services),
  create: (data) => http.post('/services', data).then((r) => r.data.service),
  update: (id, data) => http.patch(`/services/${id}`, data).then((r) => r.data.service),
  remove: (id) => http.delete(`/services/${id}`),
};

export const incidentsApi = {
  list: (params) => http.get('/incidents', { params }).then((r) => r.data),
  get: (id) => http.get(`/incidents/${id}`).then((r) => r.data.incident),
  create: (data) => http.post('/incidents', data).then((r) => r.data.incident),
  update: (id, data) => http.patch(`/incidents/${id}`, data).then((r) => r.data.incident),
  changeStatus: (id, data) => http.patch(`/incidents/${id}/status`, data).then((r) => r.data.incident),
  comment: (id, message) => http.post(`/incidents/${id}/comments`, { message }).then((r) => r.data.incident),
  remove: (id) => http.delete(`/incidents/${id}`),
  /** Downloads the filtered list as CSV. Uses axios (not a plain link) so the login token is sent. */
  exportCsv: (params) => http.get('/incidents/export', { params, responseType: 'blob' }).then((r) => r.data),
};

export const statsApi = {
  get: () => http.get('/stats').then((r) => r.data),
};

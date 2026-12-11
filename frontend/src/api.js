import axios from 'axios';
const configuredApiUrl = import.meta.env.VITE_API_URL?.trim();
const defaultApiUrl = import.meta.env.DEV
  ? 'http://localhost:5000/api'
  : 'https://talentbridgeai.onrender.com/api';
export const apiBaseUrl = (configuredApiUrl || defaultApiUrl).replace(/\/$/, '');
export const apiOrigin = new URL(apiBaseUrl, window.location.origin).origin;
const api = axios.create({ baseURL: apiBaseUrl });
api.interceptors.request.use(config => {
  const token = localStorage.getItem('tb_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) {
      localStorage.removeItem('tb_token');
    }
    return Promise.reject(error);
  }
);
export default api;

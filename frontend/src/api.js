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

export async function downloadResume({ candidateId, applicationId } = {}) {
  const endpoint = candidateId
    ? `/profile/resume-file/${encodeURIComponent(candidateId)}`
    : '/profile/resume-file';
  const query = applicationId ? `?applicationId=${encodeURIComponent(applicationId)}` : '';
  const response = await api.get(`${endpoint}${query}`, { responseType: 'blob' });
  const disposition = response.headers['content-disposition'] || '';
  const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || 'resume';
  const objectUrl = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export default api;

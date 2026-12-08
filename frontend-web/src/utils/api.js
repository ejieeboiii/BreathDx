import axios from 'axios';
import { PROVIDER_TOKEN_KEY } from './providerSession';

/** In dev, Vite proxies /readings and /auth to the backend (see vite.config.js). */
const API_BASE = import.meta.env.VITE_API_BASE_URL
  || '';

const API = axios.create({
  baseURL: API_BASE,
});

export const API_BASE_URL = API_BASE || window.location.origin;

const getWebSocketBase = () => {
  if (!API_BASE || import.meta.env.DEV) {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}`;
  }
  if (API_BASE.startsWith('https://')) return API_BASE.replace('https://', 'wss://');
  if (API_BASE.startsWith('http://')) return API_BASE.replace('http://', 'ws://');
  return `ws://${API_BASE}`;
};

API.interceptors.request.use((config) => {
  const token = localStorage.getItem(PROVIDER_TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Healthcare Provider auth
export const registerProvider = (data) => API.post('/auth/medical/register', data);
export const loginProvider = (data) => API.post('/auth/medical/login', data);
export const getProviderMe = () => API.get('/auth/medical/me');
export const logoutSession = () => API.post('/auth/logout');

// Account email flows (public)
export const verifyEmail = (token) => API.post('/auth/verify-email', { token });
export const resendVerification = (email) => API.post('/auth/resend-verification', { email });
export const forgotPassword = (email, role = 'medical') => API.post('/auth/forgot-password', { email, role });
export const resetPassword = (token, newPassword) => API.post('/auth/reset-password', { token, new_password: newPassword });
export const changePassword = (currentPassword, newPassword) =>
  API.post('/auth/change-password', { current_password: currentPassword, new_password: newPassword });

// Patient auth
export const loginPatient = (data) => API.post('/auth/patient/login', data);
export const getPatientMe = () => API.get('/auth/patient/me');

// Patients (provider)
export const getPatients = () => API.get('/patients/');
export const addPatient = (data) => API.post('/patients/', data);
export const deletePatient = (id) => API.delete(`/patients/${id}`);
export const getPatient = (id) => API.get(`/patients/${id}`);
export const resetPatientPassword = (id, data = {}) => API.post(`/patients/${id}/reset-password`, data);

// Readings (provider)
export const getAllReadings = () => API.get('/readings/all');
export const getPatientReadings = (id) => API.get(`/readings/patient/${id}`);
export const getLatestReading = (id) => API.get(`/readings/patient/${id}/latest`);
export const sendSensorData = (data) => API.post('/readings/sensor', data);
export const checkListenerApi = () => API.get('/readings/listener/ping');
export const startListener = (patientId) =>
  API.post('/readings/listener/start', { patient_id: patientId });
export const stopListener = () => API.post('/readings/listener/stop');
export const deleteReading = (id) => API.delete(`/readings/${id}`);

// Activity logs (provider, read-only)
export const getActivityLogs = (params) => API.get('/activity-logs/', { params });
export const getActivityLogFilters = () => API.get('/activity-logs/filters');

// Notifications (both roles)
export const getNotifications = (params) => API.get('/notifications/', { params });
export const markNotificationRead = (id) => API.post(`/notifications/${id}/read`);
export const markNotificationUnread = (id) => API.post(`/notifications/${id}/unread`);
export const markAllNotificationsRead = () => API.post('/notifications/read-all');
// The token is sent as the first message (see NotificationProvider), never in the URL.
export const getNotificationsWebSocketUrl = () => `${getWebSocketBase()}/notifications/ws`;

// Readings (patient)
export const getMyReadings = () => API.get('/readings/my');
export const getMyLatestReading = () => API.get('/readings/my/latest');
export const getMyScan = () => API.get('/readings/my/scan');
export const startMyScan = () => API.post('/readings/my/scan/start');
export const stopMyScan = () => API.post('/readings/my/scan/stop');

export const getReadingsWebSocketUrl = ({ token, patientId }) => {
  const params = new URLSearchParams();
  params.set('token', token || '');
  if (patientId != null && patientId !== '') {
    params.set('patient_id', String(patientId));
  }
  return `${getWebSocketBase()}/readings/ws/medical?${params.toString()}`;
};

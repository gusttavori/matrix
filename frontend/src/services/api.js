import axios from 'axios';

const rawBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001';
const normalizedBaseUrl = rawBaseUrl.replace(/\/+$/, '');

const api = axios.create({
  baseURL: normalizedBaseUrl,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
});

const PUBLIC_AUTH_ENDPOINTS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/forgot-password',
  '/api/auth/reset-password'
];

// Interceptor de requisição: injeta token e ajusta Content-Type para FormData
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor de resposta: trata expiração de sessão (401) e troca obrigatória de senha (403)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const errorCode = error.response?.data?.code;
    const requestUrl = error.config?.url || '';

    const isPublicAuthRequest = PUBLIC_AUTH_ENDPOINTS.some((endpoint) =>
      requestUrl.includes(endpoint)
    );

    if (status === 401 && !isPublicAuthRequest) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      delete api.defaults.headers.common['Authorization'];

      window.dispatchEvent(new Event('auth:unauthorized'));

      if (window.location.pathname !== '/login') {
        window.location.replace('/login');
      }
    }

    if (status === 403 && errorCode === 'FORCE_PASSWORD_CHANGE') {
      try {
        const savedUser = localStorage.getItem('user');
        if (savedUser) {
          const parsed = JSON.parse(savedUser);
          localStorage.setItem(
            'user',
            JSON.stringify({ ...parsed, forcePasswordChange: true })
          );
        }
      } catch {
        // Ignora erro de parse do storage
      }

      window.dispatchEvent(new Event('auth:force-password-change'));

      if (window.location.pathname !== '/primeiro-acesso') {
        window.location.replace('/primeiro-acesso');
      }
    }

    return Promise.reject(error);
  }
);

export default api;
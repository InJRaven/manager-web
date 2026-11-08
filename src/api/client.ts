import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { ApiError, toApiError } from '@/lib/api-error';

export type { ApiError };

function getCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp('(^|;\\s*)(' + name + ')=([^;]*)'));
  return match ? decodeURIComponent(match[3]) : null;
}

export const apiClient = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach CSRF token for mutating requests
apiClient.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const method = config.method?.toUpperCase();
  if (method && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const csrfToken = getCookie('vhps_admin_csrf') || getCookie('csrf_token');
    if (csrfToken) {
      config.headers.set('X-CSRF-Token', csrfToken);
    }
  }
  return config;
});

// Response interceptor: normalize error format & handle 401
apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    let normalizedError: ApiError = {
      status: error.response?.status,
      code: 'UNKNOWN_ERROR',
      message: 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.',
    };

    if (error.response?.data) {
      normalizedError = toApiError(
        error.response.data,
        error.response.status,
        error.message || normalizedError.message,
      );
    } else if (error.request) {
      normalizedError = {
        code: 'NETWORK_ERROR',
        message: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra mạng.',
      };
    }

    // 401 Unauthorized handling
    if (error.response?.status === 401) {
      const isAuthRoute = window.location.pathname.startsWith('/auth');
      const isMeEndpoint = error.config?.url?.includes('/auth/me');
      if (!isAuthRoute && !isMeEndpoint) {
        window.location.href = '/auth/signin';
      }
    }

    return Promise.reject(normalizedError);
  },
);

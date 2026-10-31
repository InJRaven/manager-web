import { apiClient } from '@/api/client';
import { User } from '@/schemas/auth.schemas';

export interface LoginParams {
  username: string;
  password: string;
  totp_code?: string;
}

// Mirrors BE `LoginResponse` (POST /api/auth/login). The session itself is an
// HttpOnly cookie; fetch the full user with getMe() after a successful login.
export interface LoginResult {
  user_id: number;
  username: string;
  role: string;
  requires_2fa: boolean;
  csrf_token?: string | null;
  message?: string | null;
}

export const adminAuthApi = {
  login: async (params: LoginParams): Promise<LoginResult> => {
    const res = await apiClient.post('/auth/login', params);
    return res.data;
  },

  logout: async (): Promise<void> => {
    await apiClient.post('/auth/logout');
  },

  getMe: async (): Promise<User> => {
    const res = await apiClient.get('/auth/me');
    return res.data;
  },

  changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
    await apiClient.post('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword,
    });
  },

  setup2fa: async () => {
    const res = await apiClient.post('/auth/2fa/setup');
    return res.data;
  },

  verify2fa: async (secret: string, code: string) => {
    const res = await apiClient.post('/auth/2fa/verify', { code }, { params: { secret } });
    return res.data;
  },

  disable2fa: async () => {
    const res = await apiClient.post('/auth/2fa/disable');
    return res.data;
  },

  createTelegramLinkCode: async () => {
    const res = await apiClient.post('/auth/telegram-link');
    return res.data;
  },
};


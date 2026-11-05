import { apiClient } from '@/api/client';
import {
  Me,
  MeSchema,
  TelegramLinkCode,
  TelegramLinkCodeSchema,
} from '@/schemas/auth.schemas';

export interface LoginParams {
  username: string;
  password: string;
  totp_code?: string;
  // Keep the session 30 days (sliding) instead of 12 hours.
  remember?: boolean;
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

  getMe: async (): Promise<Me> => {
    const res = await apiClient.get('/auth/me');
    return MeSchema.parse(res.data);
  },

  changePassword: async (currentPassword: string, newPassword: string): Promise<void> => {
    await apiClient.post('/auth/change-password', {
      old_password: currentPassword,
      new_password: newPassword,
    });
  },

  // BE TwoFactorSetupResponse: the secret is stored server-side on setup.
  setup2fa: async (): Promise<{ secret: string; otpauth_uri: string }> => {
    const res = await apiClient.post('/auth/2fa/setup');
    return res.data;
  },

  // BE TwoFactorVerifyRequest is `{ code }` only.
  verify2fa: async (code: string) => {
    const res = await apiClient.post('/auth/2fa/verify', { code });
    return res.data;
  },

  createTelegramLinkCode: async (): Promise<TelegramLinkCode> => {
    const res = await apiClient.post('/telegram/link-code');
    return TelegramLinkCodeSchema.parse(res.data);
  },
};


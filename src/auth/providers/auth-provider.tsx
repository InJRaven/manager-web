import {
  PropsWithChildren,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AuthContext } from '@/auth/context/auth-context';
import {
  AuthModel,
  LoginResponse,
  LoginResult,
  SessionItem,
  UserModel,
  UserProfile,
} from '@/auth/lib/models';
import { adminAuthApi } from '@/auth/adapters/admin-backend';
import { queryClient } from '@/providers/query-client';

export function AuthProvider({ children }: PropsWithChildren) {
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<UserModel | undefined>(undefined);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const initStarted = useRef(false);

  // In-memory credential stash for 2FA challenge transition
  const pendingCredentials = useRef<{ identifier: string; password: string } | null>(null);

  const isAdmin = roles.includes('owner') || user?.role === 'owner' || user?.is_admin === true;

  const mapUserToModel = (u: any): UserModel => {
    const role = u.role || 'viewer';
    const roleList = [role];
    const permList =
      role === 'owner'
        ? ['*']
        : role === 'operator'
        ? ['mutate', 'reveal_email', 'trigger_sweep', 'cancel_invite']
        : ['view'];

    return {
      id: u.id,
      username: u.username,
      role: u.role,
      fullName: u.username,
      fullname: u.username,
      email: `${u.username}@vhps.local`,
      is_active: u.is_active,
      totp_enabled: u.has_totp || u.totp_enabled,
      has_totp: u.has_totp || u.totp_enabled,
      telegram_user_id: u.telegram_user_id,
      created_at: u.created_at,
      last_login_at: u.last_login_at,
      roles: roleList,
      permissions: permList,
      is_admin: role === 'owner',
    };
  };

  const syncSession = useCallback(async () => {
    try {
      const me = await adminAuthApi.getMe();
      const userModel = mapUserToModel(me);
      setUser(userModel);
      setRoles(userModel.roles as string[]);
      setPermissions(userModel.permissions || []);
      setIsAuthenticated(true);
    } catch {
      setUser(undefined);
      setRoles([]);
      setPermissions([]);
      setIsAuthenticated(false);
    }
  }, []);

  const verify = useCallback(async () => {
    try {
      await syncSession();
    } finally {
      setLoading(false);
    }
  }, [syncSession]);

  useEffect(() => {
    if (!initStarted.current) {
      initStarted.current = true;
      void verify();
    }
  }, [verify]);

  const login = async (
    identifier: string,
    password: string,
    _audience?: 'web' | 'extension',
  ): Promise<LoginResult> => {
    try {
      setLoading(true);
      const res = await adminAuthApi.login({
        username: identifier.trim(),
        password,
      });

      if (res.totp_required) {
        pendingCredentials.current = { identifier: identifier.trim(), password };
        return {
          twoFactorRequired: true,
          challengeToken: identifier.trim(),
          expiresInSeconds: 300,
        };
      }

      if (res.user) {
        pendingCredentials.current = null;
        queryClient.clear();
        const userModel = mapUserToModel(res.user);
        setUser(userModel);
        setRoles(userModel.roles as string[]);
        setPermissions(userModel.permissions || []);
        setIsAuthenticated(true);

        return {
          accessToken: 'session_cookie',
          expiresIn: 86400,
          user: {
            id: userModel.id || 0,
            username: userModel.username,
            fullName: userModel.username,
            email: userModel.email || '',
          },
          roles: userModel.roles as string[],
          permissions: userModel.permissions || [],
        };
      }

      throw new Error(res.message || 'Đăng nhập không thành công');
    } finally {
      setLoading(false);
    }
  };

  const login2fa = async (
    _challengeToken: string,
    code: string,
  ): Promise<LoginResponse> => {
    try {
      setLoading(true);
      const creds = pendingCredentials.current;
      if (!creds) {
        throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng thử lại.');
      }

      const res = await adminAuthApi.login({
        username: creds.identifier,
        password: creds.password,
        totp_code: code,
      });

      if (!res.user) {
        throw new Error(res.message || 'Mã xác thực không hợp lệ');
      }

      pendingCredentials.current = null;
      queryClient.clear();
      const userModel = mapUserToModel(res.user);
      setUser(userModel);
      setRoles(userModel.roles as string[]);
      setPermissions(userModel.permissions || []);
      setIsAuthenticated(true);

      return {
        accessToken: 'session_cookie',
        expiresIn: 86400,
        user: {
          id: userModel.id || 0,
          username: userModel.username,
          fullName: userModel.username,
          email: userModel.email || '',
        },
        roles: userModel.roles as string[],
        permissions: userModel.permissions || [],
      };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await adminAuthApi.logout();
    } finally {
      queryClient.clear();
      setIsAuthenticated(false);
      setUser(undefined);
      setProfile(null);
      setRoles([]);
      setPermissions([]);
    }
  };

  const logoutAll = async (): Promise<number> => {
    await logout();
    return 1;
  };

  const changePassword = async (
    currentPassword: string,
    newPassword: string,
  ) => {
    await adminAuthApi.changePassword(currentPassword, newPassword);
  };

  const refreshSession = async () => {
    await syncSession();
  };

  const refreshProfile = async (): Promise<UserProfile | null> => {
    return null;
  };

  const can = (permission: string) => {
    if (permissions.includes('*')) return true;
    return permissions.includes(permission);
  };

  const hasRole = (role: string) => {
    return roles.includes(role);
  };

  const hasAnyPermission = (requiredPermissions: string[]) => {
    if (permissions.includes('*')) return true;
    return requiredPermissions.some((perm) => permissions.includes(perm));
  };

  const hasAllPermissions = (requiredPermissions: string[]) => {
    if (permissions.includes('*')) return true;
    return requiredPermissions.every((perm) => permissions.includes(perm));
  };

  const getSessions = async (): Promise<SessionItem[]> => {
    return [];
  };

  return (
    <AuthContext.Provider
      value={{
        loading,
        setLoading,
        isAuthenticated,
        user,
        setUser,
        profile,
        roles,
        permissions,
        isAdmin,
        login,
        login2fa,
        logout,
        logoutAll,
        changePassword,
        refreshSession,
        refreshProfile,
        verify,
        can,
        hasRole,
        hasAnyPermission,
        hasAllPermissions,
        getSessions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

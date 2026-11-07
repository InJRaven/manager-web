import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiClient } from '@/api/client';
import { queryKeys } from './keys';
import { CanvaRole, CreateTeamValues, Pool, UserRole } from '@/schemas/canva.schemas';
import { TelegramLinkCode, TelegramLinkCodeSchema } from '@/schemas/auth.schemas';

export function useImportSessionCookieMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      label,
      owner_email,
      pool,
      cookie_text,
    }: {
      label?: string;
      owner_email?: string;
      pool: Pool;
      cookie_text: string;
    }) => {
      // BE field is `raw_cookie`; label/owner_email are optional (service
      // derives the label and detects the team Brand ID from the cookie).
      const formData = new FormData();
      if (label) formData.append('label', label);
      if (owner_email) formData.append('owner_email', owner_email);
      formData.append('pool', pool);
      formData.append('raw_cookie', cookie_text);

      const res = await apiClient.post('/canva/sessions/import-form', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return res.data;
    },
    onSuccess: () => {
      toast.success('Nhập tài khoản Canva thành công!');
      queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.health.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Import thất bại: ${err.message || 'Lỗi không xác định'}`);
    },
  });
}

export function usePauseAllTeamsForSessionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (accountId: string | number) => {
      const res = await apiClient.post(`/canva/sessions/${accountId}/pause-all-teams`);
      return res.data;
    },
    onSuccess: () => {
      toast.success('Đã tạm dừng toàn bộ teams của tài khoản này');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
    },
    onError: (err: any) => {
      toast.error(`Thao tác thất bại: ${err.message}`);
    },
  });
}

export function useCreateManualTeamMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    // BE TeamCreateRequest: account_id, external_team_id, team_name, pool,
    // capacity_detected, sheet_enabled.
    mutationFn: async (payload: CreateTeamValues) => {
      const res = await apiClient.post('/canva/teams', payload);
      return res.data;
    },
    onSuccess: () => {
      toast.success('Tạo team thủ công thành công!');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Tạo team thất bại: ${err.message}`);
    },
  });
}

export function useScanTeamMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (teamId: string | number) => {
      const res = await apiClient.post(`/canva/teams/${teamId}/scan`);
      return res.data;
    },
    onSuccess: (_, teamId) => {
      toast.success(`Đã quét cập nhật team #${teamId}!`);
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.roster(teamId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Quét team thất bại: ${err.message}`);
    },
  });
}

export function useScanAllTeamsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/canva/teams/scan-all');
      return res.data;
    },
    onSuccess: () => {
      toast.success('Đã gửi yêu cầu quét toàn bộ teams!');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Quét tất cả teams thất bại: ${err.message}`);
    },
  });
}

export function useSetTeamOpsPauseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      teamId,
      paused,
      reason,
    }: {
      teamId: string | number;
      paused: boolean;
      reason?: string;
    }) => {
      const res = await apiClient.post(`/canva/teams/${teamId}/ops-pause`, {
        ops_paused: paused,
        reason,
      });
      return res.data;
    },
    onSuccess: (_, { paused }) => {
      toast.success(paused ? 'Đã tạm dừng nhận đơn cho team' : 'Đã mở bán lại cho team');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Lỗi cập nhật trạng thái team: ${err.message}`);
    },
  });
}

export function useInviteToTeamMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      teamId,
      email,
      role = 'B',
      subscriptionDays = 30,
      orderCode,
    }: {
      teamId: string | number;
      email: string;
      role?: CanvaRole;
      // 0 = unlimited (sent explicitly so the service default doesn't apply).
      subscriptionDays?: number;
      orderCode?: string;
    }) => {
      const res = await apiClient.post(`/canva/teams/${teamId}/invite`, {
        email,
        role,
        order_code: orderCode || undefined,
        subscription_days: subscriptionDays,
      });
      return res.data;
    },
    onSuccess: (_, { teamId }) => {
      toast.success('Đã gửi lời mời tham gia team!');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.roster(teamId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
    },
    onError: (err: any) => {
      toast.error(`Mời thành viên thất bại: ${err.message}`);
    },
  });
}

export function useDeletePendingInviteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      teamId,
      email,
    }: {
      teamId: string | number;
      email: string;
    }) => {
      const res = await apiClient.post(`/canva/teams/${teamId}/pending/delete`, { email });
      return res.data;
    },
    onSuccess: (_, { teamId }) => {
      toast.success('Đã thu hồi lời mời đang chờ!');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.roster(teamId) });
    },
    onError: (err: any) => {
      toast.error(`Xoá lời mời thất bại: ${err.message}`);
    },
  });
}

// Deletes selected rows (ids) or the whole membership history (all).
export function useDeleteHistoryMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { ids?: number[]; all?: boolean }) => {
      const res = await apiClient.post('/canva/history/delete', payload);
      return res.data as { deleted: number };
    },
    onSuccess: (data) => {
      toast.success(`Đã xoá ${data.deleted} dòng lịch sử`);
      queryClient.invalidateQueries({ queryKey: queryKeys.history.all });
    },
    onError: (err: any) => {
      toast.error(`Xoá lịch sử thất bại: ${err.message}`);
    },
  });
}

// Assign a team to a shop = move it to that shop's pool (main admin only).
export function useSetTeamPoolMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ teamId, pool }: { teamId: number; pool: Pool }) => {
      const res = await apiClient.post(`/canva/teams/${teamId}/pool`, { pool });
      return res.data;
    },
    onSuccess: () => {
      toast.success('Đã chuyển team sang shop mới');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.history.all });
    },
    onError: (err: any) => {
      toast.error(`Chuyển shop thất bại: ${err.message}`);
    },
  });
}

export function useRemoveTeamMemberMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      teamId,
      email,
      userId,
      reason,
    }: {
      teamId: string | number;
      email?: string;
      userId?: string;
      reason?: string;
    }) => {
      const res = await apiClient.post(`/canva/teams/${teamId}/members/remove`, {
        email,
        user_id: userId,
        reason: reason?.trim() || undefined,
      });
      return res.data;
    },
    onSuccess: (_, { teamId }) => {
      toast.success('Đã xoá thành viên khỏi team!');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.roster(teamId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.history.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.members.expiringAll });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Xoá thành viên thất bại: ${err.message}`);
    },
  });
}

export type MemberExpirationChange =
  | { mode: 'from_joined'; days: number }
  | { mode: 'extend'; days: number }
  | { mode: 'date'; expiresAt: string }
  | { mode: 'unlimited' };

export function useUpdateMemberCustomerMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    // Local label only; empty clears it.
    mutationFn: async ({
      teamId,
      email,
      customerName,
    }: {
      teamId: string | number;
      email: string;
      customerName: string;
    }) => {
      const res = await apiClient.post(`/canva/teams/${teamId}/members/customer`, {
        email,
        customer_name: customerName.trim() || null,
      });
      return res.data;
    },
    onSuccess: (_, { teamId }) => {
      toast.success('Đã lưu tên khách hàng');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.roster(teamId) });
    },
    onError: (err: any) => {
      toast.error(`Lưu tên khách hàng thất bại: ${err.message}`);
    },
  });
}

export function useUpdateMemberJoinedAtMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    // date = 'YYYY-MM-DD' as picked by the admin, taken as midnight Vietnam time.
    mutationFn: async ({
      teamId,
      email,
      date,
    }: {
      teamId: string | number;
      email: string;
      date: string;
    }) => {
      const res = await apiClient.post(`/canva/teams/${teamId}/members/joined-at`, {
        email,
        joined_at: `${date}T00:00:00+07:00`,
      });
      return res.data;
    },
    onSuccess: (_, { teamId }) => {
      toast.success('Đã lưu ngày tham gia');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.roster(teamId) });
    },
    onError: (err: any) => {
      toast.error(`Lưu ngày tham gia thất bại: ${err.message}`);
    },
  });
}

export function useUpdateMemberExpirationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    // BE MemberExpirationUpdateRequest: exactly one of subscription_days (from
    // joined_at when from_joined_at), extend_days, expires_at, unlimited.
    mutationFn: async ({
      teamId,
      email,
      change,
    }: {
      teamId: string | number;
      email: string;
      change: MemberExpirationChange;
      silent?: boolean;
    }) => {
      const body =
        change.mode === 'from_joined'
          ? { subscription_days: change.days, from_joined_at: true }
          : change.mode === 'extend'
            ? { extend_days: change.days }
            : change.mode === 'date'
              ? { expires_at: change.expiresAt }
              : { unlimited: true };
      const res = await apiClient.post(`/canva/teams/${teamId}/members/expiration`, {
        email,
        ...body,
      });
      return res.data;
    },
    onSuccess: (_, { teamId, silent }) => {
      if (!silent) toast.success('Đã cập nhật thời hạn thành công!');
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.roster(teamId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.members.expiringAll });
    },
    onError: (err: any) => {
      toast.error(`Cập nhật thời hạn thất bại: ${err.message}`);
    },
  });
}

export function useExtendMemberExpirationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      teamId,
      email,
      days,
    }: {
      teamId: string | number;
      email: string;
      days: number;
    }) => {
      // BE adds `extend_days` to the current expiry (or from now if none/expired).
      const res = await apiClient.post(`/canva/teams/${teamId}/members/expiration`, {
        email,
        extend_days: days,
      });
      return res.data;
    },
    onSuccess: (_, { teamId, email, days }) => {
      toast.success(`Đã gia hạn +${days} ngày cho ${email}!`);
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.roster(teamId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.members.expiringAll });
    },
    onError: (err: any) => {
      toast.error(`Gia hạn thất bại: ${err.message}`);
    },
  });
}

export function useTriggerExpireSweepMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/canva/members/expire-sweep');
      return res.data;
    },
    onSuccess: (data: any) => {
      toast.success(`Đã chạy quét dọn hết hạn: Đã xử lý ${data?.kicked_count ?? 0} thành viên`);
      queryClient.invalidateQueries({ queryKey: queryKeys.members.expiringAll });
      queryClient.invalidateQueries({ queryKey: queryKeys.teams.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Quét dọn thất bại: ${err.message}`);
    },
  });
}

export function useCreateInviteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    // BE InviteCreateRequest. `attempt` is the email-submit idempotency key
    // (required, >= 1). `subscription_days`: 0 = unlimited, omitted = service
    // default (CANVA_DEFAULT_SUBSCRIPTION_DAYS).
    mutationFn: async ({
      subscription_days,
      ...payload
    }: {
      order_code: string;
      email: string;
      attempt: number;
      pool: Pool;
      user_ref?: string;
      // Canva role for the invite: 'B' = Member, 'C' = Designer.
      role?: CanvaRole;
      subscription_days?: number;
      run_immediately?: boolean;
    }) => {
      const res = await apiClient.post('/canva/invites', {
        ...payload,
        subscription_days,
      });
      return res.data;
    },
    onSuccess: (_, { order_code }) => {
      toast.success(`Tạo đơn ${order_code} thành công!`);
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Tạo đơn thất bại: ${err.message}`);
    },
  });
}

export function useReinviteOrderMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    // BE ReinviteRequest: { email, attempt } where attempt = previous attempt + 1
    // (the service re-invites from the expired attempt `attempt - 1`).
    mutationFn: async ({
      orderCode,
      email,
      attempt,
      subscriptionDays,
    }: {
      orderCode: string;
      email: string;
      attempt: number;
      subscriptionDays?: number;
    }) => {
      const res = await apiClient.post(`/canva/invites/${orderCode}/reinvite`, {
        email,
        attempt,
        subscription_days: subscriptionDays && subscriptionDays > 0 ? subscriptionDays : undefined,
      });
      return res.data;
    },
    onSuccess: (_, { orderCode }) => {
      toast.success(`Đã gửi lại lời mời cho đơn ${orderCode}!`);
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.detail(orderCode) });
    },
    onError: (err: any) => {
      toast.error(`Mời lại thất bại: ${err.message}`);
    },
  });
}

export function useExtendInviteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ orderCode, days }: { orderCode: string; days: number }) => {
      const res = await apiClient.post(`/canva/invites/${orderCode}/extend`, { extend_days: days });
      return res.data;
    },
    onSuccess: (_, { orderCode }) => {
      toast.success(`Gia hạn đơn ${orderCode} thành công!`);
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.detail(orderCode) });
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.all });
    },
    onError: (err: any) => {
      toast.error(`Gia hạn thất bại: ${err.message}`);
    },
  });
}

export function useCancelInviteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    // BE CancelRequest: { pool } (body is required).
    mutationFn: async ({ orderCode, pool }: { orderCode: string; pool: string }) => {
      const res = await apiClient.post(`/canva/invites/${orderCode}/cancel`, { pool });
      return res.data;
    },
    onSuccess: (_, { orderCode }) => {
      // Service only flags cancel_requested; the worker releases the seat on
      // its next tick, so the status changes shortly after, not instantly.
      toast.success(`Đã gửi yêu cầu huỷ đơn ${orderCode}, hệ thống sẽ cập nhật trong giây lát`);
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.all });
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.detail(orderCode) });
      queryClient.invalidateQueries({ queryKey: queryKeys.stock.all });
    },
    onError: (err: any) => {
      toast.error(`Huỷ đơn thất bại: ${err.message}`);
    },
  });
}

export function useResolveInviteMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      orderCode,
      resolution,
      note,
    }: {
      orderCode: string;
      resolution: 'joined' | 'not_joined_expired';
      note?: string;
    }) => {
      const res = await apiClient.post(`/canva/invites/${orderCode}/resolve`, {
        resolution,
        note,
      });
      return res.data;
    },
    onSuccess: (_, { orderCode }) => {
      toast.success(`Đã xử lý ca kẹt cho đơn ${orderCode}!`);
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.detail(orderCode) });
      queryClient.invalidateQueries({ queryKey: queryKeys.invites.all });
    },
    onError: (err: any) => {
      toast.error(`Resolve thất bại: ${err.message}`);
    },
  });
}

export function useCreateUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      username: string;
      password: string;
      role: UserRole;
      shop_id?: number | null;
    }) => {
      const res = await apiClient.post('/users', payload);
      return res.data;
    },
    onSuccess: () => {
      toast.success('Tạo tài khoản quản trị thành công!');
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (err: any) => {
      toast.error(`Tạo user thất bại: ${err.message}`);
    },
  });
}

export function useUpdateUserMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      data,
    }: {
      userId: number;
      data: { role?: UserRole; shop_id?: number | null; is_active?: boolean };
    }) => {
      const res = await apiClient.patch(`/users/${userId}`, data);
      return res.data;
    },
    onSuccess: () => {
      toast.success('Cập nhật tài khoản thành công!');
      queryClient.invalidateQueries({ queryKey: queryKeys.users.all });
    },
    onError: (err: any) => {
      toast.error(`Cập nhật thất bại: ${err.message}`);
    },
  });
}

export function useGenerateTelegramLinkCodeMutation() {
  return useMutation({
    mutationFn: async (): Promise<TelegramLinkCode> => {
      const res = await apiClient.post('/telegram/link-code');
      return TelegramLinkCodeSchema.parse(res.data);
    },
    onError: (err: any) => {
      toast.error(`Tạo mã liên kết thất bại: ${err.message}`);
    },
  });
}

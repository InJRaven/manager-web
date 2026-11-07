import { keepPreviousData, queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { queryKeys } from './keys';
import {
  Health,
  HealthSchema,
  Pool,
  PoolOption,
  PoolOptionsResponseSchema,
  Stock,
  StockSchema,
  CanvaSession,
  SessionsResponseSchema,
  CanvaTeam,
  TeamsResponseSchema,
  TeamRosterResponse,
  TeamRosterResponseSchema,
  InviteItem,
  InvitesResponseSchema,
  InviteDetail,
  InviteDetailSchema,
  CanvaEventListResponse,
  CanvaEventListResponseSchema,
  ExpiringMember,
  ExpiringMembersResponseSchema,
  HistoryResponse,
  HistoryResponseSchema,
} from '@/schemas/canva.schemas';
import { z } from 'zod';
import {
  Role,
  RoleSchema,
  Shop,
  ShopSchema,
  User,
  UserListResponseSchema,
  AuditListResponse,
  AuditListResponseSchema,
} from '@/schemas/auth.schemas';

// ==================== Pools ====================
// Pools this user may use: one per shop, labelled by shop name.
export function usePoolsQuery() {
  return useQuery({
    queryKey: queryKeys.pools.all,
    queryFn: async (): Promise<PoolOption[]> => {
      const res = await apiClient.get('/canva/pools');
      return PoolOptionsResponseSchema.parse(res.data).pools;
    },
    staleTime: 5 * 60 * 1000,
  });
}

// ==================== Health & Stock ====================
// Both endpoints are per-pool; call once per pool (see usePoolsQuery).
export function useHealthQuery(pool: Pool | undefined) {
  return useQuery({
    enabled: Boolean(pool),
    queryKey: queryKeys.health.status(pool ?? ''),
    queryFn: async (): Promise<Health> => {
      const res = await apiClient.get('/canva/health', { params: { pool } });
      return HealthSchema.parse(res.data);
    },
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000, // Background auto-refresh 30s
  });
}

function stockQueryOptions(pool: Pool) {
  return queryOptions({
    queryKey: queryKeys.stock.current(pool),
    queryFn: async (): Promise<Stock> => {
      const res = await apiClient.get('/canva/stock', { params: { pool } });
      return StockSchema.parse(res.data);
    },
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
  });
}

export function useStockQuery(pool: Pool) {
  return useQuery(stockQueryOptions(pool));
}

// One stock query per pool, in the given order.
export function useStockByPoolQueries(pools: Pool[]) {
  return useQueries({
    queries: pools.map((pool) => stockQueryOptions(pool)),
  });
}

// ==================== Sessions ====================
export function useSessionsQuery() {
  return useQuery({
    queryKey: queryKeys.sessions.list(),
    queryFn: async (): Promise<CanvaSession[]> => {
      const res = await apiClient.get('/canva/sessions');
      return SessionsResponseSchema.parse(res.data).sessions;
    },
    staleTime: 30 * 1000,
  });
}

// ==================== Teams ====================
export function useTeamsQuery(filters?: { pool?: string; includeInactive?: boolean }) {
  const pool = filters?.pool;
  const includeInactive = filters?.includeInactive ?? true;

  return useQuery({
    queryKey: queryKeys.teams.list(filters),
    queryFn: async (): Promise<CanvaTeam[]> => {
      const res = await apiClient.get('/canva/teams', {
        params: {
          pool,
          include_inactive: includeInactive,
        },
      });
      return TeamsResponseSchema.parse(res.data).teams;
    },
    staleTime: 30 * 1000,
  });
}

export function useTeamRosterQuery(teamId: string | number) {
  return useQuery({
    queryKey: queryKeys.teams.roster(teamId),
    queryFn: async (): Promise<TeamRosterResponse> => {
      const res = await apiClient.get(`/canva/teams/${teamId}/roster`);
      return TeamRosterResponseSchema.parse(res.data);
    },
    enabled: Boolean(teamId),
    staleTime: 20 * 1000,
  });
}

// ==================== Invites ====================
export function useInvitesQuery(filters?: {
  status?: string;
  pool?: string;
  q?: string;
  limit?: number;
  // Request the full email (BE only honours it with `canva:email_reveal`).
  reveal?: boolean;
}) {
  return useQuery({
    queryKey: queryKeys.invites.list(filters),
    queryFn: async (): Promise<InviteItem[]> => {
      const res = await apiClient.get('/canva/invites', { params: filters });
      return InvitesResponseSchema.parse(res.data).invites;
    },
    staleTime: 20 * 1000,
  });
}

export function useInviteDetailQuery(orderCode: string) {
  return useQuery({
    queryKey: queryKeys.invites.detail(orderCode),
    queryFn: async (): Promise<InviteDetail> => {
      const res = await apiClient.get(`/canva/invites/${orderCode}`);
      return InviteDetailSchema.parse(res.data);
    },
    enabled: Boolean(orderCode),
    // Conditional polling 3s if status is queued, inviting or revoking
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && ['queued', 'inviting', 'revoking'].includes(status)) {
        return 3000;
      }
      return false;
    },
  });
}

// ==================== Expiring Members ====================
export function useExpiringMembersQuery(filters?: {
  withinDays?: number;
  expiredOnly?: boolean;
  teamId?: string | number;
}) {
  return useQuery({
    queryKey: queryKeys.members.expiring(filters),
    queryFn: async (): Promise<ExpiringMember[]> => {
      const res = await apiClient.get('/canva/members/expiring', {
        params: {
          within_days: filters?.withinDays,
          expired_only: filters?.expiredOnly,
          team_id: filters?.teamId,
        },
      });
      return ExpiringMembersResponseSchema.parse(res.data).members;
    },
    staleTime: 30 * 1000,
  });
}

// ==================== Events ====================
// BE-native GET /api/events (newest first). Query params: type, order_code,
// after (seq), limit (<= 100).
export function useEventsQuery(filters?: {
  type?: string;
  orderCode?: string;
  after?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: queryKeys.events.list(filters),
    queryFn: async (): Promise<CanvaEventListResponse> => {
      const res = await apiClient.get('/events', {
        params: {
          type: filters?.type,
          order_code: filters?.orderCode,
          after: filters?.after,
          limit: filters?.limit,
        },
      });
      return CanvaEventListResponseSchema.parse(res.data);
    },
    staleTime: 15 * 1000,
  });
}

// ==================== Users & Audit ====================
export function useUsersQuery() {
  return useQuery({
    queryKey: queryKeys.users.list(),
    queryFn: async (): Promise<User[]> => {
      const res = await apiClient.get('/users');
      return UserListResponseSchema.parse(res.data).users;
    },
    staleTime: 60 * 1000,
  });
}

// Membership history (server-side paging/filtering).
export interface HistoryFilters {
  teamId?: number;
  email?: string;
  action?: string;
  since?: string;
  until?: string;
  limit: number;
  offset: number;
}

export function useHistoryQuery(filters: HistoryFilters) {
  return useQuery({
    queryKey: queryKeys.history.list(filters),
    queryFn: async (): Promise<HistoryResponse> => {
      const res = await apiClient.get('/canva/history', {
        params: {
          team_id: filters.teamId,
          email: filters.email || undefined,
          action: filters.action,
          since: filters.since,
          until: filters.until,
          limit: filters.limit,
          offset: filters.offset,
        },
      });
      return HistoryResponseSchema.parse(res.data);
    },
    placeholderData: keepPreviousData,
    staleTime: 15 * 1000,
  });
}

// Roles and shops come from the admin DB; both need users:manage.
export function useRolesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.roles.all,
    queryFn: async (): Promise<Role[]> => {
      const res = await apiClient.get('/roles');
      return z.array(RoleSchema).parse(res.data);
    },
    staleTime: 5 * 60 * 1000,
    enabled,
  });
}

export function useShopsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.shops.all,
    queryFn: async (): Promise<Shop[]> => {
      const res = await apiClient.get('/shops');
      return z.array(ShopSchema).parse(res.data);
    },
    staleTime: 5 * 60 * 1000,
    enabled,
  });
}

// BE GET /api/audit. Query params: user_id, channel, action, result, page,
// page_size (<= 100).
export function useAuditLogsQuery(filters?: {
  userId?: number;
  action?: string;
  channel?: string;
  result?: string;
  page?: number;
  pageSize?: number;
}) {
  return useQuery({
    queryKey: queryKeys.audit.list(filters),
    queryFn: async (): Promise<AuditListResponse> => {
      const res = await apiClient.get('/audit', {
        params: {
          user_id: filters?.userId,
          action: filters?.action,
          channel: filters?.channel,
          result: filters?.result,
          page: filters?.page,
          page_size: filters?.pageSize,
        },
      });
      return AuditListResponseSchema.parse(res.data);
    },
    staleTime: 30 * 1000,
  });
}

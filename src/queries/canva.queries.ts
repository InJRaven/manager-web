import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { queryKeys } from './keys';
import {
  Health,
  HealthSchema,
  Stock,
  StockSchema,
  CanvaSession,
  CanvaSessionSchema,
  CanvaTeam,
  CanvaTeamSchema,
  TeamRosterResponse,
  TeamRosterResponseSchema,
  InviteItem,
  InviteItemSchema,
  InviteDetail,
  InviteDetailSchema,
  CanvaEventItem,
  RosterMember,
  RosterMemberSchema,
} from '@/schemas/canva.schemas';
import { User, UserSchema, AuditLog, AuditLogSchema } from '@/schemas/auth.schemas';
import { z } from 'zod';

// ==================== Health & Stock ====================
export function useHealthQuery(pool: string = 'canva_default') {
  return useQuery({
    queryKey: queryKeys.health.status(pool),
    queryFn: async (): Promise<Health> => {
      const res = await apiClient.get('/canva/health', { params: { pool } });
      return HealthSchema.parse(res.data);
    },
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000, // Background auto-refresh 30s
  });
}

export function useStockQuery(pool: string = 'canva_default') {
  return useQuery({
    queryKey: queryKeys.stock.current(pool),
    queryFn: async (): Promise<Stock> => {
      const res = await apiClient.get('/canva/stock', { params: { pool } });
      return StockSchema.parse(res.data);
    },
    staleTime: 15 * 1000,
    refetchInterval: 30 * 1000,
  });
}

// ==================== Sessions ====================
export function useSessionsQuery() {
  return useQuery({
    queryKey: queryKeys.sessions.list(),
    queryFn: async (): Promise<CanvaSession[]> => {
      const res = await apiClient.get('/canva/sessions');
      const data = Array.isArray(res.data) ? res.data : [];
      return z.array(CanvaSessionSchema).parse(data);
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
      const data = Array.isArray(res.data) ? res.data : [];
      return z.array(CanvaTeamSchema).parse(data);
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
}) {
  return useQuery({
    queryKey: queryKeys.invites.list(filters),
    queryFn: async (): Promise<InviteItem[]> => {
      const res = await apiClient.get('/canva/invites', { params: filters });
      const data = Array.isArray(res.data) ? res.data : [];
      return z.array(InviteItemSchema).parse(data);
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
  teamId?: string;
}) {
  return useQuery({
    queryKey: queryKeys.members.expiring(filters),
    queryFn: async (): Promise<RosterMember[]> => {
      const res = await apiClient.get('/canva/members/expiring', {
        params: {
          within_days: filters?.withinDays,
          expired_only: filters?.expiredOnly,
          team_id: filters?.teamId,
        },
      });
      const data = Array.isArray(res.data) ? res.data : [];
      return z.array(RosterMemberSchema).parse(data);
    },
    staleTime: 30 * 1000,
  });
}

// ==================== Events ====================
export function useEventsQuery(filters?: { type?: string; orderCode?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: queryKeys.events.list(filters),
    queryFn: async (): Promise<{ items: CanvaEventItem[]; total: number }> => {
      const res = await apiClient.get('/events', { params: filters });
      return {
        items: res.data?.items || [],
        total: res.data?.total || 0,
      };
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
      const data = Array.isArray(res.data) ? res.data : [];
      return z.array(UserSchema).parse(data);
    },
    staleTime: 60 * 1000,
  });
}

export function useAuditLogsQuery(filters?: { action?: string; channel?: string; username?: string; page?: number; limit?: number }) {
  return useQuery({
    queryKey: queryKeys.audit.list(filters),
    queryFn: async (): Promise<{ items: AuditLog[]; total: number }> => {
      const res = await apiClient.get('/audit-logs', { params: filters });
      return {
        items: res.data?.items || [],
        total: res.data?.total || 0,
      };
    },
    staleTime: 30 * 1000,
  });
}


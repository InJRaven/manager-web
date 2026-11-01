import { z } from 'zod';

// ==================== Enums ====================
export const InviteStatusEnum = z.enum([
  'queued',
  'inviting',
  'invited',
  'revoking',
  'joined',
  'expired',
  'vanished',
  'cancelled',
  'failed',
  'closed',
]);
export type InviteStatus = z.infer<typeof InviteStatusEnum>;

export const EventTypeEnum = z.enum([
  'invite.sent',
  'invite.joined',
  'invite.expired',
  'invite.vanished',
  'invite.waiting_capacity',
  'invite.cancelled',
  'invite.failed',
  'membership.closed',
  'inventory.changed',
  'admin.alert',
]);
export type EventType = z.infer<typeof EventTypeEnum>;

export const UserRoleEnum = z.enum(['owner', 'operator', 'viewer']);
export type UserRole = z.infer<typeof UserRoleEnum>;

export const CanvaRoleEnum = z.enum(['B', 'C']);
export type CanvaRole = z.infer<typeof CanvaRoleEnum>;

export const HoldStateEnum = z.enum(['held', 'released', 'fulfilled']);
export type HoldState = z.infer<typeof HoldStateEnum>;

// ==================== Health & Stock ====================
export const StockSchema = z.object({
  available: z.number(),
  as_of: z.string().optional(),
  inventory_revision: z.number().optional(),
});
export type Stock = z.infer<typeof StockSchema>;

export const HealthSchema = z.object({
  status: z.string(),
  api: z.any().optional(),
  worker: z.any().optional(),
  database: z
    .object({
      accounts_total: z.number().default(0),
      accounts_healthy: z.number().default(0),
      teams_total: z.number().default(0),
      teams_sellable: z.number().default(0),
      active_invites_queued: z.number().default(0),
      active_invites_invited: z.number().default(0),
      outbox_latest_seq: z.number().default(0),
      outbox_acked_seq: z.number().default(0),
    })
    .default({}),
  stock: z
    .object({
      available_seats: z.number().default(0),
    })
    .default({ available_seats: 0 }),
  itoken_service: z
    .object({
      status: z.string().default('unknown'),
    })
    .default({ status: 'unknown' }),
});
export type Health = z.infer<typeof HealthSchema>;

// ==================== Sessions ====================
export const CanvaSessionSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  account_id: z.union([z.string(), z.number()]).optional(),
  label: z.string().nullable().optional(),
  owner_email: z.string().nullable().optional(),
  owner_name: z.string().nullable().optional(),
  pool: z.string().default('canva_default'),
  status: z.string().default('active'),
  health: z.string().default('ok'),
  last_scan_at: z.string().nullable().optional(),
  created_at: z.string().optional(),
});
export type CanvaSession = z.infer<typeof CanvaSessionSchema>;

export const ImportSessionFormSchema = z.object({
  raw_cookie: z.string().min(10, 'Vui lòng dán cookie hợp lệ'),
  external_team_id: z.string().optional(),
  label: z.string().optional(),
  owner_email: z.string().email('Email không hợp lệ').optional().or(z.literal('')),
  owner_name: z.string().optional(),
  pool: z.string().default('canva_default'),
});
export type ImportSessionFormValues = z.infer<typeof ImportSessionFormSchema>;

// ==================== Teams & Roster ====================
export const CanvaTeamSchema = z.object({
  id: z.union([z.string(), z.number()]),
  team_id: z.union([z.string(), z.number()]).optional(),
  team_name: z.string(),
  external_team_id: z.string().optional(),
  account_id: z.union([z.string(), z.number()]).optional(),
  pool: z.string().default('canva_default'),
  capacity_detected: z.number().default(50),
  active_members_count: z.number().default(0),
  health: z.string().default('ok'),
  ops_paused: z.boolean().default(false),
  ops_paused_reason: z.string().nullable().optional(),
  sheet_enabled: z.boolean().default(true),
  last_scan_at: z.string().nullable().optional(),
  created_at: z.string().optional(),
});
export type CanvaTeam = z.infer<typeof CanvaTeamSchema>;

export const CreateTeamSchema = z.object({
  account_id: z.union([z.string(), z.number()]),
  external_team_id: z.string().min(1, 'External Team ID không được để trống'),
  team_name: z.string().min(1, 'Tên Team không được để trống'),
  pool: z.string().default('canva_default'),
  capacity_detected: z.coerce.number().default(50),
  sheet_enabled: z.boolean().default(true),
});
export type CreateTeamValues = z.infer<typeof CreateTeamSchema>;

export const RosterMemberSchema = z.object({
  user_id: z.string().optional(),
  email: z.string(),
  role: z.string().default('B'),
  joined_at: z.string().nullable().optional(),
  membership_expires_at: z.string().nullable().optional(),
  days_remaining: z.number().nullable().optional(),
  is_expired: z.boolean().optional(),
});
export type RosterMember = z.infer<typeof RosterMemberSchema>;

export const TeamRosterResponseSchema = z.object({
  team_id: z.union([z.string(), z.number()]).optional(),
  team_name: z.string().optional(),
  members: z.array(RosterMemberSchema).default([]),
  pending_invites: z
    .array(
      z.object({
        email: z.string(),
        invited_at: z.string().optional(),
        expires_at: z.string().optional(),
        order_code: z.string().optional(),
      }),
    )
    .default([]),
});
export type TeamRosterResponse = z.infer<typeof TeamRosterResponseSchema>;

export const InviteTeamMemberSchema = z.object({
  email: z.string().email('Email người nhận không hợp lệ'),
  role: CanvaRoleEnum.default('B'),
  order_code: z.string().optional(),
  subscription_days: z.coerce.number().min(0).optional(),
});
export type InviteTeamMemberValues = z.infer<typeof InviteTeamMemberSchema>;

export const UpdateExpirationSchema = z.object({
  email: z.string().email(),
  unlimited: z.boolean().default(false),
  subscription_days: z.coerce.number().optional(),
  extend_days: z.coerce.number().optional(),
  expires_at: z.string().optional(),
});
export type UpdateExpirationValues = z.infer<typeof UpdateExpirationSchema>;

// ==================== Invites (Đơn hàng) ====================
export const InviteItemSchema = z.object({
  order_code: z.string(),
  email: z.string().nullable().optional(),
  status: InviteStatusEnum.default('queued'),
  attempt: z.number().default(1),
  invite_round: z.number().optional(),
  pool: z.string().default('canva_default'),
  user_ref: z.string().nullable().optional(),
  subscription_days: z.number().nullable().optional(),
  created_at: z.string().optional(),
  service_accepted_at: z.string().nullable().optional(),
  joined_at: z.string().nullable().optional(),
  membership_expires_at: z.string().nullable().optional(),
});
export type InviteItem = z.infer<typeof InviteItemSchema>;

export const CreateInviteSchema = z.object({
  order_code: z.string().min(1, 'Mã đơn không được để trống'),
  email: z.string().email('Email không hợp lệ'),
  attempt: z.coerce.number().min(1).default(1),
  pool: z.string().default('canva_default'),
  user_ref: z.string().optional(),
  subscription_days: z.coerce.number().min(0, 'Số ngày >= 0 (0 = vĩnh viễn)').default(30),
  run_immediately: z.boolean().default(false),
});
export type CreateInviteValues = z.infer<typeof CreateInviteSchema>;

export const InviteDetailSchema = z.object({
  order_code: z.string(),
  status: InviteStatusEnum,
  attempt: z.number().nullable().optional(),
  invite_round: z.number().nullable().optional(),
  email: z.string().nullable().optional(),
  pool: z.string().default('canva_default'),
  joined_at: z.string().nullable().optional(),
  membership_expires_at: z.string().nullable().optional(),
  reservation: z
    .object({
      hold_state: HoldStateEnum.nullable().optional(),
      hold_reason: z.string().nullable().optional(),
      hold_deadline_at: z.string().nullable().optional(),
      team_ref: z.string().nullable().optional(),
      release_reason: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  history: z.array(z.record(z.any())).default([]),
});
export type InviteDetail = z.infer<typeof InviteDetailSchema>;

// ==================== Events ====================
export const CanvaEventItemSchema = z.object({
  seq: z.number().optional(),
  event_id: z.string(),
  type: EventTypeEnum.or(z.string()),
  order_code: z.string().nullable().optional(),
  attempt: z.number().nullable().optional(),
  email: z.string().nullable().optional(),
  pool: z.string().nullable().optional(),
  team_ref: z.string().nullable().optional(),
  expires_at: z.string().nullable().optional(),
  hold_deadline_at: z.string().nullable().optional(),
  detail: z.record(z.any()).nullable().optional(),
  received_at: z.string().optional(),
  at: z.string().optional(),
});
export type CanvaEventItem = z.infer<typeof CanvaEventItemSchema>;


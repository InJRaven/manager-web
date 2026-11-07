import { z } from 'zod';

// Response schemas mirror the real payloads of vhps-canva-service `/v1/*`
// (passed through by the admin BE at `/api/canva/*`) and of the BE-native
// `/api/events` route. Keep them in sync with those sources.

// ==================== Pools ====================
// Each shop owns one pool (TU, HA, ...; Pro and Edu teams share it); the main admin
// also sees UNASSIGNED. The list the user may pick from comes from
// GET /canva/pools (usePoolsQuery), never from a hard-coded list.
export const PoolEnum = z.string().min(1, 'Chọn shop');
export type Pool = string;

export const PoolOptionSchema = z.object({
  pool: z.string(),
  kind: z.string(),
  shop_code: z.string().nullable(),
  shop_name: z.string().nullable(),
  label: z.string(),
});
export type PoolOption = z.infer<typeof PoolOptionSchema>;
export const PoolOptionsResponseSchema = z.object({ pools: z.array(PoolOptionSchema) });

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

// Role codes live in the admin DB (GET /api/roles); 'owner' is the main admin.
export const UserRoleEnum = z.string().min(1);
export type UserRole = z.infer<typeof UserRoleEnum>;
export const SUPER_ADMIN_ROLE = 'owner';

// Canva team role: B = member, C = brand designer.
export const CanvaRoleEnum = z.enum(['B', 'C']);
export type CanvaRole = z.infer<typeof CanvaRoleEnum>;

export const HoldStateEnum = z.enum(['held', 'released', 'fulfilled']);
export type HoldState = z.infer<typeof HoldStateEnum>;

// SQLite returns 0/1 for boolean columns.
const sqliteBool = z.union([z.boolean(), z.number()]).transform((v) => Boolean(v));

// ==================== Health & Stock ====================
// GET /canva/stock?pool=X
export const StockSchema = z.object({
  available: z.number(),
  as_of: z.string(),
  inventory_revision: z.number(),
});
export type Stock = z.infer<typeof StockSchema>;

// GET /canva/health?pool=X
export const HealthSchema = z.object({
  status: z.string(),
  service: z.string().optional(),
  version: z.string().optional(),
  timestamp: z.string().optional(),
  api: z.string(),
  worker: z.string(),
  sheets: z.string(),
  accounts: z.string(),
  teams: z.string(),
  database: z.object({
    connected: z.boolean().optional(),
    inventory_revision: z.number().optional(),
    accounts_total: z.number(),
    accounts_healthy: z.number(),
    teams_total: z.number(),
    teams_sellable: z.number(),
    active_invites_queued: z.number(),
    active_invites_invited: z.number(),
    outbox_latest_seq: z.number(),
    outbox_acked_seq: z.number(),
  }),
  stock: z.object({
    pool: z.string(),
    available_seats: z.number(),
    inventory_revision: z.number(),
  }),
  itoken_service: z.object({
    configured_url: z.string(),
    status: z.string(),
  }),
});
export type Health = z.infer<typeof HealthSchema>;

// ==================== Sessions ====================
// GET /canva/sessions -> { sessions: CanvaSession[] }
export const CanvaSessionSchema = z.object({
  id: z.number(),
  label: z.string().nullable(),
  owner_email: z.string().nullable(),
  owner_name: z.string().nullable(),
  session_status: z.string(),
  health: z.string(),
  health_note: z.string().nullable(),
  last_keepalive_at: z.string().nullable(),
  enabled: sqliteBool,
  updated_at: z.string().nullable(),
});
export type CanvaSession = z.infer<typeof CanvaSessionSchema>;

export const SessionsResponseSchema = z.object({
  sessions: z.array(CanvaSessionSchema),
});

export const ImportSessionFormSchema = z.object({
  raw_cookie: z.string().min(10, 'Vui lòng dán cookie hợp lệ'),
  external_team_id: z.string().optional(),
  label: z.string().optional(),
  owner_email: z.string().email('Email không hợp lệ').optional().or(z.literal('')),
  owner_name: z.string().optional(),
  pool: PoolEnum,
});
export type ImportSessionFormValues = z.infer<typeof ImportSessionFormSchema>;

// ==================== Teams & Roster ====================
// GET /canva/teams -> { teams: CanvaTeam[] }
// ==================== Membership history ====================
// GET /canva/history -> { items, total, limit, offset }. Team/owner/member names
// are snapshots taken when the event happened.
export const HISTORY_ACTIONS = ['invited', 'joined', 'kicked', 'expired_kicked', 'left'] as const;
export type HistoryAction = (typeof HISTORY_ACTIONS)[number];

export const HistoryItemSchema = z.object({
  id: z.number(),
  at: z.string(),
  action: z.string(),
  member_email: z.string(),
  member_name: z.string().nullable().optional(),
  customer_name: z.string().nullable().optional(),
  team_id: z.number().nullable(),
  team_name: z.string().nullable(),
  external_team_id: z.string().nullable(),
  pool: z.string().nullable(),
  owner_email: z.string().nullable(),
  owner_name: z.string().nullable().optional(),
  order_code: z.string().nullable(),
  actor: z.string().nullable(),
  reason: z.string().nullable(),
  note: z.string().nullable().optional(),
});
export type HistoryItem = z.infer<typeof HistoryItemSchema>;

export const HistoryResponseSchema = z.object({
  items: z.array(HistoryItemSchema),
  total: z.number(),
  limit: z.number(),
  offset: z.number(),
});
export type HistoryResponse = z.infer<typeof HistoryResponseSchema>;

export const CanvaTeamSchema = z.object({
  id: z.number(),
  account_id: z.number().nullable(),
  // Canva account (cookie) the team was imported from; one account can own several teams.
  account_label: z.string().nullable().optional(),
  owner_email: z.string().nullable().optional(),
  owner_name: z.string().nullable().optional(),
  external_team_id: z.string().nullable(),
  team_name: z.string().nullable(),
  plan_name: z.string().nullable(),
  pool: z.string(),
  capacity: z.number().nullable(),
  capacity_detected: z.number().nullable(),
  capacity_override: z.number().nullable(),
  members_count: z.number(),
  pending_count: z.number(),
  free_seats: z.number(),
  sheet_enabled: sqliteBool,
  ops_paused: sqliteBool,
  health: z.string(),
  profile_synced_at: z.string().nullable(),
});
export type CanvaTeam = z.infer<typeof CanvaTeamSchema>;

export const TeamsResponseSchema = z.object({
  teams: z.array(CanvaTeamSchema),
});

// POST /canva/teams body (BE TeamCreateRequest)
export const CreateTeamSchema = z.object({
  account_id: z.coerce.number().int().positive('Chọn tài khoản Canva'),
  external_team_id: z.string().min(1, 'External Team ID không được để trống'),
  team_name: z.string().min(1, 'Tên Team không được để trống'),
  pool: PoolEnum,
  capacity_detected: z.coerce.number().default(50),
  sheet_enabled: z.boolean().default(true),
});
export type CreateTeamValues = z.infer<typeof CreateTeamSchema>;

export const RosterMemberSchema = z.object({
  email: z.string(),
  user_id: z.string().nullable().optional(),
  display_name: z.string().nullable().optional(),
  // Admin-entered label stored in the service DB only (never sent to Canva).
  customer_name: z.string().nullable().optional(),
  role: z.string().nullable().optional(),
  joined_at: z.string().nullable().optional(),
  first_seen_at: z.string().nullable().optional(),
  is_initial: sqliteBool.optional(),
  order_code: z.string().nullable().optional(),
  subscription_days: z.number().nullable().optional(),
  membership_expires_at: z.string().nullable().optional(),
  // Last Canva activity in the team (Pro teams only). Not the join date.
  last_active_at: z.string().nullable().optional(),
  // 1/true = join date typed by an admin (scans keep it).
  joined_at_manual: sqliteBool.optional(),
});
export type RosterMember = z.infer<typeof RosterMemberSchema>;

export const RosterPendingSchema = z.object({
  email: z.string(),
  role: z.string().nullable().optional(),
});
export type RosterPending = z.infer<typeof RosterPendingSchema>;

// GET /canva/teams/{id}/roster
export const TeamRosterResponseSchema = z.object({
  ok: z.boolean().optional(),
  team_id: z.number(),
  team_name: z.string().nullable(),
  free_seats: z.number(),
  members: z.array(RosterMemberSchema),
  pending: z.array(RosterPendingSchema),
  synced_at: z.string().nullable(),
});
export type TeamRosterResponse = z.infer<typeof TeamRosterResponseSchema>;

// GET /canva/members/expiring -> { members, count, as_of }
export const ExpiringMemberSchema = z.object({
  team_id: z.number(),
  team_name: z.string().nullable(),
  external_team_id: z.string().nullable(),
  pool: z.string(),
  email: z.string(),
  user_id: z.string().nullable(),
  display_name: z.string().nullable(),
  role: z.string().nullable(),
  order_code: z.string().nullable(),
  subscription_days: z.number().nullable(),
  joined_at: z.string().nullable(),
  membership_expires_at: z.string(),
  days_remaining: z.number().nullable(),
  is_expired: z.boolean(),
});
export type ExpiringMember = z.infer<typeof ExpiringMemberSchema>;

export const ExpiringMembersResponseSchema = z.object({
  members: z.array(ExpiringMemberSchema),
  count: z.number(),
  as_of: z.string(),
});

// POST /canva/teams/{id}/invite body (BE DirectTeamInviteRequest)
export const InviteTeamMemberSchema = z.object({
  email: z.string().email('Email người nhận không hợp lệ'),
  role: CanvaRoleEnum.default('B'),
  order_code: z.string().optional(),
  subscription_days: z.coerce.number().min(1).optional(),
});
export type InviteTeamMemberValues = z.infer<typeof InviteTeamMemberSchema>;

// POST /canva/teams/{id}/members/expiration body (BE MemberExpirationUpdateRequest)
export const UpdateExpirationSchema = z.object({
  email: z.string().email(),
  unlimited: z.boolean().default(false),
  subscription_days: z.coerce.number().min(0).optional(),
  extend_days: z.coerce.number().min(1).optional(),
  expires_at: z.string().optional(),
  from_joined_at: z.boolean().optional(),
});
export type UpdateExpirationValues = z.infer<typeof UpdateExpirationSchema>;

// ==================== Invites (Đơn hàng) ====================
// GET /canva/invites -> { invites: InviteItem[] }. `email` is only present
// when `reveal=true` and the user has the `canva:email_reveal` permission.
export const InviteItemSchema = z.object({
  id: z.number(),
  order_code: z.string(),
  attempt: z.number(),
  invite_round: z.number().nullable(),
  email_masked: z.string().nullable(),
  email: z.string().nullable().optional(),
  pool: z.string(),
  team_id: z.number().nullable(),
  status: InviteStatusEnum,
  worker_attempts: z.number().nullable(),
  last_error: z.string().nullable(),
  failure_reason: z.string().nullable(),
  hold_state: HoldStateEnum.nullable(),
  hold_reason: z.string().nullable(),
  release_reason: z.string().nullable(),
  subscription_days: z.number().nullable(),
  joined_at: z.string().nullable(),
  membership_expires_at: z.string().nullable(),
  created_at: z.string().nullable(),
});
export type InviteItem = z.infer<typeof InviteItemSchema>;

export const InvitesResponseSchema = z.object({
  invites: z.array(InviteItemSchema),
});

// POST /canva/invites form. `subscription_days` 0 means "do not send" (BE
// requires >= 1 when present; omitted = service default / unlimited).
export const CreateInviteSchema = z.object({
  order_code: z.string().min(1, 'Mã đơn không được để trống'),
  email: z.string().email('Email không hợp lệ'),
  attempt: z.coerce.number().min(1).default(1),
  pool: PoolEnum,
  user_ref: z.string().optional(),
  subscription_days: z.coerce.number().min(0, 'Số ngày >= 0 (0 = vĩnh viễn)').default(365),
  run_immediately: z.boolean().default(false),
});
export type CreateInviteValues = z.infer<typeof CreateInviteSchema>;

// GET /canva/invites/{code}
export const InviteDetailSchema = z.object({
  order_code: z.string(),
  status: InviteStatusEnum,
  attempt: z.number().nullable(),
  invite_round: z.number().nullable(),
  email: z.string().nullable(),
  pool: z.string(),
  subscription_days: z.number().nullable().optional(),
  joined_at: z.string().nullable().optional(),
  membership_expires_at: z.string().nullable().optional(),
  reservation: z.object({
    hold_state: HoldStateEnum,
    hold_reason: z.string().nullable(),
    hold_deadline_at: z.string().nullable(),
    accepted_revision: z.number().nullable(),
    team_ref: z.union([z.string(), z.number()]).nullable(),
    release_reason: z.string().nullable(),
    subscription_days: z.number().nullable().optional(),
    membership_expires_at: z.string().nullable().optional(),
  }),
  history: z.array(z.record(z.any())),
});
export type InviteDetail = z.infer<typeof InviteDetailSchema>;

// ==================== Events ====================
// BE-native GET /api/events -> { items, total } (backed by `canva_events`).
export const CanvaEventItemSchema = z.object({
  id: z.number(),
  event_id: z.string(),
  seq: z.number(),
  type: z.string(),
  order_code: z.string().nullable(),
  email: z.string().nullable(),
  team_ref: z.string().nullable(),
  payload: z.record(z.any()),
  at: z.string(),
  received_at: z.string(),
});
export type CanvaEventItem = z.infer<typeof CanvaEventItemSchema>;

export const CanvaEventListResponseSchema = z.object({
  items: z.array(CanvaEventItemSchema),
  total: z.number(),
});
export type CanvaEventListResponse = z.infer<typeof CanvaEventListResponseSchema>;

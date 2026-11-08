import { format, parseISO, formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

/**
 * Format ISO UTC string to Asia/Ho_Chi_Minh local display string
 */
/**
 * Backend timestamps are UTC, but some arrive without an offset (SQLite
 * CURRENT_TIMESTAMP "2026-11-08 02:35:18", Postgres naive timestamps). Parsed
 * as-is they would be read as local time, 7 hours off in Vietnam; treat them
 * as UTC.
 */
export function parseServerDate(isoString: string): Date {
  const s = isoString.trim().replace(' ', 'T');
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(s);
  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(s);
  return parseISO(hasZone || isDateOnly ? s : `${s}Z`);
}

export function formatDateTime(isoString?: string | null): string {
  if (!isoString) return '-';
  try {
    const date = parseServerDate(isoString);
    return format(date, 'dd/MM/yyyy HH:mm:ss');
  } catch {
    return isoString;
  }
}

export function formatDate(isoString?: string | null): string {
  if (!isoString) return '-';
  try {
    const date = parseServerDate(isoString);
    return format(date, 'dd/MM/yyyy');
  } catch {
    return isoString;
  }
}

export function formatRelativeTime(isoString?: string | null): string {
  if (!isoString) return '-';
  try {
    const date = parseServerDate(isoString);
    return formatDistanceToNow(date, { addSuffix: true, locale: vi });
  } catch {
    return isoString;
  }
}

/**
 * Calculate remaining days until expiration
 */
export function getDaysRemaining(expirationIso?: string | null): {
  days: number;
  label: string;
  isExpired: boolean;
  isNear: boolean;
} {
  if (!expirationIso) {
    return { days: 9999, label: 'Vô thời hạn', isExpired: false, isNear: false };
  }
  try {
    const exp = parseServerDate(expirationIso).getTime();
    const now = Date.now();
    const diffDays = Math.ceil((exp - now) / (1000 * 60 * 60 * 24));

    if (diffDays <= 0) {
      return { days: diffDays, label: 'Đã hết hạn', isExpired: true, isNear: false };
    }
    return {
      days: diffDays,
      label: `Còn ${diffDays} ngày`,
      isExpired: false,
      isNear: diffDays <= 3,
    };
  } catch {
    return { days: 0, label: '-', isExpired: false, isNear: false };
  }
}

/**
 * Mask email for viewer role
 */
export function maskEmail(email: string, reveal: boolean = false): string {
  if (!email) return '';
  if (reveal) return email;
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const name = parts[0];
  const domain = parts[1];
  const visibleLen = Math.min(2, Math.floor(name.length / 2));
  const maskedName = name.slice(0, visibleLen) + '***';
  return `${maskedName}@${domain}`;
}

/**
 * Statuses the service still holds a seat for (service ACTIVE_STATUSES).
 * Only these can be cancelled; failed/closed/expired/cancelled are final and
 * stay in the list as history (the service never deletes orders).
 */
export const ACTIVE_INVITE_STATUSES = ['queued', 'inviting', 'invited', 'revoking', 'vanished'];

export function isInviteCancellable(status: string): boolean {
  return ACTIVE_INVITE_STATUSES.includes(status);
}

/** Service only re-invites from an `expired` attempt. */
export function isInviteReinvitable(status: string): boolean {
  return status === 'expired';
}

/**
 * Vietnamese label for invite `failure_reason` / event `detail.reason`.
 */
export function getFailureReasonLabel(reason: string | null | undefined): string | null {
  if (!reason) return null;
  switch (reason) {
    case 'already_member':
      return 'Email đã có trong team';
    case 'email_active':
      return 'Email đang có đơn khác chạy';
    case 'max_attempts':
      return 'Hết số lần thử';
    case 'worker_error':
      return 'Lỗi khi gửi lời mời';
    case 'session_error':
      return 'Cookie Canva lỗi/hết hạn';
    case 'manual_intervention':
      return 'Cần xử lý tay';
    case 'order_busy':
      return 'Đơn đang được xử lý';
    case 'possible_unmatched_join':
      return 'Có thể đã vào team nhưng chưa khớp';
    default:
      return reason;
  }
}

/**
 * Map invite status to badge variants and Vietnamese labels
 */
export function getInviteStatusConfig(status: string): {
  label: string;
  variant: 'success' | 'warning' | 'destructive' | 'secondary' | 'outline' | 'primary';
  className?: string;
} {
  switch (status) {
    case 'joined':
      return { label: 'Đã tham gia', variant: 'success' };
    case 'invited':
      return { label: 'Đã gửi lời mời', variant: 'warning' };
    case 'inviting':
      return { label: 'Đang gửi mời...', variant: 'warning' };
    case 'queued':
      return { label: 'Chờ xử lý', variant: 'secondary' };
    case 'revoking':
      return { label: 'Đang thu hồi', variant: 'destructive' };
    case 'expired':
      return { label: 'Hết hạn', variant: 'destructive' };
    case 'vanished':
      return { label: 'Đã rời team', variant: 'destructive' };
    case 'cancelled':
      return { label: 'Đã huỷ', variant: 'outline' };
    case 'failed':
      return { label: 'Thất bại', variant: 'destructive' };
    case 'closed':
      return { label: 'Đã đóng', variant: 'outline' };
    default:
      return { label: status, variant: 'secondary' };
  }
}

export type CanvaRoleKind = 'owner' | 'admin' | 'designer' | 'member';

/**
 * Normalize a Canva role. Roster members come back as OWNER / ADMIN / DESIGNER /
 * MEMBER; invites and pending use the short codes B (member) / C (designer).
 */
export function getCanvaRoleKind(role: string | null | undefined): CanvaRoleKind | null {
  switch ((role ?? '').toUpperCase()) {
    case 'OWNER':
    case 'A':
      return 'owner';
    case 'ADMIN':
      return 'admin';
    case 'DESIGNER':
    case 'C':
      return 'designer';
    case 'MEMBER':
    case 'B':
      return 'member';
    default:
      return null;
  }
}

/**
 * Map Canva role (OWNER / ADMIN / DESIGNER / MEMBER / B / C) to label + badge variant
 */
export function getCanvaRoleConfig(role: string | null | undefined): {
  kind: CanvaRoleKind | null;
  label: string;
  variant: 'info' | 'primary' | 'success' | 'secondary';
} {
  const kind = getCanvaRoleKind(role);
  switch (kind) {
    case 'owner':
      return { kind, label: 'Chủ nhóm (Owner)', variant: 'info' };
    case 'admin':
      return { kind, label: 'Quản trị viên (Admin)', variant: 'primary' };
    case 'designer':
      return { kind, label: 'Nhà thiết kế (Designer)', variant: 'success' };
    case 'member':
      return { kind, label: 'Thành viên (Member)', variant: 'secondary' };
    default:
      return { kind, label: role || '-', variant: 'secondary' };
  }
}


// Shop name ("Sếp Tú") for a pool code, falling back to the raw code.
export function poolLabel(options: { pool: string; label: string }[] | undefined, pool?: string | null): string {
  if (!pool) return '-';
  return options?.find((o) => o.pool === pool)?.label ?? pool;
}

// One badge colour per shop, so shops are told apart at a glance, with text
// that stays readable in light and dark mode. Green and red stay free for
// status badges; pools of no shop are grey. Use with <Badge variant="outline">.
const SHOP_BADGE_CLASSES = [
  'bg-blue-50 text-blue-800 border-blue-300 dark:bg-blue-500/20 dark:text-blue-100 dark:border-blue-400/50',
  'bg-violet-50 text-violet-800 border-violet-300 dark:bg-violet-500/20 dark:text-violet-100 dark:border-violet-400/50',
  'bg-amber-50 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-100 dark:border-amber-400/50',
];
const NO_SHOP_BADGE_CLASS =
  'bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-500/20 dark:text-zinc-200 dark:border-zinc-400/40';

export function poolBadgeClass(
  options: { pool: string; shop_code?: string | null }[] | undefined,
  pool?: string | null,
): string {
  const shops = [...new Set((options ?? []).map((o) => o.shop_code).filter(Boolean))];
  const code = options?.find((o) => o.pool === pool)?.shop_code;
  const i = code ? shops.indexOf(code) : -1;
  return i < 0 ? NO_SHOP_BADGE_CLASS : SHOP_BADGE_CLASSES[i % SHOP_BADGE_CLASSES.length];
}

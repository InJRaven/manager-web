import { format, parseISO, formatDistanceToNow } from 'date-fns';
import { vi } from 'date-fns/locale';

/**
 * Format ISO UTC string to Asia/Ho_Chi_Minh local display string
 */
export function formatDateTime(isoString?: string | null): string {
  if (!isoString) return '-';
  try {
    const date = parseISO(isoString);
    return format(date, 'dd/MM/yyyy HH:mm:ss');
  } catch {
    return isoString;
  }
}

export function formatDate(isoString?: string | null): string {
  if (!isoString) return '-';
  try {
    const date = parseISO(isoString);
    return format(date, 'dd/MM/yyyy');
  } catch {
    return isoString;
  }
}

export function formatRelativeTime(isoString?: string | null): string {
  if (!isoString) return '-';
  try {
    const date = parseISO(isoString);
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
    const exp = new Date(expirationIso).getTime();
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

/**
 * Map Canva role B / C to label
 */
export function getCanvaRoleConfig(role: string): { label: string; badge: string } {
  switch (role) {
    case 'B':
    case 'MEMBER':
      return { label: 'Thành viên (Member)', badge: 'B' };
    case 'C':
    case 'DESIGNER':
      return { label: 'Thành viên (Brand Designer)', badge: 'C' };
    case 'ADMIN':
    case 'Admin':
      return { label: 'Quản trị viên (Admin)', badge: 'Admin' };
    case 'OWNER':
    case 'A':
      return { label: 'Chủ sở hữu (Owner)', badge: 'Owner' };
    default:
      return { label: role, badge: role };
  }
}


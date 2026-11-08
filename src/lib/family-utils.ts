import type { FamilyMember, FamilyState } from '@/schemas/family.schemas';

// Date math mirrors family-hub-api src/core/domain.mjs: plain YYYY-MM-DD in Vietnam time,
// calendar months clamped to the last day of the target month.

export function todayVN(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function daysBetween(date: string, base = todayVN()): number {
  return Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(base + 'T00:00:00Z')) / 86400000);
}

export function addMonths(date: string, months: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const d = new Date(date + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return '';
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const t = Date.parse(date + 'T00:00:00Z');
  return Number.isNaN(t) ? '' : new Date(t + days * 86400000).toISOString().slice(0, 10);
}

export const formatVnd = (n?: number | null) => `${(n || 0).toLocaleString('vi-VN')} ₫`;

export const formatDay = (d?: string | null, empty = '—') => (d ? d.split('-').reverse().join('/') : empty);

export const formatStamp = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—';

export const planLabel = (months: number) => (months === 12 ? '1 năm' : `${months} tháng`);

export function outstanding(s: FamilyState, memberId: string): number {
  const billed = s.invoices.filter((i) => i.memberId === memberId).reduce((a, i) => a + i.amount, 0);
  const paid = s.payments.filter((p) => p.memberId === memberId).reduce((a, p) => a + p.amount, 0);
  return billed - paid;
}

export function freeSeats(s: FamilyState, familyId: string): number {
  const f = s.families.find((f) => f.id === familyId);
  if (!f) return 0;
  return f.capacity - s.members.filter((m) => m.familyId === familyId && m.status === 'active').length;
}

export interface AttentionRow extends FamilyMember {
  debt: number;
  remaining: number;
  paymentLate: boolean;
}

/** Same rule as the bot: active plans within 7 days (or overdue), or anything with debt. */
export function attention(s: FamilyState, base = todayVN()): AttentionRow[] {
  return s.members
    .filter((m) => (m.status === 'active' && daysBetween(m.expires, base) <= 7) || outstanding(s, m.id) > 0)
    .map((m) => {
      const debt = outstanding(s, m.id);
      return {
        ...m,
        debt,
        remaining: daysBetween(m.expires, base),
        paymentLate: debt > 0 && !!m.promise && m.promise < base,
      };
    })
    .sort((a, b) => Number(b.paymentLate) - Number(a.paymentLate) || a.remaining - b.remaining);
}

export function expiryLabel(m: FamilyMember, base = todayVN()) {
  if (m.status === 'ended') return { label: 'Đã kết thúc', variant: 'secondary' as const };
  const d = daysBetween(m.expires, base);
  if (d < 0) return { label: `Quá hạn ${-d} ngày`, variant: 'destructive' as const };
  if (d === 0) return { label: 'Hết hạn hôm nay', variant: 'destructive' as const };
  if (d <= 7) return { label: `Còn ${d} ngày`, variant: 'warning' as const };
  return { label: `Còn ${d} ngày`, variant: 'success' as const };
}

/** Reminder text to send the customer through their own channel (same wording as the bot). */
export function customerReminder(s: FamilyState, m: FamilyMember): string {
  const c = s.customers.find((c) => c.id === m.customerId);
  const debt = outstanding(s, m.id);
  const service = s.families.find((f) => f.id === m.familyId)?.service || 'YouTube';
  const debtText =
    debt > 0 ? ` Hiện còn ${formatVnd(debt)} chưa thanh toán${m.promise ? ', hẹn ngày ' + formatDay(m.promise) : ''}.` : '';
  return `Chào ${c?.name ?? 'bạn'}, gói ${service} Premium của email ${m.email} có hạn đến ${formatDay(m.expires)}.${debtText} Bạn phản hồi giúp mình nhé.`;
}

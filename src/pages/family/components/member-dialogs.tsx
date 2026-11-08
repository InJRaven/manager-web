import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Copy, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QuickMoneyInput } from '@/components/ui/quick-money-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  addDays,
  addMonths,
  customerReminder,
  formatDay,
  formatStamp,
  formatVnd,
  freeSeats,
  outstanding,
  planLabel,
  todayVN,
} from '@/lib/family-utils';
import { useFamilyActionMutation } from '@/queries/family.mutations';
import {
  FamilyMember,
  FamilyState,
  PLAN_MONTHS,
  SALES_CHANNELS,
  SalesChannel,
} from '@/schemas/family.schemas';
import { Field } from './field';

// ==================== Add customer ====================

export function AddCustomerDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (customerId: string) => void;
}) {
  const action = useFamilyActionMutation();
  const [name, setName] = useState('');
  const [channel, setChannel] = useState<SalesChannel>('Zalo');
  const [contact, setContact] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setChannel('Zalo');
      setContact('');
    }
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    action.mutate(
      { action: { type: 'customer', name, channel, contact }, success: `Đã thêm khách ${name}` },
      {
        onSuccess: ({ resultId }) => {
          onOpenChange(false);
          if (resultId) onCreated?.(resultId);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Thêm khách hàng</DialogTitle>
            <DialogDescription>Khách mua qua một kênh bán; lời nhắc sẽ được soạn để bạn gửi qua kênh đó.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Field label="Tên khách" htmlFor="customerName">
              <Input id="customerName" value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Kênh bán">
                <Select value={channel} onValueChange={(v) => setChannel(v as SalesChannel)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SALES_CHANNELS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Liên hệ" htmlFor="customerContact">
                <Input
                  id="customerContact"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="SĐT Zalo, @username, link FB"
                  required
                  maxLength={200}
                />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" disabled={action.isPending}>
              {action.isPending ? 'Đang lưu...' : 'Lưu khách'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ==================== Add plan (member) ====================

export function AddMemberDialog({
  open,
  onOpenChange,
  state,
  defaultFamilyId,
  defaultCustomerId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: FamilyState;
  defaultFamilyId?: string;
  defaultCustomerId?: string;
}) {
  const action = useFamilyActionMutation();
  const [customerId, setCustomerId] = useState('');
  const [familyId, setFamilyId] = useState('');
  const [email, setEmail] = useState('');
  const [start, setStart] = useState(todayVN());
  const [months, setMonths] = useState('1');
  const [amount, setAmount] = useState<number | undefined>();
  const [paid, setPaid] = useState<number | undefined>(0);
  const [customerOpen, setCustomerOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setCustomerId(defaultCustomerId ?? '');
      setFamilyId(defaultFamilyId ?? '');
      setEmail('');
      setStart(todayVN());
      setMonths('1');
      setAmount(undefined);
      setPaid(0);
    }
  }, [open, defaultFamilyId, defaultCustomerId]);

  const openFamilies = state.families.filter((f) => freeSeats(state, f.id) > 0 || f.id === familyId);
  const expires = addMonths(start, Number(months));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    action.mutate(
      {
        action: {
          type: 'member',
          customerId,
          familyId,
          email,
          start,
          months: Number(months),
          amount: amount ?? 0,
          paid: paid ?? 0,
        },
        success: `Đã thêm gói cho ${email}`,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <form onSubmit={submit}>
            <DialogHeader>
              <DialogTitle>Thêm gói cho khách</DialogTitle>
              <DialogDescription>Ngày hết hạn tính theo tháng lịch; tháng thiếu ngày sẽ lấy ngày cuối tháng.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <Field label="Khách hàng">
                <div className="flex gap-2">
                  <Select value={customerId} onValueChange={setCustomerId}>
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Chọn khách hàng" />
                    </SelectTrigger>
                    <SelectContent>
                      {state.customers.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name} · {c.channel} · {c.contact}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button type="button" variant="outline" onClick={() => setCustomerOpen(true)}>
                    <UserPlus className="size-4" /> Khách mới
                  </Button>
                </div>
              </Field>
              <Field label="Family">
                <Select value={familyId} onValueChange={setFamilyId}>
                  <SelectTrigger>
                    <SelectValue placeholder={openFamilies.length ? 'Chọn family còn chỗ' : 'Không còn family trống chỗ'} />
                  </SelectTrigger>
                  <SelectContent>
                    {openFamilies.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name} · {f.service} · trống {freeSeats(state, f.id)}/{f.capacity}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Email member" htmlFor="memberEmail">
                <Input
                  id="memberEmail"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="khach@gmail.com"
                  required
                />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Ngày bắt đầu" htmlFor="memberStart">
                  <Input id="memberStart" type="date" value={start} onChange={(e) => setStart(e.target.value)} required />
                </Field>
                <Field label="Thời hạn" hint={expires && `Hết hạn: ${formatDay(expires)}`}>
                  <Select value={months} onValueChange={setMonths}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PLAN_MONTHS.map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {planLabel(n)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Giá gói" htmlFor="memberAmount">
                  <QuickMoneyInput id="memberAmount" value={amount} onChange={setAmount} showHelper={false} />
                </Field>
                <Field label="Đã nhận" htmlFor="memberPaid" hint="Nhập 0 nếu cho dùng trước.">
                  <QuickMoneyInput id="memberPaid" value={paid} onChange={setPaid} showHelper={false} />
                </Field>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Huỷ
              </Button>
              <Button type="submit" disabled={action.isPending || !customerId || !familyId}>
                {action.isPending ? 'Đang lưu...' : 'Lưu gói'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AddCustomerDialog open={customerOpen} onOpenChange={setCustomerOpen} onCreated={setCustomerId} />
    </>
  );
}

// ==================== Actions on one member ====================

export type MemberActionKind = 'renew' | 'payment' | 'promise' | 'reminded' | 'snooze' | 'move' | 'end';

const ACTION_TITLES: Record<MemberActionKind, string> = {
  renew: 'Gia hạn gói',
  payment: 'Ghi nhận tiền',
  promise: 'Hẹn thanh toán',
  reminded: 'Nhắc khách',
  snooze: 'Hẹn xử lí',
  move: 'Chuyển family',
  end: 'Kết thúc dịch vụ',
};

export function MemberActionDialog({
  kind,
  member,
  state,
  onClose,
}: {
  kind: MemberActionKind | null;
  member: FamilyMember | null;
  state: FamilyState;
  onClose: () => void;
}) {
  const action = useFamilyActionMutation();
  const today = todayVN();
  const debt = member ? outstanding(state, member.id) : 0;
  const renewBase = member && member.expires > today ? member.expires : today;

  const [months, setMonths] = useState('1');
  const [base, setBase] = useState(renewBase);
  const [amount, setAmount] = useState<number | undefined>();
  const [paid, setPaid] = useState<number | undefined>(0);
  const [date, setDate] = useState('');
  const [familyId, setFamilyId] = useState('');
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    if (!kind || !member) return;
    setMonths('1');
    setBase(renewBase);
    setAmount(kind === 'payment' ? debt : undefined);
    setPaid(0);
    setDate('');
    setFamilyId('');
    setRemoved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, member?.id]);

  const reminderText = useMemo(() => (member ? customerReminder(state, member) : ''), [state, member]);

  if (!kind || !member) return null;
  const customer = state.customers.find((c) => c.id === member.customerId);
  const targets = state.families.filter((f) => f.id !== member.familyId && freeSeats(state, f.id) > 0);
  const newExpiry = addMonths(base, Number(months));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const id = member.id;
    const done = { onSuccess: onClose };
    switch (kind) {
      case 'renew':
        return action.mutate(
          {
            action: { type: 'renew', id, months: Number(months), base, amount: amount ?? 0, paid: paid ?? 0 },
            success: `Đã gia hạn đến ${formatDay(newExpiry)}`,
          },
          done,
        );
      case 'payment':
        return action.mutate({ action: { type: 'payment', id, amount: amount ?? 0 }, success: 'Đã ghi nhận tiền' }, done);
      case 'promise':
        return action.mutate({ action: { type: 'promise', id, date }, success: 'Đã lưu hẹn thanh toán' }, done);
      case 'reminded':
        return action.mutate({ action: { type: 'reminded', id }, success: 'Đã ghi nhận nhắc khách' }, done);
      case 'snooze':
        return action.mutate({ action: { type: 'snooze', id, date }, success: 'Đã hẹn xử lí' }, done);
      case 'move':
        return action.mutate({ action: { type: 'move', id, familyId }, success: 'Đã chuyển family' }, done);
      case 'end':
        return action.mutate({ action: { type: 'end', id, removed: true }, success: 'Đã kết thúc dịch vụ' }, done);
    }
  };

  const canSubmit =
    (kind === 'payment' && (amount ?? 0) > 0 && (amount ?? 0) <= debt) ||
    (kind === 'renew' && !!newExpiry && newExpiry > member.expires) ||
    ((kind === 'promise' || kind === 'snooze') && !!date) ||
    (kind === 'move' && !!familyId) ||
    (kind === 'end' && removed) ||
    kind === 'reminded';

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{ACTION_TITLES[kind]}</DialogTitle>
            <DialogDescription>
              {customer?.name} · {member.email} · hết hạn {formatDay(member.expires)} · còn thiếu {formatVnd(debt)}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            {kind === 'renew' && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Tính từ ngày" htmlFor="renewBase" hint="Mặc định từ hạn cũ nếu còn hạn, từ hôm nay nếu đã quá hạn.">
                    <Input id="renewBase" type="date" value={base} onChange={(e) => setBase(e.target.value)} required />
                  </Field>
                  <Field label="Thời hạn" hint={newExpiry && `Hạn mới: ${formatDay(newExpiry)}`}>
                    <Select value={months} onValueChange={setMonths}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PLAN_MONTHS.map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {planLabel(n)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <Field label="Giá gia hạn" htmlFor="renewAmount">
                    <QuickMoneyInput id="renewAmount" value={amount} onChange={setAmount} showHelper={false} />
                  </Field>
                  <Field label="Đã nhận" htmlFor="renewPaid" hint="Nhập 0 để cho dùng trước rồi Hẹn thanh toán.">
                    <QuickMoneyInput id="renewPaid" value={paid} onChange={setPaid} showHelper={false} />
                  </Field>
                </div>
              </>
            )}

            {kind === 'payment' && (
              <Field label="Số tiền thu" htmlFor="payAmount" hint={`Tối đa ${formatVnd(debt)}. Trả đủ sẽ tự xoá ngày hẹn.`}>
                <QuickMoneyInput id="payAmount" value={amount} onChange={setAmount} allowZero={false} showHelper={false} />
              </Field>
            )}

            {kind === 'promise' && (
              <Field label="Ngày khách hẹn trả" htmlFor="promiseDate" hint="Không làm thay đổi hạn sử dụng.">
                <Input id="promiseDate" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} required />
              </Field>
            )}

            {kind === 'snooze' && (
              <Field label="Tạm dừng thông báo đến" htmlFor="snoozeDate" hint="Việc vẫn hiện trên web.">
                <Input
                  id="snoozeDate"
                  type="date"
                  min={addDays(today, 1)}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </Field>
            )}

            {kind === 'reminded' && (
              <>
                <Field label="Lời nhắc để gửi qua kênh của khách">
                  <Textarea value={reminderText} readOnly rows={4} />
                </Field>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => navigator.clipboard.writeText(reminderText).then(() => toast.success('Đã sao chép'))}
                >
                  <Copy className="size-4" /> Sao chép
                </Button>
                <p className="text-xs text-muted-foreground">
                  Lần nhắc gần nhất: {formatStamp(member.lastReminded)}. Ghi nhận chỉ lưu lịch sử, member vẫn nằm trong danh sách cần xử lí.
                </p>
              </>
            )}

            {kind === 'move' && (
              <Field label="Family đích" hint="Hệ thống chỉ ghi nhận; hãy tự thao tác trên Google Family.">
                <Select value={familyId} onValueChange={setFamilyId}>
                  <SelectTrigger>
                    <SelectValue placeholder={targets.length ? 'Chọn family còn chỗ' : 'Không còn family trống chỗ'} />
                  </SelectTrigger>
                  <SelectContent>
                    {targets.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name} · {f.service} · trống {freeSeats(state, f.id)}/{f.capacity}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}

            {kind === 'end' && (
              <div className="flex items-start gap-2">
                <Checkbox id="removed" checked={removed} onCheckedChange={(c) => setRemoved(Boolean(c))} />
                <Label htmlFor="removed" className="text-sm leading-snug cursor-pointer">
                  Tôi đã gỡ {member.email} khỏi Google Family. Chỗ sẽ được giải phóng; công nợ còn lại vẫn giữ.
                </Label>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Huỷ
            </Button>
            <Button
              type="submit"
              variant={kind === 'end' ? 'destructive' : 'primary'}
              disabled={action.isPending || !canSubmit}
            >
              {action.isPending ? 'Đang lưu...' : kind === 'reminded' ? 'Đánh dấu đã nhắc' : 'Xác nhận'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ==================== History ====================

export function MemberHistoryDialog({
  member,
  state,
  onClose,
}: {
  member: FamilyMember | null;
  state: FamilyState;
  onClose: () => void;
}) {
  if (!member) return null;
  const events = state.events.filter((e) => e.memberId === member.id);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Lịch sử · {member.email}</DialogTitle>
          <DialogDescription>
            Bắt đầu {formatDay(member.start)} · hết hạn {formatDay(member.expires)} · còn thiếu{' '}
            {formatVnd(outstanding(state, member.id))}
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-96 overflow-y-auto divide-y divide-border text-sm">
          {events.length === 0 && <li className="py-3 text-muted-foreground">Chưa có hoạt động.</li>}
          {events.map((e) => (
            <li key={e.id} className="py-2.5">
              <div className="text-foreground">{e.message}</div>
              <div className="text-xs text-muted-foreground">
                {formatStamp(e.at)}
                {e.by && ` · ${e.by}`}
              </div>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

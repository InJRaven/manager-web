import { FormEvent, useEffect, useState } from 'react';
import { Copy, Eye } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { usePermission } from '@/hooks/use-permission';
import { parseApiError } from '@/lib/api-error';
import { addDays, formatDay, todayVN } from '@/lib/family-utils';
import { useRemoteBrowserStatusQuery } from '@/queries/family.queries';
import {
  useFamilyActionMutation,
  useOpenRemoteBrowserMutation,
  useRevealFamilySecretMutation,
} from '@/queries/family.mutations';
import {
  FAMILY_SERVICES,
  FamilyGroup,
  FamilySecret,
  FamilyService,
} from '@/schemas/family.schemas';
import { Field } from './field';
import { OtpPanel } from './otp-panel';

// ==================== Add family ====================

export function AddFamilyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const action = useFamilyActionMutation();
  const { canFamilySecret } = usePermission();
  const [owner, setOwner] = useState('');
  const [service, setService] = useState<FamilyService>('YouTube');
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('5');
  const [password, setPassword] = useState('');
  const [twofa, setTwofa] = useState('');

  useEffect(() => {
    if (open) {
      setOwner('');
      setService('YouTube');
      setName('');
      setCapacity('5');
      setPassword('');
      setTwofa('');
    }
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const withAccount = canFamilySecret && (password || twofa);
    action.mutate(
      {
        action: {
          type: 'family',
          owner,
          service,
          capacity: Number(capacity),
          ...(name ? { name } : {}),
          ...(withAccount ? { account: [owner, password, twofa].join('\n') } : {}),
        },
        success: `Đã thêm family ${name || owner.split('@')[0]}`,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Thêm family</DialogTitle>
            <DialogDescription>Chỉ cần email chủ nhóm. Tên mặc định là phần trước @, 5 chỗ dành cho member.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2">
                <Field label="Email chủ family" htmlFor="familyOwner">
                  <Input id="familyOwner" type="email" value={owner} onChange={(e) => setOwner(e.target.value)} required />
                </Field>
              </div>
              <Field label="Dịch vụ">
                <Select value={service} onValueChange={(v) => setService(v as FamilyService)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FAMILY_SERVICES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Collapsible>
              <CollapsibleTrigger asChild>
                <Button type="button" variant="ghost" size="sm" className="px-0 text-primary">
                  Thông tin bổ sung
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="space-y-4 pt-2">
                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-2">
                    <Field label="Tên family" htmlFor="familyName">
                      <Input id="familyName" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
                    </Field>
                  </div>
                  <Field label="Số chỗ member" htmlFor="familyCapacity">
                    <Input
                      id="familyCapacity"
                      type="number"
                      min={1}
                      max={20}
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                    />
                  </Field>
                </div>
                {canFamilySecret && (
                  <div className="grid grid-cols-2 gap-4">
                    <Field label="Pass" htmlFor="familyPass">
                      <Input
                        id="familyPass"
                        type="password"
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </Field>
                    <Field label="2FA (khóa hoặc mã dự phòng)" htmlFor="familyTwofa">
                      <Input id="familyTwofa" autoComplete="off" value={twofa} onChange={(e) => setTwofa(e.target.value)} />
                    </Field>
                  </div>
                )}
              </CollapsibleContent>
            </Collapsible>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Huỷ
            </Button>
            <Button type="submit" disabled={action.isPending || (!!(password || twofa) && !(password && twofa))}>
              {action.isPending ? 'Đang lưu...' : 'Xác nhận lưu'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ==================== Owner billing / renewal ====================

export type FamilyActionKind = 'billing' | 'renewed' | 'account' | 'secret' | 'google';

export function FamilyBillingDialog({ family, onClose }: { family: FamilyGroup; onClose: () => void }) {
  const action = useFamilyActionMutation();
  const [renewalDate, setRenewalDate] = useState(family.billing?.renewalDate ?? '');
  const [method, setMethod] = useState<'MoMo' | 'Visa'>(family.billing?.method ?? 'MoMo');
  const [last4, setLast4] = useState(family.billing?.last4 ?? '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    action.mutate(
      { action: { type: 'familyBilling', id: family.id, renewalDate, method, last4 }, success: 'Đã cập nhật thanh toán chủ family' },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Thanh toán chủ family · {family.name}</DialogTitle>
            <DialogDescription>Chỉ ghi nhận thông tin; hệ thống không thực hiện thu tiền.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Field label="Ngày gia hạn tiếp theo" htmlFor="billingDate">
              <Input id="billingDate" type="date" value={renewalDate} onChange={(e) => setRenewalDate(e.target.value)} required />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Phương thức">
                <Select value={method} onValueChange={(v) => setMethod(v as 'MoMo' | 'Visa')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="MoMo">MoMo</SelectItem>
                    <SelectItem value="Visa">Visa</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field label="4 số cuối" htmlFor="billingLast4">
                <Input
                  id="billingLast4"
                  inputMode="numeric"
                  value={last4}
                  onChange={(e) => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  required
                  className="font-mono"
                />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Huỷ
            </Button>
            <Button type="submit" disabled={action.isPending || last4.length !== 4}>
              {action.isPending ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FamilyRenewedDialog({ family, onClose }: { family: FamilyGroup; onClose: () => void }) {
  const action = useFamilyActionMutation();
  const [renewalDate, setRenewalDate] = useState('');
  const min = [addDays(todayVN(), 1), addDays(family.billing?.renewalDate ?? '', 1)].sort().pop();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    action.mutate(
      { action: { type: 'familyRenewed', id: family.id, renewalDate }, success: 'Đã ghi nhận gia hạn family' },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Đã gia hạn family · {family.name}</DialogTitle>
            <DialogDescription>
              Kỳ hiện tại: {formatDay(family.billing?.renewalDate)}. Nhập ngày kỳ tiếp theo để dừng nhắc kỳ cũ.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Field label="Kỳ gia hạn tiếp theo" htmlFor="renewedDate">
              <Input
                id="renewedDate"
                type="date"
                min={min}
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                required
              />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Huỷ
            </Button>
            <Button type="submit" disabled={action.isPending || !renewalDate}>
              {action.isPending ? 'Đang lưu...' : 'Xác nhận'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ==================== Mail / Pass / 2FA ====================

export function FamilyAccountDialog({ family, onClose }: { family: FamilyGroup; onClose: () => void }) {
  const action = useFamilyActionMutation();
  const [owner, setOwner] = useState(family.owner);
  const [password, setPassword] = useState('');
  const [twofa, setTwofa] = useState('');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    action.mutate(
      { action: { type: 'familyAccount', id: family.id, owner, password, twofa }, success: 'Đã lưu Mail / Pass / 2FA' },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>Mail · Pass · 2FA · {family.name}</DialogTitle>
            <DialogDescription>
              Lưu mã hóa AES-256-GCM. {family.hasCredentials ? 'Lưu mới sẽ thay thế thông tin cũ.' : 'Family chưa có Pass / 2FA.'}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Field label="Mail" htmlFor="accOwner">
              <Input id="accOwner" type="email" value={owner} onChange={(e) => setOwner(e.target.value)} required />
            </Field>
            <Field label="Pass" htmlFor="accPass">
              <Input
                id="accPass"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                maxLength={500}
              />
            </Field>
            <Field label="2FA" htmlFor="accTwofa" hint="Khóa TOTP (Base32) hoặc mã dự phòng; lưu nguyên nội dung.">
              <Textarea id="accTwofa" value={twofa} onChange={(e) => setTwofa(e.target.value)} required rows={2} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Huỷ
            </Button>
            <Button type="submit" disabled={action.isPending}>
              {action.isPending ? 'Đang lưu...' : 'Lưu tài khoản'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SecretRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 text-xs text-muted-foreground">{label}</span>
      <code className="flex-1 truncate rounded bg-muted px-2 py-1.5 font-mono text-sm">{value}</code>
      <Button
        type="button"
        variant="outline"
        size="sm"
        mode="icon"
        onClick={() => navigator.clipboard.writeText(value).then(() => toast.success(`Đã sao chép ${label}`))}
      >
        <Copy className="size-3.5" />
      </Button>
    </div>
  );
}

const SECRET_VISIBLE_SECONDS = 60;

/** Reveals Pass / 2FA after a fresh Telegram OTP; hides itself after 60 seconds. */
export function FamilySecretDialog({ family, onClose }: { family: FamilyGroup; onClose: () => void }) {
  const reveal = useRevealFamilySecretMutation();
  const [secret, setSecret] = useState<FamilySecret | null>(null);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (!secret) return;
    if (left <= 0) {
      setSecret(null);
      return;
    }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [secret, left]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="size-5" /> Tài khoản đã lưu · {family.name}
          </DialogTitle>
          <DialogDescription>Mỗi lần xem cần một OTP mới gắn với family và phiên hiện tại.</DialogDescription>
        </DialogHeader>
        <div className="py-2">
          {secret ? (
            <div className="space-y-2">
              <SecretRow label="Mail" value={secret.owner} />
              <SecretRow label="Pass" value={secret.password} />
              <SecretRow label="2FA" value={secret.twofa} />
              <p className="pt-1 text-xs text-muted-foreground">Tự ẩn sau {left} giây.</p>
            </div>
          ) : (
            <OtpPanel
              familyId={family.id}
              description="Mã OTP sẽ được gửi đến Telegram quản trị viên."
              verifyLabel="Xem tài khoản"
              onVerify={async (code) => {
                const data = await reveal.mutateAsync({ id: family.id, code });
                setSecret(data);
                setLeft(SECRET_VISIBLE_SECONDS);
              }}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ==================== Google sign-in on VPS browser ====================

export function GoogleLoginDialog({ family, onClose }: { family: FamilyGroup; onClose: () => void }) {
  const status = useRemoteBrowserStatusQuery(true);
  const open = useOpenRemoteBrowserMutation();
  const [viewer, setViewer] = useState('');
  const [error, setError] = useState('');

  const start = async (code?: string) => {
    const d = await open.mutateAsync({ id: family.id, code });
    setViewer(d.viewerUrl);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={viewer ? 'max-w-[1080px]' : undefined}>
        <DialogHeader>
          <DialogTitle>Đăng nhập Google · {family.owner}</DialogTitle>
          <DialogDescription>
            Google chạy trên trình duyệt của VPS. Google có thể yêu cầu xác minh thêm hoặc từ chối trình duyệt tự động.
          </DialogDescription>
        </DialogHeader>
        {status.isLoading && <p className="text-sm text-muted-foreground">Đang kiểm tra cấu hình...</p>}
        {status.data && !status.data.configured && (
          <p className="text-sm">
            <strong>Chưa kết nối máy chủ trình duyệt.</strong> Cấu hình <code>REMOTE_BROWSER_URL</code> và{' '}
            <code>REMOTE_BROWSER_API_KEY</code> cho family-hub-api (xem remote-browser/README.md).
          </p>
        )}
        {status.data?.configured && !viewer && (
          family.hasCredentials ? (
            <OtpPanel
              familyId={family.id}
              description="Xác minh OTP để dùng tài khoản đã lưu đăng nhập Google trên VPS."
              verifyLabel="Mở Google"
              onVerify={start}
            />
          ) : (
            <div className="space-y-2">
              <Button
                type="button"
                className="w-full"
                disabled={open.isPending}
                onClick={() => start().catch((e) => setError(parseApiError(e, 'Chưa mở được trình duyệt VPS.').message))}
              >
                {open.isPending ? 'Đang mở...' : 'Mở Google và điền email'}
              </Button>
              {error && <p className="text-sm text-destructive">{error}</p>}
            </div>
          )
        )}
        {viewer && (
          <>
            <p className="text-xs text-muted-foreground">Phiên tối đa 15 phút. Đóng cửa sổ sẽ xóa phiên đăng nhập trên VPS.</p>
            <iframe
              className="h-[760px] w-full rounded-md border border-border"
              src={viewer}
              title="Trình duyệt Google trên VPS"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin"
            />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

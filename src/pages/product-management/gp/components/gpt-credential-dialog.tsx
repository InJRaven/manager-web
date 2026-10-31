import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ScrollText,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { inventoryIdentitiesApi } from '@/pages/inventory/api';
import type { InventoryIdentity } from '@/pages/inventory/types';
import { parseApiError } from '@/lib/api-error';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  identityId: number | null;
  accountCode?: string;
  email?: string;
}

export function GptCredentialDialog({
  open,
  onOpenChange,
  identityId,
  accountCode,
  email,
}: Props) {
  const [data, setData] = useState<InventoryIdentity | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [showTotp, setShowTotp] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !identityId) {
      // ⚠ Do NOT keep passwords in memory after closing. Clear immediately.
      setData(null);
      setError(null);
      setLoading(false);
      setShowPassword(false);
      setShowTotp(false);
      setCopiedField(null);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    inventoryIdentitiesApi
      .detail(identityId)
      .then((res) => {
        if (active) {
          setData(res);
        }
      })
      .catch((err) => {
        if (active) {
          setError(parseApiError(err).message || 'Không thể tải thông tin đăng nhập');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      setData(null);
    };
  }, [open, identityId]);

  const copyToClipboard = (text: string, label: string, fieldKey: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    toast.success(`Đã sao chép ${label}`);
    setTimeout(() => {
      setCopiedField((prev) => (prev === fieldKey ? null : prev));
    }, 2000);
  };

  const hasCredentialKey = Boolean(data && 'credential' in data && data.credential !== undefined);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="border-b border-border pb-3">
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <KeyRound className="size-4" />
            </div>
            <div>
              <DialogTitle className="text-base">
                Thông tin đăng nhập {accountCode ? `· ${accountCode}` : ''}
              </DialogTitle>
              <DialogDescription className="font-mono text-xs text-muted-foreground">
                {email || data?.email || '—'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4 text-xs">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-primary" />
              <span>Đang lấy thông tin đăng nhập…</span>
            </div>
          ) : error ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-destructive">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-0.5">
                <p className="font-semibold">Lỗi tải dữ liệu</p>
                <p className="text-[11px]">{error}</p>
              </div>
            </div>
          ) : !hasCredentialKey ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-dashed border-border bg-muted/40 p-4">
              <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="space-y-1">
                <p className="font-semibold text-foreground">Không có quyền xem thông tin đăng nhập</p>
                <p className="text-[11px] text-muted-foreground">
                  Tài khoản của bạn cần có quyền <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-foreground">inventory:view_credential</code> để xem mật khẩu.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Mật khẩu */}
              <div className="space-y-1.5 rounded-lg border border-border bg-background p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Mật khẩu</span>
                  {data?.credential?.password ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                        onClick={() => setShowPassword(!showPassword)}
                      >
                        {showPassword ? (
                          <>
                            <EyeOff className="mr-1 size-3" /> Ẩn
                          </>
                        ) : (
                          <>
                            <Eye className="mr-1 size-3" /> Hiện
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 gap-1 px-2 text-[11px]"
                        onClick={() =>
                          copyToClipboard(data.credential!.password!, 'mật khẩu', 'password')
                        }
                      >
                        {copiedField === 'password' ? (
                          <Check className="size-3 text-emerald-500" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                        <span>Sao chép</span>
                      </Button>
                    </div>
                  ) : null}
                </div>

                {data?.credential?.password === null ? (
                  <p className="font-medium text-amber-600 dark:text-amber-400">Chưa có mật khẩu</p>
                ) : (
                  <div className="rounded border border-border/60 bg-muted/40 px-2.5 py-1.5 font-mono text-xs">
                    {showPassword ? (
                      <span className="select-all font-semibold tracking-wide text-foreground">
                        {data?.credential?.password}
                      </span>
                    ) : (
                      <span className="tracking-widest text-muted-foreground">••••••••••••</span>
                    )}
                  </div>
                )}
              </div>

              {/* Mã 2FA (TOTP Secret) */}
              <div className="space-y-1.5 rounded-lg border border-border bg-background p-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">Mã 2FA (TOTP secret)</span>
                  {data?.credential?.totpSecret ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-[11px] text-muted-foreground hover:text-foreground"
                        onClick={() => setShowTotp(!showTotp)}
                      >
                        {showTotp ? (
                          <>
                            <EyeOff className="mr-1 size-3" /> Ẩn
                          </>
                        ) : (
                          <>
                            <Eye className="mr-1 size-3" /> Hiện
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-6 gap-1 px-2 text-[11px]"
                        onClick={() =>
                          copyToClipboard(data.credential!.totpSecret!, 'mã 2FA (TOTP)', 'totp')
                        }
                      >
                        {copiedField === 'totp' ? (
                          <Check className="size-3 text-emerald-500" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                        <span>Sao chép</span>
                      </Button>
                    </div>
                  ) : null}
                </div>

                {data?.credential?.totpSecret ? (
                  <div className="rounded border border-border/60 bg-muted/40 px-2.5 py-1.5 font-mono text-xs">
                    {showTotp ? (
                      <span className="select-all font-semibold tracking-wide text-foreground">
                        {data.credential.totpSecret}
                      </span>
                    ) : (
                      <span className="tracking-widest text-muted-foreground">••••••••••••••••</span>
                    )}
                  </div>
                ) : (
                  <p className="text-muted-foreground/60 italic">Không có cấu hình 2FA</p>
                )}
              </div>

              {/* Extra tokens if any */}
              {data?.credential?.recoveryCode && (
                <div className="space-y-1 rounded-lg border border-border bg-background p-3">
                  <span className="font-semibold text-foreground">Mã khôi phục</span>
                  <div className="rounded border border-border/60 bg-muted/40 px-2.5 py-1.5 font-mono text-xs">
                    {data.credential.recoveryCode}
                  </div>
                </div>
              )}

              {/* Security Audit Note */}
              <div className="flex items-center gap-1.5 pt-1 text-[11px] text-muted-foreground">
                <ScrollText className="size-3 shrink-0 text-amber-500" />
                <span>Lượt xem thông tin đăng nhập này đã được ghi log trên máy chủ.</span>
              </div>
            </div>
          )}
        </DialogBody>

        <DialogFooter className="border-t border-border pt-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-xs"
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

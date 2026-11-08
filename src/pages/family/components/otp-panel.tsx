import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { parseApiError } from '@/lib/api-error';
import { useRequestFamilyOtpMutation } from '@/queries/family.mutations';

/**
 * Telegram OTP step for one family. The code is bound server-side to this family and the
 * current admin session; `onVerify` sends it to the endpoint that consumes it.
 */
export function OtpPanel({
  familyId,
  description,
  verifyLabel = 'Xác minh OTP',
  onVerify,
}: {
  familyId: string;
  description: string;
  verifyLabel?: string;
  onVerify: (code: string) => Promise<unknown>;
}) {
  const request = useRequestFamilyOtpMutation();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = () => {
    setError('');
    request.mutate(familyId, {
      onSuccess: () => {
        setSent(true);
        setCode('');
        setCooldown(60);
      },
      onError: (e) => setError(parseApiError(e, 'Không gửi được mã.').message),
    });
  };

  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      await onVerify(code);
    } catch (e) {
      setError(parseApiError(e, 'Không xác minh được.').message);
    } finally {
      setCode('');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{description}</p>
      {sent && (
        <div className="space-y-2">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && code.length === 6 && !busy) {
                e.preventDefault();
                verify();
              }
            }}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000000"
            aria-label="Mã OTP"
            className="font-mono tracking-[0.4em] text-center text-lg"
          />
          <p className="text-xs text-muted-foreground">Mã có hiệu lực 5 phút, dùng một lần, tối đa 5 lần nhập sai.</p>
          <Button type="button" className="w-full" disabled={busy || code.length !== 6} onClick={verify}>
            {busy ? 'Đang xác minh...' : verifyLabel}
          </Button>
        </div>
      )}
      <Button
        type="button"
        variant={sent ? 'outline' : 'primary'}
        className="w-full"
        disabled={request.isPending || cooldown > 0}
        onClick={send}
      >
        <Send className="size-4" />
        {cooldown ? `Gửi lại sau ${cooldown}s` : sent ? 'Gửi mã mới' : 'Gửi OTP đến Telegram'}
      </Button>
      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

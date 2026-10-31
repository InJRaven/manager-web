import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ClipboardPaste, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useDebounce } from '@/hooks/use-debounce';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { parseQuickPaste, type QuickPasteResult } from '../utils';

interface Props {
  id?: string;
  onParsed: (result: QuickPasteResult) => void;
  disabled?: boolean;
  className?: string;
  debounceMs?: number;
}

export function QuickPasteInput({
  id = 'quick-paste-input',
  onParsed,
  disabled,
  className,
  debounceMs = 350,
}: Props) {
  const [text, setText] = useState('');
  const [lastResult, setLastResult] = useState<QuickPasteResult | null>(null);
  const debouncedText = useDebounce(text.trim(), debounceMs);
  const lastProcessedRef = useRef<string>('');
  const onParsedRef = useRef(onParsed);

  useEffect(() => {
    onParsedRef.current = onParsed;
  });

  // Debounced processing for typed input
  useEffect(() => {
    if (!debouncedText) {
      setLastResult(null);
      lastProcessedRef.current = '';
      return;
    }
    if (debouncedText === lastProcessedRef.current) return;

    lastProcessedRef.current = debouncedText;
    const res = parseQuickPaste(debouncedText);
    if (res) {
      setLastResult(res);
      onParsedRef.current(res);
    }
  }, [debouncedText]);

  // Immediate processing when explicitly pasting (Ctrl+V or right-click Paste)
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').trim();
    if (pasted) {
      lastProcessedRef.current = pasted;
      const res = parseQuickPaste(pasted);
      if (res) {
        setLastResult(res);
        onParsedRef.current(res);
      }
    }
  };

  const handleClear = () => {
    setText('');
    setLastResult(null);
    lastProcessedRef.current = '';
  };

  return (
    <div className={cn('space-y-1.5 rounded-lg border border-primary/20 bg-primary/[0.03] p-3', className)}>
      <div className="flex items-center justify-between">
        <Label htmlFor={id} className="flex items-center gap-1.5 text-xs font-semibold text-primary">
          <ClipboardPaste className="size-3.5" /> Dán nhanh (tk|mk|secret)
        </Label>
        <span className="text-[11px] text-muted-foreground">
          Tách theo <code className="font-mono font-bold text-foreground">|</code>, <code className="font-mono font-bold text-foreground">:</code> hoặc tab (copy từ Sheet)
        </span>
      </div>

      <div className="relative">
        <Input
          id={id}
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onPaste={handlePaste}
          placeholder="Dán dòng từ sheet dạng tk|mk|secret vào đây để tự điền các ô…"
          className="h-8 pr-8 font-mono text-xs placeholder:font-sans placeholder:text-muted-foreground/60"
        />
        {text && (
          <button
            type="button"
            aria-label="Xoá ô dán nhanh"
            onClick={handleClear}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {lastResult && (
        <div className="pt-0.5">
          {lastResult.warning ? (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-700 dark:text-amber-400">
              <AlertTriangle className="size-3.5 shrink-0" />
              <span>{lastResult.warning} — đã điền 3 phần đầu, vui lòng kiểm tra lại.</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="size-3.5 shrink-0" />
              <span>
                Đã tách: <strong>{lastResult.email}</strong>
                {lastResult.password && <> · mật khẩu</>}
                {lastResult.totpSecret && <> · 2FA</>}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

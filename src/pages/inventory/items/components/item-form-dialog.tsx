import { useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, AlertTriangle, CheckCircle2, HelpCircle, Info, Loader2, PackagePlus, Pencil, Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { parseApiError } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import { useDebounce } from '@/hooks/use-debounce';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCreateInventoryItemsBulk, useInventoryProducts, useUpdateInventoryItem } from '../../api';
import { ApiErrorBanner, LockedField, LockedFieldsNote } from '../../components/common';
import { CostPriceInput, costPriceToDto, costPriceValueFromApi, type CostPriceValue } from '../../components/cost-price';
import { entries, ITEM_STATUS } from '../../constants';
import type { BulkCreateItemLineDto, BulkCreateItemsDto, InventoryItem, ItemIdentityRef, ItemStatus, UpdateItemDto } from '../../types';
import { computeExpiresAt, formatDateOnly, formatMoney, parseAllItemLines, todayDateOnly, type ParsedItemLine } from '../../utils';


// ── Edit Single Item Schema ───────────────────────────────────────────
const editSchema = z.object({
  title: z.string().max(255, 'Tối đa 255 ký tự'),
  purchasedAt: z.string(),
  durationMonths: z.string().regex(/^\d*$/, 'Chỉ nhập số tháng (số nguyên)'),
  durationLabel: z.string().max(50, 'Tối đa 50 ký tự'),
  expiresAt: z.string(),
  costPrice: z.custom<CostPriceValue>(),
  status: z.custom<ItemStatus>(),
  note: z.string().max(1000, 'Tối đa 1000 ký tự'),
});

type EditFormValues = z.infer<typeof editSchema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null → create mode (bulk / multi-line) */
  item: InventoryItem | null;
  /** Pre-select a product in create mode */
  defaultProductId?: number;
}

const durationLabelFor = (months: number) =>
  months > 0 && months % 12 === 0 ? `${months / 12} năm` : `${months} tháng`;

export function ItemFormDialog({
  open,
  onOpenChange,
  item,
  defaultProductId,
}: Props) {
  const isEdit = item !== null;
  const updateItem = useUpdateInventoryItem();
  const createBulk = useCreateInventoryItemsBulk();
  const { data: products = [] } = useInventoryProducts({ enabled: open });

  // ═════════════════════════════════════════════════════════════════════
  // CREATE MODE (BULK MULTI-LINE IMPORT - SECTION 2c)
  // ═════════════════════════════════════════════════════════════════════
  const [selectedProductId, setSelectedProductId] = useState<number>(defaultProductId ?? 0);
  const [purchasedAt, setPurchasedAt] = useState<string>(todayDateOnly());
  const [durationMonths, setDurationMonths] = useState<string>('');
  const [durationLabel, setDurationLabel] = useState<string>('');
  const [expiresAt, setExpiresAt] = useState<string>('');
  const [status, setStatus] = useState<ItemStatus>('in_stock');
  const [sharedCostPrice, setSharedCostPrice] = useState<CostPriceValue>({
    mode: 'priced',
    amount: '',
  });
  const [note, setNote] = useState<string>('');
  const [rawText, setRawText] = useState<string>('');
  const [customPrices, setCustomPrices] = useState<Record<number, string>>({});
  const [isSubmittingBulk, setIsSubmittingBulk] = useState(false);
  const [bulkApiError, setBulkApiError] = useState<string | null>(null);
  const [serverWarnings, setServerWarnings] = useState<string[]>([]);
  const [failedErrors, setFailedErrors] = useState<Record<number, string>>({});

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isComposingRef = useRef(false);

  // Debounced raw text for parsing preview table (300ms)
  const debouncedText = useDebounce(rawText, 300);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId],
  );
  const setup = selectedProduct?.setup ?? null;
  const hasIdentity = setup?.hasIdentity !== false;

  // Initialize/reset create state when modal opens
  useEffect(() => {
    if (!open) return;
    setBulkApiError(null);
    setServerWarnings([]);
    setFailedErrors({});
    if (!isEdit) {
      const initialProductId =
        defaultProductId ?? (products.length > 0 ? products[0].id : 0);
      setSelectedProductId(initialProductId);

      const prod = products.find((p) => p.id === initialProductId);
      const defaultMonths = prod?.setup?.defaultDurationMonths ?? null;
      const today = todayDateOnly();
      setPurchasedAt(today);

      if (defaultMonths) {
        setDurationMonths(String(defaultMonths));
        setDurationLabel(durationLabelFor(defaultMonths));
        const autoExp = computeExpiresAt(today, defaultMonths);
        setExpiresAt(autoExp ?? '');
      } else {
        setDurationMonths('');
        setDurationLabel('');
        setExpiresAt('');
      }

      setStatus('in_stock');
      setSharedCostPrice({ mode: 'priced', amount: '' });
      setNote('');
      setRawText('');
      setCustomPrices({});
    }
  }, [open, isEdit, defaultProductId, products]);

  // When user changes product in create mode, update duration defaults
  const handleProductChange = (prodId: number) => {
    setSelectedProductId(prodId);
    setFailedErrors({});
    const prod = products.find((p) => p.id === prodId);
    const defaultMonths = prod?.setup?.defaultDurationMonths ?? null;
    if (defaultMonths) {
      setDurationMonths(String(defaultMonths));
      setDurationLabel(durationLabelFor(defaultMonths));
      const autoExp = computeExpiresAt(purchasedAt, defaultMonths);
      setExpiresAt(autoExp ?? '');
    } else {
      setDurationMonths('');
      setDurationLabel('');
      setExpiresAt('');
    }
  };

  // If products finish loading after modal is already open
  useEffect(() => {
    if (!open || isEdit) return;
    if (!selectedProductId && products.length > 0) {
      const targetId = defaultProductId ?? products[0].id;
      handleProductChange(targetId);
    }
  }, [open, isEdit, selectedProductId, products, defaultProductId]);

  // Auto-calculate expiresAt on purchasedAt change
  const handlePurchasedAtChange = (date: string) => {
    setPurchasedAt(date);
    if (durationMonths) {
      const autoExp = computeExpiresAt(date, durationMonths);
      if (autoExp) setExpiresAt(autoExp);
    }
  };

  // Auto-calculate expiresAt on durationMonths change
  const handleDurationMonthsChange = (val: string) => {
    const clean = val.replace(/\D/g, '');
    setDurationMonths(clean);
    const m = Number(clean);
    if (m > 0) {
      setDurationLabel(durationLabelFor(m));
      const autoExp = computeExpiresAt(purchasedAt, m);
      if (autoExp) setExpiresAt(autoExp);
    } else {
      setDurationLabel('');
      setExpiresAt('');
    }
  };

  // Parse lines for preview table
  const parsedLines = useMemo(() => {
    if (!debouncedText.trim()) return [];
    return parseAllItemLines(debouncedText, hasIdentity);
  }, [debouncedText, hasIdentity]);

  // Statistics for badges
  const identityCount = useMemo(
    () => parsedLines.filter((l) => l.mode === 'identity').length,
    [parsedLines],
  );
  const titleCount = useMemo(
    () => parsedLines.filter((l) => l.mode === 'title').length,
    [parsedLines],
  );
  const duplicateEmailsCount = useMemo(
    () => parsedLines.filter((l) => l.isDuplicateEmail).length,
    [parsedLines],
  );
  const warningCount = useMemo(
    () =>
      parsedLines.filter(
        (l) => l.tooManyParts || l.looksLikeEmail || l.isDuplicateEmail,
      ).length,
    [parsedLines],
  );
  const errorCount = useMemo(
    () =>
      parsedLines.filter(
        (l) => l.emailTooLong || (failedErrors[l.lineIndex] !== undefined),
      ).length,
    [parsedLines, failedErrors],
  );

  // Total estimated cost price calculation
  const totalEstimatedCost = useMemo(() => {
    let sum = 0;
    const defaultCostNum =
      sharedCostPrice.mode === 'priced' && sharedCostPrice.amount
        ? Number(sharedCostPrice.amount)
        : 0;

    for (const line of parsedLines) {
      const custom = customPrices[line.lineIndex];
      if (custom !== undefined && custom !== '') {
        const num = Number(custom);
        if (!Number.isNaN(num) && num > 0) sum += num;
      } else {
        sum += defaultCostNum;
      }
    }
    return sum;
  }, [parsedLines, sharedCostPrice, customPrices]);

  const handleCustomPriceChange = (lineIndex: number, val: string) => {
    const clean = val.replace(/\D/g, '');
    setCustomPrices((prev) => ({
      ...prev,
      [lineIndex]: clean,
    }));
  };

  // Submit bulk items
  const handleBulkSubmit = async () => {
    setBulkApiError(null);
    setServerWarnings([]);

    if (!selectedProductId) {
      setBulkApiError('Vui lòng chọn mặt hàng.');
      return;
    }

    // Mức 3: Parse lại từ giá trị thật của ô lúc bấm Lưu
    const currentText = textareaRef.current?.value ?? rawText;
    const finalParsed = parseAllItemLines(currentText, hasIdentity);

    if (finalParsed.length === 0) {
      setBulkApiError('Chưa có dòng nội dung hoặc tài khoản nào để nhập.');
      return;
    }

    if (finalParsed.length > 200) {
      setBulkApiError(
        `Hiện có ${finalParsed.length} dòng. Mỗi lần nhập tối đa 200 dòng, vui lòng chia bớt.`,
      );
      return;
    }

    // Check for client-side blocking errors (e.g. email > 190 chars)
    const tooLong = finalParsed.find((l) => l.emailTooLong);
    if (tooLong) {
      setBulkApiError(
        `Dòng #${tooLong.lineIndex + 1}: Email dài quá 190 ký tự. Vui lòng sửa lại.`,
      );
      return;
    }

    // Compute shared cost price
    let sharedCostNum: number | null = null;
    if (sharedCostPrice.mode === 'priced') {
      sharedCostNum = sharedCostPrice.amount ? Number(sharedCostPrice.amount) : null;
    } else if (sharedCostPrice.mode === 'gifted') {
      sharedCostNum = 0;
    }

    // Build payload lines
    const linesPayload: BulkCreateItemLineDto[] = finalParsed.map((line) => {
      const customPriceStr = customPrices[line.lineIndex];
      const customCostNum =
        customPriceStr !== undefined && customPriceStr !== ''
          ? Number(customPriceStr)
          : undefined;

      if (line.mode === 'identity') {
        return {
          identity: {
            email: line.email!,
            password: line.password,
            totpSecret: line.totpSecret,
          },
          costPrice: customCostNum,
        };
      }
      return {
        title: line.title!,
        costPrice: customCostNum,
      };
    });

    const dto: BulkCreateItemsDto = {
      productId: selectedProductId,
      purchasedAt: purchasedAt || undefined,
      durationMonths: durationMonths ? Number(durationMonths) : undefined,
      durationLabel: durationLabel || undefined,
      expiresAt: expiresAt || undefined,
      costPrice: sharedCostNum,
      status,
      note: note.trim() || undefined,
      lines: linesPayload,
    };

    setIsSubmittingBulk(true);
    try {
      const res = await createBulk.mutateAsync(dto);

      if (res.warnings && res.warnings.length > 0) {
        setServerWarnings(res.warnings);
      }

      if (!res.failed || res.failed.length === 0) {
        // All lines succeeded!
        toast.success(`Đã nhập thành công ${res.created} món vào kho.`);
        onOpenChange(false);
      } else {
        // Some or all lines failed!
        // ⚠⚠ PHẢI XOÁ DÒNG ĐÃ TẠO KHỎI Ô NHẬP, CHỈ GIỮ LẠI DÒNG HỎNG
        const errorMap: Record<number, string> = {};
        const failedLineIndices = new Set<number>();

        for (const f of res.failed) {
          failedLineIndices.add(f.index);
          errorMap[f.index] = f.message;
        }
        setFailedErrors(errorMap);

        // Reconstruct textarea text from failed lines only
        const remainingRawText = res.failed
          .map((f) => finalParsed[f.index]?.rawText ?? '')
          .filter(Boolean)
          .join('\n');

        setRawText(remainingRawText);
        setCustomPrices({});

        toast.warning(
          `Đã tạo ${res.created} món. Còn ${res.failed.length} dòng lỗi, vui lòng kiểm tra lại.`,
        );
      }
    } catch (err) {
      const parsed = parseApiError(err);
      setBulkApiError(parsed.message || 'Lỗi khi nhập hàng.');
    } finally {
      setIsSubmittingBulk(false);
    }
  };

  // ═════════════════════════════════════════════════════════════════════
  // EDIT MODE (SINGLE ITEM)
  // ═════════════════════════════════════════════════════════════════════
  const editForm = useForm<EditFormValues>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      title: '',
      purchasedAt: '',
      durationMonths: '',
      durationLabel: '',
      expiresAt: '',
      costPrice: { mode: 'priced', amount: '' },
      status: 'in_stock',
      note: '',
    },
  });

  useEffect(() => {
    if (!open || !item) return;
    editForm.reset({
      title: item.title ?? '',
      purchasedAt: item.purchasedAt ?? '',
      durationMonths:
        item.durationMonths !== null ? String(item.durationMonths) : '',
      durationLabel: item.durationLabel ?? '',
      expiresAt: item.expiresAt ?? '',
      costPrice: costPriceValueFromApi(item.costPrice),
      status: item.status,
      note: item.note ?? '',
    });
  }, [open, item, editForm]);

  const onEditSubmit = async (values: EditFormValues) => {
    if (!item) return;
    setBulkApiError(null);
    try {
      const dto: UpdateItemDto = {
        title: values.title.trim() || null,
        purchasedAt: values.purchasedAt || null,
        durationMonths: values.durationMonths ? Number(values.durationMonths) : null,
        durationLabel: values.durationLabel.trim() || null,
        expiresAt: values.expiresAt || null,
        status: values.status,
        note: values.note.trim() || null,
        costPrice: costPriceToDto(values.costPrice),
      };
      await updateItem.mutateAsync({ id: item.id, dto });
      toast.success('Đã cập nhật thông tin món hàng.');
      onOpenChange(false);
    } catch (err) {
      const parsed = parseApiError(err);
      setBulkApiError(parsed.message || 'Lỗi khi cập nhật món hàng.');
    }
  };

  // ═════════════════════════════════════════════════════════════════════
  // RENDER: EDIT DIALOG (Clean 2-column layout, NO vertical scroll)
  // ═════════════════════════════════════════════════════════════════════
  if (isEdit) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-3xl w-[95vw] p-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <Pencil className="size-4 text-primary" />
              Chỉnh sửa món hàng:{' '}
              <span className="font-mono text-primary">{item.code}</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Chỉnh sửa các trường thông tin cho phép. Mã món hàng, mặt hàng và
              email không thể thay đổi.
            </DialogDescription>
          </DialogHeader>

          {bulkApiError && (
            <ApiErrorBanner className="mb-2" message={bulkApiError} />
          )}

          <form
            onSubmit={editForm.handleSubmit(onEditSubmit)}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Left Column */}
              <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
                <LockedField label="Mặt hàng">
                  {item.product.name} ({item.product.code})
                </LockedField>
                <LockedField label="Mã món hàng">{item.code}</LockedField>
                {item.identity ? (
                  <LockedField label="Email nguồn">
                    {item.identity.email}
                  </LockedField>
                ) : null}
                <div className="space-y-1">
                  <Label htmlFor="edit-title" className="text-xs font-semibold">
                    Nội dung
                  </Label>
                  <Input
                    id="edit-title"
                    className="h-8 text-xs"
                    placeholder="Nội dung món hàng…"
                    {...editForm.register('title')}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="edit-note" className="text-xs font-semibold">
                    Ghi chú
                  </Label>
                  <Textarea
                    id="edit-note"
                    rows={2}
                    className="resize-none text-xs"
                    placeholder="Ghi chú thêm…"
                    {...editForm.register('note')}
                  />
                </div>
                <LockedFieldsNote />
              </div>

              {/* Right Column */}
              <div className="space-y-3 rounded-lg border border-border/70 bg-muted/20 p-3">
                <div className="space-y-1">
                  <Label
                    htmlFor="edit-purchased"
                    className="text-xs font-semibold"
                  >
                    Ngày nhập
                  </Label>
                  <Controller
                    control={editForm.control}
                    name="purchasedAt"
                    render={({ field }) => (
                      <DatePicker
                        id="edit-purchased"
                        value={field.value}
                        onChange={(d) => {
                          field.onChange(d);
                          const m = editForm.watch('durationMonths');
                          const autoExp = computeExpiresAt(d, m);
                          if (autoExp) editForm.setValue('expiresAt', autoExp);
                        }}
                        clearable
                        className="h-8 text-xs"
                      />
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <Label
                      htmlFor="edit-months"
                      className="text-xs font-semibold"
                    >
                      Thời hạn (tháng)
                    </Label>
                    <Input
                      id="edit-months"
                      className="h-8 font-mono text-xs"
                      placeholder="12"
                      {...editForm.register('durationMonths', {
                        onChange: (e) => {
                          const m = Number(e.target.value);
                          if (m > 0) {
                            editForm.setValue(
                              'durationLabel',
                              durationLabelFor(m),
                            );
                            const pDate = editForm.watch('purchasedAt');
                            const autoExp = computeExpiresAt(pDate, m);
                            if (autoExp)
                              editForm.setValue('expiresAt', autoExp);
                          }
                        },
                      })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="edit-dlabel"
                      className="text-xs font-semibold"
                    >
                      Nhãn thời hạn
                    </Label>
                    <Input
                      id="edit-dlabel"
                      className="h-8 text-xs"
                      placeholder="1 năm"
                      {...editForm.register('durationLabel')}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label
                      htmlFor="edit-expires"
                      className="text-xs font-semibold"
                    >
                      Hạn sử dụng
                    </Label>
                    {Boolean(editForm.watch('durationMonths')) && (
                      <button
                        type="button"
                        onClick={() => {
                          const autoExp = computeExpiresAt(
                            editForm.watch('purchasedAt'),
                            editForm.watch('durationMonths'),
                          );
                          if (autoExp) editForm.setValue('expiresAt', autoExp);
                        }}
                        className="text-[11px] font-medium text-primary hover:underline"
                      >
                        Tự tính (+{editForm.watch('durationMonths')} tháng)
                      </button>
                    )}
                  </div>
                  <Controller
                    control={editForm.control}
                    name="expiresAt"
                    render={({ field }) => (
                      <DatePicker
                        id="edit-expires"
                        value={field.value}
                        onChange={field.onChange}
                        clearable
                        className="h-8 text-xs"
                      />
                    )}
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="edit-status"
                    className="text-xs font-semibold"
                  >
                    Trạng thái
                  </Label>
                  <Controller
                    control={editForm.control}
                    name="status"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger id="edit-status" className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {entries(ITEM_STATUS).map(([k, m]) => (
                            <SelectItem key={k} value={k}>
                              {m.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs font-semibold">
                    Giá vốn (đồng)
                  </Label>
                  <Controller
                    control={editForm.control}
                    name="costPrice"
                    render={({ field }) => (
                      <CostPriceInput
                        value={field.value}
                        onChange={field.onChange}
                        size="sm"
                      />
                    )}
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="mt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                Huỷ
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={editForm.formState.isSubmitting}
              >
                {editForm.formState.isSubmitting ? (
                  <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                ) : null}
                Lưu thay đổi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    );
  }

  // ═════════════════════════════════════════════════════════════════════
  // RENDER: CREATE MODE (HORIZONTAL 2-COLUMN, NO VERTICAL SCROLL AREA)
  // ═════════════════════════════════════════════════════════════════════
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[1300px] w-[96vw] max-h-[92vh] flex flex-col p-5 gap-3">
        {/* Header */}
        <DialogHeader className="mb-1 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DialogTitle className="flex items-center gap-2 text-base font-bold">
              <PackagePlus className="size-5 text-primary" />
              Nhập hàng vào kho (Nhiều dòng)
              <Badge variant="outline" className="border-primary/30 font-mono text-[11px] text-primary">
                Multi-line / Bot format
              </Badge>
            </DialogTitle>
            <span className="text-[11px] text-muted-foreground">
              Dán nhiều tài khoản / nội dung cùng lúc. Hệ thống tự nhận dạng và kiểm tra trước khi lưu.
            </span>
          </div>
        </DialogHeader>

        {/* Global Error Banner */}
        {bulkApiError && <ApiErrorBanner message={bulkApiError} className="shrink-0" />}

        {/* Warnings from server */}
        {serverWarnings.length > 0 && (
          <div className="shrink-0 space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-800 dark:text-amber-300">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              Lưu ý từ hệ thống:
            </div>
            <ul className="list-inside list-disc space-y-0.5 pl-2 text-[11px]">
              {serverWarnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Main 2-Column Body (Fit within viewport, no outer scroll) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 flex-1 min-h-0 overflow-hidden">
          {/* ── LEFT COLUMN (45%): Common parameters + Textarea ── */}
          <div className="lg:col-span-5 flex flex-col gap-2.5 min-h-0">
            {/* Parameters Block */}
            <div className="space-y-2 rounded-lg border border-border/80 bg-muted/20 p-2.5 shrink-0 text-xs">
              <div className="grid grid-cols-2 gap-2">
                {/* Mặt hàng */}
                <div className="space-y-1">
                  <Label htmlFor="bulk-product" className="text-[11px] font-semibold">
                    Mặt hàng <span className="text-destructive">*</span>
                  </Label>
                  <Select
                    value={selectedProductId ? String(selectedProductId) : ''}
                    onValueChange={(v) => handleProductChange(Number(v))}
                  >
                    <SelectTrigger id="bulk-product" className="h-8 text-xs font-medium">
                      <SelectValue placeholder="Chọn mặt hàng…" />
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((p) => (
                        <SelectItem key={p.id} value={String(p.id)}>
                          <span className="font-semibold text-primary">{p.code}</span> — {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Ngày nhập */}
                <div className="space-y-1">
                  <Label htmlFor="bulk-purchased" className="text-[11px] font-semibold">
                    Ngày nhập
                  </Label>
                  <DatePicker
                    id="bulk-purchased"
                    value={purchasedAt}
                    onChange={handlePurchasedAtChange}
                    clearable
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {/* Thời hạn (tháng) */}
                <div className="space-y-1">
                  <Label htmlFor="bulk-months" className="text-[11px] font-semibold">
                    Thời hạn (tháng)
                  </Label>
                  <Input
                    id="bulk-months"
                    value={durationMonths}
                    onChange={(e) => handleDurationMonthsChange(e.target.value)}
                    placeholder="VD: 12"
                    className="h-8 font-mono text-xs"
                  />
                </div>

                {/* Hạn sử dụng */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="bulk-expires" className="text-[11px] font-semibold">
                      Hạn sử dụng
                    </Label>
                    {Boolean(durationMonths) && (
                      <button
                        type="button"
                        onClick={() => {
                          const autoExp = computeExpiresAt(purchasedAt, durationMonths);
                          if (autoExp) setExpiresAt(autoExp);
                        }}
                        className="text-[10px] font-medium text-primary hover:underline"
                      >
                        Tự tính (+{durationMonths} thg)
                      </button>
                    )}
                  </div>
                  <DatePicker
                    id="bulk-expires"
                    value={expiresAt}
                    onChange={setExpiresAt}
                    clearable
                    placeholder="Để trống nếu chưa biết"
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {/* Trạng thái */}
                <div className="space-y-1">
                  <Label htmlFor="bulk-status" className="text-[11px] font-semibold">
                    Trạng thái
                  </Label>
                  <Select
                    value={status}
                    onValueChange={(v) => setStatus(v as ItemStatus)}
                  >
                    <SelectTrigger id="bulk-status" className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {entries(ITEM_STATUS).map(([k, m]) => (
                        <SelectItem key={k} value={k}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Nhãn thời hạn */}
                <div className="space-y-1">
                  <Label htmlFor="bulk-dlabel" className="text-[11px] font-semibold">
                    Nhãn thời hạn
                  </Label>
                  <Input
                    id="bulk-dlabel"
                    value={durationLabel}
                    onChange={(e) => setDurationLabel(e.target.value)}
                    placeholder="1 năm, 1 tháng…"
                    className="h-8 text-xs"
                  />
                </div>
              </div>

              {/* Giá vốn chung */}
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] font-semibold">
                    Giá vốn chung (áp cho MỌI dòng)
                  </Label>
                  <span className="text-[10px] text-muted-foreground">
                    Có thể sửa giá riêng ở bảng xem trước
                  </span>
                </div>
                <CostPriceInput
                  value={sharedCostPrice}
                  onChange={setSharedCostPrice}
                  size="sm"
                />
              </div>
            </div>

            {/* Multi-line Textarea Section */}
            <div className="flex flex-col flex-1 min-h-0 space-y-1">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="bulk-textarea"
                  className="flex items-center gap-1.5 text-xs font-semibold text-primary"
                >
                  {hasIdentity ? 'Nội dung / Tài khoản (mỗi dòng một món)' : 'Nội dung (mỗi dòng một món)'}
                </Label>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {parsedLines.length} dòng hợp lệ
                  </span>
                  {rawText && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawText('');
                        setCustomPrices({});
                        setFailedErrors({});
                      }}
                      className="text-[11px] text-muted-foreground hover:text-destructive flex items-center gap-1"
                    >
                      <Trash2 className="size-3" /> Xoá ô
                    </button>
                  )}
                </div>
              </div>

              <Textarea
                id="bulk-textarea"
                ref={textareaRef}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                onCompositionStart={() => {
                  isComposingRef.current = true;
                }}
                onCompositionEnd={() => {
                  isComposingRef.current = false;
                }}
                autoComplete="off"
                spellCheck={false}
                disabled={!selectedProductId}
                placeholder={
                  hasIdentity
                    ? `Dán danh sách vào đây (mỗi dòng 1 món):\nabc@gmail.com|Pass123|JBSWY3DP\nxyz@gmail.com|Pass456\ndef@gmail.com\nKhoá học Python nâng cao`
                    : `Dán danh sách vào đây (mỗi dòng 1 món):\nKey bản quyền số 1\nKey bản quyền số 2`
                }
                className="flex-1 min-h-[140px] resize-none font-mono text-xs leading-relaxed placeholder:font-sans placeholder:text-muted-foreground/50 border-primary/25 bg-background shadow-inner"
              />

              <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-0.5">
                <span>Tách theo <code className="font-bold text-foreground">|</code>, <code className="font-bold text-foreground">:</code> hoặc tab (copy từ Sheet). Bỏ qua dòng trống.</span>
                <span>Tối đa 200 dòng/lô</span>
              </div>
            </div>
          </div>

          {/* ── RIGHT COLUMN (55%): PREVIEW TABLE ── */}
          <div className="lg:col-span-7 flex flex-col min-h-0 rounded-lg border border-border bg-card/50 overflow-hidden shadow-xs">
            {/* Header bar of preview table */}
            <div className="flex flex-wrap items-center justify-between border-b border-border bg-muted/40 px-3 py-2 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-foreground">
                  XEM TRƯỚC
                </span>
                <Badge variant="outline" className="font-mono text-xs">
                  {parsedLines.length} dòng
                </Badge>
                {identityCount > 0 && (
                  <Badge variant="secondary" className="bg-blue-500/10 text-blue-700 dark:text-blue-400 text-[11px]">
                    {identityCount} tài khoản
                  </Badge>
                )}
                {titleCount > 0 && (
                  <Badge variant="secondary" className="bg-purple-500/10 text-purple-700 dark:text-purple-400 text-[11px]">
                    {titleCount} nội dung
                  </Badge>
                )}
                {duplicateEmailsCount > 0 && (
                  <Badge variant="secondary" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[11px]">
                    {duplicateEmailsCount} trùng email
                  </Badge>
                )}
                {warningCount > 0 && (
                  <Badge variant="secondary" className="bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[11px]">
                    {warningCount} lưu ý
                  </Badge>
                )}
              </div>
              <div className="text-xs font-semibold text-foreground">
                Tổng vốn: <span className="font-mono text-primary font-bold">{formatMoney(totalEstimatedCost)}</span>
              </div>
            </div>

            {/* Table Rows Body (Internal ScrollArea) */}
            <div className="flex-1 min-h-0 overflow-y-auto">
              {parsedLines.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full min-h-[280px] p-6 text-center text-muted-foreground">
                  <div className="rounded-full bg-muted p-3 mb-2">
                    <Info className="size-6 text-muted-foreground/60" />
                  </div>
                  <p className="text-xs font-semibold text-foreground">Chưa có dòng nào để xem trước</p>
                  <p className="text-[11px] text-muted-foreground max-w-sm mt-1">
                    Dán danh sách vào ô bên trái theo định dạng: <code className="font-mono">email|mật_khẩu|2fa</code> hoặc <code className="font-mono">nội_dung</code>. Bảng xem trước sẽ hiển thị tại đây.
                  </p>
                </div>
              ) : (
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-muted/80 backdrop-blur-xs text-[11px] font-semibold text-muted-foreground uppercase border-b border-border">
                    <tr>
                      <th className="py-2 px-2 text-center w-8">#</th>
                      <th className="py-2 px-2 w-20">Loại</th>
                      <th className="py-2 px-2">Nội dung / Email</th>
                      <th className="py-2 px-1 text-center w-10">MK</th>
                      <th className="py-2 px-1 text-center w-10">2FA</th>
                      <th className="py-2 px-2 text-right w-28">Giá vốn (đ)</th>
                      <th className="py-2 px-2 w-32">Lưu ý</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 font-sans">
                    {parsedLines.map((line) => {
                      const serverError = failedErrors[line.lineIndex];
                      const hasLineWarning =
                        line.tooManyParts || line.looksLikeEmail || line.isDuplicateEmail;
                      const hasLineError = line.emailTooLong || Boolean(serverError);

                      return (
                        <tr
                          key={line.id}
                          className={cn(
                            'hover:bg-muted/30 transition-colors',
                            hasLineError
                              ? 'bg-destructive/10'
                              : hasLineWarning
                                ? 'bg-amber-500/5'
                                : undefined,
                          )}
                        >
                          {/* Index */}
                          <td className="py-1.5 px-2 text-center font-mono text-[11px] text-muted-foreground">
                            {line.lineIndex + 1}
                          </td>

                          {/* Mode Badge */}
                          <td className="py-1.5 px-2">
                            {line.mode === 'identity' ? (
                              <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold bg-blue-500/15 text-blue-700 dark:text-blue-300">
                                Tài khoản
                              </span>
                            ) : (
                              <span className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold bg-purple-500/15 text-purple-700 dark:text-purple-300">
                                Nội dung
                              </span>
                            )}
                          </td>

                          {/* Content / Email */}
                          <td className="py-1.5 px-2 font-mono text-xs">
                            {line.mode === 'identity' ? (
                              <span className="font-semibold text-foreground">
                                {line.email}
                              </span>
                            ) : (
                              <span className="text-foreground line-clamp-1" title={line.title}>
                                {line.title}
                              </span>
                            )}
                          </td>

                          {/* Password Indicator (Never print password plain text) */}
                          <td className="py-1.5 px-1 text-center">
                            {line.password ? (
                              <span className="inline-flex items-center rounded px-1 text-[10px] font-medium bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                có
                              </span>
                            ) : (
                              <span className="text-muted-foreground/40 font-mono">—</span>
                            )}
                          </td>

                          {/* 2FA Indicator */}
                          <td className="py-1.5 px-1 text-center">
                            {line.totpSecret ? (
                              <span className="inline-flex items-center rounded px-1 text-[10px] font-medium bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                                có
                              </span>
                            ) : (
                              <span className="text-muted-foreground/40 font-mono">—</span>
                            )}
                          </td>

                          {/* Custom Cost Price per row */}
                          <td className="py-1.5 px-2 text-right">
                            <Input
                              type="text"
                              inputMode="numeric"
                              value={customPrices[line.lineIndex] ?? ''}
                              onChange={(e) => handleCustomPriceChange(line.lineIndex, e.target.value)}
                              placeholder={
                                sharedCostPrice.mode === 'priced'
                                  ? sharedCostPrice.amount || '0'
                                  : sharedCostPrice.mode === 'gifted'
                                    ? '0'
                                    : 'Chưa biết'
                              }
                              className="h-6 w-24 ml-auto text-right font-mono text-[11px] px-1.5 py-0 border-border"
                            />
                          </td>

                          {/* Warning / Error Indicator */}
                          <td className="py-1.5 px-2 text-[11px]">
                            {serverError ? (
                              <span className="flex items-center gap-1 text-destructive font-medium" title={serverError}>
                                <AlertCircle className="size-3.5 shrink-0" />
                                <span className="truncate">{serverError}</span>
                              </span>
                            ) : line.emailTooLong ? (
                              <span className="flex items-center gap-1 text-destructive font-medium">
                                <AlertCircle className="size-3.5 shrink-0" />
                                <span>&gt;190 ký tự</span>
                              </span>
                            ) : line.isDuplicateEmail ? (
                              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium" title="Cùng email xuất hiện nhiều lần trong danh sách">
                                <AlertTriangle className="size-3.5 shrink-0" />
                                <span>Trùng email</span>
                              </span>
                            ) : line.tooManyParts ? (
                              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400" title="Dòng này có >3 phần, lấy 3 phần đầu">
                                <AlertTriangle className="size-3.5 shrink-0" />
                                <span>&gt;3 phần</span>
                              </span>
                            ) : line.looksLikeEmail ? (
                              <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400" title="Trông giống email nhưng sai định dạng nên lưu thành Nội dung">
                                <HelpCircle className="size-3.5 shrink-0" />
                                <span>Lưu nội dung</span>
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-[10px]">
                                <CheckCircle2 className="size-3" /> Hợp lệ
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        {/* Footer (Fixed at bottom) */}
        <DialogFooter className="mt-1 pt-2 border-t border-border flex flex-row items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {parsedLines.length > 0 ? (
              <span>
                Sẵn sàng nhập <strong className="text-foreground">{parsedLines.length}</strong> món vào kho
                {errorCount > 0 ? (
                  <span className="ml-1 text-destructive font-semibold">({errorCount} dòng cần kiểm tra)</span>
                ) : null}
              </span>
            ) : (
              <span>Chưa có món hàng nào để nhập</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmittingBulk}
              onClick={() => onOpenChange(false)}
            >
              Huỷ
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={
                parsedLines.length === 0 ||
                isSubmittingBulk ||
                !selectedProductId ||
                parsedLines.some((l) => l.emailTooLong)
              }
              onClick={handleBulkSubmit}
              className="gap-1.5"
            >
              {isSubmittingBulk ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  Đang nhập {parsedLines.length} món…
                </>
              ) : (
                <>
                  <PackagePlus className="size-3.5" />
                  Nhập {parsedLines.length > 0 ? `${parsedLines.length} món` : ''} vào kho
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
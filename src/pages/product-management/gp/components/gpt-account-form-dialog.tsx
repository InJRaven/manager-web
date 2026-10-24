import { useEffect, useMemo, useState } from 'react';
import { Bot, ExternalLink, Loader2, Pencil, Save } from 'lucide-react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { parseApiError } from '@/lib/api-error';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useInventoryItems, useInventoryProducts } from '@/pages/inventory/api';
import {
  ApiErrorBanner,
  LockedField,
  LockedFieldsNote,
} from '@/pages/inventory/components/common';
import { formatDateOnly } from '@/pages/inventory/utils';
import {
  useCreateGptAccount,
  useGptTypes,
  useUpdateGptAccount,
} from '../api';
import { CodexBadge } from '../shared';
import type { GptAccount, UpdateGptAccountDto } from '../types';

/** Product code of the GPT PLUS line in the catalogue (items must belong to it). */
const GPT_PRODUCT_CODE = 'GP';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null → create */
  account: GptAccount | null;
  onCreated?: (account: GptAccount) => void;
}

export function GptAccountFormDialog({
  open,
  onOpenChange,
  account,
  onCreated,
}: Props) {
  const isEdit = account !== null;
  const create = useCreateGptAccount();
  const update = useUpdateGptAccount();

  const { data: types = [] } = useGptTypes({ enabled: open });
  const { data: products = [] } = useInventoryProducts({ enabled: open && !isEdit });
  const gpProduct = products.find((p) => p.code === GPT_PRODUCT_CODE) ?? null;

  // Only load items that are NOT assigned to any GPT account yet.
  const { data: itemsData, isFetching: itemsLoading } = useInventoryItems(
    {
      page: 1,
      limit: 100,
      productId: gpProduct?.id ?? 0,
      unassigned: true,
      sortBy: 'purchased_at',
      order: 'desc',
    },
    { enabled: open && !isEdit && !!gpProduct },
  );
  const gpItems = gpProduct ? (itemsData?.items ?? []) : [];

  const [itemId, setItemId] = useState('');
  const [gptTypeId, setGptTypeId] = useState('');
  const [orderCode, setOrderCode] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setItemId('');
    setGptTypeId(account ? String(account.type.id) : '');
    setOrderCode(account?.externalOrderCode ?? '');
    setNote(account?.note ?? '');
    setErrors({});
    setApiError(null);
  }, [open, account]);

  // Show active types, plus the current one even if it was hidden later.
  const typeOptions = useMemo(
    () => types.filter((t) => t.isActive || t.id === account?.type.id),
    [types, account?.type.id],
  );
  const selectedType = types.find((t) => String(t.id) === gptTypeId) ?? null;
  const busy = create.isPending || update.isPending;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError(null);
    const errs: Record<string, string> = {};
    if (!isEdit && !itemId) errs.itemId = 'Chọn món hàng đã nhập';
    if (!gptTypeId) errs.gptTypeId = 'Chọn loại GPT';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    const body = {
      gptTypeId: Number(gptTypeId),
      externalOrderCode: orderCode.trim() || null,
      note: note.trim() || null,
    };

    try {
      if (isEdit && account) {
        const dto: UpdateGptAccountDto = {};
        if (body.gptTypeId !== account.type.id) dto.gptTypeId = body.gptTypeId;
        if (body.externalOrderCode !== (account.externalOrderCode ?? null))
          dto.externalOrderCode = body.externalOrderCode;
        if (body.note !== (account.note ?? null)) dto.note = body.note;
        if (Object.keys(dto).length === 0) {
          toast.info('Bạn chưa thay đổi gì.');
          return;
        }
        await update.mutateAsync({ id: account.id, dto });
        toast.success(`Đã cập nhật tài khoản ${account.item.code}`);
      } else {
        const created = await create.mutateAsync({
          itemId: Number(itemId),
          ...body,
        });
        toast.success(`Đã tạo tài khoản GPT ${created.item.code}`);
        onCreated?.(created);
      }
      onOpenChange(false);
    } catch (err) {
      const e = parseApiError(err);
      if (
        e.code === 'DUPLICATE_RESOURCE' ||
        e.code === 'CONFLICT' ||
        e.status === 409 ||
        e.message?.toLowerCase().includes('đã có tài khoản')
      ) {
        setErrors({ itemId: 'Món hàng này đã có tài khoản GPT rồi' });
        return;
      }
      if (e.code === 'GPT_ACCOUNT_WRONG_PRODUCT') {
        setErrors({ itemId: e.message });
        return;
      }
      if (e.code === 'GPT_ACCOUNT_TYPE_TOO_SMALL') {
        setErrors({ gptTypeId: e.message });
        return;
      }
      setApiError(e.message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[92vh] max-w-xl flex-col">
        <DialogHeader className="border-b border-border pb-3">
          <DialogTitle className="flex items-center gap-2 text-base">
            {isEdit ? (
              <>
                <Pencil className="size-4 text-primary" /> Sửa tài khoản{' '}
                <span className="font-mono">{account?.item.code}</span>
              </>
            ) : (
              <>
                <Bot className="size-4 text-primary" /> Thêm tài khoản GPT Plus
              </>
            )}
          </DialogTitle>
          <DialogDescription className="text-xs">
            Gắn một món hàng <strong>đã nhập kho</strong> (mặt hàng GP) với một
            loại GPT để bắt đầu bán chỗ.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="contents">
          <DialogBody className="flex-1 space-y-4 overflow-y-auto py-4">
            <ApiErrorBanner message={apiError} />

            {isEdit && account ? (
              <div className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                <LockedField label="Món hàng nhập">
                  {account.item.code}
                  {account.item.identity && ` · ${account.item.identity.email}`}
                </LockedField>
                <LockedFieldsNote />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="gpt-item" className="text-xs font-semibold">
                  Món hàng đã nhập <span className="text-destructive">*</span>
                </Label>
                <Select value={itemId} onValueChange={setItemId}>
                  <SelectTrigger
                    id="gpt-item"
                    className="h-9 text-xs"
                    aria-invalid={!!errors.itemId || undefined}
                  >
                    <SelectValue
                      placeholder={
                        !gpProduct
                          ? 'Không tìm thấy mặt hàng GP'
                          : itemsLoading
                            ? 'Đang tải danh sách món chưa gắn…'
                            : gpItems.length === 0
                              ? 'Không còn món GP nào chưa gắn'
                              : 'Chọn món GP chưa gắn…'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent className="max-h-72">
                    {gpItems.map((i) => (
                      <SelectItem key={i.id} value={String(i.id)}>
                        <span className="inline-flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-primary">
                            {i.code}
                          </span>
                          <span className="truncate text-xs">
                            {i.identity?.email ?? i.title ?? '—'}
                          </span>
                          {i.purchasedAt && (
                            <span className="text-[10px] text-muted-foreground">
                              {formatDateOnly(i.purchasedAt)}
                            </span>
                          )}
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.itemId ? (
                  <p className="text-[11px] text-destructive">{errors.itemId}</p>
                ) : gpItems.length === 0 && !itemsLoading ? (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400">
                    Chưa có món GPT PLUS nào chưa gắn trong kho.{' '}
                    <Link
                      to={
                        gpProduct
                          ? `/inventory/items?productId=${gpProduct.id}`
                          : '/inventory/items'
                      }
                      className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2 hover:text-amber-700"
                    >
                      Nhập món GPT PLUS ở màn Nhập hàng trước{' '}
                      <ExternalLink className="size-3" />
                    </Link>
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Chỉ hiện món GP <strong>chưa gắn</strong> vào tài khoản nào.
                    Xoá tài khoản sẽ trả món hàng lại danh sách.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="gpt-type" className="text-xs font-semibold">
                Loại GPT <span className="text-destructive">*</span>
              </Label>
              <Select value={gptTypeId} onValueChange={setGptTypeId}>
                <SelectTrigger
                  id="gpt-type"
                  className="h-9 text-xs"
                  aria-invalid={!!errors.gptTypeId || undefined}
                >
                  <SelectValue placeholder="Chọn loại…" />
                </SelectTrigger>
                <SelectContent>
                  {typeOptions.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      <span className="inline-flex items-center gap-2">
                        <span className="text-xs">{t.name}</span>
                        <span className="text-[10px] text-muted-foreground">
                          {t.maxSlots} chỗ
                        </span>
                        {t.hasCodex && <CodexBadge />}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.gptTypeId ? (
                <p className="text-[11px] text-destructive">{errors.gptTypeId}</p>
              ) : (
                selectedType && (
                  <p className="text-[11px] text-muted-foreground">
                    Tối đa <strong>{selectedType.maxSlots}</strong> chỗ.
                  </p>
                )
              )}
            </div>


            <div className="space-y-1.5">
              <Label htmlFor="gpt-order" className="text-xs font-semibold">
                Mã đơn bên ngoài
              </Label>
              <Input
                id="gpt-order"
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value)}
                placeholder="VD: mã đơn workspace Business"
                className="h-9 font-mono text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gpt-note" className="text-xs font-semibold">
                Ghi chú
              </Label>
              <Textarea
                id="gpt-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="resize-none text-xs"
              />
            </div>
          </DialogBody>

          <DialogFooter className="border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Huỷ
            </Button>
            <Button type="submit" size="sm" className="gap-1.5 text-xs" disabled={busy}>
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
              {isEdit ? 'Lưu thay đổi' : 'Tạo tài khoản'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

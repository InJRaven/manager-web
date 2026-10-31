import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/context/auth-context';
import {
  ColumnDef,
  ExpandedState,
  getCoreRowModel,
  getExpandedRowModel,
  PaginationState,
  useReactTable,
} from '@tanstack/react-table';
import {
  AlertTriangle,
  Boxes,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Mail,
  MoreHorizontal,
  RefreshCw,
  Search,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { parseApiError } from '@/lib/api-error';
import { useDebounce } from '@/hooks/use-debounce';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardFooter,
  CardHeader,
  CardTable,
} from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { inventoryIdentitiesApi } from '@/pages/inventory/api';
import { INVENTORY_PERMS } from '@/pages/inventory/constants';
import { InventoryEmptyState } from '@/pages/inventory/components/common';
import { daysUntil, formatDateOnly } from '@/pages/inventory/utils';
import { gptAccountRoute } from '../constants';
import { useGptAccounts, useGptTypes, useUpdateGptAccount } from './api';
import { GptCredentialDialog } from './components/gpt-credential-dialog';
import { GptSlotFormDialog } from './components/gpt-slot-form-dialog';
import { GptTypesDialog } from './components/gpt-types-dialog';
import {
  CodexBadge,
  SlotKindBadge,
  SlotUsageBar,
  SoldPriceDisplay,
  slotCustomerName,
} from './shared';
import type { GptAccount, GptAccountListParams, GptSlot } from './types';

const ALL = 'all';
const UNCLASSIFIED = 'unclassified';

interface AccountSlotsCollapseProps {
  account: GptAccount;
  onEditSlot: (slot: GptSlot) => void;
  onAddSlot: () => void;
  canManageSlots: boolean;
}

function AccountSlotsCollapse({
  account,
  onEditSlot,
  onAddSlot,
  canManageSlots,
}: AccountSlotsCollapseProps) {
  const hasType = Boolean(account.type);
  const slots = account.slots ?? [];
  const maxSlots = account.maxSlots || (hasType ? account.type?.maxSlots ?? 0 : 0);

  if (!hasType) {
    return (
      <div className="bg-muted/15 px-6 py-3 border-y border-border/60">
        <div className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            Tài khoản chưa được gán loại GPT. Hãy chọn <strong>Loại GPT</strong> ở cột Loại trên bảng để kích hoạt các chỗ bán.
          </span>
        </div>
      </div>
    );
  }

  // Map slots by slotNo
  const slotMap = new Map<number, GptSlot>();
  slots.forEach((s) => slotMap.set(s.slotNo, s));

  // Determine slot rows to show: taken slots + empty slots up to maxSlots
  const rows: { slotNo: number; slot: GptSlot | null }[] = [];
  const totalRows = Math.max(maxSlots, slots.length, 1);
  for (let no = 1; no <= totalRows; no++) {
    rows.push({ slotNo: no, slot: slotMap.get(no) ?? null });
  }

  return (
    <div className="bg-muted/20 px-6 py-3.5 border-y border-border/70">
      <div className="flex flex-col gap-2.5">
        {/* Collapse Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="size-4 text-primary" />
            <span className="text-xs font-semibold text-foreground">
              Chi tiết khách hàng theo chỗ ({slots.length}/{maxSlots} chỗ đã bán)
            </span>
            {account.freeSlots > 0 ? (
              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                Còn {account.freeSlots} chỗ trống
              </span>
            ) : (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground border border-border">
                Đã đầy chỗ
              </span>
            )}
          </div>
          {canManageSlots && account.freeSlots > 0 && (
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs gap-1.5 text-primary border-primary/30 hover:bg-primary/10"
              onClick={onAddSlot}
            >
              <UserPlus className="size-3.5" />
              <span>Bán chỗ mới</span>
            </Button>
          )}
        </div>

        {/* Sub-table */}
        <div className="overflow-x-auto rounded-lg border border-border/70 bg-card shadow-2xs">
          <table className="w-full text-xs text-left align-middle">
            <thead className="border-b border-border/60 bg-muted/40 text-[11px] font-medium text-muted-foreground">
              <tr>
                <th className="px-3.5 py-2 w-16">Chỗ</th>
                <th className="px-3.5 py-2">Khách hàng</th>
                <th className="px-3.5 py-2">Liên hệ (Email / SĐT)</th>
                <th className="px-3.5 py-2">Loại chỗ</th>
                <th className="px-3.5 py-2">Giá bán</th>
                <th className="px-3.5 py-2">Hạn dùng</th>
                <th className="px-3.5 py-2">Bảo hành</th>
                <th className="px-3.5 py-2">Ghi chú</th>
                <th className="px-3.5 py-2 text-right w-24">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {rows.map(({ slotNo, slot }) => {
                if (slot) {
                  const name = slotCustomerName(slot) ?? 'Chưa đặt tên';
                  const contact = slot.customer?.phone || slot.customerEmail;
                  return (
                    <tr key={slot.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-3.5 py-2.5 font-mono">
                        <span className="inline-flex items-center justify-center rounded bg-primary/10 text-primary px-1.5 py-0.5 text-[11px] font-bold">
                          #{slot.slotNo}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5 font-medium text-foreground">
                          <User className="size-3.5 text-primary shrink-0" />
                          <span>{name}</span>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-muted-foreground">
                        {contact || '—'}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <SlotKindBadge kind={slot.kind} />
                      </td>
                      <td className="px-3.5 py-2.5">
                        <SoldPriceDisplay value={slot.soldPrice} kind={slot.kind} />
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px]">
                        {slot.expiresAt ? formatDateOnly(slot.expiresAt) : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px]">
                        {slot.warrantyUntil ? formatDateOnly(slot.warrantyUntil) : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-muted-foreground max-w-[150px] truncate" title={slot.note ?? ''}>
                        {slot.note || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {canManageSlots && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 px-2 text-[11px] gap-1 hover:text-primary"
                            onClick={() => onEditSlot(slot)}
                          >
                            <Edit className="size-3" /> Sửa
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                }

                // Empty slot row
                return (
                  <tr key={`empty-${slotNo}`} className="hover:bg-muted/10 opacity-70">
                    <td className="px-3.5 py-2 font-mono text-muted-foreground">
                      <span className="inline-flex items-center justify-center rounded bg-muted text-muted-foreground px-1.5 py-0.5 text-[11px]">
                        #{slotNo}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 italic text-muted-foreground/60" colSpan={7}>
                      Chỗ trống chưa có người dùng
                    </td>
                    <td className="px-3.5 py-2 text-right">
                      {canManageSlots && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-[11px] text-primary hover:text-primary hover:bg-primary/10 gap-1"
                          onClick={onAddSlot}
                        >
                          <UserPlus className="size-3" /> Bán
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/**
 * GPT Plus — SALES panel: who an account's slots were sold to.
 * Rendered as the `GP` tab of the "Quản lý mặt hàng" page (no own route).
 * ⚠ No cost/profit here on purpose (the API doesn't even return cost).
 */
export function GptPlusPanel() {
  const { can } = useAuth();
  const canManageTypes = can(INVENTORY_PERMS.productsManage);
  const canViewCredential = can(INVENTORY_PERMS.viewCredential);
  const canUpdateAccount = can(INVENTORY_PERMS.update);
  const canManageSlots = can(INVENTORY_PERMS.slotsManage);
  const navigate = useNavigate();
  const updateAccount = useUpdateGptAccount();

  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  });
  const [searchInput, setSearchInput] = useState('');
  const search = useDebounce(searchInput.trim(), 350);
  const [typeId, setTypeId] = useState(ALL);
  const [freeOnly, setFreeOnly] = useState(false);
  const [typesOpen, setTypesOpen] = useState(false);
  const [credentialAccount, setCredentialAccount] = useState<GptAccount | null>(null);
  const [slotDialogAccount, setSlotDialogAccount] = useState<GptAccount | null>(null);
  const [editingSlot, setEditingSlot] = useState<GptSlot | null>(null);
  const [updatingTypeId, setUpdatingTypeId] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<ExpandedState>(true);

  const { data: types = [] } = useGptTypes();

  interface CredentialData {
    password: string | null;
    totpSecret: string | null;
  }

  const [credentials, setCredentials] = useState<Record<number, CredentialData | null>>({});
  const [loadingCredIds, setLoadingCredIds] = useState<Record<number, boolean>>({});
  const [revealedPasswordIds, setRevealedPasswordIds] = useState<Record<number, boolean>>({});
  const [revealedTotpIds, setRevealedTotpIds] = useState<Record<number, boolean>>({});
  const [isRevealingAll, setIsRevealingAll] = useState(false);

  const fetchCredential = async (identityId: number): Promise<CredentialData | null> => {
    if (credentials[identityId] !== undefined) {
      return credentials[identityId];
    }
    setLoadingCredIds((prev) => ({ ...prev, [identityId]: true }));
    try {
      const res = await inventoryIdentitiesApi.detail(identityId);
      const cred: CredentialData | null = res.credential
        ? {
            password: res.credential.password ?? null,
            totpSecret: res.credential.totpSecret ?? null,
          }
        : null;
      setCredentials((prev) => ({ ...prev, [identityId]: cred }));
      return cred;
    } catch (err) {
      const e = parseApiError(err);
      toast.error(e.message || 'Không thể tải thông tin đăng nhập');
      return null;
    } finally {
      setLoadingCredIds((prev) => ({ ...prev, [identityId]: false }));
    }
  };

  const handleTogglePassword = async (identityId: number) => {
    if (!revealedPasswordIds[identityId]) {
      await fetchCredential(identityId);
      setRevealedPasswordIds((prev) => ({ ...prev, [identityId]: true }));
    } else {
      setRevealedPasswordIds((prev) => ({ ...prev, [identityId]: false }));
    }
  };

  const handleCopyPassword = async (identityId: number) => {
    const cred = await fetchCredential(identityId);
    if (!cred || !cred.password) {
      toast.info('Tài khoản chưa có mật khẩu');
      return;
    }
    void navigator.clipboard.writeText(cred.password);
    toast.success('Đã sao chép mật khẩu');
  };

  const handleToggleTotp = async (identityId: number) => {
    if (!revealedTotpIds[identityId]) {
      await fetchCredential(identityId);
      setRevealedTotpIds((prev) => ({ ...prev, [identityId]: true }));
    } else {
      setRevealedTotpIds((prev) => ({ ...prev, [identityId]: false }));
    }
  };

  const handleCopyTotp = async (identityId: number) => {
    const cred = await fetchCredential(identityId);
    if (!cred || !cred.totpSecret) {
      toast.info('Tài khoản không có mã 2FA');
      return;
    }
    void navigator.clipboard.writeText(cred.totpSecret);
    toast.success('Đã sao chép mã 2FA (Secret)');
  };

  const handleRevealAllPage = async () => {
    const idsToFetch = items
      .map((item) => item.item.identity?.id)
      .filter((id): id is number => typeof id === 'number' && credentials[id] === undefined);

    setIsRevealingAll(true);
    try {
      for (const id of idsToFetch) {
        await fetchCredential(id);
      }
      const newRevealed: Record<number, boolean> = {};
      items.forEach((item) => {
        const id = item.item.identity?.id;
        if (id) newRevealed[id] = true;
      });
      setRevealedPasswordIds((prev) => ({ ...prev, ...newRevealed }));
      setRevealedTotpIds((prev) => ({ ...prev, ...newRevealed }));
      toast.success('Đã hiển thị mật khẩu và mã 2FA các tài khoản trên trang');
    } finally {
      setIsRevealingAll(false);
    }
  };

  useEffect(() => {
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }, [search, typeId, freeOnly]);

  const handleQuickTypeChange = async (account: GptAccount, newTypeIdStr: string) => {
    const newTypeId = Number(newTypeIdStr);
    if (!newTypeId || newTypeId === account.type?.id) return;
    const targetType = types.find((t) => t.id === newTypeId);
    setUpdatingTypeId(account.id);
    try {
      await updateAccount.mutateAsync({
        id: account.id,
        dto: { gptTypeId: newTypeId },
      });
      toast.success(
        `Đã gán loại "${targetType?.name ?? newTypeIdStr}" cho ${account.item.code}`,
      );
    } catch (err) {
      const e = parseApiError(err);
      toast.error(e.message || 'Không thể đổi loại tài khoản');
    } finally {
      setUpdatingTypeId(null);
    }
  };

  const params = useMemo<GptAccountListParams>(() => {
    const p: GptAccountListParams = {
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
    };
    if (search) p.search = search;
    if (typeId !== ALL && typeId !== UNCLASSIFIED) p.gptTypeId = Number(typeId);
    if (freeOnly) p.hasFreeSlot = true;
    return p;
  }, [pagination, search, typeId, freeOnly]);

  const { data, isLoading, isFetching, refetch } = useGptAccounts(params);
  const rawItems = data?.items ?? [];
  const items = useMemo(() => {
    if (typeId === UNCLASSIFIED) {
      return rawItems.filter((a) => a.type === null);
    }
    return rawItems;
  }, [rawItems, typeId]);
  const meta = data?.meta;
  const hasFilters = Boolean(search) || typeId !== ALL || freeOnly;

  const columns = useMemo<ColumnDef<GptAccount>[]>(
    () => [
      {
        id: 'code',
        header: 'Mã',
        size: 110,
        meta: {
          expandedContent: (account) => (
            <AccountSlotsCollapse
              account={account}
              onEditSlot={(slot) => {
                setEditingSlot(slot);
                setSlotDialogAccount(account);
              }}
              onAddSlot={() => {
                setEditingSlot(null);
                setSlotDialogAccount(account);
              }}
              canManageSlots={canManageSlots}
            />
          ),
        },
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="ghost"
              size="sm"
              mode="icon"
              className="h-6 w-6 text-muted-foreground hover:text-foreground shrink-0 p-0"
              onClick={() => row.toggleExpanded()}
              title={row.getIsExpanded() ? 'Thu gọn danh sách khách hàng' : 'Xem danh sách khách hàng (collapse)'}
            >
              <ChevronDown
                className={cn(
                  'size-3.5 transition-transform duration-200',
                  !row.getIsExpanded() && '-rotate-90',
                )}
              />
            </Button>
            <button
              type="button"
              onClick={() => goDetail(row.original)}
              className="font-mono text-xs font-bold text-foreground hover:text-primary hover:underline cursor-pointer text-left"
              title="Bấm để xem chi tiết tài khoản"
            >
              {row.original.item.code}
            </button>
          </div>
        ),
      },
      {
        id: 'account',
        header: 'Account',
        size: 220,
        cell: ({ row }) => {
          const accountVal = row.original.item.identity?.email;
          const code = row.original.item.code;
          return accountVal ? (
            <div
              className="group flex min-w-0 items-center gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              <User className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate font-mono text-xs text-foreground" title={accountVal}>
                {accountVal}
              </span>
              <button
                type="button"
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity"
                onClick={() => {
                  void navigator.clipboard.writeText(accountVal);
                  toast.success('Đã sao chép account');
                }}
                title="Sao chép account"
              >
                <Copy className="size-3" />
              </button>
            </div>
          ) : (
            <Link
              to={`/inventory/items?search=${encodeURIComponent(code)}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              title="Món hàng chưa gắn account. Bấm để sang màn Nhập hàng gắn account."
            >
              <User className="size-3.5 shrink-0 text-muted-foreground/60" />
              <span>Gắn account ở Nhập hàng</span>
            </Link>
          );
        },
      },
      {
        id: 'password',
        header: 'Mật khẩu',
        size: 155,
        cell: ({ row }) => {
          const idt = row.original.item.identity;
          if (!idt) {
            return <span className="text-xs text-muted-foreground/40">—</span>;
          }
          if (!canViewCredential) {
            return (
              <span className="text-[11px] text-muted-foreground/50 italic" title="Cần quyền inventory:view_credential">
                Không có quyền
              </span>
            );
          }

          const isLoading = loadingCredIds[idt.id];
          const isRevealed = revealedPasswordIds[idt.id];
          const cred = credentials[idt.id];

          if (isRevealed && cred) {
            if (cred.password === null) {
              return (
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <span className="text-[11px] italic text-muted-foreground/70">Chưa có MK</span>
                  <Button
                    variant="ghost"
                    mode="icon"
                    size="sm"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => handleTogglePassword(idt.id)}
                    title="Ẩn"
                  >
                    <EyeOff className="size-3" />
                  </Button>
                </div>
              );
            }
            return (
              <div
                className="flex items-center justify-between gap-1 max-w-[145px]"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="font-mono text-xs select-all truncate text-foreground font-medium" title={cred.password}>
                  {cred.password}
                </span>
                <div className="flex items-center shrink-0">
                  <Button
                    variant="ghost"
                    mode="icon"
                    size="sm"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => handleCopyPassword(idt.id)}
                    title="Sao chép mật khẩu"
                  >
                    <Copy className="size-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    mode="icon"
                    size="sm"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => handleTogglePassword(idt.id)}
                    title="Ẩn mật khẩu"
                  >
                    <EyeOff className="size-3" />
                  </Button>
                </div>
              </div>
            );
          }

          return (
            <div
              className="flex items-center justify-between gap-1 max-w-[145px]"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="font-mono text-xs text-muted-foreground/60 tracking-widest select-none">
                ••••••••
              </span>
              <div className="flex items-center shrink-0">
                <Button
                  variant="ghost"
                  mode="icon"
                  size="sm"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                  onClick={() => handleCopyPassword(idt.id)}
                  disabled={isLoading}
                  title="Sao chép mật khẩu"
                >
                  {isLoading ? <Loader2 className="size-3 animate-spin" /> : <Copy className="size-3" />}
                </Button>
                <Button
                  variant="ghost"
                  mode="icon"
                  size="sm"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                  onClick={() => handleTogglePassword(idt.id)}
                  disabled={isLoading}
                  title="Hiện mật khẩu"
                >
                  {isLoading ? <Loader2 className="size-3 animate-spin" /> : <Eye className="size-3" />}
                </Button>
              </div>
            </div>
          );
        },
      },
      {
        id: 'totp',
        header: 'Mã 2FA (Secret)',
        size: 155,
        cell: ({ row }) => {
          const idt = row.original.item.identity;
          if (!idt) {
            return <span className="text-xs text-muted-foreground/40">—</span>;
          }
          if (!canViewCredential) {
            return <span className="text-[11px] text-muted-foreground/50 italic">—</span>;
          }

          const isLoading = loadingCredIds[idt.id];
          const isRevealed = revealedTotpIds[idt.id];
          const cred = credentials[idt.id];

          if (isRevealed && cred) {
            if (!cred.totpSecret) {
              return (
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <span className="text-[11px] italic text-muted-foreground/70">Không có 2FA</span>
                  <Button
                    variant="ghost"
                    mode="icon"
                    size="sm"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => handleToggleTotp(idt.id)}
                    title="Ẩn"
                  >
                    <EyeOff className="size-3" />
                  </Button>
                </div>
              );
            }
            return (
              <div
                className="flex items-center justify-between gap-1 max-w-[145px]"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="font-mono text-xs select-all truncate text-amber-600 dark:text-amber-400 font-medium" title={cred.totpSecret}>
                  {cred.totpSecret}
                </span>
                <div className="flex items-center shrink-0">
                  <Button
                    variant="ghost"
                    mode="icon"
                    size="sm"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => handleCopyTotp(idt.id)}
                    title="Sao chép mã 2FA"
                  >
                    <Copy className="size-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    mode="icon"
                    size="sm"
                    className="h-6 w-6 text-muted-foreground hover:text-foreground"
                    onClick={() => handleToggleTotp(idt.id)}
                    title="Ẩn mã 2FA"
                  >
                    <EyeOff className="size-3" />
                  </Button>
                </div>
              </div>
            );
          }

          return (
            <div
              className="flex items-center justify-between gap-1 max-w-[145px]"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="font-mono text-xs text-muted-foreground/60 tracking-widest select-none">
                ••••••••
              </span>
              <div className="flex items-center shrink-0">
                <Button
                  variant="ghost"
                  mode="icon"
                  size="sm"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                  onClick={() => handleCopyTotp(idt.id)}
                  disabled={isLoading}
                  title="Sao chép mã 2FA"
                >
                  {isLoading ? <Loader2 className="size-3 animate-spin" /> : <Copy className="size-3" />}
                </Button>
                <Button
                  variant="ghost"
                  mode="icon"
                  size="sm"
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                  onClick={() => handleToggleTotp(idt.id)}
                  disabled={isLoading}
                  title="Hiện mã 2FA"
                >
                  {isLoading ? <Loader2 className="size-3 animate-spin" /> : <Eye className="size-3" />}
                </Button>
              </div>
            </div>
          );
        },
      },
      {
        id: 'type',
        header: () => <div className="text-center font-medium">Loại</div>,
        size: 250,
        meta: {
          headerClassName: 'text-center',
          cellClassName: 'text-center',
        },
        cell: ({ row }) => {
          const account = row.original;
          const t = account.type;
          const isUpdating = updatingTypeId === account.id;

          if (!canUpdateAccount) {
            if (!t) {
              return (
                <div className="flex justify-center">
                  <Badge
                    variant="secondary"
                    appearance="light"
                    size="sm"
                    className="font-normal text-muted-foreground"
                  >
                    Chưa phân loại
                  </Badge>
                </div>
              );
            }
            const name =
              t.name ?? types.find((x) => x.id === t.id)?.name ?? t.code;
            return (
              <div className="flex items-center justify-center gap-1.5 min-w-0">
                <span className="truncate text-xs font-medium">{name}</span>
                {t.hasCodex && <CodexBadge />}
              </div>
            );
          }

          return (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center justify-center mx-auto w-full max-w-[240px]"
            >
              <Select
                value={t ? String(t.id) : ''}
                onValueChange={(val) => handleQuickTypeChange(account, val)}
                disabled={isUpdating}
              >
                <SelectTrigger
                  className={cn(
                    'h-8 w-full text-xs font-medium transition-colors shadow-none whitespace-nowrap',
                    !t
                      ? 'border-dashed border-amber-500/50 bg-amber-500/10 text-amber-700 hover:border-amber-500 hover:bg-amber-500/15 dark:text-amber-300'
                      : 'bg-background hover:border-primary',
                  )}
                  title={!t ? 'Bấm để gán loại GPT ngay' : 'Đổi loại GPT'}
                >
                  {isUpdating ? (
                    <div className="flex items-center justify-center gap-1.5 text-muted-foreground w-full">
                      <Loader2 className="size-3 animate-spin text-primary" />
                      <span>Đang lưu…</span>
                    </div>
                  ) : (
                    <SelectValue placeholder="Chọn loại GPT..." />
                  )}
                </SelectTrigger>
                <SelectContent onClick={(e) => e.stopPropagation()}>
                  {types
                    .filter((item) => item.isActive || item.id === t?.id)
                    .map((item) => (
                      <SelectItem key={item.id} value={String(item.id)}>
                        <div className="flex items-center gap-1.5 whitespace-nowrap min-w-0">
                          <span className="font-medium truncate">{item.name}</span>
                          <span className="text-[10px] text-muted-foreground shrink-0">
                            ({item.maxSlots} chỗ)
                          </span>
                          {item.hasCodex && <CodexBadge />}
                        </div>
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          );
        },
      },
      {
        id: 'slots',
        header: () => <div className="text-center font-medium">Chỗ</div>,
        size: 110,
        meta: {
          headerClassName: 'text-center',
          cellClassName: 'text-center',
        },
        cell: ({ row }) => {
          const account = row.original;
          if (!account.type || account.maxSlots === 0) {
            return <span className="text-xs text-muted-foreground/50">—</span>;
          }

          return (
            <div className="flex flex-col items-center justify-center gap-1 mx-auto min-w-[75px] max-w-[100px]">
              <SlotUsageBar
                used={account.usedSlots}
                max={account.maxSlots}
                compact
              />
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                <strong className="text-foreground">{account.usedSlots}</strong>/{account.maxSlots} chỗ
              </span>
            </div>
          );
        },
      },
      {
        id: 'customers',
        header: 'Khách hàng',
        size: 210,
        cell: ({ row }) => {
          const account = row.original;
          if (!account.type) {
            return <span className="text-xs text-muted-foreground/50">—</span>;
          }

          const slots = account.slots ?? [];

          if (slots.length === 0) {
            return (
              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                <span className="text-xs text-muted-foreground/60 italic">Chưa có khách</span>
                {canManageSlots && account.freeSlots > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-1.5 text-[11px] font-medium text-primary hover:text-primary hover:bg-primary/10 gap-1"
                    onClick={() => {
                      setEditingSlot(null);
                      setSlotDialogAccount(account);
                    }}
                    title="Bán chỗ cho khách"
                  >
                    <UserPlus className="size-3" />
                    <span>Thêm</span>
                  </Button>
                )}
              </div>
            );
          }

          // Single slot account (Plus riêng 1/1)
          if (account.maxSlots === 1) {
            const s = slots[0];
            const name = slotCustomerName(s) ?? 'Chưa đặt tên';
            const contact = s.customer?.phone || s.customerEmail;

            return (
              <div
                className="flex flex-col gap-0.5 min-w-0 max-w-[200px]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSlot(s);
                      setSlotDialogAccount(account);
                    }}
                    className="group inline-flex items-center gap-1.5 text-xs font-semibold text-foreground hover:text-primary transition-colors text-left truncate cursor-pointer"
                    title={`Bấm để xem/sửa thông tin khách ${name}`}
                  >
                    <User className="size-3.5 text-primary shrink-0" />
                    <span className="truncate group-hover:underline">{name}</span>
                  </button>
                  {s.kind === 'warranty' && (
                    <span className="shrink-0 rounded bg-amber-500/10 px-1 py-0.2 text-[9px] font-medium text-amber-600 dark:text-amber-400 border border-amber-500/30">
                      Bảo hành
                    </span>
                  )}
                  {s.kind === 'gift' && (
                    <span className="shrink-0 rounded bg-emerald-500/10 px-1 py-0.2 text-[9px] font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                      Tặng
                    </span>
                  )}
                </div>
                {contact && (
                  <span className="text-[11px] text-muted-foreground truncate font-mono pl-5">
                    {contact}
                  </span>
                )}
              </div>
            );
          }

          // Multi-slot account (e.g. Plus share 5 slots)
          return (
            <div
              className="flex flex-col gap-1 min-w-0 max-w-[210px]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-wrap items-center gap-1">
                {slots.map((s) => {
                  const name = slotCustomerName(s) ?? 'Khách';
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setEditingSlot(s);
                        setSlotDialogAccount(account);
                      }}
                      className="inline-flex items-center gap-1 rounded bg-muted/60 hover:bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground hover:ring-1 hover:ring-primary/40 transition-all cursor-pointer truncate max-w-[190px]"
                      title={`Chỗ #${s.slotNo}: ${name} (${s.kind === 'warranty' ? 'Bảo hành' : s.kind === 'gift' ? 'Tặng' : 'Bán'}) - Bấm để sửa`}
                    >
                      <span className="text-muted-foreground text-[10px]">#{s.slotNo}</span>
                      <strong className="font-sans font-medium text-foreground truncate max-w-[110px]">
                        {name}
                      </strong>
                      {s.kind === 'warranty' && (
                        <span className="text-[9px] text-amber-500">(BH)</span>
                      )}
                    </button>
                  );
                })}
              </div>
              {account.freeSlots > 0 && canManageSlots && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingSlot(null);
                    setSlotDialogAccount(account);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline font-medium w-fit pt-0.5"
                  title="Thêm khách vào chỗ còn trống"
                >
                  <UserPlus className="size-3" />
                  <span>+ Thêm khách ({account.freeSlots} chỗ trống)</span>
                </button>
              )}
            </div>
          );
        },
      },
      {
        id: 'order',
        header: 'Mã đơn',
        size: 110,
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.externalOrderCode ?? '—'}
          </span>
        ),
      },
      {
        id: 'expires',
        header: 'Hạn',
        size: 100,
        cell: ({ row }) => {
          const exp = row.original.item.expiresAt;
          if (!exp) return <span className="text-xs text-muted-foreground/50">—</span>;
          const d = daysUntil(exp);
          const tone =
            d !== null && d < 0
              ? 'text-destructive'
              : d !== null && d <= 30
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-foreground';
          return (
            <span className={`font-mono text-xs tabular-nums ${tone}`}>
              {formatDateOnly(exp)}
            </span>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        size: 60,
        enableSorting: false,
        cell: ({ row }) => {
          const account = row.original;
          const hasType = Boolean(account.type);

          return (
            <div
              className="flex items-center justify-end"
              onClick={(e) => e.stopPropagation()}
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    mode="icon"
                    size="sm"
                    className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
                    aria-label={`Thao tác ${account.item.code}`}
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  {canManageSlots && (
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!hasType) {
                          toast.warning('Vui lòng chọn loại GPT ở cột Loại trước khi thêm khách.');
                          return;
                        }
                        setEditingSlot(null);
                        setSlotDialogAccount(account);
                      }}
                    >
                      <UserPlus className="size-4" />
                      <span>
                        Thêm khách {!hasType ? '(chưa có loại)' : account.freeSlots === 0 ? '(hết chỗ)' : ''}
                      </span>
                    </DropdownMenuItem>
                  )}
                  {account.item.identity && canViewCredential && (
                    <DropdownMenuItem onClick={() => setCredentialAccount(account)}>
                      <KeyRound className="size-4 text-amber-500" /> Xem mật khẩu
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => goDetail(account)}>
                    <ExternalLink className="size-4" /> Xem chi tiết tài khoản
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [
      types,
      canViewCredential,
      canUpdateAccount,
      canManageSlots,
      updatingTypeId,
      credentials,
      loadingCredIds,
      revealedPasswordIds,
      revealedTotpIds,
    ],
  );

  const table = useReactTable({
    data: items,
    columns,
    pageCount: meta?.totalPages ?? -1,
    getRowId: (r) => String(r.id),
    state: { pagination, expanded },
    manualPagination: true,
    onPaginationChange: setPagination,
    onExpandedChange: setExpanded,
    getCoreRowModel: getCoreRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getRowCanExpand: () => true,
  });

  const goDetail = (a: GptAccount) => navigate(gptAccountRoute(a.id));

  return (
    <>
      <DataGrid
        table={table}
        recordCount={meta?.total ?? 0}
        isLoading={isLoading || (isFetching && !data)}
        emptyMessage={
          <InventoryEmptyState
            filtered={hasFilters}
            onResetFilters={() => {
              setSearchInput('');
              setTypeId(ALL);
              setFreeOnly(false);
            }}
            title="Chưa có tài khoản GPT nào"
            description={
              <span>
                Món hàng được liên kết từ màn <strong>Nhập hàng</strong>. Vào màn Nhập hàng
                bấm <strong>Liên kết</strong> trên món hàng GPT để bắt đầu quản lý và bán chỗ.{' '}
                <Link
                  to="/inventory/items"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  Sang màn Nhập hàng <ChevronRight className="size-3" />
                </Link>
              </span>
            }
            action={
              <Button size="sm" variant="outline" asChild className="gap-1.5 text-xs">
                <Link to="/inventory/items">
                  <Boxes className="size-3.5" /> Sang màn Nhập hàng
                </Link>
              </Button>
            }
          />
        }
        tableLayout={{
          headerBackground: true,
          rowBorder: true,
          headerBorder: true,
        }}
      >
        <Card className="border border-border shadow-xs">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
            {/* Left: Search + Filters */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative w-64 lg:w-72">
                {isFetching || searchInput.trim() !== search ? (
                  <Loader2 className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-primary" />
                ) : (
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                )}
                <Input
                  id="gpt-account-search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tìm theo mã, account, khách hàng, mã đơn…"
                  className="h-9 bg-background pl-9 pr-8 text-xs"
                />
                {searchInput && (
                  <button
                    type="button"
                    aria-label="Xoá tìm kiếm"
                    onClick={() => setSearchInput('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>

              <Select value={typeId} onValueChange={setTypeId}>
                <SelectTrigger className="h-9 w-[190px] bg-background text-xs">
                  <SelectValue placeholder="Loại GPT" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Tất cả loại</SelectItem>
                  <SelectItem value={UNCLASSIFIED}>Chưa phân loại</SelectItem>
                  {types.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.name}
                      <span className="ml-1.5 text-[10px] text-muted-foreground">
                        {t.maxSlots} chỗ
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-3 text-xs">
                <Switch size="sm" checked={freeOnly} onCheckedChange={setFreeOnly} />
                Chỉ tài khoản còn chỗ
              </label>

              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearchInput('');
                    setTypeId(ALL);
                    setFreeOnly(false);
                  }}
                  className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <X className="mr-1 size-3.5" /> Xoá lọc
                </Button>
              )}
            </div>

            {/* Right: Summary count + Action buttons */}
            <div className="flex items-center gap-2.5">
              {data && (
                <span className="text-xs text-muted-foreground">
                  {freeOnly ? (
                    <>
                      <strong className="text-foreground">{items.length}</strong> còn chỗ
                    </>
                  ) : (
                    <>
                      Tổng <strong className="text-foreground">{meta?.total ?? 0}</strong> tài khoản
                    </>
                  )}
                </span>
              )}

              {canViewCredential && items.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5 text-xs text-amber-700 border-amber-500/30 hover:bg-amber-500/10 hover:border-amber-500 dark:text-amber-300"
                  onClick={handleRevealAllPage}
                  disabled={isRevealingAll}
                  title="Hiện mật khẩu và mã 2FA cho tất cả tài khoản trên trang này"
                >
                  {isRevealingAll ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Eye className="size-3.5" />
                  )}
                  <span>Hiện MK trang này</span>
                </Button>
              )}

              <Button
                variant="outline"
                size="sm"
                className="h-9 px-2.5"
                onClick={() => refetch()}
                disabled={isFetching}
                aria-label="Làm mới"
              >
                <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              </Button>
              {canManageTypes && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5 text-xs"
                  onClick={() => setTypesOpen(true)}
                >
                  <Layers className="size-3.5" /> Loại GPT
                </Button>
              )}
            </div>
          </CardHeader>

          <CardTable>
            <ScrollArea>
              <DataGridTable />
              <ScrollBar orientation="horizontal" />
            </ScrollArea>
          </CardTable>

          {meta && meta.total > 0 && (
            <CardFooter className="border-t border-border px-5 py-3">
              <DataGridPagination
                sizesLabel="Hiện"
                sizesDescription="tài khoản / trang"
                info={
                  freeOnly
                    ? `Trang ${pagination.pageIndex + 1}`
                    : '{from} - {to} / {count}'
                }
              />
            </CardFooter>
          )}
        </Card>
      </DataGrid>

      <GptTypesDialog open={typesOpen} onOpenChange={setTypesOpen} />
      <GptCredentialDialog
        open={Boolean(credentialAccount)}
        onOpenChange={(open) => !open && setCredentialAccount(null)}
        identityId={credentialAccount?.item.identity?.id ?? null}
        accountCode={credentialAccount?.item.code}
        email={credentialAccount?.item.identity?.email}
      />
      {slotDialogAccount && (
        <GptSlotFormDialog
          open={Boolean(slotDialogAccount)}
          onOpenChange={(open) => {
            if (!open) {
              setSlotDialogAccount(null);
              setEditingSlot(null);
            }
          }}
          account={slotDialogAccount}
          slot={editingSlot}
        />
      )}
    </>
  );
}

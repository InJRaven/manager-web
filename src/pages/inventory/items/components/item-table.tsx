import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/context/auth-context';
import {
  ColumnDef,
  getCoreRowModel,
  PaginationState,
  SortingState,
  useReactTable,
} from '@tanstack/react-table';
import {
  AlarmClock,
  CalendarRange,
  Copy,
  Loader2,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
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
import { DataGridColumnHeader } from '@/components/ui/data-grid-column-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { DatePicker } from '@/components/ui/date-picker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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
import { useInventoryItems, useInventoryProducts } from '../../api';
import {
  EXPIRING_WINDOW_DAYS,
  INVENTORY_PERMS,
  ITEM_ORIGIN,
  ITEM_STATUS,
  entries,
} from '../../constants';
import type {
  InventoryItem,
  ItemListParams,
  ItemOrigin,
  ItemStatus,
} from '../../types';
import {
  dateOnlyFromToday,
  daysUntil,
  formatDateOnly,
  formatMoney,
  summarizeMoney,
} from '../../utils';
import { IdentityStatusBadge, ItemStatusBadge, OriginBadge } from '../../components/badges';
import { InventoryEmptyState } from '../../components/common';
import { CostPriceDisplay } from '../../components/cost-price';
import { ItemDeleteDialog } from './item-delete-dialog';
import { ItemFormDialog } from './item-form-dialog';

export type ItemTableMode = 'all' | 'expiring';

interface Props {
  mode: ItemTableMode;
  initialProductId?: number;
  initialSearch?: string;
  identityFilter?: { id: number; email: string } | null;
  onClearIdentityFilter?: () => void;
}

const ALL = 'all';

export function ItemTable({
  mode,
  initialProductId,
  initialSearch,
  identityFilter,
  onClearIdentityFilter,
}: Props) {
  const { can } = useAuth();
  const canCreate = can(INVENTORY_PERMS.create);
  const canUpdate = can(INVENTORY_PERMS.update);
  const canDelete = can(INVENTORY_PERMS.delete);
  const isExpiring = mode === 'expiring';

  // ── state ──
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  });
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'purchased_at', desc: !isExpiring },
  ]);
  const [searchInput, setSearchInput] = useState(initialSearch ?? '');
  const search = useDebounce(searchInput.trim(), 350);
  const [productId, setProductId] = useState<string>(
    initialProductId ? String(initialProductId) : ALL,
  );
  const [status, setStatus] = useState<string>(ALL);
  const [origin, setOrigin] = useState<string>(ALL);
  const [purchasedFrom, setPurchasedFrom] = useState('');
  const [purchasedTo, setPurchasedTo] = useState('');
  const [sellableOnly, setSellableOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [deleting, setDeleting] = useState<InventoryItem | null>(null);

  const { data: products = [] } = useInventoryProducts();

  // Reset to first page whenever filters change
  useEffect(() => {
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }, [
    search,
    productId,
    status,
    origin,
    purchasedFrom,
    purchasedTo,
    sellableOnly,
    identityFilter?.id,
  ]);

  // Computed once per render; local date + N days as YYYY-MM-DD.
  const expiringBefore = isExpiring
    ? dateOnlyFromToday(EXPIRING_WINDOW_DAYS)
    : undefined;

  const params = useMemo<ItemListParams>(() => {
    const p: ItemListParams = {
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      sortBy: 'purchased_at',
      order: sorting[0]?.desc === false ? 'asc' : 'desc',
    };
    if (search) p.search = search;
    if (productId !== ALL) p.productId = Number(productId);
    if (identityFilter) p.identityId = identityFilter.id;
    if (isExpiring) {
      p.status = 'active';
      p.expiringBefore = expiringBefore;
    } else {
      if (status !== ALL) p.status = status as ItemStatus;
      if (purchasedFrom) p.purchasedFrom = purchasedFrom;
      if (purchasedTo) p.purchasedTo = purchasedTo;
    }
    if (origin !== ALL) p.origin = origin as ItemOrigin;
    if (sellableOnly) p.sellableOnly = true;
    return p;
  }, [
    pagination,
    sorting,
    search,
    productId,
    identityFilter,
    isExpiring,
    expiringBefore,
    status,
    purchasedFrom,
    purchasedTo,
    origin,
    sellableOnly,
  ]);

  const { data, isLoading, isFetching, refetch } = useInventoryItems(params);
  const items = data?.items ?? [];
  const meta = data?.meta;

  const hasFilters =
    Boolean(search) ||
    productId !== ALL ||
    status !== ALL ||
    origin !== ALL ||
    Boolean(purchasedFrom) ||
    Boolean(purchasedTo) ||
    sellableOnly ||
    Boolean(identityFilter);

  const resetFilters = () => {
    setSearchInput('');
    setProductId(ALL);
    setStatus(ALL);
    setOrigin(ALL);
    setPurchasedFrom('');
    setPurchasedTo('');
    setSellableOnly(false);
    onClearIdentityFilter?.();
  };

  // Page-level cost summary — Decimal-based, unknown prices counted apart.
  const money = useMemo(
    () => summarizeMoney(items.map((i) => i.costPrice)),
    [items],
  );

  const columns = useMemo<ColumnDef<InventoryItem>[]>(
    () => [
      {
        id: 'code',
        header: 'Mã',
        size: 130,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex flex-col gap-0.5">
            <CodeCell code={row.original.code} />
            {row.original.origin !== 'manual' && (
              <OriginBadge origin={row.original.origin} />
            )}
          </div>
        ),
      },
      {
        id: 'product',
        header: 'Mặt hàng',
        size: 170,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-xs font-semibold text-foreground">
              {row.original.product.name}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {row.original.product.code}
              {!row.original.product.isSellable && ' · không bán'}
            </span>
          </div>
        ),
      },
      {
        id: 'content',
        header: 'Nội dung',
        size: 260,
        enableSorting: false,
        cell: ({ row }) => {
          const { title, identity: idt } = row.original;
          // title ?? identity.email ?? '—' — no product-kind special-casing.
          if (title) {
            return (
              <span
                className="block truncate text-xs text-foreground"
                title={title}
              >
                {title}
              </span>
            );
          }
          if (idt) {
            return (
              <div className="flex min-w-0 items-center gap-2">
                <Mail className="size-3.5 shrink-0 text-muted-foreground" />
                <span
                  className="truncate font-mono text-xs text-foreground"
                  title={idt.email}
                >
                  {idt.email}
                </span>
                {idt.status !== 'alive' && (
                  <IdentityStatusBadge status={idt.status} />
                )}
              </div>
            );
          }
          return <span className="text-xs text-muted-foreground/50">—</span>;
        },
      },
      {
        id: 'purchased_at',
        accessorKey: 'purchasedAt',
        size: 110,
        header: ({ column }) => (
          <DataGridColumnHeader column={column} title="Ngày nhập" />
        ),
        cell: ({ row }) => (
          <span className="whitespace-nowrap font-mono text-xs tabular-nums">
            {formatDateOnly(row.original.purchasedAt) || (
              <span className="text-muted-foreground/50">—</span>
            )}
          </span>
        ),
      },
      {
        id: 'expires_at',
        header: 'Hạn',
        size: 140,
        enableSorting: false,
        cell: ({ row }) => <ExpiryCell item={row.original} />,
      },
      {
        id: 'cost_price',
        header: () => <span className="block text-right">Giá vốn</span>,
        size: 130,
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end">
            <CostPriceDisplay value={row.original.costPrice} />
          </div>
        ),
      },
      {
        id: 'status',
        header: 'Trạng thái',
        size: 150,
        enableSorting: false,
        cell: ({ row }) => <ItemStatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: '',
        size: 50,
        enableSorting: false,
        cell: ({ row }) =>
          canUpdate || canDelete ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  mode="icon"
                  size="sm"
                  aria-label={`Thao tác cho ${row.original.code}`}
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                {canUpdate && (
                  <DropdownMenuItem
                    onClick={() => {
                      setEditing(row.original);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="size-4" /> Sửa
                  </DropdownMenuItem>
                )}
                {canUpdate && canDelete && <DropdownMenuSeparator />}
                {canDelete && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeleting(row.original)}
                  >
                    <Trash2 className="size-4" /> Xoá
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null,
      },
    ],
    [canUpdate, canDelete],
  );

  const table = useReactTable({
    data: items,
    columns,
    pageCount: meta?.totalPages ?? -1,
    getRowId: (r) => String(r.id),
    state: { pagination, sorting },
    manualPagination: true,
    manualSorting: true,
    enableSortingRemoval: false,
    onPaginationChange: setPagination,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
  });

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const emptyNode = (
    <InventoryEmptyState
      filtered={hasFilters}
      onResetFilters={resetFilters}
      title={isExpiring ? 'Không có hàng sắp hết hạn' : 'Kho đang trống'}
      description={
        isExpiring ? (
          <>
            Không có món hàng <strong>đang chạy</strong> nào hết hạn trước{' '}
            <strong>{formatDateOnly(expiringBefore)}</strong>. Hàng chưa có
            hạn sẽ không xuất hiện ở đây.
          </>
        ) : (
          <>
            Chưa có lần nhập hàng nào. Dữ liệu từ Google Sheet sẽ được import
            sau — trong lúc chờ, bạn có thể nhập tay từng món.
          </>
        )
      }
      action={
        !isExpiring && canCreate ? (
          <Button size="sm" className="gap-1.5 text-xs" onClick={openCreate}>
            <Plus className="size-4" /> Nhập món hàng đầu tiên
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <>
      <DataGrid
        table={table}
        recordCount={meta?.total ?? 0}
        isLoading={isLoading || (isFetching && !data)}
        emptyMessage={emptyNode}
        tableLayout={{ headerBackground: true, rowBorder: true, headerBorder: true }}
      >
        <Card className="border border-border shadow-xs">
          <CardHeader className="flex flex-col gap-3 border-b border-border px-5 py-4">
            {/* Row 1: search + actions */}
            <div className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:w-80">
                {isFetching || searchInput.trim() !== search ? (
                  <Loader2 className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-primary" />
                ) : (
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                )}
                <Input
                  id="inventory-item-search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Tìm theo mã, email, ghi chú…"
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
              <div className="flex items-center gap-2 self-end sm:self-auto">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-2.5"
                  onClick={async () => {
                    await refetch();
                    toast.success('Đã làm mới danh sách');
                  }}
                  disabled={isFetching}
                  aria-label="Làm mới"
                >
                  <RefreshCw
                    className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`}
                  />
                </Button>
                {canCreate && (
                  <Button
                    id="inventory-item-create"
                    size="sm"
                    className="h-9 gap-1.5 text-xs"
                    onClick={openCreate}
                  >
                    <Plus className="size-4" /> Nhập hàng
                  </Button>
                )}
              </div>
            </div>

            {/* Row 2: filters */}
            <div className="flex flex-wrap items-center gap-2">
              <Select value={productId} onValueChange={setProductId}>
                <SelectTrigger className="h-8 w-[180px] bg-background text-xs">
                  <SelectValue placeholder="Mặt hàng" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Tất cả mặt hàng</SelectItem>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={String(p.id)}>
                      <span className="mr-1.5 font-mono text-[10px] font-bold text-primary">
                        {p.code}
                      </span>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {isExpiring ? (
                <>
                  <Badge variant="success" appearance="light" size="md" className="gap-1.5">
                    Trạng thái: Đang chạy
                  </Badge>
                  <Badge variant="warning" appearance="light" size="md" className="gap-1.5">
                    <AlarmClock className="size-3.5" />
                    Hết hạn trước {formatDateOnly(expiringBefore)}
                  </Badge>
                </>
              ) : (
                <>
                  <Select value={status} onValueChange={setStatus}>
                    <SelectTrigger className="h-8 w-[170px] bg-background text-xs">
                      <SelectValue placeholder="Trạng thái" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Mọi trạng thái</SelectItem>
                      {entries(ITEM_STATUS).map(([k, m]) => (
                        <SelectItem key={k} value={k}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-0.5">
                    <CalendarRange className="size-3.5 text-muted-foreground" />
                    <DatePicker
                      value={purchasedFrom}
                      onChange={setPurchasedFrom}
                      max={purchasedTo || undefined}
                      placeholder="Nhập từ"
                      clearable
                      variant="sm"
                      className="h-7 w-[118px] border-0 text-xs shadow-none"
                    />
                    <span className="text-muted-foreground">→</span>
                    <DatePicker
                      value={purchasedTo}
                      onChange={setPurchasedTo}
                      min={purchasedFrom || undefined}
                      placeholder="đến"
                      clearable
                      variant="sm"
                      className="h-7 w-[118px] border-0 text-xs shadow-none"
                    />
                  </div>
                </>
              )}

              <Select value={origin} onValueChange={setOrigin}>
                <SelectTrigger className="h-8 w-[170px] bg-background text-xs">
                  <SelectValue placeholder="Nguồn gốc" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Mọi nguồn gốc</SelectItem>
                  {entries(ITEM_ORIGIN).map(([k, m]) => (
                    <SelectItem key={k} value={k}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-2.5 text-xs">
                <Switch
                  size="sm"
                  checked={sellableOnly}
                  onCheckedChange={setSellableOnly}
                />
                Chỉ hàng bán được
              </label>

              {identityFilter && (
                <Badge variant="primary" appearance="light" size="md" className="gap-1.5">
                  <Mail className="size-3.5" />
                  <span className="max-w-48 truncate font-mono">
                    {identityFilter.email}
                  </span>
                  <button
                    type="button"
                    aria-label="Bỏ lọc theo email"
                    onClick={onClearIdentityFilter}
                    className="rounded-sm hover:bg-primary/20"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              )}

              {hasFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  className="h-8 px-2 text-xs text-muted-foreground"
                >
                  <X className="mr-1 size-3" /> Xoá lọc
                </Button>
              )}
            </div>

            {/* Row 3: summary */}
            {meta && meta.total > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                <span>
                  Tổng:{' '}
                  <strong className="text-foreground">{meta.total}</strong> món
                </span>
                <span className="hidden h-3 w-px bg-border sm:block" />
                <span title="Chỉ cộng các dòng trên trang đang xem, bằng số thập phân chính xác">
                  Giá vốn trang này:{' '}
                  <strong className="font-mono text-foreground">
                    {formatMoney(money.total)}
                  </strong>{' '}
                  ({money.pricedCount} dòng có giá)
                </span>
                {money.unknownCount > 0 && (
                  <span className="text-amber-700 dark:text-amber-300">
                    + {money.unknownCount} dòng <em>chưa rõ giá</em> (không
                    cộng)
                  </span>
                )}
                {money.giftedCount > 0 && (
                  <span className="text-violet-600 dark:text-violet-300">
                    {money.giftedCount} dòng được tặng
                  </span>
                )}
              </div>
            )}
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
                sizesDescription="dòng / trang"
                info="{from} - {to} / {count}"
              />
            </CardFooter>
          )}
        </Card>
      </DataGrid>

      <ItemFormDialog
        open={formOpen}
        onOpenChange={(v) => {
          setFormOpen(v);
          if (!v) setEditing(null);
        }}
        item={editing}
        defaultProductId={productId !== ALL ? Number(productId) : undefined}
      />
      <ItemDeleteDialog
        item={deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
      />
    </>
  );
}

// ── cells ───────────────────────────────────────────────────────────────

function CodeCell({ code }: { code: string }) {
  return (
    <span className="group inline-flex items-center gap-1">
      <span className="font-mono text-xs font-bold text-foreground">{code}</span>
      <button
        type="button"
        aria-label={`Sao chép ${code}`}
        onClick={() => {
          void navigator.clipboard.writeText(code);
          toast.success(`Đã sao chép ${code}`);
        }}
        className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground group-hover:opacity-100"
      >
        <Copy className="size-3" />
      </button>
    </span>
  );
}

/** Date-only expiry + remaining-days chip, computed without timezone shifts. */
function ExpiryCell({ item }: { item: InventoryItem }) {
  if (!item.expiresAt) {
    return (
      <span className="text-xs italic text-muted-foreground/60">
        {item.durationLabel ?? 'Chưa rõ hạn'}
      </span>
    );
  }
  const left = daysUntil(item.expiresAt);
  let chip: { text: string; cls: string } | null = null;
  if (left !== null) {
    if (left < 0)
      chip = {
        text: `quá ${-left} ngày`,
        cls: 'bg-destructive/10 text-destructive',
      };
    else if (left === 0)
      chip = { text: 'hôm nay', cls: 'bg-destructive/10 text-destructive' };
    else if (left <= EXPIRING_WINDOW_DAYS)
      chip = {
        text: `còn ${left} ngày`,
        cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
      };
  }
  return (
    <div className="flex flex-col gap-0.5">
      <span className="whitespace-nowrap font-mono text-xs tabular-nums">
        {formatDateOnly(item.expiresAt)}
      </span>
      {chip && (
        <span
          className={`w-fit rounded px-1.5 py-px text-[10px] font-semibold ${chip.cls}`}
        >
          {chip.text}
        </span>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/context/auth-context';
import {
  ColumnDef,
  getCoreRowModel,
  PaginationState,
  RowSelectionState,
  SortingState,
  useReactTable,
} from '@tanstack/react-table';
import {
  AlarmClock,
  CalendarRange,
  ChevronDown,
  Copy,
  FileSpreadsheet,
  Link2,
  Loader2,
  Mail,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { parseApiError } from '@/lib/api-error';
import { useDebounce } from '@/hooks/use-debounce';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Card,
  CardFooter,
  CardHeader,
  CardTable,
} from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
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
import {
  useDeleteInventoryItem,
  useInventoryItems,
  useInventoryProducts,
  useProductLink,
  useProductLinkAll,
  useProductLinkBulk,
  useProductLinkTargets,
} from '../../api';
import {
  EXPIRING_WINDOW_DAYS,
  INVENTORY_PERMS,
  ITEM_ORIGIN,
  ITEM_STATUS,
  entries,
} from '../../constants';
import type {
  InventoryItem,
  InventoryProduct,
  ItemListParams,
  ItemOrigin,
  ItemStatus,
  ProductLinkBulkResponse,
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
import { ProductLinkAllDialog } from './product-link-all-dialog';
import { ProductLinkResultDialog } from './product-link-result-dialog';

export type ItemTableMode = 'all' | 'expiring';

interface Props {
  mode: ItemTableMode;
  initialProductId?: number;
  initialSearch?: string;
  initialUnassigned?: boolean;
  identityFilter?: { id: number; email: string } | null;
  onClearIdentityFilter?: () => void;
}

const ALL = 'all';

export function ItemTable({
  mode,
  initialProductId,
  initialSearch,
  initialUnassigned,
  identityFilter,
  onClearIdentityFilter,
}: Props) {
  const { can } = useAuth();
  const canCreate = can(INVENTORY_PERMS.create);
  const canUpdate = can(INVENTORY_PERMS.update);
  const canDelete = can(INVENTORY_PERMS.delete);
  const isExpiring = mode === 'expiring';
  const navigate = useNavigate();
  const productLink = useProductLink();
  const productLinkBulk = useProductLinkBulk();
  const productLinkAll = useProductLinkAll();

  // ── state ──
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  });
  const [sorting, setSorting] = useState<SortingState>([
    { id: 'purchased_at', desc: !isExpiring },
  ]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [searchInput, setSearchInput] = useState(initialSearch ?? '');
  const search = useDebounce(searchInput.trim(), 350);
  const [productId, setProductId] = useState<string>(
    initialProductId ? String(initialProductId) : ALL,
  );
  const [status, setStatus] = useState<string>(ALL);
  const [origin, setOrigin] = useState<string>(ALL);
  const [purchasedFrom, setPurchasedFrom] = useState('');
  const [purchasedTo, setPurchasedTo] = useState('');
  const [linkFilter, setLinkFilter] = useState<string>(
    initialUnassigned ? 'unassigned' : ALL,
  );
  const [linkingId, setLinkingId] = useState<number | null>(null);

  // Bulk and link-all states
  const [isBulkLinking, setIsBulkLinking] = useState(false);
  const [bulkResult, setBulkResult] = useState<ProductLinkBulkResponse | null>(null);
  const [resultDialogOpen, setResultDialogOpen] = useState(false);
  const [linkAllProduct, setLinkAllProduct] = useState<InventoryProduct | null>(null);
  const [isLinkAllPending, setIsLinkAllPending] = useState(false);
  const [lastLinkedProductId, setLastLinkedProductId] = useState<number | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [deleting, setDeleting] = useState<InventoryItem | null>(null);

  const { data: products = [] } = useInventoryProducts();

  // Reset to first page and clear selection whenever filters change
  useEffect(() => {
    setPagination((p) => ({ ...p, pageIndex: 0 }));
    setRowSelection({});
  }, [
    search,
    productId,
    status,
    origin,
    purchasedFrom,
    purchasedTo,
    linkFilter,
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
    if (linkFilter === 'unassigned') {
      p.unassigned = true;
      p.sellableOnly = true;
    } else if (linkFilter === 'sellable') {
      p.sellableOnly = true;
    } else if (linkFilter === 'assigned') {
      p.unassigned = false;
    }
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
    linkFilter,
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
    linkFilter !== ALL ||
    Boolean(identityFilter);

  const resetFilters = () => {
    setSearchInput('');
    setProductId(ALL);
    setStatus(ALL);
    setOrigin(ALL);
    setPurchasedFrom('');
    setPurchasedTo('');
    setLinkFilter(ALL);
    onClearIdentityFilter?.();
  };

  // Decimal-based, unknown prices counted apart.
  const money = useMemo(
    () => summarizeMoney(items.map((i) => i.costPrice)),
    [items],
  );

  // Fetch link targets once per session (GET /inventory/product-link/targets)
  const { data: linkTargets = [] } = useProductLinkTargets();
  const linkableProductCodes = useMemo(
    () => new Set(linkTargets.map((t) => t.productCode.toUpperCase())),
    [linkTargets],
  );

  const deleteItemMutation = useDeleteInventoryItem();
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  // Selected item IDs for bulk operations
  const selectedItemIds = useMemo(() => {
    return Object.keys(rowSelection)
      .filter((k) => rowSelection[k])
      .map(Number);
  }, [rowSelection]);

  const selectedItems = useMemo(() => {
    const idSet = new Set(selectedItemIds);
    return items.filter((i) => idSet.has(i.id));
  }, [items, selectedItemIds]);

  const linkableSelectedItems = useMemo(
    () => selectedItems.filter((i) => linkableProductCodes.has(i.product.code.toUpperCase())),
    [selectedItems, linkableProductCodes],
  );

  const unlinkableSelectedCount = selectedItems.length - linkableSelectedItems.length;

  const currentFilteredProduct = useMemo(
    () => (productId !== ALL ? products.find((p) => p.id === Number(productId)) ?? null : null),
    [products, productId],
  );

  const isLinkAllEnabled = useMemo(() => {
    if (productId === ALL || !currentFilteredProduct) return false;
    return linkableProductCodes.has(currentFilteredProduct.code.toUpperCase());
  }, [productId, currentFilteredProduct, linkableProductCodes]);

  const linkAllTooltip = useMemo(() => {
    if (productId === ALL) return 'Chọn một mặt hàng trước';
    if (!currentFilteredProduct || !linkableProductCodes.has(currentFilteredProduct.code.toUpperCase())) {
      return 'Mặt hàng này chưa có trang quản lý';
    }
    return `Nối hết các món ${currentFilteredProduct.name} chưa liên kết`;
  }, [productId, currentFilteredProduct, linkableProductCodes]);

  const handleLink = async (item: InventoryItem) => {
    setLinkingId(item.id);
    try {
      const res = await productLink.mutateAsync(item.id);
      if (res.created) {
        toast.success(`Đã liên kết ${res.itemCode} sang Quản lý mặt hàng`);
      } else {
        toast.info(`${res.itemCode} đã liên kết từ trước`);
      }
      navigate(`/product-management?tab=${res.target}&id=${res.targetId}`);
    } catch (err) {
      const e = parseApiError(err);
      toast.error(e.message || 'Không thể liên kết món hàng');
    } finally {
      setLinkingId(null);
    }
  };

  const handleBulkLink = async () => {
    if (linkableSelectedItems.length === 0) return;
    if (linkableSelectedItems.length > 200) {
      toast.error('Chỉ được liên kết tối đa 200 món mỗi lần.');
      return;
    }

    setIsBulkLinking(true);
    try {
      const ids = linkableSelectedItems.map((i) => i.id);
      const res = await productLinkBulk.mutateAsync(ids);
      setBulkResult(res);
      setResultDialogOpen(true);
      setRowSelection({});
      await refetch();
    } catch (err) {
      const e = parseApiError(err);
      toast.error(e.message || 'Lỗi khi liên kết hàng loạt');
    } finally {
      setIsBulkLinking(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedItems.length === 0) return;
    const ok = window.confirm(`Bạn có chắc chắn muốn xoá ${selectedItems.length} món hàng đã chọn?`);
    if (!ok) return;

    setIsBulkDeleting(true);
    let successCount = 0;
    let failCount = 0;
    for (const item of selectedItems) {
      try {
        await deleteItemMutation.mutateAsync(item.id);
        successCount++;
      } catch {
        failCount++;
      }
    }
    setRowSelection({});
    setIsBulkDeleting(false);
    if (successCount > 0) {
      toast.success(`Đã xoá ${successCount} món hàng`);
    }
    if (failCount > 0) {
      toast.error(`Không thể xoá ${failCount} món hàng`);
    }
    await refetch();
  };

  const handleExportExcel = () => {
    if (items.length === 0) {
      toast.info('Không có dữ liệu để xuất');
      return;
    }
    const headers = ['Mã', 'Mặt hàng', 'Nội dung / Email', 'Ngày nhập', 'Hạn sử dụng', 'Giá vốn', 'Trạng thái', 'Nguồn gốc'];
    const rows = items.map((item) => [
      item.code,
      item.product.name,
      item.title || item.identity?.email || '',
      formatDateOnly(item.purchasedAt) || '',
      formatDateOnly(item.expiresAt) || '',
      item.costPrice != null ? String(item.costPrice) : '',
      ITEM_STATUS[item.status]?.label || item.status,
      ITEM_ORIGIN[item.origin]?.label || item.origin,
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) =>
          row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','),
        )
        .join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventory-items-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.success('Đã xuất file Excel (CSV)');
  };

  const handleConfirmLinkAll = async (targetProductId: number) => {
    setIsLinkAllPending(true);
    setLastLinkedProductId(targetProductId);
    try {
      const res = await productLinkAll.mutateAsync(targetProductId);
      setLinkAllProduct(null);
      setBulkResult(res);
      setResultDialogOpen(true);
      await refetch();
    } catch (err) {
      const e = parseApiError(err);
      toast.error(e.message || 'Lỗi khi nối hết mặt hàng');
    } finally {
      setIsLinkAllPending(false);
    }
  };

  const handleContinueRemaining = async () => {
    if (!lastLinkedProductId) return;
    await handleConfirmLinkAll(lastLinkedProductId);
  };

  const columns = useMemo<ColumnDef<InventoryItem>[]>(
    () => [
      {
        id: 'select',
        size: 38,
        enableSorting: false,
        header: ({ table }) => (
          <Checkbox
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && 'indeterminate')
            }
            onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
            aria-label="Chọn tất cả trên trang"
            disabled={isBulkLinking}
            className="translate-y-[2px]"
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            checked={row.getIsSelected()}
            onCheckedChange={(value) => row.toggleSelected(!!value)}
            aria-label={`Chọn ${row.original.code}`}
            disabled={isBulkLinking}
            className="translate-y-[2px]"
          />
        ),
      },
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
        header: () => <div className="text-center font-medium">Ngày nhập</div>,
        size: 110,
        enableSorting: false,
        meta: {
          headerClassName: 'text-center',
          cellClassName: 'text-center',
        },
        cell: ({ row }) => (
          <div className="flex justify-center text-center">
            <span className="whitespace-nowrap font-mono text-xs tabular-nums">
              {formatDateOnly(row.original.purchasedAt) || (
                <span className="text-muted-foreground/50">—</span>
              )}
            </span>
          </div>
        ),
      },
      {
        id: 'expires_at',
        header: () => <div className="text-center font-medium">Hạn</div>,
        size: 140,
        enableSorting: false,
        meta: {
          headerClassName: 'text-center',
          cellClassName: 'text-center',
        },
        cell: ({ row }) => (
          <div className="flex justify-center text-center">
            <ExpiryCell item={row.original} />
          </div>
        ),
      },
      {
        id: 'cost_price',
        header: () => <div className="text-center font-medium">Giá vốn</div>,
        size: 130,
        enableSorting: false,
        meta: {
          headerClassName: 'text-center',
          cellClassName: 'text-center',
        },
        cell: ({ row }) => (
          <div className="flex justify-center text-center">
            <CostPriceDisplay value={row.original.costPrice} />
          </div>
        ),
      },
      {
        id: 'status',
        header: () => <div className="text-center font-medium">Trạng thái</div>,
        size: 150,
        enableSorting: false,
        meta: {
          headerClassName: 'text-center',
          cellClassName: 'text-center',
        },
        cell: ({ row }) => (
          <div className="flex justify-center text-center">
            <ItemStatusBadge status={row.original.status} />
          </div>
        ),
      },
      {
        id: 'actions',
        header: '',
        size: 60,
        enableSorting: false,
        meta: {
          headerClassName: 'text-center',
          cellClassName: 'text-center',
        },
        cell: ({ row }) => {
          const isRowLinkable = linkableProductCodes.has(
            row.original.product.code.toUpperCase(),
          );
          return canUpdate || canDelete ? (
            <div className="flex items-center justify-center">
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
                <DropdownMenuContent align="end" className="w-44">
                  {canUpdate && (
                    <>
                      {isRowLinkable && (
                        <DropdownMenuItem onClick={() => handleLink(row.original)}>
                          <Link2 className="size-4" /> Liên kết quản lý
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        onClick={() => {
                          setEditing(row.original);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="size-4" /> Sửa
                      </DropdownMenuItem>
                    </>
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
            </div>
          ) : null;
        },
      },
    ],
    [canUpdate, canDelete, isBulkLinking, linkableProductCodes],
  );

  const table = useReactTable({
    data: items,
    columns,
    pageCount: meta?.totalPages ?? -1,
    getRowId: (r) => String(r.id),
    state: { pagination, sorting, rowSelection },
    enableRowSelection: true,
    onRowSelectionChange: setRowSelection,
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
      filteredTitle={isExpiring ? 'Không có hàng sắp hết hạn' : 'Không có món nào khớp bộ lọc.'}
      title={isExpiring ? 'Không có hàng sắp hết hạn' : 'Kho đang trống'}
      description={
        isExpiring ? (
          <>
            Không có món hàng <strong>đang chạy</strong> nào hết hạn trước{' '}
            <strong>{formatDateOnly(expiringBefore)}</strong>. Hàng chưa có
            hạn sẽ không xuất hiện ở đây.
          </>
        ) : hasFilters ? (
          'Thử bỏ bớt điều kiện lọc hoặc đổi từ khoá tìm kiếm.'
        ) : (
          'Chưa có lần nhập hàng nào. Bạn nhập được nhiều món cùng lúc — mỗi dòng một món.'
        )
      }
      action={
        !hasFilters && canCreate ? (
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
          <CardHeader className="flex flex-col gap-2.5 border-b border-border px-5 py-3">
            {/* Khi có dòng được chọn: thanh thao tác hàng loạt. Ngược lại: ô tìm kiếm, bộ lọc và các nút thao tác nằm chung 1 hàng */}
            {selectedItems.length > 0 ? (
              <div className="flex w-full flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-primary">
                    Đã chọn {selectedItems.length} món
                  </span>
                  {unlinkableSelectedCount > 0 && (
                    <span className="text-[11px] text-muted-foreground">
                      ({unlinkableSelectedCount} món thuộc mặt hàng chưa có trang quản lý)
                    </span>
                  )}
                  {linkableSelectedItems.length > 200 && (
                    <span className="text-[11px] font-medium text-destructive">
                      (Vượt quá 200 món tối đa — vui lòng bỏ bớt)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {canUpdate && linkableSelectedItems.length > 0 && (
                    <Button
                      size="sm"
                      className="h-8 gap-1.5 text-xs font-semibold"
                      disabled={isBulkLinking || linkableSelectedItems.length > 200}
                      onClick={handleBulkLink}
                    >
                      {isBulkLinking ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Link2 className="size-3.5" />
                      )}
                      Liên kết {linkableSelectedItems.length} món
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 gap-1.5 text-xs text-destructive border-destructive/30 hover:bg-destructive/10"
                      disabled={isBulkDeleting}
                      onClick={handleBulkDelete}
                    >
                      {isBulkDeleting ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                      Xoá
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs"
                    disabled={isBulkLinking || isBulkDeleting}
                    onClick={() => setRowSelection({})}
                  >
                    Bỏ chọn
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
                {/* Trái: Ô tìm kiếm và các Select bộ lọc */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Ô search gọn */}
                  <div className="relative w-56 lg:w-64">
                    {isFetching || searchInput.trim() !== search ? (
                      <Loader2 className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-primary" />
                    ) : (
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    )}
                    <Input
                      id="inventory-item-search"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Tìm theo mã, nội dung, ghi chú…"
                      className="h-9 w-full bg-background pl-9 pr-8 text-xs"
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

                  {/* Mặt hàng */}
                  <Select value={productId} onValueChange={setProductId}>
                    <SelectTrigger className="h-9 w-[150px] bg-background text-xs">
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
                      <Badge variant="success" appearance="light" size="md" className="h-9 gap-1.5 px-2.5 text-xs">
                        Trạng thái: Đang chạy
                      </Badge>
                      <Badge variant="warning" appearance="light" size="md" className="h-9 gap-1.5 px-2.5 text-xs">
                        <AlarmClock className="size-3.5" />
                        Hết hạn trước {formatDateOnly(expiringBefore)}
                      </Badge>
                    </>
                  ) : (
                    <>
                      {/* Trạng thái */}
                      <Select value={status} onValueChange={setStatus}>
                        <SelectTrigger className="h-9 w-[130px] bg-background text-xs">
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

                      {/* Ngày nhập */}
                      <div className="flex h-9 items-center gap-1 rounded-md border border-border bg-background px-2 text-xs">
                        <CalendarRange className="size-3.5 shrink-0 text-muted-foreground" />
                        <DatePicker
                          value={purchasedFrom}
                          onChange={setPurchasedFrom}
                          max={purchasedTo || undefined}
                          placeholder="Nhập từ"
                          clearable
                          variant="sm"
                          className="h-7 w-[88px] border-0 p-0 text-xs shadow-none"
                        />
                        <span className="text-muted-foreground text-[10px]">→</span>
                        <DatePicker
                          value={purchasedTo}
                          onChange={setPurchasedTo}
                          min={purchasedFrom || undefined}
                          placeholder="đến"
                          clearable
                          variant="sm"
                          className="h-7 w-[88px] border-0 p-0 text-xs shadow-none"
                        />
                      </div>
                    </>
                  )}

                  {/* Nguồn gốc */}
                  <Select value={origin} onValueChange={setOrigin}>
                    <SelectTrigger className="h-9 w-[130px] bg-background text-xs">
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

                  {/* Gộp các switch filter thành 1 Select duy nhất */}
                  <Select value={linkFilter} onValueChange={setLinkFilter}>
                    <SelectTrigger className="h-9 w-[160px] bg-background text-xs">
                      <SelectValue placeholder="Liên kết" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ALL}>Tất cả liên kết</SelectItem>
                      <SelectItem value="unassigned">Chưa liên kết</SelectItem>
                      <SelectItem value="sellable">Chỉ hàng bán được</SelectItem>
                      <SelectItem value="assigned">Đã liên kết</SelectItem>
                    </SelectContent>
                  </Select>

                  {identityFilter && (
                    <Badge variant="primary" appearance="light" size="md" className="h-9 gap-1.5 px-2.5 text-xs">
                      <Mail className="size-3.5" />
                      <span className="max-w-36 truncate font-mono">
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
                      className="h-9 px-2 text-xs text-muted-foreground hover:text-foreground"
                    >
                      <X className="mr-1 size-3.5" /> Xoá lọc
                    </Button>
                  )}
                </div>

                {/* Phải: Các nút thao tác */}
                <div className="flex items-center gap-2 shrink-0">
                  {/* Làm mới */}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-9 px-2.5 shrink-0"
                    onClick={async () => {
                      await refetch();
                      toast.success('Đã làm mới danh sách');
                    }}
                    disabled={isFetching}
                    aria-label="Làm mới"
                    title="Làm mới danh sách"
                  >
                    <RefreshCw
                      className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`}
                    />
                  </Button>

                  {/* Nhập hàng (nút nổi bật) */}
                  {canCreate && (
                    <Button
                      id="inventory-item-create"
                      size="sm"
                      className="h-9 gap-1.5 text-xs font-semibold shrink-0"
                      onClick={openCreate}
                    >
                      <Plus className="size-4" /> Nhập hàng
                    </Button>
                  )}

                  {/* Menu ba chấm [⋮] */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-9 px-2 shrink-0 text-muted-foreground hover:text-foreground"
                        aria-label="Thao tác khác"
                      >
                        <MoreVertical className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      {canUpdate && (
                        <DropdownMenuItem
                          disabled={!isLinkAllEnabled || isBulkLinking || isLinkAllPending}
                          title={linkAllTooltip}
                          onClick={() => {
                            if (isLinkAllEnabled && currentFilteredProduct) {
                              setLinkAllProduct(currentFilteredProduct);
                            }
                          }}
                          className={!isLinkAllEnabled ? 'opacity-50 cursor-not-allowed' : ''}
                        >
                          <Link2 className="mr-2 size-4" />
                          <span>Nối hết món chưa liên kết</span>
                        </DropdownMenuItem>
                      )}
                      {canUpdate && <DropdownMenuSeparator />}
                      <DropdownMenuItem onClick={handleExportExcel}>
                        <FileSpreadsheet className="mr-2 size-4" />
                        <span>Xuất Excel</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            )}

            {/* Row 3: summary */}
            {meta && meta.total > 0 && (
              <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
                <span>
                  Tổng: <strong className="text-foreground">{meta.total}</strong> món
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
                    + {money.unknownCount} dòng <em>chưa rõ giá</em> (không cộng)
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

      <ProductLinkResultDialog
        open={resultDialogOpen}
        onOpenChange={setResultDialogOpen}
        result={bulkResult}
        onContinueRemaining={lastLinkedProductId ? handleContinueRemaining : undefined}
        isContinuing={isLinkAllPending}
      />

      <ProductLinkAllDialog
        open={Boolean(linkAllProduct)}
        onOpenChange={(open) => !open && setLinkAllProduct(null)}
        product={linkAllProduct}
        onConfirm={handleConfirmLinkAll}
        isPending={isLinkAllPending}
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
    <div className="flex flex-col items-center justify-center gap-0.5 text-center">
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

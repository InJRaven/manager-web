import { cn } from '@/lib/utils';
import { useState, useMemo } from 'react';
import { useInvitesQuery, useInviteDetailQuery, usePoolsQuery } from '@/queries/canva.queries';
import {
  useCreateInviteMutation,
  useReinviteOrderMutation,
  useExtendInviteMutation,
  useCancelInviteMutation,
  useResolveInviteMutation,
} from '@/queries/canva.mutations';
import { usePermission } from '@/hooks/use-permission';
import { CanvaRole, InviteItem } from '@/schemas/canva.schemas';
import {
  ColumnDef,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import {
  Card,
  CardHeader,
  CardTable,
  CardFooter,
} from '@/components/ui/card';
import {
  Toolbar,
  ToolbarActions,
  ToolbarDescription,
  ToolbarHeading,
  ToolbarPageTitle,
} from '@/partials/common/toolbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import {
  RefreshCw,
  Search,
  Plus,
  Calendar,
  XCircle,
  CheckCircle2,
  RotateCcw,
  Eye,
  AlertTriangle,
} from 'lucide-react';
import {
  formatDateTime,
  formatRelativeTime,
  maskEmail,
  getFailureReasonLabel,
  getInviteStatusConfig,
  isInviteCancellable,
  isInviteReinvitable,
  poolBadgeClass,
  poolLabel,
} from '@/lib/canva-utils';

export function InvitesPage() {
  const { canMutate, canRevealEmail } = usePermission();
  // reveal=true so reinvite can resend to the real email (BE drops it without
  // the canva:email_reveal permission).
  const { data: invites = [], isLoading, refetch } = useInvitesQuery({ reveal: true });

  const createInviteMutation = useCreateInviteMutation();
  const reinviteMutation = useReinviteOrderMutation();
  const extendMutation = useExtendInviteMutation();
  const cancelMutation = useCancelInviteMutation();
  const resolveMutation = useResolveInviteMutation();

  // Search & Filter
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [poolFilter, setPoolFilter] = useState<string>('all');

  // Detail Sheet state
  const [selectedOrderCode, setSelectedOrderCode] = useState<string | null>(null);
  const { data: inviteDetail, isLoading: detailLoading } = useInviteDetailQuery(
    selectedOrderCode || '',
  );

  // Create Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [formOrderCode, setFormOrderCode] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const { data: pools = [] } = usePoolsQuery();
  const [formPoolChoice, setFormPool] = useState('');
  const formPool = formPoolChoice || pools[0]?.pool || '';
  const [formDays, setFormDays] = useState('365');
  const [formRole, setFormRole] = useState<CanvaRole>('B');
  const [formRunImmediately, setFormRunImmediately] = useState(true);

  // Extend Modal state
  const [extendTarget, setExtendTarget] = useState<InviteItem | null>(null);
  const [extendDays, setExtendDays] = useState('30');

  // Cancel Confirmation state
  const [cancelTarget, setCancelTarget] = useState<InviteItem | null>(null);

  // Resolve Modal state
  const [resolveTarget, setResolveTarget] = useState<{ order_code: string } | null>(null);
  const [resolveAction, setResolveAction] = useState<'joined' | 'not_joined_expired'>('joined');
  const [resolveNote, setResolveNote] = useState('');

  // Auto generate random order code
  const generateRandomOrderCode = () => {
    const code = 'ORD-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    setFormOrderCode(code);
  };

  // Reinvite = next attempt for the same email (service re-invites from the
  // expired attempt `attempt - 1`).
  const handleReinvite = (orderCode: string, email: string | null | undefined, attempt: number | null) => {
    if (!email) return;
    reinviteMutation.mutate({ orderCode, email, attempt: (attempt ?? 1) + 1 });
  };

  // Filtered invites
  const filteredInvites = useMemo(() => {
    const q = search.toLowerCase();
    return invites.filter((item) => {
      const matchSearch =
        item.order_code.toLowerCase().includes(q) ||
        (item.email ?? item.email_masked ?? '').toLowerCase().includes(q);

      const matchStatus = statusFilter === 'all' || item.status === statusFilter;
      const matchPool = poolFilter === 'all' || item.pool === poolFilter;

      return matchSearch && matchStatus && matchPool;
    });
  }, [invites, search, statusFilter, poolFilter]);

  // Columns definition
  const columns = useMemo<ColumnDef<InviteItem>[]>(
    () => [
      {
        accessorKey: 'order_code',
        header: 'Mã đơn',
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => setSelectedOrderCode(item.order_code)}
                className="font-mono font-semibold text-primary hover:underline text-left"
              >
                {item.order_code}
              </button>
              <div className="text-xs text-muted-foreground">
                {formatRelativeTime(item.created_at)}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'email',
        header: 'Email khách hàng',
        cell: ({ row }) => (
          <span className="font-medium text-foreground">
            {row.original.email
              ? maskEmail(row.original.email, canRevealEmail)
              : row.original.email_masked ?? '-'}
          </span>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => {
          const cfg = getInviteStatusConfig(row.original.status);
          const reason = getFailureReasonLabel(row.original.failure_reason);
          // last_error carries the raw Canva/worker error behind e.g. worker_error.
          const lastError = row.original.last_error;
          return (
            <div className="flex flex-col items-start gap-1 max-w-64">
              <Badge variant={cfg.variant} className="capitalize text-xs">
                {cfg.label}
              </Badge>
              {reason && <span className="text-xs text-muted-foreground">{reason}</span>}
              {lastError && (
                <span className="text-xs text-destructive break-all line-clamp-2" title={lastError}>
                  {lastError}
                </span>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'pool',
        header: 'Shop',
        cell: ({ row }) => (
          <Badge
            variant="outline"
            className={cn('text-xs font-semibold whitespace-nowrap', poolBadgeClass(pools, row.original.pool))}
          >
            {poolLabel(pools, row.original.pool)}
          </Badge>
        ),
      },
      {
        accessorKey: 'attempt',
        header: 'Lần thử',
        cell: ({ row }) => (
          <span className="text-xs font-mono text-muted-foreground">
            #{row.original.attempt ?? 1}
          </span>
        ),
      },
      {
        accessorKey: 'team_id',
        header: 'Team gán',
        cell: ({ row }) => {
          const item = row.original;
          return item.team_id ? (
            <span className="text-xs font-mono font-medium">Team #{item.team_id}</span>
          ) : (
            <span className="text-xs text-muted-foreground italic">Chưa gán</span>
          );
        },
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2"
                title="Xem chi tiết"
                onClick={() => setSelectedOrderCode(item.order_code)}
              >
                <Eye className="size-3.5" />
              </Button>

              {canMutate && (
                <>
                  {isInviteReinvitable(item.status) && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2"
                      title="Gửi lại lời mời"
                      disabled={reinviteMutation.isPending || !item.email}
                      onClick={() => handleReinvite(item.order_code, item.email, item.attempt)}
                    >
                      <RotateCcw className="size-3.5" />
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2"
                    title="Gia hạn thời hạn"
                    onClick={() => {
                      setExtendTarget(item);
                      setExtendDays('30');
                    }}
                  >
                    <Calendar className="size-3.5" />
                  </Button>

                  {isInviteCancellable(item.status) && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2 text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                      title="Huỷ đơn"
                      onClick={() => setCancelTarget(item)}
                    >
                      <XCircle className="size-3.5" />
                    </Button>
                  )}
                </>
              )}
            </div>
          );
        },
      },
    ],
    [canMutate, canRevealEmail, reinviteMutation.isPending, pools],
  );

  const table = useReactTable({
    data: filteredInvites,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    initialState: {
      pagination: { pageSize: 15 },
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEmail.trim()) return;

    const orderCode = formOrderCode.trim() || 'ORD-' + Math.random().toString(36).substring(2, 8).toUpperCase();

    createInviteMutation.mutate(
      {
        order_code: orderCode,
        email: formEmail.trim(),
        attempt: 1,
        subscription_days: Number(formDays),
        pool: formPool,
        role: formRole,
        run_immediately: formRunImmediately,
      },
      {
        onSuccess: () => {
          setCreateModalOpen(false);
          setFormEmail('');
          setFormOrderCode('');
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Quản Lý Đơn Cấp Ghế Canva" />
          <ToolbarDescription>
            Theo dõi, xử lý và tạo mới các đơn mời tham gia nhóm Canva Pro cho khách hàng.
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`size-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          {canMutate && (
            <Button
              size="sm"
              onClick={() => {
                generateRandomOrderCode();
                setCreateModalOpen(true);
              }}
            >
              <Plus className="size-4 mr-1.5" />
              Tạo đơn mời mới
            </Button>
          )}
        </ToolbarActions>
      </Toolbar>

      {/* Card with DataGrid */}
      <DataGrid table={table} recordCount={filteredInvites.length} isLoading={isLoading}>
        <Card className="border border-border shadow-xs">
          <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm theo mã đơn (ORD-...) hoặc email..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[160px] h-9 text-xs">
                  <SelectValue placeholder="Trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả trạng thái</SelectItem>
                  <SelectItem value="joined">Đã tham gia (joined)</SelectItem>
                  <SelectItem value="invited">Đã mời (invited)</SelectItem>
                  <SelectItem value="queued">Chờ xử lý (queued)</SelectItem>
                  <SelectItem value="failed">Thất bại (failed)</SelectItem>
                  <SelectItem value="expired">Hết hạn (expired)</SelectItem>
                  <SelectItem value="cancelled">Đã huỷ (cancelled)</SelectItem>
                </SelectContent>
              </Select>

              <Select value={poolFilter} onValueChange={setPoolFilter}>
                <SelectTrigger className="w-[170px] h-9 text-xs">
                  <SelectValue placeholder="Shop" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả shop</SelectItem>
                  {pools.map((p) => (
                    <SelectItem key={p.pool} value={p.pool}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="text-xs text-muted-foreground font-medium">
              Tổng số: <strong className="text-foreground">{filteredInvites.length}</strong> đơn hàng
            </div>
          </CardHeader>

          <CardTable>
            <DataGridTable />
          </CardTable>

          <CardFooter className="py-3 px-6 border-t border-border">
            <DataGridPagination />
          </CardFooter>
        </Card>
      </DataGrid>

      {/* Detail Sheet */}
      <Sheet
        open={Boolean(selectedOrderCode)}
        onOpenChange={(open) => !open && setSelectedOrderCode(null)}
      >
        <SheetContent className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="font-mono text-lg flex items-center gap-2">
              <span>Đơn {selectedOrderCode}</span>
              {inviteDetail && (
                <Badge
                  variant={getInviteStatusConfig(inviteDetail.status).variant}
                  className="text-xs capitalize"
                >
                  {getInviteStatusConfig(inviteDetail.status).label}
                </Badge>
              )}
            </SheetTitle>
            <SheetDescription>
              Chi tiết lịch sử xử lý, phân bổ team và liên kết mời Canva.
            </SheetDescription>
          </SheetHeader>

          {detailLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Đang tải thông tin chi tiết...
            </div>
          ) : inviteDetail ? (
            <div className="space-y-6 py-4 text-sm">
              <div className="space-y-3 rounded-lg border p-3.5 bg-muted/30">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Email:</span>
                  <span className="font-medium text-foreground">
                    {inviteDetail.email ? maskEmail(inviteDetail.email, canRevealEmail) : '-'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Gói gia hạn:</span>
                  <span className="font-medium text-foreground">
                    {inviteDetail.subscription_days
                      ? `${inviteDetail.subscription_days} ngày`
                      : 'Vĩnh viễn'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shop:</span>
                  <Badge variant="outline" className={cn('font-semibold', poolBadgeClass(pools, inviteDetail.pool))}>
                    {poolLabel(pools, inviteDetail.pool)}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Team Canva:</span>
                  <span className="font-mono font-medium">
                    {inviteDetail.reservation.team_ref
                      ? `Team #${inviteDetail.reservation.team_ref}`
                      : 'Chưa gán'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Giữ chỗ (Hold):</span>
                  <span className="font-medium capitalize">
                    {inviteDetail.reservation.hold_state}
                    {inviteDetail.reservation.hold_reason
                      ? ` (${inviteDetail.reservation.hold_reason})`
                      : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Lần thử gửi:</span>
                  <span className="font-mono font-medium">{inviteDetail.attempt ?? '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Vào team lúc:</span>
                  <span className="text-muted-foreground">
                    {formatDateTime(inviteDetail.joined_at)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Hết hạn:</span>
                  <span className="text-muted-foreground">
                    {formatDateTime(inviteDetail.membership_expires_at)}
                  </span>
                </div>
              </div>

              {/* History Timeline */}
              <div className="space-y-3">
                <h4 className="font-semibold text-xs uppercase tracking-wider text-muted-foreground">
                  Lịch sử sự kiện đơn
                </h4>
                {inviteDetail.history && inviteDetail.history.length > 0 ? (
                  <div className="border-l-2 border-primary/40 pl-4 space-y-4">
                    {inviteDetail.history.map((h, i) => (
                      <div key={i} className="relative space-y-0.5 text-xs">
                        <div className="absolute -left-[21px] top-1 size-2.5 rounded-full bg-primary" />
                        <div className="font-medium text-foreground">
                          Lần thử #{h.attempt} • {getInviteStatusConfig(h.status).label}
                        </div>
                        <div className="text-muted-foreground line-clamp-2">
                          {h.email ? maskEmail(h.email, canRevealEmail) : '-'} • {h.pool}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground italic">
                    Chưa có nhật ký chi tiết cho đơn này.
                  </div>
                )}
              </div>

              {/* Quick action buttons in drawer */}
              {canMutate && (
                <div className="pt-4 border-t flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={reinviteMutation.isPending || !inviteDetail.email}
                    onClick={() =>
                      handleReinvite(inviteDetail.order_code, inviteDetail.email, inviteDetail.attempt)
                    }
                  >
                    <RotateCcw className="size-3.5 mr-1" />
                    Gửi lại mời
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setResolveTarget(inviteDetail);
                      setResolveNote('');
                    }}
                  >
                    <CheckCircle2 className="size-3.5 mr-1" />
                    Xử lý đơn
                  </Button>
                </div>
              )}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Create Invite Modal */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent>
          <form onSubmit={handleCreateSubmit}>
            <DialogHeader>
              <DialogTitle>Tạo Đơn Mời Canva Pro Mới</DialogTitle>
              <DialogDescription>
                Hệ thống sẽ giữ chỗ tự động và điều phối gửi lời mời cho khách hàng.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <Label htmlFor="orderCode">Mã đơn hàng</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 text-xs text-primary"
                    onClick={generateRandomOrderCode}
                  >
                    Sinh mã ngẫu nhiên
                  </Button>
                </div>
                <Input
                  id="orderCode"
                  value={formOrderCode}
                  onChange={(e) => setFormOrderCode(e.target.value)}
                  placeholder="ORD-XXXXXX"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="orderEmail">Email khách hàng</Label>
                <Input
                  id="orderEmail"
                  type="email"
                  placeholder="khachhang@gmail.com"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Shop</Label>
                  <Select value={formPool} onValueChange={setFormPool}>
                    <SelectTrigger>
                      <SelectValue placeholder="Chọn shop" />
                    </SelectTrigger>
                    <SelectContent>
                      {pools.map((p) => (
                        <SelectItem key={p.pool} value={p.pool}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Thời gian gói</Label>
                  <Select value={formDays} onValueChange={setFormDays}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="7">7 ngày</SelectItem>
                      <SelectItem value="30">30 ngày (1 tháng)</SelectItem>
                      <SelectItem value="90">90 ngày (3 tháng)</SelectItem>
                      <SelectItem value="180">180 ngày (6 tháng)</SelectItem>
                      <SelectItem value="365">365 ngày (1 năm)</SelectItem>
                      <SelectItem value="0">Vô thời hạn</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Vai trò Canva</Label>
                <Select value={formRole} onValueChange={(v) => setFormRole(v as CanvaRole)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="B">Thành viên (Member)</SelectItem>
                    <SelectItem value="C">Nhà thiết kế (Designer)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <Checkbox
                  id="runNow"
                  checked={formRunImmediately}
                  onCheckedChange={(c) => setFormRunImmediately(Boolean(c))}
                />
                <Label htmlFor="runNow" className="text-xs cursor-pointer">
                  Gửi lời mời ngay lập tức (Bỏ qua chu kỳ worker)
                </Label>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateModalOpen(false)}
              >
                Huỷ
              </Button>
              <Button type="submit" disabled={createInviteMutation.isPending}>
                {createInviteMutation.isPending ? 'Đang tạo đơn...' : 'Tạo đơn ngay'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Extend Modal */}
      <Dialog
        open={Boolean(extendTarget)}
        onOpenChange={(open) => !open && setExtendTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Gia Hạn Đơn Hàng</DialogTitle>
            <DialogDescription>
              Mã đơn: <span className="font-mono font-semibold">{extendTarget?.order_code}</span> ({extendTarget?.email ?? extendTarget?.email_masked})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Số ngày gia hạn thêm</Label>
              <Select value={extendDays} onValueChange={setExtendDays}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">+7 ngày</SelectItem>
                  <SelectItem value="30">+30 ngày (1 tháng)</SelectItem>
                  <SelectItem value="90">+90 ngày (3 tháng)</SelectItem>
                  <SelectItem value="180">+180 ngày (6 tháng)</SelectItem>
                  <SelectItem value="365">+365 ngày (1 năm)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setExtendTarget(null)}>
              Huỷ
            </Button>
            <Button
              disabled={extendMutation.isPending}
              onClick={() => {
                if (extendTarget) {
                  extendMutation.mutate(
                    {
                      orderCode: extendTarget.order_code,
                      days: Number(extendDays) || 30,
                    },
                    {
                      onSuccess: () => setExtendTarget(null),
                    },
                  );
                }
              }}
            >
              {extendMutation.isPending ? 'Đang gia hạn...' : 'Xác nhận gia hạn'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Order Alert */}
      <AlertDialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => !open && setCancelTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="size-5" />
              Huỷ đơn hàng {cancelTarget?.order_code}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Hệ thống sẽ thu hồi lời mời Canva (nếu đã gửi) và giải phóng ghế đã giữ cho đơn này.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Đóng</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              disabled={cancelMutation.isPending}
              onClick={() => {
                if (cancelTarget) {
                  cancelMutation.mutate(
                    { orderCode: cancelTarget.order_code, pool: cancelTarget.pool },
                    { onSuccess: () => setCancelTarget(null) },
                  );
                }
              }}
            >
              Huỷ đơn
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Resolve Stuck Order Dialog */}
      <Dialog
        open={Boolean(resolveTarget)}
        onOpenChange={(open) => !open && setResolveTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xử Lý Đơn Hàng Thủ Công</DialogTitle>
            <DialogDescription>
              Giải quyết trạng thái cho đơn kẹt {resolveTarget?.order_code}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Hành động xử lý</Label>
              <Select
                value={resolveAction}
                onValueChange={(v) => setResolveAction(v as 'joined' | 'not_joined_expired')}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="joined">Đánh dấu đã tham gia (Joined)</SelectItem>
                  <SelectItem value="not_joined_expired">
                    Khách không vào, đóng đơn hết hạn (Not joined)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="resolveNote">Ghi chú lý do</Label>
              <Input
                id="resolveNote"
                placeholder="Khách đã vào team bằng link khác..."
                value={resolveNote}
                onChange={(e) => setResolveNote(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setResolveTarget(null)}>
              Huỷ
            </Button>
            <Button
              disabled={resolveMutation.isPending}
              onClick={() => {
                if (resolveTarget) {
                  resolveMutation.mutate(
                    {
                      orderCode: resolveTarget.order_code,
                      resolution: resolveAction,
                      note: resolveNote || undefined,
                    },
                    {
                      onSuccess: () => setResolveTarget(null),
                    },
                  );
                }
              }}
            >
              {resolveMutation.isPending ? 'Đang lưu...' : 'Xác nhận xử lý'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

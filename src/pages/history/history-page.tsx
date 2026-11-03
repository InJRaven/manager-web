import { useEffect, useMemo, useState } from 'react';
import { useHistoryQuery, useTeamsQuery } from '@/queries/canva.queries';
import { useDeleteHistoryMutation } from '@/queries/canva.mutations';
import { useAuth } from '@/auth/context/auth-context';
import { HISTORY_ACTIONS, HistoryItem } from '@/schemas/canva.schemas';
import {
  ColumnDef,
  getCoreRowModel,
  PaginationState,
  useReactTable,
} from '@tanstack/react-table';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { Card, CardHeader, CardTable, CardFooter } from '@/components/ui/card';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { RefreshCw, Search, Trash2 } from 'lucide-react';
import { formatDateTime, formatRelativeTime } from '@/lib/canva-utils';

const ACTION_LABELS: Record<
  string,
  { label: string; variant: 'info' | 'success' | 'destructive' | 'warning' | 'secondary' }
> = {
  invited: { label: 'Đã mời', variant: 'info' },
  joined: { label: 'Đã vào team', variant: 'success' },
  kicked: { label: 'Bị kick (admin)', variant: 'destructive' },
  expired_kicked: { label: 'Tự kick khi hết hạn', variant: 'warning' },
  left: { label: 'Tự rời / xoá trên Canva', variant: 'secondary' },
};

const REASON_LABELS: Record<string, string> = {
  subscription_expired: 'Hết hạn gói',
  removed_by_admin: 'Admin kick tay',
  not_in_canva_roster: 'Không còn trong team trên Canva',
  seen_in_roster_scan: 'Phát hiện khi quét team',
};

function actorLabel(actor: string | null) {
  if (actor === 'worker') return 'Hệ thống (tự động)';
  if (actor === 'canva') return 'Canva (ngoài hệ thống)';
  return actor || '-';
}

// <input type="date"> value (local day) -> ISO instant at local midnight.
function dayStartIso(day: string, addDays = 0) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d + addDays).toISOString();
}

export function HistoryPage() {
  const { can } = useAuth();
  const canDelete = can('canva:history_delete');

  const [emailInput, setEmailInput] = useState('');
  const [email, setEmail] = useState('');
  const [action, setAction] = useState('all');
  const [teamId, setTeamId] = useState('all');
  const [fromDay, setFromDay] = useState('');
  const [toDay, setToDay] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 20 });
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirm, setConfirm] = useState<{ ids?: number[]; all?: boolean } | null>(null);

  // Debounce the email search; any filter change goes back to page 1.
  useEffect(() => {
    const t = setTimeout(() => setEmail(emailInput.trim()), 400);
    return () => clearTimeout(t);
  }, [emailInput]);
  useEffect(() => {
    setPagination((p) => ({ ...p, pageIndex: 0 }));
    setSelected(new Set());
  }, [email, action, teamId, fromDay, toDay]);

  const { data: teams = [] } = useTeamsQuery();
  const { data, isLoading, isFetching, refetch } = useHistoryQuery({
    email,
    action: action === 'all' ? undefined : action,
    teamId: teamId === 'all' ? undefined : Number(teamId),
    since: fromDay ? dayStartIso(fromDay) : undefined,
    until: toDay ? dayStartIso(toDay, 1) : undefined,
    limit: pagination.pageSize,
    offset: pagination.pageIndex * pagination.pageSize,
  });
  const items = useMemo(() => data?.items ?? [], [data]);
  const total = data?.total ?? 0;
  const deleteMutation = useDeleteHistoryMutation();

  const columns = useMemo<ColumnDef<HistoryItem>[]>(() => {
    const cols: ColumnDef<HistoryItem>[] = [
      {
        accessorKey: 'at',
        header: 'Thời gian',
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs whitespace-nowrap">
            <div className="text-foreground">{formatDateTime(row.original.at)}</div>
            <div className="text-muted-foreground">{formatRelativeTime(row.original.at)}</div>
          </div>
        ),
      },
      {
        accessorKey: 'action',
        header: 'Hành động',
        cell: ({ row }) => {
          const cfg = ACTION_LABELS[row.original.action];
          return (
            <Badge variant={cfg?.variant ?? 'secondary'} appearance="light" className="text-xs whitespace-nowrap">
              {cfg?.label ?? row.original.action}
            </Badge>
          );
        },
      },
      {
        id: 'member',
        header: 'Thành viên',
        cell: ({ row }) => {
          const h = row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <div className="font-semibold text-foreground">{h.member_email}</div>
              <div>
                Khách:{' '}
                {h.customer_name ? (
                  <span className="text-foreground">{h.customer_name}</span>
                ) : (
                  <span className="italic text-muted-foreground">chưa đặt tên</span>
                )}
              </div>
              {h.member_name && <div className="text-muted-foreground">Canva: {h.member_name}</div>}
            </div>
          );
        },
      },
      {
        id: 'team',
        header: 'Team',
        cell: ({ row }) => {
          const h = row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <div className="font-medium text-foreground">{h.team_name || `Team #${h.team_id ?? '-'}`}</div>
              <div className="flex items-center gap-1.5 text-muted-foreground">
                {h.pool && (
                  <Badge variant="outline" size="sm" className="text-[10px]">
                    {h.pool}
                  </Badge>
                )}
                {h.external_team_id && <span className="font-mono">{h.external_team_id}</span>}
              </div>
            </div>
          );
        },
      },
      {
        id: 'owner',
        header: 'Chủ team',
        cell: ({ row }) => {
          const h = row.original;
          return (
            <div className="space-y-0.5 text-xs">
              <div className="font-medium text-foreground">{h.owner_name || '-'}</div>
              <div className="text-muted-foreground">{h.owner_email || '-'}</div>
            </div>
          );
        },
      },
      {
        id: 'reason',
        header: 'Lý do',
        cell: ({ row }) => {
          const h = row.original;
          return (
            <div className="space-y-0.5 text-xs max-w-[220px]">
              <div className="text-foreground">{h.reason ? (REASON_LABELS[h.reason] ?? h.reason) : '-'}</div>
              {h.note && <div className="italic text-muted-foreground break-words">“{h.note}”</div>}
              {h.order_code && <div className="font-mono text-muted-foreground">Đơn: {h.order_code}</div>}
            </div>
          );
        },
      },
      {
        accessorKey: 'actor',
        header: 'Người thao tác',
        cell: ({ row }) => (
          <span className="text-xs font-medium text-foreground whitespace-nowrap">
            {actorLabel(row.original.actor)}
          </span>
        ),
      },
    ];
    if (!canDelete) return cols;
    return [
      {
        id: 'select',
        header: () => (
          <input
            type="checkbox"
            aria-label="Chọn tất cả"
            checked={items.length > 0 && items.every((i) => selected.has(i.id))}
            onChange={(e) =>
              setSelected(e.target.checked ? new Set(items.map((i) => i.id)) : new Set())
            }
          />
        ),
        cell: ({ row }) => (
          <input
            type="checkbox"
            aria-label="Chọn dòng"
            checked={selected.has(row.original.id)}
            onChange={(e) =>
              setSelected((prev) => {
                const next = new Set(prev);
                if (e.target.checked) next.add(row.original.id);
                else next.delete(row.original.id);
                return next;
              })
            }
          />
        ),
      },
      ...cols,
      {
        id: 'delete',
        header: '',
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-destructive"
            onClick={() => setConfirm({ ids: [row.original.id] })}
          >
            <Trash2 className="size-3.5" />
          </Button>
        ),
      },
    ];
  }, [canDelete, items, selected]);

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    pageCount: Math.max(1, Math.ceil(total / pagination.pageSize)),
    state: { pagination },
    onPaginationChange: setPagination,
  });

  const confirmText = confirm?.all
    ? 'Xoá TOÀN BỘ lịch sử kick / mời? Không thể hoàn tác.'
    : `Xoá ${confirm?.ids?.length ?? 0} dòng lịch sử đã chọn? Không thể hoàn tác.`;

  return (
    <div className="flex flex-col gap-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Lịch Sử Kick / Mời" />
          <ToolbarDescription>
            Ai được mời, vào team, bị kick hoặc tự rời — kèm chủ team, lý do và người thao tác.
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          {canDelete && selected.size > 0 && (
            <Button variant="outline" size="sm" onClick={() => setConfirm({ ids: [...selected] })}>
              <Trash2 className="size-4 mr-1.5" />
              Xoá đã chọn ({selected.size})
            </Button>
          )}
          {canDelete && (
            <Button variant="destructive" size="sm" onClick={() => setConfirm({ all: true })} disabled={!total}>
              <Trash2 className="size-4 mr-1.5" />
              Xoá toàn bộ
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`size-4 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        </ToolbarActions>
      </Toolbar>

      <DataGrid table={table} recordCount={total} isLoading={isLoading}>
        <Card className="border border-border shadow-xs">
          <CardHeader className="py-4 px-6 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm email thành viên..."
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Select value={action} onValueChange={setAction}>
                <SelectTrigger className="w-[190px] h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả hành động</SelectItem>
                  {HISTORY_ACTIONS.map((a) => (
                    <SelectItem key={a} value={a}>
                      {ACTION_LABELS[a].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={teamId} onValueChange={setTeamId}>
                <SelectTrigger className="w-[200px] h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả team</SelectItem>
                  {teams.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.team_name || `Team #${t.id}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Input
                  type="date"
                  value={fromDay}
                  onChange={(e) => setFromDay(e.target.value)}
                  className="h-9 text-xs w-[140px]"
                  aria-label="Từ ngày"
                />
                <span>→</span>
                <Input
                  type="date"
                  value={toDay}
                  onChange={(e) => setToDay(e.target.value)}
                  className="h-9 text-xs w-[140px]"
                  aria-label="Đến ngày"
                />
              </div>
            </div>
            <div className="text-xs text-muted-foreground font-medium">
              Tổng: <strong className="text-foreground">{total}</strong> dòng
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

      <AlertDialog open={Boolean(confirm)} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá lịch sử</AlertDialogTitle>
            <AlertDialogDescription>{confirmText}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setConfirm(null)}>Huỷ</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (!confirm) return;
                deleteMutation.mutate(confirm, {
                  onSuccess: () => {
                    setConfirm(null);
                    setSelected(new Set());
                  },
                });
              }}
            >
              {deleteMutation.isPending ? 'Đang xoá...' : 'Xoá'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

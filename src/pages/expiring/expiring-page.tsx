import { useState, useMemo } from 'react';
import { useExpiringMembersQuery } from '@/queries/canva.queries';
import {
  useTriggerExpireSweepMutation,
  useExtendMemberExpirationMutation,
  useRemoveTeamMemberMutation,
} from '@/queries/canva.mutations';
import { usePermission } from '@/hooks/use-permission';
import { ExpiringMember } from '@/schemas/canva.schemas';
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
import {
  RefreshCw,
  Search,
  Zap,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import {
  formatDateTime,
  maskEmail,
  getDaysRemaining,
} from '@/lib/canva-utils';
import { Link } from 'react-router';

export function ExpiringPage() {
  const { canMutate, canRevealEmail } = usePermission();

  const [withinDays, setWithinDays] = useState('7');
  const [search, setSearch] = useState('');

  const {
    data: expiringMembers = [],
    isLoading,
    refetch,
  } = useExpiringMembersQuery({ withinDays: Number(withinDays) || 7 });

  const sweepMutation = useTriggerExpireSweepMutation();
  const extendMutation = useExtendMemberExpirationMutation();
  const removeMutation = useRemoveTeamMemberMutation();

  const [sweepConfirmOpen, setSweepConfirmOpen] = useState(false);
  const [kickTarget, setKickTarget] = useState<ExpiringMember | null>(null);

  // Filtered members
  const filtered = useMemo(() => {
    return expiringMembers.filter((m) =>
      m.email.toLowerCase().includes(search.toLowerCase()),
    );
  }, [expiringMembers, search]);

  const columns = useMemo<ColumnDef<ExpiringMember>[]>(
    () => [
      {
        accessorKey: 'email',
        header: 'Email thành viên',
        cell: ({ row }) => (
          <span className="font-medium text-foreground">
            {maskEmail(row.original.email, canRevealEmail)}
          </span>
        ),
      },
      {
        accessorKey: 'team_id',
        header: 'Team Canva',
        cell: ({ row }) => {
          const m = row.original;
          return (
            <Link
              to={`/teams?teamId=${m.team_id}`}
              className="font-mono text-xs text-primary hover:underline font-semibold"
            >
              {m.team_name ?? `Team #${m.team_id}`}
            </Link>
          );
        },
      },
      {
        accessorKey: 'membership_expires_at',
        header: 'Thời hạn sử dụng',
        cell: ({ row }) => {
          const rem = getDaysRemaining(row.original.membership_expires_at);
          return (
            <div className="space-y-0.5">
              <div className="text-xs font-medium text-foreground">
                {formatDateTime(row.original.membership_expires_at)}
              </div>
              <Badge
                variant={rem.isExpired ? 'destructive' : rem.isNear ? 'warning' : 'outline'}
                className="text-xs font-mono"
              >
                {rem.label}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Thao tác nhanh',
        cell: ({ row }) => {
          const m = row.original;
          if (!canMutate) return null;

          return (
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={extendMutation.isPending}
                onClick={() =>
                  extendMutation.mutate({
                    teamId: m.team_id,
                    email: m.email,
                    days: 7,
                  })
                }
              >
                +7 ngày
              </Button>

              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={extendMutation.isPending}
                onClick={() =>
                  extendMutation.mutate({
                    teamId: m.team_id,
                    email: m.email,
                    days: 30,
                  })
                }
              >
                +30 ngày
              </Button>

              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2 text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                title="Kick khỏi team ngay"
                onClick={() => setKickTarget(m)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          );
        },
      },
    ],
    [canMutate, canRevealEmail, extendMutation],
  );

  const table = useReactTable({
    data: filtered,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    initialState: {
      pagination: { pageSize: 15 },
    },
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Thành Viên Sắp Hết Hạn" />
          <ToolbarDescription>
            Danh sách khách hàng sắp đến hạn kết thúc quyền lợi Canva Pro để chủ động gia hạn hoặc thu hồi.
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`size-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          {canMutate && (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setSweepConfirmOpen(true)}
              disabled={sweepMutation.isPending}
            >
              <Zap className="size-4 mr-1.5" />
              Quét & Dọn hết hạn ngay
            </Button>
          )}
        </ToolbarActions>
      </Toolbar>

      {/* Card with DataGrid */}
      <DataGrid table={table} recordCount={filtered.length} isLoading={isLoading}>
        <Card className="border border-border shadow-xs">
          <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm theo email thành viên..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <Select value={withinDays} onValueChange={setWithinDays}>
                <SelectTrigger className="w-[180px] h-9 text-xs">
                  <SelectValue placeholder="Khoảng thời gian" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Trong vòng 1 ngày</SelectItem>
                  <SelectItem value="3">Trong vòng 3 ngày</SelectItem>
                  <SelectItem value="7">Trong vòng 7 ngày</SelectItem>
                  <SelectItem value="14">Trong vòng 14 ngày</SelectItem>
                  <SelectItem value="30">Trong vòng 30 ngày</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="text-xs text-muted-foreground font-medium">
              Tìm thấy: <strong className="text-foreground">{filtered.length}</strong> thành viên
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

      {/* Sweep Confirmation Alert */}
      <AlertDialog open={sweepConfirmOpen} onOpenChange={setSweepConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="size-5" />
              Chạy tác vụ dọn dẹp (Expire Sweep)?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Lệnh này sẽ rà soát toàn bộ các team và tự động xoá ngay các thành viên đã quá hạn sử dụng.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ bỏ</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              onClick={() => {
                sweepMutation.mutate();
                setSweepConfirmOpen(false);
              }}
            >
              Tiến hành quét dọn
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Kick Single Member Alert */}
      <AlertDialog
        open={Boolean(kickTarget)}
        onOpenChange={(open) => !open && setKickTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="size-5" />
              Kick thành viên {kickTarget?.email}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Thành viên này sẽ bị thu hồi quyền truy cập khỏi {kickTarget?.team_name ?? `Team #${kickTarget?.team_id}`}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ bỏ</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              disabled={removeMutation.isPending}
              onClick={() => {
                if (kickTarget) {
                  removeMutation.mutate(
                    {
                      teamId: kickTarget.team_id,
                      email: kickTarget.email,
                      userId: kickTarget.user_id ?? undefined,
                    },
                    {
                      onSuccess: () => setKickTarget(null),
                    },
                  );
                }
              }}
            >
              Xác nhận kick
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

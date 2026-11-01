import { useState, useMemo } from 'react';
import { useTeamsQuery } from '@/queries/canva.queries';
import {
  useScanTeamMutation,
  useScanAllTeamsMutation,
  useSetTeamOpsPauseMutation,
  useCreateManualTeamMutation,
} from '@/queries/canva.mutations';
import { usePermission } from '@/hooks/use-permission';
import { CanvaTeam, POOLS, Pool, DEFAULT_POOL } from '@/schemas/canva.schemas';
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
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { Label } from '@/components/ui/label';
import {
  RefreshCw,
  Search,
  Plus,
  Play,
  Pause,
  Scan,
  Eye,
} from 'lucide-react';
import { formatRelativeTime } from '@/lib/canva-utils';
import { Link } from 'react-router';

export function TeamsPage() {
  const { canMutate, isOwner } = usePermission();
  const { data: teams = [], isLoading, refetch } = useTeamsQuery();

  const scanTeamMutation = useScanTeamMutation();
  const scanAllMutation = useScanAllTeamsMutation();
  const setOpsPauseMutation = useSetTeamOpsPauseMutation();
  const createTeamMutation = useCreateManualTeamMutation();

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [selectedPool, setSelectedPool] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modals state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamPool, setNewTeamPool] = useState<Pool>(DEFAULT_POOL);
  const [newTeamCanvaId, setNewTeamCanvaId] = useState('');
  const [newTeamSessionId, setNewTeamSessionId] = useState('1');

  // Ops pause confirmation
  const [pauseTarget, setPauseTarget] = useState<{ team: CanvaTeam; pause: boolean } | null>(null);

  // Filtered data
  const filteredTeams = useMemo(() => {
    const q = search.toLowerCase();
    return teams.filter((team) => {
      const matchSearch =
        (team.team_name ?? '').toLowerCase().includes(q) ||
        (team.external_team_id ?? '').toLowerCase().includes(q) ||
        String(team.id).includes(search);

      const matchPool = selectedPool === 'all' || team.pool === selectedPool;

      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && !team.ops_paused && team.health === 'ok') ||
        (statusFilter === 'paused' && team.ops_paused) ||
        (statusFilter === 'unhealthy' && team.health !== 'ok');

      return matchSearch && matchPool && matchStatus;
    });
  }, [teams, search, selectedPool, statusFilter]);

  // TanStack Table Columns
  const columns = useMemo<ColumnDef<CanvaTeam>[]>(
    () => [
      {
        accessorKey: 'team_name',
        header: 'Tên Team & ID',
        cell: ({ row }) => {
          const team = row.original;
          return (
            <div className="space-y-0.5">
              <Link
                to={`/teams/${team.id}`}
                className="font-semibold text-primary hover:underline flex items-center gap-1.5"
              >
                {team.team_name ?? `Team #${team.id}`}
              </Link>
              <div className="text-xs text-muted-foreground font-mono">
                ID #{team.id} • Canva: {team.external_team_id ?? '-'}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'pool',
        header: 'Pool',
        cell: ({ row }) => (
          <Badge variant="outline" className="font-semibold font-mono">
            {row.original.pool}
          </Badge>
        ),
      },
      {
        accessorKey: 'capacity',
        header: 'Dung lượng ghế',
        cell: ({ row }) => {
          const team = row.original;
          const max = team.capacity ?? 0;
          const used = team.members_count;
          const percent = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;

          return (
            <div className="w-36 space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{used}</span>
                <span>/ {max} ghế ({percent}%)</span>
              </div>
              <Progress
                value={percent}
                className={percent >= 90 ? 'bg-muted text-rose-500' : ''}
              />
            </div>
          );
        },
      },
      {
        accessorKey: 'health',
        header: 'Sức khoẻ',
        cell: ({ row }) => {
          const health = row.original.health;
          const variant =
            health === 'ok'
              ? 'success'
              : health === 'degraded'
              ? 'warning'
              : 'destructive';

          return (
            <Badge variant={variant} className="capitalize">
              {health}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'ops_paused',
        header: 'Trạng thái bán',
        cell: ({ row }) => {
          const paused = row.original.ops_paused;
          return (
            <Badge variant={paused ? 'destructive' : 'success'} appearance="light">
              {paused ? 'Đã tạm dừng' : 'Đang mở bán'}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'profile_synced_at',
        header: 'Quét gần nhất',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(row.original.profile_synced_at)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: ({ row }) => {
          const team = row.original;
          return (
            <div className="flex items-center gap-1.5">
              <Button variant="ghost" size="sm" asChild>
                <Link to={`/teams/${team.id}`}>
                  <Eye className="size-4 mr-1" />
                  Xem
                </Link>
              </Button>

              {canMutate && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2"
                    title="Quét lại team"
                    disabled={scanTeamMutation.isPending}
                    onClick={() => scanTeamMutation.mutate(team.id)}
                  >
                    <Scan className="size-3.5" />
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-2"
                    title={team.ops_paused ? 'Tiếp tục nhận đơn' : 'Tạm dừng nhận đơn'}
                    onClick={() => setPauseTarget({ team, pause: !team.ops_paused })}
                  >
                    {team.ops_paused ? (
                      <Play className="size-3.5 text-emerald-500" />
                    ) : (
                      <Pause className="size-3.5 text-amber-500" />
                    )}
                  </Button>
                </>
              )}
            </div>
          );
        },
      },
    ],
    [canMutate, scanTeamMutation],
  );

  const table = useReactTable({
    data: filteredTeams,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    initialState: {
      pagination: {
        pageSize: 10,
      },
    },
  });

  const handleCreateTeamSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const accountId = Number(newTeamSessionId);
    if (!newTeamName.trim() || !newTeamCanvaId.trim() || !accountId) return;

    createTeamMutation.mutate(
      {
        account_id: accountId,
        external_team_id: newTeamCanvaId.trim(),
        team_name: newTeamName.trim(),
        pool: newTeamPool,
        capacity_detected: 50,
        sheet_enabled: true,
      },
      {
        onSuccess: () => {
          setCreateDialogOpen(false);
          setNewTeamName('');
          setNewTeamCanvaId('');
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Metronic Standard Toolbar */}
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Quản Lý Team Canva" />
          <ToolbarDescription>
            Danh sách tất cả các nhóm Canva Pro dùng để gán ghế và theo dõi hạn sử dụng.
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`size-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          {canMutate && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => scanAllMutation.mutate()}
              disabled={scanAllMutation.isPending}
            >
              <Scan className="size-4 mr-1.5" />
              Quét tất cả ({teams.length})
            </Button>
          )}

          {isOwner && (
            <Button size="sm" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="size-4 mr-1.5" />
              Thêm Team
            </Button>
          )}
        </ToolbarActions>
      </Toolbar>

      {/* Metronic Card with DataGrid */}
      <DataGrid table={table} recordCount={filteredTeams.length} isLoading={isLoading}>
        <Card className="border border-border shadow-xs">
          <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm theo tên team hoặc Canva ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <Select value={selectedPool} onValueChange={setSelectedPool}>
                <SelectTrigger className="w-[130px] h-9 text-xs">
                  <SelectValue placeholder="Chọn Pool" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả Pool</SelectItem>
                  {POOLS.map((p) => (
                    <SelectItem key={p} value={p}>
                      Pool {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[150px] h-9 text-xs">
                  <SelectValue placeholder="Trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả trạng thái</SelectItem>
                  <SelectItem value="active">Đang mở bán</SelectItem>
                  <SelectItem value="paused">Đã tạm dừng</SelectItem>
                  <SelectItem value="unhealthy">Có lỗi (Unhealthy)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="text-xs text-muted-foreground font-medium">
              Tổng số: <strong className="text-foreground">{filteredTeams.length}</strong> teams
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

      {/* Create Team Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <form onSubmit={handleCreateTeamSubmit}>
            <DialogHeader>
              <DialogTitle>Thêm Team Canva Thủ Công</DialogTitle>
              <DialogDescription>
                Thêm một team có sẵn từ tài khoản Canva vào hệ thống để quản trị cấp ghế.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="teamName">Tên hiển thị của Team</Label>
                <Input
                  id="teamName"
                  placeholder="Ví dụ: Team Canva Pro #10"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="canvaId">Canva Team ID (UUID)</Label>
                <Input
                  id="canvaId"
                  placeholder="Nhập Team ID từ đường dẫn Canva"
                  value={newTeamCanvaId}
                  onChange={(e) => setNewTeamCanvaId(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Loại Pool</Label>
                  <Select
                    value={newTeamPool}
                    onValueChange={(v) => setNewTeamPool(v as Pool)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {POOLS.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sessionId">ID Tài khoản Canva (account_id)</Label>
                  <Input
                    id="sessionId"
                    type="number"
                    value={newTeamSessionId}
                    onChange={(e) => setNewTeamSessionId(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateDialogOpen(false)}
              >
                Huỷ
              </Button>
              <Button type="submit" disabled={createTeamMutation.isPending}>
                {createTeamMutation.isPending ? 'Đang tạo...' : 'Tạo Team'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Ops Pause Confirmation */}
      <AlertDialog
        open={Boolean(pauseTarget)}
        onOpenChange={(open) => !open && setPauseTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pauseTarget?.pause ? 'Tạm dừng nhận đơn vào Team?' : 'Mở lại bán cho Team?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pauseTarget?.pause
                ? `Hệ thống sẽ không tự động gán đơn mới vào "${pauseTarget?.team.team_name ?? ''}". Các thành viên hiện tại vẫn giữ nguyên.`
                : `Hệ thống sẽ tiếp tục cấp ghế cho đơn hàng mới vào "${pauseTarget?.team.team_name ?? ''}".`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ bỏ</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pauseTarget) {
                  setOpsPauseMutation.mutate({
                    teamId: pauseTarget.team.id,
                    paused: pauseTarget.pause,
                  });
                  setPauseTarget(null);
                }
              }}
            >
              Xác nhận
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

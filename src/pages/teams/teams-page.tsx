import { useState, useMemo } from 'react';
import { useTeamsQuery } from '@/queries/canva.queries';
import {
  useScanTeamMutation,
  useScanAllTeamsMutation,
  useSetTeamOpsPauseMutation,
  useCreateManualTeamMutation,
} from '@/queries/canva.mutations';
import { usePermission } from '@/hooks/use-permission';
import { CanvaTeam } from '@/schemas/canva.schemas';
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
  Users,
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
  const [newTeamPool, setNewTeamPool] = useState<'PRO' | 'EDU'>('PRO');
  const [newTeamCanvaId, setNewTeamCanvaId] = useState('');
  const [newTeamSessionId, setNewTeamSessionId] = useState('1');

  // Ops pause confirmation
  const [pauseTarget, setPauseTarget] = useState<{ team: CanvaTeam; pause: boolean } | null>(null);

  // Filtered data
  const filteredTeams = useMemo(() => {
    return teams.filter((team) => {
      const matchSearch =
        team.name.toLowerCase().includes(search.toLowerCase()) ||
        team.team_id.toLowerCase().includes(search.toLowerCase()) ||
        String(team.id).includes(search);

      const matchPool = selectedPool === 'all' || team.pool === selectedPool;

      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && !team.ops_paused && team.health === 'healthy') ||
        (statusFilter === 'paused' && team.ops_paused) ||
        (statusFilter === 'unhealthy' && team.health !== 'healthy');

      return matchSearch && matchPool && matchStatus;
    });
  }, [teams, search, selectedPool, statusFilter]);

  // TanStack Table Columns
  const columns = useMemo<ColumnDef<CanvaTeam>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Tên Team & ID',
        cell: ({ row }) => {
          const team = row.original;
          return (
            <div className="space-y-0.5">
              <Link
                to={`/teams/${team.id}`}
                className="font-semibold text-primary hover:underline flex items-center gap-1.5"
              >
                {team.name}
              </Link>
              <div className="text-xs text-muted-foreground font-mono">
                ID #{team.id} • Canva: {team.team_id.slice(0, 12)}...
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
          const max = team.max_seats || 500;
          const used = team.member_count;
          const percent = Math.min(100, Math.round((used / max) * 100));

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
            health === 'healthy'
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
        accessorKey: 'last_scanned_at',
        header: 'Quét gần nhất',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(row.original.last_scanned_at)}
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
    if (!newTeamName.trim() || !newTeamCanvaId.trim()) return;

    createTeamMutation.mutate(
      {
        name: newTeamName.trim(),
        pool: newTeamPool,
        team_id: newTeamCanvaId.trim(),
        session_id: Number(newTeamSessionId) || 1,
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-2 border-b">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Quản Lý Team Canva</h1>
          <p className="text-sm text-muted-foreground">
            Danh sách tất cả các nhóm Canva Pro dùng để gán ghế và theo dõi hạn sử dụng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
          <Input
            placeholder="Tìm theo tên team hoặc Canva ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Select value={selectedPool} onValueChange={setSelectedPool}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="Chọn Pool" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tất cả Pool</SelectItem>
            <SelectItem value="PRO">Pool PRO</SelectItem>
            <SelectItem value="EDU">Pool EDU</SelectItem>
          </SelectContent>
        </Select>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]">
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

      {/* Teams DataGrid */}
      <div className="rounded-md border bg-card">
        <DataGrid table={table} recordCount={filteredTeams.length} isLoading={isLoading}>
          <DataGridTable />
          <DataGridPagination />
        </DataGrid>
      </div>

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
                    onValueChange={(v) => setNewTeamPool(v as 'PRO' | 'EDU')}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PRO">PRO</SelectItem>
                      <SelectItem value="EDU">EDU</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="sessionId">ID Tài khoản Session</Label>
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
                ? `Hệ thống sẽ không tự động gán đơn mới vào "${pauseTarget?.team.name}". Các thành viên hiện tại vẫn giữ nguyên.`
                : `Hệ thống sẽ tiếp tục cấp ghế cho đơn hàng mới vào "${pauseTarget?.team.name}".`}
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


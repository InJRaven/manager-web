import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useTeamsQuery, useSessionsQuery } from '@/queries/canva.queries';
import {
  useScanTeamMutation,
  useScanAllTeamsMutation,
  useSetTeamOpsPauseMutation,
  useCreateManualTeamMutation,
  useImportSessionCookieMutation,
  usePauseAllTeamsForSessionMutation,
} from '@/queries/canva.mutations';
import { usePermission } from '@/hooks/use-permission';
import { CanvaTeam, CanvaSession, POOLS, Pool, DEFAULT_POOL } from '@/schemas/canva.schemas';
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
import { Textarea } from '@/components/ui/textarea';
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
  Key,
  Users,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { formatRelativeTime, maskEmail } from '@/lib/canva-utils';
import { TeamMembersDialog } from './components/team-members-dialog';

export function TeamsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { canMutate, isOwner, canImportCookie, canRevealEmail } = usePermission();

  const { data: teams = [], isLoading, refetch } = useTeamsQuery();
  const { data: sessions = [] } = useSessionsQuery();

  const scanTeamMutation = useScanTeamMutation();
  const scanAllMutation = useScanAllTeamsMutation();
  const setOpsPauseMutation = useSetTeamOpsPauseMutation();
  const createTeamMutation = useCreateManualTeamMutation();
  const importCookieMutation = useImportSessionCookieMutation();
  const pauseAllMutation = usePauseAllTeamsForSessionMutation();

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [selectedPool, setSelectedPool] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Selected team for members dialog
  const [selectedTeamForMembers, setSelectedTeamForMembers] = useState<CanvaTeam | null>(null);

  // Auto-open modal if teamId query param exists
  useEffect(() => {
    const paramTeamId = searchParams.get('teamId');
    if (paramTeamId && teams.length > 0) {
      const found = teams.find((t) => String(t.id) === paramTeamId);
      if (found) {
        setSelectedTeamForMembers(found);
      }
    }
  }, [searchParams, teams]);

  // Create Team Dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamPool, setNewTeamPool] = useState<Pool>(DEFAULT_POOL);
  const [newTeamCanvaId, setNewTeamCanvaId] = useState('');
  const [newTeamSessionId, setNewTeamSessionId] = useState<string>('');

  // Import Cookie Dialog state (unified account management)
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importLabel, setImportLabel] = useState('');
  const [importEmail, setImportEmail] = useState('');
  const [importPool, setImportPool] = useState<Pool>(DEFAULT_POOL);
  const [importCookieText, setImportCookieText] = useState('');

  // Ops pause confirmation
  const [pauseTarget, setPauseTarget] = useState<{ team: CanvaTeam; pause: boolean } | null>(null);

  // Pause all teams for a Canva session confirmation
  const [pauseSessionTarget, setPauseSessionTarget] = useState<CanvaSession | null>(null);
  const [showAccounts, setShowAccounts] = useState(true);

  // Teams count per Canva account/session
  const teamsCountByAccount = useMemo(() => {
    const counts = new Map<number, number>();
    for (const t of teams) {
      if (t.account_id != null) {
        counts.set(t.account_id, (counts.get(t.account_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [teams]);

  // Auto-select first session if available
  useEffect(() => {
    if (sessions.length > 0 && !newTeamSessionId) {
      setNewTeamSessionId(String(sessions[0].id));
    }
  }, [sessions, newTeamSessionId]);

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
            <div
              className="space-y-0.5 cursor-pointer group text-left select-none"
              onClick={() => setSelectedTeamForMembers(team)}
              title="Bấm vào để xem danh sách thành viên"
            >
              <div className="font-semibold text-primary group-hover:underline flex items-center gap-1.5">
                <Users className="size-3.5 text-primary/70 shrink-0" />
                <span>{team.team_name ?? `Team #${team.id}`}</span>
              </div>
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
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <Button
                variant="secondary"
                size="sm"
                className="h-8 gap-1 font-medium shadow-2xs hover:bg-primary hover:text-primary-foreground transition-all text-xs"
                onClick={() => setSelectedTeamForMembers(team)}
              >
                <Eye className="size-3.5" />
                Xem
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

  const handleImportCookieSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importCookieText.trim() || !importEmail.trim() || !importLabel.trim()) return;

    importCookieMutation.mutate(
      {
        label: importLabel.trim(),
        owner_email: importEmail.trim(),
        pool: importPool,
        cookie_text: importCookieText.trim(),
      },
      {
        onSuccess: () => {
          setImportDialogOpen(false);
          setImportCookieText('');
          setImportEmail('');
          setImportLabel('');
        },
      },
    );
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Metronic Standard Toolbar */}
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Quản Lý Teams Canva" />
          <ToolbarDescription>
            Quản trị các nhóm Canva Pro/Edu, theo dõi hạn sử dụng và cấp phát thành viên.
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

          {canImportCookie && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setImportDialogOpen(true)}
              className="gap-1.5"
            >
              <Key className="size-3.5 text-primary" />
              Nhập Cookie Canva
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

      {/* Accounts & Sessions Management Card */}
      <Card className="border border-border shadow-xs">
        <CardHeader className="py-3 px-6 border-b border-border flex flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Key className="size-4 text-primary" />
            <h3 className="text-sm font-semibold text-foreground">
              Tài Khoản Canva & Cookie
            </h3>
            <Badge variant="outline" className="text-xs font-mono">
              {sessions.length} tài khoản
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            {canImportCookie && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={() => setImportDialogOpen(true)}
              >
                <Plus className="size-3.5" />
                Nhập Cookie mới
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-muted-foreground hover:text-foreground"
              onClick={() => setShowAccounts(!showAccounts)}
              title={showAccounts ? 'Thu gọn danh sách tài khoản' : 'Mở rộng danh sách tài khoản'}
            >
              {showAccounts ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </Button>
          </div>
        </CardHeader>

        {showAccounts && (
          <CardTable>
            {sessions.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Chưa có tài khoản Canva nào trong hệ thống.{' '}
                {canImportCookie && (
                  <span
                    className="text-primary hover:underline cursor-pointer font-medium"
                    onClick={() => setImportDialogOpen(true)}
                  >
                    Nhập Cookie ngay
                  </span>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/40 border-b border-border font-semibold text-muted-foreground">
                    <tr>
                      <th className="py-2.5 px-6">Tài khoản / Nhãn</th>
                      <th className="py-2.5 px-4">Email chủ sở hữu</th>
                      <th className="py-2.5 px-4">Sức khoẻ & Phiên</th>
                      <th className="py-2.5 px-4">Số Teams</th>
                      <th className="py-2.5 px-4">Cập nhật</th>
                      <th className="py-2.5 px-6 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {sessions.map((s) => {
                      const isValid = s.session_status === 'active' || s.session_status === 'valid';
                      const teamCount = teamsCountByAccount.get(s.id) ?? 0;
                      return (
                        <tr key={s.id} className="hover:bg-muted/30 transition-colors">
                          <td className="py-3 px-6">
                            <div className="space-y-0.5">
                              <div className="font-semibold text-foreground flex items-center gap-1.5">
                                <Key className="size-3.5 text-primary shrink-0" />
                                <span>{s.label || `Acc #${s.id}`}</span>
                              </div>
                              <div className="text-[11px] text-muted-foreground font-mono">
                                ID #{s.id}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-medium text-foreground">
                            {maskEmail(s.owner_email ?? '', canRevealEmail) || '-'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <Badge
                                variant={s.health === 'ok' ? 'success' : 'destructive'}
                                appearance="light"
                                className="text-[11px] capitalize"
                                title={s.health_note ?? undefined}
                              >
                                {s.health}
                              </Badge>
                              <Badge
                                variant={isValid ? 'outline' : 'destructive'}
                                className="text-[11px] capitalize"
                              >
                                {isValid ? 'Hoạt động' : s.session_status}
                              </Badge>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold">
                            {teamCount} team
                          </td>
                          <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                            {formatRelativeTime(s.updated_at)}
                          </td>
                          <td className="py-3 px-6 text-right whitespace-nowrap">
                            {isOwner && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs text-amber-500 hover:text-amber-600 hover:bg-amber-50 gap-1"
                                onClick={() => setPauseSessionTarget(s)}
                                title="Tạm dừng toàn bộ team của tài khoản này"
                              >
                                <Pause className="size-3" />
                                Dừng tất cả team
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardTable>
        )}
      </Card>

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

      {/* Team Members Interactive Dialog */}
      <TeamMembersDialog
        team={selectedTeamForMembers}
        open={Boolean(selectedTeamForMembers)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedTeamForMembers(null);
            if (searchParams.get('teamId')) {
              searchParams.delete('teamId');
              setSearchParams(searchParams);
            }
          }
        }}
      />

      {/* Create Team Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent>
          <form onSubmit={handleCreateTeamSubmit}>
            <DialogHeader>
              <DialogTitle>Thêm Team Canva Mới</DialogTitle>
              <DialogDescription>
                Thêm một team từ tài khoản Canva vào hệ thống để quản trị và tự động gán đơn.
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
                          Pool {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="sessionId">Tài khoản Canva mẹ</Label>
                    {canImportCookie && (
                      <button
                        type="button"
                        onClick={() => {
                          setCreateDialogOpen(false);
                          setImportDialogOpen(true);
                        }}
                        className="text-[11px] text-primary hover:underline font-medium"
                      >
                        + Thêm tài khoản
                      </button>
                    )}
                  </div>
                  {sessions.length > 0 ? (
                    <Select
                      value={newTeamSessionId}
                      onValueChange={setNewTeamSessionId}
                    >
                      <SelectTrigger id="sessionId">
                        <SelectValue placeholder="Chọn tài khoản Canva" />
                      </SelectTrigger>
                      <SelectContent>
                        {sessions.map((s) => (
                          <SelectItem key={s.id} value={String(s.id)}>
                            {s.label || `Acc #${s.id}`} ({s.owner_email || 'No email'})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      id="sessionId"
                      type="number"
                      placeholder="Nhập ID tài khoản (account_id)"
                      value={newTeamSessionId}
                      onChange={(e) => setNewTeamSessionId(e.target.value)}
                      required
                    />
                  )}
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

      {/* Import Cookie Modal (Unified Canva Account) */}
      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleImportCookieSubmit}>
            <DialogHeader>
              <DialogTitle>Nhập Cookie Tài Khoản Canva Mới</DialogTitle>
              <DialogDescription>
                Dán chuỗi cookie xác thực Canva (chứa c_user, xs, v.v.). Chuỗi cookie sẽ được mã hoá an toàn trên backend.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="sessionLabel">Tên nhãn gợi nhớ</Label>
                <Input
                  id="sessionLabel"
                  placeholder="Ví dụ: Acc Canva Pro #01"
                  value={importLabel}
                  onChange={(e) => setImportLabel(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="sessionEmail">Email đăng nhập Canva</Label>
                  <Input
                    id="sessionEmail"
                    type="email"
                    placeholder="admin@domain.com"
                    value={importEmail}
                    onChange={(e) => setImportEmail(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label>Loại Pool</Label>
                  <Select
                    value={importPool}
                    onValueChange={(v) => setImportPool(v as Pool)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {POOLS.map((p) => (
                        <SelectItem key={p} value={p}>
                          Pool {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="cookieText">Chuỗi Cookie Canva</Label>
                <Textarea
                  id="cookieText"
                  placeholder="Dán toàn bộ Cookie chuỗi dài hoặc JSON từ tiện ích EditThisCookie..."
                  rows={4}
                  className="font-mono text-xs"
                  value={importCookieText}
                  onChange={(e) => setImportCookieText(e.target.value)}
                  required
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setImportDialogOpen(false)}
              >
                Huỷ
              </Button>
              <Button type="submit" disabled={importCookieMutation.isPending}>
                {importCookieMutation.isPending ? 'Đang nhập...' : 'Nhập tài khoản'}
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

      {/* Pause All Teams For Session Alert Dialog */}
      <AlertDialog
        open={Boolean(pauseSessionTarget)}
        onOpenChange={(open) => !open && setPauseSessionTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="size-5" />
              Tạm dừng tất cả team của {pauseSessionTarget?.label}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Toàn bộ các team Canva thuộc tài khoản #{pauseSessionTarget?.id} (
              {pauseSessionTarget?.label}) sẽ được chuyển sang trạng thái tạm dừng nhận đơn mới.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPauseSessionTarget(null)}>Huỷ bỏ</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              disabled={pauseAllMutation.isPending}
              onClick={() => {
                if (pauseSessionTarget) {
                  pauseAllMutation.mutate(pauseSessionTarget.id, {
                    onSuccess: () => setPauseSessionTarget(null),
                  });
                }
              }}
            >
              {pauseAllMutation.isPending ? 'Đang dừng...' : 'Xác nhận tạm dừng'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

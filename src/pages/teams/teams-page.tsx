import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { usePoolsQuery, useTeamsQuery } from '@/queries/canva.queries';
import {
  useScanTeamMutation,
  useScanAllTeamsMutation,
  useSetTeamOpsPauseMutation,
  useImportSessionCookieMutation,
  useSetTeamPoolMutation,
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
import { cn } from '@/lib/utils';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  MoreHorizontal,
  Store,
} from 'lucide-react';
import { formatRelativeTime, poolBadgeClass, poolLabel } from '@/lib/canva-utils';
import { TeamMembersDialog } from './components/team-members-dialog';

// Free seats an order could take right now (0 when paused or unhealthy).
function sellableSeats(team: CanvaTeam): number {
  if (team.ops_paused || team.health !== 'ok') return 0;
  return Math.max(0, team.free_seats ?? 0);
}

export function TeamsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { canMutate, canImportCookie, isOwner } = usePermission();
  const { data: pools = [] } = usePoolsQuery();

  const { data: teams = [], isLoading, refetch } = useTeamsQuery();

  const scanTeamMutation = useScanTeamMutation();
  const scanAllMutation = useScanAllTeamsMutation();
  const setOpsPauseMutation = useSetTeamOpsPauseMutation();
  const importCookieMutation = useImportSessionCookieMutation();

  // Search & Filter state
  const [search, setSearch] = useState('');
  const [selectedPool, setSelectedPool] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');

  // Canva accounts (one cookie can own several teams), with their team count.
  const accounts = useMemo(() => {
    const byId = new Map<string, { key: string; email: string; name: string; count: number }>();
    for (const t of teams) {
      const key = String(t.account_id ?? 'none');
      const cur = byId.get(key);
      if (cur) cur.count += 1;
      else
        byId.set(key, {
          key,
          email: t.owner_email || t.account_label || `Tài khoản #${t.account_id ?? '?'}`,
          name: t.owner_name || '',
          count: 1,
        });
    }
    return [...byId.values()].sort((a, b) => a.email.localeCompare(b.email));
  }, [teams]);
  const teamsPerAccount = useMemo(
    () => new Map(accounts.map((a) => [a.key, a.count])),
    [accounts],
  );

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

  // Import Cookie Dialog state (unified account management)
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importPoolChoice, setImportPool] = useState('');
  const importPool = importPoolChoice || pools[0]?.pool || '';

  // Assign / move a team to a shop (main admin)
  const [moveTarget, setMoveTarget] = useState<CanvaTeam | null>(null);
  const [movePool, setMovePool] = useState('');
  const setTeamPoolMutation = useSetTeamPoolMutation();
  const [importCookieText, setImportCookieText] = useState('');

  // Ops pause confirmation
  const [pauseTarget, setPauseTarget] = useState<{ team: CanvaTeam; pause: boolean } | null>(null);

  // Filtered data
  const filteredTeams = useMemo(() => {
    const q = search.toLowerCase();
    return teams.filter((team) => {
      const matchSearch =
        (team.team_name ?? '').toLowerCase().includes(q) ||
        (team.external_team_id ?? '').toLowerCase().includes(q) ||
        (team.owner_email ?? '').toLowerCase().includes(q) ||
        (team.owner_name ?? '').toLowerCase().includes(q) ||
        String(team.id).includes(search);

      const matchPool = selectedPool === 'all' || team.pool === selectedPool;
      const matchAccount =
        accountFilter === 'all' || String(team.account_id ?? 'none') === accountFilter;

      const matchStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && !team.ops_paused && team.health === 'ok') ||
        (statusFilter === 'paused' && team.ops_paused) ||
        (statusFilter === 'unhealthy' && team.health !== 'ok');

      return matchSearch && matchPool && matchStatus && matchAccount;
    })
      // Teams that can take orders now come first, most free seats first; the
      // rest (full, paused, unhealthy) keep one account's teams together.
      .sort(
        (a, b) =>
          sellableSeats(b) - sellableSeats(a) ||
          (a.owner_email ?? a.account_label ?? '').localeCompare(b.owner_email ?? b.account_label ?? '') ||
          (a.account_id ?? 0) - (b.account_id ?? 0) ||
          (a.team_name ?? '').localeCompare(b.team_name ?? ''),
      );
  }, [teams, search, selectedPool, statusFilter, accountFilter]);

  // TanStack Table Columns
  const columns = useMemo<ColumnDef<CanvaTeam>[]>(
    () => [
      {
        id: 'account',
        header: 'Tài khoản (chủ team)',
        cell: ({ row }) => {
          const team = row.original;
          const n = teamsPerAccount.get(String(team.account_id ?? 'none')) ?? 1;
          return (
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-sm truncate max-w-[240px]" title={team.owner_email ?? ''}>
                  {team.owner_email || team.account_label || `Tài khoản #${team.account_id ?? '?'}`}
                </span>
                {n > 1 && (
                  <button
                    type="button"
                    className="shrink-0"
                    title="Chỉ xem các team của tài khoản này"
                    onClick={() => setAccountFilter(String(team.account_id ?? 'none'))}
                  >
                    <Badge variant="info" appearance="light" size="sm" className="text-[10px] px-1.5">
                      {n} team
                    </Badge>
                  </button>
                )}
              </div>
              {team.owner_name && (
                <div className="text-xs text-muted-foreground truncate max-w-[240px]">{team.owner_name}</div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: 'team_name',
        header: 'Tên Team & ID',
        cell: ({ row }) => {
          const team = row.original;
          return (
            <div
              className="space-y-0.5 cursor-pointer group text-left select-none py-0.5"
              onClick={() => setSelectedTeamForMembers(team)}
              title="Bấm để xem toàn bộ thành viên"
            >
              <div className="font-semibold text-primary group-hover:underline flex items-center gap-1.5 text-sm">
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
        header: () => <div className="text-center">Shop</div>,
        cell: ({ row }) => {
          return (
            <div className="flex justify-center">
              <Badge
                variant="outline"
                size="sm"
                className={cn('font-semibold px-2 whitespace-nowrap', poolBadgeClass(pools, row.original.pool))}
              >
                {poolLabel(pools, row.original.pool)}
              </Badge>
            </div>
          );
        },
      },
      {
        accessorKey: 'capacity',
        header: 'Dung lượng ghế',
        cell: ({ row }) => {
          const team = row.original;
          const max = team.capacity ?? 0;
          const used = team.members_count;
          const percent = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
          const isNearFull = percent >= 90;

          return (
            <div className="w-36 space-y-1">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{used}</span>
                <span>/ {max} ghế ({percent}%)</span>
              </div>
              <Progress
                value={percent}
                className={cn('h-1.5', isNearFull ? 'bg-muted text-rose-500' : '')}
              />
              <div
                className={cn(
                  'text-[11px] font-medium',
                  team.free_seats > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
                )}
              >
                {team.free_seats > 0 ? `Còn ${team.free_seats} ghế trống` : 'Hết ghế'}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'health',
        header: () => <div className="text-center">Sức khoẻ</div>,
        cell: ({ row }) => {
          const health = row.original.health;
          const isOk = health === 'ok';
          const isDegraded = health === 'degraded';

          return (
            <div className="flex justify-center">
              <Badge
                variant={isOk ? 'success' : isDegraded ? 'warning' : 'destructive'}
                appearance="light"
                size="sm"
                className="font-medium gap-1.5 px-2.5 py-0.5 rounded-full text-xs"
              >
                <span
                  className={cn(
                    'size-1.5 rounded-full shrink-0',
                    isOk
                      ? 'bg-emerald-500'
                      : isDegraded
                      ? 'bg-amber-500'
                      : 'bg-rose-500'
                  )}
                />
                {isOk ? 'Ổn định' : isDegraded ? 'Chậm' : 'Có lỗi'}
              </Badge>
            </div>
          );
        },
      },
      {
        accessorKey: 'ops_paused',
        header: () => <div className="text-center">Trạng thái bán</div>,
        cell: ({ row }) => {
          const paused = row.original.ops_paused;
          return (
            <div className="flex justify-center">
              <Badge
                variant={paused ? 'destructive' : 'success'}
                appearance="light"
                size="sm"
                className="font-medium gap-1.5 px-2.5 py-0.5 rounded-full text-xs"
              >
                <span
                  className={cn(
                    'size-1.5 rounded-full shrink-0',
                    paused ? 'bg-rose-500' : 'bg-emerald-500'
                  )}
                />
                {paused ? 'Tạm dừng' : 'Đang mở bán'}
              </Badge>
            </div>
          );
        },
      },
      {
        accessorKey: 'profile_synced_at',
        header: 'Quét gần nhất',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {formatRelativeTime(row.original.profile_synced_at)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: () => <div className="text-right">Thao tác</div>,
        cell: ({ row }) => {
          const team = row.original;
          return (
            <div className="flex justify-end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="size-8 p-0 text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-muted rounded-md"
                  >
                    <MoreHorizontal className="size-4" />
                    <span className="sr-only">Thao tác</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 z-50">
                  <DropdownMenuItem
                    onClick={() => setSelectedTeamForMembers(team)}
                    className="cursor-pointer"
                  >
                    <Users className="size-4 text-primary mr-2" />
                    Xem thành viên
                  </DropdownMenuItem>

                  {canMutate && (
                    <>
                      <DropdownMenuItem
                        disabled={scanTeamMutation.isPending}
                        onClick={() => scanTeamMutation.mutate(team.id)}
                        className="cursor-pointer"
                      >
                        <Scan className="size-4 mr-2" />
                        Quét Roster
                      </DropdownMenuItem>

                      <DropdownMenuSeparator />

                      <DropdownMenuItem
                        onClick={() => setPauseTarget({ team, pause: !team.ops_paused })}
                        className="cursor-pointer"
                      >
                        {team.ops_paused ? (
                          <>
                            <Play className="size-4 text-emerald-500 mr-2" />
                            Mở lại bán
                          </>
                        ) : (
                          <>
                            <Pause className="size-4 text-amber-500 mr-2" />
                            Tạm dừng bán
                          </>
                        )}
                      </DropdownMenuItem>
                    </>
                  )}

                  {isOwner && (
                    <DropdownMenuItem
                      onClick={() => {
                        setMoveTarget(team);
                        setMovePool(team.pool);
                      }}
                      className="cursor-pointer"
                    >
                      <Store className="size-4 text-primary mr-2" />
                      Gán / chuyển shop
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [canMutate, scanTeamMutation, isOwner, pools, teamsPerAccount],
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

  const handleImportCookieSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importCookieText.trim()) return;

    // Label, owner email/name and the team are detected by the service from
    // the cookie and the first roster scan.
    importCookieMutation.mutate(
      {
        pool: importPool,
        cookie_text: importCookieText.trim(),
      },
      {
        onSuccess: () => {
          setImportDialogOpen(false);
          setImportCookieText('');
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
            <RefreshCw className={cn('size-4 mr-1.5', isLoading && 'animate-spin')} />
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

          {/* One entry point: the cookie carries the team, so importing it
              creates (or updates) the team and scans it. */}
          {canImportCookie && (
            <Button size="sm" onClick={() => setImportDialogOpen(true)}>
              <Plus className="size-4 mr-1.5" />
              Thêm tài khoản / Team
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
                  placeholder="Tìm theo team, email chủ, Canva ID..."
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
                  <SelectItem value="all">Tất cả shop</SelectItem>
                  {pools.map((p) => (
                    <SelectItem key={p.pool} value={p.pool}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={accountFilter} onValueChange={setAccountFilter}>
                <SelectTrigger className="w-[220px] h-9 text-xs">
                  <SelectValue placeholder="Tài khoản" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả tài khoản ({accounts.length})</SelectItem>
                  {accounts.map((a) => (
                    <SelectItem key={a.key} value={a.key}>
                      {a.email} · {a.count} team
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
              <strong className="text-foreground">{accounts.length}</strong> tài khoản •{' '}
              <strong className="text-foreground">{filteredTeams.length}</strong> teams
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

      {/* Assign / move team to a shop */}
      <Dialog open={Boolean(moveTarget)} onOpenChange={(open) => !open && setMoveTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gán team cho shop</DialogTitle>
            <DialogDescription>
              {moveTarget?.team_name || `Team #${moveTarget?.id}`} — đang thuộc{' '}
              <strong>{poolLabel(pools, moveTarget?.pool)}</strong>. Đơn và lịch sử của team đi theo team.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>Chuyển sang</Label>
            <Select value={movePool} onValueChange={setMovePool}>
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
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMoveTarget(null)}>
              Huỷ
            </Button>
            <Button
              disabled={!movePool || movePool === moveTarget?.pool || setTeamPoolMutation.isPending}
              onClick={() =>
                moveTarget &&
                setTeamPoolMutation.mutate(
                  { teamId: moveTarget.id, pool: movePool },
                  { onSuccess: () => setMoveTarget(null) },
                )
              }
            >
              {setTeamPoolMutation.isPending ? 'Đang chuyển...' : 'Lưu'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import Cookie Modal (Unified Canva Account) */}
      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleImportCookieSubmit}>
            <DialogHeader>
              <DialogTitle>Thêm Tài Khoản / Team Canva</DialogTitle>
              <DialogDescription>
                Chỉ cần dán cookie: team được tự tạo (hoặc cập nhật nếu đã có), tên team, email và tên chủ tài khoản được lấy từ Canva. Tài khoản có nhiều team thì chuyển sang từng team trên Canva rồi lấy cookie và nhập lần lượt. Cookie được mã hoá trên backend.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Thuộc shop</Label>
                <Select value={importPool} onValueChange={setImportPool}>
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
                <p className="text-[11px] text-muted-foreground">
                  Đơn của shop nào chỉ được xếp vào team của shop đó.
                </p>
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
    </div>
  );
}

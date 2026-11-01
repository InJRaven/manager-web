import { useState, useMemo } from 'react';
import { useParams, Link } from 'react-router';
import { useTeamsQuery, useTeamRosterQuery } from '@/queries/canva.queries';
import {
  useScanTeamMutation,
  useSetTeamOpsPauseMutation,
  useInviteToTeamMutation,
  useRemoveTeamMemberMutation,
  useUpdateMemberExpirationMutation,
  useDeletePendingInviteMutation,
  type MemberExpirationChange,
} from '@/queries/canva.mutations';
import { toast } from 'sonner';
import { usePermission } from '@/hooks/use-permission';
import { CanvaRole, RosterMember } from '@/schemas/canva.schemas';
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
import { Card, CardHeader, CardTable, CardFooter, CardContent } from '@/components/ui/card';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeft,
  Scan,
  UserPlus,
  Trash2,
  Calendar,
  RefreshCw,
  Search,
  AlertTriangle,
  Play,
  Pause,
} from 'lucide-react';
import {
  formatDateTime,
  formatRelativeTime,
  maskEmail,
  getDaysRemaining,
  getCanvaRoleConfig,
} from '@/lib/canva-utils';

type ExpMode = MemberExpirationChange['mode'];

const EXP_DAY_PRESETS = [
  { value: '30', label: '30 ngày (1 tháng)' },
  { value: '90', label: '90 ngày (3 tháng)' },
  { value: '180', label: '180 ngày (6 tháng)' },
  { value: '365', label: '365 ngày (1 năm)' },
  { value: '730', label: '730 ngày (2 năm)' },
];

const STAFF_ROLES = ['OWNER', 'ADMIN', 'A'];

export function TeamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const teamId = Number(id);

  const { canMutate, canRevealEmail } = usePermission();
  const { data: teams = [] } = useTeamsQuery();
  const currentTeam = teams.find((t) => t.id === teamId);

  const {
    data: rosterData,
    isLoading: rosterLoading,
    refetch: refetchRoster,
  } = useTeamRosterQuery(teamId);

  const scanTeamMutation = useScanTeamMutation();
  const setOpsPauseMutation = useSetTeamOpsPauseMutation();
  const inviteDirectMutation = useInviteToTeamMutation();
  const removeMemberMutation = useRemoveTeamMemberMutation();
  const updateExpMutation = useUpdateMemberExpirationMutation();
  const deletePendingMutation = useDeletePendingInviteMutation();

  // Search
  const [search, setSearch] = useState('');

  // Invite Modal
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CanvaRole>('B');
  const [inviteDays, setInviteDays] = useState('30');

  // Edit Expiration Modal
  const [editExpTarget, setEditExpTarget] = useState<RosterMember | null>(null);
  const [expMode, setExpMode] = useState<ExpMode>('from_joined');
  const [newExpDays, setNewExpDays] = useState('365');
  const [newExpDate, setNewExpDate] = useState('');

  // Bulk Expiration Modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDays, setBulkDays] = useState('365');
  const [bulkOnlyUnset, setBulkOnlyUnset] = useState(true);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; failed: number; total: number } | null>(null);

  // Remove Member Confirm
  const [removeTarget, setRemoveTarget] = useState<RosterMember | null>(null);
  const [removeEmailConfirm, setRemoveEmailConfirm] = useState('');

  // Delete Pending Confirm
  const [pendingDeleteEmail, setPendingDeleteEmail] = useState<string | null>(null);

  // Filtered members
  const members = useMemo(() => rosterData?.members ?? [], [rosterData]);
  const pendingInvites = rosterData?.pending ?? [];

  const filteredMembers = useMemo(() => {
    return members.filter((m) =>
      m.email.toLowerCase().includes(search.toLowerCase()),
    );
  }, [members, search]);

  // Roster Columns
  const columns = useMemo<ColumnDef<RosterMember>[]>(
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
        accessorKey: 'role',
        header: 'Vai trò Canva',
        cell: ({ row }) => {
          const cfg = getCanvaRoleConfig(row.original.role || '-');
          return (
            <Badge variant="outline" className="font-mono text-xs">
              {cfg.label}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'joined_at',
        header: 'Ngày tham gia',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatDateTime(row.original.joined_at ?? row.original.first_seen_at)}
          </span>
        ),
      },
      {
        accessorKey: 'membership_expires_at',
        header: 'Hạn sử dụng',
        cell: ({ row }) => {
          const rem = getDaysRemaining(row.original.membership_expires_at);
          return (
            <div className="space-y-0.5">
              {row.original.membership_expires_at && (
                <div className="text-xs font-medium text-foreground">
                  {formatDateTime(row.original.membership_expires_at)}
                </div>
              )}
              <Badge
                variant={rem.isExpired ? 'destructive' : rem.isNear ? 'warning' : 'outline'}
                className="text-[11px] font-mono"
              >
                {rem.label}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: ({ row }) => {
          const member = row.original;
          if (!canMutate) return null;

          return (
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2"
                title="Sửa hạn sử dụng"
                onClick={() => {
                  setEditExpTarget(member);
                  setExpMode('from_joined');
                  setNewExpDays('365');
                  setNewExpDate('');
                }}
              >
                <Calendar className="size-3.5 mr-1" />
                Sửa hạn
              </Button>

              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2 text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                title="Kick khỏi team"
                onClick={() => {
                  setRemoveTarget(member);
                  setRemoveEmailConfirm('');
                }}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          );
        },
      },
    ],
    [canMutate, canRevealEmail],
  );

  const table = useReactTable({
    data: filteredMembers,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    initialState: {
      pagination: { pageSize: 15 },
    },
  });

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;

    inviteDirectMutation.mutate(
      {
        teamId,
        email: inviteEmail.trim(),
        role: inviteRole,
        subscriptionDays: Number(inviteDays) || 30,
      },
      {
        onSuccess: () => {
          setInviteModalOpen(false);
          setInviteEmail('');
        },
      },
    );
  };

  const buildExpChange = (): MemberExpirationChange | null => {
    const days = Number(newExpDays);
    switch (expMode) {
      case 'from_joined':
      case 'extend':
        return days >= 1 ? { mode: expMode, days } : null;
      case 'date':
        // End of the chosen day, local time.
        return newExpDate
          ? { mode: 'date', expiresAt: new Date(`${newExpDate}T23:59:59`).toISOString() }
          : null;
      case 'unlimited':
        return { mode: 'unlimited' };
    }
  };

  const handleUpdateExpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const change = buildExpChange();
    if (!editExpTarget || !change) return;

    updateExpMutation.mutate(
      { teamId, email: editExpTarget.email, change },
      { onSuccess: () => setEditExpTarget(null) },
    );
  };

  // Owner/Admin hold the team; never put a timer on them in bulk.
  const bulkTargets = useMemo(
    () =>
      members.filter(
        (m) =>
          !STAFF_ROLES.includes((m.role ?? '').toUpperCase()) &&
          (!bulkOnlyUnset || !m.membership_expires_at),
      ),
    [members, bulkOnlyUnset],
  );

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const days = Number(bulkDays);
    if (days < 1 || bulkTargets.length === 0) return;

    const progress = { done: 0, failed: 0, total: bulkTargets.length };
    setBulkProgress({ ...progress });
    // Sequential: the service writes SQLite per call; keep load gentle.
    for (const m of bulkTargets) {
      try {
        await updateExpMutation.mutateAsync({
          teamId,
          email: m.email,
          change: { mode: 'from_joined', days },
          silent: true,
        });
        progress.done += 1;
      } catch {
        progress.failed += 1;
      }
      setBulkProgress({ ...progress });
    }
    if (progress.failed === 0) {
      toast.success(`Đã đặt hạn ${days} ngày cho ${progress.done} thành viên`);
    } else {
      toast.warning(`Xong ${progress.done}/${progress.total}, lỗi ${progress.failed} thành viên`);
    }
    setBulkProgress(null);
    setBulkOpen(false);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <Toolbar>
        <ToolbarHeading>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" asChild>
              <Link to="/teams">
                <ArrowLeft className="size-4 mr-1" />
                Quay lại
              </Link>
            </Button>
            <div>
              <ToolbarPageTitle
                text={currentTeam?.team_name || rosterData?.team_name || `Team #${teamId}`}
              />
              <ToolbarDescription>
                Canva ID: <span className="font-mono">{currentTeam?.external_team_id ?? '-'}</span> • Pool:{' '}
                {currentTeam?.pool ?? '-'}
              </ToolbarDescription>
            </div>
          </div>
        </ToolbarHeading>
        <ToolbarActions>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchRoster()}
            disabled={rosterLoading}
          >
            <RefreshCw className={`size-4 mr-1.5 ${rosterLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          {canMutate && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => scanTeamMutation.mutate(teamId)}
                disabled={scanTeamMutation.isPending}
              >
                <Scan className="size-4 mr-1.5" />
                Quét Roster
              </Button>

              {currentTeam && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setOpsPauseMutation.mutate({
                      teamId,
                      paused: !currentTeam.ops_paused,
                    })
                  }
                >
                  {currentTeam.ops_paused ? (
                    <>
                      <Play className="size-4 mr-1.5 text-emerald-500" />
                      Mở lại bán
                    </>
                  ) : (
                    <>
                      <Pause className="size-4 mr-1.5 text-amber-500" />
                      Tạm dừng bán
                    </>
                  )}
                </Button>
              )}

              <Button size="sm" onClick={() => setInviteModalOpen(true)}>
                <UserPlus className="size-4 mr-1.5" />
                Mời trực tiếp
              </Button>
            </>
          )}
        </ToolbarActions>
      </Toolbar>

      {/* Team Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="shadow-xs p-4 space-y-1">
          <div className="text-xs text-muted-foreground">Thành viên hiện tại</div>
          <div className="text-2xl font-bold">
            {members.length} / {currentTeam?.capacity ?? '-'}
          </div>
        </Card>
        <Card className="shadow-xs p-4 space-y-1">
          <div className="text-xs text-muted-foreground">Lời mời đang chờ</div>
          <div className="text-2xl font-bold">{pendingInvites.length}</div>
        </Card>
        <Card className="shadow-xs p-4 space-y-1">
          <div className="text-xs text-muted-foreground">Trạng thái sức khoẻ</div>
          <Badge
            variant={currentTeam?.health === 'ok' ? 'success' : 'warning'}
            className="capitalize mt-1"
          >
            {currentTeam?.health || '-'}
          </Badge>
        </Card>
        <Card className="shadow-xs p-4 space-y-1">
          <div className="text-xs text-muted-foreground">Lần quét cuối</div>
          <div className="text-xs font-medium text-foreground mt-2">
            {formatRelativeTime(rosterData?.synced_at ?? currentTeam?.profile_synced_at)}
          </div>
        </Card>
      </div>

      {/* Tabs: Roster vs Pending */}
      <Tabs defaultValue="roster" className="space-y-4">
        <TabsList>
          <TabsTrigger value="roster">
            Thành viên ({members.length})
          </TabsTrigger>
          <TabsTrigger value="pending">
            Lời mời đang chờ ({pendingInvites.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Roster */}
        <TabsContent value="roster" className="space-y-4">
          <DataGrid table={table} recordCount={filteredMembers.length} isLoading={rosterLoading}>
            <Card className="border border-border shadow-xs">
              <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative w-full sm:w-80">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                  <Input
                    placeholder="Tìm theo email thành viên..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9 h-9 text-xs"
                  />
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-xs text-muted-foreground font-medium">
                    Tổng số: <strong className="text-foreground">{filteredMembers.length}</strong> thành viên
                  </div>
                  {canMutate && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setBulkDays('365');
                        setBulkOnlyUnset(true);
                        setBulkOpen(true);
                      }}
                    >
                      <Calendar className="size-3.5 mr-1" />
                      Đặt hạn hàng loạt
                    </Button>
                  )}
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
        </TabsContent>

        {/* Tab 2: Pending Invites */}
        <TabsContent value="pending" className="space-y-4">
          <Card className="border border-border shadow-xs">
            <CardHeader className="py-4 px-6 border-b border-border">
              <h3 className="text-sm font-semibold">Danh sách lời mời chưa chấp nhận</h3>
            </CardHeader>
            <CardContent className="p-0">
              {pendingInvites.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  Không có lời mời nào đang chờ duyệt trong team này.
                </div>
              ) : (
                <div className="divide-y text-sm">
                  {pendingInvites.map((p, idx) => (
                    <div
                      key={`${p.email}-${idx}`}
                      className="p-4 flex items-center justify-between gap-3 hover:bg-muted/40 transition-colors"
                    >
                      <div>
                        <div className="font-medium text-foreground">
                          {maskEmail(p.email, canRevealEmail)}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                          <span>Vai trò: {p.role ? getCanvaRoleConfig(p.role).label : '-'}</span>
                        </div>
                      </div>

                      {canMutate && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-rose-500 hover:text-rose-600 hover:bg-rose-50 h-8"
                          onClick={() => setPendingDeleteEmail(p.email)}
                        >
                          <Trash2 className="size-3.5 mr-1" />
                          Xoá lời mời
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Direct Invite Modal */}
      <Dialog open={inviteModalOpen} onOpenChange={setInviteModalOpen}>
        <DialogContent>
          <form onSubmit={handleInviteSubmit}>
            <DialogHeader>
              <DialogTitle>Mời Thành Viên Trực Tiếp Vào Team</DialogTitle>
              <DialogDescription>
                Gửi lời mời trực tiếp đến email của khách hàng không qua luồng đơn hàng tự động.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="invEmail">Email khách hàng</Label>
                <Input
                  id="invEmail"
                  type="email"
                  placeholder="khachhang@gmail.com"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Vai trò trên Canva</Label>
                  <Select
                    value={inviteRole}
                    onValueChange={(v) => setInviteRole(v as CanvaRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="B">Member (B)</SelectItem>
                      <SelectItem value="C">Brand Designer (C)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Số ngày sử dụng</Label>
                  <Select value={inviteDays} onValueChange={setInviteDays}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="7">7 ngày</SelectItem>
                      <SelectItem value="30">30 ngày</SelectItem>
                      <SelectItem value="90">90 ngày</SelectItem>
                      <SelectItem value="365">365 ngày (1 năm)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setInviteModalOpen(false)}
              >
                Huỷ
              </Button>
              <Button type="submit" disabled={inviteDirectMutation.isPending}>
                {inviteDirectMutation.isPending ? 'Đang gửi mời...' : 'Gửi lời mời'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Expiration Modal */}
      <Dialog open={Boolean(editExpTarget)} onOpenChange={(open) => !open && setEditExpTarget(null)}>
        <DialogContent>
          <form onSubmit={handleUpdateExpSubmit}>
            <DialogHeader>
              <DialogTitle>Sửa Hạn Sử Dụng</DialogTitle>
              <DialogDescription>
                Thành viên: <span className="font-semibold text-foreground">{editExpTarget?.email}</span>
                <br />
                Ngày tham gia:{' '}
                {formatDateTime(editExpTarget?.joined_at ?? editExpTarget?.first_seen_at)} · Hạn hiện tại:{' '}
                {editExpTarget?.membership_expires_at
                  ? formatDateTime(editExpTarget.membership_expires_at)
                  : 'vô thời hạn'}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Cách đặt hạn</Label>
                <Select value={expMode} onValueChange={(v) => setExpMode(v as ExpMode)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="from_joined">Số ngày tính từ ngày tham gia</SelectItem>
                    <SelectItem value="extend">Cộng thêm số ngày vào hạn hiện tại</SelectItem>
                    <SelectItem value="date">Chọn ngày hết hạn cụ thể</SelectItem>
                    <SelectItem value="unlimited">Vô thời hạn (không tự kick)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {(expMode === 'from_joined' || expMode === 'extend') && (
                <div className="space-y-2">
                  <Label>Số ngày</Label>
                  <Select value={newExpDays} onValueChange={setNewExpDays}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {EXP_DAY_PRESETS.map((d) => (
                        <SelectItem key={d.value} value={d.value}>
                          {expMode === 'extend' ? '+' : ''}
                          {d.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {expMode === 'date' && (
                <div className="space-y-2">
                  <Label htmlFor="expDate">Ngày hết hạn</Label>
                  <Input
                    id="expDate"
                    type="date"
                    value={newExpDate}
                    onChange={(e) => setNewExpDate(e.target.value)}
                    required
                  />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditExpTarget(null)}
              >
                Huỷ
              </Button>
              <Button type="submit" disabled={updateExpMutation.isPending || !buildExpChange()}>
                {updateExpMutation.isPending ? 'Đang lưu...' : 'Lưu hạn sử dụng'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Expiration Modal */}
      <Dialog open={bulkOpen} onOpenChange={(open) => !bulkProgress && setBulkOpen(open)}>
        <DialogContent>
          <form onSubmit={handleBulkSubmit}>
            <DialogHeader>
              <DialogTitle>Đặt Hạn Hàng Loạt</DialogTitle>
              <DialogDescription>
                Đặt hạn tính từ <strong>ngày tham gia</strong> của từng thành viên. Bỏ qua Chủ sở hữu và
                Quản trị viên. Thành viên đã quá hạn sẽ bị tự động kick ở lần quét kế tiếp.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Thời hạn</Label>
                <Select value={bulkDays} onValueChange={setBulkDays} disabled={Boolean(bulkProgress)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {EXP_DAY_PRESETS.map((d) => (
                      <SelectItem key={d.value} value={d.value}>
                        {d.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={bulkOnlyUnset}
                  onChange={(e) => setBulkOnlyUnset(e.target.checked)}
                  disabled={Boolean(bulkProgress)}
                />
                Chỉ áp dụng cho thành viên chưa có hạn
              </label>

              <p className="text-sm text-muted-foreground">
                Sẽ cập nhật <strong className="text-foreground">{bulkTargets.length}</strong> thành viên.
              </p>

              {bulkProgress && (
                <p className="text-sm">
                  Đang xử lý {bulkProgress.done + bulkProgress.failed}/{bulkProgress.total}
                  {bulkProgress.failed > 0 && ` (lỗi ${bulkProgress.failed})`}…
                </p>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={Boolean(bulkProgress)}
                onClick={() => setBulkOpen(false)}
              >
                Huỷ
              </Button>
              <Button type="submit" disabled={Boolean(bulkProgress) || bulkTargets.length === 0}>
                {bulkProgress ? 'Đang cập nhật...' : 'Áp dụng'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove Member Confirmation (Retype email to confirm) */}
      <AlertDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="size-5" />
              Xoá thành viên khỏi Team Canva?
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>
                Hành động này sẽ gửi lệnh tới Canva kick thành viên{' '}
                <strong className="text-foreground">{removeTarget?.email}</strong> ngay lập tức.
              </p>
              <p className="text-xs text-muted-foreground">
                Để tránh thao tác nhầm lẫn, vui lòng nhập chính xác email của thành viên bên dưới:
              </p>
              <Input
                placeholder="Nhập email để xác nhận"
                value={removeEmailConfirm}
                onChange={(e) => setRemoveEmailConfirm(e.target.value)}
                className="mt-2"
              />
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ bỏ</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              disabled={
                removeEmailConfirm.trim().toLowerCase() !==
                removeTarget?.email.trim().toLowerCase()
              }
              onClick={() => {
                if (removeTarget) {
                  removeMemberMutation.mutate({
                    teamId,
                    email: removeTarget.email,
                    userId: removeTarget.user_id ?? undefined,
                  });
                  setRemoveTarget(null);
                }
              }}
            >
              Xác nhận xoá
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Pending Invite Confirmation */}
      <AlertDialog
        open={Boolean(pendingDeleteEmail)}
        onOpenChange={(open) => !open && setPendingDeleteEmail(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Thu hồi lời mời đang chờ?</AlertDialogTitle>
            <AlertDialogDescription>
              Huỷ bỏ lời mời Canva đã gửi tới{' '}
              <strong className="text-foreground">{pendingDeleteEmail}</strong>. Khách hàng sẽ không thể dùng liên kết mời này nữa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (pendingDeleteEmail) {
                  deletePendingMutation.mutate({
                    teamId,
                    email: pendingDeleteEmail,
                  });
                  setPendingDeleteEmail(null);
                }
              }}
            >
              Thu hồi ngay
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

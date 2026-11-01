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
} from '@/queries/canva.mutations';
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
  const [newExpDays, setNewExpDays] = useState('30');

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
              <div className="text-xs font-medium text-foreground">
                {formatDateTime(row.original.membership_expires_at)}
              </div>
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
                title="Thay đổi thời hạn"
                onClick={() => {
                  setEditExpTarget(member);
                  setNewExpDays('30');
                }}
              >
                <Calendar className="size-3.5 mr-1" />
                Gia hạn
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

  const handleUpdateExpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExpTarget) return;

    const d = new Date();
    d.setDate(d.getDate() + (Number(newExpDays) || 30));
    const iso = d.toISOString();

    updateExpMutation.mutate(
      {
        teamId,
        email: editExpTarget.email,
        expiresAt: iso,
      },
      {
        onSuccess: () => {
          setEditExpTarget(null);
        },
      },
    );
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
                <div className="text-xs text-muted-foreground font-medium">
                  Tổng số: <strong className="text-foreground">{filteredMembers.length}</strong> thành viên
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
              <DialogTitle>Gia Hạn / Đặt Lại Thời Gian Sử Dụng</DialogTitle>
              <DialogDescription>
                Thành viên: <span className="font-semibold text-foreground">{editExpTarget?.email}</span>
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Gia hạn thêm kể từ hôm nay</Label>
                <Select value={newExpDays} onValueChange={setNewExpDays}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">+7 ngày</SelectItem>
                    <SelectItem value="30">+30 ngày (1 tháng)</SelectItem>
                    <SelectItem value="60">+60 ngày (2 tháng)</SelectItem>
                    <SelectItem value="90">+90 ngày (3 tháng)</SelectItem>
                    <SelectItem value="180">+180 ngày (6 tháng)</SelectItem>
                    <SelectItem value="365">+365 ngày (1 năm)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditExpTarget(null)}
              >
                Huỷ
              </Button>
              <Button type="submit" disabled={updateExpMutation.isPending}>
                {updateExpMutation.isPending ? 'Đang lưu...' : 'Xác nhận gia hạn'}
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

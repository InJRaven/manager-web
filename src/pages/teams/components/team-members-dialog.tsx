import { useState, useMemo } from 'react';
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
import { CanvaTeam, CanvaRole, RosterMember } from '@/schemas/canva.schemas';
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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Users,
  UserPlus,
  Calendar,
  Trash2,
  Scan,
  RefreshCw,
  Play,
  Pause,
  Search,
  Copy,
  Check,
  Shield,
  Clock,
  AlertTriangle,
  UserCheck,
  CheckCircle2,
  Clock3,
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

interface TeamMembersDialogProps {
  team: CanvaTeam | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function TeamMembersDialog({ team, open, onOpenChange }: TeamMembersDialogProps) {
  const { canMutate, canRevealEmail } = usePermission();
  const teamId = team?.id ?? 0;

  // Fresh data queries
  const { data: teams = [] } = useTeamsQuery();
  const currentTeam = teams.find((t) => t.id === teamId) || team;

  const {
    data: rosterData,
    isLoading: rosterLoading,
    refetch: refetchRoster,
  } = useTeamRosterQuery(teamId);

  // Mutations
  const scanTeamMutation = useScanTeamMutation();
  const setOpsPauseMutation = useSetTeamOpsPauseMutation();
  const inviteDirectMutation = useInviteToTeamMutation();
  const removeMemberMutation = useRemoveTeamMemberMutation();
  const updateExpMutation = useUpdateMemberExpirationMutation();
  const deletePendingMutation = useDeletePendingInviteMutation();

  // Search & Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [expFilter, setExpFilter] = useState<string>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modals inside
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CanvaRole>('B');
  const [inviteDays, setInviteDays] = useState('30');

  const [editExpTarget, setEditExpTarget] = useState<RosterMember | null>(null);
  const [expMode, setExpMode] = useState<ExpMode>('from_joined');
  const [newExpDays, setNewExpDays] = useState('365');
  const [newExpDate, setNewExpDate] = useState('');

  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkDays, setBulkDays] = useState('365');
  const [bulkOnlyUnset, setBulkOnlyUnset] = useState(true);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; failed: number; total: number } | null>(null);

  const [removeTarget, setRemoveTarget] = useState<RosterMember | null>(null);
  const [removeEmailConfirm, setRemoveEmailConfirm] = useState('');
  const [pendingDeleteEmail, setPendingDeleteEmail] = useState<string | null>(null);

  const members = useMemo(() => rosterData?.members ?? [], [rosterData]);
  const pendingInvites = useMemo(() => rosterData?.pending ?? [], [rosterData]);

  // Copy helper
  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    toast.success('Đã sao chép vào bộ nhớ tạm');
    setTimeout(() => {
      setCopiedKey(null);
    }, 2000);
  };

  // Filtered members
  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const matchSearch =
        !q ||
        m.email.toLowerCase().includes(q) ||
        (m.display_name && m.display_name.toLowerCase().includes(q));

      const roleStr = (m.role ?? '').toUpperCase();
      const isStaff = STAFF_ROLES.includes(roleStr);
      const matchRole =
        roleFilter === 'all' ||
        (roleFilter === 'staff' && isStaff) ||
        (roleFilter === 'member' && !isStaff);

      const rem = getDaysRemaining(m.membership_expires_at);
      const matchExp =
        expFilter === 'all' ||
        (expFilter === 'valid' && !rem.isExpired && !rem.isNear) ||
        (expFilter === 'near' && rem.isNear) ||
        (expFilter === 'expired' && rem.isExpired);

      return matchSearch && matchRole && matchExp;
    });
  }, [members, search, roleFilter, expFilter]);

  // Filtered pending invites
  const filteredPending = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pendingInvites;
    return pendingInvites.filter((p) => p.email.toLowerCase().includes(q));
  }, [pendingInvites, search]);

  // Capacity calculation
  const capacity = currentTeam?.capacity ?? 50;
  const currentMembersCount = members.length;
  const capacityPercent = capacity > 0 ? Math.min(100, Math.round((currentMembersCount / capacity) * 100)) : 0;

  // Handlers
  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !teamId) return;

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
    if (!editExpTarget || !change || !teamId) return;

    updateExpMutation.mutate(
      { teamId, email: editExpTarget.email, change },
      { onSuccess: () => setEditExpTarget(null) },
    );
  };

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
    if (days < 1 || bulkTargets.length === 0 || !teamId) return;

    const progress = { done: 0, failed: 0, total: bulkTargets.length };
    setBulkProgress({ ...progress });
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

  if (!team) return null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="max-w-5xl w-[95vw] h-[90vh] max-h-[90vh] p-0 flex flex-col overflow-hidden gap-0 rounded-2xl border border-border bg-card shadow-2xl"
          showCloseButton={true}
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-border bg-card shrink-0 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-8">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-primary/10 text-primary">
                    <Users className="size-5" />
                  </div>
                  <h2 className="text-xl font-bold tracking-tight text-foreground">
                    {currentTeam?.team_name || team.team_name || `Team #${team.id}`}
                  </h2>
                  <Badge variant="outline" className="font-mono text-xs">
                    ID #{team.id}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="font-mono text-xs bg-muted/50 cursor-pointer hover:bg-muted"
                    onClick={() => team.external_team_id && handleCopy(team.external_team_id, 'external-team-id')}
                    title="Bấm để copy Canva Team ID"
                  >
                    Canva: {team.external_team_id ?? '-'}
                    {copiedKey === 'external-team-id' ? (
                      <Check className="size-3 ml-1 text-emerald-500" />
                    ) : (
                      <Copy className="size-3 ml-1 opacity-60" />
                    )}
                  </Badge>
                  <Badge variant="secondary" className="font-semibold text-xs">
                    Pool {currentTeam?.pool || team.pool}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  Quản lý danh sách thành viên, ngày tham gia, gia hạn thời hạn và cấp phát chỗ.
                </p>
              </div>

              {/* Header Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => refetchRoster()}
                  disabled={rosterLoading}
                >
                  <RefreshCw className={`size-3.5 mr-1.5 ${rosterLoading ? 'animate-spin' : ''}`} />
                  Làm mới
                </Button>

                {canMutate && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => scanTeamMutation.mutate(teamId)}
                      disabled={scanTeamMutation.isPending}
                    >
                      <Scan className="size-3.5 mr-1.5" />
                      Quét Roster
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() =>
                        setOpsPauseMutation.mutate({
                          teamId,
                          paused: !currentTeam?.ops_paused,
                        })
                      }
                      disabled={setOpsPauseMutation.isPending}
                    >
                      {currentTeam?.ops_paused ? (
                        <>
                          <Play className="size-3.5 mr-1 text-emerald-500" />
                          Mở lại bán
                        </>
                      ) : (
                        <>
                          <Pause className="size-3.5 mr-1 text-amber-500" />
                          Tạm dừng bán
                        </>
                      )}
                    </Button>

                    <Button
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => setInviteModalOpen(true)}
                    >
                      <UserPlus className="size-3.5 mr-1.5" />
                      Mời thành viên
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Quick Stats Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="p-2.5 rounded-lg border border-border/60 bg-muted/30 space-y-1">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Dung lượng ghế</span>
                  <span className="font-semibold text-foreground font-mono">
                    {currentMembersCount} / {capacity}
                  </span>
                </div>
                <Progress
                  value={capacityPercent}
                  className={`h-2 ${capacityPercent >= 90 ? 'bg-muted text-rose-500' : ''}`}
                />
              </div>

              <div className="p-2.5 rounded-lg border border-border/60 bg-muted/30 flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">Lời mời đang chờ</div>
                  <div className="text-lg font-bold font-mono text-foreground">
                    {pendingInvites.length}
                  </div>
                </div>
                <Clock3 className="size-5 text-amber-500/70" />
              </div>

              <div className="p-2.5 rounded-lg border border-border/60 bg-muted/30 flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">Trạng thái bán</div>
                  <Badge
                    variant={currentTeam?.ops_paused ? 'destructive' : 'success'}
                    appearance="light"
                    className="mt-0.5 text-[11px]"
                  >
                    {currentTeam?.ops_paused ? 'Đã tạm dừng' : 'Đang mở bán'}
                  </Badge>
                </div>
                {currentTeam?.ops_paused ? (
                  <Pause className="size-5 text-rose-500/70" />
                ) : (
                  <CheckCircle2 className="size-5 text-emerald-500/70" />
                )}
              </div>

              <div className="p-2.5 rounded-lg border border-border/60 bg-muted/30 flex items-center justify-between">
                <div>
                  <div className="text-xs text-muted-foreground">Quét gần nhất</div>
                  <div className="text-xs font-semibold text-foreground truncate mt-1">
                    {formatRelativeTime(rosterData?.synced_at ?? currentTeam?.profile_synced_at)}
                  </div>
                </div>
                <Scan className="size-5 text-primary/70" />
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="flex-1 flex flex-col min-h-0 bg-muted/15">
            <Tabs defaultValue="members" className="flex-1 flex flex-col min-h-0">
              {/* Tab Header & Filter Row */}
              <div className="px-6 py-3 border-b border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <TabsList className="h-9">
                  <TabsTrigger value="members" className="text-xs gap-1.5">
                    <UserCheck className="size-3.5" />
                    Thành viên ({members.length})
                  </TabsTrigger>
                  <TabsTrigger value="pending" className="text-xs gap-1.5">
                    <Clock className="size-3.5" />
                    Lời mời chờ ({pendingInvites.length})
                  </TabsTrigger>
                </TabsList>

                {/* Search & Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-60">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Tìm theo email..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-8 h-8 text-xs"
                    />
                  </div>

                  <Select value={roleFilter} onValueChange={setRoleFilter}>
                    <SelectTrigger className="w-[120px] h-8 text-xs">
                      <SelectValue placeholder="Vai trò" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả vai trò</SelectItem>
                      <SelectItem value="staff">Quản trị viên</SelectItem>
                      <SelectItem value="member">Thành viên</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={expFilter} onValueChange={setExpFilter}>
                    <SelectTrigger className="w-[130px] h-8 text-xs">
                      <SelectValue placeholder="Thời hạn" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả hạn</SelectItem>
                      <SelectItem value="valid">Còn thời hạn</SelectItem>
                      <SelectItem value="near">Sắp hết hạn (&le;3d)</SelectItem>
                      <SelectItem value="expired">Đã hết hạn</SelectItem>
                    </SelectContent>
                  </Select>

                  {canMutate && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs font-medium"
                      onClick={() => {
                        setBulkDays('365');
                        setBulkOnlyUnset(true);
                        setBulkOpen(true);
                      }}
                    >
                      <Calendar className="size-3.5 mr-1" />
                      Gia hạn loạt
                    </Button>
                  )}
                </div>
              </div>

              {/* Tab 1: Thành viên chính thức */}
              <TabsContent value="members" className="flex-1 m-0 overflow-y-auto p-0 flex flex-col">
                {rosterLoading ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-12 text-muted-foreground gap-3">
                    <RefreshCw className="size-8 animate-spin text-primary" />
                    <p className="text-sm">Đang tải danh sách thành viên từ Canva...</p>
                  </div>
                ) : filteredMembers.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-12 text-muted-foreground gap-2">
                    <Users className="size-10 stroke-[1.5] text-muted-foreground/50" />
                    <p className="text-sm font-medium">Không tìm thấy thành viên phù hợp</p>
                    <p className="text-xs text-muted-foreground">Thử tìm kiếm với từ khoá khác hoặc xoá bộ lọc.</p>
                  </div>
                ) : (
                  <div className="w-full">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/40 sticky top-0 border-b border-border z-10 font-semibold text-muted-foreground">
                        <tr>
                          <th className="py-2.5 px-6">Email / Người dùng</th>
                          <th className="py-2.5 px-4">Vai trò Canva</th>
                          <th className="py-2.5 px-4">Ngày tham gia</th>
                          <th className="py-2.5 px-4">Hạn sử dụng</th>
                          <th className="py-2.5 px-6 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {filteredMembers.map((member, idx) => {
                          const rem = getDaysRemaining(member.membership_expires_at);
                          const roleCfg = getCanvaRoleConfig(member.role || '-');
                          const isStaff = STAFF_ROLES.includes((member.role ?? '').toUpperCase());
                          const initial = (member.display_name || member.email || '?')[0].toUpperCase();

                          return (
                            <tr
                              key={`${member.email}-${idx}`}
                              className="hover:bg-muted/30 transition-colors group"
                            >
                              {/* Member info */}
                              <td className="py-3 px-6">
                                <div className="flex items-center gap-3">
                                  <div className="size-8 rounded-full bg-primary/10 text-primary font-bold text-xs flex items-center justify-center shrink-0">
                                    {initial}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                                      <span className="truncate">
                                        {maskEmail(member.email, canRevealEmail)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleCopy(member.email, `email-${idx}`)}
                                        className="text-muted-foreground hover:text-foreground p-0.5 rounded"
                                        title="Copy email"
                                      >
                                        {copiedKey === `email-${idx}` ? (
                                          <Check className="size-3 text-emerald-500" />
                                        ) : (
                                          <Copy className="size-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                        )}
                                      </button>
                                    </div>
                                    {member.display_name && (
                                      <div className="text-[11px] text-muted-foreground truncate">
                                        {member.display_name}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>

                              {/* Role */}
                              <td className="py-3 px-4">
                                <Badge
                                  variant={isStaff ? 'secondary' : 'outline'}
                                  className={`text-[11px] font-medium font-mono ${
                                    isStaff ? 'bg-primary/10 text-primary border-primary/20' : ''
                                  }`}
                                >
                                  {isStaff && <Shield className="size-3 mr-1" />}
                                  {roleCfg.label}
                                </Badge>
                              </td>

                              {/* Joined Date */}
                              <td className="py-3 px-4 text-muted-foreground whitespace-nowrap">
                                {formatDateTime(member.joined_at ?? member.first_seen_at)}
                              </td>

                              {/* Expiration */}
                              <td className="py-3 px-4 whitespace-nowrap">
                                <div className="space-y-0.5">
                                  {member.membership_expires_at ? (
                                    <>
                                      <div className="text-xs font-medium text-foreground">
                                        {formatDateTime(member.membership_expires_at)}
                                      </div>
                                      <Badge
                                        variant={
                                          rem.isExpired
                                            ? 'destructive'
                                            : rem.isNear
                                            ? 'warning'
                                            : 'outline'
                                        }
                                        className="text-[11px] font-mono"
                                      >
                                        {rem.label}
                                      </Badge>
                                    </>
                                  ) : (
                                    <Badge variant="outline" className="text-[11px] font-mono">
                                      vô thời hạn
                                    </Badge>
                                  )}
                                </div>
                              </td>

                              {/* Actions */}
                              <td className="py-3 px-6 text-right whitespace-nowrap">
                                {canMutate ? (
                                  <div className="flex items-center justify-end gap-1.5">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 px-2 text-xs"
                                      title="Sửa hạn sử dụng"
                                      onClick={() => {
                                        setEditExpTarget(member);
                                        setExpMode('from_joined');
                                        setNewExpDays('365');
                                        setNewExpDate('');
                                      }}
                                    >
                                      <Calendar className="size-3 mr-1" />
                                      Sửa hạn
                                    </Button>

                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-7 px-2 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                                      title="Kick khỏi team"
                                      onClick={() => {
                                        setRemoveTarget(member);
                                        setRemoveEmailConfirm('');
                                      }}
                                    >
                                      <Trash2 className="size-3" />
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground text-xs">-</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </TabsContent>

              {/* Tab 2: Lời mời đang chờ */}
              <TabsContent value="pending" className="flex-1 m-0 overflow-y-auto p-0 flex flex-col">
                {filteredPending.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-12 text-muted-foreground gap-2">
                    <Clock3 className="size-10 stroke-[1.5] text-muted-foreground/50" />
                    <p className="text-sm font-medium">Không có lời mời nào đang chờ</p>
                    <p className="text-xs text-muted-foreground">Tất cả lời mời đã được chấp nhận hoặc chưa có lời mời mới.</p>
                  </div>
                ) : (
                  <div className="w-full">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-muted/40 sticky top-0 border-b border-border z-10 font-semibold text-muted-foreground">
                        <tr>
                          <th className="py-2.5 px-6">Email lời mời</th>
                          <th className="py-2.5 px-4">Vai trò Canva</th>
                          <th className="py-2.5 px-4">Trạng thái</th>
                          <th className="py-2.5 px-6 text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {filteredPending.map((p, idx) => {
                          const roleCfg = getCanvaRoleConfig(p.role || '-');
                          return (
                            <tr key={`${p.email}-${idx}`} className="hover:bg-muted/30 transition-colors">
                              <td className="py-3 px-6 font-medium text-foreground">
                                {maskEmail(p.email, canRevealEmail)}
                              </td>
                              <td className="py-3 px-4">
                                <Badge variant="outline" className="font-mono text-xs">
                                  {roleCfg.label}
                                </Badge>
                              </td>
                              <td className="py-3 px-4">
                                <Badge variant="warning" appearance="light" className="text-xs">
                                  Đang chờ tham gia
                                </Badge>
                              </td>
                              <td className="py-3 px-6 text-right">
                                {canMutate && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="h-7 text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-50"
                                    onClick={() => setPendingDeleteEmail(p.email)}
                                  >
                                    <Trash2 className="size-3 mr-1" />
                                    Huỷ lời mời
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
              </TabsContent>
            </Tabs>
          </div>

          {/* Footer */}
          <div className="px-6 py-3 border-t border-border bg-card flex items-center justify-between shrink-0">
            <div className="text-xs text-muted-foreground">
              Tổng số <strong className="text-foreground">{members.length}</strong> thành viên •{' '}
              <strong className="text-foreground">{pendingInvites.length}</strong> lời mời đang chờ
            </div>
            <Button variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
              Đóng
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Direct Invite Submodal */}
      <Dialog open={inviteModalOpen} onOpenChange={setInviteModalOpen}>
        <DialogContent className="sm:max-w-md z-[70]">
          <form onSubmit={handleInviteSubmit}>
            <DialogHeader>
              <DialogTitle>Mời Thành Viên Trực Tiếp</DialogTitle>
              <DialogDescription>
                Gửi lời mời tham gia team {currentTeam?.team_name || `Team #${teamId}`}.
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
                  <Label>Vai trò Canva</Label>
                  <Select
                    value={inviteRole}
                    onValueChange={(v) => setInviteRole(v as CanvaRole)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[80]">
                      <SelectItem value="B">Thành viên (B)</SelectItem>
                      <SelectItem value="C">Brand Designer (C)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Thời hạn gói</Label>
                  <Select value={inviteDays} onValueChange={setInviteDays}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="z-[80]">
                      {EXP_DAY_PRESETS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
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
                {inviteDirectMutation.isPending ? 'Đang gửi...' : 'Gửi lời mời'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Expiration Submodal */}
      <Dialog
        open={Boolean(editExpTarget)}
        onOpenChange={(open) => !open && setEditExpTarget(null)}
      >
        <DialogContent className="sm:max-w-md z-[70]">
          <form onSubmit={handleUpdateExpSubmit}>
            <DialogHeader>
              <DialogTitle>Sửa Hạn Dùng Thành Viên</DialogTitle>
              <DialogDescription className="space-y-1 pt-1">
                <div>
                  Thành viên:{' '}
                  <span className="font-semibold text-foreground">
                    {maskEmail(editExpTarget?.email || '', canRevealEmail)}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground">
                  Ngày tham gia:{' '}
                  <span className="text-foreground font-medium">
                    {formatDateTime(editExpTarget?.joined_at ?? editExpTarget?.first_seen_at)}
                  </span>{' '}
                  · Hạn hiện tại:{' '}
                  <span className="text-foreground font-medium">
                    {editExpTarget?.membership_expires_at
                      ? formatDateTime(editExpTarget.membership_expires_at)
                      : 'vô thời hạn'}
                  </span>
                </div>
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Cách tính hạn</Label>
                <Select
                  value={expMode}
                  onValueChange={(v) => setExpMode(v as ExpMode)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[80]">
                    <SelectItem value="from_joined">Số ngày tính từ ngày tham gia (khuyên dùng)</SelectItem>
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
                    <SelectContent className="z-[80]">
                      {EXP_DAY_PRESETS.map((p) => (
                        <SelectItem key={p.value} value={p.value}>
                          {p.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              {expMode === 'date' && (
                <div className="space-y-2">
                  <Label htmlFor="targetDate">Ngày hết hạn</Label>
                  <Input
                    id="targetDate"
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
                {updateExpMutation.isPending ? 'Đang lưu...' : 'Lưu hạn'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bulk Expiration Submodal */}
      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="sm:max-w-md z-[70]">
          <form onSubmit={handleBulkSubmit}>
            <DialogHeader>
              <DialogTitle>Đặt Hạn Hàng Loạt</DialogTitle>
              <DialogDescription>
                Đặt lại thời hạn cho các thành viên thông thường (không áp dụng Owner/Admin).
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Thời hạn áp dụng</Label>
                <Select value={bulkDays} onValueChange={setBulkDays}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[80]">
                    {EXP_DAY_PRESETS.map((p) => (
                      <SelectItem key={p.value} value={p.value}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center space-x-2 pt-2">
                <input
                  type="checkbox"
                  id="onlyUnset"
                  checked={bulkOnlyUnset}
                  onChange={(e) => setBulkOnlyUnset(e.target.checked)}
                  className="rounded border-border"
                />
                <Label htmlFor="onlyUnset" className="text-xs cursor-pointer">
                  Chỉ áp dụng cho thành viên chưa có hạn
                </Label>
              </div>

              <div className="text-xs text-muted-foreground bg-muted/40 p-3 rounded-lg">
                Sẽ cập nhật cho <strong>{bulkTargets.length}</strong> thành viên.
              </div>

              {bulkProgress && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex justify-between text-xs">
                    <span>Đang cập nhật...</span>
                    <span>
                      {bulkProgress.done} / {bulkProgress.total}
                    </span>
                  </div>
                  <Progress
                    value={(bulkProgress.done / bulkProgress.total) * 100}
                  />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setBulkOpen(false)}
                disabled={Boolean(bulkProgress)}
              >
                Huỷ
              </Button>
              <Button
                type="submit"
                disabled={Boolean(bulkProgress) || bulkTargets.length === 0}
              >
                {bulkProgress ? 'Đang chạy...' : `Cập nhật (${bulkTargets.length})`}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove Member Alert Dialog */}
      <AlertDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <AlertDialogContent className="z-[75]">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-rose-500">
              <AlertTriangle className="size-5" />
              Xoá thành viên khỏi team
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-3 pt-2">
              <p>
                Bạn có chắc chắn muốn kick thành viên{' '}
                <strong className="text-foreground">{removeTarget?.email}</strong> ra khỏi team này không?
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="confirmEmail" className="text-xs font-semibold">
                  Nhập email xác nhận để thực hiện:
                </Label>
                <Input
                  id="confirmEmail"
                  placeholder={removeTarget?.email}
                  value={removeEmailConfirm}
                  onChange={(e) => setRemoveEmailConfirm(e.target.value)}
                  className="text-xs"
                />
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setRemoveTarget(null)}>Huỷ</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              disabled={
                removeEmailConfirm !== removeTarget?.email ||
                removeMemberMutation.isPending
              }
              onClick={() => {
                if (removeTarget && teamId) {
                  removeMemberMutation.mutate(
                    { teamId, email: removeTarget.email },
                    { onSuccess: () => setRemoveTarget(null) },
                  );
                }
              }}
            >
              {removeMemberMutation.isPending ? 'Đang xoá...' : 'Xác nhận xoá'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Pending Invite Alert Dialog */}
      <AlertDialog
        open={Boolean(pendingDeleteEmail)}
        onOpenChange={(open) => !open && setPendingDeleteEmail(null)}
      >
        <AlertDialogContent className="z-[75]">
          <AlertDialogHeader>
            <AlertDialogTitle>Xoá lời mời đang chờ</AlertDialogTitle>
            <AlertDialogDescription>
              Bạn có chắc muốn huỷ lời mời gửi đến{' '}
              <strong className="text-foreground">{pendingDeleteEmail}</strong>?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingDeleteEmail(null)}>Huỷ</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              disabled={deletePendingMutation.isPending}
              onClick={() => {
                if (pendingDeleteEmail && teamId) {
                  deletePendingMutation.mutate(
                    { teamId, email: pendingDeleteEmail },
                    { onSuccess: () => setPendingDeleteEmail(null) },
                  );
                }
              }}
            >
              {deletePendingMutation.isPending ? 'Đang xoá...' : 'Huỷ lời mời'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

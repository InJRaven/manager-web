import { useState, useMemo } from 'react';
import { usePoolsQuery, useTeamsQuery, useTeamRosterQuery } from '@/queries/canva.queries';
import {
  useScanTeamMutation,
  useSetTeamOpsPauseMutation,
  useInviteToTeamMutation,
  useRemoveTeamMemberMutation,
  useUpdateMemberExpirationMutation,
  useDeletePendingInviteMutation,
  useUpdateMemberCustomerMutation,
  useUpdateMemberJoinedAtMutation,
  type MemberExpirationChange,
} from '@/queries/canva.mutations';
import { toast } from 'sonner';
import { usePermission } from '@/hooks/use-permission';
import { CanvaTeam, CanvaRole, RosterMember } from '@/schemas/canva.schemas';
import { cn } from '@/lib/utils';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  MoreHorizontal,
  Pencil,
  X,
} from 'lucide-react';
import {
  formatDate,
  formatRelativeTime,
  maskEmail,
  getDaysRemaining,
  getCanvaRoleConfig,
  getCanvaRoleKind,
  poolBadgeClass,
  poolLabel,
} from '@/lib/canva-utils';

// ISO timestamp -> 'YYYY-MM-DD' in the viewer's local time, for <input type="date">.
function toLocalDateInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// 'test_10m' is a UI-only shortcut: an exact expiry 10 minutes from now, to
// exercise the worker's auto-kick without waiting days.
type ExpMode = MemberExpirationChange['mode'] | 'test_10m';

const EXP_DAY_PRESETS = [
  { value: '30', label: '30 ngày (1 tháng)' },
  { value: '90', label: '90 ngày (3 tháng)' },
  { value: '180', label: '180 ngày (6 tháng)' },
  { value: '365', label: '365 ngày (1 năm)' },
  { value: '730', label: '730 ngày (2 năm)' },
];

function formatSubscriptionDays(days?: number | null, expiresAt?: string | null): string {
  if (days && days > 0) {
    if (days === 30) return '1 tháng (30 ngày)';
    if (days === 90) return '3 tháng (90 ngày)';
    if (days === 180) return '6 tháng (180 ngày)';
    if (days === 365) return '1 năm (365 ngày)';
    if (days === 730) return '2 năm (730 ngày)';
    if (days % 365 === 0) return `${days / 365} năm (${days} ngày)`;
    if (days % 30 === 0) return `${days / 30} tháng (${days} ngày)`;
    return `${days} ngày`;
  }
  if (!expiresAt) return 'Vô thời hạn';
  return '-';
}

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
  const { data: pools = [] } = usePoolsQuery();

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
  const updateCustomerMutation = useUpdateMemberCustomerMutation();
  const updateJoinedMutation = useUpdateMemberJoinedAtMutation();

  // Inline edit of the real join date (checked by the admin on Canva)
  const [editingJoinEmail, setEditingJoinEmail] = useState<string | null>(null);
  const [joinDraft, setJoinDraft] = useState('');
  const saveJoinedAt = (email: string) => {
    if (!teamId || !joinDraft) return;
    updateJoinedMutation.mutate(
      { teamId, email, date: joinDraft },
      { onSuccess: () => setEditingJoinEmail(null) },
    );
  };

  // Inline edit of the local customer name
  const [editingNameEmail, setEditingNameEmail] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');

  const saveCustomerName = (email: string) => {
    if (!teamId) return;
    updateCustomerMutation.mutate(
      { teamId, email, customerName: nameDraft },
      { onSuccess: () => setEditingNameEmail(null) },
    );
  };

  // Search & Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [expFilter, setExpFilter] = useState<string>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modals inside
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CanvaRole>('B');
  const [inviteDays, setInviteDays] = useState('365');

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
  const [removeReason, setRemoveReason] = useState('');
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
        (m.customer_name && m.customer_name.toLowerCase().includes(q)) ||
        (m.display_name && m.display_name.toLowerCase().includes(q));

      const kind = getCanvaRoleKind(m.role);
      const matchRole =
        roleFilter === 'all' ||
        (roleFilter === 'staff' && (kind === 'owner' || kind === 'admin')) ||
        roleFilter === kind;

      const rem = getDaysRemaining(m.membership_expires_at);
      const matchExp =
        expFilter === 'all' ||
        (expFilter === 'valid' && !rem.isExpired && !rem.isNear && rem.days !== 9999) ||
        (expFilter === 'unlimited' && rem.days === 9999) ||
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
        subscriptionDays: Number(inviteDays),
      },
      {
        onSuccess: () => {
          setInviteModalOpen(false);
          setInviteEmail('');
        },
      },
    );
  };

  const isTest10m =
    expMode === 'test_10m' ||
    ((expMode === 'from_joined' || expMode === 'extend') && newExpDays === 'test_10m');

  const buildExpChange = (): MemberExpirationChange | null => {
    const days = Number(newExpDays);
    if (isTest10m) {
      return { mode: 'date', expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString() };
    }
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
      default:
        return null;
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
          className="max-w-6xl xl:max-w-7xl w-[96vw] h-[88vh] max-h-[88vh] p-0 flex flex-col overflow-hidden gap-0 rounded-2xl border border-border bg-card shadow-2xl"
          showCloseButton={true}
        >
          {/* Header - Balanced & Compact */}
          <div className="px-6 py-4 border-b border-border bg-card shrink-0 space-y-3">
            {/* Top Bar: Title & Action buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pr-8">
              <div className="flex flex-wrap items-center gap-2">
                <div className="size-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Users className="size-4" />
                </div>
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground truncate">
                  {currentTeam?.team_name || team.team_name || `Team #${team.id}`}
                </h2>
                {(currentTeam?.owner_email || team.owner_email) && (
                  <button
                    type="button"
                    onClick={() => handleCopy(currentTeam?.owner_email || team.owner_email || '', 'owner-email')}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-0.5 rounded-md border border-border/80 bg-muted/40 transition-colors"
                    title="Email chủ team — bấm để copy"
                  >
                    Chủ team: <span className="font-medium text-foreground">{currentTeam?.owner_email || team.owner_email}</span>
                    {(currentTeam?.owner_name || team.owner_name) && (
                      <span>({currentTeam?.owner_name || team.owner_name})</span>
                    )}
                    {copiedKey === 'owner-email' ? (
                      <Check className="size-3 text-emerald-500" />
                    ) : (
                      <Copy className="size-3 opacity-60" />
                    )}
                  </button>
                )}
                <Badge
                  variant="outline"
                  size="sm"
                  className={cn('font-semibold text-xs px-2', poolBadgeClass(pools, currentTeam?.pool || team.pool))}
                >
                  {poolLabel(pools, currentTeam?.pool || team.pool)}
                </Badge>
              </div>

              {/* Action Buttons in Single Line */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => refetchRoster()}
                  disabled={rosterLoading}
                >
                  <RefreshCw className={cn('size-3.5 mr-1.5', rosterLoading && 'animate-spin')} />
                  Làm mới
                </Button>

                {canMutate && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5 text-xs"
                      onClick={() => scanTeamMutation.mutate(teamId)}
                      disabled={scanTeamMutation.isPending}
                    >
                      <Scan className="size-3.5 mr-1.5" />
                      Quét Roster
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 px-2.5 text-xs"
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
                      className="h-8 px-3 text-xs"
                      onClick={() => setInviteModalOpen(true)}
                    >
                      <UserPlus className="size-3.5 mr-1.5" />
                      Mời thành viên
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Row 2: 4 Evenly Divided Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Card 1: Dung lượng */}
              <div className="h-16 rounded-xl border border-border/70 bg-muted/20 p-2.5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium">Dung lượng ghế</span>
                  <span className="font-semibold text-foreground font-mono text-xs">
                    {currentMembersCount} / {capacity}
                  </span>
                </div>
                <div className="space-y-1">
                  <Progress
                    value={capacityPercent}
                    className={cn('h-1.5', capacityPercent >= 90 ? 'bg-muted text-rose-500' : '')}
                  />
                  <div className="flex justify-between text-[10px] text-muted-foreground">
                    <span>Đã cấp {capacityPercent}%</span>
                    <span>Còn {Math.max(0, capacity - currentMembersCount)} chỗ</span>
                  </div>
                </div>
              </div>

              {/* Card 2: Lời mời đang chờ */}
              <div className="h-16 rounded-xl border border-border/70 bg-muted/20 p-2.5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium">Lời mời chờ duyệt</span>
                  <Clock3 className="size-3.5 text-amber-500/80" />
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-base font-bold font-mono text-foreground leading-none">
                    {pendingInvites.length}
                  </span>
                  <span className="text-[11px] text-muted-foreground">đang chờ nhận</span>
                </div>
              </div>

              {/* Card 3: Trạng thái bán */}
              <div className="h-16 rounded-xl border border-border/70 bg-muted/20 p-2.5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium">Trạng thái bán</span>
                  {currentTeam?.ops_paused ? (
                    <Pause className="size-3.5 text-rose-500/80" />
                  ) : (
                    <CheckCircle2 className="size-3.5 text-emerald-500/80" />
                  )}
                </div>
                <div>
                  <Badge
                    variant={currentTeam?.ops_paused ? 'destructive' : 'success'}
                    appearance="light"
                    size="sm"
                    className="font-medium gap-1 text-[11px] px-2"
                  >
                    <span
                      className={cn(
                        'size-1.5 rounded-full shrink-0',
                        currentTeam?.ops_paused ? 'bg-rose-500' : 'bg-emerald-500'
                      )}
                    />
                    {currentTeam?.ops_paused ? 'Đã tạm dừng' : 'Đang mở bán'}
                  </Badge>
                </div>
              </div>

              {/* Card 4: Quét gần nhất */}
              <div className="h-16 rounded-xl border border-border/70 bg-muted/20 p-2.5 flex flex-col justify-between">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-medium">Lần quét cuối</span>
                  <Scan className="size-3.5 text-primary/80" />
                </div>
                <div className="text-xs font-medium text-foreground truncate">
                  {formatRelativeTime(rosterData?.synced_at ?? currentTeam?.profile_synced_at)}
                </div>
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="flex-1 flex flex-col min-h-0 bg-muted/10">
            <Tabs defaultValue="members" className="flex-1 flex flex-col min-h-0">
              {/* Tab Header & Filter Row */}
              <div className="px-6 py-2.5 border-b border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                <TabsList className="h-8">
                  <TabsTrigger value="members" className="text-xs gap-1.5 h-7">
                    <UserCheck className="size-3.5" />
                    Thành viên ({members.length})
                  </TabsTrigger>
                  <TabsTrigger value="pending" className="text-xs gap-1.5 h-7">
                    <Clock className="size-3.5" />
                    Lời mời chờ ({pendingInvites.length})
                  </TabsTrigger>
                </TabsList>

                {/* Search & Actions */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Tìm theo email hoặc tên..."
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      className="pl-8 h-8 text-xs"
                    />
                  </div>

                  <Select value={roleFilter} onValueChange={setRoleFilter}>
                    <SelectTrigger className="w-[140px] h-8 text-xs">
                      <SelectValue placeholder="Vai trò" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tất cả vai trò</SelectItem>
                      <SelectItem value="staff">Owner / Admin</SelectItem>
                      <SelectItem value="designer">Nhà thiết kế</SelectItem>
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
                      <SelectItem value="unlimited">Vô thời hạn</SelectItem>
                      <SelectItem value="near">Sắp hết (&le;3d)</SelectItem>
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
                    <Users className="size-10 stroke-[1.5] text-muted-foreground/40" />
                    <p className="text-sm font-medium">Không tìm thấy thành viên phù hợp</p>
                    <p className="text-xs text-muted-foreground">Thử tìm kiếm với từ khoá khác hoặc xoá bộ lọc.</p>
                  </div>
                ) : (
                  <div className="w-full">
                    <table className="w-full text-left text-xs">
                      {/* Solid bg on thead so scrolled rows don't show through the sticky header */}
                      <thead className="bg-card sticky top-0 border-b border-border z-10 font-semibold text-muted-foreground shadow-[0_1px_0_var(--border)]">
                        <tr className="bg-muted/60">
                          <th className="py-2.5 px-6 text-center">Email</th>
                          <th className="py-2.5 px-4 text-center">Tên khách hàng</th>
                          <th className="py-2.5 px-4 text-center">Vai trò Canva</th>
                          <th className="py-2.5 px-4 text-center">Ngày tham gia</th>
                          <th className="py-2.5 px-4 text-center">Hạn sử dụng</th>
                          <th className="py-2.5 px-4 text-center">Ngày hết hạn</th>
                          <th className="py-2.5 px-6 text-center">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {filteredMembers.map((member, idx) => {
                          const rem = getDaysRemaining(member.membership_expires_at);
                          const roleCfg = getCanvaRoleConfig(member.role);
                          const isOwner = roleCfg.kind === 'owner';
                          const isAdmin = roleCfg.kind === 'admin';
                          const initial = (member.customer_name || member.display_name || member.email || '?')[0].toUpperCase();

                          return (
                            <tr
                              key={`${member.email}-${idx}`}
                              className="hover:bg-muted/25 transition-colors group"
                            >
                              {/* Email info */}
                              <td className="py-2.5 px-6">
                                <div className="flex items-center gap-2.5">
                                  <div className="size-7 rounded-full bg-primary/10 text-primary font-semibold text-xs flex items-center justify-center shrink-0">
                                    {initial}
                                  </div>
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
                                </div>
                              </td>

                              {/* Tên khách hàng: nhãn lưu trong DB service, không phải tên Canva */}
                              <td className="py-2.5 px-4">
                                {editingNameEmail === member.email ? (
                                  <div className="flex items-center gap-1">
                                    <Input
                                      autoFocus
                                      value={nameDraft}
                                      onChange={(e) => setNameDraft(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') saveCustomerName(member.email);
                                        if (e.key === 'Escape') setEditingNameEmail(null);
                                      }}
                                      placeholder="Tên khách hàng"
                                      maxLength={200}
                                      className="h-7 text-xs"
                                      disabled={updateCustomerMutation.isPending}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => saveCustomerName(member.email)}
                                      className="p-1 rounded text-emerald-500 hover:bg-muted"
                                      title="Lưu (Enter)"
                                    >
                                      <Check className="size-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingNameEmail(null)}
                                      className="p-1 rounded text-muted-foreground hover:bg-muted"
                                      title="Huỷ (Esc)"
                                    >
                                      <X className="size-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    {member.customer_name ? (
                                      <span className="font-medium text-foreground text-xs">
                                        {member.customer_name}
                                      </span>
                                    ) : (
                                      <span className="text-muted-foreground/60 italic text-xs">
                                        Chưa đặt tên
                                      </span>
                                    )}
                                    {canMutate && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingNameEmail(member.email);
                                          setNameDraft(member.customer_name ?? '');
                                        }}
                                        className="p-0.5 rounded text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                                        title="Sửa tên khách hàng"
                                      >
                                        <Pencil className="size-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                                {member.display_name && (
                                  <div className="text-[11px] text-muted-foreground truncate">
                                    Canva: {member.display_name}
                                  </div>
                                )}
                              </td>

                              {/* Role */}
                              <td className="py-2.5 px-4 text-center">
                                <Badge
                                  variant={roleCfg.variant}
                                  appearance="light"
                                  size="sm"
                                  className="font-medium gap-1 text-[11px]"
                                >
                                  {(isOwner || isAdmin) && <Shield className="size-3" />}
                                  {roleCfg.label}
                                </Badge>
                              </td>

                              {/* Joined Date */}
                              <td className="py-2.5 px-4 text-center text-muted-foreground whitespace-nowrap text-xs">
                                {editingJoinEmail === member.email ? (
                                  <div className="flex items-center justify-center gap-1">
                                    <Input
                                      type="date"
                                      autoFocus
                                      value={joinDraft}
                                      max={toLocalDateInput(new Date().toISOString())}
                                      onChange={(e) => setJoinDraft(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') saveJoinedAt(member.email);
                                        if (e.key === 'Escape') setEditingJoinEmail(null);
                                      }}
                                      className="h-7 w-[130px] text-xs"
                                      disabled={updateJoinedMutation.isPending}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => saveJoinedAt(member.email)}
                                      className="p-1 rounded text-emerald-500 hover:bg-muted"
                                      title="Lưu (Enter)"
                                    >
                                      <Check className="size-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingJoinEmail(null)}
                                      className="p-1 rounded text-muted-foreground hover:bg-muted"
                                      title="Huỷ (Esc)"
                                    >
                                      <X className="size-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-center gap-1">
                                    <span
                                      className={cn(member.joined_at_manual && 'text-foreground font-medium')}
                                      title={
                                        member.joined_at_manual
                                          ? 'Ngày tham gia đã được kiểm tra và nhập tay'
                                          : 'Ngày hệ thống tự ghi nhận (có thể chưa chính xác)'
                                      }
                                    >
                                      {formatDate(member.joined_at ?? member.first_seen_at)}
                                    </span>
                                    {canMutate && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingJoinEmail(member.email);
                                          setJoinDraft(toLocalDateInput(member.joined_at ?? member.first_seen_at));
                                        }}
                                        className="p-0.5 rounded text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                                        title="Sửa ngày tham gia"
                                      >
                                        <Pencil className="size-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                                {member.last_active_at && (
                                  <div
                                    className="text-[10px] text-muted-foreground/70"
                                    title="Lần cuối thành viên dùng Canva trong team"
                                  >
                                    Hoạt động: {formatDate(member.last_active_at)}
                                  </div>
                                )}
                              </td>

                              {/* Hạn sử dụng (Gói tối đa) */}
                              <td className="py-2.5 px-4 text-center whitespace-nowrap">
                                <Badge
                                  variant="secondary"
                                  appearance="light"
                                  size="sm"
                                  className="font-medium text-xs px-2"
                                >
                                  {formatSubscriptionDays(member.subscription_days, member.membership_expires_at)}
                                </Badge>
                              </td>

                              {/* Ngày hết hạn */}
                              <td className="py-2.5 px-4 text-center whitespace-nowrap">
                                {member.membership_expires_at ? (
                                  <div className="space-y-0.5">
                                    <div className="text-xs font-mono text-foreground font-medium">
                                      {formatDate(member.membership_expires_at)}
                                    </div>
                                    <div>
                                      {rem.isExpired ? (
                                        <Badge
                                          variant="destructive"
                                          appearance="light"
                                          size="sm"
                                          className="font-medium gap-1 text-[11px]"
                                        >
                                          <span className="size-1.5 rounded-full bg-rose-500 shrink-0" />
                                          Hết hạn
                                        </Badge>
                                      ) : rem.isNear ? (
                                        <Badge
                                          variant="warning"
                                          appearance="light"
                                          size="sm"
                                          className="font-medium gap-1 text-[11px]"
                                        >
                                          <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                                          Còn {rem.days} ngày
                                        </Badge>
                                      ) : (
                                        <Badge
                                          variant="success"
                                          appearance="light"
                                          size="sm"
                                          className="font-medium gap-1 text-[11px]"
                                        >
                                          <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
                                          Còn {rem.days} ngày
                                        </Badge>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <Badge
                                    variant="secondary"
                                    appearance="light"
                                    size="sm"
                                    className="font-normal text-muted-foreground text-[11px]"
                                  >
                                    Vô thời hạn
                                  </Badge>
                                )}
                              </td>

                              {/* Actions - 3 dots menu */}
                              <td className="py-2.5 px-6 text-right whitespace-nowrap">
                                {canMutate ? (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="size-7 p-0 text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-muted rounded-md"
                                      >
                                        <MoreHorizontal className="size-4" />
                                        <span className="sr-only">Thao tác</span>
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-44 z-[80]">
                                      <DropdownMenuItem
                                        onClick={() => {
                                          setEditExpTarget(member);
                                          setExpMode('from_joined');
                                          setNewExpDays('365');
                                          setNewExpDate('');
                                        }}
                                        className="cursor-pointer"
                                      >
                                        <Calendar className="size-4 mr-2" />
                                        Sửa hạn dùng
                                      </DropdownMenuItem>

                                      <DropdownMenuSeparator />

                                      <DropdownMenuItem
                                        variant="destructive"
                                        onClick={() => {
                                          setRemoveTarget(member);
                                          setRemoveEmailConfirm('');
                                          setRemoveReason('');
                                        }}
                                        className="cursor-pointer text-destructive focus:text-destructive"
                                      >
                                        <Trash2 className="size-4 mr-2" />
                                        Xoá khỏi team
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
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
                    <Clock3 className="size-10 stroke-[1.5] text-muted-foreground/40" />
                    <p className="text-sm font-medium">Không có lời mời nào đang chờ</p>
                    <p className="text-xs text-muted-foreground">Tất cả lời mời đã được chấp nhận hoặc chưa có lời mời mới.</p>
                  </div>
                ) : (
                  <div className="w-full">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-card sticky top-0 border-b border-border z-10 font-semibold text-muted-foreground shadow-[0_1px_0_var(--border)]">
                        <tr className="bg-muted/60">
                          <th className="py-2.5 px-6 text-center">Email lời mời</th>
                          <th className="py-2.5 px-4 text-center">Vai trò Canva</th>
                          <th className="py-2.5 px-4 text-center">Trạng thái</th>
                          <th className="py-2.5 px-6 text-center">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/50">
                        {filteredPending.map((p, idx) => (
                          <tr key={`${p.email}-${idx}`} className="hover:bg-muted/25 transition-colors">
                            <td className="py-2.5 px-6 font-medium text-foreground">
                              {maskEmail(p.email, canRevealEmail)}
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              <Badge
                                variant={getCanvaRoleConfig(p.role).variant}
                                appearance="light"
                                size="sm"
                                className="text-[11px]"
                              >
                                {getCanvaRoleConfig(p.role).label}
                              </Badge>
                            </td>
                            <td className="py-2.5 px-4 text-center">
                              <Badge variant="warning" appearance="light" size="sm" className="text-[11px] gap-1">
                                <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                                Đang chờ chấp nhận
                              </Badge>
                            </td>
                            <td className="py-2.5 px-6 text-right">
                              {canMutate && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="size-7 p-0 text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-muted rounded-md"
                                    >
                                      <MoreHorizontal className="size-4" />
                                      <span className="sr-only">Thao tác</span>
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-40 z-[80]">
                                    <DropdownMenuItem
                                      variant="destructive"
                                      onClick={() => setPendingDeleteEmail(p.email)}
                                      className="cursor-pointer text-destructive focus:text-destructive"
                                    >
                                      <Trash2 className="size-4 mr-2" />
                                      Huỷ lời mời
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </td>
                          </tr>
                        ))}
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
                      <SelectItem value="B">Thành viên (Member)</SelectItem>
                      <SelectItem value="C">Nhà thiết kế (Designer)</SelectItem>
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
                      <SelectItem value="0">Vô thời hạn</SelectItem>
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
              <DialogDescription>
                {maskEmail(editExpTarget?.email || '', canRevealEmail)}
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
                    <SelectItem value="from_joined">Tính từ ngày tham gia (khuyên dùng)</SelectItem>
                    <SelectItem value="extend">Gia hạn thêm từ hôm nay</SelectItem>
                    <SelectItem value="date">Chọn ngày cụ thể</SelectItem>
                    <SelectItem value="unlimited">Vô thời hạn</SelectItem>
                    <SelectItem value="test_10m">Hết hạn sau 10 phút (test tự động kick)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {isTest10m && (
                <div className="flex gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs">
                  <AlertTriangle className="size-4 shrink-0 text-warning" />
                  <span>
                    Thành viên này sẽ <strong>bị kick thật khỏi team Canva</strong> sau khoảng 10–11 phút
                    (worker quét mỗi phút). Chỉ dùng với tài khoản test.
                  </span>
                </div>
              )}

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
                      <SelectItem value="test_10m">10 phút (test tự động kick)</SelectItem>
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
              <Button type="submit" disabled={updateExpMutation.isPending}>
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
              <div className="space-y-1.5">
                <Label htmlFor="removeReason" className="text-xs font-semibold">
                  Lý do kick (lưu vào Lịch sử):
                </Label>
                <Input
                  id="removeReason"
                  placeholder="Ví dụ: Không gia hạn, đổi sang team khác..."
                  value={removeReason}
                  onChange={(e) => setRemoveReason(e.target.value)}
                  maxLength={500}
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
                    { teamId, email: removeTarget.email, reason: removeReason },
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

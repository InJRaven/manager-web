import { useState } from 'react';
import {
  useHealthQuery,
  useStockByPoolQueries,
  useTeamsQuery,
  useInvitesQuery,
  useExpiringMembersQuery,
  useEventsQuery,
  usePoolsQuery,
} from '@/queries/canva.queries';
import {
  useScanAllTeamsMutation,
  useTriggerExpireSweepMutation,
  useExtendMemberExpirationMutation,
} from '@/queries/canva.mutations';
import { useCanvaEventStream } from '@/hooks/use-canva-event-stream';
import { usePermission } from '@/hooks/use-permission';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Toolbar,
  ToolbarActions,
  ToolbarDescription,
  ToolbarHeading,
  ToolbarPageTitle,
} from '@/partials/common/toolbar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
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
  Users,
  ShieldCheck,
  Clock,
  Send,
  RefreshCw,
  Zap,
  Activity,
  AlertTriangle,
  CheckCircle,
  ExternalLink,
} from 'lucide-react';
import {
  formatRelativeTime,
  formatDateTime,
  maskEmail,
  getDaysRemaining,
} from '@/lib/canva-utils';
import { Link } from 'react-router';

export function DashboardPage() {
  // Subscribe to SSE event stream
  useCanvaEventStream();

  const { canMutate, canRevealEmail } = usePermission();

  // Health DB/worker/itoken stats are global; only `stock` inside it is per-pool.
  const { data: pools = [] } = usePoolsQuery();
  const { data: health, isLoading: healthLoading, refetch: refetchHealth } =
    useHealthQuery(pools[0]?.pool);
  const stockQueries = useStockByPoolQueries(pools.map((p) => p.pool));
  const stockLoading = stockQueries.some((q) => q.isLoading);
  const totalAvailableSeats = stockQueries.reduce((sum, q) => sum + (q.data?.available ?? 0), 0);
  const { data: teams, isLoading: teamsLoading } = useTeamsQuery();
  const { data: invites, isLoading: invitesLoading } = useInvitesQuery();
  const { data: expiringMembers, isLoading: expiringLoading } = useExpiringMembersQuery({
    withinDays: 3,
  });
  const { data: recentEvents, isLoading: eventsLoading } = useEventsQuery({ limit: 20 });
  const recentEventItems = recentEvents?.items ?? [];

  const scanAllMutation = useScanAllTeamsMutation();
  const sweepMutation = useTriggerExpireSweepMutation();
  const extendMemberMutation = useExtendMemberExpirationMutation();

  const [sweepConfirmOpen, setSweepConfirmOpen] = useState(false);
  const [scanConfirmOpen, setScanConfirmOpen] = useState(false);

  // Computations
  const totalTeams = teams?.length || 0;
  const activeTeams = teams?.filter((t) => !t.ops_paused && t.health === 'ok').length || 0;

  const queuedOrders =
    invites?.filter((i) => ['queued', 'inviting', 'invited'].includes(i.status)).length || 0;

  const totalHealthySessions = health?.database.accounts_healthy ?? 0;
  const totalSessions = health?.database.accounts_total ?? 0;
  const unhealthySessions = totalSessions - totalHealthySessions;
  const itokenStatus = health?.itoken_service.status;
  const outboxLag = health
    ? Math.max(0, health.database.outbox_latest_seq - health.database.outbox_acked_seq)
    : 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Bảng Điều Khiển Hệ Thống" />
          <ToolbarDescription>
            Theo dõi trạng thái thời gian thực của các tài khoản, team và đơn cấp ghế Canva Pro.
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetchHealth()}
            disabled={healthLoading}
          >
            <RefreshCw className={`size-4 mr-1.5 ${healthLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          {canMutate && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setScanConfirmOpen(true)}
                disabled={scanAllMutation.isPending}
              >
                <Activity className="size-4 mr-1.5" />
                Quét tất cả Team
              </Button>

              <Button
                variant="destructive"
                size="sm"
                onClick={() => setSweepConfirmOpen(true)}
                disabled={sweepMutation.isPending}
              >
                <Zap className="size-4 mr-1.5" />
                Dọn hết hạn ngay
              </Button>
            </>
          )}
        </ToolbarActions>
      </Toolbar>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Available seats */}
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Ghế trống sẵn sàng</CardTitle>
            <Users className="size-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stockLoading ? '...' : totalAvailableSeats}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {pools.map((p, idx) => (
                <span key={p.pool}>
                  {idx > 0 ? ' | ' : ''}
                  {p.label}:{' '}
                  <span className="font-semibold text-foreground">
                    {stockQueries[idx]?.data?.available ?? 0}
                  </span>
                </span>
              ))}
            </p>
          </CardContent>
        </Card>

        {/* Sellable Teams */}
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Teams hoạt động</CardTitle>
            <ShieldCheck className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {teamsLoading ? '...' : `${activeTeams} / ${totalTeams}`}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {teams?.filter((t) => t.ops_paused).length || 0} team đang tạm dừng
            </p>
          </CardContent>
        </Card>

        {/* Canva Sessions */}
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Tài khoản Canva</CardTitle>
            <CheckCircle className="size-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {healthLoading ? '...' : `${totalHealthySessions} / ${totalSessions}`}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {unhealthySessions > 0 ? (
                <span className="text-rose-500 font-medium">
                  {unhealthySessions} tài khoản không ổn định
                </span>
              ) : (
                'Tất cả tài khoản ổn định'
              )}
            </p>
          </CardContent>
        </Card>

        {/* Pending Invites */}
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Đơn đang xử lý</CardTitle>
            <Send className="size-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {invitesLoading ? '...' : queuedOrders}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Tổng số đơn: <span className="font-semibold text-foreground">{invites?.length || 0}</span>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Secondary Status Row (itoken & outbox) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="shadow-xs">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Dịch vụ reCAPTCHA itoken
              </span>
            </div>
            <Badge
              variant={
                itokenStatus === 'ok'
                  ? 'success'
                  : itokenStatus === 'skipped'
                  ? 'secondary'
                  : 'destructive'
              }
              className="text-xs"
            >
              {itokenStatus === 'ok'
                ? 'Sẵn sàng'
                : itokenStatus === 'skipped'
                ? 'Không kiểm tra'
                : 'Không phản hồi'}
            </Badge>
          </CardHeader>
          <CardContent className="py-2 px-4 text-xs text-muted-foreground flex justify-between gap-2">
            <span>URL cấu hình:</span>
            <span className="font-medium text-foreground truncate">
              {health?.itoken_service.configured_url ?? '-'}
            </span>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Hàng đợi sự kiện (Outbox)
              </span>
            </div>
            <Badge
              variant={outboxLag > 10 ? 'warning' : 'secondary'}
              className="text-xs"
            >
              Lag: {outboxLag} sự kiện
            </Badge>
          </CardHeader>
          <CardContent className="py-2 px-4 text-xs text-muted-foreground flex justify-between">
            <span>Seq mới nhất / đã ACK:</span>
            <span className="font-medium text-foreground font-mono">
              {health
                ? `#${health.database.outbox_latest_seq} / #${health.database.outbox_acked_seq}`
                : '-'}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Main Grid: Expiring Members & Recent Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Expiring Members in 3 days */}
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Clock className="size-4 text-amber-500" />
                Sắp hết hạn trong 3 ngày
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Các thành viên cần gia hạn hoặc chuẩn bị thu hồi ghế.
              </p>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/expiring" className="text-xs">
                Xem tất cả <ExternalLink className="size-3 ml-1" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {expiringLoading ? (
              <div className="p-6 text-center text-sm text-muted-foreground">Đang tải dữ liệu...</div>
            ) : expiringMembers && expiringMembers.length > 0 ? (
              <div className="divide-y text-sm">
                {expiringMembers.slice(0, 6).map((m, idx) => {
                  const remaining = getDaysRemaining(m.membership_expires_at);
                  return (
                    <div key={`${m.team_id}-${m.email}-${idx}`} className="p-3.5 flex items-center justify-between gap-2 hover:bg-muted/40 transition-colors">
                      <div className="min-w-0">
                        <div className="font-medium truncate text-foreground">
                          {maskEmail(m.email, canRevealEmail)}
                        </div>
                        <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                          <span>{m.team_name ?? `Team #${m.team_id}`}</span>
                          <span>•</span>
                          <span>Hạn: {formatDateTime(m.membership_expires_at)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          variant={remaining.isExpired ? 'destructive' : 'warning'}
                          className="text-xs font-mono"
                        >
                          {remaining.label}
                        </Badge>

                        {canMutate && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs px-2"
                            disabled={extendMemberMutation.isPending}
                            onClick={() =>
                              extendMemberMutation.mutate({
                                teamId: m.team_id,
                                email: m.email,
                                days: 30,
                              })
                            }
                          >
                            +30 ngày
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Không có thành viên nào sắp hết hạn trong 3 ngày tới.
              </div>
            )}
          </CardContent>
        </Card>

        {/* Realtime Event Stream Feed */}
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Activity className="size-4 text-primary" />
                Dòng sự kiện gần nhất (Realtime)
              </CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Cập nhật tức thời thông qua kết nối SSE.
              </p>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/events" className="text-xs">
                Xem toàn bộ <ExternalLink className="size-3 ml-1" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {eventsLoading ? (
              <div className="p-6 text-center text-sm text-muted-foreground">Đang tải dữ liệu...</div>
            ) : recentEventItems.length > 0 ? (
              <div className="divide-y text-sm max-h-[380px] overflow-y-auto">
                {recentEventItems.slice(0, 8).map((evt) => {
                  const isFail = evt.type.includes('fail') || evt.type.includes('alert');
                  return (
                    <div
                      key={evt.id}
                      className={`p-3.5 flex items-start justify-between gap-2 hover:bg-muted/40 transition-colors ${
                        isFail ? 'bg-destructive/5' : ''
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={isFail ? 'destructive' : 'secondary'}
                            className="text-xs"
                          >
                            {evt.type}
                          </Badge>
                          {evt.order_code && (
                            <span className="font-mono text-xs text-foreground font-semibold">
                              {evt.order_code}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground line-clamp-1">
                          {JSON.stringify(evt.payload.detail ?? evt.payload)}
                        </p>
                      </div>

                      <div className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
                        {formatRelativeTime(evt.at)}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-8 text-center text-sm text-muted-foreground">
                Chưa có sự kiện nào được ghi nhận.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Confirmation Dialogs */}
      <AlertDialog open={scanConfirmOpen} onOpenChange={setScanConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Quét đồng bộ tất cả Team?</AlertDialogTitle>
            <AlertDialogDescription>
              Hành động này sẽ gửi lệnh tới Canva để quét lại toàn bộ thành viên và trạng thái của tất cả các team đang mở bán.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ bỏ</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                scanAllMutation.mutate();
                setScanConfirmOpen(false);
              }}
            >
              Tiến hành quét
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={sweepConfirmOpen} onOpenChange={setSweepConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="size-5" />
              Kích hoạt dọn dẹp thành viên hết hạn ngay?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Hệ thống sẽ quét và ngay lập tức kick toàn bộ các thành viên đã quá hạn sử dụng khỏi các team tương ứng.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Đóng</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              onClick={() => {
                sweepMutation.mutate();
                setSweepConfirmOpen(false);
              }}
            >
              Dọn dẹp ngay
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

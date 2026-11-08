import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AlertTriangle, CalendarClock, MessageSquare, Plus, RefreshCw, Users, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Toolbar,
  ToolbarActions,
  ToolbarDescription,
  ToolbarHeading,
  ToolbarPageTitle,
} from '@/partials/common/toolbar';
import { usePermission } from '@/hooks/use-permission';
import {
  attention,
  daysBetween,
  expiryLabel,
  formatDay,
  formatStamp,
  formatVnd,
  freeSeats,
  outstanding,
  todayVN,
} from '@/lib/family-utils';
import { useFamilyStateQuery } from '@/queries/family.queries';
import { MemberActionsMenu } from './components/member-actions-menu';
import { AddMemberDialog } from './components/member-dialogs';

const BOT_ONLINE_MS = 3 * 60 * 1000;

export function FamilyOverviewPage() {
  const { canFamilyMutate } = usePermission();
  const { data: state, isLoading, refetch, isFetching } = useFamilyStateQuery();
  const [addOpen, setAddOpen] = useState(false);

  const stats = useMemo(() => {
    if (!state) return null;
    const active = state.members.filter((m) => m.status === 'active');
    const debtors = state.members.filter((m) => outstanding(state, m.id) > 0);
    return {
      active: active.length,
      expiringSoon: active.filter((m) => daysBetween(m.expires) <= 7).length,
      seatsFree: state.families.reduce((a, f) => a + Math.max(0, freeSeats(state, f.id)), 0),
      seatsTotal: state.families.reduce((a, f) => a + f.capacity, 0),
      debt: debtors.reduce((a, m) => a + outstanding(state, m.id), 0),
      debtors: debtors.length,
      todo: attention(state),
      renewals: state.families
        .filter((f) => f.billing)
        .sort((a, b) => a.billing!.renewalDate.localeCompare(b.billing!.renewalDate)),
      botOnline: !!state.bot.lastSeen && Date.now() - Date.parse(state.bot.lastSeen) < BOT_ONLINE_MS,
    };
  }, [state]);

  const customer = (id: string) => state?.customers.find((c) => c.id === id);
  const familyName = (id: string) => state?.families.find((f) => f.id === id)?.name ?? '—';

  return (
    <div className="flex flex-col gap-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Tổng quan Family" />
          <ToolbarDescription>Gói YouTube / Gemini Premium: hạn sử dụng, công nợ và lịch gia hạn chủ family.</ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`size-4 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
          {canFamilyMutate && state && (
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="size-4 mr-1.5" />
              Thêm gói
            </Button>
          )}
        </ToolbarActions>
      </Toolbar>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Member hoạt động</CardTitle>
            <Users className="size-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{isLoading ? '...' : stats?.active}</div>
            <p className="text-xs text-muted-foreground mt-1">
              <span className="font-semibold text-foreground">{stats?.expiringSoon ?? 0}</span> gói hết hạn trong 7 ngày
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Chỗ trống</CardTitle>
            <Users className="size-4 text-sky-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{isLoading ? '...' : stats?.seatsFree}</div>
            <p className="text-xs text-muted-foreground mt-1">
              trên {stats?.seatsTotal ?? 0} chỗ · {state?.families.length ?? 0} family
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Công nợ</CardTitle>
            <Wallet className="size-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{isLoading ? '...' : formatVnd(stats?.debt)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              <span className="font-semibold text-foreground">{stats?.debtors ?? 0}</span> member chưa thu đủ
            </p>
          </CardContent>
        </Card>
        <Card className="shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-sm font-medium">Bot Telegram</CardTitle>
            <MessageSquare className="size-4 text-violet-500" />
          </CardHeader>
          <CardContent>
            <Badge variant={stats?.botOnline ? 'success' : 'secondary'} appearance="light">
              {stats?.botOnline ? 'Đang hoạt động' : 'Chưa kết nối'}
            </Badge>
            <p className="text-xs text-muted-foreground mt-2">
              {state?.bot.username ? '@' + state.bot.username + ' · ' : ''}lần cuối {formatStamp(state?.bot.lastSeen)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="shadow-xs xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="size-4 text-amber-500" />
              Cần xử lí ({stats?.todo.length ?? 0})
            </CardTitle>
            <Link to="/family/members?filter=attention" className="text-xs text-primary hover:underline">
              Xem tất cả
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {stats && stats.todo.length === 0 && (
              <p className="px-6 py-8 text-center text-sm text-muted-foreground">Không có việc cần xử lí.</p>
            )}
            <ul className="divide-y divide-border">
              {state &&
                stats?.todo.slice(0, 10).map((m) => {
                  const exp = expiryLabel(m);
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-6 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">
                          {customer(m.customerId)?.name} · <span className="text-muted-foreground">{m.email}</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {familyName(m.familyId)}
                          {m.snooze && m.snooze > todayVN() && ` · hẹn xử lí ${formatDay(m.snooze)}`}
                        </div>
                      </div>
                      {m.status === 'active' && (
                        <Badge variant={exp.variant} appearance="light" className="shrink-0">
                          {exp.label}
                        </Badge>
                      )}
                      {m.debt > 0 && (
                        <Badge variant={m.paymentLate ? 'destructive' : 'warning'} appearance="light" className="shrink-0">
                          {m.paymentLate ? 'Quá hẹn ' : 'Thiếu '}
                          {formatVnd(m.debt)}
                        </Badge>
                      )}
                      <MemberActionsMenu member={m} state={state} />
                    </li>
                  );
                })}
            </ul>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="shadow-xs">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="size-4 text-sky-500" />
                Lịch gia hạn chủ family
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {stats && stats.renewals.length === 0 && (
                <p className="px-6 py-6 text-sm text-muted-foreground">Chưa có family nào lưu lịch gia hạn.</p>
              )}
              <ul className="divide-y divide-border">
                {stats?.renewals.map((f) => {
                  const d = daysBetween(f.billing!.renewalDate);
                  return (
                    <li key={f.id} className="flex items-center justify-between gap-3 px-6 py-2.5 text-sm">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{f.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {f.billing!.method} •••• {f.billing!.last4}
                        </div>
                      </div>
                      <Badge variant={d < 0 ? 'destructive' : d <= 3 ? 'warning' : 'outline'} appearance="light">
                        {formatDay(f.billing!.renewalDate)}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>

          <Card className="shadow-xs">
            <CardHeader>
              <CardTitle>Hoạt động gần đây</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="max-h-96 overflow-y-auto divide-y divide-border">
                {state?.events.slice(0, 20).map((e) => (
                  <li key={e.id} className="px-6 py-2.5">
                    <div className="text-sm">{e.message}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatStamp(e.at)}
                      {e.by && ` · ${e.by}`}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>

      {state && <AddMemberDialog open={addOpen} onOpenChange={setAddOpen} state={state} />}
    </div>
  );
}

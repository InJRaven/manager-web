import { useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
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
import { formatDay, formatStamp, formatVnd, outstanding, todayVN } from '@/lib/family-utils';
import { useFamilyStateQuery } from '@/queries/family.queries';
import { MemberActionsMenu } from './components/member-actions-menu';

export function FamilyPaymentsPage() {
  const { data: state, isLoading, refetch, isFetching } = useFamilyStateQuery();

  const view = useMemo(() => {
    if (!state) return null;
    const today = todayVN();
    const debtors = state.members
      .map((m) => ({ ...m, debt: outstanding(state, m.id) }))
      .filter((m) => m.debt > 0)
      .map((m) => ({
        ...m,
        // late = promise passed; due = no promise or promise today
        bucket: !m.promise ? 'none' : m.promise < today ? 'late' : m.promise === today ? 'due' : 'future',
      }))
      .sort((a, b) => (a.promise || '0000').localeCompare(b.promise || '0000'));
    const sum = (rows: typeof debtors) => rows.reduce((a, m) => a + m.debt, 0);
    return {
      debtors,
      total: sum(debtors),
      late: sum(debtors.filter((m) => m.bucket === 'late')),
      none: sum(debtors.filter((m) => m.bucket === 'none')),
      recent: [...state.payments].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20),
    };
  }, [state]);

  const customer = (customerId: string) => state?.customers.find((c) => c.id === customerId);
  const member = (id: string) => state?.members.find((m) => m.id === id);

  return (
    <div className="flex flex-col gap-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Thanh toán" />
          <ToolbarDescription>
            Hạn sử dụng và công nợ độc lập. Lời hẹn trong tương lai không bị đòi trước ngày hẹn.
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`size-4 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        </ToolbarActions>
      </Toolbar>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          ['Tổng còn thiếu', view?.total],
          ['Quá ngày hẹn', view?.late],
          ['Chưa có hẹn', view?.none],
        ].map(([label, value]) => (
          <Card key={label as string} className="shadow-xs">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">{label}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{isLoading ? '...' : formatVnd(value as number)}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card className="shadow-xs xl:col-span-2">
          <CardHeader>
            <CardTitle>Chờ thanh toán ({view?.debtors.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {view && view.debtors.length === 0 && (
              <p className="px-6 py-8 text-center text-sm text-muted-foreground">Không còn khoản nào chưa thu.</p>
            )}
            <ul className="divide-y divide-border">
              {state &&
                view?.debtors.map((m) => {
                  const c = customer(m.customerId);
                  return (
                    <li key={m.id} className="flex items-center gap-3 px-6 py-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">
                          {c?.name} · <span className="text-muted-foreground">{m.email}</span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {c?.channel} {c?.contact} · đã nhắc {formatStamp(m.lastReminded)}
                        </div>
                      </div>
                      <Badge
                        variant={m.bucket === 'late' ? 'destructive' : m.bucket === 'future' ? 'outline' : 'warning'}
                        appearance="light"
                        className="shrink-0"
                      >
                        {m.promise ? 'Hẹn ' + formatDay(m.promise) : 'Chưa hẹn'}
                      </Badge>
                      <span className="w-28 shrink-0 text-right text-sm font-semibold text-amber-600">{formatVnd(m.debt)}</span>
                      <MemberActionsMenu member={m} state={state} />
                    </li>
                  );
                })}
            </ul>
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader>
            <CardTitle>Đã thu gần đây</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ul className="max-h-[480px] overflow-y-auto divide-y divide-border">
              {view?.recent.map((p) => {
                const m = member(p.memberId);
                return (
                  <li key={p.id} className="flex items-center justify-between gap-3 px-6 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm">{m ? customer(m.customerId)?.name ?? m.email : '—'}</div>
                      <div className="text-xs text-muted-foreground">{formatStamp(p.at)}</div>
                    </div>
                    <span className="text-sm font-semibold text-emerald-600">+{formatVnd(p.amount)}</span>
                  </li>
                );
              })}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

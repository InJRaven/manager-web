import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  ColumnDef,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Plus, RefreshCw, Search, UserPlus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardHeader, CardTable } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Toolbar,
  ToolbarActions,
  ToolbarDescription,
  ToolbarHeading,
  ToolbarPageTitle,
} from '@/partials/common/toolbar';
import { usePermission } from '@/hooks/use-permission';
import { attention, expiryLabel, formatDay, formatVnd, outstanding } from '@/lib/family-utils';
import { useFamilyStateQuery } from '@/queries/family.queries';
import { FamilyMember } from '@/schemas/family.schemas';
import { MemberActionsMenu } from './components/member-actions-menu';
import { AddCustomerDialog, AddMemberDialog } from './components/member-dialogs';

type StatusFilter = 'all' | 'active' | 'attention' | 'ended';

export function FamilyMembersPage() {
  const { canFamilyMutate } = usePermission();
  const { data: state, isLoading, refetch, isFetching } = useFamilyStateQuery();
  const [params, setParams] = useSearchParams();
  const status = (params.get('filter') as StatusFilter) || 'active';
  const familyFilter = params.get('family') || 'all';
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [customerOpen, setCustomerOpen] = useState(false);

  const setParam = (key: string, value: string, fallback: string) => {
    const next = new URLSearchParams(params);
    if (value === fallback) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  };

  const rows = useMemo(() => {
    if (!state) return [];
    const needs = new Set(attention(state).map((m) => m.id));
    const q = search.trim().toLowerCase();
    return state.members.filter((m) => {
      if (status === 'active' && m.status !== 'active') return false;
      if (status === 'ended' && m.status !== 'ended') return false;
      if (status === 'attention' && !needs.has(m.id)) return false;
      if (familyFilter !== 'all' && m.familyId !== familyFilter) return false;
      if (!q) return true;
      const c = state.customers.find((c) => c.id === m.customerId);
      return `${m.email} ${c?.name} ${c?.contact}`.toLowerCase().includes(q);
    });
  }, [state, status, familyFilter, search]);

  const columns = useMemo<ColumnDef<FamilyMember>[]>(() => {
    if (!state) return [];
    return [
      {
        id: 'customer',
        header: 'Khách hàng',
        cell: ({ row }) => {
          const c = state.customers.find((c) => c.id === row.original.customerId);
          return (
            <div className="min-w-0">
              <div className="font-medium text-foreground">{c?.name ?? '—'}</div>
              <div className="text-xs text-muted-foreground">
                {c?.channel} · {c?.contact}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'email',
        header: 'Email member',
        cell: ({ row }) => <span className="text-sm">{row.original.email}</span>,
      },
      {
        id: 'family',
        header: 'Family',
        cell: ({ row }) => {
          const f = state.families.find((f) => f.id === row.original.familyId);
          return (
            <div className="text-sm">
              {f?.name ?? '—'} <span className="text-xs text-muted-foreground">· {f?.service}</span>
            </div>
          );
        },
      },
      {
        accessorKey: 'expires',
        header: 'Hạn sử dụng',
        cell: ({ row }) => {
          const exp = expiryLabel(row.original);
          return (
            <div className="space-y-0.5">
              <div className="text-xs font-medium">{formatDay(row.original.expires)}</div>
              <Badge variant={exp.variant} appearance="light" className="text-xs">
                {exp.label}
              </Badge>
            </div>
          );
        },
      },
      {
        id: 'debt',
        header: 'Còn thiếu',
        accessorFn: (m) => outstanding(state, m.id),
        cell: ({ row }) => {
          const debt = outstanding(state, row.original.id);
          if (!debt) return <span className="text-xs text-muted-foreground">Đã đủ</span>;
          return (
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-amber-600">{formatVnd(debt)}</div>
              <div className="text-xs text-muted-foreground">Hẹn: {formatDay(row.original.promise, 'chưa hẹn')}</div>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: '',
        cell: ({ row }) => <MemberActionsMenu member={row.original} state={state} />,
      },
    ];
  }, [state]);

  const table = useReactTable({
    data: rows,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  return (
    <div className="flex flex-col gap-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Thành viên" />
          <ToolbarDescription>
            Member hết hạn vẫn chiếm chỗ cho đến khi xác nhận đã gỡ khỏi Google Family.
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`size-4 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
          {canFamilyMutate && state && (
            <>
              <Button variant="outline" size="sm" onClick={() => setCustomerOpen(true)}>
                <UserPlus className="size-4 mr-1.5" />
                Thêm khách
              </Button>
              <Button size="sm" onClick={() => setAddOpen(true)}>
                <Plus className="size-4 mr-1.5" />
                Thêm gói
              </Button>
            </>
          )}
        </ToolbarActions>
      </Toolbar>

      <DataGrid table={table} recordCount={rows.length} isLoading={isLoading}>
        <Card className="border border-border shadow-xs">
          <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm email, tên khách, liên hệ..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>
              <Select value={status} onValueChange={(v) => setParam('filter', v, 'active')}>
                <SelectTrigger className="w-[170px] h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Đang hoạt động</SelectItem>
                  <SelectItem value="attention">Cần xử lí</SelectItem>
                  <SelectItem value="ended">Đã kết thúc</SelectItem>
                  <SelectItem value="all">Tất cả</SelectItem>
                </SelectContent>
              </Select>
              <Select value={familyFilter} onValueChange={(v) => setParam('family', v, 'all')}>
                <SelectTrigger className="w-[200px] h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Mọi family</SelectItem>
                  {state?.families.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name} · {f.service}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="text-xs text-muted-foreground font-medium">
              Tìm thấy: <strong className="text-foreground">{rows.length}</strong> member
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

      {state && (
        <>
          <AddMemberDialog
            open={addOpen}
            onOpenChange={setAddOpen}
            state={state}
            defaultFamilyId={familyFilter !== 'all' ? familyFilter : undefined}
          />
          <AddCustomerDialog open={customerOpen} onOpenChange={setCustomerOpen} />
        </>
      )}
    </div>
  );
}

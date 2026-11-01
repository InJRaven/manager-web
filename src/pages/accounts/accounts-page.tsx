import { useState, useMemo } from 'react';
import { useSessionsQuery, useTeamsQuery } from '@/queries/canva.queries';
import {
  useImportSessionCookieMutation,
  usePauseAllTeamsForSessionMutation,
} from '@/queries/canva.mutations';
import { usePermission } from '@/hooks/use-permission';
import { CanvaSession, POOLS, Pool, DEFAULT_POOL } from '@/schemas/canva.schemas';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import {
  RefreshCw,
  Search,
  Plus,
  Pause,
  Key,
  AlertTriangle,
} from 'lucide-react';
import { formatRelativeTime } from '@/lib/canva-utils';

export function AccountsPage() {
  const { isOwner, canImportCookie } = usePermission();
  const { data: sessions = [], isLoading, refetch } = useSessionsQuery();
  // Sessions carry no team count; derive it from the teams list by account_id.
  const { data: teams = [] } = useTeamsQuery();
  const teamsCountByAccount = useMemo(() => {
    const counts = new Map<number, number>();
    for (const t of teams) {
      if (t.account_id != null) {
        counts.set(t.account_id, (counts.get(t.account_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [teams]);

  const importMutation = useImportSessionCookieMutation();
  const pauseAllMutation = usePauseAllTeamsForSessionMutation();

  const [search, setSearch] = useState('');

  // Import Dialog state
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importLabel, setImportLabel] = useState('');
  const [importEmail, setImportEmail] = useState('');
  const [importPool, setImportPool] = useState<Pool>(DEFAULT_POOL);
  const [importCookieText, setImportCookieText] = useState('');

  // Pause all confirm state
  const [pauseSessionTarget, setPauseSessionTarget] = useState<CanvaSession | null>(null);

  const filteredSessions = useMemo(() => {
    const q = search.toLowerCase();
    return sessions.filter((s) => {
      const matchSearch =
        (s.label ?? '').toLowerCase().includes(q) ||
        (s.owner_email ?? '').toLowerCase().includes(q);
      return matchSearch;
    });
  }, [sessions, search]);

  const columns = useMemo<ColumnDef<CanvaSession>[]>(
    () => [
      {
        accessorKey: 'label',
        header: 'Nhãn tài khoản',
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <div className="font-semibold text-foreground flex items-center gap-1.5">
              <Key className="size-3.5 text-primary" />
              {row.original.label}
            </div>
            <div className="text-xs text-muted-foreground font-mono">
              ID #{row.original.id}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'owner_email',
        header: 'Email chủ sở hữu',
        cell: ({ row }) => (
          <span className="font-medium text-foreground">
            {row.original.owner_email ?? '-'}
          </span>
        ),
      },
      {
        accessorKey: 'health',
        header: 'Sức khoẻ',
        cell: ({ row }) => {
          const ok = row.original.health === 'ok';
          return (
            <Badge
              variant={ok ? 'success' : 'destructive'}
              appearance="light"
              className="text-xs"
              title={row.original.health_note ?? undefined}
            >
              {row.original.health}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'session_status',
        header: 'Trạng thái phiên',
        cell: ({ row }) => {
          const s = row.original.session_status;
          const isValid = s === 'active' || s === 'valid';
          return (
            <Badge variant={isValid ? 'success' : 'destructive'} className="capitalize text-xs">
              {isValid ? 'Hoạt động' : s}
            </Badge>
          );
        },
      },
      {
        id: 'teams_count',
        header: 'Số Team',
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">
            {teamsCountByAccount.get(row.original.id) ?? 0} team
          </span>
        ),
      },
      {
        accessorKey: 'updated_at',
        header: 'Cập nhật',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(row.original.updated_at)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: ({ row }) => {
          const session = row.original;
          if (!isOwner) return null;

          return (
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs text-amber-500 hover:text-amber-600 hover:bg-amber-50"
                onClick={() => setPauseSessionTarget(session)}
              >
                <Pause className="size-3.5 mr-1" />
                Dừng tất cả team
              </Button>
            </div>
          );
        },
      },
    ],
    [isOwner, teamsCountByAccount],
  );

  const table = useReactTable({
    data: filteredSessions,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    initialState: {
      pagination: { pageSize: 10 },
    },
  });

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!importCookieText.trim() || !importEmail.trim() || !importLabel.trim()) return;

    importMutation.mutate(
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
          <ToolbarPageTitle text="Tài Khoản Canva (Sessions)" />
          <ToolbarDescription>
            Quản trị phiên làm việc và danh sách các tài khoản Canva mẹ nắm giữ nhóm.
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`size-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>

          {canImportCookie && (
            <Button size="sm" onClick={() => setImportDialogOpen(true)}>
              <Plus className="size-4 mr-1.5" />
              Nhập Cookie mới
            </Button>
          )}
        </ToolbarActions>
      </Toolbar>

      {/* Metronic Card Container with DataGrid */}
      <DataGrid table={table} recordCount={filteredSessions.length} isLoading={isLoading}>
        <Card className="border border-border shadow-xs">
          <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Tìm theo nhãn hoặc email chủ sở hữu..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 text-xs"
              />
            </div>
            <div className="text-xs text-muted-foreground font-medium">
              Tổng số: <strong className="text-foreground">{filteredSessions.length}</strong> tài khoản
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

      {/* Import Cookie Modal */}
      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <form onSubmit={handleImportSubmit}>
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
                <Label htmlFor="cookieText">Nội dung Cookie thô</Label>
                <Textarea
                  id="cookieText"
                  placeholder="Dán toàn bộ Cookie chuỗi dài tại đây..."
                  rows={5}
                  value={importCookieText}
                  onChange={(e) => setImportCookieText(e.target.value)}
                  className="font-mono text-xs"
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
              <Button type="submit" disabled={importMutation.isPending}>
                {importMutation.isPending ? 'Đang lưu cookie...' : 'Lưu tài khoản'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pause All Teams Alert */}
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
              Toàn bộ các team Canva thuộc tài khoản này sẽ được chuyển về trạng thái tạm dừng nhận đơn mới.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Huỷ bỏ</AlertDialogCancel>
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
              Tạm dừng ngay
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

import { useState, useMemo } from 'react';
import { useEventsQuery } from '@/queries/canva.queries';
import { useCanvaEventStream } from '@/hooks/use-canva-event-stream';
import { CanvaEventItem } from '@/schemas/canva.schemas';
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
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { RefreshCw, Search, Eye } from 'lucide-react';
import { formatDateTime, formatRelativeTime } from '@/lib/canva-utils';

export function EventsPage() {
  // Listen to live events via SSE
  useCanvaEventStream();

  const { data: events = [], isLoading, refetch } = useEventsQuery({ limit: 100 });

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [viewingEvent, setViewingEvent] = useState<CanvaEventItem | null>(null);

  const filteredEvents = useMemo(() => {
    return events.filter((evt) => {
      const matchSearch =
        !search ||
        (evt.order_code && evt.order_code.toLowerCase().includes(search.toLowerCase())) ||
        evt.event_type.toLowerCase().includes(search.toLowerCase());

      const matchType = typeFilter === 'all' || evt.event_type === typeFilter;

      return matchSearch && matchType;
    });
  }, [events, search, typeFilter]);

  const columns = useMemo<ColumnDef<CanvaEventItem>[]>(
    () => [
      {
        accessorKey: 'id',
        header: 'ID',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            #{row.original.id}
          </span>
        ),
      },
      {
        accessorKey: 'event_type',
        header: 'Loại sự kiện',
        cell: ({ row }) => {
          const type = row.original.event_type;
          const isError = type.includes('fail') || type.includes('alert');
          const isSuccess = type.includes('joined') || type.includes('sent');
          const variant = isError ? 'destructive' : isSuccess ? 'success' : 'secondary';

          return (
            <Badge variant={variant} className="font-mono text-xs">
              {type}
            </Badge>
          );
        },
      },
      {
        accessorKey: 'order_code',
        header: 'Mã đơn',
        cell: ({ row }) => {
          const code = row.original.order_code;
          return code ? (
            <span className="font-mono font-semibold text-primary">{code}</span>
          ) : (
            <span className="text-xs text-muted-foreground italic">-</span>
          );
        },
      },
      {
        accessorKey: 'payload',
        header: 'Chi tiết thông điệp',
        cell: ({ row }) => {
          const payload = row.original.payload;
          const text =
            typeof payload === 'string' ? payload : JSON.stringify(payload);
          return (
            <div className="font-mono text-xs text-muted-foreground max-w-md truncate">
              {text}
            </div>
          );
        },
      },
      {
        accessorKey: 'created_at',
        header: 'Thời gian phát sinh',
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs">
            <div className="text-foreground">{formatDateTime(row.original.created_at)}</div>
            <div className="text-muted-foreground">{formatRelativeTime(row.original.created_at)}</div>
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2"
            onClick={() => setViewingEvent(row.original)}
          >
            <Eye className="size-3.5 mr-1" />
            Xem JSON
          </Button>
        ),
      },
    ],
    [],
  );

  const table = useReactTable({
    data: filteredEvents,
    columns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    initialState: {
      pagination: { pageSize: 15 },
    },
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Nhật Ký Sự Kiện Hệ Thống" />
          <ToolbarDescription>
            Bản sao sự kiện webhook và các cảnh báo vận hành phát sinh trong quá trình cấp ghế (SSE Realtime).
          </ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isLoading}>
            <RefreshCw className={`size-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
        </ToolbarActions>
      </Toolbar>

      {/* Card with DataGrid */}
      <DataGrid table={table} recordCount={filteredEvents.length} isLoading={isLoading}>
        <Card className="border border-border shadow-xs">
          <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <Input
                  placeholder="Tìm theo mã đơn hoặc loại sự kiện..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-[190px] h-9 text-xs">
                  <SelectValue placeholder="Loại sự kiện" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả sự kiện</SelectItem>
                  <SelectItem value="invite.joined">invite.joined</SelectItem>
                  <SelectItem value="invite.sent">invite.sent</SelectItem>
                  <SelectItem value="invite.failed">invite.failed (Lỗi)</SelectItem>
                  <SelectItem value="invite.expired">invite.expired</SelectItem>
                  <SelectItem value="invite.vanished">invite.vanished</SelectItem>
                  <SelectItem value="membership.closed">membership.closed</SelectItem>
                  <SelectItem value="admin.alert">admin.alert (Cảnh báo)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="text-xs text-muted-foreground font-medium">
              Đang hiển thị: <strong className="text-foreground">{filteredEvents.length}</strong> sự kiện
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

      {/* View Event Payload Modal */}
      <Dialog
        open={Boolean(viewingEvent)}
        onOpenChange={(open) => !open && setViewingEvent(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-mono text-base flex items-center gap-2">
              <span>Sự kiện #{viewingEvent?.id}</span>
              <Badge variant="outline">{viewingEvent?.event_type}</Badge>
            </DialogTitle>
            <DialogDescription>
              Mã đơn: <span className="font-mono font-medium">{viewingEvent?.order_code || 'Không có'}</span> •{' '}
              {formatDateTime(viewingEvent?.created_at)}
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <pre className="rounded bg-muted p-4 text-xs font-mono overflow-x-auto max-h-96 whitespace-pre-wrap">
              {viewingEvent
                ? typeof viewingEvent.payload === 'string'
                  ? viewingEvent.payload
                  : JSON.stringify(viewingEvent.payload, null, 2)
                : ''}
            </pre>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

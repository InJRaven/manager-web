import { useMemo, useState } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Coins,
  DollarSign,
  Filter,
  History,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { Link } from 'react-router';
import { useApiQuery } from '@/hooks/use-api-query';
import { useAuth } from '@/auth/context/auth-context';
import { useMinDelay } from '@/hooks/use-min-delay';
import { SalaryUser } from '../../common/types';
import {
  formatSalaryDate,
  formatVndCurrency,
  getTodayIsoDate,
} from '../../common/formatters';
import { AsOfToolbar } from '../../common/components/as-of-toolbar';
import { ConfigTableSkeleton } from '../../common/components/config-table-skeleton';
import {
  HistoryItem,
  SalaryHistoryDialog,
} from '../../common/components/salary-history-dialog';
import { ShiftRateCurrentRow, ShiftRateItem } from '../types';
import { ShiftRateFormDialog } from './shift-rate-form-dialog';
import { ShiftRateDeleteDialog } from './shift-rate-delete-dialog';

export function ShiftRateTable() {
  const { can, isAdmin, hasRole } = useAuth();
  const canManage = can('shift_rates:manage') || hasRole('admin') || isAdmin;

  // Filters state
  const [asOf, setAsOf] = useState<string>(getTodayIsoDate());
  const [includeInactive, setIncludeInactive] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [onlyMissingRates, setOnlyMissingRates] = useState<boolean>(false);

  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingItem, setEditingItem] = useState<ShiftRateItem | null>(null);
  const [targetUser, setTargetUser] = useState<SalaryUser | null>(null);
  const [targetDayType, setTargetDayType] = useState<'weekday' | 'sunday' | undefined>(undefined);
  const [formInitialDate, setFormInitialDate] = useState<string | undefined>(undefined);

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<ShiftRateItem | null>(null);
  const [deletingUser, setDeletingUser] = useState<SalaryUser | null>(null);
  const [deletingUserHistory, setDeletingUserHistory] = useState<ShiftRateItem[]>([]);

  // History modal state
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyUser, setHistoryUser] = useState<SalaryUser | null>(null);

  // Fetch current shift rates
  const {
    data: rawData = [],
    isLoading: isQueryLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useApiQuery<ShiftRateCurrentRow[]>(
    ['shift-rates', 'current', asOf, includeInactive],
    '/salaries/config/shift-rates/current',
    {
      params: {
        asOf: asOf || undefined,
        includeInactive: includeInactive ? 'true' : 'false',
      },
      staleTime: 15 * 1000,
    },
  );

  const isLoading = isQueryLoading;

  const dataList: ShiftRateCurrentRow[] = useMemo(() => {
    if (Array.isArray(rawData)) return rawData;
    return (rawData as any)?.items || (rawData as any)?.data || [];
  }, [rawData]);

  // Filter and search
  const filteredData = useMemo(() => {
    let result = [...dataList];

    if (onlyMissingRates) {
      result = result.filter(
        (row) => row.weekday === null || row.sunday === null,
      );
    }

    if (searchTerm.trim()) {
      const lower = searchTerm.toLowerCase().trim();
      result = result.filter(
        (row) =>
          row.user.fullName.toLowerCase().includes(lower) ||
          row.user.username.toLowerCase().includes(lower) ||
          (row.user.employeeCode &&
            row.user.employeeCode.toLowerCase().includes(lower)),
      );
    }

    return result;
  }, [dataList, onlyMissingRates, searchTerm]);

  // States logic
  const chuaKhoiTao = useMemo(() => {
    if (dataList.length === 0) return false;
    return dataList.every((r) => r.weekday === null && r.sunday === null);
  }, [dataList]);

  // Count missing rates
  const missingCount = useMemo(() => {
    return dataList.filter((r) => r.weekday === null || r.sunday === null).length;
  }, [dataList]);

  const thieuSot = !chuaKhoiTao && missingCount > 0;

  // Open Create Modal
  const handleOpenCreate = (user?: SalaryUser, dayType?: 'weekday' | 'sunday') => {
    setFormMode('create');
    setTargetUser(user || null);
    setTargetDayType(dayType);
    setEditingItem(null);
    setFormInitialDate(undefined);
    setFormModalOpen(true);
  };

  // Open Edit Modal ("Sửa lỗi nhập")
  const handleOpenEdit = (item: ShiftRateItem, user: SalaryUser) => {
    setFormMode('edit');
    setEditingItem(item);
    setTargetUser(user);
    setTargetDayType(item.dayType);
    setFormModalOpen(true);
  };

  // Open Delete Modal
  const handleOpenDelete = (item: ShiftRateItem, user: SalaryUser, allHistory?: ShiftRateItem[]) => {
    setDeletingItem(item);
    setDeletingUser(user);
    setDeletingUserHistory(allHistory || []);
    setDeleteModalOpen(true);
  };

  // Open History Modal
  const handleOpenHistory = (user: SalaryUser) => {
    setHistoryUser(user);
    setHistoryModalOpen(true);
  };

  // 1. Loading state
  if (isLoading) {
    return (
      <div className="space-y-4">
        <AsOfToolbar
          asOf={asOf}
          onAsOfChange={setAsOf}
          includeInactive={includeInactive}
          onIncludeInactiveChange={setIncludeInactive}
          search={searchTerm}
          onSearchChange={setSearchTerm}
          isRefreshing={isFetching}
          onRefresh={() => void refetch()}
          onAddNew={() => handleOpenCreate()}
          canManage={canManage}
          addNewButtonText="Thêm mức mới từ ngày..."
        />
        <Card className="border border-border">
          <CardContent className="p-0">
            <ConfigTableSkeleton columnsCount={5} rowsCount={8} onlyTable />
          </CardContent>
        </Card>
      </div>
    );
  }

  // 1.5. Error state
  if (isError) {
    return (
      <div className="space-y-4">
        <AsOfToolbar
          asOf={asOf}
          onAsOfChange={setAsOf}
          includeInactive={includeInactive}
          onIncludeInactiveChange={setIncludeInactive}
          search={searchTerm}
          onSearchChange={setSearchTerm}
          isRefreshing={isFetching}
          onRefresh={() => void refetch()}
          onAddNew={() => handleOpenCreate()}
          canManage={canManage}
          addNewButtonText="Thêm mức mới từ ngày..."
        />
        <Card className="border border-destructive/20 bg-destructive/5">
          <CardContent className="p-12 text-center flex flex-col items-center justify-center gap-3">
            <div className="size-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
              <AlertCircle className="size-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Không thể tải dữ liệu đơn giá ca
              </h3>
              <p className="text-xs text-muted-foreground max-w-md">
                {(error as any)?.response?.data?.message ||
                  (error as any)?.message ||
                  'Đã xảy ra lỗi khi kết nối tới máy chủ. Vui lòng thử lại.'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              className="text-xs gap-1.5 mt-2"
            >
              <RefreshCw className="size-3.5" />
              <span>Thử lại</span>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 2. State 2: Không có nhân viên nào trong hệ thống
  if (dataList.length === 0) {
    return (
      <div className="space-y-4">
        <AsOfToolbar
          asOf={asOf}
          onAsOfChange={setAsOf}
          includeInactive={includeInactive}
          onIncludeInactiveChange={setIncludeInactive}
          search={searchTerm}
          onSearchChange={setSearchTerm}
          isRefreshing={isFetching}
          onRefresh={() => void refetch()}
          onAddNew={() => handleOpenCreate()}
          canManage={canManage}
          addNewButtonText="Thêm mức mới từ ngày..."
        />
        <Card className="border border-border">
          <CardContent className="p-12 text-center flex flex-col items-center justify-center gap-3">
            <Users className="size-10 text-muted-foreground/40" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Chưa có nhân viên nào trong hệ thống
              </h3>
              <p className="text-xs text-muted-foreground max-w-sm">
                Bạn cần thêm nhân sự vào hệ thống trước khi có thể cấu hình đơn giá ca.
              </p>
            </div>
            <Button asChild size="sm" className="text-xs gap-1.5 mt-2">
              <Link to="/users">
                <UserPlus className="size-3.5" />
                <span>Quản lý nhân sự</span>
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 3. Main render
  return (
    <div className="space-y-4">
      {/* 1. Toolbar */}
      <AsOfToolbar
        asOf={asOf}
        onAsOfChange={setAsOf}
        includeInactive={includeInactive}
        onIncludeInactiveChange={setIncludeInactive}
        search={searchTerm}
        onSearchChange={setSearchTerm}
        isRefreshing={isFetching}
        onRefresh={() => void refetch()}
        onAddNew={() => handleOpenCreate()}
        canManage={canManage}
        addNewButtonText="Thêm mức mới từ ngày..."
      />

      {/* TH1: Chưa khởi tạo cho ai -> Hướng dẫn trung tính */}
      {chuaKhoiTao && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-xs text-foreground space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2 font-semibold text-primary">
              <Coins className="size-4" />
              <span>Chưa ai được đặt đơn giá ca — Bắt đầu cấu hình từ đây</span>
            </div>
            {canManage && (
              <Button
                size="sm"
                onClick={() => handleOpenCreate()}
                className="h-7 text-xs gap-1 font-medium"
              >
                <Plus className="size-3.5" />
                <span>Thêm mức mới từ ngày…</span>
              </Button>
            )}
          </div>
          <p className="text-muted-foreground leading-relaxed">
            Mọi ca đã chấm công sẽ được tính <strong>0 đồng</strong> cho tới khi có đơn giá. Mỗi người cần <strong>hai</strong> mức: <em>ngày thường</em> và <em>chủ nhật</em>.
          </p>
          <p className="text-[11px] text-amber-600 dark:text-amber-400 font-medium pt-1 border-t border-border/60">
            ⚠ <strong>Lưu ý quan trọng:</strong> Ngày hiệu lực nên đặt từ <strong>đầu kỳ lương đầu tiên</strong> bạn định chốt, không phải hôm nay.
          </p>
        </div>
      )}

      {/* TH2: Thiếu sót (Đã có người đặt, nhưng một số người chưa đủ 2 loại ngày) -> Cảnh báo thật */}
      {thieuSot && (
        <div className="p-3.5 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive flex items-center justify-between gap-3 flex-wrap shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-full bg-destructive/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="size-4.5 text-destructive" />
            </div>
            <div>
              <p className="text-xs font-semibold text-destructive">
                Cảnh báo: Có {missingCount} nhân sự chưa đặt đủ đơn giá ca (ngày thường hoặc chủ nhật)!
              </p>
              <p className="text-[11px] text-destructive/80 mt-0.5">
                Các ca làm việc thuộc loại ngày chưa đặt sẽ bị tính <strong>0 ₫</strong> khi chốt bảng lương!
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant={onlyMissingRates ? 'destructive' : 'outline'}
            size="sm"
            onClick={() => setOnlyMissingRates((prev) => !prev)}
            className={`text-xs h-7 gap-1.5 ${
              onlyMissingRates
                ? 'bg-destructive hover:bg-destructive/90 text-destructive-foreground'
                : 'border-destructive/30 text-destructive hover:bg-destructive/10'
            }`}
          >
            <Filter className="size-3" />
            <span>{onlyMissingRates ? 'Hiển thị tất cả' : `Lọc ${missingCount} người thiếu đơn giá`}</span>
          </Button>
        </div>
      )}

      {/* 3. Main Data Table */}
      <Card className="border border-border shadow-2xs">
        <CardHeader className="p-4 border-b border-border">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Coins className="size-4 text-primary" />
                <span>Bảng đơn giá ca đang áp dụng</span>
                <Badge variant="secondary" className="text-[11px] font-mono px-2 py-0">
                  {filteredData.length} nhân sự
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                Đơn giá được tính cho từng <strong>CA</strong> làm việc (không phải ngày công). Cột Ngày thường và Chủ nhật hiển thị song song để dễ đối chiếu.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredData.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground flex flex-col items-center justify-center gap-2">
              <Users className="size-8 text-muted-foreground/50" />
              <p className="text-sm font-medium text-foreground">Không tìm thấy nhân sự phù hợp</p>
              <p className="text-xs max-w-sm text-muted-foreground">
                {searchTerm.trim()
                  ? `Không có nhân sự nào khớp với từ khóa "${searchTerm}".`
                  : onlyMissingRates
                    ? 'Tất cả nhân sự trong hệ thống đều đã được cấu hình đủ đơn giá ca.'
                    : 'Không có dữ liệu nhân sự phù hợp bộ lọc hiện tại.'}
              </p>
              {(searchTerm.trim() || onlyMissingRates) && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearchTerm('');
                    setOnlyMissingRates(false);
                  }}
                  className="text-xs mt-2"
                >
                  Xóa bộ lọc
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/40 font-medium text-muted-foreground">
                    <th className="py-2.5 px-4 w-60">Nhân viên</th>
                    <th className="py-2.5 px-4 w-44">
                      <div className="flex items-center gap-1.5">
                        <Coins className="size-3.5 text-primary" />
                        <span>Đơn giá Ngày thường</span>
                      </div>
                    </th>
                    <th className="py-2.5 px-4 w-44">
                      <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                        <Sun className="size-3.5" />
                        <span>Đơn giá Chủ nhật</span>
                      </div>
                    </th>
                    <th className="py-2.5 px-4 w-48">Từ ngày hiệu lực</th>
                    <th className="py-2.5 px-4 w-28 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredData.map((row) => {
                    const weekday = row.weekday;
                    const sunday = row.sunday;
                    const isUserInactive = (row.user as any)?.status === 'inactive';

                    return (
                      <tr
                        key={row.user.id}
                        className="hover:bg-muted/30 transition-colors group cursor-pointer"
                        onClick={() => handleOpenHistory(row.user)}
                      >
                        {/* 1. Employee */}
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="size-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                              {row.user.fullName.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-foreground truncate">
                                  {row.user.fullName}
                                </span>
                                {isUserInactive && (
                                  <Badge
                                    variant="outline"
                                    className="text-[9px] px-1 py-0 border-muted-foreground/30 text-muted-foreground"
                                  >
                                    Đã khóa
                                  </Badge>
                                )}
                              </div>
                              <span className="text-[11px] text-muted-foreground font-mono">
                                {row.user.username}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* 2. Weekday Rate */}
                        <td className="py-3 px-4">
                          {weekday ? (
                            <div className="flex flex-col">
                              <span className="font-mono font-bold text-foreground text-xs">
                                {formatVndCurrency(weekday.ratePerCa)}/ca
                              </span>
                              {weekday.note && (
                                <span className="text-[10px] text-muted-foreground truncate max-w-[150px]" title={weekday.note}>
                                  {weekday.note}
                                </span>
                              )}
                            </div>
                          ) : (
                            <Badge
                              variant="destructive"
                              className="text-[10px] font-semibold bg-destructive/15 text-destructive border-destructive/30"
                            >
                              ⚠ Chưa đặt
                            </Badge>
                          )}
                        </td>

                        {/* 3. Sunday Rate */}
                        <td className="py-3 px-4">
                          {sunday ? (
                            <div className="flex flex-col">
                              <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-xs">
                                {formatVndCurrency(sunday.ratePerCa)}/ca
                              </span>
                              {sunday.note && (
                                <span className="text-[10px] text-muted-foreground truncate max-w-[150px]" title={sunday.note}>
                                  {sunday.note}
                                </span>
                              )}
                            </div>
                          ) : (
                            <Badge
                              variant="destructive"
                              className="text-[10px] font-semibold bg-destructive/15 text-destructive border-destructive/30"
                            >
                              ⚠ Chưa đặt
                            </Badge>
                          )}
                        </td>

                        {/* 4. Effective Date */}
                        <td className="py-3 px-4 text-muted-foreground">
                          {weekday && sunday && weekday.effectiveDate === sunday.effectiveDate ? (
                            <span className="font-mono text-xs text-foreground font-medium flex items-center gap-1">
                              <Calendar className="size-3 text-muted-foreground" />
                              {formatSalaryDate(weekday.effectiveDate)}
                            </span>
                          ) : (
                            <div className="space-y-0.5 text-[11px] font-mono">
                              {weekday && (
                                <div className="text-muted-foreground">
                                  Thường: <span className="text-foreground font-medium">{formatSalaryDate(weekday.effectiveDate)}</span>
                                </div>
                              )}
                              {sunday && (
                                <div className="text-muted-foreground">
                                  CN: <span className="text-amber-600 dark:text-amber-400 font-medium">{formatSalaryDate(sunday.effectiveDate)}</span>
                                </div>
                              )}
                              {!weekday && !sunday && '—'}
                            </div>
                          )}
                        </td>

                        {/* 5. Actions */}
                        <td
                          className="py-3 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-7 text-muted-foreground hover:text-foreground"
                              >
                                <MoreHorizontal className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48 text-xs">
                              <DropdownMenuItem
                                onClick={() => handleOpenHistory(row.user)}
                                className="gap-2 cursor-pointer"
                              >
                                <History className="size-3.5 text-primary" />
                                <span>Xem lịch sử áp dụng</span>
                              </DropdownMenuItem>

                              {canManage && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => handleOpenCreate(row.user)}
                                    className="gap-2 cursor-pointer font-medium"
                                  >
                                    <Plus className="size-3.5 text-primary" />
                                    <span>Thêm mức mới từ ngày...</span>
                                  </DropdownMenuItem>

                                  {weekday && (
                                    <DropdownMenuItem
                                      onClick={() => handleOpenEdit(weekday, row.user)}
                                      className="gap-2 cursor-pointer"
                                    >
                                      <Pencil className="size-3.5 text-amber-500" />
                                      <span>Sửa lỗi nhập (Ngày thường)</span>
                                    </DropdownMenuItem>
                                  )}

                                  {sunday && (
                                    <DropdownMenuItem
                                      onClick={() => handleOpenEdit(sunday, row.user)}
                                      className="gap-2 cursor-pointer"
                                    >
                                      <Pencil className="size-3.5 text-amber-500" />
                                      <span>Sửa lỗi nhập (Chủ nhật)</span>
                                    </DropdownMenuItem>
                                  )}
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal: Form (Create / Edit) */}
      <ShiftRateFormDialog
        open={formModalOpen}
        onOpenChange={setFormModalOpen}
        mode={formMode}
        editingItem={editingItem}
        targetUser={targetUser}
        defaultDayType={targetDayType}
        initialEffectiveDate={formInitialDate}
        onSuccess={() => void refetch()}
      />

      {/* Modal: Delete */}
      <ShiftRateDeleteDialog
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        item={deletingItem}
        user={deletingUser}
        allHistoryForType={deletingUserHistory}
        onSuccess={() => void refetch()}
        onOpenAddModalWithDate={(suggestedDate) => {
          setFormMode('create');
          setTargetUser(deletingUser);
          setTargetDayType(deletingItem?.dayType);
          setEditingItem(null);
          setFormInitialDate(suggestedDate);
          setFormModalOpen(true);
        }}
      />

      {/* Modal: History */}
      <SalaryHistoryDialog
        open={historyModalOpen}
        onOpenChange={setHistoryModalOpen}
        user={historyUser}
        title="Lịch sử đơn giá ca"
        endpoint="/salaries/config/shift-rates"
        canManage={canManage}
        onAddNewRate={(u) => handleOpenCreate(u)}
        onEditItem={(item, u) =>
          handleOpenEdit(
            {
              id: item.id,
              ratePerCa: item.ratePerCa || '0',
              dayType: (item.dayType as any) || 'weekday',
              effectiveDate: item.effectiveDate,
              note: item.note,
              createdAt: item.createdAt,
              user: u,
            },
            u,
          )
        }
        onDeleteItem={(item, u, allHistory) => {
          const shiftItem: ShiftRateItem = {
            id: item.id,
            ratePerCa: item.ratePerCa || '0',
            dayType: (item.dayType as any) || 'weekday',
            effectiveDate: item.effectiveDate,
            note: item.note,
            createdAt: item.createdAt,
            user: u,
          };
          const typedHistory: ShiftRateItem[] = allHistory.map((h) => ({
            id: h.id,
            ratePerCa: h.ratePerCa || '0',
            dayType: (h.dayType as any) || 'weekday',
            effectiveDate: h.effectiveDate,
            note: h.note,
            createdAt: h.createdAt,
            user: u,
          }));
          handleOpenDelete(shiftItem, u, typedHistory);
        }}
        renderValueBadge={(item: HistoryItem) => {
          const isSunday = item.dayType === 'sunday';
          return (
            <div className="flex items-center gap-1.5">
              <Badge
                variant="outline"
                className={`text-[10px] font-semibold ${
                  isSunday
                    ? 'border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/10'
                    : 'border-blue-500/40 text-blue-600 dark:text-blue-400 bg-blue-500/10'
                }`}
              >
                {isSunday ? 'Chủ nhật' : 'Ngày thường'}
              </Badge>
              <span className="font-mono font-bold text-xs text-foreground">
                {formatVndCurrency(item.ratePerCa)}/ca
              </span>
            </div>
          );
        }}
      />
    </div>
  );
}

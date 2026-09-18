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
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Filter,
  History,
  MinusCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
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
import { AllowanceCurrentRow, AllowanceItem } from '../types';
import { AllowanceFormDialog } from './allowance-form-dialog';
import { AllowanceDeleteDialog } from './allowance-delete-dialog';

export function AllowanceTable() {
  const { can, isAdmin, hasRole } = useAuth();
  const canManage = can('allowances:manage') || hasRole('admin') || isAdmin;

  // Filters state
  const [asOf, setAsOf] = useState<string>(getTodayIsoDate());
  const [includeInactive, setIncludeInactive] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showAllUsers, setShowAllUsers] = useState<boolean>(false); // Default: only show users who have allowances

  // Modals state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'stop' | 'edit'>('create');
  const [editingItem, setEditingItem] = useState<AllowanceItem | null>(null);
  const [targetUser, setTargetUser] = useState<SalaryUser | null>(null);
  const [formInitialDate, setFormInitialDate] = useState<string | undefined>(undefined);

  // Delete modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deletingItem, setDeletingItem] = useState<AllowanceItem | null>(null);
  const [deletingUser, setDeletingUser] = useState<SalaryUser | null>(null);
  const [deletingUserHistory, setDeletingUserHistory] = useState<AllowanceItem[]>([]);

  // History modal state
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyUser, setHistoryUser] = useState<SalaryUser | null>(null);

  // Fetch current allowances
  const {
    data: rawData = [],
    isLoading: isQueryLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useApiQuery<AllowanceCurrentRow[]>(
    ['allowances', 'current', asOf, includeInactive],
    '/salaries/config/allowances/current',
    {
      params: {
        asOf: asOf || undefined,
        includeInactive: includeInactive ? 'true' : 'false',
      },
      staleTime: 15 * 1000,
    },
  );

  const isLoading = isQueryLoading;

  const dataList: AllowanceCurrentRow[] = useMemo(() => {
    if (Array.isArray(rawData)) return rawData;
    return (rawData as any)?.items || (rawData as any)?.data || [];
  }, [rawData]);

  // Filter and search
  const filteredData = useMemo(() => {
    let result = [...dataList];

    // Filter by has allowance (default is only showing people with allowance amount > 0)
    if (!showAllUsers) {
      result = result.filter(
        (row) => row.current !== null && Number(row.current.amount) > 0,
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
  }, [dataList, showAllUsers, searchTerm]);

  // Total active allowances count
  const activeAllowanceCount = useMemo(() => {
    return dataList.filter(
      (r) => r.current !== null && Number(r.current.amount) > 0,
    ).length;
  }, [dataList]);

  // Open Create Modal
  const handleOpenCreate = (user?: SalaryUser) => {
    setFormMode('create');
    setTargetUser(user || null);
    setEditingItem(null);
    setFormInitialDate(undefined);
    setFormModalOpen(true);
  };

  // Open Stop Allowance Modal ("Ngừng phụ cấp từ ngày...")
  const handleOpenStop = (user: SalaryUser) => {
    setFormMode('stop');
    setTargetUser(user);
    setEditingItem(null);
    setFormInitialDate(undefined);
    setFormModalOpen(true);
  };

  // Open Edit Modal ("Sửa lỗi nhập")
  const handleOpenEdit = (item: AllowanceItem, user: SalaryUser) => {
    setFormMode('edit');
    setEditingItem(item);
    setTargetUser(user);
    setFormModalOpen(true);
  };

  // Open Delete Modal
  const handleOpenDelete = (item: AllowanceItem, user: SalaryUser, allHistory?: AllowanceItem[]) => {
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
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          isFetching={isFetching}
          onRefresh={() => void refetch()}
          onAddNew={canManage ? () => handleOpenCreate() : undefined}
          addNewLabel="Thêm mức mới từ ngày..."
          searchPlaceholder="Tìm theo tên hoặc mã nhân viên..."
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
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          isFetching={isFetching}
          onRefresh={() => void refetch()}
          onAddNew={canManage ? () => handleOpenCreate() : undefined}
          addNewLabel="Thêm mức mới từ ngày..."
          searchPlaceholder="Tìm theo tên hoặc mã nhân viên..."
        />
        <Card className="border border-destructive/20 bg-destructive/5">
          <CardContent className="p-12 text-center flex flex-col items-center justify-center gap-3">
            <div className="size-12 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
              <AlertCircle className="size-6" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Không thể tải dữ liệu phụ cấp trách nhiệm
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
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          isFetching={isFetching}
          onRefresh={() => void refetch()}
          onAddNew={canManage ? () => handleOpenCreate() : undefined}
          addNewLabel="Thêm mức mới từ ngày..."
          searchPlaceholder="Tìm theo tên hoặc mã nhân viên..."
        />
        <Card className="border border-border">
          <CardContent className="p-12 text-center flex flex-col items-center justify-center gap-3">
            <Users className="size-10 text-muted-foreground/40" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Chưa có nhân viên nào trong hệ thống
              </h3>
              <p className="text-xs text-muted-foreground max-w-sm">
                Hệ thống chưa có dữ liệu nhân sự để cấu hình phụ cấp trách nhiệm.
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
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        isFetching={isFetching}
        onRefresh={() => void refetch()}
        onAddNew={canManage ? () => handleOpenCreate() : undefined}
        addNewLabel="Thêm mức mới từ ngày..."
        searchPlaceholder="Tìm theo tên hoặc mã nhân viên..."
      />

      {/* 2. Educational & Rule Banner */}
      <div className="p-3.5 rounded-lg border border-primary/20 bg-primary/5 text-foreground flex items-center justify-between gap-3 flex-wrap shadow-2xs">
        <div className="flex items-start gap-2.5 max-w-3xl">
          <Award className="size-4.5 text-primary shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-foreground">
              Mức phụ cấp trách nhiệm — được hưởng nếu số lần vi phạm trong kỳ không vượt mức cho phép.
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Mức tiền hiển thị dưới đây là định mức tối đa. Module tính lương sẽ tự động đối chiếu số lần vi phạm thực tế trong tháng với chỉ tiêu{' '}
              <code className="text-primary font-mono text-[11px]">maxErrorsForAllowance</code> đã cấu hình tại{' '}
              <Link
                to="/attendance/periods"
                className="text-primary underline font-medium hover:text-primary/80 inline-flex items-center gap-0.5"
              >
                Kỳ chấm công
                <ExternalLink className="size-3 ml-0.5" />
              </Link>{' '}
              để quyết định việc chi trả hoặc cắt phụ cấp.
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant={showAllUsers ? 'primary' : 'outline'}
          size="sm"
          onClick={() => setShowAllUsers((prev) => !prev)}
          className="text-xs h-8 gap-1.5 shrink-0"
        >
          <Filter className="size-3.5" />
          <span>{showAllUsers ? 'Chỉ hiện người có phụ cấp' : `Hiện tất cả (${dataList.length} nhân sự)`}</span>
        </Button>
      </div>

      {/* 3. Main Data Table */}
      <Card className="border border-border shadow-2xs">
        <CardHeader className="p-4 border-b border-border">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Award className="size-4 text-primary" />
                <span>Bảng phụ cấp trách nhiệm đang áp dụng</span>
                <Badge variant="secondary" className="text-[11px] font-mono px-2 py-0">
                  {filteredData.length < rawData.length
                    ? `${filteredData.length} / ${rawData.length}`
                    : `${filteredData.length}`}{' '}
                  nhân sự ({activeAllowanceCount} đang hưởng)
                </Badge>
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground mt-0.5">
                {showAllUsers
                  ? 'Hiển thị danh sách toàn bộ nhân sự công ty. Ký hiệu "—" nghĩa là không có phụ cấp (trạng thái bình thường).'
                  : `Đang lọc danh sách ${activeAllowanceCount} nhân sự đang được phân bổ phụ cấp trách nhiệm.`}
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredData.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground flex flex-col items-center justify-center gap-3">
              <Award className="size-10 text-muted-foreground/40" />
              <div className="space-y-1">
                <p className="text-base font-semibold text-foreground">
                  Chưa ai được phân bổ phụ cấp trách nhiệm
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                  {searchTerm.trim()
                    ? `Không tìm thấy nhân sự nào khớp với từ khóa "${searchTerm}".`
                    : 'Phụ cấp chỉ đặt cho một số vị trí. Nếu công ty chưa có khoản này thì không cần làm gì.'}
                </p>
              </div>

              <div className="flex items-center gap-2 pt-2 flex-wrap justify-center">
                {canManage && (
                  <Button
                    size="sm"
                    onClick={() => handleOpenCreate()}
                    className="text-xs gap-1.5 font-medium"
                  >
                    <Plus className="size-3.5" />
                    <span>Thêm mức mới từ ngày…</span>
                  </Button>
                )}
                {!showAllUsers && !searchTerm.trim() && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowAllUsers(true)}
                    className="text-xs gap-1.5"
                  >
                    <Filter className="size-3.5" />
                    <span>Hiện tất cả ({rawData.length} nhân sự)</span>
                  </Button>
                )}
                {searchTerm.trim() && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSearchTerm('')}
                    className="text-xs"
                  >
                    Xóa tìm kiếm
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-border bg-muted/40 font-medium text-muted-foreground">
                    <th className="py-2.5 px-4 w-60">Nhân viên</th>
                    <th className="py-2.5 px-4 w-44">Mức phụ cấp</th>
                    <th className="py-2.5 px-4 w-40">Từ ngày hiệu lực</th>
                    <th className="py-2.5 px-4">Ghi chú</th>
                    <th className="py-2.5 px-4 w-36">Người đặt</th>
                    <th className="py-2.5 px-4 w-28 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredData.map((row) => {
                    const current = row.current;
                    const isUserInactive = (row.user as any)?.status === 'inactive';
                    const hasAllowance = current !== null && Number(current.amount) > 0;
                    const isZeroAllowance = current !== null && Number(current.amount) === 0;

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

                        {/* 2. Amount */}
                        <td className="py-3 px-4">
                          {hasAllowance ? (
                            <span className="font-mono font-bold text-foreground text-xs">
                              {formatVndCurrency(current.amount)}
                            </span>
                          ) : isZeroAllowance ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-muted-foreground border-border bg-muted/30"
                            >
                              0 ₫ (Đã ngừng)
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground font-mono font-normal">
                              —
                            </span>
                          )}
                        </td>

                        {/* 3. Effective Date */}
                        <td className="py-3 px-4 text-muted-foreground">
                          {current ? (
                            <span className="font-mono text-xs text-foreground font-medium flex items-center gap-1">
                              <Calendar className="size-3 text-muted-foreground" />
                              {formatSalaryDate(current.effectiveDate)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>

                        {/* 4. Note */}
                        <td className="py-3 px-4 text-muted-foreground">
                          {current?.note ? (
                            <span className="truncate block max-w-xs text-[11px]" title={current.note}>
                              {current.note}
                            </span>
                          ) : (
                            <span className="text-muted-foreground/50">—</span>
                          )}
                        </td>

                        {/* 5. Created By */}
                        <td className="py-3 px-4 text-muted-foreground">
                          {current?.createdBy?.fullName ? (
                            <span className="truncate block max-w-[130px] text-[11px]">
                              {current.createdBy.fullName}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>

                        {/* 6. Actions */}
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
                            <DropdownMenuContent align="end" className="w-52 text-xs">
                              <DropdownMenuItem
                                onClick={() => handleOpenHistory(row.user)}
                                className="gap-2 cursor-pointer"
                              >
                                <History className="size-3.5 text-primary" />
                                <span>Xem lịch sử phụ cấp</span>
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

                                  {hasAllowance && (
                                    <DropdownMenuItem
                                      onClick={() => handleOpenStop(row.user)}
                                      className="gap-2 cursor-pointer text-destructive focus:text-destructive"
                                    >
                                      <MinusCircle className="size-3.5" />
                                      <span>Ngừng phụ cấp từ ngày...</span>
                                    </DropdownMenuItem>
                                  )}

                                  {current && (
                                    <DropdownMenuItem
                                      onClick={() => handleOpenEdit(current, row.user)}
                                      className="gap-2 cursor-pointer"
                                    >
                                      <Pencil className="size-3.5 text-amber-500" />
                                      <span>Sửa lỗi nhập</span>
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

      {/* Modal: Form (Create / Stop / Edit) */}
      <AllowanceFormDialog
        open={formModalOpen}
        onOpenChange={setFormModalOpen}
        mode={formMode}
        editingItem={editingItem}
        targetUser={targetUser}
        initialEffectiveDate={formInitialDate}
        onSuccess={() => void refetch()}
      />

      {/* Modal: Delete */}
      <AllowanceDeleteDialog
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
        item={deletingItem}
        user={deletingUser}
        allHistory={deletingUserHistory}
        onSuccess={() => void refetch()}
        onOpenAddModalWithDate={(suggestedDate) => {
          setFormMode('create');
          setTargetUser(deletingUser);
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
        title="Lịch sử phụ cấp trách nhiệm"
        endpoint="/salaries/config/allowances"
        canManage={canManage}
        onAddNewRate={(u) => handleOpenCreate(u)}
        onEditItem={(item, u) =>
          handleOpenEdit(
            {
              id: item.id,
              amount: item.amount || '0',
              effectiveDate: item.effectiveDate,
              note: item.note,
              createdAt: item.createdAt,
              user: u,
            },
            u,
          )
        }
        onDeleteItem={(item, u, allHistory) => {
          const allowanceItem: AllowanceItem = {
            id: item.id,
            amount: item.amount || '0',
            effectiveDate: item.effectiveDate,
            note: item.note,
            createdAt: item.createdAt,
            user: u,
          };
          const typedHistory: AllowanceItem[] = allHistory.map((h) => ({
            id: h.id,
            amount: h.amount || '0',
            effectiveDate: h.effectiveDate,
            note: h.note,
            createdAt: h.createdAt,
            user: u,
          }));
          handleOpenDelete(allowanceItem, u, typedHistory);
        }}
        renderValueBadge={(item: HistoryItem) => {
          const isZero = Number(item.amount) === 0;
          return isZero ? (
            <Badge variant="outline" className="text-[10px] text-muted-foreground bg-muted/40">
              0 ₫ (Ngừng phụ cấp)
            </Badge>
          ) : (
            <span className="font-mono font-bold text-xs text-foreground">
              {formatVndCurrency(item.amount)}
            </span>
          );
        }}
      />
    </div>
  );
}

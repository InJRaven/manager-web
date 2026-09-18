import { useMemo, useState } from 'react';
import {
  Card,
  CardFooter,
  CardTable,
} from '@/components/ui/card';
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
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  Edit,
  Info,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '@/auth/context/auth-context';
import { useApiQuery } from '@/hooks/use-api-query';
import { useMinDelay } from '@/hooks/use-min-delay';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

import {
  AttendancePeriod,
  formatPeriodDate,
  formatPeriodMonth,
  formatVndCurrency,
} from '../types';
import { AttendancePeriodsTableSkeleton } from './attendance-periods-table-skeleton';
import { AttendancePeriodFormDialog } from './attendance-period-form-dialog';
import { AttendancePeriodDeleteDialog } from './attendance-period-delete-dialog';

export function AttendancePeriodsTable() {
  const { can, isAdmin, hasRole } = useAuth();
  const canManage = can('attendance_config:manage') || hasRole('admin') || isAdmin;

  // Year filter (default to current year, e.g. 2026)
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());

  // Search filter
  const [search, setSearch] = useState('');

  // Dialog States
  const [formPeriod, setFormPeriod] = useState<AttendancePeriod | null>(null);
  const [cloneSourcePeriod, setCloneSourcePeriod] = useState<AttendancePeriod | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deletePeriod, setDeletePeriod] = useState<AttendancePeriod | null>(null);

  // TanStack Query: GET /attendance/periods?year=YYYY
  const {
    data: periods = [],
    isLoading,
    isFetching,
    refetch,
  } = useApiQuery<AttendancePeriod[]>(
    ['attendance-periods', selectedYear],
    '/attendance/periods',
    {
      params: { year: selectedYear },
      staleTime: 60 * 1000,
    },
  );

  // Min-delay handling for polished UX
  const { showInitialSkeleton, isTableLoading } = useMinDelay({
    isLoading,
    isFetching,
    hasData: periods.length > 0,
    triggerKey: [periods, selectedYear],
    options: {
      initialDelay: 600,
      subsequentDelay: 400,
    },
  });

  // Latest period in current dataset (sorted newest first)
  const latestPeriod = useMemo(() => {
    if (!periods || periods.length === 0) return null;
    return [...periods].sort((a, b) => {
      if (a.payYear !== b.payYear) return b.payYear - a.payYear;
      return b.payMonth - a.payMonth;
    })[0];
  }, [periods]);

  // Filter and sort periods (newest month on top)
  const filteredPeriods = useMemo(() => {
    let result = [...periods];

    // Sort descending by payYear, then payMonth
    result.sort((a, b) => {
      if (a.payYear !== b.payYear) return b.payYear - a.payYear;
      return b.payMonth - a.payMonth;
    });

    // Search query (matches month number, year, or note)
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      result = result.filter((p) => {
        const monthStr = `tháng ${p.payMonth}`;
        const monthNum = String(p.payMonth);
        const noteStr = p.note?.toLowerCase() || '';
        const creatorStr = p.createdBy?.fullName?.toLowerCase() || '';
        return (
          monthStr.includes(q) ||
          monthNum === q ||
          noteStr.includes(q) ||
          creatorStr.includes(q)
        );
      });
    }

    return result;
  }, [periods, search]);

  // Year choices for dropdown
  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    const years = [];
    for (let y = current - 2; y <= current + 3; y++) {
      years.push(y);
    }
    return years;
  }, []);

  if (showInitialSkeleton) {
    return <AttendancePeriodsTableSkeleton />;
  }

  return (
    <TooltipProvider delayDuration={200}>
      <Card className="border border-border shadow-xs overflow-hidden">
        {/* Card Header with Filters and Actions */}
        <div className="p-5 border-b border-border flex flex-col gap-3.5 bg-card w-full">
          <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Left: Year picker & Search */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Year Selector */}
              <div className="flex items-center gap-1 rounded-md border border-border p-0.5 bg-muted/30">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground hover:text-foreground"
                  onClick={() => setSelectedYear((prev) => prev - 1)}
                  title="Năm trước"
                >
                  <ChevronLeft className="size-3.5" />
                </Button>

                <Select
                  value={String(selectedYear)}
                  onValueChange={(val) => setSelectedYear(Number(val))}
                >
                  <SelectTrigger className="h-7 border-none bg-transparent shadow-none font-semibold text-xs px-2 min-w-[95px] focus:ring-0">
                    <SelectValue placeholder="Chọn năm" />
                  </SelectTrigger>
                  <SelectContent>
                    {yearOptions.map((y) => (
                      <SelectItem key={y} value={String(y)} className="text-xs">
                        Năm {y}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-7 text-muted-foreground hover:text-foreground"
                  onClick={() => setSelectedYear((prev) => prev + 1)}
                  title="Năm tiếp theo"
                >
                  <ChevronRight className="size-3.5" />
                </Button>
              </div>

              {/* Search input */}
              <div className="relative min-w-[220px]">
                <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Tìm theo tháng, ghi chú..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="h-8 pl-8 pr-8 text-xs bg-card"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Refetch button */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
                disabled={isTableLoading}
                className="h-8 gap-1 text-xs"
              >
                <RefreshCw
                  className={`size-3.5 ${isTableLoading ? 'animate-spin text-primary' : ''}`}
                />
                <span className="hidden sm:inline">Làm mới</span>
              </Button>

              {/* Create Period Button */}
              {canManage ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setFormPeriod(null);
                    setCloneSourcePeriod(null);
                    setIsFormOpen(true);
                  }}
                  className="h-8 gap-1.5 text-xs font-medium"
                >
                  <Plus className="size-3.5" />
                  Tạo kỳ mới
                </Button>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span>
                      <Button
                        type="button"
                        size="sm"
                        disabled
                        className="h-8 gap-1.5 text-xs font-medium opacity-60 cursor-not-allowed"
                      >
                        <Plus className="size-3.5" />
                        Tạo kỳ mới
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="bottom" className="text-xs max-w-xs">
                    Cần quyền <code>attendance_config:manage</code> để tạo kỳ chấm công mới.
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          </div>

          {/* Banner giải thích ý nghĩa tham số tính tiền */}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-md border border-primary/15 bg-primary/5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <Info className="size-4 text-primary shrink-0" />
              <span>
                <strong className="text-foreground">Lưu ý nghiệp vụ:</strong> Tham số kỳ chấm công áp dụng tính thưởng chuyên cần & phụ cấp cho toàn bộ nhân sự. Con số sau khi đã chốt bảng lương sẽ được bảo vệ nghiêm ngặt.
              </span>
            </div>
            {!canManage && (
              <Badge variant="outline" className="shrink-0 text-[11px] bg-background">
                Chế độ chỉ xem
              </Badge>
            )}
          </div>
        </div>

        {/* Table Content */}
        <CardTable>
          <div className="w-full overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted">
                  <th className="py-2.5 px-4 min-w-[130px] border-e border-border font-bold text-foreground text-xs uppercase tracking-wider">
                    Kỳ
                  </th>
                  <th className="py-2.5 px-4 min-w-[210px] border-e border-border font-bold text-foreground text-xs uppercase tracking-wider">
                    Khoảng thời gian
                  </th>
                  <th className="py-2.5 px-4 min-w-[130px] border-e border-border font-bold text-foreground text-xs uppercase tracking-wider text-center">
                    Ca tối thiểu
                  </th>
                  <th className="py-2.5 px-4 min-w-[140px] border-e border-border font-bold text-foreground text-xs uppercase tracking-wider text-right">
                    Mức thưởng
                  </th>
                  <th className="py-2.5 px-4 min-w-[130px] border-e border-border font-bold text-foreground text-xs uppercase tracking-wider text-center">
                    Vi phạm tối đa
                  </th>
                  <th className="py-2.5 px-4 min-w-[110px] border-e border-border font-bold text-foreground text-xs uppercase tracking-wider text-center">
                    Chủ nhật (CN)
                  </th>
                  <th className="py-2.5 px-4 min-w-[130px] border-e border-border font-bold text-foreground text-xs uppercase tracking-wider text-center">
                    Bảng lương
                  </th>
                  <th className="py-2.5 px-4 min-w-[160px] border-e border-border font-bold text-foreground text-xs uppercase tracking-wider">
                    Ghi chú
                  </th>
                  <th className="py-2.5 px-4 min-w-[110px] text-center font-bold text-foreground text-xs uppercase tracking-wider">
                    Thao tác
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-border">
                {filteredPeriods.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <div className="size-10 rounded-full bg-muted flex items-center justify-center">
                          <Calendar className="size-5 text-muted-foreground" />
                        </div>
                        <p className="font-medium text-foreground">
                          {search.trim()
                            ? 'Không tìm thấy kỳ chấm công phù hợp với từ khóa'
                            : `Chưa có kỳ chấm công nào trong năm ${selectedYear}`}
                        </p>
                        <p className="text-xs text-muted-foreground max-w-sm">
                          {search.trim()
                            ? 'Vui lòng thử tìm kiếm với từ khóa khác hoặc xóa bộ lọc.'
                            : canManage
                              ? 'Bấm nút "Tạo kỳ mới" ở góc trên để thiết lập kỳ chấm công đầu tiên cho năm này.'
                              : 'Vui lòng liên hệ Kế toán trưởng hoặc Quản trị viên để khởi tạo kỳ chấm công.'}
                        </p>
                        {canManage && !search.trim() && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setFormPeriod(null);
                              setCloneSourcePeriod(null);
                              setIsFormOpen(true);
                            }}
                            className="mt-2 text-xs"
                          >
                            <Plus className="size-3.5 mr-1" />
                            Tạo kỳ Tháng {new Date().getMonth() + 1}/{selectedYear}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredPeriods.map((period) => {
                    const hasPayroll = (period.payrollCount || 0) > 0;

                    return (
                      <tr
                        key={period.id}
                        className="hover:bg-muted/40 transition-colors group"
                      >
                        {/* 1. Kỳ */}
                        <td className="py-3 px-4 min-w-[130px] border-e border-border font-semibold text-foreground">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className="font-bold bg-primary/5 text-primary border-primary/20 text-xs px-2 py-0.5"
                            >
                              {formatPeriodMonth(period.payMonth, period.payYear)}
                            </Badge>
                          </div>
                        </td>

                        {/* 2. Khoảng thời gian */}
                        <td className="py-3 px-4 min-w-[210px] border-e border-border">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-mono font-medium text-foreground text-xs">
                              {formatPeriodDate(period.periodStart)} –{' '}
                              {formatPeriodDate(period.periodEnd)}
                            </span>
                            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Clock className="size-3 text-muted-foreground shrink-0" />
                              Chu kỳ chốt công tháng {period.payMonth}
                            </span>
                          </div>
                        </td>

                        {/* 3. Ca tối thiểu (clarified: ca, not days) */}
                        <td className="py-3 px-4 min-w-[130px] border-e border-border text-center">
                          <Badge
                            variant="secondary"
                            className="font-semibold text-xs px-2 py-0.5 bg-muted text-foreground"
                          >
                            {period.minShiftsForBonus} ca
                          </Badge>
                        </td>

                        {/* 4. Mức thưởng (formatted currency) */}
                        <td className="py-3 px-4 min-w-[140px] border-e border-border text-right">
                          <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-xs">
                            {formatVndCurrency(period.bonusAmount)}
                          </span>
                        </td>

                        {/* 5. Vi phạm tối đa (clarified: so lan, not fine amount) */}
                        <td className="py-3 px-4 min-w-[130px] border-e border-border text-center">
                          <Badge
                            variant="outline"
                            className="font-medium text-xs px-2 py-0.5 border-amber-500/30 text-amber-700 dark:text-amber-400 bg-amber-500/5"
                          >
                            {period.maxErrorsForAllowance} lần
                          </Badge>
                        </td>

                        {/* 6. Ca chủ nhật */}
                        <td className="py-3 px-4 min-w-[110px] border-e border-border text-center">
                          {period.countSundayInBonus ? (
                            <Badge
                              variant="outline"
                              className="text-[11px] font-medium border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
                            >
                              ✓ Tính CN
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-[11px] font-normal text-muted-foreground border-border bg-muted/30"
                            >
                              Không tính
                            </Badge>
                          )}
                        </td>

                        {/* 7. Bảng lương (payrollCount) */}
                        <td className="py-3 px-4 min-w-[130px] border-e border-border text-center">
                          {hasPayroll ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 cursor-help">
                                  <Lock className="size-3 shrink-0" />
                                  {period.payrollCount} dòng
                                </span>
                              </TooltipTrigger>
                              <TooltipContent side="top" className="text-xs max-w-xs">
                                Đã có {period.payrollCount} dòng bảng lương chốt theo kỳ này. Tham số đã sinh ra tiền thật. Nút xoá bị khoá.
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <span className="text-muted-foreground font-mono">—</span>
                          )}
                        </td>

                        {/* 8. Ghi chú */}
                        <td className="py-3 px-4 min-w-[160px] border-e border-border">
                          {period.note ? (
                            <span className="text-xs text-foreground/80 line-clamp-1" title={period.note}>
                              {period.note}
                            </span>
                          ) : (
                            <span className="text-muted-foreground italic text-[11px]">
                              Không có
                            </span>
                          )}
                        </td>

                        {/* 9. Thao tác */}
                        <td className="py-3 px-4 min-w-[110px]">
                          <div className="flex items-center justify-center gap-1">
                            {/* Sao chép kỳ */}
                            {canManage && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-7 text-muted-foreground hover:text-primary"
                                    onClick={() => {
                                      setCloneSourcePeriod(period);
                                      setFormPeriod(null);
                                      setIsFormOpen(true);
                                    }}
                                  >
                                    <Copy className="size-3.5" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="text-xs">
                                  Sao chép tham số sang kỳ mới
                                </TooltipContent>
                              </Tooltip>
                            )}

                            {/* Sửa kỳ */}
                            {canManage ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className={`size-7 ${
                                      hasPayroll
                                        ? 'text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                                        : 'text-muted-foreground hover:text-foreground'
                                    }`}
                                    onClick={() => {
                                      setCloneSourcePeriod(null);
                                      setFormPeriod(period);
                                      setIsFormOpen(true);
                                    }}
                                  >
                                    <Edit className="size-3.5" />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="text-xs">
                                  {hasPayroll
                                    ? 'Sửa kỳ đã chốt lương (Cần xác nhận cảnh báo)'
                                    : 'Chỉnh sửa kỳ chấm công'}
                                </TooltipContent>
                              </Tooltip>
                            ) : null}

                            {/* Xoá kỳ */}
                            {canManage ? (
                              hasPayroll ? (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span>
                                      <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        disabled
                                        className="size-7 text-muted-foreground/40 cursor-not-allowed"
                                      >
                                        <Trash2 className="size-3.5" />
                                      </Button>
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="text-xs max-w-xs text-destructive">
                                    Không thể xóa: Kỳ đã có {period.payrollCount} dòng bảng lương chốt.
                                  </TooltipContent>
                                </Tooltip>
                              ) : (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="size-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                                      onClick={() => setDeletePeriod(period)}
                                    >
                                      <Trash2 className="size-3.5" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="text-xs">
                                    Xóa kỳ chấm công
                                  </TooltipContent>
                                </Tooltip>
                              )
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardTable>

        {/* Card Footer */}
        <CardFooter className="py-3 px-6 border-t border-border flex justify-between items-center text-xs text-muted-foreground">
          <div>
            Hiển thị <span className="font-semibold text-foreground">{filteredPeriods.length}</span> kỳ trong năm{' '}
            <span className="font-semibold text-foreground">{selectedYear}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-full bg-emerald-500" />
            <span>Dữ liệu đồng bộ trực tiếp với máy chủ</span>
          </div>
        </CardFooter>
      </Card>

      {/* Form Dialog (Create / Edit / Clone) */}
      <AttendancePeriodFormDialog
        open={isFormOpen}
        onOpenChange={setIsFormOpen}
        period={formPeriod}
        cloneSource={cloneSourcePeriod}
        latestPeriod={latestPeriod}
        onSuccess={() => void refetch()}
      />

      {/* Delete Dialog */}
      <AttendancePeriodDeleteDialog
        open={Boolean(deletePeriod)}
        onOpenChange={(open) => !open && setDeletePeriod(null)}
        period={deletePeriod}
        onSuccess={() => void refetch()}
      />
    </TooltipProvider>
  );
}

import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  AlertTriangle,
  Calendar,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { formatSalaryDate, getTodayIsoDate } from '../formatters';

export interface AsOfToolbarProps {
  asOf: string; // 'YYYY-MM-DD'
  onAsOfChange: (date: string) => void;
  includeInactive: boolean;
  onIncludeInactiveChange: (val: boolean) => void;
  search?: string;
  searchTerm?: string;
  onSearchChange: (val: string) => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
  isFetching?: boolean;
  onAddNew?: (() => void) | undefined | null;
  canManage?: boolean;
  addNewButtonText?: string;
  addNewLabel?: string;
  searchPlaceholder?: string;
}

export type Props = AsOfToolbarProps;

export function AsOfToolbar({
  asOf,
  onAsOfChange,
  includeInactive,
  onIncludeInactiveChange,
  search,
  searchTerm,
  onSearchChange,
  onRefresh,
  isRefreshing,
  isFetching,
  onAddNew,
  canManage = true,
  addNewButtonText,
  addNewLabel,
  searchPlaceholder = 'Tìm nhân viên...',
}: Props) {
  const resolvedSearch = search ?? searchTerm ?? '';
  const resolvedIsRefreshing = Boolean(isRefreshing ?? isFetching);
  const resolvedButtonText =
    addNewButtonText || addNewLabel || 'Thêm mức mới từ ngày…';
  const today = getTodayIsoDate();
  const isViewingPast = useMemo(() => {
    return asOf && asOf !== today;
  }, [asOf, today]);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-col gap-3">
        {/* Banner cảnh báo khi đang xem quá khứ (asOf !== today) */}
        {isViewingPast && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 transition-all">
            <div className="flex items-center gap-2">
              <History className="size-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                <strong>Đang xem mốc lịch sử:</strong> Bạn đang xem mức tham số áp dụng tại ngày{' '}
                <strong className="underline">{formatSalaryDate(asOf)}</strong>. Đây có thể không phải mức áp dụng hiện tại.
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onAsOfChange(today)}
              className="h-7 text-xs gap-1 border-amber-500/40 hover:bg-amber-500/20 text-amber-900 dark:text-amber-100 shrink-0"
            >
              <RotateCcw className="size-3" />
              <span>Về ngày hôm nay</span>
            </Button>
          </div>
        )}

        {/* Toolbar chính */}
        <div
          className={`p-4 border border-border rounded-lg flex flex-col xl:flex-row xl:items-center justify-between gap-3 transition-colors ${
            isViewingPast ? 'bg-amber-500/5' : 'bg-card'
          }`}
        >
          {/* Left: AsOf Date picker & Inactive switch */}
          <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
            {/* asOf picker */}
            <div className="flex items-center gap-1.5">
              <Label
                htmlFor="asOfDate"
                className="text-xs text-muted-foreground font-medium shrink-0 flex items-center gap-1"
              >
                <Calendar className="size-3.5 text-primary" />
                <span>Xem mức tại ngày:</span>
              </Label>
              <div className="flex items-center gap-1">
                <Input
                  id="asOfDate"
                  type="date"
                  value={asOf}
                  onChange={(e) => onAsOfChange(e.target.value)}
                  className="h-8 w-34 text-xs bg-background"
                />
                {isViewingPast && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onAsOfChange(today)}
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    title="Đặt lại về hôm nay"
                  >
                    Hôm nay
                  </Button>
                )}
              </div>
            </div>

            {/* includeInactive switch */}
            <div className="flex items-center gap-2 pl-2 sm:border-l border-border/70">
              <Switch
                id="includeInactive"
                checked={includeInactive}
                onCheckedChange={onIncludeInactiveChange}
                className="scale-90"
              />
              <Label
                htmlFor="includeInactive"
                className="text-xs text-muted-foreground cursor-pointer select-none"
              >
                Hiện cả nhân viên đã khóa/nghỉ
              </Label>
            </div>
          </div>

          {/* Right: Search, Refresh & Add New Button */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap shrink-0">
            {/* Keyword Search */}
            <div className="relative min-w-[200px]">
              <Search className="size-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={searchPlaceholder}
                value={resolvedSearch}
                onChange={(e) => onSearchChange(e.target.value)}
                className="h-8 pl-8 pr-7 text-xs bg-background"
              />
              {resolvedSearch && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>

            {/* Refresh */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={resolvedIsRefreshing}
              className="h-8 px-2.5 text-xs"
              title="Làm mới"
            >
              <RefreshCw
                className={`size-3.5 ${resolvedIsRefreshing ? 'animate-spin text-primary' : ''}`}
              />
            </Button>

            {/* Primary Action Button: "Thêm mức mới từ ngày..." */}
            {canManage && onAddNew ? (
              <Button
                type="button"
                size="sm"
                onClick={onAddNew}
                className="h-8 gap-1.5 text-xs font-medium shrink-0"
              >
                <Plus className="size-3.5" />
                <span>{resolvedButtonText}</span>
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      type="button"
                      size="sm"
                      disabled
                      className="h-8 gap-1.5 text-xs font-medium opacity-60 cursor-not-allowed shrink-0"
                    >
                      <Plus className="size-3.5" />
                      <span>{resolvedButtonText}</span>
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="bottom" className="text-xs max-w-xs">
                  Cần quyền quản lý lương để thêm mức mới.
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}

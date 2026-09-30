import { useState, useEffect } from 'react';
import { api } from '@/lib/axios.config';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Clock, Loader2, LogIn, Moon, SunMedium } from 'lucide-react';
import { useApiQuery } from '@/hooks/use-api-query';
import { useQueryClient } from '@tanstack/react-query';
import { Shift, formatShiftDuration, formatShiftTime } from '@/pages/attendance_record/shifts';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function CheckInDialog({ open, onOpenChange, onSuccess }: Props) {
  const queryClient = useQueryClient();
  const [selectedShiftId, setSelectedShiftId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Fetch available shifts
  const { data: allShifts = [], isLoading: isLoadingShifts } = useApiQuery<Shift[]>(
    ['shifts', 'list'],
    '/shifts',
    {
      staleTime: 60 * 1000,
      enabled: open,
    },
  );

  // Only show active shifts in check-in dialog
  const activeShifts = allShifts.filter((s) => s.isActive);

  // Auto-select the first shift when list loads
  useEffect(() => {
    if (open) {
      setErrorMessage(null);
      if (activeShifts.length > 0 && selectedShiftId === null) {
        setSelectedShiftId(activeShifts[0].id);
      }
    } else {
      setSelectedShiftId(null);
    }
  }, [open, activeShifts]);

  const handleCheckIn = async () => {
    if (!selectedShiftId || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      // ⚠ CRITICAL: check-in CHỈ gửi { shiftId }, không gửi workDate, userId, checkedInAt!
      const res = await api.post('/attendance/check-in', {
        shiftId: selectedShiftId,
      });

      const msg = res.data?.message || 'Chấm công vào ca thành công!';
      toast.success(msg);
      await queryClient.invalidateQueries({ queryKey: ['attendance'] });
      onOpenChange(false);
      onSuccess?.();
    } catch (error: any) {
      const respData = error?.response?.data;
      const code = respData?.code;

      let userMsg = respData?.message || 'Có lỗi xảy ra khi chấm công.';
      if (code === 'ATTENDANCE_SHIFT_DUPLICATE') {
        userMsg = 'Bạn đã chấm công ca này trong ngày hôm nay rồi.';
      } else if (code === 'ATTENDANCE_DAY_OFF') {
        userMsg = 'Hôm nay bạn đang được đánh dấu nghỉ, không thể chấm công.';
      } else if (code === 'SHIFT_NOT_USABLE') {
        userMsg = 'Ca làm việc đã bị tắt hoặc không còn hiệu lực.';
      } else if (code === 'ATTENDANCE_LOCKED') {
        userMsg = 'Ngày này đã được chốt sổ chấm công / lương.';
      }

      setErrorMessage(userMsg);
      toast.error(userMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="size-9 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <LogIn className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-foreground">
                Chấm công vào ca
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Ghi nhận thời gian bắt đầu làm việc ca của bạn hôm nay.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-3.5 py-3">
          {errorMessage && (
            <div className="p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-destructive text-xs leading-relaxed">
              {errorMessage}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-foreground">
              Chọn ca làm việc của bạn:
            </span>

            {isLoadingShifts ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground gap-2 text-xs">
                <Loader2 className="size-4 animate-spin text-primary" />
                <span>Đang tải danh sách ca...</span>
              </div>
            ) : activeShifts.length === 0 ? (
              <div className="p-4 text-center rounded-lg border border-border bg-muted/20 text-xs text-muted-foreground">
                Hiện không có ca làm việc nào đang áp dụng. Vui lòng liên hệ quản lý.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 max-h-[300px] overflow-y-auto pe-1">
                {activeShifts.map((shift) => {
                  const isSelected = selectedShiftId === shift.id;
                  return (
                    <div
                      key={shift.id}
                      onClick={() => setSelectedShiftId(shift.id)}
                      className={`p-3 rounded-lg border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border bg-card hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`size-4 rounded-full border flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-muted-foreground/40'
                          }`}
                        >
                          {isSelected && <div className="size-1.5 rounded-full bg-white" />}
                        </div>

                        <div className="flex flex-col min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-xs text-foreground truncate">
                              {shift.name}
                            </span>
                            <Badge
                              variant="outline"
                              size="xs"
                              className="font-mono text-[10px]"
                            >
                              {shift.code}
                            </Badge>
                          </div>
                          <span className="text-[11px] text-muted-foreground font-mono flex items-center gap-1">
                            <Clock className="size-3 text-muted-foreground/70" />
                            {formatShiftTime(shift.startTime)} →{' '}
                            {formatShiftTime(shift.endTime)} (
                            {formatShiftDuration(shift.durationMinutes)})
                          </span>
                        </div>
                      </div>

                      {shift.crossesMidnight ? (
                        <Badge
                          variant="secondary"
                          size="xs"
                          className="shrink-0 text-[10px] gap-1 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30"
                        >
                          <Moon className="size-2.5 text-indigo-500" />
                          <span>Qua đêm</span>
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          size="xs"
                          className="shrink-0 text-[10px] gap-1 text-muted-foreground"
                        >
                          <SunMedium className="size-2.5 text-amber-500" />
                          <span>Ngày</span>
                        </Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </DialogBody>

        <DialogFooter className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleCheckIn}
            disabled={!selectedShiftId || isSubmitting || activeShifts.length === 0}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                <span>Đang chấm công...</span>
              </>
            ) : (
              <>
                <LogIn className="size-3.5" />
                <span>Xác nhận vào ca</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

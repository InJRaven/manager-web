import { useState } from 'react';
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
import { AlertTriangle, Loader2, PowerOff, Trash2 } from 'lucide-react';
import { Shift } from '../types';

interface Props {
  shift: Shift | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ShiftDeleteDialog({ shift, open, onOpenChange, onSuccess }: Props) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [inUseError, setInUseError] = useState<{ attendanceCount: number } | null>(null);

  const handleClose = (newOpen: boolean) => {
    if (!newOpen) {
      setInUseError(null);
    }
    onOpenChange(newOpen);
  };

  if (!shift) return null;

  const attendanceCount = inUseError?.attendanceCount ?? shift.attendanceCount ?? 0;
  const hasAttendance = attendanceCount > 0;

  // Action 1: Delete (only when attendanceCount === 0)
  const handleDelete = async () => {
    setIsProcessing(true);
    setInUseError(null);

    try {
      // DELETE returns 204 No Content
      await api.delete(`/shifts/${shift.id}`);
      toast.success(`Đã xóa ca làm việc "${shift.name}" (${shift.code}) thành công`);
      handleClose(false);
      onSuccess();
    } catch (error: any) {
      const respData = error?.response?.data;
      const code = respData?.code;

      if (code === 'SHIFT_IN_USE' || error?.response?.status === 422) {
        const count = respData?.details?.attendanceCount ?? shift.attendanceCount ?? 1;
        setInUseError({ attendanceCount: count });
        toast.error(
          respData?.message ||
            'Không thể xóa ca làm việc đang có dữ liệu chấm công liên kết.',
        );
      } else if (code === 'RESOURCE_NOT_FOUND' || error?.response?.status === 404) {
        toast.error('Ca làm việc không tồn tại hoặc đã bị xóa trước đó.');
        handleClose(false);
        onSuccess();
      } else if (error?.response?.status === 403) {
        toast.error('Bạn không có quyền thực hiện thao tác này.');
      } else {
        toast.error(respData?.message || 'Có lỗi xảy ra khi xóa ca làm việc.');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  // Action 2: Deactivate shift instead ("Tắt, đừng xoá")
  const handleDeactivate = async () => {
    setIsProcessing(true);
    try {
      await api.patch(`/shifts/${shift.id}`, { isActive: false });
      toast.success(`Đã tắt ca làm việc "${shift.name}". Lịch sử chấm công vẫn được bảo toàn.`);
      handleClose(false);
      onSuccess();
    } catch (error: any) {
      toast.error(
        error?.response?.data?.message || 'Có lỗi xảy ra khi tắt ca làm việc.',
      );
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
              <Trash2 className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-foreground">
                Xóa ca làm việc
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Mã ca: <strong className="font-mono text-foreground">{shift.code}</strong> — {shift.name}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-3 py-2">
          {hasAttendance ? (
            <div className="p-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs space-y-2.5">
              <div className="flex items-start gap-2">
                <AlertTriangle className="size-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold block mb-0.5">
                    Không thể xóa ca đang có dữ liệu chấm công!
                  </strong>
                  <p className="text-muted-foreground text-[11px] leading-relaxed">
                    Ca này hiện đang liên kết với{' '}
                    <strong className="text-foreground font-semibold">
                      {attendanceCount} lượt chấm công
                    </strong>
                    . Nếu xóa, hệ thống sẽ mất thông tin lịch sử chấm công của nhân viên.
                  </p>
                </div>
              </div>

              {shift.isActive && (
                <div className="pt-1.5 border-t border-amber-500/20 flex flex-col gap-1.5">
                  <span className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                    💡 Khuyến nghị nghiệp vụ: Tắt ca làm việc
                  </span>
                  <p className="text-[10px] text-muted-foreground">
                    Ca đã tắt sẽ không còn xuất hiện trong dropdown chọn ca chấm công mới, nhưng
                    toàn bộ lịch sử trước đây vẫn được hiển thị chính xác.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground leading-relaxed">
              Bạn có chắc chắn muốn xóa vĩnh viễn ca làm việc{' '}
              <strong className="text-foreground font-semibold">
                "{shift.name}" ({shift.code})
              </strong>{' '}
              khỏi hệ thống? Hành động này không thể hoàn tác.
            </p>
          )}
        </DialogBody>

        <DialogFooter className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleClose(false)}
            disabled={isProcessing}
          >
            {hasAttendance ? 'Đóng' : 'Hủy'}
          </Button>

          {hasAttendance ? (
            shift.isActive && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleDeactivate}
                disabled={isProcessing}
                className="gap-1.5 bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 border border-amber-500/30"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  <>
                    <PowerOff className="size-3.5" />
                    <span>Tắt ca làm việc này</span>
                  </>
                )}
              </Button>
            )
          ) : (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleDelete}
              disabled={isProcessing}
              className="gap-1.5"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>Đang xóa...</span>
                </>
              ) : (
                <>
                  <Trash2 className="size-3.5" />
                  <span>Xác nhận xóa</span>
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

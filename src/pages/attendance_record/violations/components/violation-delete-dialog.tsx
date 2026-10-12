import { useState } from 'react';
import { useApiMutation } from '@/hooks/use-api-query';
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
import { AlertTriangle, Calendar, Coins, Loader2, Trash2, User } from 'lucide-react';
import { ViolationItem, formatViolationDate, formatVndCurrency } from '../types';

interface Props {
  violation: ViolationItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function ViolationDeleteDialog({
  violation,
  open,
  onOpenChange,
  onSuccess,
}: Props) {
  const [isDeleting, setIsDeleting] = useState(false);

  // Tự động invalidate cache ['violations'] khi xóa thành công
  const deleteMutation = useApiMutation<unknown, number>(
    'delete',
    (id) => `/violations/${id}`,
    { invalidateKeys: [['violations']] },
  );

  if (!violation) return null;

  const handleDelete = async () => {
    setIsDeleting(true);

    try {
      // DELETE /violations/:id -> 204 No Content
      await deleteMutation.mutateAsync(violation.id);
      toast.success(
        `Đã xóa vi phạm của nhân viên "${violation.user.fullName}" thành công.`,
      );
      onOpenChange(false);
      onSuccess();
    } catch (error: any) {
      const respData = error?.response?.data;
      const code = respData?.code;

      if (code === 'RESOURCE_NOT_FOUND' || error?.response?.status === 404) {
        toast.error('Bản ghi vi phạm không tồn tại hoặc đã bị xóa trước đó.');
        onOpenChange(false);
        onSuccess();
      } else if (error?.response?.status === 403) {
        toast.error('Bạn không có quyền (violations:manage) để xóa bản ghi vi phạm.');
      } else {
        toast.error(
          respData?.message || 'Có lỗi xảy ra khi xóa vi phạm. Vui lòng thử lại.',
        );
      }
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-destructive/10 text-destructive flex items-center justify-center shrink-0">
              <Trash2 className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-foreground">
                Xác nhận xóa vi phạm
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Biên bản xử lý kỷ luật và tiền phạt
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-3.5 py-2 text-xs">
          <p className="text-muted-foreground leading-relaxed">
            Bạn có chắc chắn muốn xóa bản ghi vi phạm của nhân viên{' '}
            <strong className="text-foreground font-semibold">
              {violation.user.fullName}
            </strong>{' '}
            không?
          </p>

          <div className="rounded-lg border border-border bg-muted/40 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-foreground">
              <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                <User className="size-3.5" /> Nhân viên:
              </span>
              <span className="font-semibold">{violation.user.fullName} ({violation.user.username})</span>
            </div>

            <div className="flex items-center justify-between text-foreground">
              <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                <Calendar className="size-3.5" /> Ngày vi phạm:
              </span>
              <span className="font-mono">{formatViolationDate(violation.date)}</span>
            </div>

            <div className="flex items-center justify-between text-foreground">
              <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                <Coins className="size-3.5" /> Tiền phạt:
              </span>
              <span className="font-mono font-bold text-destructive">
                {formatVndCurrency(violation.fineAmount)}
              </span>
            </div>

            <div className="pt-2 border-t border-border/60 text-muted-foreground">
              <span className="font-medium text-foreground">Mô tả:</span>{' '}
              <span className="italic">"{violation.description}"</span>
            </div>
          </div>

          <div className="flex items-start gap-2 text-[11px] text-destructive bg-destructive/5 border border-destructive/15 rounded p-2.5 leading-relaxed">
            <AlertTriangle className="size-4 shrink-0 mt-0.5" />
            <span>
              Thao tác này không thể hoàn tác. Tiền phạt này sẽ không còn bị trừ vào kỳ tính lương của nhân sự.
            </span>
          </div>
        </DialogBody>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isDeleting}
          >
            Hủy
          </Button>

          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={isDeleting}
            className="font-medium"
          >
            {isDeleting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Đang xóa...
              </>
            ) : (
              'Xác nhận xóa'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { Container } from '@/components/common/container';
import {
  Toolbar,
  ToolbarHeading,
  ToolbarPageTitle,
  ToolbarDescription,
} from '@/partials/common/toolbar';
import { useAuth } from '@/auth/context/auth-context';
import { ShieldAlert } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { AttendancePeriodsTable } from './components/attendance-periods-table';

export function AttendancePeriodsPage() {
  const { can, isAdmin, hasRole } = useAuth();
  const canView = can('attendance_config:view') || hasRole('admin') || isAdmin;

  if (!canView) {
    return (
      <Container width="fluid" className="flex flex-col gap-5 py-5">
        <Toolbar>
          <ToolbarHeading>
            <ToolbarPageTitle text="Kỳ chấm công" />
            <ToolbarDescription>
              Cấu hình mốc thời gian và tham số tính tiền cho các kỳ chấm công toàn công ty.
            </ToolbarDescription>
          </ToolbarHeading>
        </Toolbar>

        <Card className="border border-border">
          <CardContent className="flex flex-col items-center justify-center p-12 text-center">
            <div className="size-16 rounded-full bg-destructive/10 text-destructive flex items-center justify-center mb-4">
              <ShieldAlert className="size-8" />
            </div>
            <h3 className="text-lg font-semibold text-foreground mb-1">
              Truy cập bị từ chối
            </h3>
            <p className="text-sm text-muted-foreground max-w-md">
              Bạn không có quyền (<code>attendance_config:view</code>) để xem danh mục kỳ chấm công. Vui lòng liên hệ quản trị viên hoặc Kế toán trưởng để được cấp quyền.
            </p>
          </CardContent>
        </Card>
      </Container>
    );
  }

  return (
    <Container width="fluid" className="flex flex-col gap-5 py-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Quản lý Kỳ chấm công" />
          <ToolbarDescription>
            Thiết lập chu kỳ tính công, mốc thời gian chốt công và các định mức thưởng chuyên cần cho toàn công ty theo từng tháng.
          </ToolbarDescription>
        </ToolbarHeading>
      </Toolbar>

      <AttendancePeriodsTable />
    </Container>
  );
}

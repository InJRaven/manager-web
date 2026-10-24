import { useState } from 'react';
import { Container } from '@/components/common/container';
import {
  Toolbar,
  ToolbarHeading,
  ToolbarPageTitle,
  ToolbarDescription,
} from '@/partials/common/toolbar';
import { Button } from '@/components/ui/button';
import { LogIn } from 'lucide-react';
import { AttendanceGrid } from './components/attendance-grid';
import { CheckInDialog } from './components/check-in-dialog';

/**
 * "Bảng chấm công" (Công của tôi) — mounted at `/attendance/me`.
 * Visible to ALL authenticated users without special permissions.
 * Includes the personal grid (GET /attendance/me) and the Check-in button (POST /attendance/check-in).
 */
export function MyAttendancePage() {
  const [checkInOpen, setCheckInOpen] = useState(false);

  return (
    <Container width="fluid" className="flex flex-col gap-5 py-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Bảng chấm công" />
          <ToolbarDescription>
            Theo dõi lịch sử vào ca và bảng tổng hợp ngày công cá nhân của bạn.
          </ToolbarDescription>
        </ToolbarHeading>

        <div className="flex items-center gap-2">
          {/* Check-In Action Button (no permission required) */}
          <Button
            variant="primary"
            size="sm"
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
            onClick={() => setCheckInOpen(true)}
          >
            <LogIn className="size-4" />
            <span>Vào ca ngay</span>
          </Button>
        </div>
      </Toolbar>

      {/* Personal Attendance Grid (calls GET /attendance/me) */}
      <AttendanceGrid mode="me" isActive={true} />

      {/* Global Check-in Dialog */}
      <CheckInDialog open={checkInOpen} onOpenChange={setCheckInOpen} />
    </Container>
  );
}

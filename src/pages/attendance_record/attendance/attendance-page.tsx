import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Container } from '@/components/common/container';
import {
  Toolbar,
  ToolbarHeading,
  ToolbarPageTitle,
  ToolbarDescription,
} from '@/partials/common/toolbar';
import { useAuth } from '@/auth/context/auth-context';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Building2, LogIn, ShieldCheck } from 'lucide-react';
import { AttendanceGrid } from './components/attendance-grid';
import { AttendanceApprovalsTable } from './components/attendance-approvals-table';
import { CheckInDialog } from './components/check-in-dialog';

type CompanyAttendanceTab = 'company' | 'approvals';

/**
 * "Chấm công toàn công ty" — mounted at `/attendance`.
 * Requires `attendance:view` permission (or admin).
 * If user lacks permission (or gets 403), redirects immediately to `/attendance/me`.
 */
export function AttendancePage() {
  const { can, isAdmin, hasRole } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewCompany = can('attendance:view') || hasRole('admin') || isAdmin;
  const canApprove =
    hasRole('manager') || hasRole('admin') || isAdmin || can('attendance:approve');

  // Guard: if user does not have attendance:view, redirect to /attendance/me immediately
  useEffect(() => {
    if (!canViewCompany) {
      navigate('/attendance/me', { replace: true });
    }
  }, [canViewCompany, navigate]);

  const paramTab = searchParams.get('tab');

  // If user visits ?tab=periods, redirect to the new location in Salary Config (/salaries/config/periods)
  useEffect(() => {
    if (paramTab === 'periods') {
      navigate('/salaries/config/periods', { replace: true });
    } else if (paramTab === 'me') {
      navigate('/attendance/me', { replace: true });
    }
  }, [paramTab, navigate]);

  const getInitialTab = (): CompanyAttendanceTab => {
    if (paramTab === 'approvals' && canApprove) return 'approvals';
    return 'company';
  };

  const [activeTab, setActiveTab] = useState<CompanyAttendanceTab>(getInitialTab());
  const [checkInOpen, setCheckInOpen] = useState(false);

  // Sync state if URL searchParam changes
  useEffect(() => {
    if (paramTab === 'approvals' && canApprove) {
      setActiveTab('approvals');
    } else if (paramTab === 'company') {
      setActiveTab('company');
    }
  }, [paramTab, canApprove]);

  const handleTabChange = (val: string) => {
    const nextTab = val as CompanyAttendanceTab;
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set('tab', nextTab);
      return p;
    });
  };

  if (!canViewCompany) {
    return null;
  }

  // Dynamic Toolbar heading & description
  const pageTitle =
    activeTab === 'approvals'
      ? 'Duyệt ca làm việc'
      : 'Chấm công toàn công ty';

  const pageDescription =
    activeTab === 'approvals'
      ? 'Kiểm tra và phê duyệt các ca chấm công của nhân viên đang chờ duyệt trong toàn hệ thống.'
      : 'Theo dõi ma trận chấm công toàn công ty, lịch sử vào ca và tổng hợp công tháng.';

  return (
    <Container width="fluid" className="flex flex-col gap-5 py-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text={pageTitle} />
          <ToolbarDescription>{pageDescription}</ToolbarDescription>
        </ToolbarHeading>

        <div className="flex items-center gap-2">
          {/* Check-In Action Button */}
          <Button
            variant="primary"
            size="sm"
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
            onClick={() => setCheckInOpen(true)}
          >
            <LogIn className="size-4" />
            <span>Vào ca ngay</span>
          </Button>

          {/* Quick tab switch to Approvals if canApprove and not currently on approvals tab */}
          {canApprove && activeTab !== 'approvals' && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 border-primary/30 text-primary hover:bg-primary/10"
              onClick={() => handleTabChange('approvals')}
            >
              <ShieldCheck className="size-4" />
              <span>Duyệt ca</span>
            </Button>
          )}
        </div>
      </Toolbar>

      {canApprove ? (
        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="w-full flex flex-col gap-4"
        >
          <TabsList variant="line" size="md" className="border-b border-border">
            <TabsTrigger
              value="company"
              className="gap-2 text-xs font-semibold py-2.5"
            >
              <Building2 className="size-4" />
              <span>Lưới toàn công ty</span>
            </TabsTrigger>

            <TabsTrigger
              value="approvals"
              className="gap-2 text-xs font-semibold py-2.5"
            >
              <ShieldCheck className="size-4" />
              <span>Duyệt ca</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="company" className="m-0 focus-visible:outline-none">
            <AttendanceGrid
              mode="company"
              isActive={activeTab === 'company'}
              onNavigateToApprovals={() => handleTabChange('approvals')}
            />
          </TabsContent>

          <TabsContent value="approvals" className="m-0 focus-visible:outline-none">
            <AttendanceApprovalsTable isActive={activeTab === 'approvals'} />
          </TabsContent>
        </Tabs>
      ) : (
        <AttendanceGrid
          mode="company"
          isActive={true}
        />
      )}

      {/* Global Check-in Dialog */}
      <CheckInDialog open={checkInOpen} onOpenChange={setCheckInOpen} />
    </Container>
  );
}

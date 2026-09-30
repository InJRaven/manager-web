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
import { Building2, LogIn, ShieldCheck, User } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { AttendanceGrid } from './components/attendance-grid';
import { AttendanceApprovalsTable } from './components/attendance-approvals-table';
import { CheckInDialog } from './components/check-in-dialog';

type AttendanceTab = 'company' | 'approvals' | 'me';

export function AttendancePage() {
  const queryClient = useQueryClient();
  const { can, isAdmin, hasRole } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewCompany = can('attendance:view') || hasRole('admin') || isAdmin;
  const canApprove =
    hasRole('manager') || hasRole('admin') || isAdmin || can('attendance:approve');

  const paramTab = searchParams.get('tab');

  // If user visits ?tab=periods, redirect to the new location in Salary Config (/salaries/config/periods)
  useEffect(() => {
    if (paramTab === 'periods') {
      navigate('/salaries/config/periods', { replace: true });
    }
  }, [paramTab, navigate]);

  const getInitialTab = (): AttendanceTab => {
    if (paramTab === 'approvals' && canApprove) return 'approvals';
    if (paramTab === 'company' && canViewCompany) return 'company';
    if (paramTab === 'me') return 'me';
    if (canViewCompany) return 'company';
    if (canApprove) return 'approvals';
    return 'me';
  };

  const [activeTab, setActiveTab] = useState<AttendanceTab>(getInitialTab());
  const [checkInOpen, setCheckInOpen] = useState(false);

  // Sync state if URL searchParam changes
  useEffect(() => {
    if (paramTab === 'approvals' && canApprove) {
      setActiveTab('approvals');
    } else if (paramTab === 'company' && canViewCompany) {
      setActiveTab('company');
    } else if (paramTab === 'me') {
      setActiveTab('me');
    }
  }, [paramTab, canApprove, canViewCompany]);

  const handleTabChange = (val: string) => {
    const nextTab = val as AttendanceTab;
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set('tab', nextTab);
      return p;
    });
    void queryClient.invalidateQueries({ queryKey: ['attendance'] });
  };

  // Dynamic Toolbar heading & description
  const pageTitle =
    activeTab === 'approvals'
      ? 'Duyệt ca làm việc'
      : activeTab === 'company'
        ? 'Bảng chấm công toàn công ty'
        : 'Công của tôi';

  const pageDescription =
    activeTab === 'approvals'
      ? 'Kiểm tra và phê duyệt các ca chấm công của nhân viên đang chờ duyệt trong toàn hệ thống.'
      : activeTab === 'company'
        ? 'Theo dõi ma trận chấm công toàn công ty, lịch sử vào ca và tổng hợp công tháng.'
        : 'Theo dõi lịch sử vào ca và bảng tổng hợp ngày công cá nhân của bạn.';

  const hasMultipleTabs = canViewCompany || canApprove;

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

      {hasMultipleTabs ? (
        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="w-full flex flex-col gap-4"
        >
          <TabsList variant="line" size="md" className="border-b border-border">
            {canViewCompany && (
              <TabsTrigger
                value="company"
                className="gap-2 text-xs font-semibold py-2.5"
              >
                <Building2 className="size-4" />
                <span>Lưới toàn công ty</span>
              </TabsTrigger>
            )}

            {canApprove && (
              <TabsTrigger
                value="approvals"
                className="gap-2 text-xs font-semibold py-2.5"
              >
                <ShieldCheck className="size-4" />
                <span>Duyệt ca</span>
              </TabsTrigger>
            )}

            <TabsTrigger
              value="me"
              className="gap-2 text-xs font-semibold py-2.5"
            >
              <User className="size-4" />
              <span>Công của tôi</span>
            </TabsTrigger>
          </TabsList>

          {canViewCompany && (
            <TabsContent value="company" className="m-0 focus-visible:outline-none">
              <AttendanceGrid
                mode="company"
                isActive={activeTab === 'company'}
                onNavigateToApprovals={() => handleTabChange('approvals')}
              />
            </TabsContent>
          )}

          {canApprove && (
            <TabsContent value="approvals" className="m-0 focus-visible:outline-none">
              <AttendanceApprovalsTable isActive={activeTab === 'approvals'} />
            </TabsContent>
          )}

          <TabsContent value="me" className="m-0 focus-visible:outline-none">
            <AttendanceGrid
              mode="me"
              isActive={activeTab === 'me'}
              onNavigateToApprovals={() => handleTabChange('approvals')}
            />
          </TabsContent>
        </Tabs>
      ) : (
        <AttendanceGrid
          mode="me"
          isActive={true}
          onNavigateToApprovals={() => handleTabChange('approvals')}
        />
      )}

      {/* Global Check-in Dialog */}
      <CheckInDialog
        open={checkInOpen}
        onOpenChange={setCheckInOpen}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ['attendance'] });
        }}
      />
    </Container>
  );
}

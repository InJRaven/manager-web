import { useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Container } from '@/components/common/container';
import {
  Toolbar,
  ToolbarHeading,
  ToolbarPageTitle,
  ToolbarDescription,
} from '@/partials/common/toolbar';
import { useAuth } from '@/auth/context/auth-context';
import { Award, Coins, ShieldAlert } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ShiftRateTable } from './shift_rates/components/shift-rate-table';
import { AllowanceTable } from './allowances/components/allowance-table';

interface SalaryConfigPageProps {
  defaultTab?: 'shift-rates' | 'allowances';
}

export function SalaryConfigPage({ defaultTab }: SalaryConfigPageProps) {
  const { can, isAdmin, hasRole } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewShiftRates =
    can('shift_rates:view') || hasRole('admin') || isAdmin;
  const canViewAllowances =
    can('allowances:view') || hasRole('admin') || isAdmin;

  // Determine active tab:
  // 1. From path (/salaries/config/shift-rates or /salaries/config/allowances)
  // 2. From search param ?tab=...
  // 3. From defaultTab prop
  // 4. Default to 'shift-rates' (or first available permission)
  const activeTab = useMemo<'shift-rates' | 'allowances'>(() => {
    if (location.pathname.includes('/allowances')) {
      return canViewAllowances ? 'allowances' : 'shift-rates';
    }
    if (location.pathname.includes('/shift-rates')) {
      return canViewShiftRates ? 'shift-rates' : 'allowances';
    }

    const paramTab = searchParams.get('tab');
    if (paramTab === 'allowances' && canViewAllowances) return 'allowances';
    if (paramTab === 'shift-rates' && canViewShiftRates) return 'shift-rates';

    if (defaultTab === 'allowances' && canViewAllowances) return 'allowances';
    if (defaultTab === 'shift-rates' && canViewShiftRates) return 'shift-rates';

    if (canViewShiftRates) return 'shift-rates';
    if (canViewAllowances) return 'allowances';
    return 'shift-rates';
  }, [location.pathname, searchParams, defaultTab, canViewShiftRates, canViewAllowances]);

  const handleTabChange = (val: string) => {
    const nextTab = val as 'shift-rates' | 'allowances';
    if (location.pathname.startsWith('/salaries/config/')) {
      navigate(`/salaries/config/${nextTab}`);
    } else {
      setSearchParams((prev) => {
        const p = new URLSearchParams(prev);
        p.set('tab', nextTab);
        return p;
      });
    }
  };

  if (!canViewShiftRates && !canViewAllowances) {
    return (
      <Container width="fluid" className="flex flex-col gap-5 py-5">
        <Toolbar>
          <ToolbarHeading>
            <ToolbarPageTitle text="Cấu hình lương" />
            <ToolbarDescription>
              Cấu hình các tham số và định mức tính lương toàn công ty.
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
              Bạn không có quyền (<code>shift_rates:view</code> hoặc{' '}
              <code>allowances:view</code>) để xem cấu hình đơn giá ca hoặc phụ
              cấp trách nhiệm. Vui lòng liên hệ Quản trị viên để được cấp quyền.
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
          <ToolbarPageTitle text="Cấu hình lương" />
          <ToolbarDescription>
            {activeTab === 'shift-rates' ? (
              <>
                Thiết lập đơn giá tính cho từng <strong>CA làm việc</strong>{' '}
                (ngày thường và chủ nhật) theo các mốc thời gian hiệu lực.
              </>
            ) : (
              <>
                Thiết lập định mức phụ cấp trách nhiệm theo thời gian. Mức này
                được chi trả nếu nhân viên không vi phạm vượt quá chỉ tiêu trong
                kỳ chấm công.
              </>
            )}
          </ToolbarDescription>
        </ToolbarHeading>
      </Toolbar>

      {canViewShiftRates && canViewAllowances ? (
        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="w-full flex flex-col gap-4"
        >
          <TabsList variant="line" size="md" className="border-b border-border">
            <TabsTrigger
              value="shift-rates"
              className="gap-2 text-xs font-semibold py-2.5"
            >
              <Coins className="size-4" />
              <span>Đơn giá ca</span>
            </TabsTrigger>
            <TabsTrigger
              value="allowances"
              className="gap-2 text-xs font-semibold py-2.5"
            >
              <Award className="size-4" />
              <span>Phụ cấp trách nhiệm</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="shift-rates"
            className="m-0 focus-visible:outline-none"
          >
            <ShiftRateTable />
          </TabsContent>

          <TabsContent
            value="allowances"
            className="m-0 focus-visible:outline-none"
          >
            <AllowanceTable />
          </TabsContent>
        </Tabs>
      ) : canViewShiftRates ? (
        <ShiftRateTable />
      ) : (
        <AllowanceTable />
      )}
    </Container>
  );
}

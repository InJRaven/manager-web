import { useState } from 'react';
import { useSearchParams } from 'react-router';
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
import { Building2, Plus, User, UserCheck } from 'lucide-react';
import { ViolationsTable } from './components/violations-table';
import { ViolationFormDialog } from './components/violation-form-dialog';

export function ViolationsPage() {
  const { can, isAdmin, hasRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canViewAll = can('violations:view') || hasRole('admin') || isAdmin;
  const canManage = can('violations:manage') || hasRole('admin') || isAdmin;

  const paramTab = searchParams.get('tab');
  const defaultTab =
    paramTab === 'me' || !canViewAll ? 'me' : 'all';

  const [activeTab, setActiveTab] = useState<'all' | 'me'>(defaultTab);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const handleTabChange = (val: string) => {
    const nextTab = val as 'all' | 'me';
    setActiveTab(nextTab);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set('tab', nextTab);
      return p;
    });
  };

  return (
    <Container width="fluid" className="flex flex-col gap-5 py-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle
            text={
              canViewAll
                ? 'Quản lý Vi phạm & Tiền phạt'
                : 'Lịch sử vi phạm của tôi'
            }
          />
          <ToolbarDescription>
            {canViewAll
              ? 'Theo dõi biên bản kỷ luật, tiền phạt và các vi phạm quy chế chấm công của nhân sự.'
              : 'Theo dõi chi tiết các biên bản ghi nhận vi phạm và tiền phạt của bạn trong các kỳ lương.'}
          </ToolbarDescription>
        </ToolbarHeading>

        {/* Create Violation Action in Toolbar (if manager) */}
        {canManage && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => setIsCreateOpen(true)}
              className="gap-1.5 text-xs font-medium"
            >
              <Plus className="size-3.5" />
              <span>Ghi vi phạm mới</span>
            </Button>
          </div>
        )}
      </Toolbar>

      {/* Tabs navigation for users with view-all permission */}
      {canViewAll ? (
        <Tabs
          value={activeTab}
          onValueChange={handleTabChange}
          className="w-full flex flex-col gap-4"
        >
          <TabsList variant="line" size="md" className="border-b border-border">
            <TabsTrigger
              value="all"
              className="gap-2 text-xs font-semibold py-2.5"
            >
              <Building2 className="size-4" />
              <span>Toàn bộ vi phạm</span>
            </TabsTrigger>
            <TabsTrigger
              value="me"
              className="gap-2 text-xs font-semibold py-2.5"
            >
              <User className="size-4" />
              <span>Vi phạm của tôi</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="m-0 focus-visible:outline-none">
            <ViolationsTable
              mode="all"
              onAddViolation={() => setIsCreateOpen(true)}
            />
          </TabsContent>

          <TabsContent value="me" className="m-0 focus-visible:outline-none">
            <ViolationsTable mode="me" />
          </TabsContent>
        </Tabs>
      ) : (
        /* Regular employee without violations:view sees their own violations directly without 403 */
        <ViolationsTable mode="me" />
      )}

      {/* Create Violation Form Dialog (triggered from toolbar) */}
      <ViolationFormDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        violation={null}
        onSuccess={() => {
          // Trigger tab refresh
          window.dispatchEvent(new CustomEvent('violation-created'));
        }}
      />
    </Container>
  );
}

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
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { ViolationsTable } from './components/violations-table';
import { ViolationFormDialog } from './components/violation-form-dialog';

/**
 * "Vi phạm toàn công ty" — mounted at `/violations`.
 * Requires `violations:view` permission (or admin).
 * If user lacks permission (or gets 403), redirects immediately to `/violations/me`.
 */
export function ViolationsPage() {
  const { can, isAdmin, hasRole } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const canViewAll = can('violations:view') || hasRole('admin') || isAdmin;
  const canManage = can('violations:manage') || hasRole('admin') || isAdmin;

  // Guard: if user lacks violations:view, redirect to /violations/me immediately
  useEffect(() => {
    if (!canViewAll) {
      navigate('/violations/me', { replace: true });
    }
  }, [canViewAll, navigate]);

  // Backward-compatibility: if user visits /violations?tab=me, redirect to /violations/me
  const paramTab = searchParams.get('tab');
  useEffect(() => {
    if (paramTab === 'me') {
      navigate('/violations/me', { replace: true });
    }
  }, [paramTab, navigate]);

  const [isCreateOpen, setIsCreateOpen] = useState(false);

  if (!canViewAll) {
    return null;
  }

  return (
    <Container width="fluid" className="flex flex-col gap-5 py-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Vi phạm toàn công ty" />
          <ToolbarDescription>
            Theo dõi biên bản kỷ luật, tiền phạt và các vi phạm quy chế chấm công của nhân sự.
          </ToolbarDescription>
        </ToolbarHeading>

        {/* Create Violation Action in Toolbar (if manager/admin) */}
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

      {/* Renders all violations (GET /violations) */}
      <ViolationsTable
        mode="all"
        onAddViolation={() => setIsCreateOpen(true)}
      />

      {/* Create Violation Form Dialog */}
      <ViolationFormDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        violation={null}
      />
    </Container>
  );
}

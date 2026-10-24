import { Container } from '@/components/common/container';
import {
  Toolbar,
  ToolbarHeading,
  ToolbarPageTitle,
  ToolbarDescription,
} from '@/partials/common/toolbar';
import { ViolationsTable } from './components/violations-table';

/**
 * "Vi phạm" (Vi phạm của tôi) — mounted at `/violations/me`.
 * Visible to ALL authenticated users without special permissions.
 * Calls `GET /violations/me` to display individual employee violation records.
 */
export function MyViolationsPage() {
  return (
    <Container width="fluid" className="flex flex-col gap-5 py-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Vi phạm" />
          <ToolbarDescription>
            Theo dõi chi tiết các biên bản ghi nhận vi phạm và tiền phạt của bạn trong các kỳ lương.
          </ToolbarDescription>
        </ToolbarHeading>
      </Toolbar>

      <ViolationsTable mode="me" />
    </Container>
  );
}

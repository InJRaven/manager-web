import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { usePermission } from '@/hooks/use-permission';
import { outstanding } from '@/lib/family-utils';
import { FamilyMember, FamilyState } from '@/schemas/family.schemas';
import { MemberActionDialog, MemberActionKind, MemberHistoryDialog } from './member-dialogs';

/** Row-level actions for a member; owns its dialogs so tables only render this cell. */
export function MemberActionsMenu({ member, state }: { member: FamilyMember; state: FamilyState }) {
  const { canFamilyMutate } = usePermission();
  const [kind, setKind] = useState<MemberActionKind | null>(null);
  const [history, setHistory] = useState(false);
  const active = member.status === 'active';
  const hasDebt = outstanding(state, member.id) > 0;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" mode="icon" aria-label="Thao tác">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {canFamilyMutate && (
            <>
              {active && <DropdownMenuItem onClick={() => setKind('renew')}>Gia hạn</DropdownMenuItem>}
              {hasDebt && <DropdownMenuItem onClick={() => setKind('payment')}>Ghi nhận tiền</DropdownMenuItem>}
              {hasDebt && <DropdownMenuItem onClick={() => setKind('promise')}>Hẹn thanh toán</DropdownMenuItem>}
              <DropdownMenuItem onClick={() => setKind('reminded')}>Soạn lời nhắc</DropdownMenuItem>
              <DropdownMenuItem onClick={() => setKind('snooze')}>Hẹn xử lí</DropdownMenuItem>
              {active && <DropdownMenuItem onClick={() => setKind('move')}>Chuyển family</DropdownMenuItem>}
              {active && (
                <DropdownMenuItem className="text-destructive" onClick={() => setKind('end')}>
                  Kết thúc dịch vụ
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
            </>
          )}
          <DropdownMenuItem onClick={() => setHistory(true)}>Lịch sử</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <MemberActionDialog kind={kind} member={kind ? member : null} state={state} onClose={() => setKind(null)} />
      <MemberHistoryDialog member={history ? member : null} state={state} onClose={() => setHistory(false)} />
    </>
  );
}

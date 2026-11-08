import { useState } from 'react';
import { Link } from 'react-router';
import { CreditCard, MoreHorizontal, Plus, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Progress } from '@/components/ui/progress';
import {
  Toolbar,
  ToolbarActions,
  ToolbarDescription,
  ToolbarHeading,
  ToolbarPageTitle,
} from '@/partials/common/toolbar';
import { usePermission } from '@/hooks/use-permission';
import { daysBetween, expiryLabel, formatDay, freeSeats } from '@/lib/family-utils';
import { useFamilyStateQuery } from '@/queries/family.queries';
import { FamilyGroup, FamilyState } from '@/schemas/family.schemas';
import {
  AddFamilyDialog,
  FamilyAccountDialog,
  FamilyActionKind,
  FamilyBillingDialog,
  FamilyRenewedDialog,
  FamilySecretDialog,
  GoogleLoginDialog,
} from './components/family-dialogs';
import { AddMemberDialog } from './components/member-dialogs';

function FamilyCard({ family, state }: { family: FamilyGroup; state: FamilyState }) {
  const { canFamilyMutate, canFamilySecret } = usePermission();
  const [dialog, setDialog] = useState<FamilyActionKind | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const members = state.members.filter((m) => m.familyId === family.id && m.status === 'active');
  const free = freeSeats(state, family.id);
  const renewalIn = family.billing ? daysBetween(family.billing.renewalDate) : null;
  const close = () => setDialog(null);

  return (
    <Card className="shadow-xs">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2">
            <span className="truncate">{family.name}</span>
            <Badge variant={family.service === 'Gemini' ? 'info' : 'destructive'} appearance="light">
              {family.service}
            </Badge>
          </CardTitle>
          <p className="truncate text-xs text-muted-foreground mt-1">{family.owner}</p>
        </div>
        {(canFamilyMutate || canFamilySecret) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" mode="icon" aria-label="Thao tác">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {canFamilyMutate && (
                <>
                  {free > 0 && <DropdownMenuItem onClick={() => setAddOpen(true)}>Thêm gói vào family</DropdownMenuItem>}
                  <DropdownMenuItem onClick={() => setDialog('billing')}>Cập nhật thanh toán</DropdownMenuItem>
                  {family.billing && <DropdownMenuItem onClick={() => setDialog('renewed')}>Đã gia hạn family</DropdownMenuItem>}
                </>
              )}
              {canFamilySecret && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setDialog('account')}>Lưu Mail / Pass / 2FA</DropdownMenuItem>
                  {family.hasCredentials && (
                    <DropdownMenuItem onClick={() => setDialog('secret')}>Xem tài khoản đã lưu</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => setDialog('google')}>Đăng nhập Google (VPS)</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-muted-foreground">Chỗ đã dùng</span>
            <span className="font-medium">
              {family.capacity - free}/{family.capacity} · trống {free}
            </span>
          </div>
          <Progress value={((family.capacity - free) / family.capacity) * 100} />
        </div>

        <div className="flex items-center gap-2 text-xs">
          <CreditCard className="size-3.5 text-muted-foreground" />
          {family.billing ? (
            <>
              <span>
                {family.billing.method} •••• {family.billing.last4} · gia hạn {formatDay(family.billing.renewalDate)}
              </span>
              {renewalIn !== null && renewalIn <= 3 && (
                <Badge variant={renewalIn < 0 ? 'destructive' : 'warning'} appearance="light">
                  {renewalIn < 0 ? `Quá ${-renewalIn} ngày` : renewalIn === 0 ? 'Hôm nay' : `Còn ${renewalIn} ngày`}
                </Badge>
              )}
            </>
          ) : (
            <span className="text-muted-foreground">Chưa có thông tin thanh toán chủ family</span>
          )}
        </div>

        <ul className="divide-y divide-border rounded-md border border-border">
          {members.length === 0 && <li className="px-3 py-2 text-xs text-muted-foreground">Chưa có member.</li>}
          {members.map((m) => {
            const exp = expiryLabel(m);
            return (
              <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <span className="truncate">{m.email}</span>
                <Badge variant={exp.variant} appearance="light" className="shrink-0">
                  {exp.label}
                </Badge>
              </li>
            );
          })}
        </ul>
        <Link to={`/family/members?family=${family.id}&filter=all`} className="text-xs text-primary hover:underline">
          Xem member của family
        </Link>
      </CardContent>

      {dialog === 'billing' && <FamilyBillingDialog family={family} onClose={close} />}
      {dialog === 'renewed' && <FamilyRenewedDialog family={family} onClose={close} />}
      {dialog === 'account' && <FamilyAccountDialog family={family} onClose={close} />}
      {dialog === 'secret' && <FamilySecretDialog family={family} onClose={close} />}
      {dialog === 'google' && <GoogleLoginDialog family={family} onClose={close} />}
      <AddMemberDialog open={addOpen} onOpenChange={setAddOpen} state={state} defaultFamilyId={family.id} />
    </Card>
  );
}

export function FamilyGroupsPage() {
  const { canFamilyMutate } = usePermission();
  const { data: state, isLoading, refetch, isFetching } = useFamilyStateQuery();
  const [addOpen, setAddOpen] = useState(false);

  return (
    <div className="flex flex-col gap-5">
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Family" />
          <ToolbarDescription>Chỗ trống, member và lịch gia hạn của từng chủ family.</ToolbarDescription>
        </ToolbarHeading>
        <ToolbarActions>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`size-4 mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
            Làm mới
          </Button>
          {canFamilyMutate && (
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="size-4 mr-1.5" />
              Thêm family
            </Button>
          )}
        </ToolbarActions>
      </Toolbar>

      {isLoading && <p className="text-sm text-muted-foreground">Đang tải...</p>}
      {state && state.families.length === 0 && (
        <Card className="shadow-xs">
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Chưa có family. Thêm family đầu tiên chỉ bằng email chủ nhóm.
          </CardContent>
        </Card>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {state?.families.map((f) => <FamilyCard key={f.id} family={f} state={state} />)}
      </div>

      <AddFamilyDialog open={addOpen} onOpenChange={setAddOpen} />
    </div>
  );
}

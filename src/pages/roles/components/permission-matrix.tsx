import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardHeading,
  CardTitle,
  CardToolbar,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Shield,
  ShieldCheck,
  Edit3,
  Trash2,
  Lock,
  Search,
  Users,
  RotateCcw,
  Save,
  CheckCircle2,
  X,
  Flame,
  CheckSquare,
  Square,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  formatActionTitle,
  formatRoleName,
  MODULE_NAMES,
  PermissionItem,
  PERMISSION_METADATA,
  RoleDetail,
  SENSITIVE_PERMISSIONS,
} from '../types';
import { RolePermissionsConfirmDialog } from './role-permissions-confirm-dialog';

interface Props {
  roleDetail: RoleDetail | null;
  allPermissions: PermissionItem[];
  currentUserRoles: string[];
  canManage: boolean;
  isLoading?: boolean;
  onEditRole: () => void;
  onDeleteRole: () => void;
  onSavePermissions: (permissionIds: number[]) => Promise<void>;
  isSaving: boolean;
}

type FilterTab = 'all' | 'granted' | 'revoked' | 'sensitive';

export function PermissionMatrix({
  roleDetail,
  allPermissions,
  currentUserRoles,
  canManage,
  isLoading,
  onEditRole,
  onDeleteRole,
  onSavePermissions,
  isSaving,
}: Props) {
  // Pending permission IDs (local state until saved)
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [lastRoleId, setLastRoleId] = useState<number | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);

  // Sync initial permissions whenever selected role changes
  if (roleDetail && roleDetail.id !== lastRoleId) {
    setLastRoleId(roleDetail.id);
    const initialIds = (roleDetail.permissions || []).map((p) => p.id);
    setSelectedIds(initialIds);
  }

  // Group permissions by module
  const groupedPermissions = useMemo(() => {
    const groups: Record<string, PermissionItem[]> = {};
    for (const perm of allPermissions) {
      if (!groups[perm.module]) {
        groups[perm.module] = [];
      }
      groups[perm.module].push(perm);
    }
    return groups;
  }, [allPermissions]);

  // Compute Diff: added and removed
  const originalIds = useMemo(() => {
    return new Set((roleDetail?.permissions || []).map((p) => p.id));
  }, [roleDetail]);

  const addedPermissions = useMemo(() => {
    return allPermissions.filter(
      (p) => selectedIds.includes(p.id) && !originalIds.has(p.id),
    );
  }, [allPermissions, selectedIds, originalIds]);

  const removedPermissions = useMemo(() => {
    return allPermissions.filter(
      (p) => !selectedIds.includes(p.id) && originalIds.has(p.id),
    );
  }, [allPermissions, selectedIds, originalIds]);

  const hasChanges = addedPermissions.length > 0 || removedPermissions.length > 0;

  // Sensitive count
  const sensitivePermissions = useMemo(() => {
    return allPermissions.filter((p) => SENSITIVE_PERMISSIONS.includes(p.code));
  }, [allPermissions]);

  // Check if current user holds this role (used for self-lockout prevention)
  const isCurrentUserRole = Boolean(
    roleDetail && currentUserRoles.includes(roleDetail.name),
  );

  // Reset local state to current saved role permissions
  const handleReset = () => {
    if (!roleDetail) return;
    setSelectedIds((roleDetail.permissions || []).map((p) => p.id));
  };

  // Toggle single permission
  const handleToggle = (perm: PermissionItem) => {
    if (!roleDetail || roleDetail.isSystem || !canManage) return;

    // Self-lockout prevention: cannot uncheck 'roles:manage' if user holds this role
    if (isCurrentUserRole && perm.code === 'roles:manage') {
      return;
    }

    setSelectedIds((prev) =>
      prev.includes(perm.id)
        ? prev.filter((id) => id !== perm.id)
        : [...prev, perm.id],
    );
  };

  // Module level toggle: Select All / Deselect All within a single module
  const handleToggleModule = (moduleKey: string, modulePerms: PermissionItem[]) => {
    if (!roleDetail || roleDetail.isSystem || !canManage) return;

    const modulePermIds = modulePerms.map((p) => p.id);
    const isAllSelected = modulePermIds.every((id) => selectedIds.includes(id));

    if (isAllSelected) {
      // Deselect all in module, EXCEPT if self-lockout protected
      setSelectedIds((prev) =>
        prev.filter((id) => {
          if (!modulePermIds.includes(id)) return true;
          // Protect roles:manage if self-lockout rule applies
          if (isCurrentUserRole && moduleKey === 'roles') {
            const perm = modulePerms.find((p) => p.id === id);
            if (perm?.code === 'roles:manage') return true;
          }
          return false;
        }),
      );
    } else {
      // Select all in module
      setSelectedIds((prev) => Array.from(new Set([...prev, ...modulePermIds])));
    }
  };

  // Global toggle: Select All across all modules
  const handleSelectAllGlobal = () => {
    if (!roleDetail || roleDetail.isSystem || !canManage) return;
    setSelectedIds(allPermissions.map((p) => p.id));
  };

  // Global toggle: Deselect All across all modules (preserving self-lockout protected perm)
  const handleDeselectAllGlobal = () => {
    if (!roleDetail || roleDetail.isSystem || !canManage) return;
    if (isCurrentUserRole) {
      const managePerm = allPermissions.find((p) => p.code === 'roles:manage');
      setSelectedIds(managePerm ? [managePerm.id] : []);
    } else {
      setSelectedIds([]);
    }
  };

  const handleConfirmSave = async () => {
    setShowConfirmDialog(false);
    await onSavePermissions(selectedIds);
  };

  if (isLoading || !roleDetail) {
    return (
      <Card className="border border-border h-full flex flex-col shadow-xs">
        {/* Matrix Header Skeleton */}
        <CardHeader className="py-3 px-4 border-b border-border flex items-center justify-between gap-4 shrink-0">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <Skeleton className="size-4.5 rounded" />
              <Skeleton className="h-5 w-40 rounded" />
              <Skeleton className="h-3.5 w-20 rounded" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
            <Skeleton className="h-3 w-64 rounded" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="h-7 w-16 rounded-md" />
            <Skeleton className="h-7 w-20 rounded-md" />
          </div>
        </CardHeader>

        {/* Matrix Filter Bar Skeleton */}
        <div className="px-4 py-2 border-b border-border bg-muted/10 flex items-center justify-between gap-3 shrink-0">
          <Skeleton className="h-7 w-60 rounded-md" />
          <Skeleton className="h-4 w-32 rounded hidden sm:block" />
        </div>

        {/* Matrix Modules List Skeleton */}
        <CardContent className="p-3 flex-1 overflow-y-auto space-y-2.5">
          {[1, 2, 3, 4].map((moduleIdx) => (
            <div
              key={moduleIdx}
              className="border border-border rounded-lg bg-card overflow-hidden shadow-2xs"
            >
              <div className="py-1.5 px-3 bg-muted/30 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Skeleton className="size-3.5 rounded" />
                  <Skeleton className="h-3.5 w-28 rounded" />
                </div>
                <Skeleton className="h-4 w-10 rounded" />
              </div>
              <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">
                {[1, 2, 3].map((permIdx) => (
                  <Skeleton key={permIdx} className="h-9 rounded-lg" />
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    );
  }

  const isSystemRole = roleDetail.isSystem;

  return (
    <TooltipProvider delayDuration={150}>
      <Card className="border border-border h-full flex flex-col">
        {/* Role Header - Compact & Clean */}
        <CardHeader className="py-2.5 px-4 border-b border-border flex items-center justify-between gap-3 shrink-0">
          <CardHeading className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Shield className="size-4 text-primary shrink-0" />
              <CardTitle className="text-sm font-bold text-foreground truncate">
                {formatRoleName(roleDetail.name)}
              </CardTitle>
              <span className="font-mono text-[11px] text-muted-foreground">
                @{roleDetail.name}
              </span>

              {isSystemRole && (
                <Badge
                  variant="primary"
                  appearance="light"
                  size="xs"
                  className="gap-0.5 text-[10px] py-0 px-1 font-medium shrink-0"
                >
                  <ShieldCheck className="size-2.5" />
                  Hệ thống
                </Badge>
              )}

              <Badge variant="secondary" size="xs" className="gap-1 font-mono text-[10px] py-0 px-1 shrink-0">
                <Users className="size-2.5" />
                {roleDetail.userCount} người dùng
              </Badge>
            </div>

            {roleDetail.description && (
              <CardDescription className="text-[11px] text-muted-foreground line-clamp-1 leading-normal">
                {roleDetail.description}
              </CardDescription>
            )}
          </CardHeading>

          {/* Role Header Action Buttons */}
          {canManage && !isSystemRole && (
            <CardToolbar className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="outline"
                size="sm"
                onClick={onEditRole}
                className="h-7 text-xs gap-1 px-2.5"
              >
                <Edit3 className="size-3" />
                <span>Chỉnh sửa</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onDeleteRole}
                className="h-7 text-xs gap-1 px-2.5 text-destructive hover:bg-destructive/10 border-destructive/30"
              >
                <Trash2 className="size-3" />
                <span>Xóa vai trò</span>
              </Button>
            </CardToolbar>
          )}
        </CardHeader>

        {/* System Role Immutability Notice */}
        {isSystemRole && (
          <div className="px-4 pt-2.5">
            <div className="p-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs flex items-center gap-2">
              <ShieldCheck className="size-4 shrink-0 text-primary" />
              <span className="text-[11px]">
                <strong>Vai trò hệ thống:</strong> Vai trò này được bảo vệ bởi hệ thống để duy trì tính toàn vẹn và không thể xóa hay sửa quyền trực tiếp.
              </span>
            </div>
          </div>
        )}

        {/* Read-Only Notice if lacks roles:manage */}
        {!canManage && (
          <div className="px-4 pt-2.5">
            <div className="p-2 rounded-lg bg-muted/40 border border-border text-muted-foreground text-xs flex items-center gap-2">
              <Lock className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="text-[11px]">
                <strong>Chế độ chỉ xem:</strong> Bạn đang có quyền xem (<code>roles:view</code>). Cần quyền <code>roles:manage</code> để sửa đổi quyền hạn.
              </span>
            </div>
          </div>
        )}

        {/* Matrix Search & Quick Filter Tabs Toolbar */}
        <div className="px-4 py-2 border-b border-border bg-muted/10 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          {/* Left: Search input */}
          <div className="relative flex-1 max-w-xs">
            <Search className="size-3.5 text-muted-foreground absolute start-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              placeholder="Tìm theo mã hoặc tên quyền..."
              className="h-7 text-xs ps-8 pe-7 bg-background"
            />
            {searchFilter && (
              <button
                type="button"
                onClick={() => setSearchFilter('')}
                className="absolute end-2 top-1/2 -translate-y-1/2 p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </div>

          {/* Center/Right: Quick Filter Pills */}
          <div className="flex items-center gap-1 flex-wrap text-xs">
            <button
              type="button"
              onClick={() => setFilterTab('all')}
              className={cn(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
                filterTab === 'all'
                  ? 'bg-primary text-white shadow-2xs font-semibold'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              Tất cả ({allPermissions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('granted')}
              className={cn(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
                filterTab === 'granted'
                  ? 'bg-emerald-600 text-white shadow-2xs font-semibold'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              Đã cấp ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('revoked')}
              className={cn(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
                filterTab === 'revoked'
                  ? 'bg-zinc-700 text-white shadow-2xs font-semibold'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              Chưa cấp ({allPermissions.length - selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterTab('sensitive')}
              className={cn(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
                filterTab === 'sensitive'
                  ? 'bg-rose-600 text-white shadow-2xs font-semibold'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              Nhạy cảm ({sensitivePermissions.length})
            </button>

            {/* Bulk quick actions if permitted */}
            {!isSystemRole && canManage && (
              <div className="hidden md:flex items-center gap-1 ps-2 border-s border-border">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleSelectAllGlobal}
                  className="h-6 text-[11px] px-1.5 text-muted-foreground hover:text-foreground"
                  title="Chọn tất cả quyền trong hệ thống"
                >
                  <CheckSquare className="size-3 me-1" />
                  Chọn hết
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleDeselectAllGlobal}
                  className="h-6 text-[11px] px-1.5 text-muted-foreground hover:text-foreground"
                  title="Bỏ chọn tất cả quyền"
                >
                  <Square className="size-3 me-1" />
                  Bỏ hết
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Permission Matrix Body - Compact Module List */}
        <CardContent className="p-3 flex-1 overflow-y-auto space-y-2.5">
          {Object.entries(groupedPermissions).map(([moduleKey, modulePerms]) => {
            // Apply search filter and tab filter
            const filteredPerms = modulePerms.filter((p) => {
              if (filterTab === 'granted' && !selectedIds.includes(p.id)) return false;
              if (filterTab === 'revoked' && selectedIds.includes(p.id)) return false;
              if (filterTab === 'sensitive' && !SENSITIVE_PERMISSIONS.includes(p.code))
                return false;

              if (!searchFilter.trim()) return true;
              const term = searchFilter.toLowerCase().trim();
              const meta = PERMISSION_METADATA[p.code];
              return (
                p.code.toLowerCase().includes(term) ||
                p.action.toLowerCase().includes(term) ||
                (meta?.title && meta.title.toLowerCase().includes(term)) ||
                (meta?.description && meta.description.toLowerCase().includes(term))
              );
            });

            if (filteredPerms.length === 0) return null;

            const moduleSelectedCount = modulePerms.filter((p) =>
              selectedIds.includes(p.id),
            ).length;
            const isAllSelected = moduleSelectedCount === modulePerms.length;
            const isIndeterminate =
              moduleSelectedCount > 0 && moduleSelectedCount < modulePerms.length;

            const moduleDisplayName =
              MODULE_NAMES[moduleKey] ||
              moduleKey.charAt(0).toUpperCase() + moduleKey.slice(1).replace(/_/g, ' ');

            return (
              <div
                key={moduleKey}
                className="border border-border rounded-lg bg-card overflow-hidden shadow-2xs"
              >
                {/* Module Header Bar - Compact & Sleek */}
                <div className="py-1.5 px-3 bg-muted/40 border-b border-border flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    {/* Module-level Checkbox */}
                    <Checkbox
                      checked={
                        isAllSelected ? true : isIndeterminate ? 'indeterminate' : false
                      }
                      onCheckedChange={() =>
                        handleToggleModule(moduleKey, modulePerms)
                      }
                      disabled={isSystemRole || !canManage}
                      className="size-3.5"
                    />

                    <span className="font-semibold text-xs text-foreground truncate">
                      {moduleDisplayName}
                    </span>
                    <span className="font-mono text-[10px] text-muted-foreground hidden sm:inline">
                      ({moduleKey})
                    </span>
                  </div>

                  {/* Module Counter Badge & Action */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={cn(
                        'text-[10px] font-mono px-1.5 py-0.2 rounded border font-semibold',
                        moduleSelectedCount === modulePerms.length
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          : moduleSelectedCount > 0
                          ? 'bg-primary/10 text-primary border-primary/20'
                          : 'bg-muted text-muted-foreground border-border',
                      )}
                    >
                      {moduleSelectedCount}/{modulePerms.length}
                    </span>

                    {!isSystemRole && canManage && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleToggleModule(moduleKey, modulePerms)}
                        className="h-5 text-[11px] px-1.5 text-muted-foreground hover:text-foreground"
                      >
                        {isAllSelected ? 'Bỏ chọn' : 'Chọn hết'}
                      </Button>
                    )}
                  </div>
                </div>

                {/* Module Permissions Grid - 3-4 Columns Compact Chips */}
                <div className="p-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-1.5 bg-card">
                  {filteredPerms.map((perm) => {
                    const isChecked = selectedIds.includes(perm.id);
                    const isSensitive = SENSITIVE_PERMISSIONS.includes(perm.code);
                    const meta = PERMISSION_METADATA[perm.code];

                    // Self-lockout check: logged-in user holds this role & perm is 'roles:manage'
                    const isSelfLockoutProtected =
                      isCurrentUserRole && perm.code === 'roles:manage';

                    const actionTitle = formatActionTitle(perm.action, perm.code);

                    return (
                      <Tooltip key={perm.id}>
                        <TooltipTrigger asChild>
                          <div
                            onClick={() => {
                              if (!isSelfLockoutProtected && !isSystemRole && canManage) {
                                handleToggle(perm);
                              }
                            }}
                            className={cn(
                              'group relative flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer select-none transition-all duration-150',
                              isSelfLockoutProtected
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 cursor-not-allowed opacity-85'
                                : isSystemRole || !canManage
                                ? isChecked
                                  ? 'bg-primary/5 border-primary/20 cursor-default'
                                  : 'bg-muted/10 border-border cursor-default opacity-70'
                                : isChecked
                                ? isSensitive
                                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300 font-medium shadow-2xs'
                                  : 'bg-primary/10 border-primary/30 text-primary font-medium shadow-2xs'
                                : 'bg-card hover:bg-muted/40 border-border text-foreground hover:border-primary/20',
                            )}
                          >
                            <div className="shrink-0">
                              {isSelfLockoutProtected ? (
                                <div className="size-3.5 rounded flex items-center justify-center bg-amber-500 text-white cursor-not-allowed">
                                  <Lock className="size-2" />
                                </div>
                              ) : (
                                <Checkbox
                                  checked={isChecked}
                                  onCheckedChange={() => handleToggle(perm)}
                                  disabled={isSystemRole || !canManage}
                                  className="size-3.5"
                                />
                              )}
                            </div>

                            <div className="flex flex-col min-w-0 flex-1 leading-tight">
                              <div className="flex items-center gap-1 justify-between">
                                <span className="font-medium truncate text-xs">
                                  {actionTitle}
                                </span>
                                {isSensitive && (
                                  <span title="Quyền nhạy cảm">
                                    <Flame className="size-3 text-rose-500 shrink-0" />
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[10px] text-muted-foreground truncate">
                                {perm.code}
                              </span>
                            </div>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="text-xs max-w-xs space-y-1">
                          <div className="font-semibold">{meta?.title || actionTitle}</div>
                          <div className="font-mono text-[10px] opacity-80">{perm.code}</div>
                          {meta?.description && (
                            <div className="text-[11px] leading-relaxed opacity-90">
                              {meta.description}
                            </div>
                          )}
                          {isSelfLockoutProtected && (
                            <div className="text-amber-400 font-medium pt-1">
                              Bảo vệ: Không thể bỏ quyền quản lý vai trò khỏi chính vai trò của bạn.
                            </div>
                          )}
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </CardContent>

        {/* Sticky Bottom Action Bar - Compact */}
        {!isSystemRole && canManage && (
          <div className="py-2.5 px-4 border-t border-border bg-card/95 backdrop-blur-xs flex flex-col sm:flex-row items-center justify-between gap-2.5 shrink-0">
            <div className="flex items-center gap-2 text-xs">
              {hasChanges ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-muted-foreground font-medium">Chưa lưu:</span>
                  {addedPermissions.length > 0 && (
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      +{addedPermissions.length} cấp mới
                    </span>
                  )}
                  {removedPermissions.length > 0 && (
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      -{removedPermissions.length} thu hồi
                    </span>
                  )}
                  <span className="text-muted-foreground/50">•</span>
                  <span className="text-muted-foreground">
                    Ảnh hưởng{' '}
                    <strong className="text-foreground font-semibold">
                      {roleDetail.userCount}
                    </strong>{' '}
                    người dùng
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-muted-foreground text-[11px]">
                  <CheckCircle2 className="size-3.5 text-emerald-500" />
                  <span>Quyền hạn đã đồng bộ với máy chủ</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              {hasChanges && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleReset}
                  disabled={isSaving}
                  className="h-7 text-xs gap-1 px-2.5"
                >
                  <RotateCcw className="size-3" />
                  <span>Khôi phục</span>
                </Button>
              )}

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setShowConfirmDialog(true)}
                disabled={!hasChanges || isSaving}
                className="h-7 text-xs gap-1.5 px-3"
              >
                <Save className="size-3" />
                <span>Lưu quyền hạn</span>
              </Button>
            </div>
          </div>
        )}

        {/* Confirmation Modal */}
        <RolePermissionsConfirmDialog
          open={showConfirmDialog}
          onOpenChange={setShowConfirmDialog}
          role={roleDetail}
          addedPermissions={addedPermissions}
          removedPermissions={removedPermissions}
          newSelectedCount={selectedIds.length}
          onConfirm={handleConfirmSave}
          isSubmitting={isSaving}
        />
      </Card>
    </TooltipProvider>
  );
}

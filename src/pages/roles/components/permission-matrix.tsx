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
  Users2,
  RotateCcw,
  Save,
  CheckCircle2,
  X,
  Flame,
  CheckSquare,
  Square,
  Calendar,
  Clock,
  AlertTriangle,
  Coins,
  DollarSign,
  Wallet,
  Tag,
  Percent,
  Briefcase,
  UserCheck,
  Package,
  Boxes,
  ShoppingBag,
  Handshake,
  GraduationCap,
  Store,
  Menu,
  Settings,
  Layers,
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

type FilterState = 'all' | 'granted' | 'revoked' | 'sensitive';

// Action badge visual styling: colorful badges so user can distinguish action types instantly
const ACTION_BADGES: Record<string, { label: string; className: string }> = {
  view: {
    label: 'XEM',
    className: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  },
  manage: {
    label: 'QUẢN LÝ',
    className: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  },
  approve: {
    label: 'DUYỆT',
    className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  },
  create: {
    label: 'TẠO MỚI',
    className: 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30',
  },
  update: {
    label: 'SỬA',
    className: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
  },
  delete: {
    label: 'XÓA',
    className: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  },
  reject: {
    label: 'TỪ CHỐI',
    className: 'bg-orange-500/15 text-orange-600 dark:text-orange-300 border-orange-500/30',
  },
  assign: {
    label: 'GÁN',
    className: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
  },
  view_credential: {
    label: 'MẬT KHẨU',
    className: 'bg-purple-500/20 text-purple-600 dark:text-purple-300 border-purple-500/40 font-bold',
  },
  view_private: {
    label: 'RIÊNG TƯ',
    className: 'bg-pink-500/15 text-pink-600 dark:text-pink-300 border-pink-500/30',
  },
};

// Module grouping to Category Tabs (like "Quản lý mặt hàng")
const MODULE_CATEGORY_MAP: Record<string, string> = {
  attendance: 'attendance',
  shifts: 'attendance',
  attendance_config: 'attendance',
  violations: 'attendance',

  payroll: 'salaries',
  salaries: 'salaries',
  allowances: 'salaries',
  shift_rates: 'salaries',
  commissions: 'salaries',

  users: 'hr',
  roles: 'hr',
  positions: 'hr',
  user_profiles: 'hr',

  inventory: 'inventory',
  inventory_products: 'inventory',

  customer_orders: 'orders',
  collaborator_orders: 'orders',
  collaborators: 'orders',
  courses: 'orders',
  customers: 'orders',

  menus: 'system',
};

const CATEGORIES_CONFIG = [
  { id: 'all', name: 'Tất cả nhóm', icon: Layers, iconColor: 'text-primary' },
  { id: 'attendance', name: 'Chấm công & Ca', icon: Calendar, iconColor: 'text-emerald-500' },
  { id: 'salaries', name: 'Lương & Phụ cấp', icon: Coins, iconColor: 'text-amber-500' },
  { id: 'hr', name: 'Nhân sự', icon: Users, iconColor: 'text-blue-500' },
  { id: 'orders', name: 'Đơn hàng & CTV', icon: ShoppingBag, iconColor: 'text-purple-500' },
  { id: 'inventory', name: 'Kho & Mặt hàng', icon: Package, iconColor: 'text-cyan-500' },
  { id: 'system', name: 'Hệ thống', icon: Settings, iconColor: 'text-slate-400' },
];

// Rich colorful Card Header and Icon theme per module
const MODULE_THEMES: Record<
  string,
  {
    icon: any;
    headerBg: string;
    iconBox: string;
    borderAccent: string;
    badgeStyle: string;
  }
> = {
  // Chấm công
  attendance: {
    icon: Calendar,
    headerBg: 'bg-emerald-500/10 dark:bg-emerald-950/40 border-b-emerald-500/20',
    iconBox: 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400',
    borderAccent: 'border-s-4 border-s-emerald-500',
    badgeStyle: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  shifts: {
    icon: Clock,
    headerBg: 'bg-emerald-500/10 dark:bg-emerald-950/40 border-b-emerald-500/20',
    iconBox: 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400',
    borderAccent: 'border-s-4 border-s-emerald-500',
    badgeStyle: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  },
  attendance_config: {
    icon: Settings,
    headerBg: 'bg-teal-500/10 dark:bg-teal-950/40 border-b-teal-500/20',
    iconBox: 'bg-teal-500/20 text-teal-600 dark:text-teal-400',
    borderAccent: 'border-s-4 border-s-teal-500',
    badgeStyle: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30',
  },
  violations: {
    icon: AlertTriangle,
    headerBg: 'bg-rose-500/10 dark:bg-rose-950/40 border-b-rose-500/20',
    iconBox: 'bg-rose-500/20 text-rose-600 dark:text-rose-400',
    borderAccent: 'border-s-4 border-s-rose-500',
    badgeStyle: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },

  // Lương & Phụ cấp
  allowances: {
    icon: Coins,
    headerBg: 'bg-amber-500/10 dark:bg-amber-950/40 border-b-amber-500/20',
    iconBox: 'bg-amber-500/20 text-amber-600 dark:text-amber-400',
    borderAccent: 'border-s-4 border-s-amber-500',
    badgeStyle: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  salaries: {
    icon: DollarSign,
    headerBg: 'bg-amber-500/10 dark:bg-amber-950/40 border-b-amber-500/20',
    iconBox: 'bg-amber-500/20 text-amber-600 dark:text-amber-400',
    borderAccent: 'border-s-4 border-s-amber-500',
    badgeStyle: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  payroll: {
    icon: Wallet,
    headerBg: 'bg-amber-500/10 dark:bg-amber-950/40 border-b-amber-500/20',
    iconBox: 'bg-amber-500/20 text-amber-600 dark:text-amber-400',
    borderAccent: 'border-s-4 border-s-amber-500',
    badgeStyle: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  shift_rates: {
    icon: Tag,
    headerBg: 'bg-yellow-500/10 dark:bg-yellow-950/40 border-b-yellow-500/20',
    iconBox: 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400',
    borderAccent: 'border-s-4 border-s-yellow-500',
    badgeStyle: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border-yellow-500/30',
  },
  commissions: {
    icon: Percent,
    headerBg: 'bg-yellow-500/10 dark:bg-yellow-950/40 border-b-yellow-500/20',
    iconBox: 'bg-yellow-500/20 text-yellow-600 dark:text-yellow-400',
    borderAccent: 'border-s-4 border-s-yellow-500',
    badgeStyle: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300 border-yellow-500/30',
  },

  // Nhân sự & Vai trò
  users: {
    icon: Users,
    headerBg: 'bg-blue-500/10 dark:bg-blue-950/40 border-b-blue-500/20',
    iconBox: 'bg-blue-500/20 text-blue-600 dark:text-blue-400',
    borderAccent: 'border-s-4 border-s-blue-500',
    badgeStyle: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  },
  roles: {
    icon: Shield,
    headerBg: 'bg-indigo-500/10 dark:bg-indigo-950/40 border-b-indigo-500/20',
    iconBox: 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400',
    borderAccent: 'border-s-4 border-s-indigo-500',
    badgeStyle: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  },
  positions: {
    icon: Briefcase,
    headerBg: 'bg-sky-500/10 dark:bg-sky-950/40 border-b-sky-500/20',
    iconBox: 'bg-sky-500/20 text-sky-600 dark:text-sky-400',
    borderAccent: 'border-s-4 border-s-sky-500',
    badgeStyle: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  },
  user_profiles: {
    icon: UserCheck,
    headerBg: 'bg-blue-500/10 dark:bg-blue-950/40 border-b-blue-500/20',
    iconBox: 'bg-blue-500/20 text-blue-600 dark:text-blue-400',
    borderAccent: 'border-s-4 border-s-blue-500',
    badgeStyle: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30',
  },

  // Kho hàng & Sản phẩm
  inventory: {
    icon: Package,
    headerBg: 'bg-cyan-500/10 dark:bg-cyan-950/40 border-b-cyan-500/20',
    iconBox: 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-400',
    borderAccent: 'border-s-4 border-s-cyan-500',
    badgeStyle: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  },
  inventory_products: {
    icon: Boxes,
    headerBg: 'bg-cyan-500/10 dark:bg-cyan-950/40 border-b-cyan-500/20',
    iconBox: 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-400',
    borderAccent: 'border-s-4 border-s-cyan-500',
    badgeStyle: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  },

  // Đơn hàng & CTV
  customer_orders: {
    icon: ShoppingBag,
    headerBg: 'bg-purple-500/10 dark:bg-purple-950/40 border-b-purple-500/20',
    iconBox: 'bg-purple-500/20 text-purple-600 dark:text-purple-400',
    borderAccent: 'border-s-4 border-s-purple-500',
    badgeStyle: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  },
  collaborator_orders: {
    icon: Handshake,
    headerBg: 'bg-violet-500/10 dark:bg-violet-950/40 border-b-violet-500/20',
    iconBox: 'bg-violet-500/20 text-violet-600 dark:text-violet-400',
    borderAccent: 'border-s-4 border-s-violet-500',
    badgeStyle: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  collaborators: {
    icon: Users2,
    headerBg: 'bg-violet-500/10 dark:bg-violet-950/40 border-b-violet-500/20',
    iconBox: 'bg-violet-500/20 text-violet-600 dark:text-violet-400',
    borderAccent: 'border-s-4 border-s-violet-500',
    badgeStyle: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30',
  },
  courses: {
    icon: GraduationCap,
    headerBg: 'bg-fuchsia-500/10 dark:bg-fuchsia-950/40 border-b-fuchsia-500/20',
    iconBox: 'bg-fuchsia-500/20 text-fuchsia-600 dark:text-fuchsia-400',
    borderAccent: 'border-s-4 border-s-fuchsia-500',
    badgeStyle: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30',
  },
  customers: {
    icon: Store,
    headerBg: 'bg-purple-500/10 dark:bg-purple-950/40 border-b-purple-500/20',
    iconBox: 'bg-purple-500/20 text-purple-600 dark:text-purple-400',
    borderAccent: 'border-s-4 border-s-purple-500',
    badgeStyle: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
  },

  // Hệ thống
  menus: {
    icon: Menu,
    headerBg: 'bg-slate-500/10 dark:bg-slate-900/50 border-b-slate-500/20',
    iconBox: 'bg-slate-500/20 text-slate-600 dark:text-slate-400',
    borderAccent: 'border-s-4 border-s-slate-500',
    badgeStyle: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30',
  },
};

const DEFAULT_THEME = {
  icon: Shield,
  headerBg: 'bg-muted/40 border-b-border',
  iconBox: 'bg-muted text-foreground',
  borderAccent: 'border-s-4 border-s-primary/60',
  badgeStyle: 'bg-muted text-muted-foreground border-border',
};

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
  const [filterState, setFilterState] = useState<FilterState>('all');
  const [activeCategoryTab, setActiveCategoryTab] = useState<string>('all');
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

  // Compute category counts for tab badges
  const categoryTabs = useMemo(() => {
    return CATEGORIES_CONFIG.map((cat) => {
      if (cat.id === 'all') {
        return {
          ...cat,
          totalCount: allPermissions.length,
          selectedCount: selectedIds.length,
        };
      }
      const catPerms = allPermissions.filter(
        (p) => MODULE_CATEGORY_MAP[p.module] === cat.id,
      );
      const selCount = catPerms.filter((p) => selectedIds.includes(p.id)).length;
      return {
        ...cat,
        totalCount: catPerms.length,
        selectedCount: selCount,
      };
    });
  }, [allPermissions, selectedIds]);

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
        <CardContent className="p-3 flex-1 overflow-y-auto space-y-3">
          {[1, 2, 3].map((moduleIdx) => (
            <div
              key={moduleIdx}
              className="border border-border rounded-xl bg-card overflow-hidden shadow-2xs"
            >
              <div className="py-2.5 px-4 bg-muted/30 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-7 rounded-lg" />
                  <Skeleton className="h-4 w-32 rounded" />
                </div>
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <div className="p-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">
                {[1, 2, 3, 4].map((permIdx) => (
                  <Skeleton key={permIdx} className="h-10 rounded-lg" />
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
        {/* Role Header */}
        <CardHeader className="py-2.5 px-4 border-b border-border flex items-center justify-between gap-3 shrink-0">
          <CardHeading className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Shield className="size-4.5 text-primary shrink-0" />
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
                  className="gap-0.5 text-[10px] py-0 px-1.5 font-medium shrink-0"
                >
                  <ShieldCheck className="size-2.5" />
                  Hệ thống
                </Badge>
              )}

              <Badge
                variant="secondary"
                size="xs"
                className="gap-1 font-mono text-[10px] py-0 px-1.5 shrink-0"
              >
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

          {/* Action Buttons */}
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
            <div className="p-2.5 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs flex items-center gap-2">
              <ShieldCheck className="size-4 shrink-0 text-primary" />
              <span className="text-[11px]">
                <strong>Vai trò hệ thống:</strong> Vai trò này được bảo vệ để duy trì tính toàn vẹn và không thể xóa hay sửa quyền trực tiếp.
              </span>
            </div>
          </div>
        )}

        {/* Read-Only Notice */}
        {!canManage && (
          <div className="px-4 pt-2.5">
            <div className="p-2.5 rounded-lg bg-muted/40 border border-border text-muted-foreground text-xs flex items-center gap-2">
              <Lock className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="text-[11px]">
                <strong>Chế độ chỉ xem:</strong> Bạn đang có quyền xem (<code>roles:view</code>). Cần quyền <code>roles:manage</code> để sửa đổi quyền hạn.
              </span>
            </div>
          </div>
        )}

        {/* 1. Category Tabs Bar (Like "Quản lý mặt hàng" ProductTabs!) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 pt-2.5 px-4 border-b border-border bg-muted/10 scrollbar-thin shrink-0">
          <Layers className="size-3.5 shrink-0 text-muted-foreground me-0.5" />
          {categoryTabs.map((cat) => {
            const isActive = activeCategoryTab === cat.id;
            const IconComponent = cat.icon;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategoryTab(cat.id)}
                className={cn(
                  'group inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all select-none',
                  isActive
                    ? 'border-primary bg-primary text-primary-foreground shadow-xs shadow-primary/30 font-semibold'
                    : 'border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground',
                )}
              >
                <IconComponent
                  className={cn(
                    'size-3.5 shrink-0',
                    isActive ? 'text-primary-foreground' : cat.iconColor,
                  )}
                />
                <span>{cat.name}</span>
                <span
                  className={cn(
                    'font-mono text-[10px] px-1.5 py-0.2 rounded-full font-bold',
                    isActive
                      ? 'bg-white/20 text-white'
                      : cat.selectedCount > 0
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  {cat.selectedCount > 0 ? `${cat.selectedCount}/${cat.totalCount}` : cat.totalCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* 2. Search & Status Filter Toolbar */}
        <div className="px-4 py-2 border-b border-border bg-muted/5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          {/* Search input */}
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

          {/* Status Filter Buttons */}
          <div className="flex items-center gap-1 flex-wrap text-xs">
            <button
              type="button"
              onClick={() => setFilterState('all')}
              className={cn(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
                filterState === 'all'
                  ? 'bg-primary text-white shadow-2xs font-semibold'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              Tất cả ({allPermissions.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterState('granted')}
              className={cn(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
                filterState === 'granted'
                  ? 'bg-emerald-600 text-white shadow-2xs font-semibold'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              Đã cấp ({selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterState('revoked')}
              className={cn(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
                filterState === 'revoked'
                  ? 'bg-zinc-700 text-white shadow-2xs font-semibold'
                  : 'bg-muted/60 text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              Chưa cấp ({allPermissions.length - selectedIds.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterState('sensitive')}
              className={cn(
                'px-2 py-0.5 rounded text-[11px] font-medium transition-colors',
                filterState === 'sensitive'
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

        {/* 3. Permission Matrix Body - Cards with Rich Colorful Headers */}
        <CardContent className="p-3.5 flex-1 overflow-y-auto space-y-3 bg-muted/5">
          {Object.entries(groupedPermissions).map(([moduleKey, modulePerms]) => {
            // Apply category tab filter
            if (
              activeCategoryTab !== 'all' &&
              MODULE_CATEGORY_MAP[moduleKey] !== activeCategoryTab
            ) {
              return null;
            }

            // Apply search filter and state filter
            const filteredPerms = modulePerms.filter((p) => {
              if (filterState === 'granted' && !selectedIds.includes(p.id)) return false;
              if (filterState === 'revoked' && selectedIds.includes(p.id)) return false;
              if (filterState === 'sensitive' && !SENSITIVE_PERMISSIONS.includes(p.code))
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

            const theme = MODULE_THEMES[moduleKey] || DEFAULT_THEME;
            const ModuleIcon = theme.icon;

            return (
              <div
                key={moduleKey}
                className={cn(
                  'rounded-xl border bg-card overflow-hidden shadow-xs transition-all',
                  theme.borderAccent,
                  moduleSelectedCount > 0
                    ? 'border-border shadow-xs'
                    : 'border-border/60 opacity-95',
                )}
              >
                {/* DISTINCT CARD HEADER WITH ACCENT COLOR & ICON */}
                <div
                  className={cn(
                    'py-2.5 px-3.5 border-b flex items-center justify-between gap-3 flex-wrap',
                    theme.headerBg,
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {/* Module-level Checkbox */}
                    <Checkbox
                      checked={
                        isAllSelected ? true : isIndeterminate ? 'indeterminate' : false
                      }
                      onCheckedChange={() =>
                        handleToggleModule(moduleKey, modulePerms)
                      }
                      disabled={isSystemRole || !canManage}
                      className="size-4"
                    />

                    {/* Colored Icon Container */}
                    <div
                      className={cn(
                        'size-7 rounded-lg flex items-center justify-center shrink-0 shadow-2xs',
                        theme.iconBox,
                      )}
                    >
                      <ModuleIcon className="size-4" />
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-bold text-xs text-foreground truncate">
                        {moduleDisplayName}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground hidden sm:inline px-1.5 py-0.2 rounded bg-background/60 border border-border/50">
                        {moduleKey}
                      </span>
                    </div>
                  </div>

                  {/* Module Counter Badge & Action Button */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={cn(
                        'text-[11px] font-mono px-2 py-0.5 rounded-full border font-bold',
                        moduleSelectedCount === modulePerms.length
                          ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/40'
                          : moduleSelectedCount > 0
                          ? 'bg-primary/20 text-primary border-primary/30'
                          : 'bg-muted text-muted-foreground border-border/60',
                      )}
                    >
                      {moduleSelectedCount} / {modulePerms.length}
                    </span>

                    {!isSystemRole && canManage && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleToggleModule(moduleKey, modulePerms)}
                        className="h-6 text-[11px] px-2 bg-background/70 hover:bg-background text-foreground border-border/70"
                      >
                        {isAllSelected ? 'Bỏ chọn hết' : 'Chọn tất cả'}
                      </Button>
                    )}
                  </div>
                </div>

                {/* CARD BODY: PERMISSIONS CHIPS GRID */}
                <div className="p-2.5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2 bg-card">
                  {filteredPerms.map((perm) => {
                    const isChecked = selectedIds.includes(perm.id);
                    const isSensitive = SENSITIVE_PERMISSIONS.includes(perm.code);
                    const meta = PERMISSION_METADATA[perm.code];

                    // Self-lockout check: logged-in user holds this role & perm is 'roles:manage'
                    const isSelfLockoutProtected =
                      isCurrentUserRole && perm.code === 'roles:manage';

                    const actionTitle = formatActionTitle(perm.action, perm.code);
                    const badgeConfig = ACTION_BADGES[perm.action] || {
                      label: perm.action.toUpperCase(),
                      className: 'bg-muted text-muted-foreground border-border',
                    };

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
                              'group relative flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer select-none transition-all duration-150',
                              isSelfLockoutProtected
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 cursor-not-allowed opacity-85'
                                : isSystemRole || !canManage
                                ? isChecked
                                  ? 'bg-emerald-500/10 dark:bg-emerald-950/30 border-emerald-500/40 text-foreground cursor-default'
                                  : 'bg-muted/10 border-border cursor-default opacity-70'
                                : isChecked
                                ? isSensitive
                                  ? 'bg-rose-500/15 dark:bg-rose-950/40 border-rose-500/50 text-foreground ring-1 ring-rose-500/30 shadow-xs'
                                  : 'bg-emerald-500/15 dark:bg-emerald-950/40 border-emerald-500/50 text-foreground ring-1 ring-emerald-500/30 shadow-xs'
                                : 'bg-muted/20 hover:bg-muted/50 border-border/80 text-muted-foreground hover:text-foreground hover:border-primary/40',
                            )}
                          >
                            <div className="shrink-0">
                              {isSelfLockoutProtected ? (
                                <div className="size-4 rounded flex items-center justify-center bg-amber-500 text-white cursor-not-allowed">
                                  <Lock className="size-2.5" />
                                </div>
                              ) : (
                                <Checkbox
                                  checked={isChecked}
                                  onCheckedChange={() => handleToggle(perm)}
                                  disabled={isSystemRole || !canManage}
                                  className={cn(
                                    'size-4',
                                    isChecked && 'border-emerald-600 bg-emerald-600 text-white',
                                  )}
                                />
                              )}
                            </div>

                            <div className="flex flex-col min-w-0 flex-1 leading-tight gap-0.5">
                              <div className="flex items-center gap-1.5 justify-between">
                                {/* Colored Action Badge */}
                                <span
                                  className={cn(
                                    'font-mono text-[9px] px-1 py-0 rounded border font-bold shrink-0',
                                    badgeConfig.className,
                                  )}
                                >
                                  {badgeConfig.label}
                                </span>

                                <span className="font-semibold truncate text-xs text-foreground flex-1">
                                  {actionTitle}
                                </span>

                                {isSensitive && (
                                  <span title="Quyền nhạy cảm" className="shrink-0">
                                    <Flame className="size-3 text-rose-500 animate-pulse" />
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
                          <div className="font-semibold text-foreground">
                            {meta?.title || actionTitle}
                          </div>
                          <div className="font-mono text-[10px] text-primary">{perm.code}</div>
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

        {/* Sticky Bottom Action Bar */}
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
                className="h-7 text-xs gap-1.5 px-3 bg-primary hover:bg-primary/90 text-white font-medium"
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

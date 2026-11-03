import { useState, useMemo } from 'react';
import {
  useUsersQuery,
  useAuditLogsQuery,
  useRolesQuery,
  useShopsQuery,
} from '@/queries/canva.queries';
import {
  useCreateUserMutation,
  useUpdateUserMutation,
  useGenerateTelegramLinkCodeMutation,
} from '@/queries/canva.mutations';
import { useAuth } from '@/auth/context/auth-context';
import { usePermission } from '@/hooks/use-permission';
import { User, AuditLog, TelegramLinkCode } from '@/schemas/auth.schemas';
import { SUPER_ADMIN_ROLE } from '@/schemas/canva.schemas';
import {
  ColumnDef,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardTable, CardFooter } from '@/components/ui/card';
import {
  Toolbar,
  ToolbarDescription,
  ToolbarHeading,
  ToolbarPageTitle,
} from '@/partials/common/toolbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import {
  Shield,
  Send,
  Plus,
  RefreshCw,
  Eye,
  CheckCircle,
  Copy,
  Lock,
  Pencil,
} from 'lucide-react';
import { formatDateTime, formatRelativeTime } from '@/lib/canva-utils';
import { adminAuthApi } from '@/auth/adapters/admin-backend';
import { toast } from 'sonner';

export function SettingsPage() {
  const { user, changePassword } = useAuth();
  const { isOwner } = usePermission();

  const { data: users = [], isLoading: usersLoading, refetch: refetchUsers } = useUsersQuery();
  const { data: roles = [] } = useRolesQuery(isOwner);
  const { data: shops = [] } = useShopsQuery(isOwner);
  const roleNames = useMemo(
    () => Object.fromEntries(roles.map((r) => [r.code, r.name])) as Record<string, string>,
    [roles],
  );
  const activeShops = useMemo(() => shops.filter((s) => s.is_active), [shops]);
  // BE /api/audit is paginated ({ items, total, page, page_size }, page_size <= 100);
  // the grid paginates client-side over the latest 100 entries.
  const {
    data: auditData,
    isLoading: auditLoading,
    refetch: refetchAudit,
  } = useAuditLogsQuery({ pageSize: 100 });
  const auditLogs = useMemo(() => auditData?.items ?? [], [auditData]);

  const createUserMutation = useCreateUserMutation();
  const updateUserMutation = useUpdateUserMutation();
  const telegramLinkMutation = useGenerateTelegramLinkCodeMutation();

  // Create User Modal
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('viewer');
  const [newShopId, setNewShopId] = useState('');

  // Edit role/shop Modal
  const [editUser, setEditUser] = useState<User | null>(null);
  const [editRole, setEditRole] = useState('');
  const [editShopId, setEditShopId] = useState('');

  // Change Password Form
  const [curPassword, setCurPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdLoading, setPwdLoading] = useState(false);

  // 2FA Setup
  const [twoFaSetupData, setTwoFaSetupData] = useState<{
    secret: string;
    otpauth_uri: string;
  } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaLoading, setTwoFaLoading] = useState(false);

  // Telegram Code
  const [telegramCode, setTelegramCode] = useState<TelegramLinkCode | null>(null);

  // Audit payload viewer
  const [viewingAudit, setViewingAudit] = useState<AuditLog | null>(null);

  // User columns for owner
  const userColumns = useMemo<ColumnDef<User>[]>(
    () => [
      {
        accessorKey: 'username',
        header: 'Tên đăng nhập',
        cell: ({ row }) => (
          <div className="font-semibold text-foreground flex items-center gap-1.5">
            {row.original.username}
            {row.original.id === user?.id && (
              <Badge variant="outline" className="text-[10px]">
                Bạn
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'role',
        header: 'Vai trò',
        cell: ({ row }) => {
          const role = row.original.role;
          const variant =
            role === SUPER_ADMIN_ROLE
              ? 'destructive'
              : role === 'shop_owner'
                ? 'primary'
                : 'outline';
          return (
            <Badge variant={variant} className="text-xs">
              {roleNames[role] ?? role}
            </Badge>
          );
        },
      },
      {
        id: 'shop',
        header: 'Shop',
        cell: ({ row }) =>
          row.original.role === SUPER_ADMIN_ROLE ? (
            <span className="text-xs text-muted-foreground">Tất cả shop</span>
          ) : row.original.shop ? (
            <Badge variant="info" appearance="light" className="text-xs">
              {row.original.shop.name}
            </Badge>
          ) : (
            <span className="text-xs text-destructive">Chưa gán shop</span>
          ),
      },
      {
        accessorKey: 'is_active',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <Badge
            variant={row.original.is_active ? 'success' : 'secondary'}
            className="text-xs"
          >
            {row.original.is_active ? 'Kích hoạt' : 'Vô hiệu'}
          </Badge>
        ),
      },
      {
        accessorKey: 'totp_enabled',
        header: '2FA OTP',
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.totp_enabled ? (
              <span className="text-emerald-500 font-medium">Đã bật</span>
            ) : (
              <span className="text-muted-foreground">Chưa bật</span>
            )}
          </span>
        ),
      },
      {
        accessorKey: 'last_login_at',
        header: 'Đăng nhập cuối',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatRelativeTime(row.original.last_login_at)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        cell: ({ row }) => {
          const u = row.original;
          if (u.id === user?.id) return null;

          return (
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => {
                  setEditUser(u);
                  setEditRole(u.role);
                  setEditShopId(u.shop ? String(u.shop.id) : '');
                }}
              >
                <Pencil className="size-3.5 mr-1" />
                Vai trò / Shop
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() =>
                  updateUserMutation.mutate({
                    userId: u.id,
                    data: { is_active: !u.is_active },
                  })
                }
              >
                {u.is_active ? 'Vô hiệu hoá' : 'Kích hoạt lại'}
              </Button>
            </div>
          );
        },
      },
    ],
    [user?.id, updateUserMutation, roleNames],
  );

  const usersTable = useReactTable({
    data: users,
    columns: userColumns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });

  // Audit columns
  const auditColumns = useMemo<ColumnDef<AuditLog>[]>(
    () => [
      {
        accessorKey: 'username',
        header: 'Tài khoản thao tác',
        cell: ({ row }) => (
          <span className="font-semibold text-xs text-foreground">
            {row.original.username || `User #${row.original.user_id}`}
          </span>
        ),
      },
      {
        accessorKey: 'action',
        header: 'Hành động',
        cell: ({ row }) => (
          <Badge variant="outline" className="font-mono text-xs">
            {row.original.action}
          </Badge>
        ),
      },
      {
        accessorKey: 'target',
        header: 'Đối tượng',
        cell: ({ row }) => (
          <span className="text-xs font-mono text-muted-foreground">
            {row.original.target || '-'}
          </span>
        ),
      },
      {
        accessorKey: 'result',
        header: 'Kết quả',
        cell: ({ row }) => (
          <Badge
            variant={row.original.result === 'success' ? 'success' : 'destructive'}
            className="text-xs capitalize"
          >
            {row.original.result}
          </Badge>
        ),
      },
      {
        accessorKey: 'created_at',
        header: 'Thời gian',
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {formatDateTime(row.original.created_at)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Chi tiết',
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2"
            onClick={() => setViewingAudit(row.original)}
          >
            <Eye className="size-3.5" />
          </Button>
        ),
      },
    ],
    [],
  );

  const auditTable = useReactTable({
    data: auditLogs,
    columns: auditColumns,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 15 } },
  });

  const handleCreateUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUsername.trim() || !newPassword.trim()) return;
    const isAdminRole = newRole === SUPER_ADMIN_ROLE;
    if (!isAdminRole && !newShopId) {
      toast.error('Vui lòng chọn shop cho tài khoản này');
      return;
    }

    createUserMutation.mutate(
      {
        username: newUsername.trim(),
        password: newPassword.trim(),
        role: newRole,
        shop_id: isAdminRole ? null : Number(newShopId),
      },
      {
        onSuccess: () => {
          setCreateUserOpen(false);
          setNewUsername('');
          setNewPassword('');
          setNewShopId('');
        },
      },
    );
  };

  const handleEditUserSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    const isAdminRole = editRole === SUPER_ADMIN_ROLE;
    if (!isAdminRole && !editShopId) {
      toast.error('Vui lòng chọn shop cho tài khoản này');
      return;
    }
    updateUserMutation.mutate(
      {
        userId: editUser.id,
        data: { role: editRole, shop_id: isAdminRole ? null : Number(editShopId) },
      },
      { onSuccess: () => setEditUser(null) },
    );
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nextPassword !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }

    try {
      setPwdLoading(true);
      await changePassword(curPassword, nextPassword);
      toast.success('Đổi mật khẩu thành công');
      setCurPassword('');
      setNextPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err?.message || 'Đổi mật khẩu thất bại');
    } finally {
      setPwdLoading(false);
    }
  };

  const handleStart2FaSetup = async () => {
    try {
      setTwoFaLoading(true);
      const res = await adminAuthApi.setup2fa();
      setTwoFaSetupData(res);
    } catch (err: any) {
      toast.error(err?.message || 'Không thể tạo mã 2FA');
    } finally {
      setTwoFaLoading(false);
    }
  };

  const handleVerify2Fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFaSetupData || !twoFaCode.trim()) return;

    try {
      setTwoFaLoading(true);
      await adminAuthApi.verify2fa(twoFaCode.trim());
      toast.success('Kích hoạt 2FA thành công');
      setTwoFaSetupData(null);
      setTwoFaCode('');
    } catch (err: any) {
      toast.error(err?.message || 'Mã xác thực không hợp lệ');
    } finally {
      setTwoFaLoading(false);
    }
  };

  const handleGenerateTelegramCode = () => {
    telegramLinkMutation.mutate(undefined, {
      onSuccess: (data) => {
        setTelegramCode(data);
      },
    });
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <Toolbar>
        <ToolbarHeading>
          <ToolbarPageTitle text="Cài Đặt & Quản Trị Hệ Thống" />
          <ToolbarDescription>
            Quản lý tài khoản quản trị viên, nhật ký thao tác audit, liên kết bot Telegram và bảo mật cá nhân.
          </ToolbarDescription>
        </ToolbarHeading>
      </Toolbar>

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList className="grid grid-cols-2 sm:grid-cols-4 w-full sm:w-auto">
          <TabsTrigger value="profile">Bảo mật cá nhân</TabsTrigger>
          <TabsTrigger value="telegram">Liên kết Telegram</TabsTrigger>
          {isOwner && <TabsTrigger value="users">Người dùng</TabsTrigger>}
          {isOwner && <TabsTrigger value="audit">Nhật ký Audit</TabsTrigger>}
        </TabsList>

        {/* Tab 1: Profile & Security */}
        <TabsContent value="profile" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Change Password Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Lock className="size-4 text-primary" />
                  Đổi mật khẩu đăng nhập
                </CardTitle>
                <CardDescription>
                  Mật khẩu cần tối thiểu 8 ký tự để đảm bảo an toàn.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleChangePasswordSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="curPwd">Mật khẩu hiện tại</Label>
                    <Input
                      id="curPwd"
                      type="password"
                      value={curPassword}
                      onChange={(e) => setCurPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="newPwd">Mật khẩu mới</Label>
                    <Input
                      id="newPwd"
                      type="password"
                      value={nextPassword}
                      onChange={(e) => setNextPassword(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPwd">Xác nhận lại mật khẩu mới</Label>
                    <Input
                      id="confirmPwd"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" disabled={pwdLoading}>
                    {pwdLoading ? 'Đang lưu...' : 'Cập nhật mật khẩu'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* 2FA Setup Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Shield className="size-4 text-emerald-500" />
                  Xác thực 2 yếu tố (2FA TOTP)
                </CardTitle>
                <CardDescription>
                  Bảo vệ tài khoản với ứng dụng Google Authenticator hoặc Authy.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {user?.has_totp ? (
                  <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 text-sm flex items-center gap-2">
                    <CheckCircle className="size-5 shrink-0" />
                    <span>Tài khoản của bạn đã được bảo vệ bằng xác thực 2FA.</span>
                  </div>
                ) : twoFaSetupData ? (
                  <form onSubmit={handleVerify2Fa} className="space-y-4">
                    <div className="text-xs text-muted-foreground">
                      Quét mã QR bên dưới hoặc sao chép mã khóa bí mật vào ứng dụng:
                    </div>

                    <div className="p-2.5 bg-muted rounded font-mono text-xs break-all">
                      URI: <span>{twoFaSetupData.otpauth_uri}</span>
                    </div>

                    <div className="p-2.5 bg-muted rounded font-mono text-xs break-all">
                      Khóa bí mật: <span className="font-bold">{twoFaSetupData.secret}</span>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="totpIn">Nhập mã 6 chữ số từ ứng dụng</Label>
                      <Input
                        id="totpIn"
                        maxLength={6}
                        placeholder="123456"
                        value={twoFaCode}
                        onChange={(e) => setTwoFaCode(e.target.value)}
                        className="font-mono text-center tracking-widest text-lg"
                        required
                      />
                    </div>

                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setTwoFaSetupData(null)}
                      >
                        Huỷ
                      </Button>
                      <Button type="submit" disabled={twoFaLoading}>
                        Xác nhận bật 2FA
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div>
                    <p className="text-sm text-muted-foreground mb-4">
                      Bạn chưa kích hoạt 2FA. Hãy bật tính năng này để bảo vệ tài khoản khỏi truy cập trái phép.
                    </p>
                    <Button onClick={handleStart2FaSetup} disabled={twoFaLoading}>
                      Bắt đầu cài đặt 2FA
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Tab 2: Telegram Link */}
        <TabsContent value="telegram" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Send className="size-4 text-sky-500" />
                Liên kết tài khoản với Telegram Bot
              </CardTitle>
              <CardDescription>
                Nhận thông báo trực tiếp khi có đơn lỗi, team hết chỗ, hoặc thực hiện lệnh tra cứu nhanh qua Telegram.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 max-w-xl">
              <p className="text-sm text-muted-foreground">
                Nhấn nút bên dưới để tạo mã liên kết dùng 1 lần. Sau đó mở Telegram Bot của hệ thống và gửi lệnh theo cú pháp.
              </p>

              {telegramCode ? (
                <div className="p-4 rounded-lg bg-muted border space-y-3">
                  <div className="text-xs text-muted-foreground uppercase font-semibold">
                    Cú pháp gửi cho Bot:
                  </div>
                  <div className="p-3 bg-background rounded border font-mono text-base font-bold flex justify-between items-center">
                    <span>/link {telegramCode.code}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        navigator.clipboard.writeText(`/link ${telegramCode.code}`);
                        toast.success('Đã sao chép lệnh');
                      }}
                    >
                      <Copy className="size-4" />
                    </Button>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Mã có hiệu lực đến: {formatDateTime(telegramCode.expires_at)}
                  </div>
                </div>
              ) : null}

              <Button
                onClick={handleGenerateTelegramCode}
                disabled={telegramLinkMutation.isPending}
              >
                {telegramLinkMutation.isPending ? 'Đang tạo...' : 'Tạo mã liên kết Telegram'}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab 3: Users Management (Owner Only) */}
        {isOwner && (
          <TabsContent value="users" className="space-y-4">
            <DataGrid table={usersTable} recordCount={users.length} isLoading={usersLoading}>
              <Card className="border border-border shadow-xs">
                <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold">Danh Sách Quản Trị Viên</h3>
                    <p className="text-xs text-muted-foreground">
                      Mỗi tài khoản (trừ Admin chính) thuộc một shop và chỉ thấy dữ liệu của shop đó.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => refetchUsers()}
                      disabled={usersLoading}
                    >
                      <RefreshCw className={`size-4 mr-1.5 ${usersLoading ? 'animate-spin' : ''}`} />
                      Làm mới
                    </Button>

                    <Button size="sm" onClick={() => setCreateUserOpen(true)}>
                      <Plus className="size-4 mr-1.5" />
                      Thêm Người Dùng
                    </Button>
                  </div>
                </CardHeader>

                <CardTable>
                  <DataGridTable />
                </CardTable>

                <CardFooter className="py-3 px-6 border-t border-border">
                  <DataGridPagination />
                </CardFooter>
              </Card>
            </DataGrid>
          </TabsContent>
        )}

        {/* Tab 4: Audit Logs (Owner Only) */}
        {isOwner && (
          <TabsContent value="audit" className="space-y-4">
            <DataGrid table={auditTable} recordCount={auditLogs.length} isLoading={auditLoading}>
              <Card className="border border-border shadow-xs">
                <CardHeader className="py-4 px-6 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold">Nhật Ký Thao Tác (Audit Logs)</h3>
                    <p className="text-xs text-muted-foreground">
                      Ghi nhận mọi hành động thay đổi dữ liệu của quản trị viên và bot Telegram.
                    </p>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => refetchAudit()}
                    disabled={auditLoading}
                  >
                    <RefreshCw className={`size-4 mr-1.5 ${auditLoading ? 'animate-spin' : ''}`} />
                    Làm mới
                  </Button>
                </CardHeader>

                <CardTable>
                  <DataGridTable />
                </CardTable>

                <CardFooter className="py-3 px-6 border-t border-border">
                  <DataGridPagination />
                </CardFooter>
              </Card>
            </DataGrid>
          </TabsContent>
        )}
      </Tabs>

      {/* Create User Dialog */}
      <Dialog open={createUserOpen} onOpenChange={setCreateUserOpen}>
        <DialogContent>
          <form onSubmit={handleCreateUserSubmit}>
            <DialogHeader>
              <DialogTitle>Tạo Tài Khoản Quản Trị Viên</DialogTitle>
              <DialogDescription>
                Tạo tài khoản mới để đăng nhập vào trang quản trị Canva.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="uName">Tên đăng nhập</Label>
                <Input
                  id="uName"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="admin_operator"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="uPwd">Mật khẩu ban đầu</Label>
                <Input
                  id="uPwd"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Vai trò</Label>
                <RoleSelect value={newRole} onChange={setNewRole} roles={roles} />
              </div>

              {newRole !== SUPER_ADMIN_ROLE && (
                <div className="space-y-2">
                  <Label>Thuộc shop</Label>
                  <ShopSelect value={newShopId} onChange={setNewShopId} shops={activeShops} />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateUserOpen(false)}>
                Huỷ
              </Button>
              <Button type="submit" disabled={createUserMutation.isPending}>
                {createUserMutation.isPending ? 'Đang tạo...' : 'Tạo tài khoản'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Role / Shop Dialog */}
      <Dialog open={Boolean(editUser)} onOpenChange={(open) => !open && setEditUser(null)}>
        <DialogContent>
          <form onSubmit={handleEditUserSubmit}>
            <DialogHeader>
              <DialogTitle>Vai trò & shop · {editUser?.username}</DialogTitle>
              <DialogDescription>
                Tài khoản sẽ bị đăng xuất để áp dụng vai trò / shop mới.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label>Vai trò</Label>
                <RoleSelect value={editRole} onChange={setEditRole} roles={roles} />
              </div>
              {editRole !== SUPER_ADMIN_ROLE && (
                <div className="space-y-2">
                  <Label>Thuộc shop</Label>
                  <ShopSelect value={editShopId} onChange={setEditShopId} shops={activeShops} />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditUser(null)}>
                Huỷ
              </Button>
              <Button type="submit" disabled={updateUserMutation.isPending}>
                {updateUserMutation.isPending ? 'Đang lưu...' : 'Lưu'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Audit Detail Dialog */}
      <Dialog
        open={Boolean(viewingAudit)}
        onOpenChange={(open) => !open && setViewingAudit(null)}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              Chi tiết thao tác #{viewingAudit?.id}
            </DialogTitle>
            <DialogDescription>
              Người thực hiện: <span className="font-semibold text-foreground">{viewingAudit?.username}</span> (kênh {viewingAudit?.channel})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2 text-xs">
            <div className="flex justify-between border-b pb-1">
              <span className="text-muted-foreground">Hành động:</span>
              <span className="font-mono font-medium">{viewingAudit?.action}</span>
            </div>
            <div className="flex justify-between border-b pb-1">
              <span className="text-muted-foreground">Đối tượng:</span>
              <span className="font-mono">{viewingAudit?.target || '-'}</span>
            </div>
            <div className="flex justify-between border-b pb-1">
              <span className="text-muted-foreground">Thời gian:</span>
              <span>{formatDateTime(viewingAudit?.created_at)}</span>
            </div>
            <div className="space-y-1">
              <span className="text-muted-foreground">Dữ liệu payload:</span>
              <pre className="rounded bg-muted p-3 font-mono overflow-x-auto max-h-60 whitespace-pre-wrap">
                {viewingAudit?.payload_masked ?? '-'}
              </pre>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RoleSelect({
  value,
  onChange,
  roles,
}: {
  value: string;
  onChange: (v: string) => void;
  roles: { code: string; name: string; description?: string | null }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder="Chọn vai trò" />
      </SelectTrigger>
      <SelectContent>
        {roles.map((r) => (
          <SelectItem key={r.code} value={r.code}>
            {r.name}
            {r.description ? (
              <span className="text-muted-foreground"> — {r.description}</span>
            ) : null}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ShopSelect({
  value,
  onChange,
  shops,
}: {
  value: string;
  onChange: (v: string) => void;
  shops: { id: number; name: string; code: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder="Chọn shop" />
      </SelectTrigger>
      <SelectContent>
        {shops.map((s) => (
          <SelectItem key={s.id} value={String(s.id)}>
            {s.name} ({s.code})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

import { useAuth } from '@/auth/context/auth-context';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  CheckCircle2,
  KeyRound,
  LogOut,
  Mail,
  Shield,
  UserCheck,
  User as UserIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router';

export function DemoPage() {
  const { user, profile, logout } = useAuth();
  const navigate = useNavigate();

  const displayName =
    profile?.full_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split('@')[0] ||
    'Người dùng';
  const displayEmail = user?.email || 'N/A';
  const roleName = profile?.role_name || profile?.role || 'User';

  return (
    <div className="container mx-auto p-4 sm:p-6 lg:p-8 max-w-5xl space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-xl border border-border/60 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Badge variant="primary" appearance="light" className="text-xs">
                Authentication Template
              </Badge>
              <span className="flex items-center gap-1 text-xs text-emerald-600 font-medium dark:text-emerald-400">
                <CheckCircle2 className="size-3.5" /> Đã đăng nhập
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Xin chào, {displayName}! 👋
            </h1>
            <p className="text-sm text-muted-foreground">
              Bạn đã đăng nhập thành công vào hệ thống. Đây là trang demo mẫu sau khi xác thực.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/auth/reset-password')}
              className="gap-1.5"
            >
              <KeyRound className="size-4" />
              Đổi mật khẩu
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={logout}
              className="gap-1.5"
            >
              <LogOut className="size-4" />
              Đăng xuất
            </Button>
          </div>
        </div>
      </div>

      {/* Grid Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* User Profile Card */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <UserIcon className="size-4 text-primary" />
              Thông tin tài khoản
            </CardTitle>
            <CardDescription>
              Dữ liệu người dùng được nạp từ Supabase Auth & Profile
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-0 text-sm">
            <div className="flex items-center justify-between py-2 border-b border-border/40">
              <span className="text-muted-foreground flex items-center gap-2">
                <Mail className="size-4 text-muted-foreground" /> Email
              </span>
              <span className="font-medium text-foreground">{displayEmail}</span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40">
              <span className="text-muted-foreground flex items-center gap-2">
                <UserCheck className="size-4 text-muted-foreground" /> Tên hiển thị
              </span>
              <span className="font-medium text-foreground">{displayName}</span>
            </div>

            <div className="flex items-center justify-between py-2 border-b border-border/40">
              <span className="text-muted-foreground flex items-center gap-2">
                <Shield className="size-4 text-muted-foreground" /> Vai trò (Role)
              </span>
              <Badge variant="outline" className="font-medium">
                {roleName}
              </Badge>
            </div>

            <div className="flex items-center justify-between py-2">
              <span className="text-muted-foreground">User ID</span>
              <code className="text-xs bg-muted px-2 py-0.5 rounded font-mono max-w-[200px] truncate text-foreground">
                {user?.id || 'N/A'}
              </code>
            </div>
          </CardContent>
        </Card>

        {/* Template Overview Card */}
        <Card className="border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Shield className="size-4 text-emerald-500" />
              Cấu trúc Authentication
            </CardTitle>
            <CardDescription>
              Các tính năng xác thực tích hợp sẵn trong template này
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-0 text-sm">
            <div className="p-2.5 rounded-lg bg-muted/50 border border-border/40">
              <p className="font-medium text-foreground">🔐 Supabase Auth Provider</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Quản lý session, JWT token, tự động refresh token trong nền.
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-muted/50 border border-border/40">
              <p className="font-medium text-foreground">🛡️ Route Guards</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                <code>RequireAuth</code> bảo vệ các route riêng tư, <code>OnboardingGuard</code> hỗ trợ quy trình onboarding bắt buộc.
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-muted/50 border border-border/40">
              <p className="font-medium text-foreground">✨ Layout & Giao diện Metronic</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Header, Sidebar, Dark mode toggle, Dialogs được đóng gói đồng bộ.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}


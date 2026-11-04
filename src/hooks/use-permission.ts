import { useAuth } from '@/auth/context/auth-context';

// UI gates follow the permissions the admin API returns in /auth/me (role_permissions
// in the DB); the API enforces the same checks and the shop scope on every call.
export function usePermission() {
  const { user, can } = useAuth();
  const role = user?.role || 'viewer';

  const isOwner = role === 'owner';
  const canMutate =
    can('canva:invite_mutate') || can('canva:member_mutate') || can('canva:team_mutate');

  return {
    role,
    // Main admin: every shop, users, roles and team-to-shop assignment.
    isOwner,
    isOperator: canMutate,
    isViewer: Boolean(user),
    canRevealEmail: can('canva:email_reveal'),
    canMutate,
    canImportCookie: can('canva:admin_mutate'),
    canCreateTeam: can('canva:admin_mutate'),
    canManageUsers: can('users:manage'),
    canViewAudit: can('audit:read'),
    // Family Hub (enforced again by family-hub-api)
    canFamilyMutate: can('family:mutate'),
    canFamilySecret: can('family:secret'),
  };
}

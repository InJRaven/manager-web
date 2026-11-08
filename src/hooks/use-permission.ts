import { useAuth } from '@/auth/context/auth-context';

export function usePermission() {
  const { user } = useAuth();
  const role = user?.role || 'viewer';

  const isOwner = role === 'owner';
  const isOperator = role === 'operator' || isOwner;
  const isViewer = Boolean(user);

  return {
    role,
    isOwner,
    isOperator,
    isViewer,
    canRevealEmail: isOperator,
    canMutate: isOperator,
    canImportCookie: isOwner,
    canCreateTeam: isOwner,
    canManageUsers: isOwner,
    canViewAudit: isOwner,
    // Family Hub (enforced again by family-hub-api)
    canFamilyMutate: isOperator,
    canFamilySecret: isOwner,
  };
}


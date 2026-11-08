import { AuthRouting } from '@/auth/auth-routing';
import { OnboardingGuard } from '@/auth/components/onboarding-guard';
import { RequireAuth } from '@/auth/require-auth';
import { ErrorRouting } from '@/errors/error-routing';
import { Demo1Layout } from '@/layouts/demo1/layout';
import { Navigate, Route, Routes, useParams } from 'react-router';

// Canva Admin WebUI Pages
import { DashboardPage } from '@/pages/dashboard/dashboard-page';
import { TeamsPage } from '@/pages/teams/teams-page';
import { InvitesPage } from '@/pages/invites/invites-page';
import { ExpiringPage } from '@/pages/expiring/expiring-page';
import { EventsPage } from '@/pages/events/events-page';
import { SettingsPage } from '@/pages/settings/settings-page';

// Family Hub Pages (family-hub-api)
import { FamilyOverviewPage } from '@/pages/family/family-overview-page';
import { FamilyMembersPage } from '@/pages/family/family-members-page';
import { FamilyGroupsPage } from '@/pages/family/family-groups-page';
import { FamilyPaymentsPage } from '@/pages/family/family-payments-page';
import { FamilyBotPage } from '@/pages/family/family-bot-page';

function TeamRedirect() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/teams?teamId=${id}`} replace />;
}

export function AppRoutingSetup() {
  return (
    <Routes>
      <Route element={<RequireAuth />}>
        {/* Onboarding page redirects to root where modal is displayed */}
        <Route path="/auth/onboarding" element={<Navigate to="/" replace />} />

        {/* Protected Canva Admin routes wrapped in OnboardingGuard & Demo1Layout */}
        <Route element={<OnboardingGuard />}>
          <Route element={<Demo1Layout />}>
            <Route index element={<DashboardPage />} />
            <Route path="/" element={<DashboardPage />} />
            <Route path="/dashboard" element={<Navigate to="/" replace />} />
            <Route path="/teams" element={<TeamsPage />} />
            <Route path="/teams/:id" element={<TeamRedirect />} />
            <Route path="/invites" element={<InvitesPage />} />
            <Route path="/expiring" element={<ExpiringPage />} />
            <Route path="/accounts" element={<Navigate to="/teams" replace />} />
            <Route path="/events" element={<EventsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/family" element={<FamilyOverviewPage />} />
            <Route path="/family/members" element={<FamilyMembersPage />} />
            <Route path="/family/groups" element={<FamilyGroupsPage />} />
            <Route path="/family/payments" element={<FamilyPaymentsPage />} />
            <Route path="/family/bot" element={<FamilyBotPage />} />
          </Route>
        </Route>
      </Route>

      {/* Public error routes */}
      <Route path="error/*" element={<ErrorRouting />} />

      {/* Public auth routes (signin, signup, reset-password, callback, etc.) */}
      <Route path="auth/*" element={<AuthRouting />} />

      {/* Catch-all 404 fallback */}
      <Route path="*" element={<Navigate to="/error/404" replace />} />
    </Routes>
  );
}

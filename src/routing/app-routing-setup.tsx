import { AuthRouting } from '@/auth/auth-routing';
import { OnboardingGuard } from '@/auth/components/onboarding-guard';
import { RequireAuth } from '@/auth/require-auth';
import { DemoPage } from '@/demo/demo-page';
import { ErrorRouting } from '@/errors/error-routing';
import { Demo1Layout } from '@/layouts/demo1/layout';
import { Navigate, Route, Routes } from 'react-router';

export function AppRoutingSetup() {
  return (
    <Routes>
      <Route element={<RequireAuth />}>
        {/* Onboarding page redirects to root where modal is displayed */}
        <Route path="/auth/onboarding" element={<Navigate to="/" replace />} />

        {/* Protected routes wrapped in OnboardingGuard */}
        <Route element={<OnboardingGuard />}>
          <Route element={<Demo1Layout />}>
            <Route index element={<DemoPage />} />
            <Route path="/" element={<DemoPage />} />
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

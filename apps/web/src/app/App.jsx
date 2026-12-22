/**
 * App.jsx — Composition root: providers + route table.
 *
 * Pages are lazy (see routes.jsx); Suspense shows one loading state while a
 * section chunk loads.
 */

import { Suspense, lazy } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { FeedbackProvider } from './providers/FeedbackProvider.jsx';
import { AuthProvider, useAuth } from './providers/AuthProvider.jsx';
import { LabProvider } from './providers/LabProvider.jsx';
import AuthPage from '../features/auth/AuthPage.jsx';
const RoomPage = lazy(() => import('../features/online/RoomPage.jsx'));
const VerifyEmailPage = lazy(() => import('../features/auth/VerifyEmailPage.jsx'));
const ConfirmEmailPage = lazy(() => import('../features/auth/ConfirmEmailPage.jsx'));
const ForgotPasswordPage = lazy(() => import('../features/auth/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('../features/auth/ResetPasswordPage.jsx'));
const SharedGamePage = lazy(() => import('../features/social/SharedGamePage.jsx'));
const PublicProfilePage = lazy(() => import('../features/social/PublicProfilePage.jsx'));
import { LocaleProvider, useI18n } from '../shared/i18n/LocaleContext.jsx';
import AppLayout from './AppLayout.jsx';
import { SECTIONS } from './routes.jsx';
import { LoadingState } from '../shared/ui/feedback.jsx';
import { buttonVariants } from '@heroui/react';

export default function App() {
  return (
    <LocaleProvider>
      <FeedbackProvider>
        <AuthProvider>
        <LabProvider>
        <Routes>
          <Route path="/login" element={<AuthPage />} />
          <Route
            path="/verify-email"
            element={<Suspense fallback={<SectionFallback />}><VerifyEmailPage /></Suspense>}
          />
          <Route
            path="/confirm-email"
            element={<Suspense fallback={<SectionFallback />}><ConfirmEmailPage /></Suspense>}
          />
          <Route
            path="/forgot-password"
            element={<Suspense fallback={<SectionFallback />}><ForgotPasswordPage /></Suspense>}
          />
          <Route
            path="/reset-password"
            element={<Suspense fallback={<SectionFallback />}><ResetPasswordPage /></Suspense>}
          />
          <Route
            path="/play/room/:code"
            element={
              <Suspense fallback={<SectionFallback />}>
                <RoomPage />
              </Suspense>
            }
          />
          <Route
            path="/g/:token"
            element={
              <Suspense fallback={<SectionFallback />}>
                <SharedGamePage />
              </Suspense>
            }
          />
          <Route
            path="/u/:handle"
            element={
              <Suspense fallback={<SectionFallback />}>
                <PublicProfilePage />
              </Suspense>
            }
          />
          <Route element={<AppLayout />}>
            {SECTIONS.map(section => {
              const Page = section.element;
              const page = (
                <Suspense fallback={<SectionFallback />}>
                  <Page />
                </Suspense>
              );
              return (
                <Route
                  key={section.id}
                  path={section.path}
                  element={section.adminOnly ? <AdminOnly>{page}</AdminOnly> : page}
                />
              );
            })}
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
        </LabProvider>
        </AuthProvider>
      </FeedbackProvider>
    </LocaleProvider>
  );
}

function SectionFallback() {
  const { t } = useI18n();
  return <LoadingState label={t('common.loadingSection')} />;
}

/**
 * Gate for staff-only pages. Guests go to the sign-in page (and come back here
 * after signing in); signed-in players who are not admins go to the dashboard.
 * The role comes from the server session payload, never from local storage.
 */
function AdminOnly({ children }) {
  const { t } = useI18n();
  const { status, user } = useAuth();
  if (status === 'loading') return <SectionFallback />;
  if (status !== 'authed') return <Navigate to="/login?next=/admin" replace />;
  if (user?.role !== 'admin' && user?.role !== 'super_admin') {
    return <Navigate to="/" replace />;
  }
  return children;
}

function NotFound() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-lg py-10 text-center">
      <h2 className="text-2xl font-extrabold">{t('app.notFoundTitle')}</h2>
      <p className="mt-2 text-sm text-muted">{t('app.notFoundText')}</p>
      <div className="mt-4 flex justify-center">
        <Link className={buttonVariants({ variant: 'primary' })} to="/">
          {t('app.notFoundBack')}
        </Link>
      </div>
    </div>
  );
}

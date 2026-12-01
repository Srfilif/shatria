/**
 * App.jsx — Composition root: providers + route table.
 *
 * Pages are lazy (see routes.jsx); Suspense shows one loading state while a
 * section chunk loads.
 */

import { Suspense, lazy } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import { FeedbackProvider } from './providers/FeedbackProvider.jsx';
import { AuthProvider } from './providers/AuthProvider.jsx';
import { LabProvider } from './providers/LabProvider.jsx';
import AuthPage from '../features/auth/AuthPage.jsx';
const RoomPage = lazy(() => import('../features/online/RoomPage.jsx'));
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
              return (
                <Route
                  key={section.id}
                  path={section.path}
                  element={
                    <Suspense fallback={<SectionFallback />}>
                      <Page />
                    </Suspense>
                  }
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

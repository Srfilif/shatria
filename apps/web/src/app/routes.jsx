/**
 * routes.jsx — Single source of truth for sections, URLs and navigation groups.
 *
 * Section ids are historic (stored in profiles, tests and docs); the public
 * URLs are stable human-readable paths served by React Router. Pages load
 * lazily so the first paint only ships the shell + dashboard.
 */

import { lazy } from 'react';

const DashboardPage = lazy(() => import('../features/dashboard/DashboardPage.jsx'));
const AcademyPage = lazy(() => import('../features/academy/AcademyPage.jsx'));
const TacticsPage = lazy(() => import('../features/tactics/TacticsPage.jsx'));
const PlayPage = lazy(() => import('../features/play/PlayPage.jsx'));
const AnalysisPage = lazy(() => import('../features/analysis/AnalysisPage.jsx'));
const OnlinePage = lazy(() => import('../features/online/OnlinePage.jsx'));
const FriendsPage = lazy(() => import('../features/friends/FriendsPage.jsx'));
const ProfilePage = lazy(() => import('../features/profile/ProfilePage.jsx'));
const ShopPage = lazy(() => import('../features/shop/ShopPage.jsx'));
const LessonsPage = lazy(() => import('../features/lessons/LessonsPage.jsx'));
const AiLabPage = lazy(() => import('../features/ai-lab/AiLabPage.jsx'));
const TrainingPage = lazy(() => import('../features/training/TrainingPage.jsx'));
const NetworkPage = lazy(() => import('../features/network/NetworkPage.jsx'));
const StatisticsPage = lazy(() => import('../features/statistics/StatisticsPage.jsx'));
const ExperimentsPage = lazy(() => import('../features/experiments/ExperimentsPage.jsx'));
const ArenaPage = lazy(() => import('../features/arena/ArenaPage.jsx'));
const BrainPage = lazy(() => import('../features/brain/BrainPage.jsx'));
const AdminPage = lazy(() => import('../features/admin/AdminPage.jsx'));

export const SECTIONS = [
  { id: 'dashboard', path: '/', icon: '🏠', labelKey: 'nav.dashboard', group: 'learn', element: DashboardPage },
  { id: 'academy', path: '/academy', icon: '📚', labelKey: 'nav.academy', group: 'learn', element: AcademyPage },
  { id: 'tactics', path: '/tactics', icon: '🎯', labelKey: 'nav.tactics', group: 'learn', element: TacticsPage },
  { id: 'chess', path: '/play', icon: '♟️', labelKey: 'nav.play', group: 'learn', element: PlayPage },
  { id: 'analysis', path: '/analysis', icon: '📈', labelKey: 'nav.analysis', group: 'learn', element: AnalysisPage },
  { id: 'shop', path: '/shop', icon: '🛍️', labelKey: 'nav.shop', group: 'learn', element: ShopPage },
  { id: 'online', path: '/online', icon: '⚔️', labelKey: 'nav.online', group: 'learn', element: OnlinePage },
  { id: 'friends', path: '/friends', icon: '🤝', labelKey: 'nav.friends', group: 'learn', element: FriendsPage },
  { id: 'profile', path: '/profile', icon: '👤', labelKey: 'nav.profile', group: 'learn', element: ProfilePage },

  { id: 'learn', path: '/lessons', icon: '🧑‍🏫', labelKey: 'nav.lessons', group: 'ailab', element: LessonsPage },
  { id: 'ai-lab', path: '/ai-lab', icon: '🧠', labelKey: 'nav.ailab', group: 'ailab', element: AiLabPage },
  { id: 'training', path: '/training', icon: '📊', labelKey: 'nav.training', group: 'ailab', element: TrainingPage },
  { id: 'network', path: '/network', icon: '🧬', labelKey: 'nav.network', group: 'ailab', element: NetworkPage },
  { id: 'statistics', path: '/statistics', icon: '📉', labelKey: 'nav.statistics', group: 'ailab', element: StatisticsPage },
  { id: 'experiments', path: '/experiments', icon: '🧪', labelKey: 'nav.experiments', group: 'ailab', element: ExperimentsPage },
  { id: 'arena', path: '/arena', icon: '🏟️', labelKey: 'nav.arena', group: 'ailab', element: ArenaPage },
  { id: 'brain', path: '/brain', icon: '🫀', labelKey: 'nav.brain', group: 'ailab', element: BrainPage },

  // `adminOnly` hides the section from the navigation and gates its route: the
  // page is for staff, not for every visitor who signs up.
  { id: 'admin', path: '/admin', icon: '🛠️', labelKey: 'nav.admin', group: 'manage', element: AdminPage, adminOnly: true },
];

export const NAV_GROUPS = ['learn', 'ailab', 'manage'];

export function pathFor(sectionId) {
  return SECTIONS.find(section => section.id === sectionId)?.path ?? '/';
}

export function sectionForPath(pathname) {
  if (pathname === '/') return SECTIONS[0];
  return SECTIONS.find(section => section.path !== '/' && pathname.startsWith(section.path)) ?? SECTIONS[0];
}

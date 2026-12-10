import { createBrowserRouter } from 'react-router';
import { DashboardPage } from '@/pages/dashboard';
import { StudentsPage } from '@/pages/students';
import { SectionPage } from '@/pages/section';
import { navigation } from '@/shared/config/navigation';
import { CabinetLayout } from './layout/cabinet-layout';

export const router = createBrowserRouter([
  { path: '/admin', lazy: async () => ({ Component: (await import('@/pages/admin')).AdminPage }) },
  {
    element: <CabinetLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: '/students', element: <StudentsPage /> },
      { path: '/schedule', lazy: async () => ({ Component: (await import('@/pages/schedule')).SchedulePage }) },
      ...navigation.slice(1).filter(({ path }) => path !== '/students' && path !== '/schedule').map(({ path, label }) => ({ path, element: <SectionPage title={label} path={path} /> })),
      { path: '*', element: <SectionPage title="Страница не найдена" /> },
    ],
  },
]);

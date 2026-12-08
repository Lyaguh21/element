import { createBrowserRouter } from 'react-router';
import { DashboardPage } from '@/pages/dashboard';
import { SectionPage } from '@/pages/section';
import { navigation } from '@/shared/config/navigation';
import { CabinetLayout } from './layout/cabinet-layout';

export const router = createBrowserRouter([
  {
    element: <CabinetLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      ...navigation.slice(1).map(({ path, label }) => ({ path, element: <SectionPage title={label} path={path} /> })),
      { path: '*', element: <SectionPage title="Страница не найдена" /> },
    ],
  },
]);

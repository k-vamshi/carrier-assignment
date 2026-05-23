import { createBrowserRouter } from 'react-router-dom';

import { AppShell } from './components/AppShell';
import { DeviceDetailPage } from './pages/DeviceDetailPage';
import { DeviceListPage } from './pages/DeviceListPage';
import { MetricsRawPage } from './pages/MetricsRawPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <DeviceListPage />,
      },
      {
        path: 'devices/:deviceId',
        element: <DeviceDetailPage />,
      },
      {
        path: 'devices/:deviceId/readings',
        element: <MetricsRawPage />,
      },
    ],
  },
]);

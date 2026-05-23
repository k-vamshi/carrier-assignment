import React from 'react';
import ReactDOM from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router-dom';

import { TelemetryProvider } from './context/TelemetryProvider';
import { router } from './router';
import './styles.css';

const queryClient = new QueryClient();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <TelemetryProvider>
        <RouterProvider router={router} />
      </TelemetryProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);

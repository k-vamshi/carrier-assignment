import { Outlet } from 'react-router-dom';

export function AppShell() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-gradient-to-br from-slate-50 via-blue-50 to-slate-100 text-slate-900">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(229,231,235,0.3),rgba(255,255,255,0))]" />
      <div className="relative mx-auto max-w-7xl px-4 py-4 md:px-8 md:py-6">
        <Outlet />
      </div>
    </main>
  );
}

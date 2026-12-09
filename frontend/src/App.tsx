import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { MarketplaceProvider } from './context/MarketplaceContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PropertyDetailSkeleton, ToastContainer } from './components/StateViews';
import { HomePage } from './pages/HomePage';
import { BuyPage } from './pages/BuyPage';
import { SearchPage } from './pages/SearchPage';
import { PropertyDetailsPage } from './pages/PropertyDetailsPage';
import { MapSearchPage } from './pages/MapSearchPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { LoginPage } from './pages/LoginPage';
import { RegistrationPage } from './pages/RegistrationPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { useAuth } from './context/AuthContext';
import { UserRole } from './types';

const BuyerDashboardPage = lazy(() =>
  import('./pages/dashboards/BuyerDashboardPage').then((m) => ({ default: m.BuyerDashboardPage }))
);
const SellerDashboardPage = lazy(() =>
  import('./pages/dashboards/SellerDashboardPage').then((m) => ({ default: m.SellerDashboardPage }))
);
const AgentDashboardPage = lazy(() =>
  import('./pages/dashboards/AgentDashboardPage').then((m) => ({ default: m.AgentDashboardPage }))
);
const EmployeeDashboardPage = lazy(() =>
  import('./pages/dashboards/EmployeeDashboardPage').then((m) => ({
    default: m.EmployeeDashboardPage,
  }))
);
const AdminDashboardPage = lazy(() =>
  import('./pages/dashboards/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const ProtectedDashboard: React.FC<{
  role: UserRole;
  children: React.ReactNode;
}> = ({ role, children }) => {
  const { user, isAuthLoading } = useAuth();
  if (isAuthLoading) return <PropertyDetailSkeleton />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={`/dashboard/${user.role}`} replace />;
  return <>{children}</>;
};

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [pathname]);
  return null;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MarketplaceProvider>
          <BrowserRouter>
            <ScrollToTop />
            <div className="flex min-h-screen flex-col bg-[#F8F7F4] text-[#202321]">
              <Navbar />
              <main className="flex-1">
                <Suspense fallback={<PropertyDetailSkeleton />}>
                  <Routes>
                    {/* 9 Public Pages */}
                    <Route path="/" element={<HomePage />} />
                    <Route path="/buy" element={<BuyPage />} />
                    <Route path="/search" element={<SearchPage />} />
                    <Route path="/properties/:id" element={<PropertyDetailsPage />} />
                    <Route path="/map" element={<MapSearchPage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegistrationPage />} />

                    {/* 5 Role Dashboards */}
                    <Route
                      path="/dashboard/buyer"
                      element={<ProtectedDashboard role="buyer"><BuyerDashboardPage /></ProtectedDashboard>}
                    />
                    <Route
                      path="/dashboard/seller"
                      element={<ProtectedDashboard role="seller"><SellerDashboardPage /></ProtectedDashboard>}
                    />
                    <Route
                      path="/dashboard/agent"
                      element={<ProtectedDashboard role="agent"><AgentDashboardPage /></ProtectedDashboard>}
                    />
                    <Route
                      path="/dashboard/employee"
                      element={<ProtectedDashboard role="employee"><EmployeeDashboardPage /></ProtectedDashboard>}
                    />
                    <Route
                      path="/dashboard/admin"
                      element={<ProtectedDashboard role="admin"><AdminDashboardPage /></ProtectedDashboard>}
                    />

                    <Route path="*" element={<NotFoundPage />} />
                  </Routes>
                </Suspense>
              </main>
              <Footer />
              <ToastContainer />
            </div>
          </BrowserRouter>
        </MarketplaceProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;

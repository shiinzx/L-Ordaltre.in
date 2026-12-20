import { Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { UiFeedbackProvider } from './context/UiFeedbackContext';
import LandingPage from './pages/LandingPage';
import TutorialPage from './pages/TutorialPage';
import DashboardLayout from './pages/DashboardLayout';
import Overview from './pages/dashboard/Overview';
import EventManager from './pages/dashboard/EventManager';
import StaffManager from './pages/dashboard/StaffManager';
import BillingPage from './pages/dashboard/BillingPage';
import SettingsPage from './pages/dashboard/SettingsPage';
import CustomerManager from './pages/dashboard/CustomerManager';

// New Pages
import AdminLogin from './pages/admin/AdminLogin';
import AdminDashboard from './pages/admin/AdminDashboard';
import TenantLogin from './pages/public/TenantLogin';
import PublicEventPage from './pages/public/PublicEventPage';
import BuyerETicketPortal from './pages/public/BuyerETicketPortal';
import PaymentFinishPage from './pages/public/PaymentFinishPage';
import CustomerCallback from './pages/public/CustomerCallback';

// Protected route wrapper for Tenant Dashboard
function ProtectedRoute({ children }) {
  const { isAuthenticated, tenant, loading } = useAuth();
  if (loading) return null;
  if (!isAuthenticated || !tenant) return <Navigate to="/login" replace />;
  return children;
}

// Protected route wrapper for Super Admin Dashboard
function AdminProtectedRoute({ children }) {
  const adminToken = localStorage.getItem('lordaltren-admin-token');
  if (!adminToken) return <Navigate to="/admin/login" replace />;
  return children;
}

function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        <UiFeedbackProvider>
        <Routes>
          {/* Public Landing & Documentation */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/tutorial" element={<TutorialPage />} />
          <Route path="/panduan" element={<TutorialPage />} />

          {/* Tenant Login Portal */}
          <Route path="/login" element={<TenantLogin />} />

          {/* Super Admin Portal */}
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route path="/admin" element={
            <AdminProtectedRoute>
              <AdminDashboard />
            </AdminProtectedRoute>
          } />

          {/* Public Buyer Flow & Dynamic Routing Engine (ANDI) */}
          <Route path="/tiket" element={<PublicEventPage />} />
          <Route path="/events" element={<Navigate to="/tiket" replace />} />
          <Route path="/event/:eventId" element={<PublicEventPage />} />
          <Route path="/events/:eventId" element={<PublicEventPage />} />
          <Route path="/explore" element={<Navigate to="/#events" replace />} />
          <Route path="/t/:domain" element={<PublicEventPage />} />
          <Route path="/auth/customer/callback" element={<CustomerCallback />} />
          <Route path="/e-ticket/:qrCodeHash" element={<BuyerETicketPortal />} />
          <Route path="/ticket/:qrCodeHash" element={<BuyerETicketPortal />} />
          <Route path="/payment-finish" element={<PaymentFinishPage />} />

          {/* Tenant Dashboard Routes (Protected) */}
          <Route path="/dashboard" element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }>
            <Route index element={<Overview />} />
            <Route path="events" element={<EventManager />} />
            <Route path="customers" element={<CustomerManager />} />
            <Route path="staff" element={<StaffManager />} />
            <Route path="billing" element={<BillingPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          {/* Catch-all fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </UiFeedbackProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}

export default App;

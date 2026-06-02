import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { authAPI } from './services/api';
import type { User } from './types';
import Layout from './components/Layout';
import Home from './pages/Home';
import DashboardGallery from './pages/DashboardGallery';
import PulseGallery from './pages/PulseGallery';
import DashboardView from './pages/DashboardView';
import AdminSAML from './pages/admin/AdminSAML';
import AdminTableauUAT from './pages/admin/AdminTableauUAT';
import AdminUsers from './pages/admin/AdminUsers';
import AdminPassword from './pages/admin/AdminPassword';
import AdminEncryptionKey from './pages/admin/AdminEncryptionKey';
import AdminPortalSettings from './pages/admin/AdminPortalSettings';
import AdminLogin from './pages/AdminLogin';
import LoginPage from './pages/LoginPage';
import AccessDenied from './pages/AccessDenied';

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const response = await authAPI.getCurrentUser();
      setUser(response.data.user);
    } catch (error) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl text-gray-600">Loading...</div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      {!user ? (
        <Routes>
          <Route path="/admin-login" element={<AdminLogin />} />
          <Route path="/access-denied" element={<AccessDenied />} />
          <Route path="*" element={<LoginPage />} />
        </Routes>
      ) : (
        <Layout user={user}>
          <Routes>
            <Route path="/" element={<Home user={user} />} />
            <Route path="/gallery" element={<DashboardGallery />} />
            <Route path="/pulse-gallery" element={<PulseGallery />} />
            <Route path="/dashboard/:siteName/:podName/:workbookId/:viewContentUrl" element={<DashboardView />} />

            {/* Admin Routes */}
            {user.is_admin && (
              <>
                <Route path="/admin/encryption-key" element={<AdminEncryptionKey />} />
                <Route path="/admin/saml" element={<AdminSAML />} />
                <Route path="/admin/tableau" element={<AdminTableauUAT />} />
                <Route path="/admin/users" element={<AdminUsers />} />
                <Route path="/admin/password" element={<AdminPassword />} />
                <Route path="/admin/portal-settings" element={<AdminPortalSettings />} />
              </>
            )}

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      )}
    </BrowserRouter>
  );
}

export default App;

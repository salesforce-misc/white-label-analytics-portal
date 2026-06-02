import { Link, useLocation } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import type { User } from '../types';
import { authAPI } from '../services/api';

interface LayoutProps {
  user: User;
  children: React.ReactNode;
}

interface PortalSettings {
  portal_title: string;
  logo_type: 'none' | 'base64' | 'url';
  logo_data: string | null;
  footer_text: string;
}

const ChevronDown = () => (
  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
  </svg>
);

const BarChartIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);

const PulseIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
  </svg>
);

const HomeIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
  </svg>
);

const AdminIcon = () => (
  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

export default function Layout({ user, children }: LayoutProps) {
  const location = useLocation();
  const [portalSettings, setPortalSettings] = useState<PortalSettings>({
    portal_title: 'Analytics Portal',
    logo_type: 'none',
    logo_data: null,
    footer_text: '© 2024 Analytics Portal. All rights reserved.',
  });
  const [adminMenuOpen, setAdminMenuOpen] = useState(false);
  const adminMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadPortalSettings();
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (adminMenuRef.current && !adminMenuRef.current.contains(e.target as Node)) {
        setAdminMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadPortalSettings = async () => {
    try {
      const response = await axios.get('/api/portal-settings/public');
      setPortalSettings(response.data);
      document.title = response.data.portal_title || 'Analytics Portal';
    } catch {
      // Use defaults on error
    }
  };

  const isActive = (path: string) => location.pathname === path;
  const isAdminActive = () => location.pathname.startsWith('/admin');

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <header
        className="sticky top-0 z-50"
        style={{
          background: 'linear-gradient(135deg, #0C1A2E 0%, #1A3050 100%)',
          boxShadow: '0 1px 0 rgba(255,255,255,0.06), 0 4px 20px rgba(6,13,26,0.35)',
        }}
      >
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14">

            {/* Left: Logo + Nav */}
            <div className="flex items-center gap-8">
              {/* Brand */}
              <Link to="/" className="flex items-center gap-2.5 group">
                {portalSettings.logo_type !== 'none' && portalSettings.logo_data ? (
                  <img
                    src={portalSettings.logo_data}
                    alt={portalSettings.portal_title}
                    className="h-7 w-auto object-contain"
                  />
                ) : (
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ background: 'linear-gradient(135deg, #1A7AFF 0%, #0066FF 100%)' }}
                  >
                    <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                  </div>
                )}
                <span
                  className="text-white font-semibold text-[15px] tracking-tight group-hover:text-white/90 transition-colors"
                  style={{ fontFamily: 'Syne, sans-serif' }}
                >
                  {portalSettings.portal_title}
                </span>
              </Link>

              {/* Divider */}
              <div className="h-5 w-px bg-white/10 hidden md:block" />

              {/* Nav */}
              <nav className="hidden md:flex items-center gap-1">
                <Link
                  to="/"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-150 ${
                    isActive('/') ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white hover:bg-white/10'
                  }`}
                  style={{ fontFamily: 'DM Sans, sans-serif' }}
                >
                  <HomeIcon />
                  Home
                </Link>
                <Link
                  to="/gallery"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-150 ${
                    isActive('/gallery') ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white hover:bg-white/10'
                  }`}
                  style={{ fontFamily: 'DM Sans, sans-serif' }}
                >
                  <BarChartIcon />
                  Dashboards
                </Link>
                <Link
                  to="/pulse-gallery"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-150 ${
                    isActive('/pulse-gallery') ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white hover:bg-white/10'
                  }`}
                  style={{ fontFamily: 'DM Sans, sans-serif' }}
                >
                  <PulseIcon />
                  Pulse
                </Link>

                {user.is_admin && (
                  <div className="relative" ref={adminMenuRef}>
                    <button
                      onClick={() => setAdminMenuOpen(v => !v)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-150 ${
                        isAdminActive() || adminMenuOpen ? 'bg-white/15 text-white' : 'text-white/60 hover:text-white hover:bg-white/10'
                      }`}
                      style={{ fontFamily: 'DM Sans, sans-serif' }}
                    >
                      <AdminIcon />
                      Admin
                      <span className={`transition-transform duration-200 ${adminMenuOpen ? 'rotate-180' : ''}`}>
                        <ChevronDown />
                      </span>
                    </button>

                    {adminMenuOpen && (
                      <div
                        className="absolute left-0 top-full mt-2 w-56 rounded-xl overflow-hidden z-50"
                        style={{
                          background: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          boxShadow: '0 10px 40px -8px rgba(12, 26, 46, 0.18), 0 4px 12px rgba(12, 26, 46, 0.08)',
                        }}
                      >
                        <div className="p-1.5">
                          <div className="px-3 py-2 mb-1">
                            <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                              Administration
                            </span>
                          </div>
                          {[
                            { to: '/admin/encryption-key', label: 'Encryption Key', icon: '🔐' },
                            { to: '/admin/saml', label: 'SAML Settings', icon: '🔑' },
                            { to: '/admin/tableau', label: 'Tableau Settings', icon: '📊' },
                            { to: '/admin/users', label: 'Users', icon: '👥' },
                            { to: '/admin/portal-settings', label: 'Portal Settings', icon: '🎨' },
                          ].map(item => (
                            <Link
                              key={item.to}
                              to={item.to}
                              onClick={() => setAdminMenuOpen(false)}
                              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                                isActive(item.to)
                                  ? 'bg-electric-100 text-electric-600'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                              style={{ fontFamily: 'DM Sans, sans-serif' }}
                            >
                              <span className="text-base leading-none">{item.icon}</span>
                              {item.label}
                            </Link>
                          ))}
                          <div className="my-1 border-t border-slate-100" />
                          <Link
                            to="/admin/password"
                            onClick={() => setAdminMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                            style={{ fontFamily: 'DM Sans, sans-serif' }}
                          >
                            <span className="text-base leading-none">🔒</span>
                            Change Password
                          </Link>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </nav>
            </div>

            {/* Right: User info + logout */}
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2.5">
                <div
                  className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold text-white flex-shrink-0"
                  style={{ background: 'linear-gradient(135deg, #1A7AFF 0%, #0066FF 100%)' }}
                >
                  {user.email?.charAt(0).toUpperCase() || 'U'}
                </div>
                <div className="text-right">
                  <div
                    className="text-xs font-medium text-white/90 max-w-[160px] truncate"
                    style={{ fontFamily: 'DM Sans, sans-serif' }}
                  >
                    {user.email}
                  </div>
                  <div
                    className="text-[10px] text-white/40 capitalize"
                    style={{ fontFamily: 'DM Sans, sans-serif' }}
                  >
                    {user.role}
                  </div>
                </div>
              </div>

              <div className="h-4 w-px bg-white/10" />

              <button
                onClick={() => authAPI.logout()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-white/60 hover:text-white hover:bg-white/10 transition-all duration-150"
                style={{ fontFamily: 'DM Sans, sans-serif' }}
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
                Sign out
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {children}
      </main>

      {/* Footer */}
      <footer className="bg-white border-t border-slate-100 py-4">
        <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          <span
            className="text-xs text-slate-400"
            style={{ fontFamily: 'DM Sans, sans-serif' }}
          >
            {portalSettings.footer_text}
          </span>
          <div className="flex items-center gap-1">
            <div
              className="w-4 h-4 rounded flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg, #1A7AFF 0%, #0066FF 100%)' }}
            >
              <svg className="w-2.5 h-2.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <span
              className="text-xs font-semibold text-slate-500"
              style={{ fontFamily: 'Syne, sans-serif' }}
            >
              Powered by Tableau
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

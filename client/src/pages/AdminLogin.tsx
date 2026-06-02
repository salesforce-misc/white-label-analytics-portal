import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { authAPI } from '../services/api';

interface PortalSettings {
  portal_title: string;
  logo_type: 'none' | 'base64' | 'url';
  logo_data: string | null;
  footer_text: string;
}

export default function AdminLogin() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const [portalSettings, setPortalSettings] = useState<PortalSettings>({
    portal_title: 'Analytics Portal',
    logo_type: 'none',
    logo_data: null,
    footer_text: '© 2024 Analytics Portal. All rights reserved.',
  });

  useEffect(() => {
    loadPortalSettings();
  }, []);

  const loadPortalSettings = async () => {
    try {
      const response = await axios.get('/api/portal-settings/public');
      setPortalSettings(response.data);
      document.title = `${response.data.portal_title} — Admin Login`;
    } catch {
      // Use defaults on error
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await authAPI.adminLogin(password);
      if (response.data.success) {
        navigate('/');
        window.location.reload();
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-6"
      style={{ background: 'linear-gradient(150deg, #060D1A 0%, #0C1A2E 50%, #122338 100%)' }}
    >
      {/* Background grid */}
      <div
        className="fixed inset-0 opacity-[0.03] pointer-events-none"
        style={{
          backgroundImage: `
            linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px),
            linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)
          `,
          backgroundSize: '64px 64px',
        }}
      />

      {/* Glow */}
      <div
        className="fixed top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(0,102,255,0.08) 0%, transparent 65%)' }}
      />

      <div className="relative z-10 w-full max-w-[380px]">
        {/* Brand */}
        <div className="text-center mb-10">
          <div className="flex justify-center mb-4">
            {portalSettings.logo_type !== 'none' && portalSettings.logo_data ? (
              <img
                src={portalSettings.logo_data}
                alt={portalSettings.portal_title}
                className="h-10 w-auto object-contain brightness-0 invert"
              />
            ) : (
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center"
                style={{ background: 'linear-gradient(135deg, #1A7AFF 0%, #0066FF 100%)', boxShadow: '0 8px 24px rgba(0,102,255,0.40)' }}
              >
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
            )}
          </div>
          <h1
            className="text-2xl font-bold text-white mb-1"
            style={{ fontFamily: 'Syne, sans-serif', letterSpacing: '-0.02em' }}
          >
            {portalSettings.portal_title}
          </h1>
          <div className="flex items-center justify-center gap-2">
            <div className="w-4 h-px bg-white/20" />
            <span
              className="text-xs font-semibold uppercase tracking-widest text-white/40"
              style={{ fontFamily: 'DM Sans, sans-serif' }}
            >
              Administrator Access
            </span>
            <div className="w-4 h-px bg-white/20" />
          </div>
        </div>

        {/* Card */}
        <div
          className="rounded-2xl overflow-hidden"
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.10)',
            backdropFilter: 'blur(20px)',
            boxShadow: '0 20px 60px rgba(6,13,26,0.50)',
          }}
        >
          <form onSubmit={handleSubmit} className="p-8 space-y-5">
            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold uppercase tracking-wider mb-2"
                style={{ fontFamily: 'DM Sans, sans-serif', color: 'rgba(255,255,255,0.50)' }}
              >
                Admin Password
              </label>
              <input
                type="password"
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 rounded-xl text-sm text-white placeholder-white/25 transition-all duration-150"
                style={{
                  background: 'rgba(255,255,255,0.07)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  outline: 'none',
                  fontFamily: 'DM Sans, sans-serif',
                }}
                onFocus={e => {
                  e.currentTarget.style.border = '1px solid rgba(26,122,255,0.60)';
                  e.currentTarget.style.boxShadow = '0 0 0 3px rgba(0,102,255,0.15)';
                }}
                onBlur={e => {
                  e.currentTarget.style.border = '1px solid rgba(255,255,255,0.12)';
                  e.currentTarget.style.boxShadow = 'none';
                }}
                placeholder="Enter admin password"
                required
                autoFocus
              />
            </div>

            {error && (
              <div
                className="flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm"
                style={{
                  background: 'rgba(244, 63, 94, 0.12)',
                  border: '1px solid rgba(244, 63, 94, 0.25)',
                  color: '#FCA5A5',
                  fontFamily: 'DM Sans, sans-serif',
                }}
              >
                <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z" clipRule="evenodd" />
                </svg>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl font-semibold text-sm text-white transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
              style={{
                background: loading ? 'rgba(26,122,255,0.5)' : 'linear-gradient(135deg, #1A7AFF 0%, #0066FF 100%)',
                boxShadow: loading ? 'none' : '0 4px 16px rgba(0, 102, 255, 0.35)',
                fontFamily: 'DM Sans, sans-serif',
              }}
              onMouseEnter={e => {
                if (!loading) {
                  (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 8px 24px rgba(0, 102, 255, 0.50)';
                  (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-1px)';
                }
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 4px 16px rgba(0, 102, 255, 0.35)';
                (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)';
              }}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  Verifying...
                </span>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div
            className="px-8 py-4 flex items-center justify-center gap-2"
            style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
          >
            <svg className="w-3.5 h-3.5" style={{ color: 'rgba(255,255,255,0.25)' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
            <span
              className="text-xs"
              style={{ color: 'rgba(255,255,255,0.25)', fontFamily: 'DM Sans, sans-serif' }}
            >
              Protected administrative area
            </span>
          </div>
        </div>

        <p
          className="text-center text-xs mt-6"
          style={{ color: 'rgba(255,255,255,0.20)', fontFamily: 'DM Sans, sans-serif' }}
        >
          {portalSettings.footer_text}
        </p>
      </div>
    </div>
  );
}

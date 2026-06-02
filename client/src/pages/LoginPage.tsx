import { useState, useEffect } from 'react';
import axios from 'axios';
import { authAPI } from '../services/api';

interface PortalSettings {
  portal_title: string;
  logo_type: 'none' | 'base64' | 'url';
  logo_data: string | null;
  footer_text: string;
}

const features = [
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
      </svg>
    ),
    title: 'Unified Dashboard Access',
    description: 'Browse and embed Tableau dashboards across all your sites in one place.',
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      </svg>
    ),
    title: 'Tableau Pulse Metrics',
    description: 'Subscribe to live metrics and surface key KPIs directly in your feed.',
  },
  {
    icon: (
      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
      </svg>
    ),
    title: 'Personalized Favorites',
    description: 'Pin your most-used dashboards and metrics for instant access.',
  },
];

export default function LoginPage() {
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
      document.title = response.data.portal_title || 'Analytics Portal';
    } catch {
      // Use defaults on error
    }
  };

  return (
    <div className="min-h-screen flex" style={{ background: '#F8FAFC' }}>

      {/* Left panel — dark navy brand area */}
      <div
        className="hidden lg:flex lg:w-[52%] flex-col justify-between p-12 relative overflow-hidden"
        style={{ background: 'linear-gradient(150deg, #0C1A2E 0%, #1A3050 60%, #234068 100%)' }}
      >
        {/* Decorative grid */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(255,255,255,0.8) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,0.8) 1px, transparent 1px)
            `,
            backgroundSize: '48px 48px',
          }}
        />

        {/* Glow orbs */}
        <div
          className="absolute top-1/4 right-0 w-80 h-80 rounded-full opacity-10 blur-3xl"
          style={{ background: 'radial-gradient(circle, #0066FF 0%, transparent 70%)' }}
        />
        <div
          className="absolute bottom-1/3 left-1/4 w-48 h-48 rounded-full opacity-8 blur-2xl"
          style={{ background: 'radial-gradient(circle, #1A7AFF 0%, transparent 70%)' }}
        />

        {/* Brand mark */}
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            {portalSettings.logo_type !== 'none' && portalSettings.logo_data ? (
              <img
                src={portalSettings.logo_data}
                alt={portalSettings.portal_title}
                className="h-8 w-auto object-contain brightness-0 invert"
              />
            ) : (
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{ background: 'linear-gradient(135deg, #1A7AFF 0%, #0066FF 100%)' }}
              >
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
            )}
            <span
              className="text-white text-lg font-semibold tracking-tight"
              style={{ fontFamily: 'Syne, sans-serif' }}
            >
              {portalSettings.portal_title}
            </span>
          </div>
        </div>

        {/* Center copy */}
        <div className="relative z-10">
          <h1
            className="text-5xl font-bold text-white leading-tight mb-6"
            style={{ fontFamily: 'Syne, sans-serif', letterSpacing: '-0.03em' }}
          >
            Your analytics,<br />
            <span style={{ color: '#4294FF' }}>unified.</span>
          </h1>
          <p
            className="text-lg text-white/50 mb-12 max-w-sm leading-relaxed"
            style={{ fontFamily: 'DM Sans, sans-serif' }}
          >
            A single, branded front door to your Tableau dashboards and Pulse metrics.
          </p>

          <div className="space-y-5">
            {features.map((f, i) => (
              <div key={i} className="flex items-start gap-4">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 text-white/70"
                  style={{ background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.10)' }}
                >
                  {f.icon}
                </div>
                <div>
                  <div
                    className="text-sm font-semibold text-white/90 mb-0.5"
                    style={{ fontFamily: 'DM Sans, sans-serif' }}
                  >
                    {f.title}
                  </div>
                  <div
                    className="text-sm text-white/40 leading-relaxed"
                    style={{ fontFamily: 'DM Sans, sans-serif' }}
                  >
                    {f.description}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom */}
        <div className="relative z-10">
          <p
            className="text-xs text-white/25"
            style={{ fontFamily: 'DM Sans, sans-serif' }}
          >
            {portalSettings.footer_text}
          </p>
        </div>
      </div>

      {/* Right panel — sign-in form */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 lg:p-16">

        {/* Mobile brand */}
        <div className="lg:hidden mb-10 flex items-center gap-2.5">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: 'linear-gradient(135deg, #1A7AFF 0%, #0066FF 100%)' }}
          >
            <svg className="w-4.5 h-4.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <span
            className="text-navy-900 font-semibold text-base"
            style={{ fontFamily: 'Syne, sans-serif' }}
          >
            {portalSettings.portal_title}
          </span>
        </div>

        <div className="w-full max-w-sm">
          <div className="mb-8">
            <h2
              className="text-2xl font-bold text-navy-900 mb-2"
              style={{ fontFamily: 'Syne, sans-serif', letterSpacing: '-0.02em' }}
            >
              Sign in
            </h2>
            <p
              className="text-sm text-slate-500"
              style={{ fontFamily: 'DM Sans, sans-serif' }}
            >
              Use your Salesforce account to continue
            </p>
          </div>

          {/* SSO Button */}
          <button
            onClick={() => authAPI.login()}
            className="w-full flex items-center justify-center gap-3 py-3 px-5 rounded-xl font-semibold text-sm text-white transition-all duration-200"
            style={{
              background: 'linear-gradient(135deg, #1A7AFF 0%, #0066FF 100%)',
              boxShadow: '0 2px 8px rgba(0, 102, 255, 0.30)',
              fontFamily: 'DM Sans, sans-serif',
            }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 6px 20px rgba(0, 102, 255, 0.45)';
              (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(-1px)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 2px 8px rgba(0, 102, 255, 0.30)';
              (e.currentTarget as HTMLButtonElement).style.transform = 'translateY(0)';
            }}
          >
            <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z" opacity="0.5" />
              <path d="M12 1C5.93 1 1 5.93 1 12s4.93 11 11 11 11-4.93 11-11S18.07 1 12 1zm0 2c4.97 0 9 4.03 9 9s-4.03 9-9 9-9-4.03-9-9 4.03-9 9-9zm-1 4v10h2V7h-2zm-3 2v6h2V9H8zm6 0v6h2V9h-2z" />
            </svg>
            Continue with Salesforce SSO
          </button>

          <div className="mt-6 flex items-center gap-3">
            <div className="flex-1 h-px bg-slate-200" />
            <span
              className="text-xs text-slate-400"
              style={{ fontFamily: 'DM Sans, sans-serif' }}
            >
              Secured by SAML 2.0
            </span>
            <div className="flex-1 h-px bg-slate-200" />
          </div>

          <p
            className="mt-6 text-xs text-center text-slate-400 leading-relaxed"
            style={{ fontFamily: 'DM Sans, sans-serif' }}
          >
            By signing in, you agree to your organization's usage policies.
            <br />Contact your administrator if you need access.
          </p>
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect, useRef } from 'react';
import axios from 'axios';

interface PortalSettings {
  portal_title: string;
  logo_type: 'none' | 'base64' | 'url';
  logo_data: string | null;
  footer_text: string;
}

export default function AdminPortalSettings() {
  const [settings, setSettings] = useState<PortalSettings>({
    portal_title: 'Analytics Portal',
    logo_type: 'none',
    logo_data: null,
    footer_text: '© 2024 Analytics Portal. All rights reserved.',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [error, setError] = useState('');
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/portal-settings', {
        withCredentials: true,
      });
      setSettings(response.data);

      // Set logo preview if exists
      if (response.data.logo_type === 'base64' && response.data.logo_data) {
        setLogoPreview(response.data.logo_data);
      } else if (response.data.logo_type === 'url' && response.data.logo_data) {
        setLogoPreview(response.data.logo_data);
      }
    } catch (error) {
      console.error('Failed to load portal settings:', error);
      setError('Failed to load portal settings');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml'];
    if (!allowedTypes.includes(file.type)) {
      setError('Invalid file type. Please upload PNG, JPG, or SVG.');
      return;
    }

    // Validate file size (max 500KB)
    const maxSize = 500 * 1024; // 500KB
    if (file.size > maxSize) {
      setError(`File size (${Math.round(file.size / 1024)}KB) exceeds maximum (500KB)`);
      return;
    }

    setError('');

    // Convert to base64
    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setLogoPreview(dataUrl);
      setSettings({
        ...settings,
        logo_type: 'base64',
        logo_data: dataUrl,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = () => {
    setLogoPreview(null);
    setSettings({
      ...settings,
      logo_type: 'none',
      logo_data: null,
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage('');
    setError('');

    try {
      const response = await axios.put('/api/portal-settings', settings, {
        withCredentials: true,
      });

      setSaveMessage('Portal settings saved successfully!');
      setSettings(response.data.settings);

      // Update logo preview
      if (response.data.settings.logo_type === 'base64' && response.data.settings.logo_data) {
        setLogoPreview(response.data.settings.logo_data);
      } else if (response.data.settings.logo_type === 'url' && response.data.settings.logo_data) {
        setLogoPreview(response.data.settings.logo_data);
      } else {
        setLogoPreview(null);
      }

      // Clear success message after 3 seconds
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (error: any) {
      console.error('Failed to save portal settings:', error);
      setError(error.response?.data?.error || 'Failed to save portal settings');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!confirm('Are you sure you want to reset portal settings to defaults?')) {
      return;
    }

    setSaving(true);
    setSaveMessage('');
    setError('');

    try {
      const response = await axios.post('/api/portal-settings/reset', {}, {
        withCredentials: true,
      });

      setSaveMessage('Portal settings reset to defaults!');
      setSettings(response.data.settings);
      setLogoPreview(null);

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      setTimeout(() => setSaveMessage(''), 3000);
    } catch (error: any) {
      console.error('Failed to reset portal settings:', error);
      setError(error.response?.data?.error || 'Failed to reset portal settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="text-center">
          <p className="text-gray-600">Loading portal settings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Portal Settings</h1>
        <p className="text-gray-600 mt-2">
          Customize your portal's branding and appearance
        </p>
      </div>

      <div className="card space-y-6">
        {/* Portal Title */}
        <div>
          <label className="label">Portal Title</label>
          <input
            type="text"
            className="input"
            placeholder="Analytics Portal"
            value={settings.portal_title}
            onChange={(e) => setSettings({ ...settings, portal_title: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            This title will appear in the header, browser tab, and login pages
          </p>
        </div>

        {/* Logo Upload */}
        <div>
          <label className="label">Company Logo</label>

          {/* Logo Preview */}
          {logoPreview && (
            <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <img
                    src={logoPreview}
                    alt="Logo preview"
                    className="h-12 w-auto object-contain"
                  />
                  <span className="text-sm text-gray-600">Current logo</span>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="text-sm text-red-600 hover:text-red-800"
                >
                  Remove
                </button>
              </div>
            </div>
          )}

          {/* File Upload */}
          <div className="mt-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/svg+xml"
              onChange={handleFileUpload}
              className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
            />
          </div>

          <div className="mt-2 space-y-1">
            <p className="text-xs text-gray-500">
              <strong>Supported formats:</strong> PNG, JPG, SVG
            </p>
            <p className="text-xs text-gray-500">
              <strong>Maximum size:</strong> 500KB
            </p>
            <p className="text-xs text-gray-500">
              <strong>Recommended dimensions:</strong> 200x50 pixels (logo will auto-scale)
            </p>
          </div>
        </div>

        {/* Footer Text */}
        <div>
          <label className="label">Footer Text</label>
          <input
            type="text"
            className="input"
            placeholder="© 2024 Analytics Portal. All rights reserved."
            value={settings.footer_text}
            onChange={(e) => setSettings({ ...settings, footer_text: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            This text will appear at the bottom of all pages
          </p>
        </div>

        {/* Preview Section */}
        <div className="border-t pt-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Preview</h3>
          <div className="bg-gray-50 rounded-lg p-6 border border-gray-200">
            {/* Header Preview */}
            <div className="bg-white shadow-sm rounded-lg p-4 mb-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  {logoPreview && (
                    <img
                      src={logoPreview}
                      alt="Logo"
                      className="h-8 w-auto object-contain"
                    />
                  )}
                  <span className="text-xl font-bold text-gray-900">
                    {settings.portal_title}
                  </span>
                </div>
                <span className="text-sm text-gray-500">Header</span>
              </div>
            </div>

            {/* Footer Preview */}
            <div className="bg-white shadow-sm rounded-lg p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">{settings.footer_text}</span>
                <span className="text-sm text-gray-500">Footer</span>
              </div>
            </div>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Success Message */}
        {saveMessage && (
          <div className="p-4 rounded-lg bg-green-50 border border-green-200">
            <p className="text-sm text-green-800">{saveMessage}</p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-between pt-4 border-t">
          <button
            onClick={handleReset}
            disabled={saving}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Reset to Defaults
          </button>

          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>

      {/* Documentation */}
      <div className="mt-6 card">
        <h3 className="text-lg font-semibold text-gray-900 mb-3">About Portal Settings</h3>
        <div className="space-y-2 text-sm text-gray-600">
          <p>
            <strong>Portal Title:</strong> Customize the name of your analytics portal. This appears throughout the application.
          </p>
          <p>
            <strong>Company Logo:</strong> Upload your company logo to personalize the portal. The logo will be displayed in the header, login pages, and browser tab.
          </p>
          <p>
            <strong>Footer Text:</strong> Customize the copyright or footer message displayed at the bottom of each page.
          </p>
          <p className="pt-2 border-t mt-4">
            <strong>💡 Tip:</strong> Changes take effect immediately after saving. All users will see the updated branding on their next page load.
          </p>
        </div>
      </div>
    </div>
  );
}

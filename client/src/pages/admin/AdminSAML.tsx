import { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';
import type { SAMLConfig } from '../../types';

export default function AdminSAML() {
  const [config, setConfig] = useState<SAMLConfig>({
    entry_point: '',
    issuer: '',
    cert: '',
    callback_url: '',
    logout_url: '',
  });
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ valid: boolean; message: string } | null>(null);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      const response = await adminAPI.getSAMLConfig();
      if (response.data.entry_point) {
        setConfig(response.data);
      }
    } catch (error) {
      console.error('Failed to load SAML config:', error);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const response = await adminAPI.testSAMLConfig(config);
      setTestResult(response.data);
    } catch (error: any) {
      setTestResult({ valid: false, message: error.response?.data?.error || 'Test failed' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage('');
    try {
      await adminAPI.updateSAMLConfig(config);
      setSaveMessage('SAML configuration saved successfully!');
      setTimeout(() => setSaveMessage(''), 3000);
    } catch (error: any) {
      setSaveMessage('Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">SAML Configuration</h1>
        <p className="text-gray-600 mt-2">
          Configure SAML 2.0 SSO integration with Salesforce Identity Provider
        </p>
      </div>

      <div className="card space-y-6">
        <div>
          <label className="label">Entry Point (SP-Initiated Redirect Endpoint)</label>
          <input
            type="url"
            className="input"
            placeholder="https://[yourdomain].my.salesforce.com/idp/endpoint/HttpRedirect"
            value={config.entry_point}
            onChange={(e) => setConfig({ ...config, entry_point: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            Found in External Client App → Policies → SAML Login Info → "SP-Initiated Redirect Endpoint"
          </p>
        </div>

        <div>
          <label className="label">Issuer (Service Provider Entity ID)</label>
          <input
            type="text"
            className="input"
            placeholder="https://radical-vibes-9fc3d-106dd02d3c93.herokuapp.com"
            value={config.issuer}
            onChange={(e) => setConfig({ ...config, issuer: e.target.value })}
          />
          <p className="text-xs text-red-600 mt-1 font-semibold">
            ⚠️ This must be THIS PORTAL'S URL (the Entity ID you configured in Salesforce External Client App), NOT the Salesforce URL!
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Should match the "Entity Id" field in your Salesforce External Client App SAML settings
          </p>
        </div>

        <div>
          <label className="label">X.509 Certificate</label>
          <textarea
            className="input font-mono text-xs"
            rows={10}
            placeholder="-----BEGIN CERTIFICATE-----&#10;...&#10;-----END CERTIFICATE-----"
            value={config.cert}
            onChange={(e) => setConfig({ ...config, cert: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            Download certificate from Setup → Identity → Identity Provider → "Download Certificate"
          </p>
        </div>

        <div>
          <label className="label">Callback URL (ACS URL)</label>
          <input
            type="url"
            className="input"
            placeholder="https://your-app.herokuapp.com/auth/saml/callback"
            value={config.callback_url}
            onChange={(e) => setConfig({ ...config, callback_url: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            Your application's SAML callback endpoint
          </p>
        </div>

        <div>
          <label className="label">Logout URL (SAML Single Logout Endpoint)</label>
          <input
            type="url"
            className="input"
            placeholder="https://[yourdomain].my.salesforce.com/services/auth/idp/saml2/logout"
            value={config.logout_url}
            onChange={(e) => setConfig({ ...config, logout_url: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            Salesforce SAML Single Logout endpoint. Format: <code className="bg-gray-100 px-1 rounded text-xs">https://[yourdomain].my.salesforce.com/services/auth/idp/saml2/logout</code>
          </p>
          <p className="text-xs text-blue-600 mt-1 font-semibold">
            💡 Required for Single Logout. Sends proper SAML LogoutRequest to destroy both portal and Salesforce sessions. Leave empty to use local logout only.
          </p>
        </div>

        {testResult && (
          <div
            className={`p-4 rounded-lg ${
              testResult.valid ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
            }`}
          >
            <p className={testResult.valid ? 'text-green-800' : 'text-red-800'}>
              {testResult.message}
            </p>
          </div>
        )}

        {saveMessage && (
          <div className="p-4 rounded-lg bg-blue-50 border border-blue-200">
            <p className="text-blue-800">{saveMessage}</p>
          </div>
        )}

        <div className="flex space-x-4">
          <button
            onClick={handleTest}
            disabled={testing}
            className="btn btn-secondary flex-1"
          >
            {testing ? 'Testing...' : 'Test Configuration'}
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary flex-1"
          >
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </div>

      <div className="card mt-6">
        <h3 className="text-lg font-semibold mb-4">Setup Instructions</h3>
        <div className="space-y-4 text-sm text-gray-700">
          <div>
            <h4 className="font-semibold text-gray-900 mb-2">Step 1: Enable Salesforce as Identity Provider</h4>
            <ol className="list-decimal list-inside space-y-1 ml-2">
              <li>In Salesforce Setup, search for "Identity Provider"</li>
              <li>Click "Identity Provider" under Identity settings</li>
              <li>Click "Enable Identity Provider" (if not already enabled)</li>
              <li>Download the certificate using "Download Certificate" button</li>
            </ol>
          </div>

          <div>
            <h4 className="font-semibold text-gray-900 mb-2">Step 2: Create External Client App for This Portal</h4>
            <ol className="list-decimal list-inside space-y-1 ml-2">
              <li>In Salesforce Setup, search for "App Manager"</li>
              <li>Click "New External Client App"</li>
              <li>Fill in basic information:
                <ul className="list-disc list-inside ml-4 mt-1 space-y-0.5">
                  <li>External Client App Name: "Analytics Portal" (or your preferred name)</li>
                  <li>Contact Email: Your admin email</li>
                </ul>
              </li>
              <li>Under "Web App", check "Enable SAML Settings"</li>
              <li>Configure SAML settings:
                <ul className="list-disc list-inside ml-4 mt-1 space-y-0.5">
                  <li>Entity Id: <code className="bg-gray-100 px-1 py-0.5 rounded text-xs">https://radical-vibes-9fc3d-106dd02d3c93.herokuapp.com</code></li>
                  <li>ACS URL: <code className="bg-gray-100 px-1 py-0.5 rounded text-xs">https://radical-vibes-9fc3d-106dd02d3c93.herokuapp.com/auth/saml/callback</code></li>
                  <li>Subject Type: Choose "Username" (recommended) or "Federation ID"</li>
                  <li>Name ID Format: <code className="bg-gray-100 px-1 py-0.5 rounded text-xs">urn:oasis:names:tc:SAML:2.0:nameid-format:persistent</code> (ensures consistent user identification)</li>
                  <li>Signing Algorithm: Choose <strong>SHA256</strong> (more secure)</li>
                  <li>Single Logout: <strong>Enable</strong> (required for proper logout)</li>
                  <li>Single Logout Binding: Choose <strong>HTTP Redirect</strong></li>
                  <li>Single Logout URL: <code className="bg-gray-100 px-1 py-0.5 rounded text-xs">https://radical-vibes-9fc3d-106dd02d3c93.herokuapp.com/auth/saml/logout</code></li>
                </ul>
              </li>
              <li>Save the External Client App</li>
              <li>After saving, go to the <strong>Policies</strong> tab of your External Client App</li>
              <li>Under <strong>App Policies</strong> section:
                <ul className="list-disc list-inside ml-4 mt-1 space-y-0.5">
                  <li>Click "Manage Profiles" or edit policies</li>
                  <li>Select the profiles that should have access (e.g., System Administrator, Standard User)</li>
                  <li>Save the profile assignments</li>
                </ul>
              </li>
            </ol>
          </div>

          <div>
            <h4 className="font-semibold text-gray-900 mb-2">Step 3: Get Configuration Values from Salesforce</h4>
            <ol className="list-decimal list-inside space-y-1 ml-2">
              <li>Go to Setup → External Client Apps → External Client App Manager</li>
              <li>Click on your External Client App ("Analytics Portal")</li>
              <li>Go to the <strong>Policies</strong> tab</li>
              <li>Find the <strong>SAML Login Info</strong> section</li>
              <li>Copy the <strong>"SP-Initiated Redirect Endpoint"</strong> URL
                <ul className="list-disc list-inside ml-4 mt-1 space-y-0.5 text-sm">
                  <li>This is your <strong>Entry Point</strong> for the portal configuration</li>
                  <li>Format: <code className="bg-gray-100 px-1 py-0.5 rounded text-xs">https://[yourdomain].my.salesforce.com/idp/endpoint/HttpRedirect</code></li>
                  <li className="text-red-600">Do NOT use the "IdP-Initiated Login URL" with <code className="bg-gray-100 px-1 py-0.5 rounded text-xs">?app=</code> parameter</li>
                </ul>
              </li>
              <li>The <strong>Issuer</strong> value:
                <ul className="list-disc list-inside ml-4 mt-1 space-y-0.5 text-sm">
                  <li className="text-red-600 font-semibold">This is THIS PORTAL'S URL, NOT Salesforce's URL!</li>
                  <li>Must be: <code className="bg-gray-100 px-1 py-0.5 rounded text-xs">https://radical-vibes-9fc3d-106dd02d3c93.herokuapp.com</code></li>
                  <li>This matches the "Entity Id" you configured in Step 2</li>
                </ul>
              </li>
            </ol>
          </div>

          <div>
            <h4 className="font-semibold text-gray-900 mb-2">Step 4: Configure This Portal</h4>
            <ol className="list-decimal list-inside space-y-1 ml-2">
              <li>Paste the SP-Initiated Redirect Endpoint in the "Entry Point" field above</li>
              <li>Paste THIS PORTAL'S URL in the "Issuer" field above (<code className="bg-gray-100 px-1 py-0.5 rounded text-xs">https://radical-vibes-9fc3d-106dd02d3c93.herokuapp.com</code>)</li>
              <li>Paste the certificate content in the "X.509 Certificate" field above</li>
              <li>Verify the Callback URL matches what you configured in the External Client App</li>
              <li>Configure SAML Single Logout (required for proper logout):
                <ul className="list-disc list-inside ml-4 mt-1 space-y-0.5 text-sm">
                  <li>Paste the SAML SLO endpoint: <code className="bg-gray-100 px-1 rounded">https://[yourdomain].my.salesforce.com/services/auth/idp/saml2/logout</code></li>
                  <li>Replace <code className="bg-gray-100 px-1 rounded">[yourdomain]</code> with your actual Salesforce domain</li>
                  <li>Sends proper SAML LogoutRequest to destroy both portal and Salesforce sessions</li>
                  <li>Ensure Single Logout Binding in Salesforce is set to <strong>HTTP Redirect</strong></li>
                  <li>Leave empty only if you want local logout only (not recommended)</li>
                </ul>
              </li>
              <li>Click "Test Configuration" to validate</li>
              <li>Click "Save Configuration" to apply changes</li>
            </ol>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-4">
            <p className="font-semibold text-blue-900 mb-2">📚 Documentation Reference:</p>
            <a
              href="https://help.salesforce.com/s/articleView?id=xcloud.identity_provider_enable.htm&type=5"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:text-blue-800 underline text-xs"
            >
              Salesforce Identity Provider Setup Guide
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

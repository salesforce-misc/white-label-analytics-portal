import { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';
import type { TableauConfig } from '../../types';

export default function AdminTableau() {
  const [config, setConfig] = useState<TableauConfig>({
    client_id: '',
    secret_id: '',
    secret_key: '',
    server_url: '',
  });
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [saveMessage, setSaveMessage] = useState('');

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    try {
      const response = await adminAPI.getTableauConfig();
      if (response.data.client_id) {
        setConfig(response.data);
      }
    } catch (error) {
      console.error('Failed to load Tableau config:', error);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const response = await adminAPI.testTableauConfig(config);
      setTestResult(response.data);
    } catch (error: any) {
      setTestResult({ success: false, message: error.response?.data?.error || 'Test failed' });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage('');
    try {
      await adminAPI.updateTableauConfig(config);
      setSaveMessage('Tableau configuration saved successfully!');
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
        <h1 className="text-3xl font-bold text-gray-900">Tableau Configuration</h1>
        <p className="text-gray-600 mt-2">
          Configure Tableau Connected Apps for dashboard embedding
        </p>
      </div>

      <div className="card space-y-6">
        <div>
          <label className="label">Tableau Server URL</label>
          <input
            type="url"
            className="input"
            placeholder="https://your-tableau-server.com"
            value={config.server_url}
            onChange={(e) => setConfig({ ...config, server_url: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            <strong>Tableau Server:</strong> https://your-server.com<br />
            <strong>Tableau Cloud:</strong> https://10az.online.tableau.com/#/site/yoursite (include site name)
          </p>
        </div>

        <div>
          <label className="label">Client ID</label>
          <input
            type="text"
            className="input font-mono"
            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            value={config.client_id}
            onChange={(e) => setConfig({ ...config, client_id: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            Connected App Client ID (UUID format)
          </p>
        </div>

        <div>
          <label className="label">Secret ID</label>
          <input
            type="text"
            className="input font-mono"
            placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
            value={config.secret_id}
            onChange={(e) => setConfig({ ...config, secret_id: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            Secret ID (UUID format)
          </p>
        </div>

        <div>
          <label className="label">Secret Key</label>
          <input
            type="password"
            className="input font-mono"
            placeholder="Enter secret key"
            value={config.secret_key}
            onChange={(e) => setConfig({ ...config, secret_key: e.target.value })}
          />
          <p className="text-xs text-gray-500 mt-1">
            Secret key for JWT signing (will be encrypted in database)
          </p>
        </div>

        {testResult && (
          <div
            className={`p-4 rounded-lg ${
              testResult.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
            }`}
          >
            <p className={testResult.success ? 'text-green-800' : 'text-red-800'}>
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
            {testing ? 'Testing...' : 'Test Connection'}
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
            <h4 className="font-semibold text-gray-900 mb-2">📋 Step 1: Create Connected App in Tableau</h4>
            <ol className="list-decimal list-inside space-y-1 ml-2">
              <li>In Tableau Server/Cloud, go to <strong>Settings → Connected Apps</strong></li>
              <li>Click <strong>New Connected App</strong> and select <strong>"Direct Trust"</strong> authentication</li>
              <li>Copy the <strong>Client ID</strong> (UUID format) and paste it in the "Client ID" field above</li>
              <li>Click <strong>Generate New Secret</strong></li>
              <li>Copy both the <strong>Secret ID</strong> and <strong>Secret Key</strong> (you'll only see the key once!)</li>
              <li>In the Connected App settings, add your portal URL to the <strong>Domain Allowlist</strong></li>
              <li>Set <strong>Access Level</strong> to allow embedding</li>
            </ol>
          </div>

          <div className="border-t pt-4">
            <h4 className="font-semibold text-gray-900 mb-2">🔗 Step 2: Note Your Server URL</h4>
            <ul className="list-disc list-inside space-y-1 ml-2">
              <li><strong>Tableau Server:</strong> Use format <code className="bg-gray-100 px-1 rounded">https://your-server.com</code></li>
              <li><strong>Tableau Cloud:</strong> Must include site name: <code className="bg-gray-100 px-1 rounded">https://10az.online.tableau.com/#/site/yoursite</code></li>
              <li>Find your site name in Tableau Cloud URL when logged in</li>
            </ul>
          </div>

          <div className="border-t pt-4">
            <h4 className="font-semibold text-gray-900 mb-2">✅ Step 3: Test Connection</h4>
            <p className="ml-2">
              Click <strong>"Test Connection"</strong> to verify credentials. The test will authenticate with Tableau REST API
              and validate JWT token generation. If the test fails, check your credentials and server URL.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

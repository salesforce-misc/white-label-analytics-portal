import { useState, useEffect } from 'react';
import { tcmAPI } from '../../services/api';

type Step = 'bootstrap' | 'generate-keys' | 'create-config' | 'complete';

interface Keys {
  publicKey: string;
  privateKey: string;
  keyId: string;
}

interface Site {
  id: string;
  name: string;
  contentUrl: string;
  displayName: string;
}

export default function AdminTableauUAT() {
  const [step, setStep] = useState<Step>('bootstrap');
  const [bootstrapForm, setBootstrapForm] = useState({ patName: '', patSecret: '' });
  const [keys, setKeys] = useState<Keys | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteNames, setSelectedSiteNames] = useState<string[]>([]);
  const [configForm, setConfigForm] = useState({
    configName: '',
    scopes: [
      'tableau:tcm_sites:read',
      'tableau:tcm_users:read',
      'tableau:content:read',
      'tableau:views:embed',
      'tableau:views:embed_authoring',
      'tableau:insights:embed',
      'tableau:embedding_site_settings:read',
      'tableau:insight_definitions_metrics:read',
    ],
  });

  // Connected App credentials per site (for embedding)
  const [connectedAppCredentials, setConnectedAppCredentials] = useState<Record<string, {
    clientId: string;
    secretId: string;
    secretValue: string;
    enabled: boolean;
  }>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [configStatus, setConfigStatus] = useState<any>(null);
  const [allConfigs, setAllConfigs] = useState<any[]>([]);
  const [testEmail, setTestEmail] = useState('');
  const [testResults, setTestResults] = useState<Record<string, any>>({});
  const [testLoading, setTestLoading] = useState<Record<string, boolean>>({});
  const [generatedJWT, setGeneratedJWT] = useState<string>('');
  const [selectedSiteIndex, setSelectedSiteIndex] = useState<Record<number, number>>({});
  const [orphanConfigs, setOrphanConfigs] = useState<any[]>([]);
  const [showOrphans, setShowOrphans] = useState(false);
  const [loadingOrphans, setLoadingOrphans] = useState(false);

  // Embedding test state
  const [showEmbeddingTest, setShowEmbeddingTest] = useState<number | null>(null);
  const [embeddingTestSite, setEmbeddingTestSite] = useState<string>('');
  const [embeddingTestPod, setEmbeddingTestPod] = useState<string>('');
  const [embeddingTestViewUrl, setEmbeddingTestViewUrl] = useState('Superstore/Overview');

  useEffect(() => {
    checkConfigStatus();
  }, []);

  const checkConfigStatus = async () => {
    try {
      const [statusResponse, configsResponse] = await Promise.all([
        tcmAPI.getUATConfigStatus(),
        tcmAPI.getAllUATConfigs(),
      ]);

      if (statusResponse.data.configured) {
        setConfigStatus(statusResponse.data);
        setStep('complete');
      }

      const configs = configsResponse.data.configs || [];
      setAllConfigs(configs);
    } catch (err) {
      console.error('Failed to check UAT config status:', err);
    }
  };

  const fetchSites = async () => {
    try {
      const response = await tcmAPI.getSites();
      setSites(response.data.sites);
    } catch (err: any) {
      console.error('Failed to fetch sites:', err);
      setError('Warning: Could not fetch available sites');
    }
  };

  const handleBootstrap = async () => {
    setLoading(true);
    setError('');
    try {
      await tcmAPI.bootstrap(bootstrapForm);
      await fetchSites(); // Fetch available sites after successful bootstrap
      setStep('generate-keys');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Bootstrap failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateKeys = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await tcmAPI.generateKeys();
      setKeys(response.data);
      setStep('create-config');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Key generation failed');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateConfig = async () => {
    if (!keys) return;

    setLoading(true);
    setError('');
    try {
      // Build Connected App credentials arrays matching the order of selectedSiteNames
      const connectedAppClientIds: string[] = [];
      const connectedAppSecretIds: string[] = [];
      const connectedAppSecretValues: string[] = [];

      for (const siteName of selectedSiteNames) {
        const creds = connectedAppCredentials[siteName];
        if (creds && creds.enabled) {
          connectedAppClientIds.push(creds.clientId || '');
          connectedAppSecretIds.push(creds.secretId || '');
          connectedAppSecretValues.push(creds.secretValue || '');
        } else {
          // Empty strings for sites without Connected App credentials
          connectedAppClientIds.push('');
          connectedAppSecretIds.push('');
          connectedAppSecretValues.push('');
        }
      }

      await tcmAPI.createUATConfig({
        ...configForm,
        publicKey: keys.publicKey,
        privateKey: keys.privateKey,
        keyId: keys.keyId,
        siteNames: selectedSiteNames, // Pass selected site names
        connectedAppClientIds,
        connectedAppSecretIds,
        connectedAppSecretValues,
      });
      setStep('complete');
      await checkConfigStatus();
    } catch (err: any) {
      setError(err.response?.data?.error || 'UAT config creation failed');
    } finally {
      setLoading(false);
    }
  };

  const toggleScope = (scope: string) => {
    const requiredScopes = [
      'tableau:tcm_sites:read',
      'tableau:tcm_users:read',
      'tableau:content:read',
      'tableau:views:embed',
      'tableau:views:embed_authoring',
      'tableau:insights:embed',
      'tableau:embedding_site_settings:read',
    ];
    if (requiredScopes.includes(scope)) return; // Can't toggle required scopes

    setConfigForm((prev) => ({
      ...prev,
      scopes: prev.scopes.includes(scope)
        ? prev.scopes.filter((s) => s !== scope)
        : [...prev.scopes, scope],
    }));
  };

  const toggleSite = (siteName: string) => {
    setSelectedSiteNames((prev) =>
      prev.includes(siteName) ? prev.filter((s) => s !== siteName) : [...prev, siteName]
    );
  };

  const handleDeleteConfig = async (configId: number, configName: string, uatConfigId: string) => {
    if (!confirm(`Are you sure you want to delete UAT configuration "${configName}"?\n\nThis will remove it from both the database and Tableau Cloud Manager.`)) {
      return;
    }

    setLoading(true);
    setError('');
    try {
      // Delete from TCM first (this will throw an error if it fails)
      if (uatConfigId) {
        await tcmAPI.deleteTCMUATConfig(uatConfigId);
      }
      // Then delete from database
      await tcmAPI.deleteUATConfig(configId);
      await checkConfigStatus(); // Refresh the list
      alert('UAT configuration deleted successfully from both TCM and database');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleSetActive = async (configId: number) => {
    setLoading(true);
    setError('');
    try {
      await tcmAPI.setActiveUATConfig(configId);
      await checkConfigStatus(); // Refresh the list
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to set active configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleTestTCM = async (configId: number) => {
    if (!testEmail) {
      alert('Please enter an email address to test with');
      return;
    }

    setTestLoading({ ...testLoading, [`tcm-${configId}`]: true });
    setTestResults({ ...testResults, [`tcm-${configId}`]: null });

    try {
      const response = await tcmAPI.testTCMSignIn(testEmail);
      setTestResults({
        ...testResults,
        [`tcm-${configId}`]: {
          success: response.data.success,
          message: response.data.success ? '✅ TCM authentication successful!' : '❌ TCM authentication failed',
          details: response.data
        }
      });
    } catch (err: any) {
      setTestResults({
        ...testResults,
        [`tcm-${configId}`]: {
          success: false,
          message: '❌ TCM authentication failed',
          details: err.response?.data || { error: err.message }
        }
      });
    } finally {
      setTestLoading({ ...testLoading, [`tcm-${configId}`]: false });
    }
  };

  const handleTestTableau = async (configId: number, siteName: string, podName: string) => {
    if (!testEmail) {
      alert('Please enter an email address to test with');
      return;
    }

    if (!siteName || !podName) {
      alert('Site name and pod name are required for Tableau REST API test');
      return;
    }

    // Parse site names and pod names
    const siteNames = siteName.split(',').map(s => s.trim());
    const podNames = podName.split(',').map(p => p.trim());

    if (siteNames.length === 0 || podNames.length === 0) {
      alert('No sites or pods configured for this UAT configuration');
      return;
    }

    // Use the selected site and pod index (default to 0 if not selected)
    const siteIndex = selectedSiteIndex[configId] || 0;
    const testSite = siteNames[Math.min(siteIndex, siteNames.length - 1)];
    const testPod = podNames[Math.min(siteIndex, podNames.length - 1)];

    setTestLoading({ ...testLoading, [`tableau-${configId}`]: true });
    setTestResults({ ...testResults, [`tableau-${configId}`]: null });

    try {
      const response = await tcmAPI.testTableauSignIn(testEmail, testSite, testPod);
      setTestResults({
        ...testResults,
        [`tableau-${configId}`]: {
          success: response.data.success,
          message: response.data.success
            ? `✅ Tableau REST API authentication successful for site "${testSite}" on ${testPod}.online.tableau.com!`
            : `❌ Tableau REST API authentication failed for site "${testSite}" on ${testPod}.online.tableau.com`,
          details: response.data
        }
      });
    } catch (err: any) {
      setTestResults({
        ...testResults,
        [`tableau-${configId}`]: {
          success: false,
          message: `❌ Tableau REST API authentication failed for site "${testSite}" on ${testPod}.online.tableau.com`,
          details: err.response?.data || { error: err.message }
        }
      });
    } finally {
      setTestLoading({ ...testLoading, [`tableau-${configId}`]: false });
    }
  };

  const handleTestEmbedding = (configId: number, siteName: string, podName: string) => {
    if (!siteName || !podName) {
      alert('Site name and pod name are required for Embedding API test');
      return;
    }

    // Parse site names and pod names
    const siteNames = siteName.split(',').map(s => s.trim());
    const podNames = podName.split(',').map(p => p.trim());

    if (siteNames.length === 0 || podNames.length === 0) {
      alert('No sites or pods configured for this UAT configuration');
      return;
    }

    // Use the selected site and pod index (default to 0 if not selected)
    const siteIndex = selectedSiteIndex[configId] || 0;
    const testSite = siteNames[Math.min(siteIndex, siteNames.length - 1)];
    const testPod = podNames[Math.min(siteIndex, podNames.length - 1)];

    // Show the embedding test UI
    setEmbeddingTestSite(testSite);
    setEmbeddingTestPod(testPod);
    setShowEmbeddingTest(configId);
  };

  const handleGenerateJWT = async (configId: number) => {
    if (!testEmail) {
      alert('Please enter an email address to generate JWT token');
      return;
    }

    setTestLoading({ ...testLoading, [`jwt-${configId}`]: true });
    setGeneratedJWT('');

    try {
      const response = await tcmAPI.generateJWT(testEmail);
      if (response.data.success && response.data.jwt) {
        setGeneratedJWT(response.data.jwt);
      } else {
        alert('Failed to generate JWT token');
      }
    } catch (err: any) {
      alert('Error generating JWT: ' + (err.response?.data?.error || err.message));
    } finally {
      setTestLoading({ ...testLoading, [`jwt-${configId}`]: false });
    }
  };

  const handleLoadOrphans = async () => {
    setLoadingOrphans(true);
    setError('');
    try {
      const response = await tcmAPI.compareUATConfigs();
      // Get TCM-only configs (orphans not in database)
      const orphans = response.data.tcmConfigs.filter((config: any) => !config.inDatabase);
      setOrphanConfigs(orphans);
      setShowOrphans(true);
      console.log(`Found ${orphans.length} orphan configs in TCM`);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load orphan configurations');
    } finally {
      setLoadingOrphans(false);
    }
  };

  const handleDeleteOrphan = async (configId: string, configName: string) => {
    if (!confirm(`Are you sure you want to delete the orphan UAT configuration "${configName}" from Tableau Cloud Manager?\n\nThis will permanently remove it from TCM.`)) {
      return;
    }

    setLoading(true);
    setError('');
    try {
      await tcmAPI.deleteTCMUATConfig(configId);
      // Remove from orphans list
      setOrphanConfigs(orphanConfigs.filter(c => c.configId !== configId));
      alert('Orphan configuration deleted successfully from TCM');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to delete orphan configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateNew = () => {
    // Reset form and go back to bootstrap
    setBootstrapForm({ patName: '', patSecret: '' });
    setKeys(null);
    setSites([]);
    setSelectedSiteNames([]);
    setConfigForm({
      configName: '',
      scopes: [
        'tableau:tcm_sites:read',
        'tableau:tcm_users:read',
        'tableau:content:read',
        'tableau:views:embed',
        'tableau:views:embed_authoring',
        'tableau:insights:embed',
        'tableau:embedding_site_settings:read',
      ],
    });
    setError('');
    setStep('bootstrap');
  };

  if (step === 'complete') {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">UAT Configurations</h1>
            <p className="text-gray-600 mt-2">
              Manage your Tableau Unified Access Token configurations
            </p>
          </div>
          <button onClick={handleCreateNew} className="btn btn-primary">
            + Create New Configuration
          </button>
        </div>

        {error && (
          <div className="mb-4 text-red-600 text-sm p-3 bg-red-50 rounded border border-red-200">
            {error}
          </div>
        )}

        {/* Test Email Input */}
        {allConfigs.some(c => c.is_active) && (
          <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded">
            <label className="block text-sm font-medium text-blue-900 mb-2">
              Test Email Address
            </label>
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="user@example.com"
              className="input max-w-md"
            />
            <p className="text-xs text-blue-700 mt-1">
              Enter an email address to test UAT JWT authentication with TCM and Tableau REST API
            </p>
          </div>
        )}

        {allConfigs.length === 0 ? (
          <div className="card text-center py-12">
            <p className="text-gray-500 mb-4">No UAT configurations found.</p>
            <button onClick={handleCreateNew} className="btn btn-primary">
              Create Your First Configuration
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {allConfigs.map((config) => {
              return (
              <div
                key={config.id}
                className={`card ${
                  config.is_active ? 'border-2 border-green-500 bg-green-50/50' : ''
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <h3 className="text-lg font-semibold text-gray-900">
                        {config.config_name}
                      </h3>
                      {config.is_active && (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-600 text-white">
                          ✓ Active
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                      {/* Config ID */}
                      <div>
                        <span className="text-gray-600 font-medium">Config ID:</span>{' '}
                        <code className="text-xs bg-blue-50 px-1.5 py-0.5 rounded font-mono">
                          {config.uat_config_id}
                        </code>
                      </div>

                      <div>
                        <span className="text-gray-600">Key ID:</span>{' '}
                        <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">
                          {config.key_id}
                        </code>
                      </div>

                      {config.site_name && (
                        <div className="md:col-span-2">
                          <span className="text-gray-600">Sites & Pods:</span>
                          <div className="mt-1 space-y-1">
                            {(() => {
                              const sites = config.site_name.split(',');
                              const pods = config.pod_name ? config.pod_name.split(',') : [];
                              return sites.map((site: string, idx: number) => (
                                <div key={idx} className="text-sm">
                                  <span className="text-gray-900">{site.trim()}</span>
                                  {pods[idx] && (
                                    <span className="ml-2 font-mono text-xs text-gray-600">
                                      → {pods[idx].trim()}.online.tableau.com
                                    </span>
                                  )}
                                </div>
                              ));
                            })()}
                          </div>
                        </div>
                      )}

                      {config.tenant_id && (
                        <div>
                          <span className="text-gray-600">Tenant ID:</span>{' '}
                          <code className="text-xs bg-gray-100 px-1.5 py-0.5 rounded">
                            {config.tenant_id}
                          </code>
                        </div>
                      )}

                      <div>
                        <span className="text-gray-600">Created:</span>{' '}
                        <span className="text-gray-900">
                          {new Date(config.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>

                    {/* Scopes */}
                    {config.scopes && (
                      <div className="mt-3">
                        <span className="text-xs text-gray-600">Scopes:</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {config.scopes.map((scope: string) => (
                            <span
                              key={scope}
                              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono bg-purple-100 text-purple-700"
                            >
                              {scope}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Test Buttons - Below Scopes */}
                    {config.is_active && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          onClick={() => handleGenerateJWT(config.id)}
                          disabled={testLoading[`jwt-${config.id}`] || !testEmail}
                          className="px-3 py-1.5 text-sm bg-green-100 text-green-700 hover:bg-green-200 rounded font-medium disabled:opacity-50 whitespace-nowrap"
                          title="Generate UAT JWT token for Postman testing"
                        >
                          {testLoading[`jwt-${config.id}`] ? 'Generating...' : 'Generate UAT Token'}
                        </button>
                        <button
                          onClick={() => handleTestTCM(config.id)}
                          disabled={testLoading[`tcm-${config.id}`] || !testEmail}
                          className="px-3 py-1.5 text-sm bg-purple-100 text-purple-700 hover:bg-purple-200 rounded font-medium disabled:opacity-50 whitespace-nowrap"
                          title="Test UAT JWT authentication with TCM REST API"
                        >
                          {testLoading[`tcm-${config.id}`] ? 'Testing...' : 'Test TCM'}
                        </button>
                        <button
                          onClick={() => handleTestTableau(config.id, config.site_name, config.pod_name)}
                          disabled={testLoading[`tableau-${config.id}`] || !testEmail || !config.site_name || !config.pod_name}
                          className="px-3 py-1.5 text-sm bg-indigo-100 text-indigo-700 hover:bg-indigo-200 rounded font-medium disabled:opacity-50 whitespace-nowrap"
                          title="Test UAT JWT authentication with Tableau REST API"
                        >
                          {testLoading[`tableau-${config.id}`] ? 'Testing...' : 'Test Tableau'}
                        </button>
                        <button
                          onClick={() => handleTestEmbedding(config.id, config.site_name, config.pod_name)}
                          disabled={testLoading[`embedding-${config.id}`] || !testEmail || !config.site_name || !config.pod_name}
                          className="px-3 py-1.5 text-sm bg-teal-100 text-teal-700 hover:bg-teal-200 rounded font-medium disabled:opacity-50 whitespace-nowrap"
                          title="Test UAT JWT authentication with Tableau Embedding API"
                        >
                          {testLoading[`embedding-${config.id}`] ? 'Testing...' : 'Test Embedding'}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center space-x-2 ml-4">
                    {!config.is_active && (
                      <button
                        onClick={() => handleSetActive(config.id)}
                        disabled={loading}
                        className="px-3 py-1.5 text-sm bg-blue-100 text-blue-700 hover:bg-blue-200 rounded font-medium disabled:opacity-50"
                        title="Set as active configuration"
                      >
                        Set Active
                      </button>
                    )}
                    <button
                      onClick={() => handleDeleteConfig(config.id, config.config_name, config.uat_config_id)}
                      disabled={loading}
                      className="p-2 text-red-600 hover:bg-red-50 rounded disabled:opacity-50"
                      title="Delete configuration from both DB and TCM"
                    >
                      <svg
                        className="w-5 h-5"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    </button>
                  </div>
                </div>

                {/* Generated JWT Token */}
                {config.is_active && generatedJWT && (
                  <div className="mt-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="font-medium text-green-900">Generated UAT JWT Token</h4>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(generatedJWT);
                          alert('JWT token copied to clipboard!');
                        }}
                        className="px-2 py-1 text-xs bg-green-600 text-white hover:bg-green-700 rounded"
                      >
                        Copy Token
                      </button>
                    </div>
                    <div className="bg-white p-3 rounded border border-green-300 overflow-auto">
                      <code className="text-xs font-mono break-all">{generatedJWT}</code>
                    </div>
                    <button
                      onClick={() => setGeneratedJWT('')}
                      className="mt-2 text-xs text-green-700 hover:text-green-900"
                    >
                      ✕ Clear
                    </button>
                  </div>
                )}

                {/* Site/Pod Selector for Tableau Test */}
                {config.is_active && config.site_name && config.pod_name && (() => {
                  const sites = config.site_name.split(',').map((s: string) => s.trim());
                  const pods = config.pod_name.split(',').map((p: string) => p.trim());

                  if (sites.length > 1) {
                    return (
                      <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                        <label className="block text-sm font-medium text-blue-900 mb-2">
                          Select Site/Pod for Tableau Test
                        </label>
                        <select
                          value={selectedSiteIndex[config.id] || 0}
                          onChange={(e) => setSelectedSiteIndex({ ...selectedSiteIndex, [config.id]: parseInt(e.target.value) })}
                          className="w-full max-w-md px-3 py-2 border border-blue-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 text-sm"
                        >
                          {sites.map((site: string, idx: number) => (
                            <option key={idx} value={idx}>
                              {site} → {pods[idx] || 'N/A'}.online.tableau.com
                            </option>
                          ))}
                        </select>
                        <p className="text-xs text-blue-700 mt-1">
                          The Test Tableau button will use the selected site and pod combination
                        </p>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Test Results */}
                {config.is_active && (testResults[`tcm-${config.id}`] || testResults[`tableau-${config.id}`] || testResults[`embedding-${config.id}`]) && (
                  <div className="mt-4 space-y-2">
                    {testResults[`tcm-${config.id}`] && (
                      <div
                        className={`p-3 rounded-lg border ${
                          testResults[`tcm-${config.id}`].success
                            ? 'bg-green-50 border-green-200'
                            : 'bg-red-50 border-red-200'
                        }`}
                      >
                        <div className="flex items-start">
                          <div className="flex-1">
                            <p className={`font-medium ${
                              testResults[`tcm-${config.id}`].success ? 'text-green-900' : 'text-red-900'
                            }`}>
                              {testResults[`tcm-${config.id}`].message}
                            </p>
                            {testResults[`tcm-${config.id}`].details && (
                              <details className="mt-2">
                                <summary className="cursor-pointer text-xs text-gray-600 hover:text-gray-900">
                                  Show details
                                </summary>
                                <pre className="mt-2 text-xs bg-white p-2 rounded overflow-auto max-h-40">
                                  {JSON.stringify(testResults[`tcm-${config.id}`].details, null, 2)}
                                </pre>
                              </details>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              const newResults = { ...testResults };
                              delete newResults[`tcm-${config.id}`];
                              setTestResults(newResults);
                            }}
                            className="ml-2 text-gray-400 hover:text-gray-600"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    )}
                    {testResults[`tableau-${config.id}`] && (
                      <div
                        className={`p-3 rounded-lg border ${
                          testResults[`tableau-${config.id}`].success
                            ? 'bg-green-50 border-green-200'
                            : 'bg-red-50 border-red-200'
                        }`}
                      >
                        <div className="flex items-start">
                          <div className="flex-1">
                            <p className={`font-medium ${
                              testResults[`tableau-${config.id}`].success ? 'text-green-900' : 'text-red-900'
                            }`}>
                              {testResults[`tableau-${config.id}`].message}
                            </p>
                            {testResults[`tableau-${config.id}`].details && (
                              <details className="mt-2">
                                <summary className="cursor-pointer text-xs text-gray-600 hover:text-gray-900">
                                  Show details
                                </summary>
                                <pre className="mt-2 text-xs bg-white p-2 rounded overflow-auto max-h-40">
                                  {JSON.stringify(testResults[`tableau-${config.id}`].details, null, 2)}
                                </pre>
                              </details>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              const newResults = { ...testResults };
                              delete newResults[`tableau-${config.id}`];
                              setTestResults(newResults);
                            }}
                            className="ml-2 text-gray-400 hover:text-gray-600"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    )}
                    {testResults[`embedding-${config.id}`] && (
                      <div
                        className={`p-3 rounded-lg border ${
                          testResults[`embedding-${config.id}`].success
                            ? 'bg-green-50 border-green-200'
                            : 'bg-red-50 border-red-200'
                        }`}
                      >
                        <div className="flex items-start">
                          <div className="flex-1">
                            <p className={`font-medium ${
                              testResults[`embedding-${config.id}`].success ? 'text-green-900' : 'text-red-900'
                            }`}>
                              {testResults[`embedding-${config.id}`].message}
                            </p>
                            {testResults[`embedding-${config.id}`].details && (
                              <details className="mt-2">
                                <summary className="cursor-pointer text-xs text-gray-600 hover:text-gray-900">
                                  Show details
                                </summary>
                                <pre className="mt-2 text-xs bg-white p-2 rounded overflow-auto max-h-40">
                                  {JSON.stringify(testResults[`embedding-${config.id}`].details, null, 2)}
                                </pre>
                              </details>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              const newResults = { ...testResults };
                              delete newResults[`embedding-${config.id}`];
                              setTestResults(newResults);
                            }}
                            className="ml-2 text-gray-400 hover:text-gray-600"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Embedding Test UI */}
                {config.is_active && showEmbeddingTest === config.id && (
                  <div className="mt-4 p-6 bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-300 rounded-xl">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-lg font-semibold text-blue-900">🧪 Tableau Embedding Test</h3>
                      <button
                        onClick={() => setShowEmbeddingTest(null)}
                        className="text-gray-500 hover:text-gray-700"
                      >
                        ✕
                      </button>
                    </div>

                    {/* Site Selection */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Select Site to Test
                      </label>
                      <select
                        value={embeddingTestSite}
                        onChange={(e) => {
                          const siteIndex = config.site_name.split(',').findIndex((s: string) => s.trim() === e.target.value);
                          setEmbeddingTestSite(e.target.value);
                          if (siteIndex !== -1 && config.pod_name) {
                            const podNames = config.pod_name.split(',').map((p: string) => p.trim());
                            setEmbeddingTestPod(podNames[siteIndex] || podNames[0]);
                          }
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {config.site_name.split(',').map((site: string) => (
                          <option key={site.trim()} value={site.trim()}>
                            {site.trim()}
                          </option>
                        ))}
                      </select>
                      <p className="text-xs text-gray-500 mt-1">
                        Pod: <code className="bg-gray-100 px-1 rounded">{embeddingTestPod}.online.tableau.com</code>
                      </p>
                    </div>

                    {/* View URL Input */}
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        View URL Path
                      </label>
                      <div className="flex items-center">
                        <span className="px-3 py-2 bg-gray-100 text-gray-500 text-sm rounded-l-lg border border-r-0 border-gray-300">
                          https://{embeddingTestPod}.online.tableau.com/#/site/{embeddingTestSite}/views/
                        </span>
                        <input
                          type="text"
                          value={embeddingTestViewUrl}
                          onChange={(e) => setEmbeddingTestViewUrl(e.target.value)}
                          placeholder="Superstore/Overview"
                          className="flex-1 px-3 py-2 border border-gray-300 rounded-r-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        Example: <code className="bg-gray-100 px-1 rounded">Superstore/Overview</code> or{' '}
                        <code className="bg-gray-100 px-1 rounded">MyWorkbook/MyView</code>
                      </p>
                    </div>

                    {/* Embedding Test Frame */}
                    <div className="border-4 border-blue-400 rounded-lg overflow-hidden bg-white" style={{ height: '600px' }}>
                      <iframe
                        src={`/debug/embedding-test?siteName=${encodeURIComponent(embeddingTestSite)}&podName=${encodeURIComponent(embeddingTestPod)}&viewUrl=${encodeURIComponent(embeddingTestViewUrl)}&testEmail=${encodeURIComponent(testEmail)}`}
                        style={{ width: '100%', height: '100%', border: 'none' }}
                        title="Tableau Embedding Test"
                      />
                    </div>

                    <div className="mt-4 p-3 bg-blue-100 border border-blue-300 rounded-lg text-xs text-blue-900">
                      <p className="font-semibold mb-1">💡 Testing Tips:</p>
                      <ul className="list-disc list-inside space-y-1 ml-2">
                        <li>The Test E-mail Address is used as the JWT <code className="bg-blue-200 px-1 rounded">sub</code> claim</li>
                        <li>Token is automatically fetched when the page loads</li>
                        <li>JWT header and payload are decoded and displayed for inspection</li>
                        <li>VizLoadError events will show detailed error information</li>
                        <li>Check the event logs section for debugging information</li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            );
            })}
          </div>
        )}

        {/* Orphan UAT Configurations Management */}
        <div className="mt-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Orphan Configuration Management</h2>
              <p className="text-sm text-gray-600 mt-1">
                Find and remove UAT configurations that exist in TCM but not in the database
              </p>
            </div>
            <button
              onClick={handleLoadOrphans}
              disabled={loadingOrphans}
              className="px-4 py-2 bg-orange-600 text-white hover:bg-orange-700 rounded font-medium disabled:opacity-50"
            >
              {loadingOrphans ? 'Loading...' : 'Scan for Orphans'}
            </button>
          </div>

          {showOrphans && (
            <div className="space-y-3">
              {orphanConfigs.length === 0 ? (
                <div className="card text-center py-8 bg-green-50 border-green-200">
                  <svg
                    className="w-12 h-12 text-green-500 mx-auto mb-2"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <p className="text-green-800 font-medium">No orphan configurations found!</p>
                  <p className="text-sm text-green-700 mt-1">
                    All UAT configurations in TCM are synced with the database.
                  </p>
                </div>
              ) : (
                <>
                  <div className="p-3 bg-orange-50 border border-orange-200 rounded">
                    <p className="text-sm text-orange-800">
                      ⚠️ Found <strong>{orphanConfigs.length}</strong> orphan configuration{orphanConfigs.length > 1 ? 's' : ''} in TCM that {orphanConfigs.length > 1 ? 'are' : 'is'} not in the database.
                    </p>
                  </div>
                  {orphanConfigs.map((orphan) => (
                    <div
                      key={orphan.configId}
                      className="card bg-orange-50 border-orange-200"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center space-x-2 mb-2">
                            <h3 className="text-lg font-semibold text-gray-900">
                              {orphan.name || 'Unnamed Configuration'}
                            </h3>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-600 text-white">
                              Orphan
                            </span>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            <div>
                              <span className="text-gray-600 font-medium">Config ID:</span>{' '}
                              <code className="text-xs bg-white px-1.5 py-0.5 rounded font-mono">
                                {orphan.configId}
                              </code>
                            </div>
                            {orphan.issuer && (
                              <div className="md:col-span-2">
                                <span className="text-gray-600 font-medium">Issuer:</span>{' '}
                                <code className="text-xs bg-white px-1.5 py-0.5 rounded font-mono break-all">
                                  {orphan.issuer}
                                </code>
                              </div>
                            )}
                            {orphan.usernameClaim && (
                              <div>
                                <span className="text-gray-600 font-medium">Username Claim:</span>{' '}
                                <code className="text-xs bg-white px-1.5 py-0.5 rounded">
                                  {orphan.usernameClaim}
                                </code>
                              </div>
                            )}
                            {orphan.enabled !== undefined && (
                              <div>
                                <span className="text-gray-600 font-medium">Enabled:</span>{' '}
                                <span className={orphan.enabled ? 'text-green-600' : 'text-gray-600'}>
                                  {orphan.enabled ? 'Yes' : 'No'}
                                </span>
                              </div>
                            )}
                          </div>

                          {orphan.scopes && orphan.scopes.length > 0 && (
                            <div className="mt-3">
                              <span className="text-xs text-gray-600">Scopes:</span>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {orphan.scopes.map((scope: string, idx: number) => (
                                  <span
                                    key={idx}
                                    className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono bg-white text-gray-700 border border-gray-300"
                                  >
                                    {scope}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <button
                          onClick={() => handleDeleteOrphan(orphan.configId, orphan.name || orphan.configId)}
                          disabled={loading}
                          className="ml-4 p-2 text-red-600 hover:bg-red-100 rounded disabled:opacity-50"
                          title="Delete orphan configuration from TCM"
                        >
                          <svg
                            className="w-5 h-5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}
        </div>

        <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded">
          <h3 className="font-semibold text-blue-900 mb-2">💡 About UAT Configurations</h3>
          <ul className="text-sm text-blue-800 space-y-1 list-disc list-inside">
            <li>Only one configuration can be active at a time</li>
            <li>The active configuration is used for all Tableau REST API calls</li>
            <li>Users are verified against Tableau Cloud licenses using the active UAT</li>
            <li>Pod name is used to construct the Tableau REST API endpoint</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Tableau UAT Configuration</h1>
        <p className="text-gray-600 mt-2">
          Set up Unified Access Token authentication for Tableau Cloud Enterprise
        </p>
      </div>

      {/* Progress Indicator */}
      <div className="mb-8 flex items-center justify-center space-x-2">
        <StepIndicator active={step === 'bootstrap'} complete={step !== 'bootstrap'} label="1" />
        <div className="h-1 w-16 bg-gray-200"></div>
        <StepIndicator
          active={step === 'generate-keys'}
          complete={step === 'create-config' || step === 'complete'}
          label="2"
        />
        <div className="h-1 w-16 bg-gray-200"></div>
        <StepIndicator active={step === 'create-config'} complete={step === 'complete'} label="3" />
      </div>

      {/* Step 1: Bootstrap */}
      {step === 'bootstrap' && (
        <div className="card">
          <h2 className="text-xl font-semibold mb-4">Step 1: TCM Bootstrap Authentication</h2>
          <p className="text-gray-600 mb-4">
            Enter your Tableau Cloud Manager <strong>Personal Access Token (PAT)</strong>{' '}
            credentials to authenticate.
          </p>

          <div className="space-y-4">
            <div>
              <label className="label">TCM PAT Name</label>
              <input
                type="text"
                className="input"
                placeholder="my-tcm-pat"
                value={bootstrapForm.patName}
                onChange={(e) => setBootstrapForm({ ...bootstrapForm, patName: e.target.value })}
              />
              <p className="text-xs text-gray-500 mt-1">
                The name of your Tableau Cloud Manager Personal Access Token
              </p>
            </div>

            <div>
              <label className="label">TCM PAT Secret</label>
              <input
                type="password"
                className="input font-mono"
                placeholder="Enter your TCM PAT secret"
                value={bootstrapForm.patSecret}
                onChange={(e) =>
                  setBootstrapForm({ ...bootstrapForm, patSecret: e.target.value })
                }
              />
              <p className="text-xs text-gray-500 mt-1">
                The secret value of your TCM PAT (this is encrypted and stored securely)
              </p>
            </div>

            {error && (
              <div className="text-red-600 text-sm p-3 bg-red-50 rounded border border-red-200">
                {error}
                {error.includes('ENCRYPTION_KEY') && (
                  <div className="mt-3 pt-3 border-t border-red-300">
                    <p className="text-red-800 font-medium mb-2">💡 How to fix this:</p>
                    <ol className="text-sm text-red-700 space-y-1 list-decimal list-inside ml-2">
                      <li>Go to <a href="/admin/encryption-key" className="underline font-semibold hover:text-red-900">Admin → Setup Encryption Key</a></li>
                      <li>Generate a new encryption key</li>
                      <li>Set it as an environment variable in your deployment platform</li>
                      <li>Restart your application</li>
                    </ol>
                  </div>
                )}
              </div>
            )}

            <button
              onClick={handleBootstrap}
              disabled={loading || !bootstrapForm.patName || !bootstrapForm.patSecret}
              className="btn btn-primary w-full"
            >
              {loading ? 'Authenticating...' : 'Authenticate with TCM'}
            </button>
          </div>

          <div className="mt-6 p-4 bg-blue-50 border border-blue-200 rounded">
            <p className="text-sm text-blue-900 font-semibold mb-2">
              📘 How to get your TCM Personal Access Token:
            </p>
            <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside ml-2">
              <li>Sign in to Tableau Cloud Manager</li>
              <li>Click on your profile icon in the top right</li>
              <li>Select <strong>My Account Settings</strong></li>
              <li>Navigate to <strong>Personal Token</strong> tab</li>
              <li>Click <strong>Create Token</strong></li>
              <li>Copy the <strong>Token Name</strong> and <strong>Token Secret</strong> (secret is only shown once!)</li>
            </ol>
            <p className="text-xs text-blue-700 mt-2">
              💡 <strong>Tip:</strong> The token secret is only displayed once during creation. Make sure to copy it immediately!
            </p>
          </div>
        </div>
      )}

      {/* Step 2: Generate Keys */}
      {step === 'generate-keys' && (
        <div className="card">
          <h2 className="text-xl font-semibold mb-4">Step 2: Generate RSA Key Pair</h2>
          <p className="text-gray-600 mb-4">
            Generate a new RSA 2048-bit key pair for signing UAT JWTs.
          </p>

          {!keys ? (
            <button onClick={handleGenerateKeys} disabled={loading} className="btn btn-primary">
              {loading ? 'Generating...' : 'Generate RSA Key Pair'}
            </button>
          ) : (
            <div className="space-y-4">
              <div className="bg-red-50 border border-red-300 p-4 rounded">
                <p className="text-red-800 font-semibold mb-2">⚠️ CRITICAL: Save Your Private Key</p>
                <p className="text-sm text-red-700">
                  Copy and securely save the <strong>Private Key</strong> below. It will NOT be
                  shown again after you proceed. Store it in a secure password manager or secrets
                  vault.
                </p>
              </div>

              <div>
                <label className="label">Public Key</label>
                <textarea
                  className="input font-mono text-xs"
                  rows={8}
                  value={keys.publicKey}
                  readOnly
                />
                <p className="text-xs text-gray-500 mt-1">This will be sent to Tableau TCM</p>
              </div>

              <div>
                <label className="label text-red-600">Private Key (SAVE THIS!)</label>
                <textarea
                  className="input font-mono text-xs border-red-300"
                  rows={8}
                  value={keys.privateKey}
                  readOnly
                />
                <p className="text-xs text-red-600 mt-1 font-semibold">
                  ⚠️ Store securely - you cannot retrieve this later!
                </p>
              </div>

              <div>
                <label className="label">Key ID</label>
                <input type="text" className="input font-mono" value={keys.keyId} readOnly />
              </div>

              <button onClick={() => setStep('create-config')} className="btn btn-primary w-full">
                Continue to Configuration →
              </button>
            </div>
          )}
        </div>
      )}

      {/* Step 3: Create Config */}
      {step === 'create-config' && keys && (
        <div className="card">
          <h2 className="text-xl font-semibold mb-4">Step 3: Create UAT Configuration</h2>

          <div className="space-y-4">
            <div>
              <label className="label">Configuration Name</label>
              <input
                type="text"
                className="input"
                placeholder="Analytics Portal UAT Config"
                value={configForm.configName}
                onChange={(e) => setConfigForm({ ...configForm, configName: e.target.value })}
              />
              <p className="text-xs text-gray-500 mt-1">
                A descriptive name for this UAT configuration
              </p>
            </div>

            <div>
              <label className="label">Tableau Sites (Select at least one)</label>
              {sites.length === 0 ? (
                <div className="p-4 bg-yellow-50 border border-yellow-200 rounded text-sm text-yellow-800">
                  ⚠️ No sites available. Make sure bootstrap was successful.
                </div>
              ) : (
                <div className="space-y-2 bg-gray-50 p-4 rounded border border-gray-200 max-h-64 overflow-y-auto">
                  {sites.map((site) => (
                    <label
                      key={site.id}
                      className="flex items-start space-x-2 p-3 rounded bg-white hover:bg-blue-50 cursor-pointer border border-gray-200"
                    >
                      <input
                        type="checkbox"
                        checked={selectedSiteNames.includes(site.contentUrl || site.name)}
                        onChange={() => toggleSite(site.contentUrl || site.name)}
                        className="mt-1"
                      />
                      <div className="flex-1">
                        <div className="font-medium text-sm">{site.displayName}</div>
                        {site.contentUrl && site.contentUrl !== site.name && (
                          <div className="text-xs text-gray-600">
                            Content URL: <code className="bg-gray-100 px-1 rounded">{site.contentUrl}</code>
                          </div>
                        )}
                        <div className="text-xs text-gray-500 mt-0.5">Site UUID: {site.id}</div>
                      </div>
                    </label>
                  ))}
                </div>
              )}
              <p className="text-xs text-gray-500 mt-2">
                💡 The UAT will only work for the sites you select here. You can select multiple sites.
              </p>
              {selectedSiteNames.length > 0 && (
                <div className="mt-2 text-sm text-blue-600">
                  ✅ {selectedSiteNames.length} site{selectedSiteNames.length > 1 ? 's' : ''} selected: {selectedSiteNames.join(', ')}
                </div>
              )}
            </div>

            {/* Connected App Configuration (Optional - for Embedding) */}
            {selectedSiteNames.length > 0 && (
              <div className="border border-blue-200 rounded p-4 bg-blue-50">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-blue-900">Connected App Configuration (Optional)</h3>
                    <p className="text-xs text-blue-700 mt-1">
                      Configure Connected App credentials per site to enable Tableau Embedding.
                      This is required for embedding dashboards in the portal.
                    </p>
                  </div>
                </div>

                <div className="space-y-4">
                  {selectedSiteNames.map((siteName) => {
                    const creds = connectedAppCredentials[siteName] || {
                      clientId: '',
                      secretId: '',
                      secretValue: '',
                      enabled: false
                    };

                    return (
                      <div key={siteName} className="border border-gray-300 rounded p-4 bg-white">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center space-x-2">
                            <input
                              type="checkbox"
                              checked={creds.enabled}
                              onChange={(e) => {
                                setConnectedAppCredentials({
                                  ...connectedAppCredentials,
                                  [siteName]: { ...creds, enabled: e.target.checked }
                                });
                              }}
                              className="h-4 w-4"
                            />
                            <label className="font-medium text-sm text-gray-900">
                              Enable Embedding for "{siteName}"
                            </label>
                          </div>
                        </div>

                        {creds.enabled && (
                          <div className="space-y-3 ml-6">
                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">
                                Connected App Client ID
                              </label>
                              <input
                                type="text"
                                value={creds.clientId}
                                onChange={(e) => {
                                  setConnectedAppCredentials({
                                    ...connectedAppCredentials,
                                    [siteName]: { ...creds, clientId: e.target.value }
                                  });
                                }}
                                placeholder="e.g., 12345678-1234-1234-1234-123456789abc"
                                className="input text-sm font-mono"
                              />
                              <p className="text-xs text-gray-500 mt-1">
                                The Client ID from your Tableau Cloud Connected App (iss claim)
                              </p>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">
                                Connected App Secret ID
                              </label>
                              <input
                                type="text"
                                value={creds.secretId}
                                onChange={(e) => {
                                  setConnectedAppCredentials({
                                    ...connectedAppCredentials,
                                    [siteName]: { ...creds, secretId: e.target.value }
                                  });
                                }}
                                placeholder="e.g., 87654321-4321-4321-4321-abcdef987654"
                                className="input text-sm font-mono"
                              />
                              <p className="text-xs text-gray-500 mt-1">
                                The Secret ID from your Connected App (kid header)
                              </p>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-gray-700 mb-1">
                                Connected App Secret Value
                              </label>
                              <input
                                type="password"
                                value={creds.secretValue}
                                onChange={(e) => {
                                  setConnectedAppCredentials({
                                    ...connectedAppCredentials,
                                    [siteName]: { ...creds, secretValue: e.target.value }
                                  });
                                }}
                                placeholder="Enter the secret value"
                                className="input text-sm font-mono"
                              />
                              <p className="text-xs text-gray-500 mt-1">
                                The Secret Value used for HS256 signing (stored encrypted)
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 p-3 bg-blue-100 border border-blue-300 rounded text-xs text-blue-900">
                  <p className="font-semibold mb-1">📘 How to create a Connected App in Tableau Cloud:</p>
                  <ol className="list-decimal list-inside space-y-1 ml-2">
                    <li>Sign in to your Tableau Cloud site</li>
                    <li>Navigate to <strong>Settings → Connected Apps</strong></li>
                    <li>Click <strong>+ New Connected App → Direct Trust</strong></li>
                    <li>Copy the Client ID, Secret ID, and Secret Value</li>
                    <li>Paste them into the fields above for each site</li>
                  </ol>
                  <p className="mt-2">
                    📖 <a
                      href="https://help.tableau.com/current/online/en-us/connected_apps_direct.htm"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-700 underline hover:text-blue-900"
                    >
                      View Tableau Documentation
                    </a>
                  </p>
                </div>
              </div>
            )}

            <div>
              <label className="label">Scopes</label>
              <div className="space-y-2 bg-gray-50 p-4 rounded">
                {[
                  {
                    value: 'tableau:tcm_sites:read',
                    label: 'TCM Sites Read',
                    description: 'Read site information',
                    required: true,
                  },
                  {
                    value: 'tableau:tcm_users:read',
                    label: 'TCM Users Read',
                    description: 'Verify user licenses',
                    required: true,
                  },
                  {
                    value: 'tableau:content:read',
                    label: 'Content Read',
                    description: 'Read workbook permissions',
                    required: true,
                  },
                  {
                    value: 'tableau:views:embed',
                    label: 'Views Embed',
                    description: 'Embed Tableau views in web applications',
                    required: true,
                  },
                  {
                    value: 'tableau:views:embed_authoring',
                    label: 'Views Embed Authoring',
                    description: 'Embed authoring views with edit capabilities',
                    required: true,
                  },
                  {
                    value: 'tableau:insights:embed',
                    label: 'Insights Embed',
                    description: 'Embed Tableau Pulse insights',
                    required: true,
                  },
                  {
                    value: 'tableau:embedding_site_settings:read',
                    label: 'Embedding Site Settings Read',
                    description: 'Read site settings for embedding configuration',
                    required: true,
                  },
                  {
                    value: 'tableau:insight_definitions_metrics:read',
                    label: 'Pulse Metrics Read',
                    description: 'Read Tableau Pulse metric definitions (required for Pulse Gallery)',
                    required: false,
                  },
                  {
                    value: 'tableau:metric_subscriptions:create',
                    label: 'Pulse Subscriptions Create',
                    description: 'Create Tableau Pulse subscriptions (required for favoriting metrics)',
                    required: false,
                  },
                  {
                    value: 'tableau:metric_subscriptions:delete',
                    label: 'Pulse Subscriptions Delete',
                    description: 'Delete Tableau Pulse subscriptions (required for unfavoriting metrics)',
                    required: false,
                  },
                  {
                    value: 'tableau:metric_subscriptions:read',
                    label: 'Pulse Subscriptions Read',
                    description: 'List Tableau Pulse subscriptions for a specified user',
                    required: false,
                  },
                  {
                    value: 'tableau:insights:read',
                    label: 'Pulse Insights Read',
                    description: 'Read Tableau Pulse insights for metrics',
                    required: false,
                  },
                  {
                    value: 'tableau:tasks:run',
                    label: 'Tasks Run',
                    description: 'Execute tasks',
                    required: false,
                  },
                  {
                    value: 'tableau:views:download',
                    label: 'Views Download',
                    description: 'Download view images and data',
                    required: false,
                  },
                ].map((scope) => (
                  <label
                    key={scope.value}
                    className={`flex items-start space-x-2 p-2 rounded ${
                      scope.required ? 'bg-blue-50' : 'bg-white'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={configForm.scopes.includes(scope.value)}
                      onChange={() => toggleScope(scope.value)}
                      disabled={scope.required}
                      className="mt-1"
                    />
                    <div className="flex-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-medium text-sm">{scope.label}</span>
                        {scope.required && (
                          <span className="text-xs bg-blue-600 text-white px-2 py-0.5 rounded">
                            Required
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-600">{scope.description}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {error && <div className="text-red-600 text-sm p-3 bg-red-50 rounded">{error}</div>}

            <button
              onClick={handleCreateConfig}
              disabled={loading || !configForm.configName || selectedSiteNames.length === 0}
              className="btn btn-primary w-full"
            >
              {loading ? 'Creating Configuration...' : 'Create UAT Configuration'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StepIndicator({
  active,
  complete,
  label,
}: {
  active: boolean;
  complete: boolean;
  label: string;
}) {
  return (
    <div
      className={`w-10 h-10 rounded-full flex items-center justify-center font-semibold ${
        complete
          ? 'bg-green-500 text-white'
          : active
          ? 'bg-blue-500 text-white'
          : 'bg-gray-200 text-gray-500'
      }`}
    >
      {complete ? '✓' : label}
    </div>
  );
}

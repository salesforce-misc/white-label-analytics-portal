import { useState, useEffect } from 'react';

export default function AdminEncryptionKey() {
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [generatedKey, setGeneratedKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [showRotationGuide, setShowRotationGuide] = useState(false);

  useEffect(() => {
    checkEncryptionKeyStatus();
  }, []);

  const checkEncryptionKeyStatus = async () => {
    try {
      const response = await fetch('/api/admin/encryption-key-status');
      const data = await response.json();
      setKeyConfigured(data.configured);
    } catch (error) {
      console.error('Failed to check encryption key status:', error);
    }
  };

  const handleGenerateClick = () => {
    if (keyConfigured) {
      // Show confirmation dialog if key is already configured
      setShowConfirmDialog(true);
    } else {
      // Generate directly if no key configured
      generateKey();
    }
  };

  const generateKey = () => {
    // Generate a cryptographically secure 64-character hex string (32 bytes)
    const array = new Uint8Array(32);
    crypto.getRandomValues(array);
    const hex = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
    setGeneratedKey(hex);
    setCopied(false);
    setShowConfirmDialog(false);
  };

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(generatedKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
      alert('Failed to copy. Please copy manually.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold text-gray-900 mb-2">Encryption Key Setup</h1>
      <p className="text-gray-600 mb-6">
        Configure the encryption key used to protect sensitive data like Tableau credentials
      </p>

      {/* Status Card */}
      <div className={`mb-6 rounded-lg border-2 p-6 ${keyConfigured ? 'bg-green-50 border-green-200' : 'bg-yellow-50 border-yellow-200'}`}>
        <div className="flex items-start">
          <div className="flex-shrink-0">
            {keyConfigured ? (
              <svg className="h-6 w-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            ) : (
              <svg className="h-6 w-6 text-yellow-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            )}
          </div>
          <div className="ml-3">
            <h3 className={`text-lg font-semibold ${keyConfigured ? 'text-green-900' : 'text-yellow-900'}`}>
              {keyConfigured ? 'Encryption Key Configured' : 'Encryption Key Not Set'}
            </h3>
            <p className={`mt-1 text-sm ${keyConfigured ? 'text-green-700' : 'text-yellow-700'}`}>
              {keyConfigured 
                ? 'The ENCRYPTION_KEY environment variable is set and the application can encrypt sensitive data.'
                : 'The ENCRYPTION_KEY environment variable is not set. Generate a key below and configure it in your deployment platform.'
              }
            </p>
          </div>
        </div>
      </div>

      {/* Warning Banner - Only show when key is already configured */}
      {keyConfigured && !generatedKey && (
        <div className="mb-6 rounded-lg border-2 border-orange-300 bg-orange-50 p-6">
          <div className="flex items-start">
            <div className="flex-shrink-0">
              <svg className="h-6 w-6 text-orange-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="ml-3">
              <h3 className="text-lg font-semibold text-orange-900">⚠️ Encryption Key Already In Use</h3>
              <p className="mt-2 text-sm text-orange-800">
                Your application is currently using an encryption key. <strong>If you have already saved Tableau credentials 
                or other sensitive data</strong>, changing the encryption key will make that data <strong>permanently unrecoverable</strong>.
              </p>
              <div className="mt-3 text-sm text-orange-800">
                <p className="font-semibold mb-2">Only generate a new key if:</p>
                <ul className="list-disc list-inside space-y-1 ml-2">
                  <li>You're setting up a <strong>new environment</strong> (staging, dev, testing)</li>
                  <li>You have <strong>NOT yet saved any sensitive data</strong> in this environment</li>
                  <li>You are performing a <strong>planned key rotation</strong> with proper backup procedures</li>
                </ul>
              </div>
              <button
                onClick={() => setShowRotationGuide(!showRotationGuide)}
                className="mt-3 text-sm text-orange-900 font-medium underline hover:text-orange-700"
              >
                {showRotationGuide ? '▼ Hide' : '▶'} Read the Key Rotation Guide before proceeding
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Key Rotation Guide - Expandable */}
      {showRotationGuide && keyConfigured && (
        <div className="mb-6 rounded-lg border-2 border-blue-200 bg-blue-50 p-6">
          <h3 className="text-lg font-semibold text-blue-900 mb-3">📖 Key Rotation Guide</h3>
          <div className="space-y-4 text-sm text-blue-800">
            <div>
              <h4 className="font-semibold mb-2">When to Rotate Your Encryption Key:</h4>
              <ul className="list-disc list-inside space-y-1 ml-2">
                <li>Security policy requirements (e.g., annual key rotation)</li>
                <li>Suspected key compromise or exposure</li>
                <li>Employee with key access has left the organization</li>
                <li>Moving to a new security architecture</li>
              </ul>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">Key Rotation Process (Advanced):</h4>
              <ol className="list-decimal list-inside space-y-2 ml-2">
                <li><strong>Backup Current Data</strong>: Export all encrypted credentials from your database</li>
                <li><strong>Document Old Key</strong>: Securely save the current encryption key for decryption</li>
                <li><strong>Generate New Key</strong>: Create a new encryption key (using this page or CLI)</li>
                <li><strong>Decrypt with Old Key</strong>: Use the old key to decrypt existing data</li>
                <li><strong>Apply New Key</strong>: Set the new key in your environment variables</li>
                <li><strong>Restart Application</strong>: Restart to load the new key</li>
                <li><strong>Re-encrypt Data</strong>: Re-enter all credentials (they'll be encrypted with new key)</li>
                <li><strong>Verify</strong>: Test that all functionality works with new key</li>
                <li><strong>Secure Old Key</strong>: Archive the old key securely (in case of emergency recovery)</li>
              </ol>
            </div>

            <div className="bg-blue-100 border border-blue-300 rounded p-3 mt-3">
              <p className="font-semibold text-blue-900">💡 Easier Alternative:</p>
              <p className="text-blue-800 mt-1">
                Instead of rotating keys in production, consider using <strong>different keys for different 
                environments</strong>. Each environment (prod, staging, dev) should have its own unique encryption key.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {showConfirmDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full p-6">
            <div className="flex items-start mb-4">
              <div className="flex-shrink-0">
                <svg className="h-8 w-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <div className="ml-3 flex-1">
                <h3 className="text-xl font-bold text-gray-900 mb-2">
                  ⚠️ Are you sure you want to generate a new encryption key?
                </h3>
                <p className="text-gray-700 mb-4">
                  <strong>Current status:</strong> Encryption key is already configured and in use.
                </p>
                
                <div className="bg-red-50 border-2 border-red-200 rounded-lg p-4 mb-4">
                  <h4 className="font-semibold text-red-900 mb-2">⚠️ If you apply a new key, you will:</h4>
                  <ul className="space-y-1 text-sm text-red-800">
                    <li className="flex items-start">
                      <span className="mr-2">❌</span>
                      <span>Make existing encrypted data <strong>permanently unrecoverable</strong></span>
                    </li>
                    <li className="flex items-start">
                      <span className="mr-2">❌</span>
                      <span>Need to <strong>re-enter all Tableau credentials</strong> and configurations</span>
                    </li>
                    <li className="flex items-start">
                      <span className="mr-2">❌</span>
                      <span>Lose access to all <strong>previously saved secure data</strong></span>
                    </li>
                  </ul>
                </div>

                <div className="bg-green-50 border-2 border-green-200 rounded-lg p-4 mb-4">
                  <h4 className="font-semibold text-green-900 mb-2">✅ This is safe if you're:</h4>
                  <ul className="space-y-1 text-sm text-green-800">
                    <li className="flex items-start">
                      <span className="mr-2">✓</span>
                      <span>Setting up a <strong>different environment</strong> (staging, dev, testing)</span>
                    </li>
                    <li className="flex items-start">
                      <span className="mr-2">✓</span>
                      <span>Starting fresh and <strong>haven't saved any data yet</strong></span>
                    </li>
                    <li className="flex items-start">
                      <span className="mr-2">✓</span>
                      <span>Performing a <strong>planned key rotation</strong> with proper backups</span>
                    </li>
                  </ul>
                </div>

                <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-4">
                  <p className="text-sm text-blue-900">
                    <strong>Note:</strong> Generating a key here does NOT automatically apply it. The key will only 
                    be shown for you to copy. Your current encryption key remains active until you manually change 
                    the environment variable and restart your application.
                  </p>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={generateKey}
                    className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-medium"
                  >
                    Yes, Generate New Key
                  </button>
                  <button
                    onClick={() => setShowConfirmDialog(false)}
                    className="px-6 py-3 bg-gray-200 text-gray-800 rounded-lg hover:bg-gray-300 transition-colors font-medium"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Key Generator Card */}
      <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4">🔐 Generate Encryption Key</h2>
        
        <div className="mb-6">
          <p className="text-gray-700 mb-4">
            Click the button below to generate a cryptographically secure 64-character encryption key:
          </p>
          
          <button
            onClick={handleGenerateClick}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
          >
            🎲 Generate New Key
          </button>
        </div>

        {generatedKey && (
          <div className="space-y-4">
            {/* Important Notice about generated key */}
            <div className="bg-blue-50 border-2 border-blue-300 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-blue-900 mb-2 flex items-center">
                <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Important: This Key Has NOT Been Applied Yet
              </h3>
              <p className="text-sm text-blue-800">
                The key below has been generated but <strong>your current encryption key is still active and unchanged</strong>. 
                Nothing will change until you manually set this new key in your environment and restart your application.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Generated Encryption Key:
              </label>
              <div className="relative">
                <textarea
                  value={generatedKey}
                  readOnly
                  rows={2}
                  className="w-full px-4 py-3 border-2 border-gray-300 rounded-lg font-mono text-sm bg-gray-50 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <button
                  onClick={copyToClipboard}
                  className="absolute top-2 right-2 px-3 py-1 bg-gray-700 text-white text-sm rounded hover:bg-gray-800 transition-colors"
                >
                  {copied ? '✓ Copied!' : '📋 Copy'}
                </button>
              </div>
            </div>

            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <h3 className="text-sm font-semibold text-green-900 mb-2">Next Steps to Apply This Key:</h3>
              <ol className="text-sm text-green-800 space-y-1 list-decimal list-inside">
                <li>Copy the encryption key above (64 characters)</li>
                <li>Set it as an environment variable in your deployment platform</li>
                <li>Restart your application to load the new key</li>
                <li>Re-enter all sensitive data (it will be encrypted with the new key)</li>
                <li>Store the key securely (password manager or vault)</li>
              </ol>
            </div>

            {keyConfigured && (
              <div className="bg-orange-50 border-2 border-orange-300 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-orange-900 mb-2 flex items-center">
                  <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  Reminder: You Have Existing Encrypted Data
                </h3>
                <p className="text-sm text-orange-800">
                  If you apply this new key, your existing Tableau credentials and other encrypted data will become 
                  unrecoverable. You'll need to re-configure everything from scratch. Make sure this is what you intend!
                </p>
              </div>
            )}

            <button
              onClick={() => setShowInstructions(!showInstructions)}
              className="text-blue-600 hover:text-blue-700 font-medium text-sm flex items-center"
            >
              {showInstructions ? '▼' : '▶'} Show platform-specific instructions
            </button>
          </div>
        )}
      </div>

      {/* Platform-Specific Instructions */}
      {showInstructions && generatedKey && (
        <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4">📖 Platform-Specific Setup Instructions</h2>
          
          <div className="space-y-6">
            {/* Heroku */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
                <span className="bg-purple-100 text-purple-800 px-2 py-1 rounded text-sm mr-2">Heroku</span>
              </h3>
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <p className="text-sm text-gray-700 mb-2">Using the Heroku CLI:</p>
                <pre className="bg-gray-900 text-green-400 p-3 rounded text-sm overflow-x-auto">
heroku config:set ENCRYPTION_KEY={generatedKey} --app your-app-name
                </pre>
                <p className="text-xs text-gray-600 mt-2">
                  Replace <code className="bg-gray-200 px-1 rounded">your-app-name</code> with your actual Heroku app name.
                  The app will automatically restart after setting the config variable.
                </p>
              </div>
            </div>

            {/* Docker */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
                <span className="bg-blue-100 text-blue-800 px-2 py-1 rounded text-sm mr-2">Docker</span>
              </h3>
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <p className="text-sm text-gray-700 mb-2">Add to your <code>.env</code> file:</p>
                <pre className="bg-gray-900 text-green-400 p-3 rounded text-sm overflow-x-auto">
ENCRYPTION_KEY={generatedKey}
                </pre>
                <p className="text-sm text-gray-700 mt-3 mb-2">Or in <code>docker-compose.yml</code>:</p>
                <pre className="bg-gray-900 text-green-400 p-3 rounded text-sm overflow-x-auto">
{`services:
  web:
    environment:
      - ENCRYPTION_KEY=${generatedKey}`}
                </pre>
              </div>
            </div>

            {/* AWS */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
                <span className="bg-orange-100 text-orange-800 px-2 py-1 rounded text-sm mr-2">AWS</span>
              </h3>
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <p className="text-sm text-gray-700 mb-2"><strong>Elastic Beanstalk:</strong></p>
                <pre className="bg-gray-900 text-green-400 p-3 rounded text-sm overflow-x-auto mb-3">
eb setenv ENCRYPTION_KEY={generatedKey}
                </pre>
                <p className="text-sm text-gray-700 mb-2"><strong>ECS/Fargate:</strong> Add to task definition environment variables</p>
                <p className="text-sm text-gray-700"><strong>Lambda:</strong> Add to function environment variables in AWS Console</p>
              </div>
            </div>

            {/* Local Development */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
                <span className="bg-gray-100 text-gray-800 px-2 py-1 rounded text-sm mr-2">Local Development</span>
              </h3>
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <p className="text-sm text-gray-700 mb-2">Create a <code>.env</code> file in your project root:</p>
                <pre className="bg-gray-900 text-green-400 p-3 rounded text-sm overflow-x-auto">
ENCRYPTION_KEY={generatedKey}
DATABASE_URL=postgresql://localhost/analytics_db
                </pre>
                <p className="text-xs text-gray-600 mt-2">
                  ⚠️ <strong>Important:</strong> Add <code>.env</code> to your <code>.gitignore</code> file to prevent committing secrets to version control!
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Security Warning Card */}
      <div className="bg-red-50 border-2 border-red-200 rounded-lg p-6 mb-6">
        <h3 className="text-lg font-semibold text-red-900 mb-3 flex items-center">
          <svg className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          Critical Security Warnings
        </h3>
        <ul className="text-sm text-red-800 space-y-2">
          <li className="flex items-start">
            <span className="mr-2">🚫</span>
            <span><strong>Never commit the encryption key to version control</strong> - Add .env to .gitignore</span>
          </li>
          <li className="flex items-start">
            <span className="mr-2">🔒</span>
            <span><strong>Keep the key secure</strong> - Anyone with this key can decrypt your sensitive data</span>
          </li>
          <li className="flex items-start">
            <span className="mr-2">⚠️</span>
            <span><strong>Never change the key after encrypting data</strong> - Changing it will make existing encrypted data unrecoverable</span>
          </li>
          <li className="flex items-start">
            <span className="mr-2">💾</span>
            <span><strong>Back up the key securely</strong> - Store it in a password manager or secure vault</span>
          </li>
          <li className="flex items-start">
            <span className="mr-2">🔑</span>
            <span><strong>Use different keys for different environments</strong> - Production, staging, and development should each have unique keys</span>
          </li>
        </ul>
      </div>

      {/* Technical Information */}
      <div className="bg-white rounded-lg shadow p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-3">Technical Details</h3>
        <div className="space-y-2 text-sm text-gray-700">
          <div className="flex">
            <span className="font-medium w-32">Algorithm:</span>
            <span>AES-256-GCM (Advanced Encryption Standard with Galois/Counter Mode)</span>
          </div>
          <div className="flex">
            <span className="font-medium w-32">Key Length:</span>
            <span>32 bytes (64 hexadecimal characters)</span>
          </div>
          <div className="flex">
            <span className="font-medium w-32">Purpose:</span>
            <span>Encrypts Tableau credentials, PATs, and other sensitive configuration data</span>
          </div>
          <div className="flex">
            <span className="font-medium w-32">Storage:</span>
            <span>Environment variable (not stored in database or codebase)</span>
          </div>
          <div className="flex">
            <span className="font-medium w-32">Generation:</span>
            <span>Client-side using Web Crypto API (no data sent to server)</span>
          </div>
        </div>
      </div>
    </div>
  );
}

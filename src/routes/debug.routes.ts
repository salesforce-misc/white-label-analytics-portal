import { Router, Request, Response } from 'express';
import pool from '../config/database';

const router = Router();

// Debug page for testing Tableau Embedding with Connected App JWT
router.get('/embedding-test', async (req: Request, res: Response) => {
  const { siteName, podName, viewUrl, testEmail } = req.query;

  // Get active UAT configuration from database
  let defaultSiteName = siteName as string || 'roy-partnersolutions';
  let defaultPodName = podName as string || '';
  let defaultViewUrl = viewUrl as string || 'Superstore/Overview';
  let defaultTestEmail = testEmail as string || '';

  try {
    // Query active UAT config to get actual site and pod names
    const result = await pool.query(
      'SELECT site_name, pod_name FROM uat_config WHERE is_active = true LIMIT 1'
    );

    if (result.rows.length > 0) {
      const uatConfig = result.rows[0];

      // Use UAT config values if query params not provided
      if (!siteName && uatConfig.site_name) {
        // site_name might be comma-separated, take the first one
        const sites = uatConfig.site_name.split(',').map((s: string) => s.trim());
        defaultSiteName = sites[0];
      }

      if (!podName && uatConfig.pod_name) {
        // pod_name might be comma-separated, take the first one
        const pods = uatConfig.pod_name.split(',').map((p: string) => p.trim());
        defaultPodName = pods[0];
      } else if (podName) {
        // Use the provided pod name
        defaultPodName = podName as string;
      }

      console.log('✅ Using UAT config defaults:');
      console.log(`   Site Name: ${defaultSiteName}`);
      console.log(`   Pod Name: ${defaultPodName}`);
    }
  } catch (error) {
    console.error('⚠️ Failed to fetch UAT config for defaults:', error);
    // Fall back to hardcoded defaults if query param wasn't provided
    if (!podName) {
      defaultPodName = 'prod-apsoutheast-b';
    }
  }

  const htmlPage = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Tableau Embedding Test - Connected App JWT</title>
  <script type="module" src="https://${defaultPodName}.online.tableau.com/javascripts/api/tableau.embedding.3.latest.min.js"></script>
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      max-width: 1400px;
      margin: 0 auto;
      padding: 20px;
      background: #f5f5f5;
    }
    .container {
      background: white;
      border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,0.1);
      padding: 20px;
      margin-bottom: 20px;
    }
    h1 {
      color: #333;
      border-bottom: 3px solid #4CAF50;
      padding-bottom: 10px;
    }
    .info {
      background: #e3f2fd;
      padding: 15px;
      border-radius: 5px;
      margin: 10px 0;
      border-left: 4px solid #2196F3;
    }
    .error {
      background: #ffebee;
      padding: 15px;
      border-radius: 5px;
      margin: 10px 0;
      border-left: 4px solid #f44336;
    }
    .success {
      background: #e8f5e9;
      padding: 15px;
      border-radius: 5px;
      margin: 10px 0;
      border-left: 4px solid #4CAF50;
    }
    .token-display {
      font-family: 'Courier New', monospace;
      background: #f5f5f5;
      padding: 10px;
      border-radius: 3px;
      word-break: break-all;
      font-size: 12px;
      max-height: 150px;
      overflow-y: auto;
    }
    button {
      background: #2196F3;
      color: white;
      border: none;
      padding: 10px 20px;
      border-radius: 5px;
      cursor: pointer;
      font-size: 14px;
      margin-right: 10px;
    }
    button:hover {
      background: #1976D2;
    }
    button:disabled {
      background: #ccc;
      cursor: not-allowed;
    }
    #viz-container {
      width: 100%;
      height: 800px;
      border: 2px solid #ddd;
      border-radius: 5px;
      background: white;
    }
    .log-entry {
      padding: 8px;
      margin: 5px 0;
      border-radius: 3px;
      font-size: 13px;
      font-family: 'Courier New', monospace;
    }
    .log-error {
      background: #ffebee;
      color: #c62828;
    }
    .log-success {
      background: #e8f5e9;
      color: #2e7d32;
    }
    .log-info {
      background: #e3f2fd;
      color: #1565c0;
    }
    pre {
      background: #f5f5f5;
      padding: 10px;
      border-radius: 5px;
      overflow-x: auto;
    }
    .controls {
      margin: 20px 0;
    }
  </style>
</head>
<body>
  <h1>🧪 Tableau Embedding Test - Connected App JWT</h1>

  <div class="container">
    <h2>Configuration</h2>
    <div class="info">
      <strong>Test Email (sub claim):</strong> ${defaultTestEmail || '<em>Not specified - will use logged-in user</em>'}<br>
      <strong>Site Name:</strong> ${defaultSiteName}<br>
      <strong>Pod Name:</strong> ${defaultPodName}<br>
      <strong>View Path:</strong> ${defaultViewUrl}<br>
      <strong>Full URL:</strong> https://${defaultPodName}.online.tableau.com/#/site/${defaultSiteName}/views/${defaultViewUrl}
    </div>
  </div>

  <div class="container">
    <h2>JWT Token</h2>
    <div class="controls">
      <button onclick="fetchToken()">🔑 Fetch New Token</button>
      <button onclick="loadViz()" id="loadBtn" disabled>📊 Load Visualization</button>
      <button onclick="clearLogs()">🗑️ Clear Logs</button>
    </div>
    <div id="token-status"></div>
    <div id="token-display" style="display:none;">
      <h3>Token (JWT):</h3>
      <div class="token-display" id="token-value"></div>
    </div>
  </div>

  <div class="container">
    <h2>Event Logs</h2>
    <div id="logs"></div>
  </div>

  <div class="container">
    <h2>Tableau Visualization</h2>
    <div id="viz-container"></div>
  </div>

  <script>
    let currentToken = null;
    let vizElement = null;

    function log(message, type = 'info') {
      const logs = document.getElementById('logs');
      const entry = document.createElement('div');
      entry.className = 'log-entry log-' + type;
      const timestamp = new Date().toLocaleTimeString();
      entry.innerHTML = '<strong>[' + timestamp + ']</strong> ' + message;
      logs.insertBefore(entry, logs.firstChild);
    }

    function clearLogs() {
      document.getElementById('logs').innerHTML = '';
      log('Logs cleared', 'info');
    }

    async function fetchToken() {
      log('🔄 Fetching token from /api/tableau/token...', 'info');
      document.getElementById('token-status').innerHTML = '<div class="info">⏳ Fetching token...</div>';

      try {
        const testEmailParam = '${defaultTestEmail}' ? '&testEmail=' + encodeURIComponent('${defaultTestEmail}') : '';
        const response = await fetch('/api/tableau/token?purpose=embedding&siteName=${defaultSiteName}' + testEmailParam);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || 'Failed to fetch token');
        }

        currentToken = data.token;
        document.getElementById('token-value').textContent = currentToken;
        document.getElementById('token-display').style.display = 'block';
        document.getElementById('token-status').innerHTML = '<div class="success">✅ Token fetched successfully!</div>';
        document.getElementById('loadBtn').disabled = false;

        log('✅ Token fetched successfully (length: ' + currentToken.length + ')', 'success');

        // Decode JWT header and payload for debugging
        try {
          const parts = currentToken.split('.');
          const header = JSON.parse(atob(parts[0]));
          const payload = JSON.parse(atob(parts[1]));

          log('📋 JWT Header: ' + JSON.stringify(header, null, 2), 'info');
          log('📋 JWT Payload: ' + JSON.stringify({
            iss: payload.iss,
            sub: payload.sub,
            aud: payload.aud,
            exp: payload.exp + ' (' + new Date(payload.exp * 1000).toLocaleString() + ')',
            scp: payload.scp
          }, null, 2), 'info');
        } catch (e) {
          log('⚠️ Could not decode JWT: ' + e.message, 'error');
        }

      } catch (error) {
        document.getElementById('token-status').innerHTML = '<div class="error">❌ Error: ' + error.message + '</div>';
        log('❌ Token fetch failed: ' + error.message, 'error');

        if (error.message.includes('No Connected App credentials')) {
          log('💡 Hint: Configure Connected App credentials in Admin Panel → UAT Configurations', 'info');
        }
      }
    }

    function loadViz() {
      if (!currentToken) {
        alert('Please fetch a token first');
        return;
      }

      log('📊 Loading Tableau visualization...', 'info');

      // Clear previous viz
      const container = document.getElementById('viz-container');
      container.innerHTML = '';

      // Create tableau-viz element
      vizElement = document.createElement('tableau-viz');
      vizElement.id = 'tableau-viz';
      vizElement.setAttribute('src', 'https://${defaultPodName}.online.tableau.com/#/site/${defaultSiteName}/views/${defaultViewUrl}');
      vizElement.setAttribute('token', currentToken);
      vizElement.setAttribute('toolbar', 'bottom');
      vizElement.style.width = '100%';
      vizElement.style.height = '100%';

      // Add event listeners
      vizElement.addEventListener('firstinteractive', handleFirstInteractive);
      vizElement.addEventListener('vizloaderror', handleVizLoadError);

      container.appendChild(vizElement);

      log('🔄 Tableau viz element created and token set', 'info');
    }

    function handleFirstInteractive(e) {
      log('✅ SUCCESS! Tableau viz loaded successfully (firstinteractive event)', 'success');
      console.log('firstinteractive event:', e);
    }

    function handleVizLoadError(e) {
      log('❌ VizLoadError event fired', 'error');

      console.error('VizLoadError full event:', e);
      console.error('Error detail:', e.detail);

      const detail = e.detail;

      // Display error details
      let errorHtml = '<div class="error">';
      errorHtml += '<h3>❌ Tableau VizLoadError Details:</h3>';
      errorHtml += '<pre>' + JSON.stringify(detail, null, 2) + '</pre>';

      if (detail.message) {
        errorHtml += '<p><strong>Message:</strong> ' + detail.message + '</p>';

        // Try to parse message as JSON (Tableau sometimes returns JSON in message)
        try {
          const parsedMessage = JSON.parse(detail.message);
          errorHtml += '<p><strong>Parsed Message:</strong></p>';
          errorHtml += '<pre>' + JSON.stringify(parsedMessage, null, 2) + '</pre>';
        } catch (e) {
          // Message is not JSON, that's OK
        }
      }

      if (detail.errorCode) {
        errorHtml += '<p><strong>Error Code:</strong> ' + detail.errorCode + '</p>';
      }

      errorHtml += '</div>';

      document.getElementById('logs').insertAdjacentHTML('afterbegin', errorHtml);

      log('📋 Check error details above ⬆️', 'error');
      log('💡 Common issues: Invalid JWT structure, missing claims, expired token, wrong Connected App credentials', 'info');
    }

    // Auto-fetch token on page load
    window.addEventListener('DOMContentLoaded', () => {
      log('🚀 Page loaded. Ready to test Tableau Embedding.', 'info');
      log('📖 Instructions: 1) Fetch Token → 2) Load Visualization → 3) Check for errors', 'info');
      fetchToken();
    });
  </script>
</body>
</html>
  `;

  res.send(htmlPage);
});

export default router;

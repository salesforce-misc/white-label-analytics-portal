import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { userAPI, tableauAPI } from '../services/api';

// Declare Tableau web component for TypeScript
declare global {
  namespace JSX {
    interface IntrinsicElements {
      'tableau-viz': any;
    }
  }
}

export default function TestDashboard() {
  const { siteName, workbookId, viewContentUrl } = useParams<{ siteName: string; workbookId: string; viewContentUrl: string }>();
  const navigate = useNavigate();

  const [token, setToken] = useState<string>('');
  const [podName, setPodName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [vizError, setVizError] = useState<string | null>(null);

  const decodedViewContentUrl = viewContentUrl ? decodeURIComponent(viewContentUrl) : '';

  useEffect(() => {
    if (siteName && workbookId && viewContentUrl) {
      loadDashboard();
    }
  }, [siteName, workbookId, viewContentUrl]);

  // Add Tableau viz error listeners for test dashboard
  useEffect(() => {
    if (!token || !tableauUrl) return;

    const vizElement = document.getElementById('tableau-viz-test') as any;
    if (!vizElement) return;

    const handleFirstInteractive = () => {
      console.log('🧪✅ Test Dashboard - Tableau viz loaded successfully');
      setVizError(null); // Clear any previous errors
    };

    const handleVizLoadError = (event: any) => {
      console.error('🧪❌ Test Dashboard - Viz load error:', event);
      console.error('🧪 Error details:', {
        message: event.detail?.message,
        errorCode: event.detail?.errorCode,
        detail: event.detail
      });

      const errorMessage = event.detail?.message || event.detail?.errorCode || 'Failed to load Tableau visualization. Check console for details.';
      setVizError(`Embedding Error: ${errorMessage}`);
    };

    // Add event listeners
    vizElement.addEventListener('firstinteractive', handleFirstInteractive);
    vizElement.addEventListener('vizloaderror', handleVizLoadError);

    console.log('🧪 Test Dashboard - Event listeners attached');

    // Cleanup listeners on unmount or when dependencies change
    return () => {
      vizElement?.removeEventListener('firstinteractive', handleFirstInteractive);
      vizElement?.removeEventListener('vizloaderror', handleVizLoadError);
    };
  }, [token, tableauUrl]);

  const loadDashboard = async () => {
    try {
      // Get sites to find the pod name for this site
      const sitesResponse = await userAPI.getSites();

      const site = sitesResponse.data.find((s: any) => s.siteName === siteName);
      if (!site) {
        throw new Error(`Site ${siteName} not found in configuration`);
      }
      setPodName(site.podName);

      // Request embedding token with siteName parameter
      // This will generate a Connected App JWT (HS256) for embedding
      const tokenResponse = await tableauAPI.getToken({ purpose: 'embedding', siteName: siteName || '' });
      setToken(tokenResponse.data.token);

      console.log('🧪 Test Dashboard - Token obtained:', tokenResponse.data.token.substring(0, 50) + '...');
      console.log('🧪 Test Dashboard - Pod name:', site.podName);
      console.log('🧪 Test Dashboard - Site name:', siteName);
      console.log('🧪 Test Dashboard - View URL:', decodedViewContentUrl);
    } catch (error: any) {
      setError(error.response?.data?.error || 'Failed to load dashboard');
      console.error('🧪 Test Dashboard - Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const getActiveSheetInfo = async () => {
    const vizElement = document.getElementById('tableau-viz-test') as any;
    if (!vizElement) {
      alert("Tableau viz not found yet.");
      return;
    }
    try {
      const workbook = vizElement.workbook;
      if (!workbook) {
        alert("Workbook not loaded yet. Please wait for the viz to load.");
        return;
      }
      const activeSheet = workbook.activeSheet;
      const sheetName = activeSheet.name;
      const sheetType = activeSheet.sheetType;
      alert(`✅ Active Sheet: ${sheetName}\nSheet Type: ${sheetType}`);
    } catch (error) {
      alert(`❌ Error getting sheet info: ${error}`);
    }
  };

  const tableauUrl = podName && siteName && decodedViewContentUrl
    ? `https://${podName}.online.tableau.com/t/${siteName}/views/${decodedViewContentUrl}`
    : '';

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-xl text-gray-600">Loading test dashboard...</div>
      </div>
    );
  }

  if (error || !tableauUrl || !token) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <div className="card">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Test Dashboard Error</h2>
          <p className="text-gray-600 mb-6">{error || 'Unable to load dashboard'}</p>
          <button onClick={() => navigate('/gallery')} className="btn btn-primary">
            Back to Gallery
          </button>
        </div>
      </div>
    );
  }

  const viewName = decodedViewContentUrl.split('/').pop() || 'Test Dashboard';

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Test Header */}
      <div className="bg-yellow-100 border-b-4 border-yellow-400 px-4 py-3">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/gallery')}
              className="text-gray-700 hover:text-gray-900"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <div className="flex-1">
              <h1 className="text-xl font-bold text-yellow-900">🧪 TEST DASHBOARD MODE</h1>
              <p className="text-sm text-yellow-800">{viewName}</p>
            </div>
            <button
              onClick={getActiveSheetInfo}
              className="px-4 py-2 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 font-semibold"
            >
              Get Sheet Info
            </button>
          </div>
          <div className="mt-2 text-xs font-mono text-yellow-800">
            <div>URL: {tableauUrl}</div>
            <div>Token: {token.substring(0, 50)}...</div>
          </div>
        </div>
      </div>

      {/* Tableau Viz */}
      <div className="flex-1 overflow-hidden p-4">
        <div className="h-full border-4 border-yellow-400 rounded-lg overflow-hidden bg-white">
          {vizError ? (
            <div className="flex items-center justify-center h-full p-4">
              <div className="max-w-md bg-red-50 border-2 border-red-400 rounded-lg p-6 text-center">
                <h3 className="text-xl font-bold text-red-900 mb-2">❌ Viz Error</h3>
                <p className="text-red-800 text-sm font-mono">{vizError}</p>
                <button
                  onClick={() => window.location.reload()}
                  className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                >
                  Retry
                </button>
              </div>
            </div>
          ) : (
            <tableau-viz
              id="tableau-viz-test"
              src={tableauUrl}
              token={token}
              hide-tabs
              toolbar="bottom"
              style={{ width: '100%', height: '100%' }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

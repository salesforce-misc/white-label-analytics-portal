import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { userAPI, tableauAPI } from '../services/api';
import type { UserPreference } from '../types';

export default function DashboardView() {
  const { siteName, podName, workbookId, viewContentUrl } = useParams<{ siteName: string; podName: string; workbookId: string; viewContentUrl: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoriteId, setFavoriteId] = useState<number | null>(null);
  const [savingFavorite, setSavingFavorite] = useState(false);
  const [token, setToken] = useState('');
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [embeddingError, setEmbeddingError] = useState('');
  const vizContainerRef = useRef<HTMLDivElement>(null);
  const vizElementRef = useRef<any>(null);
  const tokenRefreshInterval = useRef<NodeJS.Timeout | null>(null);

  const decodedViewContentUrl = viewContentUrl ? decodeURIComponent(viewContentUrl) : '';

  // Remove "/sheets/" from the viewContentUrl for proper Tableau embedding
  const cleanedViewContentUrl = decodedViewContentUrl.replace('/sheets/', '/');

  // Load Tableau Embedding script from the correct pod
  useEffect(() => {
    if (!podName) return;

    const scriptId = 'tableau-embedding-script';
    if (document.getElementById(scriptId)) {
      setScriptLoaded(true);
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'module';
    script.src = `https://${podName}.online.tableau.com/javascripts/api/tableau.embedding.3.latest.min.js`;
    script.onload = () => {
      console.log('Tableau Embedding script loaded successfully');
      setScriptLoaded(true);
    };
    script.onerror = () => {
      console.error('Failed to load Tableau Embedding script');
      setEmbeddingError('Failed to load Tableau Embedding library');
    };
    document.head.appendChild(script);

    return () => {
      const existingScript = document.getElementById(scriptId);
      if (existingScript) {
        existingScript.remove();
      }
    };
  }, [podName]);

  // Generate JWT token
  useEffect(() => {
    if (!scriptLoaded || !siteName) return;

    const generateToken = async () => {
      try {
        const response = await tableauAPI.getToken({
          purpose: 'embedding',
          siteName: siteName,
        });
        setToken(response.data.token);
        setLoading(false);
      } catch (err) {
        console.error('Failed to generate token:', err);
        setEmbeddingError('Failed to generate authentication token');
        setLoading(false);
      }
    };

    generateToken();

    // Refresh token every 9 minutes (tokens are valid for 10 minutes)
    tokenRefreshInterval.current = setInterval(generateToken, 9 * 60 * 1000);

    return () => {
      if (tokenRefreshInterval.current) {
        clearInterval(tokenRefreshInterval.current);
      }
    };
  }, [scriptLoaded, siteName]);

  // Create and load the viz
  useEffect(() => {
    if (!scriptLoaded || !token || !siteName || !podName || !cleanedViewContentUrl || !vizContainerRef.current) {
      return;
    }

    // Clear any existing viz
    if (vizElementRef.current) {
      vizElementRef.current.remove();
      vizElementRef.current = null;
    }
    vizContainerRef.current.innerHTML = '';

    // Calculate the available height for the viz
    // Account for header (approximately 80px) to get remaining viewport height
    const availableHeight = window.innerHeight - 80;

    // Create the viz element
    const vizElement = document.createElement('tableau-viz');
    vizElement.id = 'tableau-viz';
    vizElement.setAttribute('src', `https://${podName}.online.tableau.com/#/site/${siteName}/views/${cleanedViewContentUrl}`);
    vizElement.setAttribute('token', token);
    vizElement.setAttribute('width', '100%');
    vizElement.setAttribute('height', `${availableHeight}px`);
    vizElement.setAttribute('toolbar', 'bottom');
    vizElement.setAttribute('hide-tabs', 'true');

    // Add event listeners
    vizElement.addEventListener('firstinteractive', () => {
      console.log('Dashboard loaded successfully');
    });

    vizElement.addEventListener('error', (event: any) => {
      console.error('Tableau Viz error:', event.detail);
      setEmbeddingError(`Failed to load dashboard: ${event.detail?.message || 'Unknown error'}`);
    });

    vizContainerRef.current.appendChild(vizElement);
    vizElementRef.current = vizElement;

    // Handle window resize to adjust viz height dynamically
    const handleResize = () => {
      if (vizElementRef.current) {
        const newHeight = window.innerHeight - 80;
        vizElementRef.current.setAttribute('height', `${newHeight}px`);
      }
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (vizElementRef.current) {
        vizElementRef.current.remove();
        vizElementRef.current = null;
      }
    };
  }, [scriptLoaded, token, siteName, podName, cleanedViewContentUrl]);

  // Check if dashboard is favorited
  useEffect(() => {
    if (siteName && workbookId && viewContentUrl) {
      checkIfFavorited();
    }
  }, [siteName, workbookId, viewContentUrl]);

  const checkIfFavorited = async () => {
    if (!siteName || !workbookId || !viewContentUrl) return;

    try {
      const response = await userAPI.checkFavorite(siteName, workbookId, decodedViewContentUrl);
      setIsFavorite(response.data.isFavorite);
      setFavoriteId(response.data.favoriteId);
    } catch (error) {
      console.error('Failed to check favorite status:', error);
    }
  };

  const handleToggleFavorite = async () => {
    if (!siteName || !podName || !workbookId || !viewContentUrl) return;

    setSavingFavorite(true);
    try {
      if (isFavorite && favoriteId) {
        // Remove from favorites
        await userAPI.removeFavorite(favoriteId);
        setIsFavorite(false);
        setFavoriteId(null);
      } else {
        // Add to favorites
        const viewName = decodedViewContentUrl.split('/').pop() || '';
        const response = await userAPI.addFavorite({
          siteName,
          podName,
          workbookId,
          viewContentUrl: decodedViewContentUrl,
          viewName,
          workbookName: workbookId, // We could extract this from somewhere if available
        });
        setIsFavorite(true);
        setFavoriteId(response.data.id);
      }
    } catch (error) {
      console.error('Failed to toggle favorite:', error);
      alert('Failed to update favorite');
    } finally {
      setSavingFavorite(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-xl text-gray-600">Loading dashboard...</div>
      </div>
    );
  }

  if (error || embeddingError) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <div className="card">
          <svg
            className="w-16 h-16 text-red-500 mx-auto mb-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Dashboard Error</h2>
          <p className="text-gray-600 mb-6">{error || embeddingError}</p>
          <button onClick={() => navigate('/gallery')} className="btn btn-primary">
            Back to Gallery
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/gallery')}
              className="text-gray-600 hover:text-gray-900 transition-colors"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M10 19l-7-7m0 0l7-7m-7 7h18"
                />
              </svg>
            </button>
            <h1 className="text-xl font-semibold text-gray-900">
              {decodedViewContentUrl.split('/').pop()}
            </h1>
          </div>
          <button
            onClick={handleToggleFavorite}
            disabled={savingFavorite}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg transition-colors ${
              isFavorite
                ? 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            {savingFavorite ? (
              <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                  fill="none"
                />
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                />
              </svg>
            ) : (
              <svg
                className="w-5 h-5"
                fill={isFavorite ? 'currentColor' : 'none'}
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
                />
              </svg>
            )}
            <span>{isFavorite ? 'Favorited' : 'Add to Favorites'}</span>
          </button>
        </div>
      </div>

      {/* Viz Container - Direct embedding */}
      <div className="flex-1" ref={vizContainerRef} style={{ width: '100%', height: '100%' }} />
    </div>
  );
}

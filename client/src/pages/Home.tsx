import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import vegaEmbed from 'vega-embed';
import { userAPI, tableauAPI, pulseAPI } from '../services/api';
import type { User, FavoriteDashboard, FavoritePulseMetric } from '../types';

interface HomeProps {
  user: User;
}

interface PulseDefinitionGroup {
  definition_id: string;
  definition_name: string;
  definition_description: string | null;
  site_name: string;
  pod_name: string;
  definition: any;
  subscriptions: Array<{
    subscription_id: string;
    metric_id: string;
    metric_name: string;
    metric: any;
    created_at: string;
  }>;
}

// Vega Visualization Component
function VegaVisualization({ spec }: { spec: any }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!containerRef.current || !spec) return;

    console.log('🔍 VegaVisualization: Starting render');
    console.log('📊 Spec preview:', JSON.stringify(spec).substring(0, 300));
    console.log('🔧 vegaEmbed available:', typeof vegaEmbed);

    setLoading(true);
    setError(null);

    // Clear any previous visualization
    containerRef.current.innerHTML = '<div style="padding: 20px; text-align: center; color: #666;">Loading visualization...</div>';

    // Small delay to ensure DOM is ready
    const timer = setTimeout(() => {
      if (!containerRef.current) return;

      try {
        console.log('🎨 Calling vegaEmbed...');
        vegaEmbed(containerRef.current, spec, {
          actions: false,
          renderer: 'svg',
          width: 'container',
          height: 300,
          tooltip: {
            sanitize: false, // Allow HTML in tooltips
          },
        }).then((result) => {
          console.log('✅ Vega visualization embedded successfully!');
          console.log('📈 View:', result.view);
          setLoading(false);
        }).catch((err) => {
          console.error('❌ Error embedding Vega-Lite visualization:', err);
          console.error('❌ Error stack:', err.stack);
          const errorMsg = `Visualization error: ${err.message || err.toString()}`;
          setError(errorMsg);
          setLoading(false);
          if (containerRef.current) {
            containerRef.current.innerHTML = `<div style="padding: 20px; background-color: #fee; border: 1px solid #fcc; border-radius: 8px; color: #c00;">${errorMsg}</div>`;
          }
        });
      } catch (err: any) {
        console.error('❌ Sync error calling vegaEmbed:', err);
        setError(err.message);
        setLoading(false);
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [spec]);

  return (
    <div style={{ width: '100%', minHeight: '300px', backgroundColor: '#f9fafb', borderRadius: '8px', padding: '16px' }}>
      {loading && !error && <div style={{ textAlign: 'center', color: '#666' }}>Initializing...</div>}
      <div ref={containerRef} className="vega-visualization" style={{ width: '100%', minHeight: '250px' }} />
    </div>
  );
}

export default function Home({ user }: HomeProps) {
  const navigate = useNavigate();
  const [favorites, setFavorites] = useState<FavoriteDashboard[]>([]);
  const [pulseFavorites, setPulseFavorites] = useState<PulseDefinitionGroup[]>([]);
  const [expandedDefinitions, setExpandedDefinitions] = useState<Set<string>>(new Set());
  const [selectedFavorite, setSelectedFavorite] = useState<FavoriteDashboard | null>(null);
  const [selectedPulseMetric, setSelectedPulseMetric] = useState<{
    subscription: any;
    definitionGroup: PulseDefinitionGroup
  } | null>(null);
  const [pulseInsights, setPulseInsights] = useState<any | null>(null);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingPulseFavorites, setLoadingPulseFavorites] = useState(true);
  const [token, setToken] = useState('');
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [pulseToken, setPulseToken] = useState('');
  const [pulseScriptLoaded, setPulseScriptLoaded] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeInsightTab, setActiveInsightTab] = useState(0);
  const [expandedInsightCards, setExpandedInsightCards] = useState<Set<string>>(new Set());
  const vizContainerRef = useRef<HTMLDivElement>(null);
  const vizElementRef = useRef<any>(null);
  const pulseContainerRef = useRef<HTMLDivElement>(null);
  const pulseElementRef = useRef<any>(null);

  // Load both dashboard and Pulse favorites on mount
  useEffect(() => {
    const loadAllFavorites = async () => {
      await Promise.all([
        loadFavorites(),
        loadPulseFavorites()
      ]);
    };

    loadAllFavorites();
  }, []);

  // After both APIs complete, determine if sidebar should be visible
  useEffect(() => {
    // Only run this check after both APIs have completed loading
    if (!loading && !loadingPulseFavorites) {
      const hasFavorites = favorites.length > 0 || pulseFavorites.length > 0;

      // Only hide sidebar if there are no favorites of any type
      if (!hasFavorites) {
        setSidebarCollapsed(true);
      } else {
        // Keep sidebar visible if there are any favorites
        setSidebarCollapsed(false);
      }

      console.log('✅ Favorites loaded - Dashboard:', favorites.length, 'Pulse:', pulseFavorites.length);
      console.log('   Sidebar visible:', hasFavorites);
    }
  }, [loading, loadingPulseFavorites, favorites, pulseFavorites]);

  // Load Tableau Embedding script when a favorite is selected
  useEffect(() => {
    if (!selectedFavorite) return;

    const podName = selectedFavorite.pod_name;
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
      console.log('Tableau Embedding script loaded');
      setScriptLoaded(true);
    };
    script.onerror = () => {
      console.error('Failed to load Tableau Embedding script');
    };
    document.head.appendChild(script);

    return () => {
      const existingScript = document.getElementById(scriptId);
      if (existingScript) {
        existingScript.remove();
        setScriptLoaded(false);
      }
    };
  }, [selectedFavorite]);

  // Generate JWT token when script is loaded
  useEffect(() => {
    if (!scriptLoaded || !selectedFavorite) return;

    const generateToken = async () => {
      try {
        const response = await tableauAPI.getToken({
          purpose: 'embedding',
          siteName: selectedFavorite.site_name,
        });
        setToken(response.data.token);
      } catch (err) {
        console.error('Failed to generate token:', err);
      }
    };

    generateToken();
  }, [scriptLoaded, selectedFavorite]);

  // Create and load the viz when token is available
  useEffect(() => {
    if (!scriptLoaded || !token || !selectedFavorite || !vizContainerRef.current) {
      return;
    }

    // Clear any existing viz
    if (vizElementRef.current) {
      vizElementRef.current.remove();
      vizElementRef.current = null;
    }
    vizContainerRef.current.innerHTML = '';

    // Calculate available height (full viewport minus header/sidebar constraints)
    const availableHeight = window.innerHeight - 80;

    // Clean the view content URL (remove /sheets/ if present)
    const cleanedViewContentUrl = selectedFavorite.view_content_url.replace('/sheets/', '/');

    // Create the viz element
    const vizElement = document.createElement('tableau-viz');
    vizElement.id = 'tableau-viz';
    vizElement.setAttribute('src', `https://${selectedFavorite.pod_name}.online.tableau.com/#/site/${selectedFavorite.site_name}/views/${cleanedViewContentUrl}`);
    vizElement.setAttribute('token', token);
    vizElement.setAttribute('width', '100%');
    vizElement.setAttribute('height', `${availableHeight}px`);
    vizElement.setAttribute('toolbar', 'bottom');
    vizElement.setAttribute('hide-tabs', 'true');

    vizElement.addEventListener('firstinteractive', () => {
      console.log('Dashboard loaded successfully');
    });

    vizElement.addEventListener('error', (event: any) => {
      console.error('Tableau Viz error:', event.detail);
    });

    vizContainerRef.current.appendChild(vizElement);
    vizElementRef.current = vizElement;

    // Handle window resize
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
  }, [scriptLoaded, token, selectedFavorite]);

  // Load Tableau Embedding script for Pulse when a Pulse metric is selected
  useEffect(() => {
    if (!selectedPulseMetric) return;

    const podName = selectedPulseMetric.definitionGroup.pod_name;
    const scriptId = 'tableau-pulse-embedding-script';

    // Check if script already exists OR if Tableau library is already available
    if (document.getElementById(scriptId)) {
      console.log('✅ Tableau Pulse script element already exists');
      // Even if script exists, check if library is actually loaded
      const checkLibrary = setInterval(() => {
        // @ts-ignore - Check if customElements has tableau-pulse
        if (window.customElements && window.customElements.get('tableau-pulse')) {
          console.log('✅ Tableau Pulse library is available');
          clearInterval(checkLibrary);
          setPulseScriptLoaded(true);
        }
      }, 100);

      // Timeout after 5 seconds
      setTimeout(() => {
        clearInterval(checkLibrary);
        console.log('⚠️ Timeout waiting for Tableau Pulse library - assuming it loaded');
        setPulseScriptLoaded(true);
      }, 5000);
      return;
    }

    const scriptUrl = `https://${podName}.online.tableau.com/javascripts/api/tableau.embedding.3.latest.min.js`;
    console.log('📊 Loading Tableau Pulse Embedding script from:', podName);
    console.log('📊 Full script URL:', scriptUrl);

    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'module';
    script.src = scriptUrl;

    // Poll for the library to be available instead of relying on onload
    let pollInterval: NodeJS.Timeout;

    script.onload = () => {
      console.log('✅ Script onload fired - checking for Tableau Pulse library...');

      // Start polling for the custom element to be registered
      pollInterval = setInterval(() => {
        // @ts-ignore - Check if customElements has tableau-pulse
        if (window.customElements && window.customElements.get('tableau-pulse')) {
          console.log('✅ Tableau Pulse library loaded and registered');
          clearInterval(pollInterval);
          setPulseScriptLoaded(true);
        }
      }, 100);

      // Timeout after 5 seconds
      setTimeout(() => {
        if (pollInterval) clearInterval(pollInterval);
        console.log('⚠️ Timeout - assuming Tableau Pulse library loaded');
        setPulseScriptLoaded(true);
      }, 5000);
    };

    script.onerror = (error) => {
      console.error('❌ Failed to load Tableau Pulse Embedding script');
      console.error('❌ Error details:', error);
      console.error('❌ Script URL was:', scriptUrl);
      if (pollInterval) clearInterval(pollInterval);
    };

    console.log('📊 Appending script to document.head...');
    document.head.appendChild(script);
    console.log('📊 Script element appended');

    return () => {
      if (pollInterval) clearInterval(pollInterval);
      const existingScript = document.getElementById(scriptId);
      if (existingScript) {
        existingScript.remove();
        setPulseScriptLoaded(false);
      }
    };
  }, [selectedPulseMetric]);

  // Generate JWT token for Pulse embedding when script is loaded
  useEffect(() => {
    console.log('🔍 Token generation effect - pulseScriptLoaded:', pulseScriptLoaded, 'selectedPulseMetric:', !!selectedPulseMetric);

    if (!pulseScriptLoaded || !selectedPulseMetric) {
      console.log('⏸️  Waiting for script to load or metric to be selected');
      return;
    }

    const generatePulseToken = async () => {
      try {
        console.log('🔑 Generating JWT token for Pulse embedding...');
        console.log('   Site name:', selectedPulseMetric.definitionGroup.site_name);
        const response = await tableauAPI.getToken({
          purpose: 'embedding',
          siteName: selectedPulseMetric.definitionGroup.site_name,
        });
        setPulseToken(response.data.token);
        console.log('✅ Pulse JWT token generated successfully');
        console.log('   Token length:', response.data.token.length);
      } catch (err) {
        console.error('❌ Failed to generate Pulse token:', err);
      }
    };

    generatePulseToken();
  }, [pulseScriptLoaded, selectedPulseMetric]);

  // Create and load the Pulse viz when token is available
  useEffect(() => {
    console.log('🔍 Pulse element creation check:');
    console.log('   pulseScriptLoaded:', pulseScriptLoaded);
    console.log('   pulseToken:', pulseToken ? `${pulseToken.substring(0, 20)}...` : 'MISSING');
    console.log('   selectedPulseMetric:', !!selectedPulseMetric);
    console.log('   pulseContainerRef.current:', !!pulseContainerRef.current);

    if (!pulseScriptLoaded || !pulseToken || !selectedPulseMetric) {
      console.log('⏸️  Not ready to create Pulse element yet - missing requirements above');
      return;
    }

    // Define the function to create the Pulse element
    const createPulseElement = () => {
      if (!pulseContainerRef.current) {
        console.error('❌ Container not available when trying to create element');
        return false;
      }

      console.log('✅ Creating Pulse element...');

      // Clear any existing Pulse viz
      if (pulseElementRef.current) {
        pulseElementRef.current.remove();
        pulseElementRef.current = null;
      }
      pulseContainerRef.current.innerHTML = '';

      const { subscription, definitionGroup } = selectedPulseMetric;
      const metricId = subscription.metric_id;
      const siteName = definitionGroup.site_name;
      const podName = definitionGroup.pod_name;

      // Construct Pulse embedding URL
      // FIXED: URL structure should be /site/{siteName}/pulse/metrics/{metricId}
      const pulseUrl = `https://${podName}.online.tableau.com/site/${siteName}/pulse/metrics/${metricId}`;

      console.log('📊 Creating Pulse embedding with URL:', pulseUrl);
      console.log('📊 Values - podName:', podName, 'siteName:', siteName, 'metricId:', metricId);

      // Create the tableau-pulse element
      const pulseElement = document.createElement('tableau-pulse');
      pulseElement.id = 'tableau-pulse';
      pulseElement.setAttribute('src', pulseUrl);
      pulseElement.setAttribute('token', pulseToken);
      pulseElement.setAttribute('width', '100%');
      pulseElement.setAttribute('height', '800');

      pulseElement.addEventListener('firstinteractive', () => {
        console.log('✅ Pulse metric loaded successfully');
      });

      pulseElement.addEventListener('error', (event: any) => {
        console.error('❌ Tableau Pulse error:', event.detail);
      });

      pulseContainerRef.current.appendChild(pulseElement);
      pulseElementRef.current = pulseElement;
      return true;
    };

    // Wait for container to be rendered in the DOM if not available yet
    if (!pulseContainerRef.current) {
      console.log('⏳ Container not ready yet, waiting for it to render...');

      let checkInterval: NodeJS.Timeout;
      let timeoutId: NodeJS.Timeout;

      checkInterval = setInterval(() => {
        if (pulseContainerRef.current) {
          console.log('✅ Container now available!');
          clearInterval(checkInterval);
          clearTimeout(timeoutId);
          createPulseElement();
        }
      }, 50);

      // Timeout after 5 seconds
      timeoutId = setTimeout(() => {
        clearInterval(checkInterval);
        if (!pulseContainerRef.current) {
          console.error('❌ Timeout: Container never became available after 5 seconds');
        }
      }, 5000);

      return () => {
        clearInterval(checkInterval);
        clearTimeout(timeoutId);
      };
    }

    // Container is ready, create element immediately
    console.log('✅ Container is ready, creating Pulse element now');
    createPulseElement();

    return () => {
      if (pulseElementRef.current) {
        pulseElementRef.current.remove();
        pulseElementRef.current = null;
      }
    };
  }, [pulseScriptLoaded, pulseToken, selectedPulseMetric]);

  const loadFavorites = async () => {
    try {
      const response = await userAPI.getFavorites();
      setFavorites(response.data);
      setLoading(false);

      // Auto-select first favorite if available
      if (response.data.length > 0) {
        setSelectedFavorite(response.data[0]);
      }
    } catch (error) {
      console.error('Failed to load favorites:', error);
      setLoading(false);
    }
  };

  const loadPulseFavorites = async () => {
    try {
      setLoadingPulseFavorites(true);
      // Fetch subscriptions from ALL configured sites in UAT config (Tableau API only)
      console.log('🔍 Fetching Tableau Pulse subscriptions from ALL configured sites...');

      const response = await pulseAPI.getFavorites();
      const subscriptions = response.data;

      console.log('✅ Tableau Pulse subscriptions fetched:');
      console.log('   Total subscriptions:', subscriptions.length);
      console.log('   Subscriptions:', subscriptions);

      // Set pulse favorites directly from Tableau subscriptions
      setPulseFavorites(subscriptions);
      setLoadingPulseFavorites(false);
    } catch (error) {
      console.error('Failed to load pulse favorites:', error);
      setPulseFavorites([]);
      setLoadingPulseFavorites(false);
    }
  };

  // Extract meaningful metric details for display
  const getMetricDetails = (metric: any): string[] => {
    const details: string[] = [];

    const formatEnumValue = (value: string): string => {
      return value
        .replace(/^(GRANULARITY_|RANGE_|TIME_COMPARISON_|BY_)/g, '')
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (char) => char.toUpperCase());
    };

    // Measurement Period - Granularity
    if (metric?.specification?.measurement_period?.granularity) {
      const granularity = formatEnumValue(metric.specification.measurement_period.granularity);
      details.push(`📊 ${granularity}`);
    }

    // Measurement Period - Range
    if (metric?.specification?.measurement_period?.range) {
      const range = formatEnumValue(metric.specification.measurement_period.range);
      details.push(`📅 ${range}`);
    }

    // Comparison Type
    if (metric?.specification?.comparison?.comparison) {
      const comparison = formatEnumValue(metric.specification.comparison.comparison);
      details.push(`🔄 ${comparison}`);
    }

    // Filters - Show if any filters exist
    if (metric?.specification?.filters && Array.isArray(metric.specification.filters) && metric.specification.filters.length > 0) {
      metric.specification.filters.forEach((filter: any) => {
        if (filter.field) {
          if (filter.categorical_values && Array.isArray(filter.categorical_values)) {
            filter.categorical_values.forEach((catValue: any) => {
              if (catValue.string_value) {
                details.push(`🔍 ${filter.field}: ${catValue.string_value}`);
              }
            });
          } else if (filter.values && Array.isArray(filter.values) && filter.values.length > 0) {
            details.push(`🔍 ${filter.field}: ${filter.values.join(', ')}`);
          }
        }
      });
    }

    // Goals - Target
    if (metric?.goals?.target?.name) {
      details.push(`🎯 Target: ${metric.goals.target.name}`);
    }

    // Goals - Threshold
    if (metric?.goals?.threshold?.name) {
      details.push(`⚠️ Threshold: ${metric.goals.threshold.name}`);
    }

    return details;
  };

  const handleSelectFavorite = (favorite: FavoriteDashboard) => {
    setSelectedFavorite(favorite);
    setSelectedPulseMetric(null); // Clear pulse selection
    setPulseInsights(null); // Clear insights
    // Reset token and script to reload for new dashboard
    setToken('');
    setScriptLoaded(false);
  };

  const handleSelectPulseMetric = async (subscription: any, definitionGroup: PulseDefinitionGroup) => {
    console.log('📊 Pulse metric selected:', subscription.metric_id);
    console.log('📊 Definition Group:', definitionGroup);
    console.log('📊 Definition object:', definitionGroup.definition);
    console.log('📊 Definition keys:', definitionGroup.definition ? Object.keys(definitionGroup.definition) : 'none');
    console.log('📊 Representation Options:', definitionGroup.definition?.representation_options);

    setSelectedPulseMetric({ subscription, definitionGroup });
    setSelectedFavorite(null); // Clear dashboard selection
    setLoadingInsights(true);
    setPulseInsights(null);

    try {
      // Extract metric description from the metric specification or metadata
      const metricDescription = subscription.metric?.description ||
        subscription.metric?.metadata?.description ||
        subscription.metric_name;

      // Log what we're about to send
      console.log('📤 Sending to insights API:');
      console.log('   Definition:', definitionGroup.definition);
      console.log('   Representation Options:', definitionGroup.definition?.representation_options);

      const response = await pulseAPI.getInsights({
        siteName: definitionGroup.site_name,
        definitionId: definitionGroup.definition_id,
        metricId: subscription.metric_id,
        definitionName: definitionGroup.definition_name,
        metricDescription,
        definition: definitionGroup.definition, // Pass the entire definition object
      });

      console.log('✅ Pulse insights fetched:', response.data);

      // Debug: Log insight groups and their questions to detect duplicates
      if (response.data?.bundle_response?.result?.insight_groups) {
        const groups = response.data.bundle_response.result.insight_groups;
        console.log('📊 Insight Groups Structure:');
        groups.forEach((group: any, idx: number) => {
          console.log(`\n  Group ${idx + 1}: ${group.name || 'Unnamed'}`);
          console.log(`  Insights count: ${group.insights?.length || 0}`);
          if (group.insights) {
            group.insights.forEach((insight: any, insightIdx: number) => {
              const insightData = insight.result || insight;
              console.log(`    ${insightIdx + 1}. Question: "${insightData.question || 'No question'}"`);
            });
          }
        });
      }

      setPulseInsights(response.data);
      // Reset tab and expansion state for new insights
      setActiveInsightTab(0);
      setExpandedInsightCards(new Set());
    } catch (error) {
      console.error('Failed to fetch pulse insights:', error);
      alert('Failed to load pulse insights. Please try again.');
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleRemoveFavorite = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();

    if (!confirm('Remove this dashboard from your favorites?')) {
      return;
    }

    try {
      await userAPI.removeFavorite(id);
      const newFavorites = favorites.filter(f => f.id !== id);
      setFavorites(newFavorites);

      // If removed favorite was selected, select another one or clear
      if (selectedFavorite?.id === id) {
        setSelectedFavorite(newFavorites.length > 0 ? newFavorites[0] : null);
      }
    } catch (error) {
      console.error('Failed to remove favorite:', error);
      alert('Failed to remove favorite');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex items-center gap-3 text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>
          <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading your dashboard...
        </div>
      </div>
    );
  }

  // No favorites - show welcome screen
  if (favorites.length === 0 && pulseFavorites.length === 0) {
    const firstName = user.email?.split('@')[0]?.split('.')[0] || 'there';
    const displayName = firstName.charAt(0).toUpperCase() + firstName.slice(1);

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        {/* Welcome heading */}
        <div className="mb-12">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-1 h-5 rounded-full" style={{ background: 'linear-gradient(180deg, #1A7AFF 0%, #0066FF 100%)' }} />
            <span
              className="text-xs font-semibold uppercase tracking-widest text-slate-400"
              style={{ fontFamily: 'DM Sans, sans-serif' }}
            >
              Welcome back
            </span>
          </div>
          <h1
            className="text-3xl font-bold text-navy-900 mb-2"
            style={{ fontFamily: 'Syne, sans-serif', letterSpacing: '-0.02em' }}
          >
            Hello, {displayName}
          </h1>
          <p
            className="text-slate-500"
            style={{ fontFamily: 'DM Sans, sans-serif' }}
          >
            Start by exploring what's available — star items to build your personalized home.
          </p>
        </div>

        <div className={`grid gap-4 ${user.is_admin ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-1 md:grid-cols-2'}`}>
          {/* Dashboard Gallery card */}
          <button
            onClick={() => navigate('/gallery')}
            className="group text-left p-6 rounded-xl border border-slate-200 bg-white transition-all duration-200 hover:-translate-y-0.5"
            style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)', fontFamily: 'DM Sans, sans-serif' }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.borderColor = 'rgba(0,102,255,0.30)';
              (e.currentTarget as HTMLElement).style.boxShadow = '0 8px 24px rgba(12,26,46,0.10)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.borderColor = '#E2E8F0';
              (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 3px rgba(12,26,46,0.06)';
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
              style={{ background: 'linear-gradient(135deg, #E0EDFF 0%, #B8D4FF 100%)' }}
            >
              <svg className="w-5 h-5" style={{ color: '#0066FF' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h3
              className="font-semibold text-navy-900 mb-1"
              style={{ fontFamily: 'Syne, sans-serif', fontSize: '15px' }}
            >
              Dashboard Gallery
            </h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Browse Tableau workbooks and embed dashboards directly in this portal.
            </p>
            <div className="mt-4 flex items-center gap-1 text-sm font-medium" style={{ color: '#0066FF' }}>
              Explore dashboards
              <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </button>

          {/* Pulse Gallery card */}
          <button
            onClick={() => navigate('/pulse-gallery')}
            className="group text-left p-6 rounded-xl border border-slate-200 bg-white transition-all duration-200 hover:-translate-y-0.5"
            style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)', fontFamily: 'DM Sans, sans-serif' }}
            onMouseEnter={e => {
              (e.currentTarget as HTMLElement).style.borderColor = 'rgba(5,150,105,0.30)';
              (e.currentTarget as HTMLElement).style.boxShadow = '0 8px 24px rgba(12,26,46,0.10)';
            }}
            onMouseLeave={e => {
              (e.currentTarget as HTMLElement).style.borderColor = '#E2E8F0';
              (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 3px rgba(12,26,46,0.06)';
            }}
          >
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
              style={{ background: 'linear-gradient(135deg, #D1FAE5 0%, #A7F3D0 100%)' }}
            >
              <svg className="w-5 h-5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
              </svg>
            </div>
            <h3
              className="font-semibold text-navy-900 mb-1"
              style={{ fontFamily: 'Syne, sans-serif', fontSize: '15px' }}
            >
              Pulse Gallery
            </h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Discover and subscribe to Tableau Pulse metrics to track what matters most.
            </p>
            <div className="mt-4 flex items-center gap-1 text-sm font-medium text-emerald-600">
              Explore metrics
              <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </button>

          {/* Admin card */}
          {user.is_admin && (
            <button
              onClick={() => navigate('/admin/tableau')}
              className="group text-left p-6 rounded-xl border border-slate-200 bg-white transition-all duration-200 hover:-translate-y-0.5"
              style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)', fontFamily: 'DM Sans, sans-serif' }}
              onMouseEnter={e => {
                (e.currentTarget as HTMLElement).style.borderColor = 'rgba(12,26,46,0.20)';
                (e.currentTarget as HTMLElement).style.boxShadow = '0 8px 24px rgba(12,26,46,0.10)';
              }}
              onMouseLeave={e => {
                (e.currentTarget as HTMLElement).style.borderColor = '#E2E8F0';
                (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 3px rgba(12,26,46,0.06)';
              }}
            >
              <div
                className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
                style={{ background: 'linear-gradient(135deg, #E2E8F0 0%, #CBD5E1 100%)' }}
              >
                <svg className="w-5 h-5 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <h3
                className="font-semibold text-navy-900 mb-1"
                style={{ fontFamily: 'Syne, sans-serif', fontSize: '15px' }}
              >
                Admin Panel
              </h3>
              <p className="text-sm text-slate-500 leading-relaxed">
                Configure Tableau connections, SAML, and portal settings.
              </p>
              <div className="mt-4 flex items-center gap-1 text-sm font-medium text-slate-600">
                Go to admin
                <svg className="w-4 h-4 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Has favorites - show sidebar layout
  return (
    <div className="h-screen flex flex-col" style={{ background: '#F1F5F9' }}>
      {/* Sub-header */}
      <div
        className="bg-white border-b px-6 py-3 flex items-center justify-between"
        style={{ borderColor: '#E2E8F0', boxShadow: '0 1px 0 rgba(12,26,46,0.04)' }}
      >
        <h1
          className="text-base font-semibold text-navy-900"
          style={{ fontFamily: 'Syne, sans-serif' }}
        >
          My Workspace
        </h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => navigate('/gallery')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150"
            style={{
              background: '#EFF6FF',
              color: '#0066FF',
              border: '1px solid rgba(0,102,255,0.15)',
              fontFamily: 'DM Sans, sans-serif',
            }}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            Browse Dashboards
          </button>
          <button
            onClick={() => navigate('/pulse-gallery')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150"
            style={{
              background: '#ECFDF5',
              color: '#059669',
              border: '1px solid rgba(5,150,105,0.15)',
              fontFamily: 'DM Sans, sans-serif',
            }}
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
            Browse Pulse
          </button>
        </div>
      </div>

      {/* Main content with sidebar */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar with favorites list */}
        <div
          className={`overflow-y-auto transition-all duration-300 flex-shrink-0 ${sidebarCollapsed ? 'w-14' : 'w-72'}`}
          style={{
            background: '#FFFFFF',
            borderRight: '1px solid #E2E8F0',
            boxShadow: '1px 0 0 rgba(12,26,46,0.03)',
          }}
        >
          <div className="p-3">
            {/* Sidebar Header with Toggle Button */}
            <div className="flex items-center justify-between mb-3">
              {!sidebarCollapsed && (
                <span
                  className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 px-1"
                  style={{ fontFamily: 'DM Sans, sans-serif' }}
                >
                  Favorites ({favorites.length + pulseFavorites.reduce((sum, def) => sum + def.subscriptions.length, 0)})
                </span>
              )}
              <button
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors ml-auto"
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                <svg
                  className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${sidebarCollapsed ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
                </svg>
              </button>
            </div>

            {/* Dashboard Favorites Section */}
            {favorites.length > 0 && (
              <div className="mb-4">
                {!sidebarCollapsed && (
                  <div className="flex items-center gap-1.5 px-1 mb-2">
                    <svg className="w-3 h-3 text-electric-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    <span
                      className="text-[10px] font-semibold uppercase tracking-widest text-slate-400"
                      style={{ fontFamily: 'DM Sans, sans-serif' }}
                    >
                      Dashboards
                    </span>
                  </div>
                )}
                <div className="space-y-1">
                  {favorites.map((favorite) => (
                <div
                  key={favorite.id}
                  onClick={() => handleSelectFavorite(favorite)}
                  className={`rounded-lg cursor-pointer transition-all duration-150 ${sidebarCollapsed ? 'p-2' : 'p-3'}`}
                  style={
                    selectedFavorite?.id === favorite.id
                      ? { background: '#EFF6FF', border: '1px solid rgba(0,102,255,0.25)' }
                      : { background: 'transparent', border: '1px solid transparent' }
                  }
                  onMouseEnter={e => {
                    if (selectedFavorite?.id !== favorite.id) {
                      (e.currentTarget as HTMLElement).style.background = '#F8FAFC';
                      (e.currentTarget as HTMLElement).style.border = '1px solid #E2E8F0';
                    }
                  }}
                  onMouseLeave={e => {
                    if (selectedFavorite?.id !== favorite.id) {
                      (e.currentTarget as HTMLElement).style.background = 'transparent';
                      (e.currentTarget as HTMLElement).style.border = '1px solid transparent';
                    }
                  }}
                >
                  {sidebarCollapsed ? (
                    <div className="flex items-center justify-center" title={favorite.view_name || 'View'}>
                      <svg
                        className="w-5 h-5"
                        style={{ color: selectedFavorite?.id === favorite.id ? '#0066FF' : '#94A3B8' }}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                      </svg>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p
                          className="text-sm font-medium truncate"
                          style={{
                            color: selectedFavorite?.id === favorite.id ? '#0066FF' : '#1E293B',
                            fontFamily: 'DM Sans, sans-serif',
                          }}
                        >
                          {favorite.view_name || 'Untitled View'}
                        </p>
                        <p
                          className="text-xs truncate mt-0.5"
                          style={{ color: '#94A3B8', fontFamily: 'DM Sans, sans-serif' }}
                        >
                          {favorite.workbook_name || favorite.workbook_id}
                        </p>
                      </div>
                      <button
                        onClick={(e) => handleRemoveFavorite(favorite.id, e)}
                        className="flex-shrink-0 p-0.5 rounded text-slate-300 hover:text-rose-500 transition-colors"
                        title="Remove from favorites"
                      >
                        <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                          <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                        </svg>
                      </button>
                    </div>
                  )}
                </div>
              ))}
                </div>
              </div>
            )}

            {/* Pulse Favorites Section */}
            {pulseFavorites.length > 0 && (
              <div>
                {!sidebarCollapsed && (
                  <div className="flex items-center gap-1.5 px-1 mb-2 mt-3">
                    <svg className="w-3 h-3 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                    </svg>
                    <span
                      className="text-[10px] font-semibold uppercase tracking-widest text-slate-400"
                      style={{ fontFamily: 'DM Sans, sans-serif' }}
                    >
                      Pulse Metrics
                    </span>
                  </div>
                )}
                <div className="space-y-1">
                  {pulseFavorites.map((definitionGroup) => {
                    const isExpanded = expandedDefinitions.has(definitionGroup.definition_id);
                    return (
                      <div key={definitionGroup.definition_id} className="rounded-lg overflow-hidden" style={{ border: '1px solid #E2E8F0' }}>
                        {/* Definition Header */}
                        <div
                          onClick={() => {
                            const newExpanded = new Set(expandedDefinitions);
                            if (isExpanded) {
                              newExpanded.delete(definitionGroup.definition_id);
                            } else {
                              newExpanded.add(definitionGroup.definition_id);
                            }
                            setExpandedDefinitions(newExpanded);
                          }}
                          className={`cursor-pointer transition-colors hover:bg-slate-50 ${sidebarCollapsed ? 'p-2' : 'p-3'}`}
                        >
                          {sidebarCollapsed ? (
                            <div className="flex items-center justify-center" title={definitionGroup.definition_name}>
                              <svg className="w-5 h-5 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                              </svg>
                            </div>
                          ) : (
                            <div className="flex items-start gap-2">
                              <svg
                                className={`w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5 transition-transform duration-150 ${isExpanded ? 'rotate-90' : ''}`}
                                fill="currentColor"
                                viewBox="0 0 20 20"
                              >
                                <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
                              </svg>
                              <div className="flex-1 min-w-0">
                                <p
                                  className="text-sm font-medium text-slate-700 truncate"
                                  style={{ fontFamily: 'DM Sans, sans-serif' }}
                                >
                                  {definitionGroup.definition_name}
                                </p>
                                <p
                                  className="text-xs mt-0.5"
                                  style={{ color: '#94A3B8', fontFamily: 'DM Sans, sans-serif' }}
                                >
                                  {definitionGroup.subscriptions.length} subscription{definitionGroup.subscriptions.length !== 1 ? 's' : ''}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Subscriptions (shown when expanded) */}
                        {isExpanded && !sidebarCollapsed && (
                          <div style={{ borderTop: '1px solid #F1F5F9', background: '#FAFBFC' }}>
                            {definitionGroup.subscriptions.map((subscription) => {
                              const metricDetails = getMetricDetails(subscription.metric);
                              const isSelected = selectedPulseMetric?.subscription.subscription_id === subscription.subscription_id;
                              return (
                                <div
                                  key={subscription.subscription_id}
                                  onClick={() => handleSelectPulseMetric(subscription, definitionGroup)}
                                  className="px-4 py-2.5 cursor-pointer transition-all flex items-center justify-between gap-2"
                                  style={
                                    isSelected
                                      ? { background: '#ECFDF5', borderLeft: '3px solid #10B981' }
                                      : { borderLeft: '3px solid transparent' }
                                  }
                                  onMouseEnter={e => {
                                    if (!isSelected) (e.currentTarget as HTMLElement).style.background = '#F0FDF4';
                                  }}
                                  onMouseLeave={e => {
                                    if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'transparent';
                                  }}
                                >
                                  <div className="flex-1 min-w-0">
                                    {metricDetails.length > 0 ? (
                                      <div className="space-y-0.5">
                                        {metricDetails.slice(0, 2).map((detail, idx) => (
                                          <p
                                            key={idx}
                                            className="text-xs truncate"
                                            style={{
                                              color: isSelected ? '#065F46' : '#475569',
                                              fontFamily: 'DM Sans, sans-serif',
                                              fontWeight: isSelected ? 500 : 400,
                                            }}
                                          >
                                            {detail}
                                          </p>
                                        ))}
                                      </div>
                                    ) : (
                                      <p
                                        className="text-xs italic"
                                        style={{ color: isSelected ? '#059669' : '#94A3B8', fontFamily: 'DM Sans, sans-serif' }}
                                      >
                                        Default configuration
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    onClick={async (e) => {
                                      e.stopPropagation();
                                      if (!confirm('Unsubscribe from this pulse metric?')) return;
                                      try {
                                        await pulseAPI.removeFavorite(subscription.subscription_id, definitionGroup.site_name);
                                        if (isSelected) { setSelectedPulseMetric(null); setPulseInsights(null); }
                                        loadPulseFavorites();
                                      } catch (error) {
                                        console.error('Failed to unsubscribe from pulse metric:', error);
                                        alert('Failed to unsubscribe from metric');
                                      }
                                    }}
                                    className="flex-shrink-0 p-0.5 rounded text-slate-300 hover:text-rose-500 transition-colors"
                                    title="Unsubscribe"
                                  >
                                    <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                                      <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                                    </svg>
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Main dashboard viewer or pulse insights */}
        <div className="flex-1 overflow-y-auto" style={{ background: '#F1F5F9' }}>
          {selectedFavorite ? (
            <div ref={vizContainerRef} className="w-full h-full" />
          ) : selectedPulseMetric ? (
            <div className="max-w-6xl mx-auto p-6">
              <div>
                  {/* Metric Header */}
                  <div className="bg-white rounded-xl border border-slate-200 p-6 mb-5" style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)' }}>
                    <h2
                      className="text-xl font-bold text-navy-900 mb-1.5"
                      style={{ fontFamily: 'Syne, sans-serif', letterSpacing: '-0.01em' }}
                    >
                      {selectedPulseMetric.definitionGroup.definition_name}
                    </h2>
                    {selectedPulseMetric.definitionGroup.definition_description && (
                      <p
                        className="text-sm text-slate-500 mb-4 leading-relaxed"
                        style={{ fontFamily: 'DM Sans, sans-serif' }}
                      >
                        {selectedPulseMetric.definitionGroup.definition_description}
                      </p>
                    )}
                    <div
                      className="flex items-center gap-3 text-xs text-slate-400 mb-3"
                      style={{ fontFamily: 'DM Sans, sans-serif' }}
                    >
                      <span className="flex items-center gap-1">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                        {selectedPulseMetric.definitionGroup.site_name}
                      </span>
                      <span>•</span>
                      <span>{new Date(selectedPulseMetric.subscription.created_at).toLocaleDateString()}</span>
                    </div>

                    {/* Display Comparison Period Context */}
                    {pulseInsights && pulseInsights.bundle_response?.result?.insight_groups?.length > 0 &&
                     pulseInsights.bundle_response.result.insight_groups[0]?.insights?.length > 0 && (
                      (() => {
                        const firstInsight = pulseInsights.bundle_response.result.insight_groups[0].insights[0];
                        const insightData = firstInsight.result || firstInsight;
                        const targetPeriod = insightData.facts?.target_time_period?.label;
                        const comparisonPeriod = insightData.facts?.comparison_time_period?.label;

                        if (targetPeriod && comparisonPeriod) {
                          return (
                            <div className="mb-4 p-3 bg-gradient-to-r from-purple-50 to-blue-50 rounded-lg border border-purple-200">
                              <div className="flex items-center gap-2 text-sm">
                                <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                                <span className="font-semibold text-purple-900">Comparison:</span>
                                <span className="text-purple-800">
                                  <span className="font-medium">{targetPeriod}</span>
                                  <span className="mx-2 text-purple-400">vs</span>
                                  <span className="font-medium">{comparisonPeriod}</span>
                                </span>
                              </div>
                            </div>
                          );
                        }
                        return null;
                      })()
                    )}

                    {/* Display Filters if present */}
                    {selectedPulseMetric.subscription.metric?.specification?.filters &&
                     selectedPulseMetric.subscription.metric.specification.filters.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-gray-200">
                        <div className="text-sm font-semibold text-gray-700 mb-2">Applied Filters:</div>
                        <div className="flex flex-wrap gap-2">
                          {selectedPulseMetric.subscription.metric.specification.filters.map((filter: any, idx: number) => (
                            <div key={idx} className="inline-flex items-center px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm">
                              <svg className="w-4 h-4 mr-1.5" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M3 3a1 1 0 011-1h12a1 1 0 011 1v3a1 1 0 01-.293.707L12 11.414V15a1 1 0 01-.293.707l-2 2A1 1 0 018 17v-5.586L3.293 6.707A1 1 0 013 6V3z" clipRule="evenodd" />
                              </svg>
                              <span className="font-medium">{filter.field}:</span>
                              <span className="ml-1">{filter.values?.join(', ') || 'N/A'}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Embedded Pulse Metric */}
                  <div className="bg-white rounded-xl border border-slate-200 p-6 mb-5" style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)' }}>
                    <h3
                      className="text-sm font-semibold text-navy-900 mb-4 flex items-center gap-2"
                      style={{ fontFamily: 'Syne, sans-serif' }}
                    >
                      <svg className="w-4 h-4 text-emerald-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                      </svg>
                      Live Metric
                    </h3>
                    {!pulseScriptLoaded || !pulseToken ? (
                      <div className="flex items-center justify-center h-64 bg-gray-50 rounded-lg">
                        <div className="text-center">
                          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto mb-4"></div>
                          <p className="text-gray-600">Loading Pulse metric...</p>
                        </div>
                      </div>
                    ) : (
                      <div ref={pulseContainerRef} className="w-full" style={{ minHeight: '800px' }} />
                    )}
                  </div>

                  {/* Insights Section */}
                  {loadingInsights ? (
                    <div className="bg-white rounded-xl border border-slate-200 p-12 text-center" style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)' }}>
                      <div className="w-10 h-10 rounded-full border-2 border-electric-600 border-t-transparent animate-spin mx-auto mb-3"></div>
                      <p className="text-sm text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>Loading insights...</p>
                    </div>
                  ) : pulseInsights && pulseInsights.bundle_response?.result?.insight_groups?.length > 0 ? (
                    (() => {
                      const insightGroups = pulseInsights.bundle_response.result.insight_groups;

                      const toggleInsight = (key: string) => {
                        setExpandedInsightCards(prev => {
                          const newSet = new Set(prev);
                          if (newSet.has(key)) {
                            newSet.delete(key);
                          } else {
                            newSet.add(key);
                          }
                          return newSet;
                        });
                      };

                      return (
                        <div className="bg-white rounded-xl border border-slate-200" style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)' }}>
                          {/* Tab Navigation */}
                          {insightGroups.length > 1 && (
                            <div className="border-b border-gray-200">
                              <nav className="flex -mb-px">
                                {insightGroups.map((group: any, idx: number) => (
                                  <button
                                    key={idx}
                                    onClick={() => setActiveInsightTab(idx)}
                                    className={`py-4 px-6 text-sm font-medium border-b-2 transition-colors ${
                                      activeInsightTab === idx
                                        ? 'border-blue-500 text-blue-600'
                                        : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                                    }`}
                                  >
                                    {group.name || `Insights ${idx + 1}`}
                                    <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-gray-100">
                                      {group.insights?.length || 0}
                                    </span>
                                  </button>
                                ))}
                              </nav>
                            </div>
                          )}

                          {/* Active Tab Content */}
                          {insightGroups.map((group: any, groupIdx: number) => (
                            <div
                              key={groupIdx}
                              className={`p-6 ${activeInsightTab === groupIdx ? 'block' : 'hidden'}`}
                            >
                              {/* Group Header - Only show if single group or for emphasis */}
                              {(insightGroups.length === 1 && group.name) && (
                                <h3 className="text-lg font-semibold text-gray-900 mb-4">
                                  {group.name}
                                </h3>
                              )}

                              {/* Insights */}
                              {group.insights && group.insights.length > 0 && (
                            <div className="space-y-4 mb-6">
                              {group.insights.map((insight: any, insightIdx: number) => {
                                const insightData = insight.result || insight;
                                const insightKey = `${groupIdx}-${insightIdx}`;
                                const isExpanded = expandedInsightCards.has(insightKey);

                                return (
                                  <div key={insightIdx} className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                                    {/* Collapsible Header */}
                                    <button
                                      onClick={() => toggleInsight(insightKey)}
                                      className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors text-left"
                                    >
                                      <div className="flex-1">
                                        {insightData.question && (
                                          <div className="text-sm font-medium text-blue-700 flex items-center">
                                            <svg className="w-5 h-5 mr-2 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                                              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-3a1 1 0 00-.867.5 1 1 0 11-1.731-1A3 3 0 0113 8a3.001 3.001 0 01-2 2.83V11a1 1 0 11-2 0v-1a1 1 0 011-1 1 1 0 100-2zm0 8a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
                                            </svg>
                                            <span>{insightData.question}</span>
                                          </div>
                                        )}
                                        {!isExpanded && insightData.markup && (
                                          <div className="text-sm text-gray-600 mt-2 line-clamp-2" dangerouslySetInnerHTML={{ __html: insightData.markup }} />
                                        )}
                                      </div>
                                      <svg
                                        className={`w-5 h-5 text-gray-400 ml-4 flex-shrink-0 transition-transform ${isExpanded ? 'transform rotate-180' : ''}`}
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                      >
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                      </svg>
                                    </button>

                                    {/* Expandable Content */}
                                    {isExpanded && (
                                      <div className="p-6 pt-0 border-t border-gray-100">
                                        {/* Answer / Markup */}
                                        {insightData.content && (
                                          <div className="text-gray-800 mb-4 text-base leading-relaxed">
                                            {insightData.content}
                                          </div>
                                        )}
                                        {insightData.markup && (
                                          <div
                                            className="text-gray-800 mb-4 text-base leading-relaxed prose prose-sm max-w-none"
                                            dangerouslySetInnerHTML={{ __html: insightData.markup }}
                                          />
                                        )}

                                        {/* Visualization */}
                                        {insightData.viz && (
                                          <div className="my-6 bg-gray-50 rounded-lg p-4">
                                            <VegaVisualization spec={insightData.viz} />
                                          </div>
                                        )}

                                        {/* Details - Only show if we have actual fact data */}
                                        {insightData.facts && (insightData.facts.target_period_value || insightData.facts.comparison_period_value || insightData.facts.difference) && (
                                          <div className="mt-4 pt-4 border-t border-gray-200">
                                            <div className="font-semibold text-gray-700 mb-3 text-sm uppercase tracking-wide">Key Metrics</div>
                                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                              {insightData.facts.target_period_value && (
                                                <div className="bg-blue-50 rounded-lg p-3">
                                                  <div className="text-xs text-gray-600 mb-1">Current Period</div>
                                                  <div className="text-lg font-bold text-blue-900">{insightData.facts.target_period_value.formatted}</div>
                                                  <div className="text-xs text-gray-600 mt-1">{insightData.facts.target_time_period?.label}</div>
                                                </div>
                                              )}
                                              {insightData.facts.comparison_period_value && (
                                                <div className="bg-gray-100 rounded-lg p-3">
                                                  <div className="text-xs text-gray-600 mb-1">Previous Period</div>
                                                  <div className="text-lg font-bold text-gray-900">{insightData.facts.comparison_period_value.formatted}</div>
                                                  <div className="text-xs text-gray-600 mt-1">{insightData.facts.comparison_time_period?.label}</div>
                                                </div>
                                              )}
                                              {insightData.facts.difference && (
                                                <div className="bg-green-50 rounded-lg p-3">
                                                  <div className="text-xs text-gray-600 mb-1">Change</div>
                                                  <div className="text-lg font-bold text-green-900">
                                                    {insightData.facts.difference.direction === 'up' ? '↑' : '↓'} {insightData.facts.difference.absolute.formatted}
                                                  </div>
                                                  <div className="text-xs font-medium text-green-700 mt-1">{insightData.facts.difference.relative.formatted}</div>
                                                </div>
                                              )}
                                            </div>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Summary */}
                          {group.summary && (
                            <div className="bg-gray-50 rounded-lg p-4">
                              <h4 className="text-sm font-semibold text-gray-700 mb-2">Summary</h4>
                              <p className="text-gray-800">{group.summary}</p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  );
                })()
              ) : (
                <div className="bg-white rounded-xl border border-slate-200 p-12 text-center" style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)' }}>
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-3" style={{ background: '#F1F5F9' }}>
                    <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                    </svg>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-600 mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>No Insights Available</h3>
                  <p className="text-xs text-slate-400" style={{ fontFamily: 'DM Sans, sans-serif' }}>No insights were generated for this metric.</p>
                </div>
                  )}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center h-full">
              <div className="text-center">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4"
                  style={{ background: 'linear-gradient(135deg, #E2E8F0 0%, #CBD5E1 100%)' }}
                >
                  <svg className="w-8 h-8 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <h3
                  className="font-semibold text-slate-600 mb-1"
                  style={{ fontFamily: 'Syne, sans-serif' }}
                >
                  Select something to view
                </h3>
                <p
                  className="text-sm text-slate-400"
                  style={{ fontFamily: 'DM Sans, sans-serif' }}
                >
                  Choose a dashboard or Pulse metric from the sidebar
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

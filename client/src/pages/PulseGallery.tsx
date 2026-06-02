import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { pulseAPI, userAPI } from '../services/api';
import type { FavoritePulseMetric } from '../types';

interface Site {
  siteName: string;
  podName: string;
}

interface PulseMetric {
  id: string;
  definition_id: string;
  is_followed: boolean;
  is_default: boolean;
  specification: {
    comparison?: {
      comparison: string;
      comparison_period_override?: any[];
    };
    filters?: Array<{
      field: string;
      operator: string;
      categorical_values?: any[];
      values?: string[];
      include_null?: boolean;
    }>;
    measurement_period?: {
      granularity: string;
      range: string;
      last_x_period?: any;
      specific_period?: any;
    };
  };
  goals?: {
    target?: {
      name: string;
      value: number;
    };
    threshold?: {
      name: string;
      threshold_sentiment_type: string;
      value: number;
    };
  };
  tags?: Array<{
    category: string;
    value: string;
  }>;
}

interface PulseDefinition {
  metadata: {
    id: string;
    name: string;
    description?: string;
    created_at?: string;
    definition_version?: string;
  };
  total_metrics?: string;
  metrics: PulseMetric[];
  specification: {
    basic_specification?: {
      measure?: {
        field: string;
        aggregation: string;
      };
      time_dimension?: {
        field: string;
      };
    };
  };
  representation_options?: {
    sentiment_type?: string;
    number_units?: {
      singular_noun?: string;
      plural_noun?: string;
    };
  };
}

export default function PulseGallery() {
  const navigate = useNavigate();
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSite, setSelectedSite] = useState<string>('');
  const [definitions, setDefinitions] = useState<PulseDefinition[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingSites, setLoadingSites] = useState(true);
  const [favorites, setFavorites] = useState<FavoritePulseMetric[]>([]);
  const [subscribedMetricIds, setSubscribedMetricIds] = useState<Set<string>>(new Set());
  const [togglingFavorite, setTogglingFavorite] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedDefinitionId, setExpandedDefinitionId] = useState<string | null>(null);
  const [expandedMetrics, setExpandedMetrics] = useState<Record<string, PulseMetric[]>>({});
  const [loadingMetrics, setLoadingMetrics] = useState<string | null>(null);
  const [paginationData, setPaginationData] = useState<Record<string, {
    nextPageToken?: string;
    totalAvailable?: number;
    offset?: number;
    currentPage: number;
  }>>({});
  const PAGE_SIZE = 5;

  useEffect(() => {
    loadSites();
    loadFavorites();
  }, []);

  useEffect(() => {
    if (selectedSite) {
      loadSubscriptionsAndDefinitions();
    }
  }, [selectedSite]);

  const loadSites = async () => {
    try {
      const response = await userAPI.getSites();
      setSites(response.data);
      // Auto-select first site if only one available
      if (response.data.length === 1) {
        setSelectedSite(response.data[0].siteName);
      }
    } catch (error) {
      console.error('Failed to load sites:', error);
    } finally {
      setLoadingSites(false);
    }
  };

  const loadSubscriptionsAndDefinitions = async () => {
    if (!selectedSite) return;

    setLoading(true);
    try {
      // First, load user's subscriptions
      console.log('🔍 Loading subscriptions for site:', selectedSite);
      const subscriptionsResponse = await pulseAPI.getSubscriptions(selectedSite);
      const subscriptions = subscriptionsResponse.data.subscriptions || [];

      // Extract metric IDs from user's subscriptions
      const metricIds = new Set(subscriptions.map((sub: any) => sub.metric_id));
      setSubscribedMetricIds(metricIds);
      console.log('✅ Found', metricIds.size, 'subscribed metrics for this user');

      // Then, load definitions
      console.log('🔍 Loading definitions for site:', selectedSite);
      const definitionsResponse = await pulseAPI.getDefinitions(selectedSite);
      setDefinitions(definitionsResponse.data.definitions || []);
    } catch (error) {
      console.error('Failed to load pulse data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadDefinitions = async () => {
    if (!selectedSite) return;

    setLoading(true);
    try {
      const response = await pulseAPI.getDefinitions(selectedSite);
      setDefinitions(response.data.definitions || []);
    } catch (error) {
      console.error('Failed to load pulse definitions:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadFavorites = async () => {
    try {
      const response = await pulseAPI.getFavorites();
      setFavorites(response.data);
    } catch (error) {
      console.error('Failed to load favorites:', error);
    }
  };

  const loadMetrics = async (definitionId: string, pageToken?: string) => {
    if (!selectedSite) return;

    // If already loaded and no page token (initial load), just toggle
    if (expandedMetrics[definitionId] && !pageToken) {
      if (expandedDefinitionId === definitionId) {
        setExpandedDefinitionId(null);
      } else {
        setExpandedDefinitionId(definitionId);
      }
      return;
    }

    setLoadingMetrics(definitionId);
    try {
      const response = await pulseAPI.getMetrics(selectedSite, definitionId, PAGE_SIZE, pageToken);

      setExpandedMetrics(prev => ({
        ...prev,
        [definitionId]: response.data.metrics || []
      }));

      setPaginationData(prev => ({
        ...prev,
        [definitionId]: {
          nextPageToken: response.data.next_page_token,
          totalAvailable: response.data.total_available,
          offset: response.data.offset,
          currentPage: pageToken ? (prev[definitionId]?.currentPage || 1) + 1 : 1,
        }
      }));

      setExpandedDefinitionId(definitionId);
    } catch (error) {
      console.error('Failed to load metrics:', error);
      alert('Failed to load metrics for this definition');
    } finally {
      setLoadingMetrics(null);
    }
  };

  const loadNextPage = async (definitionId: string) => {
    const pagination = paginationData[definitionId];
    if (!pagination?.nextPageToken) return;

    await loadMetrics(definitionId, pagination.nextPageToken);
  };

  const loadPreviousPage = async (definitionId: string) => {
    // To go to previous page, we need to reload from the beginning
    // and keep track of page tokens. For simplicity, we'll reset to page 1.
    // A more sophisticated approach would cache page tokens.
    setPaginationData(prev => ({
      ...prev,
      [definitionId]: {
        ...prev[definitionId],
        currentPage: Math.max(1, (prev[definitionId]?.currentPage || 1) - 1),
      }
    }));

    // For now, just reload from the beginning if going back to page 1
    const currentPage = paginationData[definitionId]?.currentPage || 1;
    if (currentPage === 2) {
      // Going back to page 1
      await loadMetrics(definitionId);
    }
  };

  const handleToggleFavorite = async (
    metric: PulseMetric,
    definitionName: string,
    definitionDescription: string | undefined,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();

    if (!selectedSite) return;

    const site = sites.find(s => s.siteName === selectedSite);
    const podName = site?.podName || '';
    const metricId = metric.id;
    if (!metricId) return;

    const favoriteKey = `${selectedSite}:${metricId}`;
    const definitionId = metric.definition_id;

    // Check if already subscribed
    const isSubscribed = subscribedMetricIds.has(metricId);

    setTogglingFavorite(favoriteKey);
    try {
      if (isSubscribed) {
        // Find the subscription to get the subscription_id
        // Search through definition groups and their nested subscriptions
        let subscriptionId: string | null = null;

        for (const defGroup of favorites) {
          if (defGroup.site_name === selectedSite) {
            const subscription = defGroup.subscriptions.find((sub: any) => sub.metric_id === metricId);
            if (subscription) {
              subscriptionId = subscription.subscription_id;
              break;
            }
          }
        }

        if (subscriptionId) {
          // Unsubscribe from metric (delete Tableau subscription)
          console.log('🗑️ Unsubscribing from metric:', metricId, 'subscription_id:', subscriptionId);
          await pulseAPI.removeFavorite(subscriptionId, selectedSite);
        } else {
          console.warn('⚠️ Could not find subscription_id for metric:', metricId);
        }

        // Update local state - remove from subscribedMetricIds
        const newSubscribedIds = new Set(subscribedMetricIds);
        newSubscribedIds.delete(metricId);
        setSubscribedMetricIds(newSubscribedIds);

        // Update favorites by removing the subscription from the nested array
        const updatedFavorites = favorites.map(defGroup => {
          if (defGroup.site_name === selectedSite) {
            return {
              ...defGroup,
              subscriptions: defGroup.subscriptions.filter((sub: any) => sub.metric_id !== metricId)
            };
          }
          return defGroup;
        }).filter(defGroup => defGroup.subscriptions.length > 0); // Remove definition groups with no subscriptions

        setFavorites(updatedFavorites);
      } else {
        // Subscribe to metric (create Tableau subscription)
        console.log('⭐ Subscribing to metric:', metricId, 'on site:', selectedSite);
        await pulseAPI.addFavorite({
          siteName: selectedSite,
          metricId: metricId,
        });

        // Update local state - add to subscribedMetricIds
        const newSubscribedIds = new Set(subscribedMetricIds);
        newSubscribedIds.add(metricId);
        setSubscribedMetricIds(newSubscribedIds);

        // Reload favorites to get the new subscription details
        await loadFavorites();
      }
    } catch (error: any) {
      console.error('Failed to toggle subscription:', error);
      alert(error.response?.data?.error || 'Failed to update subscription');
    } finally {
      setTogglingFavorite(null);
    }
  };

  // Filter definitions by search query
  const filteredDefinitions = definitions.filter((def) => {
    const query = searchQuery.toLowerCase();
    return (
      def.metadata.name.toLowerCase().includes(query) ||
      def.metadata.description?.toLowerCase().includes(query)
    );
  });

  // Format granularity for display
  const formatGranularity = (granularity: string) => {
    return granularity
      .replace('GRANULARITY_BY_', '')
      .replace('GRANULARITY_', '')
      .toLowerCase()
      .replace(/^\w/, c => c.toUpperCase());
  };

  // Format range for display
  const formatRange = (range: string) => {
    return range
      .replace('RANGE_', '')
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/^\w/, c => c.toUpperCase());
  };

  if (loadingSites) {
    return (
      <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <div className="flex items-center justify-center gap-3 text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>
          <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
          Loading sites...
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Page header */}
      <div className="mb-7">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-1 h-5 rounded-full" style={{ background: 'linear-gradient(180deg, #10B981 0%, #059669 100%)' }} />
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400" style={{ fontFamily: 'DM Sans, sans-serif' }}>
            Tableau Pulse
          </span>
        </div>
        <h1
          className="text-2xl font-bold text-navy-900"
          style={{ fontFamily: 'Syne, sans-serif', letterSpacing: '-0.02em' }}
        >
          Pulse Gallery
        </h1>
        <p className="text-sm text-slate-500 mt-1" style={{ fontFamily: 'DM Sans, sans-serif' }}>
          Explore and subscribe to live Tableau Pulse metrics
        </p>
      </div>

      {/* Filters row */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="sm:w-64">
          <select
            value={selectedSite}
            onChange={(e) => setSelectedSite(e.target.value)}
            className="select w-full text-sm"
            style={{ fontFamily: 'DM Sans, sans-serif' }}
          >
            <option value="">Select a site...</option>
            {sites.map((site) => (
              <option key={site.siteName} value={site.siteName}>
                {site.siteName}
              </option>
            ))}
          </select>
        </div>

        {selectedSite && (
          <div className="flex-1 relative">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search Pulse metrics..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="input pl-9 text-sm w-full"
              style={{ fontFamily: 'DM Sans, sans-serif' }}
            />
          </div>
        )}
      </div>

      {!selectedSite ? (
        <div className="card text-center py-16">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-3" style={{ background: 'linear-gradient(135deg, #D1FAE5, #A7F3D0)' }}>
            <svg className="w-6 h-6 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
          </div>
          <h3 className="font-semibold text-navy-900 mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>Select a Tableau Site</h3>
          <p className="text-sm text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>Choose a site to explore available Pulse metrics</p>
        </div>
      ) : loading ? (
        <div className="text-center py-16">
          <div className="flex items-center justify-center gap-3 text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>
            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span className="text-sm">Loading Pulse metrics...</span>
          </div>
        </div>
      ) : filteredDefinitions.length === 0 ? (
        <div className="card text-center py-16">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-3" style={{ background: '#F1F5F9' }}>
            <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
            </svg>
          </div>
          <h3 className="font-semibold text-navy-900 mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>
            {searchQuery ? 'No Matching Metrics' : 'No Pulse Metrics Available'}
          </h3>
          <p className="text-sm text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>
            {searchQuery ? 'Try a different search term' : 'No Tableau Pulse metrics are available on this site yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDefinitions.map((definition) => {
            const definitionId = definition.metadata.id;
            const isExpanded = expandedDefinitionId === definitionId;
            const metrics = expandedMetrics[definitionId] || [];
            const isLoadingMetrics = loadingMetrics === definitionId;
            const metricCount = definition.total_metrics ? parseInt(definition.total_metrics) : 0;

            const measure = definition.specification?.basic_specification?.measure;
            const timeDimension = definition.specification?.basic_specification?.time_dimension;
            const units = definition.representation_options?.number_units;

            return (
              <div key={definitionId} className="flex flex-col">
                {/* Definition tile */}
                <div
                  onClick={() => loadMetrics(definitionId)}
                  className="relative rounded-xl overflow-hidden cursor-pointer transition-all duration-200"
                  style={{
                    background: isExpanded ? '#EFF6FF' : '#FFFFFF',
                    border: isExpanded ? '2px solid rgba(0,102,255,0.25)' : '1px solid #E2E8F0',
                    boxShadow: '0 1px 3px rgba(12,26,46,0.06)',
                  }}
                  onMouseEnter={e => {
                    if (!isExpanded) {
                      (e.currentTarget as HTMLElement).style.boxShadow = '0 6px 20px rgba(12,26,46,0.10)';
                      (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
                    }
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 3px rgba(12,26,46,0.06)';
                    (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
                  }}
                >
                  <div className="p-5">
                    {/* Top row: name + badge */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <h3
                        className="text-sm font-semibold text-navy-900 leading-snug"
                        style={{ fontFamily: 'DM Sans, sans-serif' }}
                      >
                        {definition.metadata.name}
                      </h3>
                      <span
                        className="flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold"
                        style={{
                          background: isExpanded ? 'rgba(0,102,255,0.10)' : '#F1F5F9',
                          color: isExpanded ? '#0066FF' : '#64748B',
                          fontFamily: 'DM Sans, sans-serif',
                        }}
                      >
                        {metricCount} {metricCount === 1 ? 'metric' : 'metrics'}
                      </span>
                    </div>

                    {definition.metadata.description && (
                      <p className="text-xs text-slate-500 mb-3 leading-relaxed line-clamp-2" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                        {definition.metadata.description}
                      </p>
                    )}

                    {/* Spec details */}
                    <div className="space-y-1.5">
                      {measure && (
                        <div className="flex items-center gap-2">
                          <span className="w-4 h-4 flex-shrink-0 text-slate-400">
                            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                            </svg>
                          </span>
                          <span className="text-xs text-slate-500 truncate" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                            <span className="font-medium text-slate-600">{measure.aggregation}</span> of {measure.field}
                          </span>
                        </div>
                      )}
                      {timeDimension && (
                        <div className="flex items-center gap-2">
                          <span className="w-4 h-4 flex-shrink-0 text-slate-400">
                            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                          </span>
                          <span className="text-xs text-slate-500 truncate" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                            {timeDimension.field}
                          </span>
                        </div>
                      )}
                      {units && (
                        <div className="flex items-center gap-2">
                          <span className="w-4 h-4 flex-shrink-0 text-slate-400 text-xs font-bold leading-none flex items-center justify-center">
                            <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
                            </svg>
                          </span>
                          <span className="text-xs text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                            {units.singular_noun || units.plural_noun}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footer toggle */}
                  <div
                    className="flex items-center justify-center gap-1.5 py-2.5 border-t"
                    style={{
                      borderColor: isExpanded ? 'rgba(0,102,255,0.12)' : '#F1F5F9',
                      background: isExpanded ? 'rgba(0,102,255,0.05)' : '#FAFBFC',
                    }}
                  >
                    {isLoadingMetrics ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5 text-electric-600" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        <span className="text-xs font-medium text-electric-600" style={{ fontFamily: 'DM Sans, sans-serif' }}>Loading...</span>
                      </>
                    ) : (
                      <>
                        <span
                          className="text-xs font-medium"
                          style={{ color: isExpanded ? '#0066FF' : '#64748B', fontFamily: 'DM Sans, sans-serif' }}
                        >
                          {isExpanded ? 'Hide metrics' : 'View metrics'}
                        </span>
                        <svg
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                          style={{ color: isExpanded ? '#0066FF' : '#94A3B8' }}
                          fill="none" stroke="currentColor" viewBox="0 0 24 24"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </>
                    )}
                  </div>
                </div>

                {/* Expanded metric cards */}
                {isExpanded && metrics.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {metrics.map((metric) => {
                      const favoriteKey = `${selectedSite}:${metric.id}`;
                      const isFavorited = subscribedMetricIds.has(metric.id);
                      const isToggling = togglingFavorite === favoriteKey;

                      return (
                        <div
                          key={metric.id}
                          className="relative rounded-xl overflow-hidden transition-all"
                          style={{
                            background: isFavorited ? '#FFFBEB' : '#FFFFFF',
                            border: isFavorited ? '2px solid #F59E0B' : '1px solid #E2E8F0',
                            boxShadow: '0 1px 3px rgba(12,26,46,0.04)',
                          }}
                        >
                          {/* Subscribe/unsubscribe button */}
                          <button
                            onClick={(e) => handleToggleFavorite(metric, definition.metadata.name, definition.metadata.description, e)}
                            disabled={isToggling}
                            className="absolute top-3 right-3 z-10 w-7 h-7 rounded-lg flex items-center justify-center transition-all"
                            style={{
                              background: isFavorited ? '#F59E0B' : 'rgba(255,255,255,0.9)',
                              color: isFavorited ? 'white' : '#CBD5E1',
                              boxShadow: '0 1px 3px rgba(12,26,46,0.10)',
                            }}
                            title={isFavorited ? 'Unsubscribe' : 'Subscribe'}
                          >
                            {isToggling ? (
                              <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                              </svg>
                            ) : (
                              <svg className="w-3.5 h-3.5" fill={isFavorited ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                              </svg>
                            )}
                          </button>

                          {/* Metric content */}
                          <div className="p-4 pr-12">
                            {metric.is_default && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold mb-2" style={{ background: '#D1FAE5', color: '#065F46', fontFamily: 'DM Sans, sans-serif' }}>
                                Default
                              </span>
                            )}

                            <div className="space-y-1.5" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                              {metric.specification.measurement_period && (
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 w-16 flex-shrink-0">Period</span>
                                  <span className="text-xs text-slate-600">
                                    {formatGranularity(metric.specification.measurement_period.granularity)} — {formatRange(metric.specification.measurement_period.range)}
                                  </span>
                                </div>
                              )}

                              {metric.specification.comparison && (
                                <div className="flex items-center gap-2">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 w-16 flex-shrink-0">Compare</span>
                                  <span className="text-xs text-slate-600">
                                    {metric.specification.comparison.comparison
                                      .replace('TIME_COMPARISON_', '')
                                      .replace(/_/g, ' ')
                                      .toLowerCase()
                                      .replace(/^\w/, c => c.toUpperCase())}
                                  </span>
                                </div>
                              )}

                              {metric.specification.filters && metric.specification.filters.length > 0 && (
                                <div className="flex items-start gap-2">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 w-16 flex-shrink-0 mt-0.5">Filters</span>
                                  <div className="flex flex-wrap gap-1">
                                    {metric.specification.filters.map((filter: any, idx: number) => {
                                      let filterValues: string[] = [];
                                      if (filter.categorical_values?.length > 0) {
                                        filterValues = filter.categorical_values.map((cv: any) => cv.string_value).filter(Boolean);
                                      } else if (filter.values?.length > 0) {
                                        filterValues = filter.values;
                                      }
                                      return filterValues.slice(0, 2).map((val, vi) => (
                                        <span key={`${idx}-${vi}`} className="px-1.5 py-0.5 text-[10px] rounded font-medium" style={{ background: '#F1F5F9', color: '#475569' }}>
                                          {filter.field}: {val}
                                        </span>
                                      ));
                                    })}
                                  </div>
                                </div>
                              )}

                              {metric.goals && (metric.goals.target || metric.goals.threshold) && (
                                <div className="flex items-start gap-2">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 w-16 flex-shrink-0 mt-0.5">Goals</span>
                                  <div className="space-y-0.5">
                                    {metric.goals.target && <div className="text-xs text-slate-600">Target: <span className="font-medium">{metric.goals.target.value}</span></div>}
                                    {metric.goals.threshold && <div className="text-xs text-slate-600">Threshold: <span className="font-medium">{metric.goals.threshold.value}</span></div>}
                                  </div>
                                </div>
                              )}
                            </div>

                            {metric.tags && metric.tags.length > 0 && (
                              <div className="mt-2.5 flex flex-wrap gap-1">
                                {metric.tags.map((tag, idx) => (
                                  <span key={idx} className="px-1.5 py-0.5 text-[10px] rounded" style={{ background: '#F8FAFC', color: '#94A3B8', border: '1px solid #E2E8F0', fontFamily: 'DM Sans, sans-serif' }}>
                                    {tag.value}
                                  </span>
                                ))}
                              </div>
                            )}

                            {isFavorited && (
                              <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center gap-1">
                                <svg className="w-3 h-3 text-amber-500" fill="currentColor" viewBox="0 0 20 20">
                                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                                </svg>
                                <span className="text-[10px] font-semibold text-amber-600" style={{ fontFamily: 'DM Sans, sans-serif' }}>Subscribed</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Pagination Controls */}
                    {(() => {
                      const pagination = paginationData[definitionId];
                      const totalAvailable = pagination?.totalAvailable || 0;
                      const currentPage = pagination?.currentPage || 1;
                      const hasNextPage = !!pagination?.nextPageToken;
                      const hasPreviousPage = currentPage > 1;
                      const startIndex = ((currentPage - 1) * PAGE_SIZE) + 1;
                      const endIndex = Math.min(currentPage * PAGE_SIZE, totalAvailable);
                      const totalPages = Math.ceil(totalAvailable / PAGE_SIZE);

                      if (totalAvailable <= PAGE_SIZE) return null;

                      return (
                        <div className="bg-white rounded-xl border border-slate-200 p-3" style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.04)' }}>
                          <div className="flex items-center justify-between">
                            <span className="text-xs text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                              {startIndex}–{endIndex} of {totalAvailable}
                              <span className="text-slate-400 ml-1">(pg {currentPage}/{totalPages})</span>
                            </span>
                            <div className="flex gap-1.5">
                              <button
                                onClick={() => loadPreviousPage(definitionId)}
                                disabled={!hasPreviousPage || loadingMetrics === definitionId}
                                className="px-2.5 py-1 text-xs font-medium rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                style={{
                                  background: hasPreviousPage ? 'white' : '#F1F5F9',
                                  color: hasPreviousPage ? '#0066FF' : '#94A3B8',
                                  border: hasPreviousPage ? '1px solid rgba(0,102,255,0.25)' : '1px solid #E2E8F0',
                                  fontFamily: 'DM Sans, sans-serif',
                                }}
                              >
                                ← Prev
                              </button>
                              <button
                                onClick={() => loadNextPage(definitionId)}
                                disabled={!hasNextPage || loadingMetrics === definitionId}
                                className="px-2.5 py-1 text-xs font-medium rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                                style={{
                                  background: hasNextPage ? '#0066FF' : '#F1F5F9',
                                  color: hasNextPage ? 'white' : '#94A3B8',
                                  fontFamily: 'DM Sans, sans-serif',
                                }}
                              >
                                {loadingMetrics === definitionId ? (
                                  <span className="flex items-center gap-1">
                                    <svg className="animate-spin h-3 w-3" fill="none" viewBox="0 0 24 24">
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                    </svg>
                                    Loading
                                  </span>
                                ) : 'Next →'}
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

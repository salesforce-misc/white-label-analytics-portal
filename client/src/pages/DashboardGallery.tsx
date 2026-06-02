import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { tableauAPI, userAPI } from '../services/api';
import type { TableauWorkbook, TableauView, UserPreference, FavoriteDashboard } from '../types';

interface Site {
  siteName: string;
  podName: string;
}

export default function DashboardGallery() {
  const navigate = useNavigate();
  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSite, setSelectedSite] = useState<string>('');
  const [workbooks, setWorkbooks] = useState<TableauWorkbook[]>([]);
  const [expandedWorkbooks, setExpandedWorkbooks] = useState<Set<string>>(new Set());
  const [workbookViews, setWorkbookViews] = useState<Record<string, TableauView[]>>({});
  const [viewPreviewImages, setViewPreviewImages] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [loadingSites, setLoadingSites] = useState(true);
  const [loadingViews, setLoadingViews] = useState<Set<string>>(new Set());
  const [favorites, setFavorites] = useState<FavoriteDashboard[]>([]);
  const [togglingFavorite, setTogglingFavorite] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    loadSites();
    loadFavorites();
  }, []);

  useEffect(() => {
    if (selectedSite) {
      loadWorkbooks();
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

  const loadWorkbooks = async () => {
    if (!selectedSite) return;

    setLoading(true);
    try {
      const response = await tableauAPI.getMyWorkbooks(selectedSite);
      setWorkbooks(response.data.workbooks);
      // Reset expanded state when switching sites
      setExpandedWorkbooks(new Set());
      setWorkbookViews({});
    } catch (error) {
      console.error('Failed to load workbooks:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadFavorites = async () => {
    try {
      const response = await userAPI.getFavorites();
      setFavorites(response.data);
    } catch (error) {
      console.error('Failed to load favorites:', error);
    }
  };

  const toggleWorkbook = async (workbookId: string) => {
    const newExpanded = new Set(expandedWorkbooks);

    if (newExpanded.has(workbookId)) {
      newExpanded.delete(workbookId);
      setExpandedWorkbooks(newExpanded);
    } else {
      newExpanded.add(workbookId);
      setExpandedWorkbooks(newExpanded);

      // Load views if not already loaded
      if (!workbookViews[workbookId] && selectedSite) {
        setLoadingViews(new Set(loadingViews).add(workbookId));
        try {
          const response = await tableauAPI.getWorkbookViews(workbookId, selectedSite);
          const views = response.data.views;
          setWorkbookViews({ ...workbookViews, [workbookId]: views });

          // Load preview images for each view
          const newPreviewImages = { ...viewPreviewImages };
          for (const view of views) {
            try {
              const previewResponse = await tableauAPI.getViewPreviewImage(
                workbookId,
                view.id,
                selectedSite
              );
              newPreviewImages[view.id] = previewResponse.data.previewImage;
            } catch (error) {
              console.error(`Failed to load preview image for view ${view.id}:`, error);
              // Don't block on preview image failures
            }
          }
          setViewPreviewImages(newPreviewImages);
        } catch (error) {
          console.error('Failed to load views:', error);
        } finally {
          const newLoading = new Set(loadingViews);
          newLoading.delete(workbookId);
          setLoadingViews(newLoading);
        }
      }
    }
  };

  const handleToggleFavorite = async (
    workbookId: string,
    workbookName: string,
    viewId: string,
    viewName: string,
    viewContentUrl: string,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();

    if (!selectedSite) return;

    const site = sites.find(s => s.siteName === selectedSite);
    const podName = site?.podName || 'prod-apsoutheast-b';
    const favoriteKey = `${selectedSite}:${workbookId}:${viewContentUrl}`;

    // Check if already favorited
    const existingFavorite = favorites.find(
      f => f.site_name === selectedSite && f.workbook_id === workbookId && f.view_content_url === viewContentUrl
    );

    setTogglingFavorite(favoriteKey);
    try {
      if (existingFavorite) {
        // Remove from favorites
        await userAPI.removeFavorite(existingFavorite.id);
        setFavorites(favorites.filter(f => f.id !== existingFavorite.id));
      } else {
        // Add to favorites
        const response = await userAPI.addFavorite({
          siteName: selectedSite,
          podName,
          workbookId,
          viewContentUrl,
          viewName,
          workbookName,
        });
        // Reload favorites to get the new one
        await loadFavorites();
      }
    } catch (error: any) {
      console.error('Failed to toggle favorite:', error);
      alert(error.response?.data?.error || 'Failed to update favorite');
    } finally {
      setTogglingFavorite(null);
    }
  };

  const handleViewClick = (workbookId: string, viewContentUrl: string) => {
    const site = sites.find(s => s.siteName === selectedSite);
    const podName = site?.podName || 'prod-apsoutheast-b';
    navigate(`/dashboard/${selectedSite}/${podName}/${workbookId}/${encodeURIComponent(viewContentUrl)}`);
  };

  // Filter workbooks and views by search query
  const filteredWorkbooks = workbooks.filter((wb) => {
    const query = searchQuery.toLowerCase();
    return (
      wb.name.toLowerCase().includes(query) ||
      wb.description?.toLowerCase().includes(query) ||
      wb.projectName?.toLowerCase().includes(query)
    );
  });

  if (loadingSites) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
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
          <div className="w-1 h-5 rounded-full" style={{ background: 'linear-gradient(180deg, #1A7AFF 0%, #0066FF 100%)' }} />
          <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400" style={{ fontFamily: 'DM Sans, sans-serif' }}>
            Tableau
          </span>
        </div>
        <h1
          className="text-2xl font-bold text-navy-900"
          style={{ fontFamily: 'Syne, sans-serif', letterSpacing: '-0.02em' }}
        >
          Dashboard Gallery
        </h1>
        <p className="text-sm text-slate-500 mt-1" style={{ fontFamily: 'DM Sans, sans-serif' }}>
          Browse workbooks and embed dashboards from your Tableau sites
        </p>
      </div>

      {/* Filters row */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        {/* Site Selector */}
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

        {/* Search Bar */}
        {selectedSite && (
          <div className="flex-1 relative">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none"
              fill="none" stroke="currentColor" viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              type="text"
              placeholder="Search workbooks..."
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
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-3" style={{ background: 'linear-gradient(135deg, #E0EDFF, #B8D4FF)' }}>
            <svg className="w-6 h-6" style={{ color: '#0066FF' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
          <h3 className="font-semibold text-navy-900 mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>Select a Tableau Site</h3>
          <p className="text-sm text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>Choose a site from the dropdown to view available workbooks</p>
        </div>
      ) : loading ? (
        <div className="text-center py-16">
          <div className="flex items-center justify-center gap-3 text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>
            <svg className="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            <span className="text-sm">Loading dashboards...</span>
          </div>
        </div>
      ) : filteredWorkbooks.length === 0 ? (
        <div className="card text-center py-16">
          <div className="w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-3" style={{ background: '#F1F5F9' }}>
            <svg className="w-6 h-6 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <h3 className="font-semibold text-navy-900 mb-1" style={{ fontFamily: 'Syne, sans-serif' }}>
            {searchQuery ? 'No Matching Workbooks' : 'No Workbooks Available'}
          </h3>
          <p className="text-sm text-slate-500" style={{ fontFamily: 'DM Sans, sans-serif' }}>
            {searchQuery ? 'Try a different search term' : "You don't have access to any Tableau workbooks yet."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredWorkbooks.map((workbook) => {
            const isExpanded = expandedWorkbooks.has(workbook.id);
            const views = workbookViews[workbook.id] || [];
            const isLoadingViews = loadingViews.has(workbook.id);

            return (
              <div
                key={workbook.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden transition-shadow"
                style={{ boxShadow: '0 1px 3px rgba(12,26,46,0.06)' }}
              >
                {/* Workbook Header */}
                <div
                  onClick={() => toggleWorkbook(workbook.id)}
                  className="flex items-center gap-3 px-5 py-4 cursor-pointer hover:bg-slate-50 transition-colors"
                >
                  <div
                    className={`w-5 h-5 rounded flex items-center justify-center flex-shrink-0 transition-all duration-200 ${
                      isExpanded ? 'bg-electric-600' : 'bg-slate-100'
                    }`}
                  >
                    <svg
                      className={`w-3 h-3 transition-transform duration-200 ${isExpanded ? 'text-white rotate-90' : 'text-slate-500'}`}
                      fill="none" stroke="currentColor" viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                    </svg>
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3
                      className="font-semibold text-navy-900 text-sm"
                      style={{ fontFamily: 'DM Sans, sans-serif' }}
                    >
                      {workbook.name}
                    </h3>
                    {workbook.description && (
                      <p className="text-xs text-slate-400 mt-0.5 truncate" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                        {workbook.description}
                      </p>
                    )}
                    <div className="flex items-center gap-3 mt-1">
                      <span
                        className="inline-flex items-center gap-1 text-xs text-slate-400"
                        style={{ fontFamily: 'DM Sans, sans-serif' }}
                      >
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                        </svg>
                        {workbook.projectName || 'Default'}
                      </span>
                      {workbook.updatedAt && (
                        <span className="text-xs text-slate-400" style={{ fontFamily: 'DM Sans, sans-serif' }}>
                          Updated {new Date(workbook.updatedAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>

                  {isLoadingViews && (
                    <svg className="animate-spin h-4 w-4 text-slate-400 flex-shrink-0" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  )}
                </div>

                {/* Views Grid */}
                {isExpanded && views.length > 0 && (
                  <div className="px-5 pb-5 pt-1 border-t border-slate-100">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                      {views.map((view) => {
                        const favoriteKey = `${selectedSite}:${workbook.id}:${view.contentUrl}`;
                        const isFavorited = favorites.some(
                          f => f.site_name === selectedSite && f.workbook_id === workbook.id && f.view_content_url === view.contentUrl
                        );
                        const isToggling = togglingFavorite === favoriteKey;
                        const previewImage = viewPreviewImages[view.id];

                        return (
                          <div
                            key={view.id}
                            className="group relative rounded-xl overflow-hidden cursor-pointer transition-all duration-200"
                            style={{
                              border: isFavorited ? '2px solid #F59E0B' : '1px solid #E2E8F0',
                              background: isFavorited ? '#FFFBEB' : '#FFFFFF',
                              boxShadow: '0 1px 3px rgba(12,26,46,0.06)',
                            }}
                            onClick={() => handleViewClick(workbook.id, view.contentUrl)}
                            onMouseEnter={e => {
                              (e.currentTarget as HTMLElement).style.boxShadow = '0 6px 20px rgba(12,26,46,0.12)';
                              (e.currentTarget as HTMLElement).style.transform = 'translateY(-1px)';
                            }}
                            onMouseLeave={e => {
                              (e.currentTarget as HTMLElement).style.boxShadow = '0 1px 3px rgba(12,26,46,0.06)';
                              (e.currentTarget as HTMLElement).style.transform = 'translateY(0)';
                            }}
                          >
                            {/* Favorite button */}
                            <button
                              onClick={(e) => handleToggleFavorite(workbook.id, workbook.name, view.id, view.name, view.contentUrl, e)}
                              disabled={isToggling}
                              className={`absolute top-2.5 right-2.5 z-10 w-7 h-7 rounded-lg flex items-center justify-center transition-all ${
                                isFavorited ? 'bg-amber-500 text-white shadow-sm' : 'bg-white/90 text-slate-300 hover:text-amber-500 shadow-sm'
                              }`}
                              title={isFavorited ? 'Remove from favorites' : 'Add to favorites'}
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

                            {/* Preview Image */}
                            {previewImage ? (
                              <div className="w-full h-40 bg-slate-50">
                                <img src={previewImage} alt={view.name} className="w-full h-full object-contain" />
                              </div>
                            ) : (
                              <div
                                className="w-full h-40 flex items-center justify-center"
                                style={{ background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)' }}
                              >
                                <svg className="w-10 h-10" style={{ color: '#CBD5E1' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                                </svg>
                              </div>
                            )}

                            {/* View info */}
                            <div className="px-4 py-3 border-t border-slate-100">
                              <h4
                                className="text-sm font-medium text-navy-900 truncate"
                                style={{ fontFamily: 'DM Sans, sans-serif' }}
                              >
                                {view.name}
                              </h4>
                              {view.tags && view.tags.length > 0 && (
                                <div className="mt-1.5 flex flex-wrap gap-1">
                                  {view.tags.slice(0, 3).map((tag, idx) => (
                                    <span
                                      key={idx}
                                      className="px-1.5 py-0.5 text-[10px] rounded font-medium"
                                      style={{ background: '#F1F5F9', color: '#64748B', fontFamily: 'DM Sans, sans-serif' }}
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isExpanded && !isLoadingViews && views.length === 0 && (
                  <div
                    className="px-5 py-4 border-t border-slate-100 text-xs text-slate-400 text-center"
                    style={{ fontFamily: 'DM Sans, sans-serif' }}
                  >
                    No views found in this workbook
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

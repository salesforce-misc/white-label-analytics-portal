import { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';
import type { Dashboard } from '../../types';

export default function AdminDashboards() {
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [editing, setEditing] = useState<Dashboard | null>(null);
  const [creating, setCreating] = useState(false);
  const [formData, setFormData] = useState({
    display_name: '',
    tableau_url: '',
    description: '',
    thumbnail_url: '',
  });

  useEffect(() => {
    loadDashboards();
  }, []);

  const loadDashboards = async () => {
    try {
      const response = await adminAPI.getAllDashboards();
      setDashboards(response.data);
    } catch (error) {
      console.error('Failed to load dashboards:', error);
    }
  };

  const handleCreate = async () => {
    try {
      await adminAPI.createDashboard(formData);
      setCreating(false);
      setFormData({ display_name: '', tableau_url: '', description: '', thumbnail_url: '' });
      loadDashboards();
    } catch (error) {
      console.error('Failed to create dashboard:', error);
    }
  };

  const handleUpdate = async () => {
    if (!editing) return;
    try {
      await adminAPI.updateDashboard(editing.id, formData);
      setEditing(null);
      setFormData({ display_name: '', tableau_url: '', description: '', thumbnail_url: '' });
      loadDashboards();
    } catch (error) {
      console.error('Failed to update dashboard:', error);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this dashboard?')) return;
    try {
      await adminAPI.deleteDashboard(id);
      loadDashboards();
    } catch (error) {
      console.error('Failed to delete dashboard:', error);
    }
  };

  const startEdit = (dashboard: Dashboard) => {
    setEditing(dashboard);
    setFormData({
      display_name: dashboard.display_name,
      tableau_url: dashboard.tableau_url,
      description: dashboard.description || '',
      thumbnail_url: dashboard.thumbnail_url || '',
    });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">Dashboard Management</h1>
          <p className="text-gray-600 mt-2">Manage the dashboard registry</p>
        </div>
        <button
          onClick={() => setCreating(true)}
          className="btn btn-primary"
        >
          + Add Dashboard
        </button>
      </div>

      {(creating || editing) && (
        <div className="card mb-6">
          <h3 className="text-xl font-semibold mb-4">
            {creating ? 'Create New Dashboard' : 'Edit Dashboard'}
          </h3>
          <div className="space-y-4">
            <div>
              <label className="label">Display Name</label>
              <input
                type="text"
                className="input"
                value={formData.display_name}
                onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Tableau URL</label>
              <input
                type="url"
                className="input"
                value={formData.tableau_url}
                onChange={(e) => setFormData({ ...formData, tableau_url: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Description</label>
              <textarea
                className="input"
                rows={3}
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Thumbnail URL (optional)</label>
              <input
                type="url"
                className="input"
                value={formData.thumbnail_url}
                onChange={(e) => setFormData({ ...formData, thumbnail_url: e.target.value })}
              />
            </div>
            <div className="flex space-x-4">
              <button
                onClick={creating ? handleCreate : handleUpdate}
                className="btn btn-primary flex-1"
              >
                {creating ? 'Create' : 'Update'}
              </button>
              <button
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                  setFormData({ display_name: '', tableau_url: '', description: '', thumbnail_url: '' });
                }}
                className="btn btn-secondary flex-1"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4">
        {dashboards.map((dashboard) => (
          <div key={dashboard.id} className="card">
            <div className="flex justify-between items-start">
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900">{dashboard.display_name}</h3>
                <p className="text-sm text-gray-600 mt-1">{dashboard.description || 'No description'}</p>
                <p className="text-xs text-gray-500 mt-2 font-mono break-all">{dashboard.tableau_url}</p>
              </div>
              <div className="flex space-x-2 ml-4">
                <button
                  onClick={() => startEdit(dashboard)}
                  className="px-3 py-1 text-sm bg-blue-50 text-blue-600 rounded hover:bg-blue-100"
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDelete(dashboard.id)}
                  className="px-3 py-1 text-sm bg-red-50 text-red-600 rounded hover:bg-red-100"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
        {dashboards.length === 0 && (
          <div className="text-center py-12 text-gray-500">
            No dashboards found. Create one to get started.
          </div>
        )}
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { adminAPI, tcmAPI } from '../../services/api';

interface User {
  id: number;
  email: string;
  name?: string;
  role: string;
  created_at: string;
  last_login: string | null;
  is_admin: boolean;
  uat_config_id: number | null;
  uat_config_name: string | null;
  uat_config_uuid: string | null;
  is_using_active_config: boolean | null;
}

interface UATConfig {
  id: number;
  config_name: string;
  uat_config_id: string;
  is_active: boolean;
  site_name: string;
}

export default function AdminUsers() {
  const [users, setUsers] = useState<User[]>([]);
  const [uatConfigs, setUatConfigs] = useState<UATConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingConfigs, setLoadingConfigs] = useState(true);
  const [savingUserId, setSavingUserId] = useState<number | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createForm, setCreateForm] = useState({
    email: '',
    uat_config_id: '',
    is_admin: false
  });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    loadUsers();
    loadUATConfigs();
  }, []);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const response = await adminAPI.getUsers();
      // Ensure response.data is an array
      if (Array.isArray(response.data)) {
        setUsers(response.data);
      } else {
        console.error('Invalid response format - expected array, got:', typeof response.data);
        setUsers([]);
        alert('Failed to load users: Invalid response format');
      }
    } catch (error) {
      console.error('Failed to load users:', error);
      setUsers([]);
      alert('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const loadUATConfigs = async () => {
    try {
      setLoadingConfigs(true);
      const response = await tcmAPI.getAllUATConfigs();
      // The API returns { configs: [...] }, not a direct array
      if (response.data && Array.isArray(response.data.configs)) {
        setUatConfigs(response.data.configs);
      } else if (Array.isArray(response.data)) {
        // Fallback for direct array response
        setUatConfigs(response.data);
      } else {
        console.error('Invalid UAT config response format:', response.data);
        setUatConfigs([]);
      }
    } catch (error) {
      console.error('Failed to load UAT configs:', error);
      setUatConfigs([]);
      // Don't alert here since UAT configs might not be set up yet
    } finally {
      setLoadingConfigs(false);
    }
  };

  const handleUATConfigChange = async (userId: number, configIdStr: string) => {
    try {
      setSavingUserId(userId);

      if (configIdStr === '') {
        // Remove assignment (use active config)
        await adminAPI.removeUATConfig(userId);
      } else {
        // Assign specific config
        const configId = parseInt(configIdStr);
        await adminAPI.assignUATConfig(userId, configId);
      }

      // Reload users to get updated assignments
      await loadUsers();
    } catch (error: any) {
      console.error('Failed to update UAT config assignment:', error);
      alert(error.response?.data?.error || 'Failed to update UAT configuration assignment');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleGrantAdmin = async (userId: number) => {
    try {
      await adminAPI.grantAdmin(userId);
      await loadUsers();
    } catch (error) {
      console.error('Failed to grant admin:', error);
      alert('Failed to grant admin access');
    }
  };

  const handleRevokeAdmin = async (userId: number) => {
    if (!confirm('Revoke admin access for this user?')) return;
    try {
      await adminAPI.revokeAdmin(userId);
      await loadUsers();
    } catch (error) {
      console.error('Failed to revoke admin:', error);
      alert('Failed to revoke admin access');
    }
  };

  const handleDeleteUser = async (userId: number, userEmail: string) => {
    if (!confirm(`Are you sure you want to delete user "${userEmail}"?\n\nThis will permanently delete:\n- User account\n- Admin privileges\n- Favorite dashboards\n- User preferences\n- All related data\n\nThis action cannot be undone.`)) return;

    try {
      await adminAPI.deleteUser(userId);
      alert(`User "${userEmail}" has been deleted successfully.`);
      await loadUsers();
    } catch (error: any) {
      console.error('Failed to delete user:', error);
      alert(`Failed to delete user: ${error.response?.data?.error || error.message}`);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!createForm.email.trim()) {
      alert('Email is required');
      return;
    }

    try {
      setCreating(true);
      const payload = {
        email: createForm.email.trim(),
        uat_config_id: createForm.uat_config_id ? parseInt(createForm.uat_config_id) : undefined,
        is_admin: createForm.is_admin
      };

      await adminAPI.createUser(payload);

      // Reset form and close modal
      setCreateForm({ email: '', uat_config_id: '', is_admin: false });
      setShowCreateModal(false);

      // Reload users
      await loadUsers();

      alert('User created successfully. They can now login via SAML.');
    } catch (error: any) {
      console.error('Failed to create user:', error);
      const errorMsg = error.response?.data?.error || error.message;
      alert(`Failed to create user: ${errorMsg}`);
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center text-gray-600">Loading users...</div>
      </div>
    );
  }

  const activeConfig = uatConfigs.find(c => c.is_active);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8 flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">User Management</h1>
          <p className="text-gray-600 mt-2">
            Manage users, admin privileges, and UAT configuration assignments
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center space-x-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          <span>Create User</span>
        </button>
      </div>

      {!loadingConfigs && uatConfigs.length > 0 && (
        <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <h3 className="font-semibold text-blue-900 mb-2">UAT Configuration Assignment</h3>
          <ul className="text-sm text-blue-800 space-y-1">
            <li>• <strong>Assigned Config:</strong> User uses their specifically assigned UAT configuration</li>
            <li>• <strong>Use Active Default:</strong> User uses the active configuration ({activeConfig?.config_name || 'None'})</li>
            <li>• Users can be assigned to different configurations for multi-tenant scenarios</li>
          </ul>
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Last Login
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Admin Status
                </th>
                {!loadingConfigs && uatConfigs.length > 0 && (
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    UAT Configuration
                  </th>
                )}
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                    No users found. Users will appear after their first SAML login.
                  </td>
                </tr>
              ) : (
                users.map((user) => {
                  const assignedConfig = user.uat_config_id
                    ? uatConfigs.find(c => c.id === user.uat_config_id)
                    : null;

                  return (
                    <tr key={user.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-semibold">
                            {user.name?.charAt(0) || user.email.charAt(0).toUpperCase()}
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900">{user.name || user.email}</div>
                            <div className="text-sm text-gray-500">{user.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {user.last_login ? new Date(user.last_login).toLocaleString() : 'Never'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {user.is_admin && (
                          <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-purple-100 text-purple-800">
                            Admin
                          </span>
                        )}
                      </td>
                      {!loadingConfigs && uatConfigs.length > 0 && (
                        <td className="px-6 py-4">
                          <div className="flex items-center space-x-2">
                            <select
                              value={user.uat_config_id || ''}
                              onChange={(e) => handleUATConfigChange(user.id, e.target.value)}
                              disabled={savingUserId === user.id || loadingConfigs}
                              className="text-sm border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500 disabled:opacity-50 max-w-xs"
                            >
                              <option value="">
                                Use Active Default{activeConfig ? ` (${activeConfig.config_name})` : ''}
                              </option>
                              {uatConfigs.map((config) => (
                                <option key={config.id} value={config.id}>
                                  {config.config_name}
                                  {config.is_active ? ' (Active)' : ''}
                                </option>
                              ))}
                            </select>
                            {savingUserId === user.id && (
                              <svg className="animate-spin h-4 w-4 text-blue-600" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                              </svg>
                            )}
                          </div>
                        </td>
                      )}
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        <div className="flex items-center justify-end space-x-2">
                          {user.is_admin ? (
                            <button
                              onClick={() => handleRevokeAdmin(user.id)}
                              className="px-3 py-1 text-sm bg-red-50 text-red-600 rounded hover:bg-red-100"
                            >
                              Revoke Admin
                            </button>
                          ) : (
                            <button
                              onClick={() => handleGrantAdmin(user.id)}
                              className="px-3 py-1 text-sm bg-blue-50 text-blue-600 rounded hover:bg-blue-100"
                            >
                              Grant Admin
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteUser(user.id, user.email)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded"
                            title="Delete user and all related data"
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
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 text-sm text-gray-600">
        <p className="font-semibold mb-2">User Management Features:</p>
        <ul className="list-disc list-inside space-y-1">
          <li><strong>Create User:</strong> Pre-create user accounts with UAT config and admin privileges before their first login</li>
          <li><strong>Grant/Revoke Admin:</strong> Control who has administrative access to the portal</li>
          <li><strong>UAT Assignment:</strong> Assign users to specific Tableau UAT configurations (multi-tenant support)</li>
          <li><strong>Delete User:</strong> Permanently remove user and all associated data</li>
          <li>Changes take effect immediately on the user's next request</li>
        </ul>
      </div>

      {/* Create User Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-2xl font-bold text-gray-900">Create New User</h2>
              <button
                onClick={() => !creating && setShowCreateModal(false)}
                className="text-gray-400 hover:text-gray-600"
                disabled={creating}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email Address <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  placeholder="user@example.com"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                  required
                  disabled={creating}
                />
                <p className="mt-1 text-xs text-gray-500">
                  Must match the email from SAML identity provider
                </p>
              </div>

              {!loadingConfigs && uatConfigs.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    UAT Configuration (Optional)
                  </label>
                  <select
                    value={createForm.uat_config_id}
                    onChange={(e) => setCreateForm({ ...createForm, uat_config_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    disabled={creating}
                  >
                    <option value="">
                      Use Active Default{activeConfig ? ` (${activeConfig.config_name})` : ''}
                    </option>
                    {uatConfigs.map((config) => (
                      <option key={config.id} value={config.id}>
                        {config.config_name}
                        {config.is_active ? ' (Active)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="is_admin"
                  checked={createForm.is_admin}
                  onChange={(e) => setCreateForm({ ...createForm, is_admin: e.target.checked })}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  disabled={creating}
                />
                <label htmlFor="is_admin" className="ml-2 block text-sm text-gray-700">
                  Grant admin privileges
                </label>
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-md p-3">
                <p className="text-sm text-yellow-800">
                  <strong>Note:</strong> User will be able to login via SAML after creation.
                  Ensure their email matches exactly what SAML will send.
                </p>
              </div>

              <div className="flex space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50"
                  disabled={creating}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={creating}
                >
                  {creating ? 'Creating...' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect } from 'react';
import { adminAPI } from '../../services/api';
import type { Permission, Dashboard } from '../../types';

export default function AdminPermissions() {
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [newPermission, setNewPermission] = useState({ role: '', dashboard_id: 0 });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [permsRes, dashsRes, rolesRes] = await Promise.all([
        adminAPI.getPermissions(),
        adminAPI.getAllDashboards(),
        adminAPI.getRoles(),
      ]);
      setPermissions(permsRes.data);
      setDashboards(dashsRes.data);
      setRoles(rolesRes.data);
    } catch (error) {
      console.error('Failed to load data:', error);
    }
  };

  const handleCreate = async () => {
    if (!newPermission.role || !newPermission.dashboard_id) {
      alert('Please select both role and dashboard');
      return;
    }
    try {
      await adminAPI.createPermission(newPermission);
      setNewPermission({ role: '', dashboard_id: 0 });
      loadData();
    } catch (error) {
      console.error('Failed to create permission:', error);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Revoke this permission?')) return;
    try {
      await adminAPI.deletePermission(id);
      loadData();
    } catch (error) {
      console.error('Failed to delete permission:', error);
    }
  };

  // Group permissions by role
  const permissionsByRole = permissions.reduce((acc, perm) => {
    if (!acc[perm.role]) acc[perm.role] = [];
    acc[perm.role].push(perm);
    return acc;
  }, {} as Record<string, Permission[]>);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900">Permission Management</h1>
        <p className="text-gray-600 mt-2">Assign dashboards to user roles</p>
      </div>

      <div className="card mb-6">
        <h3 className="text-xl font-semibold mb-4">Assign New Permission</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="label">Role</label>
            <select
              className="input"
              value={newPermission.role}
              onChange={(e) => setNewPermission({ ...newPermission, role: e.target.value })}
            >
              <option value="">Select Role</option>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Dashboard</label>
            <select
              className="input"
              value={newPermission.dashboard_id}
              onChange={(e) => setNewPermission({ ...newPermission, dashboard_id: parseInt(e.target.value) })}
            >
              <option value={0}>Select Dashboard</option>
              {dashboards.map((dash) => (
                <option key={dash.id} value={dash.id}>
                  {dash.display_name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button onClick={handleCreate} className="btn btn-primary w-full">
              Assign Permission
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {Object.entries(permissionsByRole).map(([role, perms]) => (
          <div key={role} className="card">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">{role}</h3>
            <div className="space-y-2">
              {perms.map((perm) => (
                <div
                  key={perm.id}
                  className="flex justify-between items-center p-3 bg-gray-50 rounded-lg"
                >
                  <span className="text-gray-700">{perm.display_name}</span>
                  <button
                    onClick={() => handleDelete(perm.id)}
                    className="px-3 py-1 text-sm bg-red-50 text-red-600 rounded hover:bg-red-100"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
        {Object.keys(permissionsByRole).length === 0 && (
          <div className="text-center py-12 text-gray-500">
            No permissions assigned yet. Create one above.
          </div>
        )}
      </div>
    </div>
  );
}

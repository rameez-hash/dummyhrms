'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { useToast } from '@/app/hooks/useToast';
import AccessDenied from '@/app/components/AccessDenied';
import { Button, Input, ConfirmDialog } from '@/app/components/ui';

interface Admin {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  profileImage?: string;
  designation?: string;
  joiningDate?: string;
  department?: { id: string; name: string };
  user?: { id: string; role: string; isActive: boolean; lastLogin?: string; email?: string; createdAt: string };
}

export default function AdminsPage() {
  const { user, token } = useAuth();

  if (user?.role !== 'ADMIN') {
    return <AccessDenied module="Admins" />;
  }

  return <AdminsPageContent />;
}

function AdminsPageContent() {
  const { token, user, applyToken } = useAuth();
  const toast = useToast();
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [loading, setLoading] = useState(true);

  // Edit state
  const [editAdmin, setEditAdmin] = useState<Admin | null>(null);
  const [editCode, setEditCode] = useState('');
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editConfirmPassword, setEditConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  const [showAdd, setShowAdd] = useState(false);
  const [addCode, setAddCode] = useState('');
  const [addFirstName, setAddFirstName] = useState('');
  const [addLastName, setAddLastName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addDesignation, setAddDesignation] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addConfirmPassword, setAddConfirmPassword] = useState('');
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [adding, setAdding] = useState(false);
  const [showLogoutAll, setShowLogoutAll] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const fetchAdmins = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admins', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAdmins(data.data || []);
      }
    } catch {
      toast.error('Failed to load admins');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchAdmins();
  }, [fetchAdmins]);

  const openEdit = (admin: Admin) => {
    setEditAdmin(admin);
    setEditCode(admin.employeeCode || '');
    setEditFirstName(admin.firstName || '');
    setEditLastName(admin.lastName || '');
    setEditEmail(admin.email || '');
    setEditDesignation(admin.designation || '');
    setEditPassword('');
    setEditConfirmPassword('');
    setShowPassword(false);
  };

  const closeEdit = () => {
    setEditAdmin(null);
    setEditCode('');
    setEditFirstName('');
    setEditLastName('');
    setEditEmail('');
    setEditDesignation('');
    setEditPassword('');
    setEditConfirmPassword('');
    setShowPassword(false);
  };

  const openAdd = () => {
    setAddCode('');
    setAddFirstName('');
    setAddLastName('');
    setAddEmail('');
    setAddDesignation('');
    setAddPassword('');
    setAddConfirmPassword('');
    setShowAddPassword(false);
    setShowAdd(true);
  };

  const closeAdd = () => {
    setShowAdd(false);
    setAddCode('');
    setAddFirstName('');
    setAddLastName('');
    setAddEmail('');
    setAddDesignation('');
    setAddPassword('');
    setAddConfirmPassword('');
    setShowAddPassword(false);
  };

  const handleLogoutAll = async () => {
    if (!token) return;
    setLoggingOutAll(true);
    try {
      const res = await fetch('/api/auth/logout-all', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Failed to sign out users');
        return;
      }
      if (data.token) {
        await applyToken(data.token);
      }
      toast.success(`Signed out ${data.count ?? 'all'} accounts. You are still signed in here.`);
      setShowLogoutAll(false);
    } catch {
      toast.error('Failed to sign out users');
    } finally {
      setLoggingOutAll(false);
    }
  };

  const handleAddAdmin = async () => {
    if (!token) return;
    if (!addFirstName.trim() || !addLastName.trim()) {
      toast.error('First name and last name are required');
      return;
    }
    if (!addEmail.trim()) {
      toast.error('Email is required');
      return;
    }
    if (addPassword.trim().length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }
    if (addPassword.trim() !== addConfirmPassword.trim()) {
      toast.error('Passwords do not match');
      return;
    }
    setAdding(true);
    try {
      const res = await fetch('/api/admins', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          employeeCode: addCode.trim() || undefined,
          firstName: addFirstName.trim(),
          lastName: addLastName.trim(),
          email: addEmail.trim(),
          designation: addDesignation.trim(),
          password: addPassword.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        toast.success('Admin added');
        closeAdd();
        fetchAdmins();
      } else {
        toast.error(data.error || 'Failed to add admin');
      }
    } catch {
      toast.error('Failed to add admin');
    } finally {
      setAdding(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editAdmin || !token) return;
    if (!editCode.trim()) {
      toast.error('Employee code is required');
      return;
    }
    const nextPassword = editPassword.trim();
    if (nextPassword || editConfirmPassword.trim()) {
      if (nextPassword.length < 6) {
        toast.error('Password must be at least 6 characters');
        return;
      }
      if (nextPassword !== editConfirmPassword.trim()) {
        toast.error('Passwords do not match');
        return;
      }
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/employees/${editAdmin.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          employeeCode: editCode.trim(),
          firstName: editFirstName.trim(),
          lastName: editLastName.trim(),
          email: editEmail.trim(),
          designation: editDesignation.trim(),
          ...(nextPassword ? { password: nextPassword } : {}),
        }),
      });
      if (res.ok) {
        toast.success(nextPassword ? 'Admin details and password updated' : 'Admin details updated');
        closeEdit();
        fetchAdmins();
      } else {
        const data = await res.json();
        toast.error(data.error || 'Failed to update');
      }
    } catch {
      toast.error('Failed to update admin');
    } finally {
      setSaving(false);
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return 'Never';
    return new Date(dateStr).toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-700 rounded-2xl p-6 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
              </svg>
            </div>
            <div>
              <h1 className="text-2xl font-bold">Administrators</h1>
              <p className="text-teal-100 text-sm mt-0.5">
                {admins.length} admin{admins.length !== 1 ? 's' : ''} with full system access
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLogoutAll(true)}
              className="inline-flex items-center gap-2 bg-rose-500/90 hover:bg-rose-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Sign out all users
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-2 bg-white/20 hover:bg-white/30 backdrop-blur-sm text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              Add New Admin
            </button>
          </div>
        </div>
      </div>

      {/* Info Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <svg className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
        <div>
          <p className="text-sm font-medium text-amber-800">Admin accounts have full system access</p>
          <p className="text-xs text-amber-600 mt-1">
            Admins bypass all permission checks and can access everything. Add new admins here — they will not appear on the Employees page.
          </p>
        </div>
      </div>

      {/* Admin Cards */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-teal-600"></div>
        </div>
      ) : admins.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <svg className="w-12 h-12 mx-auto mb-3 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
          </svg>
          <p className="text-lg font-medium">No administrators found</p>
          <p className="text-sm mt-1">Use Add New Admin on this page</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {admins.map((admin) => {
            const isSelf = admin.user?.id === (user as any)?.id;
            return (
              <div
                key={admin.id}
                className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden"
              >
                {/* Card Header */}
                <div className="bg-gradient-to-r from-red-500 to-rose-500 px-5 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-white/90 text-xs font-mono">{admin.employeeCode}</span>
                    {isSelf && (
                      <span className="bg-white/20 text-white text-[10px] px-2 py-0.5 rounded-full font-medium">
                        You
                      </span>
                    )}
                  </div>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    admin.user?.isActive 
                      ? 'bg-emerald-400/20 text-white' 
                      : 'bg-red-400/20 text-white'
                  }`}>
                    {admin.user?.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {/* Card Body */}
                <div className="p-5">
                  <div className="flex items-center gap-3 mb-4">
                    {admin.profileImage ? (
                      <img
                        src={admin.profileImage}
                        alt={`${admin.firstName} ${admin.lastName}`}
                        className="w-12 h-12 rounded-full object-cover border-2 border-slate-100"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-red-400 to-rose-500 flex items-center justify-center text-white font-bold text-lg">
                        {admin.firstName?.[0]}{admin.lastName?.[0]}
                      </div>
                    )}
                    <div>
                      <h3 className="font-semibold text-slate-800">
                        {admin.firstName} {admin.lastName}
                      </h3>
                      <p className="text-xs text-slate-500">{admin.designation || 'Administrator'}</p>
                    </div>
                  </div>

                  <div className="space-y-2 text-sm">
                    <div className="flex items-center gap-2 text-slate-600">
                      <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                      </svg>
                      <span className="truncate">{admin.email}</span>
                    </div>
                    {admin.phone && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                        </svg>
                        <span>{admin.phone}</span>
                      </div>
                    )}
                    {admin.department && (
                      <div className="flex items-center gap-2 text-slate-600">
                        <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                        <span>{admin.department.name}</span>
                      </div>
                    )}
                  </div>

                  {/* Footer Info */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
                    <span>Joined {formatDate(admin.joiningDate || admin.user?.createdAt)}</span>
                    <button
                      onClick={() => openEdit(admin)}
                      className="text-teal-600 hover:text-teal-700 font-medium flex items-center gap-1"
                    >
                      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Modal */}
      {showAdd && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={closeAdd}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="bg-gradient-to-r from-red-500 to-rose-500 rounded-t-2xl px-6 py-4">
              <h3 className="text-lg font-bold text-white">Add Admin</h3>
              <p className="text-white/80 text-sm">Stays on this page — not added as a regular employee</p>
            </div>
            <div className="p-6 space-y-4">
              <Input
                label="Employee Code / ID"
                value={addCode}
                onChange={e => setAddCode(e.target.value)}
                placeholder="Leave blank to auto-generate"
                hint="Optional. Blank = next BMD- number."
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="First Name"
                  value={addFirstName}
                  onChange={e => setAddFirstName(e.target.value)}
                  placeholder="First name"
                />
                <Input
                  label="Last Name"
                  value={addLastName}
                  onChange={e => setAddLastName(e.target.value)}
                  placeholder="Last name"
                />
              </div>
              <Input
                label="Email"
                type="email"
                value={addEmail}
                onChange={e => setAddEmail(e.target.value)}
                placeholder="admin@company.com"
              />
              <Input
                label="Designation"
                value={addDesignation}
                onChange={e => setAddDesignation(e.target.value)}
                placeholder="e.g. System Administrator"
              />
              <Input
                label="Password"
                type={showAddPassword ? 'text' : 'password'}
                value={addPassword}
                onChange={e => setAddPassword(e.target.value)}
                placeholder="Min 6 characters"
                autoComplete="new-password"
                rightIcon={
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={showAddPassword
                      ? 'M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21'
                      : 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z'} />
                  </svg>
                }
                onRightIconClick={() => setShowAddPassword(v => !v)}
              />
              <Input
                label="Confirm Password"
                type={showAddPassword ? 'text' : 'password'}
                value={addConfirmPassword}
                onChange={e => setAddConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                autoComplete="new-password"
              />
            </div>
            <div className="px-6 pb-6 flex items-center justify-end gap-3">
              <Button variant="secondary" onClick={closeAdd}>Cancel</Button>
              <Button onClick={handleAddAdmin} disabled={adding}>
                {adding ? 'Adding...' : 'Add Admin'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editAdmin && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={closeEdit}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="bg-gradient-to-r from-red-500 to-rose-500 rounded-t-2xl px-6 py-4">
              <h3 className="text-lg font-bold text-white">Edit Admin</h3>
              <p className="text-white/80 text-sm">{editAdmin.firstName} {editAdmin.lastName}</p>
            </div>
            <div className="p-6 space-y-4">
              <Input
                label="Employee Code / ID"
                value={editCode}
                onChange={e => setEditCode(e.target.value)}
                placeholder="e.g. ADM-001"
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="First Name"
                  value={editFirstName}
                  onChange={e => setEditFirstName(e.target.value)}
                  placeholder="First name"
                />
                <Input
                  label="Last Name"
                  value={editLastName}
                  onChange={e => setEditLastName(e.target.value)}
                  placeholder="Last name"
                />
              </div>
              <Input
                label="Email"
                type="email"
                value={editEmail}
                onChange={e => setEditEmail(e.target.value)}
                placeholder="admin@company.com"
              />
              <Input
                label="Designation"
                value={editDesignation}
                onChange={e => setEditDesignation(e.target.value)}
                placeholder="e.g. System Administrator"
              />
              <Input
                label="New Password"
                type={showPassword ? 'text' : 'password'}
                value={editPassword}
                onChange={e => setEditPassword(e.target.value)}
                placeholder="Leave blank to keep current password"
                hint="Min 6 characters. Current password is not required."
                autoComplete="new-password"
                rightIcon={
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={showPassword
                      ? 'M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21'
                      : 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z'} />
                  </svg>
                }
                onRightIconClick={() => setShowPassword(v => !v)}
              />
              <Input
                label="Confirm New Password"
                type={showPassword ? 'text' : 'password'}
                value={editConfirmPassword}
                onChange={e => setEditConfirmPassword(e.target.value)}
                placeholder="Repeat the new password"
                autoComplete="new-password"
              />
            </div>
            <div className="px-6 pb-6 flex items-center justify-end gap-3">
              <Button variant="secondary" onClick={closeEdit}>Cancel</Button>
              <Button onClick={handleSaveEdit} disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={showLogoutAll}
        onClose={() => setShowLogoutAll(false)}
        onConfirm={handleLogoutAll}
        title="Sign out all users?"
        message="Every employee and admin will be signed out on all devices. Attendance and payroll data is not deleted. You will stay signed in on this browser."
        confirmText="Sign out everyone"
        variant="danger"
        loading={loggingOutAll}
      />
    </div>
  );
}

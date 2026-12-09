import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus, Search, UserCheck, UserX, X } from 'lucide-react';
import { dataService } from '@/services/dataService';
import type { Profile, UserRole } from '@/types/domain';

export function EmployeesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<Profile | null>(null);
  const [newPass, setNewPass] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Sales');
  const [designation, setDesignation] = useState('Sales Executive');
  const [role, setRole] = useState<UserRole>('STAFF');
  const [tempPassword, setTempPassword] = useState('');

  const { data: employees = [], isLoading } = useQuery({
    queryKey: ['profiles'],
    queryFn: () => dataService.listProfiles(),
  });

  const filtered = employees.filter((e) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      e.full_name.toLowerCase().includes(q) ||
      e.employee_id.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q)
    );
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await dataService.createEmployee({
        full_name: fullName,
        email,
        password: tempPassword,
        phone,
        department,
        designation,
        role,
      });
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      setAddOpen(false);
      setFullName('');
      setEmail('');
      setPhone('');
      setTempPassword('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create employee');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (emp: Profile) => {
    await dataService.setEmployeeStatus(emp.id, !emp.is_active);
    await queryClient.invalidateQueries({ queryKey: ['profiles'] });
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPass.length < 8) return;
    await dataService.resetEmployeePassword(resetTarget.id, newPass);
    setResetTarget(null);
    setNewPass('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#040A2B]">Employee Management</h1>
          <p className="text-xs text-slate-500">Create accounts, manage roles, reset passwords, and control access</p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl tv-btn-emerald text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Employee</span>
        </button>
      </div>

      <div className="tv-card p-3">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID (TV001), or email..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:border-[#0047B3]"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="tv-card p-8 text-center text-sm text-slate-500">Loading employees...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((emp) => (
            <div key={emp.id} className="tv-card p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-[#040A2B] text-white text-xs font-mono font-semibold">
                      {emp.employee_id}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      emp.role === 'ADMIN' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
                    }`}>
                      {emp.role}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      emp.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {emp.is_active ? 'Active' : 'Disabled'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#040A2B] mt-2">{emp.full_name}</h3>
                  <div className="text-xs text-slate-600">{emp.designation} · {emp.department}</div>
                  <div className="text-xs text-slate-500 mt-1">{emp.email} {emp.phone ? `· ${emp.phone}` : ''}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResetTarget(emp)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Reset Password</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleStatus(emp)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    emp.is_active ? 'bg-rose-50 text-rose-700 hover:bg-rose-100' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  }`}
                >
                  {emp.is_active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                  <span>{emp.is_active ? 'Disable' : 'Reactivate'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Employee Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="tv-card w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#040A2B]">Add New Employee</h2>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-3">
              {formError && <div className="p-2.5 rounded-lg bg-rose-50 text-rose-800 text-xs">{formError}</div>}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
                  <input type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="employee@techvue.in" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Role *</label>
                  <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white">
                    <option value="STAFF">STAFF</option>
                    <option value="ADMIN">ADMIN</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <input type="text" value={department} onChange={(e) => setDepartment(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
                  <input type="text" value={designation} onChange={(e) => setDesignation(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Temporary Password (min 8 chars) *</label>
                  <input type="password" required minLength={8} autoComplete="new-password" value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 text-xs text-slate-600 rounded-xl hover:bg-slate-100">Cancel</button>
                <button type="submit" disabled={saving} className="px-4 py-2 text-xs font-semibold rounded-xl tv-btn-emerald cursor-pointer">
                  {saving ? 'Creating...' : 'Create Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="tv-card w-full max-w-sm p-5 space-y-4">
            <h2 className="text-base font-bold text-[#040A2B]">Reset Password: {resetTarget.full_name}</h2>
            <form onSubmit={handleResetPassword} className="space-y-3">
              <input
                type="password"
                required
                minLength={8}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="New temporary password (min 8 chars)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetTarget(null)} className="px-3 py-1.5 text-xs text-slate-600 rounded-lg hover:bg-slate-100">Cancel</button>
                <button type="submit" className="px-4 py-1.5 text-xs font-semibold rounded-lg tv-btn-primary cursor-pointer">Reset Password</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

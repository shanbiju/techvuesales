import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Phone, Plus, Search, X } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { dataService } from '@/services/dataService';
import { CreateTaskModal } from '@/components/CreateTaskModal';

export function CustomersPage() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [followUpCustomer, setFollowUpCustomer] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const { data: customers = [] } = useQuery({
    queryKey: ['customers'],
    queryFn: () => dataService.listCustomers(),
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ['assignments', profile?.id],
    queryFn: () => (profile ? dataService.listAssignments(profile) : Promise.resolve([])),
    enabled: Boolean(profile),
  });

  const filtered = customers.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.customer_code.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      (c.company_name?.toLowerCase().includes(q) ?? false)
    );
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    await dataService.createCustomer({
      name,
      company_name: companyName || null,
      contact_person: contactPerson || null,
      phone,
      email: email || null,
      address: address || null,
      notes: notes || null,
      created_by: profile.id,
    });
    await queryClient.invalidateQueries({ queryKey: ['customers'] });
    setAddOpen(false);
    setName('');
    setCompanyName('');
    setContactPerson('');
    setPhone('');
    setEmail('');
    setAddress('');
    setNotes('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#040A2B]">Customer Directory</h1>
          <p className="text-xs text-slate-500">Sales customer contacts and follow-up history</p>
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl tv-btn-emerald text-xs sm:text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Customer</span>
        </button>
      </div>

      <div className="tv-card p-3">
        <div className="relative max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer name, code, phone..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((cust) => {
          const relatedCount = assignments.filter((a) => a.task?.customer_id === cust.id).length;
          return (
            <div key={cust.id} className="tv-card p-4 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-slate-500">{cust.customer_code}</span>
                  <h3 className="text-base font-bold text-[#040A2B] flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#0047B3]" />
                    <span>{cust.name}</span>
                  </h3>
                  {cust.contact_person && (
                    <div className="text-xs text-slate-600">Contact: {cust.contact_person}</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setFollowUpCustomer(cust.name)}
                  className="px-3 py-1.5 rounded-lg tv-btn-cobalt text-xs font-semibold cursor-pointer shrink-0"
                >
                  + Follow-up
                </button>
              </div>
              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {cust.phone}</span>
                {cust.email && <span>{cust.email}</span>}
              </div>
              {cust.address && <div className="text-xs text-slate-500">{cust.address}</div>}
              <div className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                Related tasks: <strong className="text-[#040A2B]">{relatedCount}</strong>
              </div>
            </div>
          );
        })}
      </div>

      {addOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="tv-card w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#040A2B]">Add Customer</h2>
              <button type="button" onClick={() => setAddOpen(false)} className="p-1 rounded-lg hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="p-5 space-y-3">
              <input type="text" required placeholder="Customer Name *" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              <input type="text" placeholder="Company Name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              <input type="text" placeholder="Contact Person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              <input type="text" required placeholder="Phone Number *" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              <input type="text" placeholder="Address / Location" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              <textarea rows={2} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 text-xs text-slate-600 rounded-xl hover:bg-slate-100">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold rounded-xl tv-btn-emerald cursor-pointer">Save Customer</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {followUpCustomer && (
        <CreateTaskModal
          initialCustomerName={followUpCustomer}
          initialTitle={`Follow up with ${followUpCustomer}`}
          onClose={() => setFollowUpCustomer(null)}
        />
      )}
    </div>
  );
}

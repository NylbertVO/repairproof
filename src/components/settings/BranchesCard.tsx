import { Building2, Check, GitBranch, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Modal } from '../ui/Modal';
import { useAppState } from '../../context/AppContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { createBranchWorkspace } from '../../services/phase10Service';

const INPUT_CLS =
  'w-full px-3.5 py-2.5 bg-[#0B1B11] border border-[#E5F1F9]/[0.16] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/42 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

export function BranchesCard() {
  const { business } = useAppState();
  const {
    activeBusiness,
    memberships,
    user,
    switchBusiness,
    registerLocalBranch,
    refreshWorkspace,
  } = useAuth();
  const { showToast } = useToast();

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    name: `${business.name}`,
    branchLabel: '',
    phone: business.phone,
    email: business.email,
    address: '',
    city: business.city,
    state: business.state,
    pincode: '',
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.branchLabel.trim()) {
      setErrorMsg('Branch name and branch label (e.g. Indiranagar) are required.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      const parentId = activeBusiness?.parent_business_id ?? activeBusiness?.id ?? business.id;
      const res = await createBranchWorkspace({
        parentBusinessId: parentId,
        ownerUserId: user?.id ?? '',
        name: form.name,
        branchLabel: form.branchLabel,
        phone: form.phone,
        email: form.email,
        address: form.address,
        city: form.city,
        state: form.state,
        pincode: form.pincode,
      });

      if (res.error && !res.business) {
        setErrorMsg(res.error);
        return;
      }

      if (res.business) {
        if (user && activeBusiness) {
          await refreshWorkspace();
        }
        registerLocalBranch(res.business);
        showToast({
          variant: 'success',
          title: 'Branch added',
          description: `${res.business.name} (${res.business.branch_label ?? 'Branch'}) is ready in the top header switcher.`,
        });
        setOpen(false);
        setForm((p) => ({ ...p, branchLabel: '', address: '', pincode: '' }));
      }
      if (res.error) setErrorMsg(res.error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F8FCFF] flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#9AC44B]" />
            <span>Branches &amp; Multi-Location</span>
          </h3>
          <p className="text-xs text-[#E5F1F9]/65 mt-1">
            Add another repair counter under your account. Switch instantly from the top dashboard header when you own 2+ branches.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] text-xs font-bold shadow-[0_0_18px_rgba(154,196,75,0.25)] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          Add New Branch
        </button>
      </div>

      {errorMsg && !open && (
        <div role="alert" className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs text-amber-200">
          {errorMsg}
        </div>
      )}

      {memberships.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {memberships.map((m) => {
            const isActive = activeBusiness?.id === m.businessId;
            return (
              <div
                key={m.businessId}
                className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 ${
                  isActive
                    ? 'border-[#9AC44B]/50 bg-[#9AC44B]/10'
                    : 'border-[#E5F1F9]/[0.12] bg-[#0B1B11]/70'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Building2 className="w-4 h-4 text-[#5FA1CF] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#F8FCFF] truncate">
                      {m.business.name}
                    </p>
                    <p className="text-[11px] text-[#E5F1F9]/58 truncate">
                      {m.business.branch_label || m.business.city || 'Primary Branch'}
                    </p>
                  </div>
                </div>
                {isActive ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#9AC44B]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#9AC44B] shrink-0">
                    <Check className="w-3 h-3" /> Active
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchBusiness(m.businessId)}
                    className="px-2.5 py-1 rounded-lg border border-[#5FA1CF]/40 bg-[#5FA1CF]/15 text-[11px] font-semibold text-[#E5F1F9] hover:bg-[#5FA1CF]/25 cursor-pointer shrink-0"
                  >
                    Switch
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-xs text-[#E5F1F9]/60">
          Currently viewing <strong className="text-[#F8FCFF]">{business.name}</strong> (primary location).
        </p>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add New Branch"
        description="Creates a child business workspace linked to your primary shop."
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-amber-500/12 border border-amber-400/35 text-xs text-amber-200 leading-relaxed">
              {errorMsg}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="br-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Branch Business Name *
              </label>
              <input
                id="br-name"
                required
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label htmlFor="br-label" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Branch Label *
              </label>
              <input
                id="br-label"
                required
                value={form.branchLabel}
                onChange={(e) => setForm((p) => ({ ...p, branchLabel: e.target.value }))}
                placeholder="e.g., Indiranagar Branch"
                className={INPUT_CLS}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="br-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Phone
              </label>
              <input
                id="br-phone"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="br-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
                Email
              </label>
              <input
                id="br-email"
                type="email"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className={INPUT_CLS}
              />
            </div>
          </div>
          <div>
            <label htmlFor="br-addr" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1">
              Address
            </label>
            <input
              id="br-addr"
              value={form.address}
              onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
              placeholder="Shop # / Street"
              className={INPUT_CLS}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input
              aria-label="Branch city"
              placeholder="City"
              value={form.city}
              onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
              className={INPUT_CLS}
            />
            <input
              aria-label="Branch state"
              placeholder="State"
              value={form.state}
              onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
              className={INPUT_CLS}
            />
            <input
              aria-label="Branch pincode"
              placeholder="Pincode"
              value={form.pincode}
              onChange={(e) => setForm((p) => ({ ...p, pincode: e.target.value }))}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-4 py-2 text-xs text-[#E5F1F9]/80 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-[#9AC44B] text-[#0E2115] text-xs font-bold cursor-pointer disabled:opacity-55"
            >
              {saving ? 'Creating…' : 'Create Branch'}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

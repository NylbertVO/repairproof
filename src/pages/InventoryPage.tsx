import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  Edit3,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AccountStatusBanner } from '../components/billing/AccountStatusBanner';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { fetchBusinessSubscriptionInfo } from '../services/phase11Service';
import {
  deleteSparePart,
  listSpareParts,
  restockSparePart,
  saveSparePart,
} from '../services/phase9Service';
import type { BusinessSubscriptionInfo, SparePart, SparePartCategory } from '../types';
import { isRestrictedAccountStatus } from '../utils/phase11Helpers';
import {
  countLowStockParts,
  filterSpareParts,
  isLowStock,
  isOutOfStock,
  parseCompatibleBrands,
  SPARE_PART_CATEGORIES,
} from '../utils/phase9Helpers';
import { formatINR } from '../utils/repairLogic';

const CARD_CLS = 'bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl';
const BTN_LIME_CLS =
  'bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold shadow-[0_0_20px_rgba(154,196,75,0.3)] transition-all cursor-pointer';

interface PartFormState {
  id?: string;
  name: string;
  sku: string;
  category: SparePartCategory;
  compatibleBrandsText: string;
  stockQty: string;
  lowStockThreshold: string;
  unitCost: string;
  sellingPrice: string;
}

const EMPTY_FORM: PartFormState = {
  name: '',
  sku: '',
  category: 'Screen',
  compatibleBrandsText: '',
  stockQty: '5',
  lowStockThreshold: '3',
  unitCost: '0',
  sellingPrice: '0',
};

export function InventoryPage() {
  const { activeBusiness } = useAuth();
  const { currentRole } = useAppState();
  const { showToast } = useToast();
  const isOwner = currentRole === 'owner';

  const [parts, setParts] = useState<SparePart[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFallback, setIsFallback] = useState(false);
  const [subInfo, setSubInfo] = useState<BusinessSubscriptionInfo | null>(null);
  const isRestricted = Boolean(subInfo && isRestrictedAccountStatus(subInfo.accountStatus));

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SparePartCategory | 'All'>('All');
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<PartFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [restockTarget, setRestockTarget] = useState<SparePart | null>(null);
  const [restockQty, setRestockQty] = useState('5');
  const [restocking, setRestocking] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await listSpareParts(activeBusiness?.id ?? null);
        if (!active) return;
        setParts(res.parts);
        setIsFallback(res.isFallback);
      } catch (err) {
        if (!active) return;
        showToast({
          variant: 'error',
          title: 'Could not load inventory',
          description: err instanceof Error ? err.message : 'Please try again.',
        });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    fetchBusinessSubscriptionInfo(activeBusiness?.id ?? null)
      .then((res) => {
        if (active) setSubInfo(res.info);
      })
      .catch(() => {
        // non-blocking
      });
    return () => {
      active = false;
    };
  }, [activeBusiness?.id, showToast]);

  const lowStockCount = useMemo(() => countLowStockParts(parts), [parts]);
  const totalUnits = useMemo(() => parts.reduce((sum, p) => sum + p.stockQty, 0), [parts]);
  const inventoryValue = useMemo(
    () => parts.reduce((sum, p) => sum + p.stockQty * p.unitCost, 0),
    [parts]
  );

  const filteredParts = useMemo(
    () =>
      filterSpareParts(parts, {
        query: searchQuery,
        category: selectedCategory,
        lowStockOnly,
      }),
    [parts, searchQuery, selectedCategory, lowStockOnly]
  );

  const openCreateModal = () => {
    if (isRestricted) return;
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditModal = (part: SparePart) => {
    if (isRestricted) return;
    setForm({
      id: part.id,
      name: part.name,
      sku: part.sku ?? '',
      category: part.category,
      compatibleBrandsText: part.compatibleBrands.join(', '),
      stockQty: String(part.stockQty),
      lowStockThreshold: String(part.lowStockThreshold),
      unitCost: String(part.unitCost),
      sellingPrice: String(part.sellingPrice),
    });
    setFormOpen(true);
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || isRestricted) return;
    setSaving(true);
    try {
      const res = await saveSparePart(
        {
          id: form.id,
          businessId: activeBusiness?.id ?? null,
          name: form.name,
          sku: form.sku,
          category: form.category,
          compatibleBrands: parseCompatibleBrands(form.compatibleBrandsText),
          stockQty: Number.parseInt(form.stockQty, 10),
          lowStockThreshold: Number.parseInt(form.lowStockThreshold, 10),
          unitCost: Number.parseFloat(form.unitCost) || 0,
          sellingPrice: Number.parseFloat(form.sellingPrice) || 0,
        },
        isFallback
      );
      setIsFallback(res.isFallback);
      setParts((prev) =>
        form.id
          ? prev.map((p) => (p.id === res.part.id ? res.part : p))
          : [res.part, ...prev]
      );
      setFormOpen(false);
      showToast({
        variant: 'success',
        title: form.id ? 'Spare part updated' : 'Spare part added',
        description: `${res.part.name} (${res.part.stockQty} in stock).`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not save part',
        description: err instanceof Error ? err.message : 'Check your input and retry.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || isRestricted || !restockTarget) return;
    const qty = Number.parseInt(restockQty, 10);
    setRestocking(true);
    try {
      const res = await restockSparePart(restockTarget, qty, isFallback);
      setParts((prev) => prev.map((p) => (p.id === res.part.id ? res.part : p)));
      setRestockTarget(null);
      setRestockQty('5');
      showToast({
        variant: 'success',
        title: 'Stock updated',
        description: `Added +${qty} to ${res.part.name}. New stock: ${res.part.stockQty}.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Restock failed',
        description: err instanceof Error ? err.message : 'Enter a valid quantity.',
      });
    } finally {
      setRestocking(false);
    }
  };

  const handleDelete = async (part: SparePart) => {
    if (!isOwner || isRestricted) return;
    try {
      await deleteSparePart(activeBusiness?.id ?? null, part.id, isFallback);
      setParts((prev) => prev.filter((p) => p.id !== part.id));
      showToast({
        variant: 'success',
        title: 'Part removed',
        description: `${part.name} deleted from inventory.`,
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not delete part',
        description: err instanceof Error ? err.message : 'Try again.',
      });
    }
  };

  return (
    <DashboardLayout>
    <div className="space-y-6">
      {subInfo && isRestricted && (
        <AccountStatusBanner
          variant="banner"
          status={subInfo.accountStatus}
          businessName={activeBusiness?.name}
        />
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#E5F1F9]">
              Spare Parts Inventory
            </h2>
            {lowStockCount > 0 && (
              <button
                type="button"
                onClick={() => setLowStockOnly((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/15 px-3 py-1 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/25 cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Low Stock Alert · {lowStockCount}
              </button>
            )}
          </div>
          <p className="mt-1 text-sm text-[#E5F1F9]/68">
            Track smartphone &amp; laptop components, stock thresholds, and pricing.
            {!isOwner && ' Read-only view for technicians.'}
            {isRestricted && ' Editing is disabled while shop is paused.'}
          </p>
        </div>

        {isOwner && (
          <button
            type="button"
            disabled={isRestricted}
            onClick={openCreateModal}
            className={`${BTN_LIME_CLS} inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm disabled:opacity-45 disabled:cursor-not-allowed`}
          >
            <Plus className="h-4 w-4" />
            Add Spare Part
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className={`${CARD_CLS} p-4`}>
          <div className="flex items-center justify-between text-xs uppercase tracking-[0.12em] text-[#E5F1F9]/60">
            <span>Catalog SKUs</span>
            <Package className="h-4 w-4 text-[#5FA1CF]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#E5F1F9]">{parts.length}</p>
          <p className="mt-0.5 text-xs text-[#E5F1F9]/55">{totalUnits} total units on shelf</p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs uppercase tracking-[0.12em] text-[#E5F1F9]/60">
            <span>Low Stock Alerts</span>
            <AlertTriangle
              className={`h-4 w-4 ${lowStockCount > 0 ? 'text-amber-300' : 'text-[#9AC44B]'}`}
            />
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold ${
              lowStockCount > 0 ? 'text-amber-200' : 'text-[#9AC44B]'
            }`}
          >
            {lowStockCount}
          </p>
          <p className="mt-0.5 text-xs text-[#E5F1F9]/55">At or below reorder threshold</p>
        </div>

        <div className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs uppercase tracking-[0.12em] text-[#E5F1F9]/60">
            <span>Stock Valuation (Cost)</span>
            <Boxes className="h-4 w-4 text-[#9AC44B]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#E5F1F9]">
            {formatINR(inventoryValue)}
          </p>
          <p className="mt-0.5 text-xs text-[#E5F1F9]/55">
            {isOwner ? 'Unit cost × stock on hand' : 'Protected inventory estimate'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="surface-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#E5F1F9]/45" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search part name, SKU, or compatible brand…"
              aria-label="Search spare parts"
              className="input-pine h-10 w-full rounded-xl pl-9 pr-3 text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => setLowStockOnly((v) => !v)}
            className={`inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition ${
              lowStockOnly
                ? 'border-amber-400/60 bg-amber-400/20 text-amber-100'
                : 'border-[#E5F1F9]/15 bg-[#0B1B11]/60 text-[#E5F1F9]/75 hover:border-[#E5F1F9]/30'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {lowStockOnly ? 'Showing Low Stock Only' : 'Filter Low Stock'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['All', ...SPARE_PART_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  active
                    ? 'border-[#9AC44B]/60 bg-[#9AC44B]/20 text-[#9AC44B]'
                    : 'border-[#E5F1F9]/12 bg-[#0B1B11]/50 text-[#E5F1F9]/70 hover:border-[#E5F1F9]/25 hover:text-[#E5F1F9]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Parts List */}
      <div className="surface-card overflow-hidden rounded-2xl">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#E5F1F9]/60">Loading spare parts…</div>
        ) : filteredParts.length === 0 ? (
          <div className="p-10 text-center">
            <Package className="mx-auto h-9 w-9 text-[#E5F1F9]/30" />
            <p className="mt-3 text-sm font-medium text-[#E5F1F9]">No matching spare parts</p>
            <p className="mt-1 text-xs text-[#E5F1F9]/55">
              Try clearing filters or add a new phone/laptop component.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5F1F9]/10 text-[11px] uppercase tracking-[0.12em] text-[#E5F1F9]/55">
                  <th className="px-4 py-3 font-medium">Part / SKU</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Compatible Brands</th>
                  <th className="px-4 py-3 font-medium text-right">Stock</th>
                  <th className="px-4 py-3 font-medium text-right">Selling Price</th>
                  {isOwner && <th className="px-4 py-3 font-medium text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5F1F9]/10">
                {filteredParts.map((part) => {
                  const low = isLowStock(part);
                  const empty = isOutOfStock(part);
                  return (
                    <tr key={part.id} className="transition hover:bg-[#E5F1F9]/[0.03]">
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-[#E5F1F9]">{part.name}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#E5F1F9]/55">
                          <span className="font-mono">{part.sku || 'No SKU'}</span>
                          {isOwner && <span>· Cost {formatINR(part.unitCost)}</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-md border border-[#5FA1CF]/30 bg-[#5FA1CF]/10 px-2 py-0.5 text-xs font-medium text-[#5FA1CF]">
                          {part.category}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {part.compatibleBrands.length > 0 ? (
                            part.compatibleBrands.slice(0, 4).map((b) => (
                              <span
                                key={b}
                                className="rounded border border-[#E5F1F9]/12 bg-[#0B1B11]/60 px-1.5 py-0.5 text-[11px] text-[#E5F1F9]/75"
                              >
                                {b}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-[#E5F1F9]/45">Universal</span>
                          )}
                          {part.compatibleBrands.length > 4 && (
                            <span className="text-[11px] text-[#E5F1F9]/55">
                              +{part.compatibleBrands.length - 4}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex flex-col items-end gap-1">
                          <span
                            className={`font-mono text-sm font-semibold ${
                              empty
                                ? 'text-rose-300'
                                : low
                                  ? 'text-amber-200'
                                  : 'text-[#9AC44B]'
                            }`}
                          >
                            {part.stockQty} pcs
                          </span>
                          {low && (
                            <span
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                empty
                                  ? 'bg-rose-500/20 text-rose-200'
                                  : 'bg-amber-400/20 text-amber-200'
                              }`}
                            >
                              {empty ? 'Out of Stock' : 'Low Stock'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-medium text-[#E5F1F9]">
                        {formatINR(part.sellingPrice)}
                      </td>
                      {isOwner && (
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={isRestricted}
                              onClick={() => {
                                setRestockTarget(part);
                                setRestockQty('5');
                              }}
                              className="rounded-lg border border-[#9AC44B]/40 bg-[#9AC44B]/12 px-2.5 py-1 text-xs font-semibold text-[#9AC44B] transition hover:bg-[#9AC44B]/22 disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              + Restock
                            </button>
                            <button
                              type="button"
                              disabled={isRestricted}
                              onClick={() => openEditModal(part)}
                              aria-label={`Edit ${part.name}`}
                              className="rounded-lg border border-[#E5F1F9]/15 p-1.5 text-[#E5F1F9]/70 transition hover:border-[#E5F1F9]/35 hover:text-[#E5F1F9] disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isRestricted}
                              onClick={() => void handleDelete(part)}
                              aria-label={`Delete ${part.name}`}
                              className="rounded-lg border border-rose-400/20 p-1.5 text-rose-300/75 transition hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {formOpen && isOwner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061009]/80 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? 'Edit spare part' : 'Add spare part'}
        >
          <div className="surface-card-strong w-full max-w-lg rounded-2xl p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#E5F1F9]">
                {form.id ? 'Edit Spare Part' : 'Add Spare Part'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-lg p-1 text-[#E5F1F9]/60 hover:bg-[#E5F1F9]/10 hover:text-[#E5F1F9]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSavePart(e)} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                  Part Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g., iPhone 15 OLED Display"
                  className="input-pine h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                    SKU Code
                  </label>
                  <input
                    value={form.sku}
                    onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value }))}
                    placeholder="SCR-IP15-OLED"
                    className="input-pine h-10 w-full rounded-xl px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                    Category *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, category: e.target.value as SparePartCategory }))
                    }
                    className="input-pine h-10 w-full rounded-xl px-3 text-sm"
                  >
                    {SPARE_PART_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                  Compatible Brands (comma-separated)
                </label>
                <input
                  value={form.compatibleBrandsText}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, compatibleBrandsText: e.target.value }))
                  }
                  placeholder="Apple, Samsung, Dell, HP"
                  className="input-pine h-10 w-full rounded-xl px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                    Stock Qty *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.stockQty}
                    onChange={(e) => setForm((f) => ({ ...f, stockQty: e.target.value }))}
                    className="input-pine h-10 w-full rounded-xl px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                    Low Alert *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={form.lowStockThreshold}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, lowStockThreshold: e.target.value }))
                    }
                    className="input-pine h-10 w-full rounded-xl px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                    Unit Cost (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.unitCost}
                    onChange={(e) => setForm((f) => ({ ...f, unitCost: e.target.value }))}
                    className="input-pine h-10 w-full rounded-xl px-3 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                    Sell Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={form.sellingPrice}
                    onChange={(e) => setForm((f) => ({ ...f, sellingPrice: e.target.value }))}
                    className="input-pine h-10 w-full rounded-xl px-3 font-mono text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="btn-pine h-10 rounded-xl px-4 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-lime h-10 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
                >
                  {saving ? 'Saving…' : form.id ? 'Save Changes' : 'Add Part'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {restockTarget && isOwner && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#061009]/80 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Restock spare part"
        >
          <div className="surface-card-strong w-full max-w-sm rounded-2xl p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-[#E5F1F9]">Restock Part</h3>
            <p className="mt-1 text-sm text-[#E5F1F9]/70">
              {restockTarget.name} · Current stock:{' '}
              <span className="font-mono font-semibold text-[#9AC44B]">
                {restockTarget.stockQty}
              </span>
            </p>
            <form onSubmit={(e) => void handleRestock(e)} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#E5F1F9]/75">
                  Quantity to Add
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={restockQty}
                  onChange={(e) => setRestockQty(e.target.value)}
                  className="input-pine h-10 w-full rounded-xl px-3 font-mono text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRestockTarget(null)}
                  className="btn-pine h-10 rounded-xl px-4 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={restocking}
                  className="btn-lime h-10 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
                >
                  {restocking ? 'Updating…' : 'Add Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
    </DashboardLayout>
  );
}

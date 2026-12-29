import { Check, CheckCircle2, Laptop, Search, Smartphone, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useToast } from '../../contexts/ToastContext';
import {
  fetchBusinessBrandIds,
  listBrands,
  saveBusinessBrands,
} from '../../services/phase8Service';
import type { Brand } from '../../types';
import { filterBrands } from '../../utils/phase8Helpers';

interface BrandSelectionCardProps {
  businessId: string | null;
}

export function BrandSelectionCard({ businessId }: BrandSelectionCardProps) {
  const { showToast } = useToast();
  const [brands, setBrands] = useState<Brand[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [categoryTab, setCategoryTab] = useState<'all' | 'smartphone' | 'laptop'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [isFallback, setIsFallback] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg('');
    Promise.all([listBrands(), fetchBusinessBrandIds(businessId)])
      .then(([catalogRes, selectedRes]) => {
        if (cancelled) return;
        setBrands(catalogRes.brands);
        setSelectedIds(new Set(selectedRes.brandIds));
        setIsFallback(catalogRes.isFallback || selectedRes.isFallback);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load supported brands.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [businessId]);

  const visibleBrands = useMemo(
    () => filterBrands(brands, categoryTab, search),
    [brands, categoryTab, search]
  );

  const toggleBrand = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setSavedBanner(false);
  };

  const selectAllCategory = (target: 'smartphone' | 'laptop') => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const b of brands) {
        if (b.category === target || b.category === 'both') next.add(b.id);
      }
      return next;
    });
    setSavedBanner(false);
  };

  const handleClear = () => {
    setSelectedIds(new Set());
    setSavedBanner(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      const result = await saveBusinessBrands(
        businessId,
        Array.from(selectedIds),
        isFallback
      );
      setIsFallback(result.isFallback);
      setSavedBanner(true);
      showToast({
        variant: 'success',
        title: `Saved ${selectedIds.size} supported brands`,
        description: result.isFallback
          ? 'Saved locally until migration 006 is applied in Supabase.'
          : 'Nearby Finder and booking forms updated immediately.',
      });
      setTimeout(() => setSavedBanner(false), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save supported brands.');
    } finally {
      setSaving(false);
    }
  };

  const phoneCount = brands.filter(
    (b) => (b.category === 'smartphone' || b.category === 'both') && selectedIds.has(b.id)
  ).length;
  const laptopCount = brands.filter(
    (b) => (b.category === 'laptop' || b.category === 'both') && selectedIds.has(b.id)
  ).length;

  return (
    <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-[#F8FCFF] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#9AC44B]" />
            Brands We Repair
          </h3>
          <p className="text-xs text-[#E5F1F9]/68 mt-0.5">
            Customers on the Nearby Shop Finder and Drop-off Booking form only see the brands you
            enable here.
          </p>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono">
          <span className="px-2.5 py-1 rounded-full bg-[#5FA1CF]/15 border border-[#5FA1CF]/35 text-[#E5F1F9]">
            {phoneCount} phones
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#9AC44B]/15 border border-[#9AC44B]/35 text-[#9AC44B]">
            {laptopCount} laptops
          </span>
        </div>
      </div>

      {isFallback && (
        <div className="p-3 rounded-xl bg-[#5FA1CF]/12 border border-[#5FA1CF]/30 text-xs text-[#E5F1F9]/88">
          Preview mode: run migration <span className="font-mono">006_phase8_nearby_shops_brands_bookings.sql</span>{' '}
          in Supabase SQL Editor to sync selections directly to PostgreSQL.
        </div>
      )}

      {errorMsg && (
        <div
          className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-300"
          role="alert"
        >
          {errorMsg}
        </div>
      )}

      {/* Tabs + Instant Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[#0B1B11]/90 border border-[#E5F1F9]/[0.12] self-start">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'smartphone', label: 'Smartphones' },
              { id: 'laptop', label: 'Laptops' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                categoryTab === tab.id
                  ? 'bg-[#9AC44B] text-[#0B1B11] font-semibold'
                  : 'text-[#E5F1F9]/72 hover:text-[#F8FCFF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#E5F1F9]/48 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brand (e.g. Apple, Dell)…"
            aria-label="Filter brands"
            className="w-full pl-9 pr-3 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-xs text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none"
          />
        </div>
      </div>

      {/* Bulk quick actions */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => selectAllCategory('smartphone')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#193924]/75 hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#E5F1F9] cursor-pointer transition-colors"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#5FA1CF]" />
          Select All Smartphones
        </button>
        <button
          type="button"
          onClick={() => selectAllCategory('laptop')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#193924]/75 hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#E5F1F9] cursor-pointer transition-colors"
        >
          <Laptop className="w-3.5 h-3.5 text-[#9AC44B]" />
          Select All Laptops
        </button>
        {selectedIds.size > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="px-3 py-1.5 rounded-xl text-xs font-medium text-[#E5F1F9]/60 hover:text-rose-300 cursor-pointer transition-colors"
          >
            Clear All
          </button>
        )}
      </div>

      {/* Toggleable brand chip grid */}
      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-[#E5F1F9]/65">
          <div className="w-5 h-5 rounded-full border-2 border-[#5FA1CF]/30 border-t-[#9AC44B] animate-spin" />
          Loading brand catalog…
        </div>
      ) : visibleBrands.length === 0 ? (
        <p className="text-xs text-[#E5F1F9]/60 py-6 text-center">
          No brands match &ldquo;{search}&rdquo;.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {visibleBrands.map((brand) => {
            const isSelected = selectedIds.has(brand.id);
            return (
              <button
                key={brand.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleBrand(brand.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#9AC44B] text-[#0B1B11] border-[#9AC44B] font-semibold shadow-[0_0_18px_rgba(154,196,75,0.32)]'
                    : 'bg-[#193924]/55 text-[#E5F1F9]/85 border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/55 hover:bg-[#193924]/85'
                }`}
              >
                {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{brand.name}</span>
                {brand.category === 'both' && (
                  <span
                    className={`text-[10px] ${
                      isSelected ? 'text-[#0B1B11]/65' : 'text-[#E5F1F9]/45'
                    }`}
                  >
                    · Both
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Save footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E5F1F9]/[0.12]">
        <div className="flex items-center gap-2 text-xs text-[#E5F1F9]/68">
          <span>
            <strong className="text-[#F8FCFF] font-mono tabular-nums">{selectedIds.size}</strong>{' '}
            brands selected
          </span>
          {savedBanner && (
            <span className="inline-flex items-center gap-1 text-[#9AC44B] font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Saved
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving || loading}
          className="px-5 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-60 text-[#0B1B11] text-xs font-bold rounded-xl shadow-[0_0_22px_rgba(154,196,75,0.3)] cursor-pointer transition-all"
        >
          {saving ? 'Saving…' : 'Save Supported Brands'}
        </button>
      </div>
    </section>
  );
}

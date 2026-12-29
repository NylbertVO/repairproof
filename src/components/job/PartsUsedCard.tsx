import { useEffect, useState } from 'react';
import { AlertTriangle, Package, Plus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  listJobPartsUsed,
  listSpareParts,
  useSparePartOnJob,
} from '../../services/phase9Service';
import type { JobPartUsed, SparePart } from '../../types';
import { isLowStock } from '../../utils/phase9Helpers';
import { formatINR } from '../../utils/repairLogic';

interface PartsUsedCardProps {
  jobId: string;
}

export function PartsUsedCard({ jobId }: PartsUsedCardProps) {
  const { activeBusiness } = useAuth();
  const { showToast } = useToast();

  const [inventory, setInventory] = useState<SparePart[]>([]);
  const [usedParts, setUsedParts] = useState<JobPartUsed[]>([]);
  const [isFallback, setIsFallback] = useState(false);
  const [loading, setLoading] = useState(true);

  const [selectedPartId, setSelectedPartId] = useState('');
  const [qty, setQty] = useState('1');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [invRes, usedRes] = await Promise.all([
          listSpareParts(activeBusiness?.id ?? null),
          listJobPartsUsed(activeBusiness?.id ?? null, jobId),
        ]);
        if (!active) return;
        setInventory(invRes.parts);
        setUsedParts(usedRes.items);
        setIsFallback(invRes.isFallback || usedRes.isFallback);
        const firstInStock = invRes.parts.find((p) => p.stockQty > 0);
        setSelectedPartId((prev) => prev || firstInStock?.id || '');
      } catch (err) {
        if (!active) return;
        showToast({
          variant: 'error',
          title: 'Could not load parts used',
          description: err instanceof Error ? err.message : 'Try refreshing the page.',
        });
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [activeBusiness?.id, jobId, showToast]);

  const handleAttach = async (e: React.FormEvent) => {
    e.preventDefault();
    const part = inventory.find((p) => p.id === selectedPartId);
    const parsedQty = Number.parseInt(qty, 10);
    if (!part) {
      showToast({ variant: 'error', title: 'Select a spare part first.' });
      return;
    }
    if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
      showToast({ variant: 'error', title: 'Enter a valid quantity (1 or more).' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await useSparePartOnJob({
        businessId: activeBusiness?.id ?? null,
        repairJobId: jobId,
        part,
        qty: parsedQty,
        isFallbackMode: isFallback,
      });

      setUsedParts((prev) => [res.usage, ...prev]);
      setInventory((prev) =>
        prev.map((p) => (p.id === part.id ? { ...p, stockQty: res.remainingStock } : p))
      );
      setQty('1');

      if (res.isLowStockAlert) {
        showToast({
          variant: 'warning',
          title: `Low stock alert: ${part.name}`,
          description: `Attached ${parsedQty}× to job. Only ${res.remainingStock} left on shelf.`,
        });
      } else {
        showToast({
          variant: 'success',
          title: 'Part deducted & attached',
          description: `${parsedQty}× ${part.name} · ${res.remainingStock} remaining.`,
        });
      }
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not attach part',
        description: err instanceof Error ? err.message : 'Check available stock.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const partsTotal = usedParts.reduce((sum, item) => sum + item.qtyUsed * item.unitPrice, 0);

  return (
    <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-[#5FA1CF]" />
          <h3 className="text-sm font-semibold text-[#E5F1F9]">Parts Used (Inventory Sync)</h3>
        </div>
        {usedParts.length > 0 && (
          <span className="font-mono text-xs font-semibold text-[#9AC44B]">
            Total {formatINR(partsTotal)}
          </span>
        )}
      </div>

      <form onSubmit={(e) => void handleAttach(e)} className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_84px_auto]">
        <select
          value={selectedPartId}
          onChange={(e) => setSelectedPartId(e.target.value)}
          disabled={loading || inventory.length === 0}
          aria-label="Select spare part from inventory"
          className="bg-[#0E2115] border border-[#E5F1F9]/[0.14] text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all h-10 rounded-xl px-3 text-sm"
        >
          <option value="">Choose spare part…</option>
          {inventory.map((part) => (
            <option key={part.id} value={part.id} disabled={part.stockQty <= 0}>
              {part.name} ({part.stockQty} left) — {formatINR(part.sellingPrice)}
            </option>
          ))}
        </select>

        <input
          type="number"
          min={1}
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          aria-label="Quantity used"
          className="bg-[#0E2115] border border-[#E5F1F9]/[0.14] text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all h-10 rounded-xl px-3 font-mono text-sm"
        />

        <button
          type="submit"
          disabled={submitting || loading || !selectedPartId}
          className="bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold shadow-[0_0_20px_rgba(154,196,75,0.3)] transition-all cursor-pointer inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {submitting ? 'Deducting…' : 'Deduct & Attach'}
        </button>
      </form>

      {loading ? (
        <p className="text-xs text-[#E5F1F9]/55">Checking parts log…</p>
      ) : usedParts.length === 0 ? (
        <p className="text-xs text-[#E5F1F9]/55">
          No inventory parts attached yet. Selecting a part above automatically decrements stock.
        </p>
      ) : (
        <div className="divide-y divide-[#E5F1F9]/10 rounded-xl border border-[#E5F1F9]/10 bg-[#0B1B11]/45">
          {usedParts.map((item) => {
            const currentStock = inventory.find((p) => p.id === item.sparePartId);
            const low = currentStock ? isLowStock(currentStock) : false;
            return (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <div>
                  <span className="font-medium text-[#E5F1F9]">{item.partName}</span>
                  <div className="mt-0.5 flex items-center gap-2 text-[#E5F1F9]/55">
                    <span>{item.category}</span>
                    {item.sku && <span className="font-mono">· {item.sku}</span>}
                    {low && (
                      <span className="inline-flex items-center gap-1 text-amber-200">
                        <AlertTriangle className="h-3 w-3" /> Low stock
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-right font-mono">
                  <span className="text-[#E5F1F9]/75">{item.qtyUsed} × {formatINR(item.unitPrice)}</span>
                  <div className="font-semibold text-[#9AC44B]">
                    {formatINR(item.qtyUsed * item.unitPrice)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

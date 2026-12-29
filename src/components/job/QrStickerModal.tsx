import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, RefreshCw, X } from 'lucide-react';
import { formatShortDate } from '../../utils/repairLogic';

interface QrStickerModalProps {
  open: boolean;
  onClose: () => void;
  shopName: string;
  repairId: string;
  brand: string;
  model: string;
  deviceName: string;
  intakeDate: string;
  trackingUrl: string;
  hasLiveToken: boolean;
  onEnsureTrackingToken?: () => Promise<string | null>;
}

export function QrStickerModal({
  open,
  onClose,
  shopName,
  repairId,
  brand,
  model,
  deviceName,
  intakeDate,
  trackingUrl,
  hasLiveToken,
  onEnsureTrackingToken,
}: QrStickerModalProps) {
  const [resolvedUrl, setResolvedUrl] = useState(trackingUrl);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    setResolvedUrl(trackingUrl);
  }, [trackingUrl]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    if (!hasLiveToken && onEnsureTrackingToken) {
      setGenerating(true);
      void onEnsureTrackingToken()
        .then((freshUrl) => {
          if (active && freshUrl) {
            setResolvedUrl(freshUrl);
          }
        })
        .finally(() => {
          if (active) setGenerating(false);
        });
    }
    return () => {
      active = false;
    };
  }, [open, hasLiveToken, onEnsureTrackingToken]);

  useEffect(() => {
    const cleanup = () => document.body.classList.remove('print-qr-mode');
    window.addEventListener('afterprint', cleanup);
    return () => {
      window.removeEventListener('afterprint', cleanup);
      cleanup();
    };
  }, []);

  if (!open) return null;

  const handlePrint = () => {
    document.body.classList.add('print-qr-mode');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.classList.remove('print-qr-mode');
      }, 300);
    }, 60);
  };

  const deviceLabel = [brand, model].filter(Boolean).join(' ') || deviceName;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061009]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Print QR repair sticker"
    >
      <div className="bg-[#0E2115]/95 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] w-full max-w-md rounded-2xl p-6 shadow-2xl no-print">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-[#E5F1F9]">Print QR Sticker</h3>
            <p className="text-xs text-[#E5F1F9]/60">
              Thermal label format · 50mm × 30mm (2&quot; × 1.2&quot;)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR sticker modal"
            className="rounded-lg p-1 text-[#E5F1F9]/60 hover:bg-[#E5F1F9]/10 hover:text-[#E5F1F9]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Thermal sticker preview */}
        <div className="flex justify-center rounded-xl border border-dashed border-[#E5F1F9]/20 bg-[#0B1B11]/60 p-6">
          <div className="flex h-[132px] w-[220px] items-center gap-3 rounded-md border border-neutral-300 bg-white p-2.5 text-neutral-950 shadow-lg">
            <div className="shrink-0">
              {generating ? (
                <div className="flex h-[84px] w-[84px] items-center justify-center rounded bg-neutral-100">
                  <RefreshCw className="h-5 w-5 animate-spin text-neutral-500" />
                </div>
              ) : (
                <QRCodeSVG value={resolvedUrl} size={84} level="M" bgColor="#FFFFFF" fgColor="#000000" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-0.5 leading-tight">
              <div className="truncate text-[9px] font-bold uppercase tracking-wider text-neutral-700">
                {shopName}
              </div>
              <div className="font-mono text-[12px] font-extrabold text-black">
                {repairId}
              </div>
              <div className="line-clamp-2 text-[9px] font-semibold text-neutral-800">
                {deviceLabel}
              </div>
              <div className="text-[8px] font-medium text-neutral-600">
                In: {formatShortDate(intakeDate)}
              </div>
              <div className="text-[7px] font-semibold uppercase tracking-wide text-neutral-500">
                Scan to track live
              </div>
            </div>
          </div>
        </div>

        <p className="mt-3 break-all rounded-lg bg-[#0B1B11]/70 px-3 py-2 font-mono text-[11px] text-[#5FA1CF]">
          {resolvedUrl}
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-[#E5F1F9] transition-colors cursor-pointer h-10 rounded-xl px-4 text-sm font-medium"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={generating}
            className="bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold shadow-[0_0_20px_rgba(154,196,75,0.3)] transition-all cursor-pointer inline-flex h-10 items-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-60"
          >
            <Printer className="h-4 w-4" />
            Print Sticker
          </button>
        </div>
      </div>

      {/* Dedicated print-only 50mm x 30mm sticker target */}
      <div className="qr-sticker-print-area hidden">
        <div className="qr-sticker-box">
          <QRCodeSVG value={resolvedUrl} size={92} level="M" bgColor="#FFFFFF" fgColor="#000000" />
          <div className="qr-sticker-meta">
            <div className="qr-sticker-shop">{shopName}</div>
            <div className="qr-sticker-id">{repairId}</div>
            <div className="qr-sticker-device">{deviceLabel}</div>
            <div className="qr-sticker-date">In: {formatShortDate(intakeDate)}</div>
            <div className="qr-sticker-hint">Scan to track repair</div>
          </div>
        </div>
      </div>
    </div>
  );
}

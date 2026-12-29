import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Camera, CheckCircle2, Keyboard, ScanBarcode, X } from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import { sanitizeScannedCode } from '../../utils/phase9Helpers';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
}

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
};

export function BarcodeScannerModal({ open, onClose, onDetected }: BarcodeScannerModalProps) {
  const readerDomId = `rp-barcode-reader-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const html5Ref = useRef<Html5Qrcode | null>(null);
  const detectedRef = useRef(false);

  const [mode, setMode] = useState<'starting' | 'native' | 'fallback' | 'manual'>('starting');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualValue, setManualValue] = useState('');

  const stopAll = useCallback(async () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (html5Ref.current) {
      try {
        if (html5Ref.current.isScanning) {
          await html5Ref.current.stop();
        }
        await html5Ref.current.clear();
      } catch {
        // ignore scanner teardown warnings
      }
      html5Ref.current = null;
    }
  }, []);

  const handleSuccess = useCallback(
    (raw: string) => {
      if (detectedRef.current) return;
      const clean = sanitizeScannedCode(raw);
      if (!clean) return;
      detectedRef.current = true;
      try {
        navigator.vibrate?.(45);
      } catch {
        // vibration API optional
      }
      void stopAll().finally(() => {
        onDetected(clean);
        onClose();
      });
    },
    [onClose, onDetected, stopAll]
  );

  useEffect(() => {
    if (!open) return;
    detectedRef.current = false;
    setErrorMsg(null);
    setManualValue('');
    setMode('starting');
    let cancelled = false;

    const startNativeDetector = async (): Promise<boolean> => {
      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
        }
      ).BarcodeDetector;
      if (!DetectorCtor || !navigator.mediaDevices?.getUserMedia) return false;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return true;
        }
        streamRef.current = stream;
        setMode('native');

        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
          return false;
        }
        video.srcObject = stream;
        await video.play();

        const detector = new DetectorCtor({
          formats: [
            'code_128',
            'code_39',
            'ean_13',
            'ean_8',
            'upc_a',
            'qr_code',
            'data_matrix',
          ],
        });

        const scanFrame = async () => {
          if (cancelled || detectedRef.current || !videoRef.current) return;
          try {
            const results = await detector.detect(videoRef.current);
            const first = results.find((r) => r.rawValue && r.rawValue.trim().length > 0);
            if (first?.rawValue) {
              handleSuccess(first.rawValue);
              return;
            }
          } catch {
            // continue scanning next frame
          }
          rafRef.current = window.requestAnimationFrame(() => {
            void scanFrame();
          });
        };

        rafRef.current = window.requestAnimationFrame(() => {
          void scanFrame();
        });
        return true;
      } catch (err) {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMsg('Camera permission denied. Enter the IMEI or Serial Number manually below.');
          setMode('manual');
          return true;
        }
        return false;
      }
    };

    const startHtml5Fallback = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorMsg('No camera detected on this device. Enter the code manually below.');
        setMode('manual');
        return;
      }
      setMode('fallback');
      await new Promise((resolve) => window.setTimeout(resolve, 60));
      if (cancelled) return;
      try {
        const scanner = new Html5Qrcode(readerDomId, { verbose: false });
        html5Ref.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 120 } },
          (decodedText) => handleSuccess(decodedText),
          () => {
            // ignore frame decode misses
          }
        );
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : '';
        setErrorMsg(
          msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')
            ? 'Camera permission denied. You can type or paste the IMEI / Serial manually below.'
            : 'Unable to start camera scanner. Enter the IMEI / Serial manually below.'
        );
        setMode('manual');
      }
    };

    void (async () => {
      const handledByNative = await startNativeDetector();
      if (!handledByNative && !cancelled) {
        await startHtml5Fallback();
      }
    })();

    return () => {
      cancelled = true;
      void stopAll();
    };
  }, [open, readerDomId, handleSuccess, stopAll]);

  if (!open) return null;

  const submitManual = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = sanitizeScannedCode(manualValue);
    if (!clean) return;
    handleSuccess(clean);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061009]/85 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Scan IMEI or serial barcode"
    >
      <div className="bg-[#0E2115]/95 backdrop-blur-2xl border border-[#E5F1F9]/[0.16] w-full max-w-md rounded-2xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ScanBarcode className="h-5 w-5 text-[#9AC44B]" />
            <div>
              <h3 className="text-base font-semibold text-[#E5F1F9]">Scan IMEI / Serial</h3>
              <p className="text-xs text-[#E5F1F9]/60">
                Point camera at the box barcode or device tray label
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopAll();
              onClose();
            }}
            aria-label="Close barcode scanner"
            className="rounded-lg p-1 text-[#E5F1F9]/60 hover:bg-[#E5F1F9]/10 hover:text-[#E5F1F9]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera Viewport */}
        {mode !== 'manual' && (
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-[#5FA1CF]/35 bg-[#061009]">
            {(mode === 'starting' || mode === 'native') && (
              <>
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${mode === 'starting' ? 'opacity-0' : 'opacity-100'}`}
                />
                {mode === 'native' && (
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <div className="h-28 w-[82%] rounded-xl border-2 border-[#9AC44B]/80 shadow-[0_0_0_999px_rgba(6,16,9,0.45)]" />
                  </div>
                )}
              </>
            )}
            {mode === 'fallback' && (
              <div id={readerDomId} className="h-full w-full overflow-hidden" />
            )}
            {mode === 'starting' && (
              <div className="absolute inset-0 flex h-full flex-col items-center justify-center gap-2 text-xs text-[#E5F1F9]/70">
                <Camera className="h-7 w-7 animate-pulse text-[#5FA1CF]" />
                Starting camera scanner…
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2.5 text-xs text-amber-100">
            {errorMsg}
          </div>
        )}

        {/* Always-available manual fallback */}
        <form onSubmit={submitManual} className="space-y-2.5 border-t border-[#E5F1F9]/10 pt-3">
          <label className="flex items-center gap-1.5 text-xs font-medium text-[#E5F1F9]/75">
            <Keyboard className="h-3.5 w-3.5 text-[#5FA1CF]" />
            Or enter IMEI / Serial manually
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={manualValue}
              onChange={(e) => setManualValue(e.target.value)}
              placeholder="e.g., 356789012345678"
              className="bg-[#0E2115] border border-[#E5F1F9]/[0.14] text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all h-10 flex-1 rounded-xl px-3 font-mono text-sm"
            />
            <button
              type="submit"
              disabled={!manualValue.trim()}
              className="bg-[#9AC44B] hover:bg-[#A9D259] text-[#0E2115] font-bold shadow-[0_0_20px_rgba(154,196,75,0.3)] transition-all cursor-pointer inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-xs font-semibold disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Use Code
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

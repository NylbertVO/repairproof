import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { useAppState } from '../../context/AppContext';
import { useToast } from '../../contexts/ToastContext';
import {
  compressEvidenceImage,
  deleteJobPhoto,
  getJobPhotosWithSignedUrls,
  toggleCustomerVisibility,
  uploadJobPhoto,
  type UploadStage,
} from '../../services/evidenceService';
import type { JobPhoto, PhotoCategory, RepairJob } from '../../types';
import {
  EVIDENCE_CATEGORIES,
  formatFileSize,
  getEvidenceCategoryMeta,
  isRenderableEvidenceUrl,
  validateEvidenceFile,
} from '../../utils/evidenceHelpers';
import { formatDateTime, formatShortDate } from '../../utils/repairLogic';
import { EvidenceCard } from '../ui/EvidenceCard';
import { EvidenceImage } from '../ui/EvidenceImage';
import { Modal } from '../ui/Modal';

interface EvidenceTabProps {
  job: RepairJob;
}

const STAGE_LABEL: Record<UploadStage, string> = {
  validating: 'Validating image type & size…',
  compressing: 'Compressing to WebP / JPEG (max 1600px)…',
  uploading: 'Uploading to private repair-evidence vault…',
  saving: 'Saving tamper-resistant record…',
  done: 'Evidence locked in vault',
};

const CATEGORY_BADGE_CLS: Record<PhotoCategory, string> = {
  before: 'bg-[#5FA1CF]/20 text-[#E5F1F9] border-[#5FA1CF]/45',
  damage: 'bg-amber-500/20 text-amber-100 border-amber-400/45',
  'in-progress': 'bg-[#5E8647]/35 text-[#E5F1F9] border-[#9AC44B]/40',
  'replaced-part': 'bg-[#5FA1CF]/18 text-[#E5F1F9] border-[#E5F1F9]/30',
  after: 'bg-[#9AC44B]/22 text-[#E5F1F9] border-[#9AC44B]/50',
};

function EvidenceSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
      {[0, 1, 2].map((idx) => (
        <div
          key={idx}
          className="rounded-2xl border border-[#E5F1F9]/[0.12] bg-[#0E2115]/70 p-3 space-y-3 animate-pulse"
        >
          <div className="aspect-video w-full rounded-xl bg-[#193924]/70" />
          <div className="h-3.5 w-3/4 rounded bg-[#193924]/80" />
          <div className="h-3 w-1/2 rounded bg-[#193924]/60" />
          <div className="h-8 w-full rounded-xl bg-[#193924]/55" />
        </div>
      ))}
    </div>
  );
}

export function EvidenceTab({ job }: EvidenceTabProps) {
  const {
    business,
    isLiveDatabase,
    currentRole,
    activeActorName,
    technicians,
    addJobPhoto,
    setJobPhotos,
    attachJobPhoto,
    setPhotoVisibility,
    removeJobPhoto,
  } = useAppState();
  const { showToast } = useToast();

  const isOwner = currentRole === 'owner';

  // Fetch state for live signed URLs
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Filter state
  const [activeFilter, setActiveFilter] = useState<'all' | PhotoCategory>('all');

  // Uploader state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [category, setCategory] = useState<PhotoCategory>('before');
  const [description, setDescription] = useState('');
  const [visibleToCustomer, setVisibleToCustomer] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState<UploadStage | null>(null);
  const [uploadPercent, setUploadPercent] = useState(0);

  // Lightbox & delete confirmation state
  const [lightboxPhoto, setLightboxPhoto] = useState<JobPhoto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JobPhoto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Revoke object preview URL on change/unmount
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  // Close lightbox on Escape
  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxPhoto(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPhoto]);

  const uploaderLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const tech of technicians) {
      map[tech.id] = tech.name;
    }
    return map;
  }, [technicians]);

  const loadSignedPhotos = useCallback(async () => {
    if (!isLiveDatabase) return;
    setLoadingPhotos(true);
    setLoadError(null);
    try {
      const photos = await getJobPhotosWithSignedUrls(job.id, uploaderLookup);
      setJobPhotos(job.id, photos);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to load signed evidence URLs.';
      setLoadError(message);
      showToast({
        variant: 'error',
        title: 'Could not load evidence photos',
        description: message,
      });
    } finally {
      setLoadingPhotos(false);
    }
  }, [isLiveDatabase, job.id, uploaderLookup, setJobPhotos, showToast]);

  useEffect(() => {
    if (isLiveDatabase) {
      void loadSignedPhotos();
    }
  }, [isLiveDatabase, job.id, loadSignedPhotos]);

  const acceptCandidateFile = (file: File | undefined | null) => {
    if (!file) return;
    const check = validateEvidenceFile(file);
    if (!check.valid) {
      showToast({
        variant: 'error',
        title: 'Unsupported image',
        description: check.error,
      });
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    acceptCandidateFile(e.target.files?.[0]);
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    acceptCandidateFile(file);
  };

  const clearSelection = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      showToast({
        variant: 'warning',
        title: 'Select or capture a photo first',
        description: 'Drag an image into the dropzone, browse, or use your mobile camera.',
      });
      return;
    }

    const categoryMeta = getEvidenceCategoryMeta(category);
    setUploading(true);
    setUploadStage('validating');
    setUploadPercent(10);

    try {
      if (isLiveDatabase) {
        const uploaded = await uploadJobPhoto({
          businessId: business.id,
          repairJobId: job.id,
          file: selectedFile,
          category,
          description: description.trim() || `${categoryMeta.label} — ${job.deviceName}`,
          isCustomerVisible: visibleToCustomer,
          actorName: activeActorName,
          onProgress: (stage, pct) => {
            setUploadStage(stage);
            setUploadPercent(pct);
          },
        });
        attachJobPhoto(job.id, uploaded);
        showToast({
          variant: 'success',
          title: 'Evidence uploaded securely',
          description: `${categoryMeta.label} stored privately (${formatFileSize(uploaded.fileSizeBytes) || 'compressed'}).`,
        });
      } else {
        // Local preview mode when Supabase environment keys are not configured.
        setUploadStage('compressing');
        setUploadPercent(45);
        const compressed = await compressEvidenceImage(selectedFile);
        setUploadStage('saving');
        setUploadPercent(85);
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === 'string'
              ? resolve(reader.result)
              : reject(new Error('Could not read compressed image.'));
          reader.onerror = () => reject(new Error('Could not read compressed image.'));
          reader.readAsDataURL(compressed.blob);
        });
        addJobPhoto(job.id, {
          category,
          caption: description.trim() || `${categoryMeta.label} — ${job.deviceName}`,
          url: dataUrl,
          visibleToCustomer,
          fileSizeBytes: compressed.fileSizeBytes,
          mimeType: compressed.mimeType,
        });
        setUploadStage('done');
        setUploadPercent(100);
        showToast({
          variant: 'info',
          title: 'Saved locally (preview mode)',
          description: `Compressed from ${formatFileSize(compressed.originalBytes)} to ${formatFileSize(compressed.fileSizeBytes)}. Connect Supabase keys for private cloud storage.`,
        });
      }

      clearSelection();
      setDescription('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      showToast({
        variant: 'error',
        title: 'Evidence upload failed',
        description: msg,
      });
    } finally {
      window.setTimeout(() => {
        setUploading(false);
        setUploadStage(null);
        setUploadPercent(0);
      }, 350);
    }
  };

  const handleToggleVisibility = async (photo: JobPhoto) => {
    if (!isOwner && isLiveDatabase) {
      showToast({
        variant: 'warning',
        title: 'Owner permission required',
        description: 'Only workspace owners can change customer visibility.',
      });
      return;
    }

    const nextValue = !photo.visibleToCustomer;
    setTogglingId(photo.id);
    try {
      if (isLiveDatabase && photo.storagePath) {
        await toggleCustomerVisibility(photo.id, nextValue);
      }
      setPhotoVisibility(job.id, photo.id, nextValue);
      setLightboxPhoto((prev) =>
        prev && prev.id === photo.id ? { ...prev, visibleToCustomer: nextValue } : prev
      );
      showToast({
        variant: 'success',
        title: nextValue ? 'Visible to customer' : 'Marked internal only',
        description: nextValue
          ? 'This photo will appear on the customer tracking portal.'
          : 'Hidden from the customer tracking link.',
      });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not update visibility',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (isLiveDatabase && deleteTarget.storagePath) {
        await deleteJobPhoto(deleteTarget.id, deleteTarget.storagePath);
      }
      removeJobPhoto(job.id, deleteTarget.id);
      if (lightboxPhoto?.id === deleteTarget.id) {
        setLightboxPhoto(null);
      }
      showToast({
        variant: 'success',
        title: 'Evidence deleted',
        description: 'Removed from job record and private storage.',
      });
      setDeleteTarget(null);
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Could not delete evidence',
        description: err instanceof Error ? err.message : 'Permission denied or network error.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<'all' | PhotoCategory, number> = {
      all: job.photos.length,
      before: 0,
      damage: 0,
      'in-progress': 0,
      'replaced-part': 0,
      after: 0,
    };
    for (const p of job.photos) {
      counts[p.category] = (counts[p.category] ?? 0) + 1;
    }
    return counts;
  }, [job.photos]);

  const filteredPhotos = useMemo(() => {
    if (activeFilter === 'all') return job.photos;
    return job.photos.filter((p) => p.category === activeFilter);
  }, [job.photos, activeFilter]);

  const activeCategoryMeta = getEvidenceCategoryMeta(category);

  return (
    <section className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-lg font-semibold text-[#F8FCFF]">
              Evidence Vault
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#193924]/80 border border-[#5FA1CF]/40 text-[10px] font-mono text-[#5FA1CF]">
              <Lock className="w-2.5 h-2.5" />
              {isLiveDatabase ? 'Signed URLs (1h)' : 'Private Vault'}
            </span>
          </div>
          <p className="text-xs text-[#E5F1F9]/72 mt-1">
            Tamper-resistant smartphone &amp; laptop photo records compressed automatically before upload.
          </p>
        </div>

        {isLiveDatabase && (
          <button
            type="button"
            onClick={() => void loadSignedPhotos()}
            disabled={loadingPhotos}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0E2115] border border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/55 text-xs font-medium text-[#E5F1F9] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#5FA1CF] ${loadingPhotos ? 'animate-spin' : ''}`} />
            <span>Refresh Links</span>
          </button>
        )}
      </div>

      {/* Evidence Uploader Panel */}
      <form
        onSubmit={handleUploadSubmit}
        className="relative rounded-2xl bg-[#0E2115]/80 backdrop-blur-xl border border-[#5FA1CF]/35 p-5 sm:p-6 space-y-5 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#5FA1CF]/75 to-[#9AC44B]/70"
        />

        {/* Hidden file inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileInputChange}
          className="sr-only"
          aria-label="Choose repair evidence photo"
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileInputChange}
          className="sr-only"
          aria-label="Capture repair evidence photo with camera"
        />

        {/* Category Pills (Phone & Laptop Bench Stages) */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#E5F1F9]/88">
              1. Evidence Category
            </span>
            <span className="text-[11px] font-mono text-[#5FA1CF]">
              {activeCategoryMeta.hint}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {EVIDENCE_CATEGORIES.map((item) => {
              const selected = category === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setCategory(item.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#5FA1CF]/22 border-[#5FA1CF] text-[#F8FCFF] shadow-[0_0_16px_rgba(95,161,207,0.28)]'
                      : 'bg-[#0B1B11]/75 border-[#E5F1F9]/[0.14] text-[#E5F1F9]/75 hover:border-[#5FA1CF]/55 hover:text-[#F8FCFF]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Drag-and-Drop Zone + Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-6">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`relative h-full min-h-[172px] rounded-2xl border-2 border-dashed transition-all p-4 flex flex-col items-center justify-center text-center ${
                isDragging
                  ? 'border-[#9AC44B] bg-[#9AC44B]/12'
                  : 'border-[#5FA1CF]/40 bg-[#0B1B11]/65 hover:border-[#5FA1CF]/75'
              }`}
            >
              {previewUrl && selectedFile ? (
                <div className="w-full space-y-3">
                  <div className="relative aspect-video w-full rounded-xl overflow-hidden border border-[#E5F1F9]/20 bg-[#07120C]">
                    <img
                      src={previewUrl}
                      alt="Selected evidence preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={clearSelection}
                      aria-label="Remove selected image"
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-[#0B1B11]/85 border border-white/20 text-[#E5F1F9] hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#E5F1F9]/72 px-0.5">
                    <span className="truncate max-w-[68%]">{selectedFile.name}</span>
                    <span className="text-[#9AC44B] shrink-0">
                      {formatFileSize(selectedFile.size)}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#5FA1CF]/16 border border-[#5FA1CF]/40 flex items-center justify-center mx-auto">
                    <ImagePlus className="w-5 h-5 text-[#5FA1CF]" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-[#F8FCFF]">
                      Drop a repair photo here
                    </p>
                    <p className="text-[11px] text-[#E5F1F9]/55 mt-0.5">
                      JPEG, PNG, or WebP · Max 10 MB · Auto-compressed to 1600px
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#193924]/85 hover:bg-[#235032] border border-[#5FA1CF]/45 text-xs font-medium text-[#F8FCFF] cursor-pointer transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#5FA1CF]" />
                      <span>Browse File</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#193924]/85 hover:bg-[#235032] border border-[#9AC44B]/45 text-xs font-medium text-[#F8FCFF] cursor-pointer transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5 text-[#9AC44B]" />
                      <span>Use Camera</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="evidence-description"
                  className="block text-xs font-medium text-[#E5F1F9]/88 mb-1.5"
                >
                  2. Bench Note / Description
                </label>
                <textarea
                  id="evidence-description"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={`e.g., ${activeCategoryMeta.hint} on ${job.deviceName}`}
                  className="w-full px-3.5 py-2.5 bg-[#0B1B11]/85 border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/42 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all resize-none"
                />
              </div>

              <label className="flex items-center gap-2.5 text-xs text-[#E5F1F9]/85 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={visibleToCustomer}
                  onChange={(e) => setVisibleToCustomer(e.target.checked)}
                  className="rounded border-[#5E8647] accent-[#9AC44B]"
                />
                <span>Visible to customer on tracking portal</span>
              </label>
            </div>

            <div className="space-y-2.5">
              {uploading && uploadStage && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[#5FA1CF]">{STAGE_LABEL[uploadStage]}</span>
                    <span className="text-[#9AC44B] tabular-nums">{uploadPercent}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#E5F1F9]/10 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${uploadPercent}%` }}
                      transition={{ duration: 0.25 }}
                      className="h-full rounded-full bg-gradient-to-r from-[#5FA1CF] to-[#9AC44B]"
                    />
                  </div>
                </div>
              )}

              <motion.button
                type="submit"
                whileTap={{ scale: 0.98 }}
                disabled={uploading || !selectedFile}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-50 disabled:cursor-not-allowed text-[#0B1B11] text-sm font-bold shadow-[0_0_22px_rgba(154,196,75,0.3)] transition-all cursor-pointer"
              >
                {uploading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Uploading Evidence…</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Upload to Evidence Vault</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { value: 'all' as const, label: 'All Evidence' },
          ...EVIDENCE_CATEGORIES.map((c) => ({ value: c.value, label: c.label })),
        ]).map((pill) => {
          const active = activeFilter === pill.value;
          const count = categoryCounts[pill.value] ?? 0;
          return (
            <button
              key={pill.value}
              type="button"
              onClick={() => setActiveFilter(pill.value)}
              className={`relative z-0 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                active
                  ? 'border-[#9AC44B]/65 text-[#0B1B11]'
                  : 'border-[#E5F1F9]/[0.14] bg-[#0E2115]/70 text-[#E5F1F9]/75 hover:border-[#5FA1CF]/50 hover:text-[#F8FCFF]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="evidenceFilterPill"
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className="absolute inset-0 rounded-full bg-[#9AC44B] z-0 shadow-[0_0_16px_rgba(154,196,75,0.3)]"
                />
              )}
              <span className="relative z-10">{pill.label}</span>
              <span
                className={`relative z-10 ml-1.5 font-mono text-[11px] tabular-nums ${
                  active ? 'text-[#0B1B11]/80' : 'text-[#E5F1F9]/50'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Gallery Error Banner */}
      {loadError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-500/12 border border-rose-400/35 p-3.5 text-xs text-rose-200 flex items-center justify-between gap-3"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => void loadSignedPhotos()}
            className="text-[#F8FCFF] underline shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Evidence Gallery */}
      {loadingPhotos && job.photos.length === 0 ? (
        <EvidenceSkeletonGrid />
      ) : filteredPhotos.length === 0 ? (
        <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-10 text-center">
          <Camera className="w-8 h-8 text-[#5FA1CF]/70 mx-auto mb-3" />
          <p className="text-sm font-semibold text-[#F8FCFF]">
            {activeFilter === 'all'
              ? 'No evidence photos logged yet'
              : `No ${getEvidenceCategoryMeta(activeFilter).label.toLowerCase()} photos yet`}
          </p>
          <p className="text-xs text-[#E5F1F9]/68 mt-1 max-w-md mx-auto">
            Document cracked OLEDs, battery swelling, board rework, and power-on checks to protect your shop and build customer trust.
          </p>
        </div>
      ) : (
        <motion.div
          layout
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {filteredPhotos.map((photo, index) => {
            const meta = getEvidenceCategoryMeta(photo.category);
            return (
              <motion.article
                key={photo.id}
                layout
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: 0.28,
                  delay: Math.min(index * 0.04, 0.24),
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group bg-[#0E2115]/82 backdrop-blur-xl border border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/50 rounded-2xl p-3 flex flex-col gap-3 transition-colors"
              >
                {/* Clickable thumbnail -> Lightbox */}
                <button
                  type="button"
                  onClick={() => setLightboxPhoto(photo)}
                  aria-label={`Open ${meta.label} evidence photo`}
                  className="relative block w-full text-left rounded-xl overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9AC44B] cursor-zoom-in"
                >
                  <EvidenceImage
                    src={photo.url}
                    alt={photo.caption}
                    category={photo.category}
                    deviceTag={job.deviceName}
                    timestamp={formatShortDate(photo.uploadedAt)}
                  />
                  <span
                    className={`absolute top-2.5 left-2.5 z-20 px-2.5 py-0.5 rounded-full border text-[10px] font-semibold backdrop-blur-md ${CATEGORY_BADGE_CLS[photo.category]}`}
                  >
                    {meta.label}
                  </span>
                  <span className="absolute bottom-2.5 right-2.5 z-20 p-1.5 rounded-lg bg-[#0B1B11]/80 border border-white/15 text-[#E5F1F9] opacity-0 group-hover:opacity-100 transition-opacity">
                    <ZoomIn className="w-3.5 h-3.5" />
                  </span>
                </button>

                {/* Metadata */}
                <div className="px-1 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-sm text-[#F8FCFF] leading-snug line-clamp-2">
                      {photo.caption}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#E5F1F9]/55 mt-1.5">
                      <span>{photo.uploadedBy}</span>
                      <span>·</span>
                      <span>{formatShortDate(photo.uploadedAt)}</span>
                      {photo.fileSizeBytes ? (
                        <>
                          <span>·</span>
                          <span className="text-[#5FA1CF]">
                            {formatFileSize(photo.fileSizeBytes)}
                          </span>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={togglingId === photo.id || (!isOwner && isLiveDatabase)}
                      onClick={() => void handleToggleVisibility(photo)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#0B1B11]/85 border border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/55 disabled:opacity-65 disabled:cursor-not-allowed rounded-xl text-xs text-[#E5F1F9]/88 cursor-pointer transition-colors"
                    >
                      {togglingId === photo.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5FA1CF]" />
                      ) : photo.visibleToCustomer ? (
                        <Eye className="w-3.5 h-3.5 text-[#9AC44B]" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-[#E5F1F9]/50" />
                      )}
                      <span className="truncate">
                        {photo.visibleToCustomer ? 'Visible to Customer' : 'Internal Only'}
                      </span>
                    </button>

                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(photo)}
                        aria-label="Delete evidence photo"
                        className="p-2 rounded-xl bg-[#0B1B11]/85 border border-[#E5F1F9]/[0.14] hover:border-rose-400/55 text-[#E5F1F9]/60 hover:text-rose-300 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </motion.div>
      )}

      {/* Lightbox Modal */}
      <AnimatePresence>
        {lightboxPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxPhoto(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Evidence photo viewer"
            className="fixed inset-0 z-[80] bg-[#060E09]/88 backdrop-blur-md p-4 sm:p-8 flex items-center justify-center"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#0E2115] border border-[#E5F1F9]/20 shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
            >
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                aria-label="Close photo viewer"
                className="absolute top-3 right-3 z-20 p-2 rounded-full bg-[#0B1B11]/85 border border-white/20 text-[#E5F1F9] hover:text-[#9AC44B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="p-3 sm:p-4 bg-[#07120C]">
                {isRenderableEvidenceUrl(lightboxPhoto.url) ? (
                  <img
                    src={lightboxPhoto.url}
                    alt={lightboxPhoto.caption}
                    className="w-full max-h-[60vh] object-contain rounded-xl mx-auto"
                  />
                ) : (
                  <EvidenceCard
                    variant={lightboxPhoto.category}
                    deviceTag={job.deviceName}
                    timestamp={formatShortDate(lightboxPhoto.uploadedAt)}
                  />
                )}
              </div>

              <div className="p-5 sm:p-6 space-y-4 border-t border-[#E5F1F9]/[0.12]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${CATEGORY_BADGE_CLS[lightboxPhoto.category]}`}
                    >
                      {getEvidenceCategoryMeta(lightboxPhoto.category).label}
                    </span>
                    <p className="text-base font-medium text-[#F8FCFF]">
                      {lightboxPhoto.caption}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#E5F1F9]/65">
                    <Lock className="w-3.5 h-3.5 text-[#5FA1CF]" />
                    {lightboxPhoto.visibleToCustomer ? 'Customer Visible' : 'Internal Only'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E5F1F9]/[0.1] text-xs font-mono text-[#E5F1F9]/60">
                  <div>
                    Uploaded by <span className="text-[#F8FCFF]">{lightboxPhoto.uploadedBy}</span> ·{' '}
                    {formatDateTime(lightboxPhoto.uploadedAt)}
                    {lightboxPhoto.fileSizeBytes
                      ? ` · ${formatFileSize(lightboxPhoto.fileSizeBytes)}`
                      : ''}
                  </div>

                  {isOwner && (
                    <div className="flex items-center gap-2 font-sans">
                      <button
                        type="button"
                        onClick={() => void handleToggleVisibility(lightboxPhoto)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#193924] hover:bg-[#235032] border border-[#E5F1F9]/15 text-xs font-medium text-[#F8FCFF] cursor-pointer"
                      >
                        {lightboxPhoto.visibleToCustomer ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Hide from Customer</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5 text-[#9AC44B]" />
                            <span>Show to Customer</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(lightboxPhoto)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-xs font-medium text-rose-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Owner Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Evidence Photo"
        description="This permanently removes the photo record and its private file from storage."
      >
        <div className="space-y-4">
          {deleteTarget && (
            <div className="p-3 rounded-xl bg-[#0B1B11]/85 border border-[#E5F1F9]/[0.12] text-xs text-[#E5F1F9]/85">
              <p className="font-semibold text-[#F8FCFF]">
                {getEvidenceCategoryMeta(deleteTarget.category).label}
              </p>
              <p className="text-[#E5F1F9]/70 mt-0.5">{deleteTarget.caption}</p>
            </div>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 text-xs font-medium text-[#E5F1F9]/80 hover:text-[#F8FCFF] cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-55"
            >
              {deleting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Deleting…</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Confirm Delete</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </section>
  );
}

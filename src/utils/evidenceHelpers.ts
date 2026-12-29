import type { DbPhotoCategory } from '../types/database';
import type { PhotoCategory } from '../types';

export const EVIDENCE_BUCKET = 'repair-evidence';
export const SIGNED_URL_TTL_SECONDS = 3600;
export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB before compression
export const MAX_IMAGE_DIMENSION = 1600;
export const COMPRESSION_QUALITY = 0.8;

export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedEvidenceMimeType = (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number];

export interface EvidenceCategoryMeta {
  value: PhotoCategory;
  dbValue: DbPhotoCategory;
  label: string;
  shortLabel: string;
  hint: string;
}

export const EVIDENCE_CATEGORIES: EvidenceCategoryMeta[] = [
  {
    value: 'before',
    dbValue: 'before',
    label: 'Before Repair',
    shortLabel: 'Before',
    hint: 'Intake condition',
  },
  {
    value: 'damage',
    dbValue: 'damage',
    label: 'Existing Damage',
    shortLabel: 'Damage',
    hint: 'Cracked OLED, bent hinge, liquid indicator',
  },
  {
    value: 'in-progress',
    dbValue: 'in_progress',
    label: 'In Progress',
    shortLabel: 'In Progress',
    hint: 'Teardown, motherboard/logic board work',
  },
  {
    value: 'replaced-part',
    dbValue: 'replaced_part',
    label: 'Replaced Part',
    shortLabel: 'Replaced Part',
    hint: 'New battery, display, charging port, SSD',
  },
  {
    value: 'after',
    dbValue: 'after',
    label: 'After Repair',
    shortLabel: 'After',
    hint: 'Final QA & power-on test',
  },
];

export function getEvidenceCategoryMeta(category: PhotoCategory): EvidenceCategoryMeta {
  return (
    EVIDENCE_CATEGORIES.find((c) => c.value === category) ?? EVIDENCE_CATEGORIES[0]
  );
}

export function toDbPhotoCategory(category: PhotoCategory): DbPhotoCategory {
  if (category === 'in-progress') return 'in_progress';
  if (category === 'replaced-part') return 'replaced_part';
  return category;
}

export function fromDbPhotoCategory(category: DbPhotoCategory | string): PhotoCategory {
  if (category === 'in_progress' || category === 'in-progress') return 'in-progress';
  if (category === 'replaced_part' || category === 'replaced-part') return 'replaced-part';
  if (category === 'damage') return 'damage';
  if (category === 'after') return 'after';
  return 'before';
}

export function validateEvidenceFile(file: {
  type: string;
  size: number;
}): { valid: true } | { valid: false; error: string } {
  const normalizedType = file.type.trim().toLowerCase();
  if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(normalizedType as AllowedEvidenceMimeType)) {
    return {
      valid: false,
      error: 'Only JPEG, PNG, or WebP images are supported.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      valid: false,
      error: 'The selected image appears to be empty.',
    };
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      valid: false,
      error: `Image exceeds the ${formatFileSize(MAX_UPLOAD_SIZE_BYTES)} limit before compression.`,
    };
  }
  return { valid: true };
}

export function getExtensionForMimeType(
  mimeType: string
): 'webp' | 'jpg' | 'png' {
  const normalized = mimeType.trim().toLowerCase();
  if (normalized === 'image/webp') return 'webp';
  if (normalized === 'image/png') return 'png';
  return 'jpg';
}

const SAFE_PATH_SEGMENT = /^[a-zA-Z0-9-]+$/;

export function buildEvidenceStoragePath(
  businessId: string,
  repairJobId: string,
  fileId: string,
  ext: 'webp' | 'jpg' | 'png'
): string {
  const bId = businessId.trim();
  const jId = repairJobId.trim();
  const fId = fileId.trim();
  if (
    !SAFE_PATH_SEGMENT.test(bId) ||
    !SAFE_PATH_SEGMENT.test(jId) ||
    !SAFE_PATH_SEGMENT.test(fId)
  ) {
    throw new Error('Invalid storage path segment.');
  }
  return `${bId}/${jId}/${fId}.${ext}`;
}

export function computeResizeDimensions(
  width: number,
  height: number,
  maxDimension: number = MAX_IMAGE_DIMENSION
): { width: number; height: number } {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function formatFileSize(bytes?: number | null): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

export function isRenderableEvidenceUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

import { supabase } from '../lib/supabase';
import type { DbJobPhoto } from '../types/database';
import type { JobPhoto, PhotoCategory } from '../types';
import {
  buildEvidenceStoragePath,
  COMPRESSION_QUALITY,
  computeResizeDimensions,
  EVIDENCE_BUCKET,
  fromDbPhotoCategory,
  getExtensionForMimeType,
  MAX_IMAGE_DIMENSION,
  SIGNED_URL_TTL_SECONDS,
  toDbPhotoCategory,
  validateEvidenceFile,
  type AllowedEvidenceMimeType,
} from '../utils/evidenceHelpers';

export type UploadStage = 'validating' | 'compressing' | 'uploading' | 'saving' | 'done';

export interface CompressedImageResult {
  blob: Blob;
  mimeType: AllowedEvidenceMimeType;
  fileSizeBytes: number;
  ext: 'webp' | 'jpg' | 'png';
  width: number;
  height: number;
  originalBytes: number;
}

export interface UploadJobPhotoInput {
  businessId: string;
  repairJobId: string;
  file: File;
  category: PhotoCategory;
  description?: string;
  isCustomerVisible: boolean;
  actorName?: string;
  onProgress?: (stage: UploadStage, percent: number) => void;
}

/**
 * Loads an image file into an HTMLImageElement using an object URL and
 * always revokes the URL afterward to prevent memory leaks.
 */
function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode the selected image file.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Client-side image compression before upload:
 * - Resizes longest edge to max 1600px (never upscales)
 * - Encodes to WebP (~0.8 quality) with automatic JPEG fallback
 */
export async function compressEvidenceImage(
  file: File,
  maxDimension: number = MAX_IMAGE_DIMENSION,
  quality: number = COMPRESSION_QUALITY
): Promise<CompressedImageResult> {
  const validation = validateEvidenceFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const img = await loadImageElement(file);
  const { width, height } = computeResizeDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxDimension
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is unavailable in this browser.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  // Prefer WebP for crisp shop evidence at low bandwidth; fall back to JPEG.
  let blob = await canvasToBlob(canvas, 'image/webp', quality);
  let outputMime: AllowedEvidenceMimeType = 'image/webp';

  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    outputMime = 'image/jpeg';
  }

  if (!blob) {
    throw new Error('Failed to encode compressed image.');
  }

  return {
    blob,
    mimeType: outputMime,
    fileSizeBytes: blob.size,
    ext: getExtensionForMimeType(outputMime),
    width,
    height,
    originalBytes: file.size,
  };
}

function mapDbPhotoToJobPhoto(
  row: DbJobPhoto,
  signedUrl: string,
  expiresAtIso: string,
  uploaderLabel?: string
): JobPhoto {
  return {
    id: row.id,
    jobId: row.repair_job_id,
    category: fromDbPhotoCategory(row.category),
    caption: row.description?.trim() || `${row.category.replace('_', ' ')} evidence`,
    url: signedUrl,
    uploadedBy:
      uploaderLabel ||
      (row.uploaded_by ? `Staff (${row.uploaded_by.slice(0, 6)})` : 'Bench Staff'),
    uploadedByUserId: row.uploaded_by,
    uploadedAt: row.created_at,
    visibleToCustomer: row.is_customer_visible,
    storagePath: row.storage_path,
    fileSizeBytes: row.file_size_bytes,
    mimeType: row.mime_type,
    signedUrlExpiresAt: expiresAtIso,
  };
}

/**
 * Generates a short-lived signed URL (default 3600s) for a private evidence object.
 */
async function createSignedEvidenceUrl(storagePath: string): Promise<string> {
  if (!supabase) return '';
  const { data, error } = await supabase.storage
    .from(EVIDENCE_BUCKET)
    .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    return '';
  }
  return data.signedUrl;
}

/**
 * Uploads a repair photo to private Supabase Storage and persists metadata in job_photos.
 * Cleans up the uploaded storage object automatically if the database insert fails.
 */
export async function uploadJobPhoto(
  input: UploadJobPhotoInput
): Promise<JobPhoto> {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to upload evidence.'
    );
  }

  const {
    businessId,
    repairJobId,
    file,
    category,
    description,
    isCustomerVisible,
    actorName,
    onProgress,
  } = input;

  onProgress?.('validating', 10);
  const validation = validateEvidenceFile(file);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  onProgress?.('compressing', 28);
  const compressed = await compressEvidenceImage(file);

  const fileId = crypto.randomUUID();
  const storagePath = buildEvidenceStoragePath(
    businessId,
    repairJobId,
    fileId,
    compressed.ext
  );

  onProgress?.('uploading', 58);
  const { error: uploadError } = await supabase.storage
    .from(EVIDENCE_BUCKET)
    .upload(storagePath, compressed.blob, {
      contentType: compressed.mimeType,
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Storage upload failed: ${uploadError.message}`);
  }

  onProgress?.('saving', 82);
  const { data: userData } = await supabase.auth.getUser();
  const uploaderId = userData?.user?.id ?? null;

  const { data: insertedRow, error: insertError } = await supabase
    .from('job_photos')
    .insert({
      business_id: businessId,
      repair_job_id: repairJobId,
      uploaded_by: uploaderId,
      storage_path: storagePath,
      category: toDbPhotoCategory(category),
      description: description?.trim() || null,
      file_size_bytes: compressed.fileSizeBytes,
      mime_type: compressed.mimeType,
      is_customer_visible: isCustomerVisible,
    })
    .select('*')
    .single();

  if (insertError || !insertedRow) {
    // Roll back orphaned storage object so no private file exists without metadata.
    await supabase.storage.from(EVIDENCE_BUCKET).remove([storagePath]);
    throw new Error(
      `Could not save evidence metadata: ${insertError?.message ?? 'Unknown error'}`
    );
  }

  const signedUrl = await createSignedEvidenceUrl(insertedRow.storage_path);
  const expiresAtIso = new Date(
    Date.now() + SIGNED_URL_TTL_SECONDS * 1000
  ).toISOString();

  onProgress?.('done', 100);
  return mapDbPhotoToJobPhoto(
    insertedRow as DbJobPhoto,
    signedUrl,
    expiresAtIso,
    actorName
  );
}

/**
 * Fetches all authorized job_photos rows for a repair job and attaches
 * short-lived signed URLs (3600s TTL) from the private repair-evidence bucket.
 */
export async function getJobPhotosWithSignedUrls(
  repairJobId: string,
  uploaderLookup?: Record<string, string>
): Promise<JobPhoto[]> {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to load evidence.'
    );
  }

  const { data, error } = await supabase
    .from('job_photos')
    .select('*')
    .eq('repair_job_id', repairJobId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Could not load evidence photos: ${error.message}`);
  }

  const rows = (data ?? []) as DbJobPhoto[];
  if (rows.length === 0) return [];

  const expiresAtIso = new Date(
    Date.now() + SIGNED_URL_TTL_SECONDS * 1000
  ).toISOString();

  const withUrls = await Promise.all(
    rows.map(async (row) => {
      const signedUrl = await createSignedEvidenceUrl(row.storage_path);
      const uploaderLabel = row.uploaded_by
        ? uploaderLookup?.[row.uploaded_by]
        : undefined;
      return mapDbPhotoToJobPhoto(row, signedUrl, expiresAtIso, uploaderLabel);
    })
  );

  return withUrls;
}

/**
 * Toggles whether an evidence photo appears on the customer tracking portal.
 * Enforced server-side by job_photos_update_owner RLS policy.
 */
export async function toggleCustomerVisibility(
  photoId: string,
  isVisible: boolean
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { error } = await supabase
    .from('job_photos')
    .update({ is_customer_visible: isVisible })
    .eq('id', photoId);

  if (error) {
    throw new Error(`Could not update photo visibility: ${error.message}`);
  }
}

/**
 * Deletes an evidence record from job_photos and removes its private object.
 * Deletes the DB row first so RLS denies unauthorized callers before touching storage.
 */
export async function deleteJobPhoto(
  photoId: string,
  storagePath: string
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured.');
  }

  const { error: dbError } = await supabase
    .from('job_photos')
    .delete()
    .eq('id', photoId);

  if (dbError) {
    throw new Error(`Could not delete evidence photo: ${dbError.message}`);
  }

  if (storagePath) {
    const { error: storageError } = await supabase.storage
      .from(EVIDENCE_BUCKET)
      .remove([storagePath]);
    if (storageError) {
      throw new Error(
        `Evidence record deleted, but file cleanup reported: ${storageError.message}`
      );
    }
  }
}

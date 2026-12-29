import { supabase } from '../lib/supabase';
import type {
  DbEstimateLineItem,
  DbJobApproval,
  DbJobTrackingToken,
} from '../types/database';
import type {
  EstimateItem,
  EstimateVersion,
  RepairStatus,
  TrackingPortalErrorCode,
  TrackingPortalPayload,
  TrackingTokenRecord,
} from '../types';
import { fromDbPhotoCategory } from '../utils/evidenceHelpers';
import {
  computeEstimateVersionTotal,
  generateRawTrackingToken,
  getNextEstimateVersion,
} from '../utils/trackingHelpers';
import {
  mapPaymentSummaryFromRpc,
  mapWarrantyFromRpc,
} from './phase6Service';

/**
 * Compute lowercase SHA-256 hex digest using the standard Web Crypto API.
 * Only hashes are stored inside job_tracking_tokens — raw tokens never touch the database.
 */
export async function hashTrackingToken(rawToken: string): Promise<string> {
  const bytes = new TextEncoder().encode(rawToken.trim());
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toDbLineItems(items: EstimateItem[]): DbEstimateLineItem[] {
  return items.map((item) => ({
    id: item.id,
    description: item.description.trim(),
    type: item.type,
    quantity: Math.max(1, Number(item.quantity) || 1),
    unit_price: Math.max(0, Number(item.unitPrice) || 0),
  }));
}

function fromDbLineItems(raw: unknown): EstimateItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((entry, idx) => {
    const obj = (entry ?? {}) as Record<string, unknown>;
    const typeVal = obj.type;
    const safeType: EstimateItem['type'] =
      typeVal === 'labor' || typeVal === 'diagnostic' ? typeVal : 'part';
    return {
      id: typeof obj.id === 'string' ? obj.id : `li-${idx + 1}`,
      description: typeof obj.description === 'string' ? obj.description : 'Repair item',
      type: safeType,
      quantity: Math.max(1, Number(obj.quantity) || 1),
      unitPrice: Math.max(0, Number(obj.unit_price ?? obj.unitPrice) || 0),
    };
  });
}

function mapTokenRow(row: DbJobTrackingToken): TrackingTokenRecord {
  return {
    id: row.id,
    jobId: row.repair_job_id,
    tokenHash: row.token_hash,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

function mapApprovalRow(row: DbJobApproval): EstimateVersion {
  return {
    id: row.id,
    jobId: row.repair_job_id,
    estimateVersion: row.estimate_version,
    lineItems: fromDbLineItems(row.line_items),
    estimatedAmount: Number(row.estimated_amount) || 0,
    decision: row.decision,
    customerNote: row.customer_note ?? undefined,
    decidedAt: row.decided_at ?? undefined,
    createdAt: row.created_at,
  };
}

export interface GeneratedTrackingLink {
  tokenId: string;
  rawToken: string;
  tokenHash: string;
  trackingPath: string;
  expiresAt: string;
}

/**
 * Generates a fresh 32-byte cryptographically random tracking link,
 * revokes any prior active tokens for the job, stores ONLY the SHA-256 hash
 * in `job_tracking_tokens`, and returns the raw token ONCE for sharing.
 */
export async function generateTrackingLink(
  businessId: string,
  repairJobId: string,
  expiresInDays = 30
): Promise<GeneratedTrackingLink> {
  if (!supabase) {
    throw new Error('Supabase is not configured in this environment.');
  }

  const rawToken = generateRawTrackingToken(32);
  const tokenHash = await hashTrackingToken(rawToken);
  const safeDays = Math.min(365, Math.max(1, Math.floor(expiresInDays)));
  const expiresAt = new Date(Date.now() + safeDays * 86_400_000).toISOString();
  const nowIso = new Date().toISOString();

  // Revoke any previously active tokens for this job so only the latest link works.
  await supabase
    .from('job_tracking_tokens')
    .update({ revoked_at: nowIso })
    .eq('business_id', businessId)
    .eq('repair_job_id', repairJobId)
    .is('revoked_at', null);

  const { data: userData } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from('job_tracking_tokens')
    .insert({
      business_id: businessId,
      repair_job_id: repairJobId,
      token_hash: tokenHash,
      expires_at: expiresAt,
      created_by: userData.user?.id ?? null,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to generate tracking link.');
  }

  return {
    tokenId: data.id,
    rawToken,
    tokenHash,
    trackingPath: `/track/${rawToken}`,
    expiresAt: data.expires_at,
  };
}

export async function revokeTrackingToken(tokenId: string): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase is not configured in this environment.');
  }
  const { error } = await supabase
    .from('job_tracking_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', tokenId);

  if (error) {
    throw new Error(error.message || 'Failed to revoke tracking link.');
  }
}

export async function listTrackingTokensForJob(
  repairJobId: string
): Promise<TrackingTokenRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('job_tracking_tokens')
    .select('*')
    .eq('repair_job_id', repairJobId)
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Failed to load tracking tokens.');
  }
  return (data ?? []).map(mapTokenRow);
}

/**
 * Inserts a new versioned estimate inside `job_approvals`, updates the parent
 * job's status to 'Awaiting Approval' & estimated_cost, and appends an audit
 * entry to `job_updates` without overwriting prior approved/rejected versions.
 */
export async function createEstimateVersion(
  businessId: string,
  repairJobId: string,
  lineItems: EstimateItem[],
  actorName = 'Shop Owner'
): Promise<EstimateVersion> {
  if (!supabase) {
    throw new Error('Supabase is not configured in this environment.');
  }

  const existing = await listEstimateVersionsForJob(repairJobId);
  const nextVersion = getNextEstimateVersion(existing);
  const totalAmount = computeEstimateVersionTotal(lineItems);

  const { data, error } = await supabase
    .from('job_approvals')
    .insert({
      business_id: businessId,
      repair_job_id: repairJobId,
      estimate_version: nextVersion,
      line_items: toDbLineItems(lineItems),
      estimated_amount: totalAmount,
      decision: 'pending',
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to create new estimate version.');
  }

  await supabase
    .from('repair_jobs')
    .update({ estimated_cost: totalAmount })
    .eq('business_id', businessId)
    .eq('id', repairJobId);

  await supabase.rpc('transition_repair_job_status', {
    p_job_id: repairJobId,
    p_new_status: 'Awaiting Approval',
    p_description: `Estimate v${nextVersion} (₹${totalAmount.toLocaleString('en-IN')}) sent for customer approval.`,
    p_updated_by_name: actorName,
    p_visible_to_customer: true,
  });

  return mapApprovalRow(data);
}

export async function listEstimateVersionsForJob(
  repairJobId: string
): Promise<EstimateVersion[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('job_approvals')
    .select('*')
    .eq('repair_job_id', repairJobId)
    .order('estimate_version', { ascending: false });

  if (error) {
    throw new Error(error.message || 'Failed to load estimate versions.');
  }
  return (data ?? []).map(mapApprovalRow);
}

export type FetchTrackingPortalResult =
  | { status: 'ok'; data: TrackingPortalPayload }
  | { status: TrackingPortalErrorCode | 'rpc_missing' };

/**
 * Fetches customer-safe repair details via the SECURITY DEFINER RPC
 * `get_tracking_portal_data(p_token)` and hydrates authorized evidence photo
 * signed URLs from the `get-public-evidence-urls` Edge Function.
 */
export async function fetchTrackingPortal(
  rawToken: string
): Promise<FetchTrackingPortalResult> {
  if (!supabase) {
    return { status: 'rpc_missing' };
  }

  const cleanToken = rawToken.trim();
  if (cleanToken.length < 8) {
    return { status: 'invalid' };
  }

  const { data, error } = await supabase.rpc('get_tracking_portal_data', {
    p_token: cleanToken,
  });

  if (error) {
    const errMsg = (error.message ?? '').toLowerCase();
    const isMissingFn =
      error.code === 'PGRST202' ||
      error.code === '42883' ||
      errMsg.includes('could not find the function') ||
      errMsg.includes('does not exist');
    if (isMissingFn) {
      return { status: 'rpc_missing' };
    }
    return { status: 'invalid' };
  }

  if (!data || typeof data !== 'object') {
    return { status: 'invalid' };
  }

  const rpcPayload = data as Record<string, unknown>;
  const status = rpcPayload.status;

  if (status === 'expired' || status === 'revoked' || status === 'invalid') {
    return { status };
  }
  if (status !== 'ok') {
    return { status: 'invalid' };
  }

  const biz = (rpcPayload.business ?? {}) as Record<string, unknown>;
  const job = (rpcPayload.job ?? {}) as Record<string, unknown>;
  const latestRaw = (rpcPayload.latest_approval ?? null) as Record<string, unknown> | null;
  const updatesRaw = Array.isArray(rpcPayload.updates) ? rpcPayload.updates : [];
  const photosRaw = Array.isArray(rpcPayload.photos) ? rpcPayload.photos : [];

  let signedUrlByPhotoId: Record<string, string> = {};
  if (photosRaw.length > 0) {
    try {
      const { data: fnData } = await supabase.functions.invoke<{
        status?: string;
        photos?: Array<{ id: string; signedUrl: string }>;
      }>('get-public-evidence-urls', {
        body: { token: cleanToken },
      });
      if (fnData?.photos && Array.isArray(fnData.photos)) {
        signedUrlByPhotoId = Object.fromEntries(
          fnData.photos.map((p) => [p.id, p.signedUrl])
        );
      }
    } catch {
      // Evidence metadata still renders safely even if signed URL Edge Function is offline.
    }
  }

  const latestApproval: EstimateVersion | null = latestRaw
    ? {
        id: String(latestRaw.id ?? ''),
        jobId: '',
        estimateVersion: Number(latestRaw.estimate_version) || 1,
        lineItems: fromDbLineItems(latestRaw.line_items),
        estimatedAmount: Number(latestRaw.estimated_amount) || 0,
        decision:
          latestRaw.decision === 'approved' || latestRaw.decision === 'rejected'
            ? latestRaw.decision
            : 'pending',
        customerNote:
          typeof latestRaw.customer_note === 'string'
            ? latestRaw.customer_note
            : undefined,
        decidedAt:
          typeof latestRaw.decided_at === 'string' ? latestRaw.decided_at : undefined,
        createdAt:
          typeof latestRaw.created_at === 'string'
            ? latestRaw.created_at
            : new Date().toISOString(),
      }
    : null;

  return {
    status: 'ok',
    data: {
      customerName:
        typeof rpcPayload.customer_name === 'string'
          ? rpcPayload.customer_name
          : undefined,
      business: {
        name: String(biz.name ?? 'RepairProof Service Center'),
        phone: String(biz.phone ?? ''),
        logoUrl: typeof biz.logo_url === 'string' ? biz.logo_url : null,
        address: String(biz.address_line ?? biz.address ?? ''),
        city: typeof biz.city === 'string' ? biz.city : undefined,
        state: typeof biz.state === 'string' ? biz.state : undefined,
        pincode: typeof biz.pincode === 'string' ? biz.pincode : undefined,
        latitude: typeof biz.latitude === 'number' ? biz.latitude : null,
        longitude: typeof biz.longitude === 'number' ? biz.longitude : null,
        googleMapsUrl:
          typeof biz.google_maps_url === 'string' ? biz.google_maps_url : null,
        gstNumber: typeof biz.gst_number === 'string' ? biz.gst_number : null,
        taxRatePercent: Number(biz.tax_rate_percent) || 0,
      },
      job: {
        repairNumber: String(job.repair_number ?? ''),
        deviceType: job.device_type === 'Laptop' ? 'Laptop' : 'Smartphone',
        deviceName: String(job.device_name ?? 'Device'),
        brand: String(job.brand ?? ''),
        model: String(job.model ?? ''),
        reportedIssue: String(job.reported_issue ?? ''),
        accessoriesReceived: Array.isArray(job.accessories_received)
          ? job.accessories_received.map(String)
          : [],
        status: (typeof job.status === 'string' ? job.status : 'Received') as RepairStatus,
        estimatedCost: Number(job.estimated_cost) || 0,
        finalCost: typeof job.final_cost === 'number' ? job.final_cost : null,
        expectedCompletionAt:
          typeof job.expected_completion_at === 'string'
            ? job.expected_completion_at
            : null,
        createdAt:
          typeof job.created_at === 'string'
            ? job.created_at
            : new Date().toISOString(),
        isWarrantyClaim: Boolean(job.is_warranty_claim),
      },
      latestApproval,
      updates: updatesRaw.map((u, idx) => {
        const entry = (u ?? {}) as Record<string, unknown>;
        return {
          id: typeof entry.id === 'string' ? entry.id : `upd-${idx}`,
          status: (typeof entry.status === 'string'
            ? entry.status
            : 'Received') as RepairStatus,
          note: String(entry.note ?? ''),
          createdAt:
            typeof entry.created_at === 'string'
              ? entry.created_at
              : new Date().toISOString(),
        };
      }),
      photos: photosRaw.map((p, idx) => {
        const entry = (p ?? {}) as Record<string, unknown>;
        const id = typeof entry.id === 'string' ? entry.id : `ph-${idx}`;
        return {
          id,
          category: fromDbPhotoCategory(String(entry.category ?? 'before')),
          description: String(entry.description ?? 'Bench evidence photo'),
          mimeType: typeof entry.mime_type === 'string' ? entry.mime_type : null,
          createdAt:
            typeof entry.created_at === 'string'
              ? entry.created_at
              : new Date().toISOString(),
          signedUrl: signedUrlByPhotoId[id],
        };
      }),
      paymentSummary: mapPaymentSummaryFromRpc(rpcPayload.payment_summary),
      warranty: mapWarrantyFromRpc(rpcPayload.warranty),
      review:
        rpcPayload.review && typeof rpcPayload.review === 'object'
          ? {
              id: String((rpcPayload.review as Record<string, unknown>).id ?? ''),
              rating: Number((rpcPayload.review as Record<string, unknown>).rating ?? 0),
              feedback:
                typeof (rpcPayload.review as Record<string, unknown>).feedback === 'string'
                  ? String((rpcPayload.review as Record<string, unknown>).feedback)
                  : null,
              customerDisplayName: String(
                (rpcPayload.review as Record<string, unknown>).customer_display_name ??
                  'Verified Customer'
              ),
              createdAt: String(
                (rpcPayload.review as Record<string, unknown>).created_at ??
                  new Date().toISOString()
              ),
            }
          : null,
      expiresAt:
        typeof rpcPayload.expires_at === 'string'
          ? rpcPayload.expires_at
          : new Date().toISOString(),
    },
  };
}

export interface SubmitDecisionResult {
  status:
    | 'ok'
    | 'invalid'
    | 'revoked'
    | 'expired'
    | 'stale_version'
    | 'already_decided'
    | 'no_estimate'
    | 'invalid_decision'
    | 'error';
  message?: string;
  decidedAt?: string;
  newJobStatus?: RepairStatus;
}

export async function submitEstimateDecision(
  rawToken: string,
  estimateVersion: number,
  decision: 'approved' | 'rejected',
  customerNote?: string
): Promise<SubmitDecisionResult> {
  if (!supabase) {
    return { status: 'error', message: 'Supabase is not configured.' };
  }

  const { data, error } = await supabase.rpc('submit_estimate_decision', {
    p_token: rawToken.trim(),
    p_estimate_version: estimateVersion,
    p_decision: decision,
    p_customer_note: customerNote?.trim() || null,
  });

  if (error || !data || typeof data !== 'object') {
    return {
      status: 'error',
      message: error?.message ?? 'Unable to record estimate decision.',
    };
  }

  const payload = data as Record<string, unknown>;
  return {
    status: (typeof payload.status === 'string'
      ? payload.status
      : 'error') as SubmitDecisionResult['status'],
    message: typeof payload.message === 'string' ? payload.message : undefined,
    decidedAt: typeof payload.decided_at === 'string' ? payload.decided_at : undefined,
    newJobStatus:
      typeof payload.new_job_status === 'string'
        ? (payload.new_job_status as RepairStatus)
        : undefined,
  };
}

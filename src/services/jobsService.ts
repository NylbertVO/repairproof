import { supabase } from '../lib/supabase';
import type { JobUpdate, RepairJob, RepairPriority, RepairStatus } from '../types';
import type { DbJobUpdate } from '../types/database';
import { mapDbJobUpdate, mapDbRepairJob, toDbPriority, type MapJobDefaults } from './mappers';

export interface CreateRepairJobPayload {
  customerId: string;
  technicianId: string | null;
  deviceType: RepairJob['deviceType'];
  deviceName: string;
  brand: string;
  model: string;
  serialOrImei: string;
  reportedIssue: string;
  physicalCondition: string;
  accessoriesReceived: string[];
  priority: RepairPriority;
  estimatedCost: number;
  expectedCompletionDate: string;
  actorName: string;
  isWarrantyClaim?: boolean;
  parentRepairJobId?: string | null;
  warrantyClaimReason?: string | null;
  initialAuditNote?: string;
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

export async function listRepairJobs(
  businessId: string,
  defaults: MapJobDefaults
): Promise<RepairJob[]> {
  const client = requireClient();

  const [jobsRes, updatesRes] = await Promise.all([
    client
      .from('repair_jobs')
      .select('*')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false }),
    client
      .from('job_updates')
      .select('*')
      .eq('business_id', businessId)
      .order('created_at', { ascending: false }),
  ]);

  if (jobsRes.error) {
    throw new Error(jobsRes.error.message);
  }
  if (updatesRes.error) {
    throw new Error(updatesRes.error.message);
  }

  const updatesByJob = new Map<string, DbJobUpdate[]>();
  for (const row of updatesRes.data ?? []) {
    const bucket = updatesByJob.get(row.repair_job_id) ?? [];
    bucket.push(row);
    updatesByJob.set(row.repair_job_id, bucket);
  }

  return (jobsRes.data ?? []).map((row) =>
    mapDbRepairJob(row, updatesByJob.get(row.id) ?? [], defaults)
  );
}

export async function createRepairJob(
  businessId: string,
  actorUserId: string | null,
  input: CreateRepairJobPayload,
  defaults: MapJobDefaults
): Promise<RepairJob> {
  const client = requireClient();

  const { data: repairNumber, error: numErr } = await client.rpc('generate_repair_number', {
    p_business_id: businessId,
  });

  if (numErr || !repairNumber) {
    throw new Error(numErr?.message ?? 'Could not generate repair number.');
  }

  const subtotal = Math.max(0, Math.round(input.estimatedCost));
  const gstAmount = Math.round((subtotal * defaults.defaultGstRate) / 100);
  const totalAmount = subtotal + gstAmount;

  const { data: jobRow, error: jobErr } = await client
    .from('repair_jobs')
    .insert({
      business_id: businessId,
      customer_id: input.customerId,
      assigned_technician_id: input.technicianId,
      repair_number: repairNumber,
      device_type: input.deviceType,
      device_name: input.deviceName.trim(),
      brand: input.brand.trim(),
      model: input.model.trim(),
      serial_number: input.serialOrImei.trim(),
      reported_issue: input.reportedIssue.trim(),
      physical_condition: input.physicalCondition.trim() || 'Logged as clean at intake.',
      accessories_received:
        input.accessoriesReceived.length > 0 ? input.accessoriesReceived : ['Device Only'],
      diagnosis: 'Pending bench inspection.',
      estimated_cost: totalAmount,
      status: 'Received',
      priority: toDbPriority(input.priority),
      expected_completion_at: input.expectedCompletionDate
        ? new Date(input.expectedCompletionDate).toISOString()
        : null,
      ...(input.isWarrantyClaim
        ? {
            is_warranty_claim: true,
            parent_repair_job_id: input.parentRepairJobId ?? null,
            warranty_claim_reason: input.warrantyClaimReason ?? null,
          }
        : {}),
    })
    .select('*')
    .single();

  if (jobErr) {
    throw new Error(jobErr.message);
  }

  const { data: updateRow, error: updErr } = await client
    .from('job_updates')
    .insert({
      business_id: businessId,
      repair_job_id: jobRow.id,
      updated_by: actorUserId,
      updated_by_name: input.actorName || 'Staff',
      old_status: null,
      new_status: 'Received',
      description:
        input.initialAuditNote?.trim() ||
        `Job created at intake counter (${input.priority} priority).`,
      visible_to_customer: true,
    })
    .select('*')
    .single();

  if (updErr) {
    throw new Error(updErr.message);
  }

  return mapDbRepairJob(jobRow, updateRow ? [updateRow] : [], defaults);
}

/**
 * Atomically transitions repair job status AND writes a timestamped job_updates entry
 * via the SECURITY DEFINER PostgreSQL RPC transition_repair_job_status.
 */
export async function transitionJobStatus(
  jobId: string,
  newStatus: RepairStatus,
  description: string,
  actorName: string,
  visibleToCustomer: boolean
): Promise<JobUpdate> {
  const client = requireClient();

  const { data: updatedJob, error } = await client.rpc('transition_repair_job_status', {
    p_job_id: jobId,
    p_new_status: newStatus,
    p_description: description.trim() || `Status updated to ${newStatus}.`,
    p_updated_by_name: actorName || 'Staff',
    p_visible_to_customer: visibleToCustomer,
  });

  if (error || !updatedJob) {
    throw new Error(error?.message ?? 'Failed to transition job status.');
  }

  const { data: latestUpdate, error: updErr } = await client
    .from('job_updates')
    .select('*')
    .eq('repair_job_id', jobId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single();

  if (updErr || !latestUpdate) {
    return {
      id: `upd-${Date.now()}`,
      jobId,
      status: newStatus,
      note: description.trim() || `Status updated to ${newStatus}.`,
      updatedBy: actorName || 'Staff',
      timestamp: new Date().toISOString(),
      visibleToCustomer,
    };
  }

  return mapDbJobUpdate(latestUpdate);
}

export async function updateJobTechnicianAssignment(
  businessId: string,
  jobId: string,
  technicianId: string | null
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('repair_jobs')
    .update({ assigned_technician_id: technicianId })
    .eq('business_id', businessId)
    .eq('id', jobId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function updateJobDiagnosisNotes(
  businessId: string,
  jobId: string,
  diagnosis: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('repair_jobs')
    .update({ diagnosis: diagnosis.trim() })
    .eq('business_id', businessId)
    .eq('id', jobId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function updateJobEstimatedCost(
  businessId: string,
  jobId: string,
  estimatedCost: number
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('repair_jobs')
    .update({ estimated_cost: Math.max(0, Math.round(estimatedCost)) })
    .eq('business_id', businessId)
    .eq('id', jobId);

  if (error) {
    throw new Error(error.message);
  }
}

import type { Customer, JobUpdate, RepairJob, RepairPriority, Technician } from '../types';
import type { DbCustomer, DbJobUpdate, DbPriority, DbRepairJob, DbTechnician } from '../types/database';
import { addDaysIso, generateTrackingToken } from '../utils/repairLogic';

/**
 * Map UI priority ('Normal') to PostgreSQL CHECK constraint ('Medium') and back.
 */
export function toDbPriority(priority: RepairPriority): DbPriority {
  return priority === 'Normal' ? 'Medium' : priority;
}

export function fromDbPriority(priority: DbPriority): RepairPriority {
  return priority === 'Medium' ? 'Normal' : priority;
}

export function mapDbCustomer(row: DbCustomer): Customer {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address || undefined,
    notes: row.notes || undefined,
    createdAt: row.created_at,
  };
}

export function mapDbTechnician(row: DbTechnician): Technician {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    specialty: row.specialization,
    active: row.is_active,
    joinedDate: row.created_at.slice(0, 10),
  };
}

export function mapDbJobUpdate(row: DbJobUpdate): JobUpdate {
  return {
    id: row.id,
    jobId: row.repair_job_id,
    status: row.new_status,
    note: row.description,
    updatedBy: row.updated_by_name || 'Staff',
    timestamp: row.created_at,
    visibleToCustomer: row.visible_to_customer,
  };
}

export interface MapJobDefaults {
  defaultGstRate: number;
  defaultWarrantyDays: number;
  warrantyTerms: string;
}

export function mapDbRepairJob(
  row: DbRepairJob,
  updates: DbJobUpdate[],
  defaults: MapJobDefaults
): RepairJob {
  const estimatedTotal = Number(row.estimated_cost ?? 0);
  const finalCost = row.final_cost !== null && row.final_cost !== undefined ? Number(row.final_cost) : undefined;
  const gstRate = defaults.defaultGstRate;
  const subtotal = gstRate > 0 ? Math.round(estimatedTotal / (1 + gstRate / 100)) : Math.round(estimatedTotal);
  const gstAmount = Math.max(0, Math.round(estimatedTotal) - subtotal);
  const repairId = row.repair_number;
  const createdAt = row.created_at || row.received_at;
  const warrantyStart = row.completed_at ?? createdAt;

  return {
    id: row.id,
    repairId,
    trackingToken: generateTrackingToken(repairId),
    customerId: row.customer_id,
    technicianId: row.assigned_technician_id,
    deviceType: row.device_type,
    deviceName: row.device_name,
    brand: row.brand,
    model: row.model,
    serialOrImei: row.serial_number,
    reportedIssue: row.reported_issue,
    diagnosisNotes: row.diagnosis || 'Pending bench inspection.',
    physicalCondition: row.physical_condition || 'Logged as clean at intake.',
    accessoriesReceived:
      Array.isArray(row.accessories_received) && row.accessories_received.length > 0
        ? row.accessories_received
        : ['Device Only'],
    status: row.status,
    priority: fromDbPriority(row.priority),
    estimatedCost: estimatedTotal,
    finalCost,
    expectedCompletionDate: row.expected_completion_at ? row.expected_completion_at.slice(0, 10) : createdAt.slice(0, 10),
    createdAt,
    updatedAt: updates[0]?.created_at ?? createdAt,
    completedAt: row.completed_at ?? undefined,
    approval: {
      id: `app-${row.id}`,
      jobId: row.id,
      status:
        row.status === 'Approved' ||
        row.status === 'In Progress' ||
        row.status === 'Quality Check' ||
        row.status === 'Ready for Pickup' ||
        row.status === 'Delivered'
          ? 'approved'
          : row.status === 'Cancelled'
            ? 'rejected'
            : 'pending',
      items:
        subtotal > 0
          ? [
              {
                id: `ei-${row.id}`,
                description: 'Estimated Repair Scope',
                type: 'labor',
                quantity: 1,
                unitPrice: subtotal,
              },
            ]
          : [],
      subtotal,
      gstRate,
      gstAmount,
      totalAmount: Math.round(estimatedTotal),
    },
    photos: [],
    updates: updates
      .slice()
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .map(mapDbJobUpdate),
    payments: [],
    warranty: {
      id: `war-${row.id}`,
      jobId: row.id,
      certificateNumber: `RPW-${repairId.replace(/^RP-/, '')}`,
      durationDays: defaults.defaultWarrantyDays,
      startDate: warrantyStart,
      endDate: addDaysIso(warrantyStart, defaults.defaultWarrantyDays),
      coverage: `${defaults.defaultWarrantyDays}-day warranty on installed replacement parts and service labor.`,
      exclusions: defaults.warrantyTerms,
      status:
        row.status === 'Delivered'
          ? 'active'
          : row.status === 'Cancelled'
            ? 'expired'
            : 'pending-delivery',
    },
    isWarrantyClaim: Boolean(row.is_warranty_claim),
    parentRepairJobId: row.parent_repair_job_id ?? null,
    warrantyClaimReason: row.warranty_claim_reason ?? null,
  };
}

/**
 * Strip special PostgREST filter characters when building safe `.or()` ilike patterns.
 */
export function sanitizeSearchQuery(raw: string): string {
  return raw.replace(/[,()*%"'\\]/g, '').trim().slice(0, 80);
}

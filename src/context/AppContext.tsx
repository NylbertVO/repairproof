import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  INITIAL_BUSINESS,
  INITIAL_CUSTOMERS,
  INITIAL_JOBS,
  INITIAL_TECHNICIANS,
} from '../data/mockData';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  createCustomer as dbCreateCustomer,
  listCustomers,
  updateCustomer as dbUpdateCustomer,
} from '../services/customersService';
import {
  createRepairJob as dbCreateRepairJob,
  listRepairJobs,
  transitionJobStatus,
  updateJobDiagnosisNotes,
  updateJobEstimatedCost,
  updateJobTechnicianAssignment,
} from '../services/jobsService';
import {
  createTechnician as dbCreateTechnician,
  listTechnicians,
  updateTechnician as dbUpdateTechnician,
} from '../services/techniciansService';
import {
  createEstimateVersion as dbCreateEstimateVersion,
  generateTrackingLink as dbGenerateTrackingLink,
  hashTrackingToken,
  revokeTrackingToken as dbRevokeTrackingToken,
} from '../services/trackingService';
import type {
  Business,
  Customer,
  EstimateItem,
  EstimateVersion,
  JobPhoto,
  PaymentMethod,
  PhotoCategory,
  RepairJob,
  RepairPriority,
  RepairStatus,
  Technician,
  TrackingTokenRecord,
  UserRole,
  Warranty,
} from '../types';
import {
  addDaysIso,
  calculateEstimateTotals,
  generateNextRepairId,
  generateTrackingToken,
} from '../utils/repairLogic';
import {
  computeEstimateVersionTotal,
  generateRawTrackingToken,
  getNextEstimateVersion,
} from '../utils/trackingHelpers';

const STORAGE_KEY = 'repairproof_phase2_workspace_data_v1';

interface PersistedState {
  business: Business;
  customers: Customer[];
  technicians: Technician[];
  jobs: RepairJob[];
}

export interface CreateJobInput {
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
  isWarrantyClaim?: boolean;
  parentRepairJobId?: string | null;
  warrantyClaimReason?: string | null;
  initialAuditNote?: string;
}

export interface CreateCustomerInput {
  name: string;
  phone: string;
  email: string;
  address?: string;
  notes?: string;
}

export interface UpdateCustomerInput {
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export interface CreateTechnicianInput {
  name: string;
  phone: string;
  email: string;
  specialty: string;
}

export interface UpdateTechnicianInput {
  name?: string;
  phone?: string;
  email?: string;
  specialty?: string;
  active?: boolean;
}

interface AppContextValue {
  business: Business;
  customers: Customer[];
  technicians: Technician[];
  jobs: RepairJob[];
  /** True when backed by live Supabase PostgreSQL rows for the active workspace */
  isLiveDatabase: boolean;
  dataLoading: boolean;
  dataError: string | null;
  refreshData: () => Promise<void>;
  /** Role derived strictly from verified Supabase business_members data via AuthContext. */
  currentRole: UserRole;
  activeActorName: string;
  createJob: (input: CreateJobInput) => Promise<RepairJob>;
  updateJobStatus: (jobId: string, status: RepairStatus, note: string, visibleToCustomer: boolean) => Promise<void>;
  updateJobTechnician: (jobId: string, technicianId: string | null) => Promise<void>;
  updateJobDiagnosis: (jobId: string, diagnosisNotes: string) => Promise<void>;
  addJobPhoto: (jobId: string, photo: { category: PhotoCategory; caption: string; url: string; visibleToCustomer: boolean; fileSizeBytes?: number | null; mimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | null }) => void;
  setJobPhotos: (jobId: string, photos: JobPhoto[]) => void;
  attachJobPhoto: (jobId: string, photo: JobPhoto) => void;
  togglePhotoVisibility: (jobId: string, photoId: string) => void;
  setPhotoVisibility: (jobId: string, photoId: string, visibleToCustomer: boolean) => void;
  removeJobPhoto: (jobId: string, photoId: string) => void;
  updateJobEstimate: (jobId: string, items: EstimateItem[], gstRate: number, sendToCustomer: boolean) => Promise<void>;
  createEstimateVersionEntry: (jobId: string, items: EstimateItem[]) => Promise<EstimateVersion>;
  setJobEstimateVersions: (jobId: string, versions: EstimateVersion[]) => void;
  setJobTrackingTokenRecords: (jobId: string, tokens: TrackingTokenRecord[]) => void;
  rotateJobTrackingToken: (jobId: string, expiresInDays?: number) => Promise<{ rawToken: string; expiresAt: string; tokenId: string }>;
  revokeJobTrackingToken: (jobId: string, tokenId?: string) => Promise<void>;
  respondToEstimate: (jobId: string, decision: 'approved' | 'rejected', customerName: string, note?: string) => void;
  recordPayment: (jobId: string, payment: { amount: number; method: PaymentMethod; referenceNumber?: string; note?: string }) => void;
  updateWarranty: (
    jobId: string,
    patch: Partial<Pick<Warranty, 'durationDays' | 'startDate' | 'endDate' | 'coverage' | 'exclusions' | 'status'>>
  ) => void;
  addCustomer: (input: CreateCustomerInput) => Promise<Customer>;
  updateCustomer: (customerId: string, input: UpdateCustomerInput) => Promise<Customer>;
  addTechnician: (input: CreateTechnicianInput) => Promise<Technician>;
  updateTechnician: (techId: string, input: UpdateTechnicianInput) => Promise<Technician>;
  toggleTechnicianActive: (techId: string) => Promise<void>;
  updateBusinessSettings: (patch: Partial<Business>) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadInitialState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (
        parsed.business &&
        Array.isArray(parsed.customers) &&
        Array.isArray(parsed.technicians) &&
        Array.isArray(parsed.jobs)
      ) {
        return {
          business: parsed.business,
          customers: parsed.customers,
          technicians: parsed.technicians,
          jobs: parsed.jobs,
        };
      }
    }
  } catch {
    // Ignore storage read errors and fall back to mockData seed
  }
  return {
    business: INITIAL_BUSINESS,
    customers: INITIAL_CUSTOMERS,
    technicians: INITIAL_TECHNICIANS,
    jobs: INITIAL_JOBS,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const { activeBusiness, role, user } = useAuth();
  const { showToast } = useToast();
  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [liveCustomers, setLiveCustomers] = useState<Customer[]>([]);
  const [liveTechnicians, setLiveTechnicians] = useState<Technician[]>([]);
  const [liveJobs, setLiveJobs] = useState<RepairJob[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const isLiveDatabase = Boolean(isSupabaseConfigured && activeBusiness?.id);

  // Persist local demo state only when not connected to live Supabase rows
  useEffect(() => {
    if (isLiveDatabase) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted browsers
    }
  }, [state, isLiveDatabase]);

  const mapDefaults = {
    defaultGstRate: state.business.defaultGstRate,
    defaultWarrantyDays: state.business.defaultWarrantyDays,
    warrantyTerms: state.business.warrantyTerms,
  };

  const refreshData = useCallback(async () => {
    if (!isLiveDatabase || !activeBusiness?.id) return;
    setDataLoading(true);
    setDataError(null);
    try {
      const [custRows, techRows, jobRows] = await Promise.all([
        listCustomers(activeBusiness.id),
        listTechnicians(activeBusiness.id),
        listRepairJobs(activeBusiness.id, {
          defaultGstRate: state.business.defaultGstRate,
          defaultWarrantyDays: state.business.defaultWarrantyDays,
          warrantyTerms: state.business.warrantyTerms,
        }),
      ]);
      setLiveCustomers(custRows);
      setLiveTechnicians(techRows);
      setLiveJobs(jobRows);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load workspace records.';
      setDataError(msg);
      showToast({
        variant: 'error',
        title: 'Could not sync workspace data',
        description: msg,
      });
    } finally {
      setDataLoading(false);
    }
  }, [
    isLiveDatabase,
    activeBusiness?.id,
    state.business.defaultGstRate,
    state.business.defaultWarrantyDays,
    state.business.warrantyTerms,
    showToast,
  ]);

  useEffect(() => {
    if (isLiveDatabase && activeBusiness?.id) {
      void refreshData();
    } else {
      setLiveCustomers([]);
      setLiveTechnicians([]);
      setLiveJobs([]);
      setDataError(null);
      setDataLoading(false);
    }
  }, [isLiveDatabase, activeBusiness?.id, refreshData]);

  // Verified role from Supabase business_members; default to lowest-privilege 'technician' if unset.
  const currentRole: UserRole = role === 'owner' ? 'owner' : 'technician';

  const metadataName =
    typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : null;

  const activeActorName = metadataName ?? user?.email ?? state.business.ownerName;

  const mergedBusiness: Business = activeBusiness
    ? {
        ...state.business,
        id: activeBusiness.id,
        name: activeBusiness.name,
        phone: activeBusiness.phone || state.business.phone,
        email: activeBusiness.email || state.business.email,
        address: activeBusiness.address || state.business.address,
        logoInitials:
          activeBusiness.name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((p) => p[0]?.toUpperCase() ?? '')
            .join('') || 'RP',
      }
    : state.business;

  const customers = isLiveDatabase ? liveCustomers : state.customers;
  const technicians = isLiveDatabase ? liveTechnicians : state.technicians;
  const jobs = isLiveDatabase ? liveJobs : state.jobs;

  const createJob = async (input: CreateJobInput): Promise<RepairJob> => {
    if (isLiveDatabase && activeBusiness?.id) {
      const created = await dbCreateRepairJob(
        activeBusiness.id,
        user?.id ?? null,
        { ...input, actorName: activeActorName },
        mapDefaults
      );
      setLiveJobs((prev) => [created, ...prev]);
      showToast({
        variant: 'success',
        title: `Created ${created.repairId}`,
        description: `${created.deviceName} logged and saved to workspace.`,
      });
      return created;
    }

    const now = new Date().toISOString();
    const repairId = generateNextRepairId(state.jobs, 2026);
    const id = `job-${Date.now()}`;
    const trackingToken = generateTrackingToken(repairId);
    const subtotal = Math.max(0, Math.round(input.estimatedCost));
    const gstRate = state.business.defaultGstRate;
    const gstAmount = Math.round((subtotal * gstRate) / 100);
    const totalAmount = subtotal + gstAmount;

    const newJob: RepairJob = {
      id,
      repairId,
      trackingToken,
      customerId: input.customerId,
      technicianId: input.technicianId,
      deviceType: input.deviceType,
      deviceName: input.deviceName.trim(),
      brand: input.brand.trim(),
      model: input.model.trim(),
      serialOrImei: input.serialOrImei.trim(),
      reportedIssue: input.reportedIssue.trim(),
      diagnosisNotes: 'Pending bench inspection.',
      physicalCondition: input.physicalCondition.trim() || 'Logged as clean at intake.',
      accessoriesReceived:
        input.accessoriesReceived.length > 0 ? input.accessoriesReceived : ['Device Only'],
      status: 'Received',
      priority: input.priority,
      estimatedCost: totalAmount,
      expectedCompletionDate: input.expectedCompletionDate,
      createdAt: now,
      updatedAt: now,
      approval: {
        id: `app-${Date.now()}`,
        jobId: id,
        status: 'pending',
        items:
          subtotal > 0
            ? [{ id: `ei-${Date.now()}`, description: 'Initial Estimated Repair Scope', type: 'labor', quantity: 1, unitPrice: subtotal }]
            : [],
        subtotal,
        gstRate,
        gstAmount,
        totalAmount,
      },
      photos: [],
      updates: [
        {
          id: `upd-${Date.now()}`,
          jobId: id,
          status: 'Received',
          note:
            input.initialAuditNote?.trim() ||
            `Job created at intake counter (${input.priority} priority).`,
          updatedBy: activeActorName,
          timestamp: now,
          visibleToCustomer: true,
        },
      ],
      payments: [],
      warranty: {
        id: `war-${Date.now()}`,
        jobId: id,
        certificateNumber: `RPW-${repairId.slice(3)}`,
        durationDays: state.business.defaultWarrantyDays,
        startDate: now,
        endDate: addDaysIso(now, state.business.defaultWarrantyDays),
        coverage: `${state.business.defaultWarrantyDays}-day warranty on installed replacement parts and service labor.`,
        exclusions: state.business.warrantyTerms,
        status: 'pending-delivery',
      },
      isWarrantyClaim: Boolean(input.isWarrantyClaim),
      parentRepairJobId: input.parentRepairJobId ?? null,
      warrantyClaimReason: input.warrantyClaimReason ?? null,
    };

    setState((prev) => ({ ...prev, jobs: [newJob, ...prev.jobs] }));
    showToast({
      variant: 'success',
      title: `Created ${newJob.repairId}`,
      description: `${newJob.deviceName} logged.`,
    });
    return newJob;
  };

  const updateJobStatus = async (
    jobId: string,
    status: RepairStatus,
    note: string,
    visibleToCustomer: boolean
  ): Promise<void> => {
    if (isLiveDatabase) {
      const updateEntry = await transitionJobStatus(
        jobId,
        status,
        note,
        activeActorName,
        visibleToCustomer
      );
      const now = updateEntry.timestamp;
      setLiveJobs((prev) =>
        prev.map((job) => {
          if (job.id !== jobId) return job;
          const isDone = status === 'Delivered' || status === 'Ready for Pickup';
          const nextWarranty =
            status === 'Delivered'
              ? {
                  ...job.warranty,
                  startDate: now,
                  endDate: addDaysIso(now, job.warranty.durationDays || state.business.defaultWarrantyDays),
                  status: 'active' as const,
                }
              : status === 'Cancelled'
                ? { ...job.warranty, status: 'expired' as const }
                : job.warranty;
          return {
            ...job,
            status,
            updatedAt: now,
            completedAt: isDone ? job.completedAt ?? now : job.completedAt,
            warranty: nextWarranty,
            updates: [...job.updates, updateEntry],
          };
        })
      );
      showToast({
        variant: 'success',
        title: `Status updated to ${status}`,
        description: 'Timestamped entry logged to job timeline.',
      });
      return;
    }

    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) => {
        if (job.id !== jobId) return job;
        const isDone = status === 'Delivered' || status === 'Ready for Pickup';
        const nextWarranty =
          status === 'Delivered'
            ? {
                ...job.warranty,
                startDate: now,
                endDate: addDaysIso(now, job.warranty.durationDays || prev.business.defaultWarrantyDays),
                status: 'active' as const,
              }
            : status === 'Cancelled'
              ? { ...job.warranty, status: 'expired' as const }
              : job.warranty;
        return {
          ...job,
          status,
          updatedAt: now,
          completedAt: isDone ? job.completedAt ?? now : job.completedAt,
          warranty: nextWarranty,
          updates: [
            ...job.updates,
            {
              id: `upd-${Date.now()}`,
              jobId,
              status,
              note: note.trim() || `Status updated to ${status}.`,
              updatedBy: activeActorName,
              timestamp: now,
              visibleToCustomer,
            },
          ],
        };
      }),
    }));
    showToast({
      variant: 'success',
      title: `Status updated to ${status}`,
      description: 'Timeline entry added.',
    });
  };

  const updateJobTechnician = async (jobId: string, technicianId: string | null): Promise<void> => {
    if (isLiveDatabase && activeBusiness?.id) {
      await updateJobTechnicianAssignment(activeBusiness.id, jobId, technicianId);
      const now = new Date().toISOString();
      setLiveJobs((prev) =>
        prev.map((job) =>
          job.id === jobId ? { ...job, technicianId, updatedAt: now } : job
        )
      );
      showToast({
        variant: 'info',
        title: technicianId ? 'Technician assigned' : 'Job set to unassigned',
      });
      return;
    }

    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) =>
        job.id === jobId ? { ...job, technicianId, updatedAt: now } : job
      ),
    }));
    showToast({
      variant: 'info',
      title: technicianId ? 'Technician assigned' : 'Job set to unassigned',
    });
  };

  const updateJobDiagnosis = async (jobId: string, diagnosisNotes: string): Promise<void> => {
    if (isLiveDatabase && activeBusiness?.id) {
      await updateJobDiagnosisNotes(activeBusiness.id, jobId, diagnosisNotes);
      const now = new Date().toISOString();
      setLiveJobs((prev) =>
        prev.map((job) =>
          job.id === jobId ? { ...job, diagnosisNotes, updatedAt: now } : job
        )
      );
      showToast({ variant: 'success', title: 'Diagnosis notes saved' });
      return;
    }

    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) =>
        job.id === jobId ? { ...job, diagnosisNotes, updatedAt: now } : job
      ),
    }));
    showToast({ variant: 'success', title: 'Diagnosis notes saved' });
  };

  const addJobPhoto = (
    jobId: string,
    photo: {
      category: PhotoCategory;
      caption: string;
      url: string;
      visibleToCustomer: boolean;
      fileSizeBytes?: number | null;
      mimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | null;
    }
  ) => {
    const now = new Date().toISOString();
    const newPhoto: JobPhoto = {
      id: `ph-${Date.now()}`,
      jobId,
      category: photo.category,
      caption: photo.caption.trim() || `${photo.category} documentation`,
      url: photo.url,
      uploadedBy: activeActorName,
      uploadedAt: now,
      visibleToCustomer: photo.visibleToCustomer,
      fileSizeBytes: photo.fileSizeBytes ?? null,
      mimeType: photo.mimeType ?? null,
    };
    const updater = (list: RepairJob[]) =>
      list.map((job) =>
        job.id === jobId ? { ...job, updatedAt: now, photos: [newPhoto, ...job.photos] } : job
      );
    if (isLiveDatabase) {
      setLiveJobs(updater);
    } else {
      setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
    }
    showToast({ variant: 'success', title: 'Evidence card logged' });
  };

  const setJobPhotos = useCallback(
    (jobId: string, photos: JobPhoto[]) => {
      const updater = (list: RepairJob[]) =>
        list.map((job) => (job.id === jobId ? { ...job, photos } : job));
      if (isLiveDatabase) {
        setLiveJobs(updater);
      } else {
        setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
      }
    },
    [isLiveDatabase]
  );

  const attachJobPhoto = useCallback(
    (jobId: string, photo: JobPhoto) => {
      const updater = (list: RepairJob[]) =>
        list.map((job) =>
          job.id === jobId
            ? {
                ...job,
                updatedAt: photo.uploadedAt,
                photos: [photo, ...job.photos.filter((p) => p.id !== photo.id)],
              }
            : job
        );
      if (isLiveDatabase) {
        setLiveJobs(updater);
      } else {
        setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
      }
    },
    [isLiveDatabase]
  );

  const setPhotoVisibility = useCallback(
    (jobId: string, photoId: string, visibleToCustomer: boolean) => {
      const updater = (list: RepairJob[]) =>
        list.map((job) =>
          job.id === jobId
            ? {
                ...job,
                photos: job.photos.map((p) =>
                  p.id === photoId ? { ...p, visibleToCustomer } : p
                ),
              }
            : job
        );
      if (isLiveDatabase) {
        setLiveJobs(updater);
      } else {
        setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
      }
    },
    [isLiveDatabase]
  );

  const togglePhotoVisibility = (jobId: string, photoId: string) => {
    const targetJob = jobs.find((j) => j.id === jobId);
    const targetPhoto = targetJob?.photos.find((p) => p.id === photoId);
    if (!targetPhoto) return;
    setPhotoVisibility(jobId, photoId, !targetPhoto.visibleToCustomer);
  };

  const removeJobPhoto = useCallback(
    (jobId: string, photoId: string) => {
      const updater = (list: RepairJob[]) =>
        list.map((job) =>
          job.id === jobId
            ? { ...job, photos: job.photos.filter((p) => p.id !== photoId) }
            : job
        );
      if (isLiveDatabase) {
        setLiveJobs(updater);
      } else {
        setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
      }
    },
    [isLiveDatabase]
  );

  const updateJobEstimate = async (
    jobId: string,
    items: EstimateItem[],
    gstRate: number,
    sendToCustomer: boolean
  ): Promise<void> => {
    const { subtotal, gstAmount, totalAmount } = calculateEstimateTotals(items, gstRate);
    if (isLiveDatabase && activeBusiness?.id) {
      await updateJobEstimatedCost(activeBusiness.id, jobId, totalAmount);
      let newUpdate: RepairJob['updates'][number] | null = null;
      if (sendToCustomer) {
        newUpdate = await transitionJobStatus(
          jobId,
          'Awaiting Approval',
          `Updated itemized estimate (₹${totalAmount.toLocaleString('en-IN')}) shared on tracking link.`,
          activeActorName,
          true
        );
      }
      const now = new Date().toISOString();
      setLiveJobs((prev) =>
        prev.map((job) => {
          if (job.id !== jobId) return job;
          return {
            ...job,
            status: sendToCustomer ? 'Awaiting Approval' : job.status,
            estimatedCost: totalAmount,
            updatedAt: now,
            approval: {
              ...job.approval,
              status: sendToCustomer ? 'pending' : job.approval.status,
              items,
              subtotal,
              gstRate,
              gstAmount,
              totalAmount,
              sentAt: sendToCustomer ? now : job.approval.sentAt,
            },
            updates: newUpdate ? [...job.updates, newUpdate] : job.updates,
          };
        })
      );
      showToast({
        variant: 'success',
        title: sendToCustomer ? 'Estimate sent for approval' : 'Estimate draft saved',
      });
      return;
    }

    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) => {
        if (job.id !== jobId) return job;
        const nextStatus: RepairStatus = sendToCustomer ? 'Awaiting Approval' : job.status;
        const nextUpdates = sendToCustomer
          ? [
              ...job.updates,
              {
                id: `upd-${Date.now()}`,
                jobId,
                status: 'Estimate Sent' as RepairStatus,
                note: `Updated itemized estimate (₹${totalAmount.toLocaleString('en-IN')}) shared on tracking link.`,
                updatedBy: activeActorName,
                timestamp: now,
                visibleToCustomer: true,
              },
            ]
          : job.updates;
        return {
          ...job,
          status: nextStatus,
          estimatedCost: totalAmount,
          updatedAt: now,
          approval: {
            ...job.approval,
            status: sendToCustomer ? 'pending' : job.approval.status,
            items,
            subtotal,
            gstRate,
            gstAmount,
            totalAmount,
            sentAt: sendToCustomer ? now : job.approval.sentAt,
          },
          updates: nextUpdates,
        };
      }),
    }));
    showToast({
      variant: 'success',
      title: sendToCustomer ? 'Estimate sent for approval' : 'Estimate draft saved',
    });
  };

  const setJobEstimateVersions = useCallback(
    (jobId: string, versions: EstimateVersion[]) => {
      const updater = (list: RepairJob[]) =>
        list.map((job) => (job.id === jobId ? { ...job, estimateVersions: versions } : job));
      if (isLiveDatabase) {
        setLiveJobs(updater);
      } else {
        setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
      }
    },
    [isLiveDatabase]
  );

  const setJobTrackingTokenRecords = useCallback(
    (jobId: string, tokens: TrackingTokenRecord[]) => {
      const updater = (list: RepairJob[]) =>
        list.map((job) => (job.id === jobId ? { ...job, trackingTokenRecords: tokens } : job));
      if (isLiveDatabase) {
        setLiveJobs(updater);
      } else {
        setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
      }
    },
    [isLiveDatabase]
  );

  const createEstimateVersionEntry = async (
    jobId: string,
    items: EstimateItem[]
  ): Promise<EstimateVersion> => {
    const cleaned = items.filter((i) => i.description.trim().length > 0);
    if (cleaned.length === 0) {
      throw new Error('Add at least one line item before sending an estimate.');
    }
    const totalAmount = computeEstimateVersionTotal(cleaned);

    if (isLiveDatabase && activeBusiness?.id) {
      const created = await dbCreateEstimateVersion(
        activeBusiness.id,
        jobId,
        cleaned,
        activeActorName
      );
      const now = created.createdAt;
      setLiveJobs((prev) =>
        prev.map((job) => {
          if (job.id !== jobId) return job;
          const nextVersions = [created, ...(job.estimateVersions ?? [])];
          return {
            ...job,
            status: 'Awaiting Approval',
            estimatedCost: totalAmount,
            updatedAt: now,
            approval: {
              ...job.approval,
              status: 'pending',
              items: cleaned,
              subtotal: totalAmount,
              gstRate: 0,
              gstAmount: 0,
              totalAmount,
              sentAt: now,
              respondedAt: undefined,
              customerNote: undefined,
            },
            estimateVersions: nextVersions,
            updates: [
              ...job.updates,
              {
                id: `upd-${Date.now()}`,
                jobId,
                status: 'Awaiting Approval',
                note: `Estimate v${created.estimateVersion} (₹${totalAmount.toLocaleString('en-IN')}) sent for customer approval.`,
                updatedBy: activeActorName,
                timestamp: now,
                visibleToCustomer: true,
              },
            ],
          };
        })
      );
      showToast({
        variant: 'success',
        title: `Estimate v${created.estimateVersion} sent`,
        description: 'Previous versions preserved in audit history.',
      });
      return created;
    }

    const now = new Date().toISOString();
    let createdVersion: EstimateVersion | null = null;
    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) => {
        if (job.id !== jobId) return job;
        const seededExisting: EstimateVersion[] =
          job.estimateVersions && job.estimateVersions.length > 0
            ? job.estimateVersions
            : job.approval.items.length > 0
              ? [
                  {
                    id: `${job.id}-v1`,
                    jobId: job.id,
                    estimateVersion: 1,
                    lineItems: job.approval.items,
                    estimatedAmount: job.approval.totalAmount || computeEstimateVersionTotal(job.approval.items),
                    decision: job.approval.status,
                    customerNote: job.approval.customerNote,
                    decidedAt: job.approval.respondedAt,
                    createdAt: job.approval.sentAt ?? job.createdAt,
                  },
                ]
              : [];
        const nextVerNum = getNextEstimateVersion(seededExisting);
        createdVersion = {
          id: `estv-${Date.now()}`,
          jobId,
          estimateVersion: nextVerNum,
          lineItems: cleaned,
          estimatedAmount: totalAmount,
          decision: 'pending',
          createdAt: now,
        };
        return {
          ...job,
          status: 'Awaiting Approval',
          estimatedCost: totalAmount,
          updatedAt: now,
          approval: {
            ...job.approval,
            status: 'pending',
            items: cleaned,
            subtotal: totalAmount,
            gstRate: 0,
            gstAmount: 0,
            totalAmount,
            sentAt: now,
            respondedAt: undefined,
            customerNote: undefined,
          },
          estimateVersions: [createdVersion, ...seededExisting],
          updates: [
            ...job.updates,
            {
              id: `upd-${Date.now()}`,
              jobId,
              status: 'Awaiting Approval',
              note: `Estimate v${nextVerNum} (₹${totalAmount.toLocaleString('en-IN')}) sent for customer approval.`,
              updatedBy: activeActorName,
              timestamp: now,
              visibleToCustomer: true,
            },
          ],
        };
      }),
    }));

    const finalVersion: EstimateVersion = createdVersion ?? {
      id: `estv-${Date.now()}`,
      jobId,
      estimateVersion: 1,
      lineItems: cleaned,
      estimatedAmount: totalAmount,
      decision: 'pending',
      createdAt: now,
    };
    showToast({
      variant: 'success',
      title: `Estimate v${finalVersion.estimateVersion} sent`,
      description: 'Previous versions preserved in audit history.',
    });
    return finalVersion;
  };

  const rotateJobTrackingToken = async (
    jobId: string,
    expiresInDays = 30
  ): Promise<{ rawToken: string; expiresAt: string; tokenId: string }> => {
    if (isLiveDatabase && activeBusiness?.id) {
      const generated = await dbGenerateTrackingLink(
        activeBusiness.id,
        jobId,
        expiresInDays
      );
      const nowIso = new Date().toISOString();
      const newRecord: TrackingTokenRecord = {
        id: generated.tokenId,
        jobId,
        tokenHash: generated.tokenHash,
        expiresAt: generated.expiresAt,
        revokedAt: null,
        createdAt: nowIso,
      };
      setLiveJobs((prev) =>
        prev.map((job) => {
          if (job.id !== jobId) return job;
          const revokedPrior = (job.trackingTokenRecords ?? []).map((t) =>
            t.revokedAt ? t : { ...t, revokedAt: nowIso }
          );
          return {
            ...job,
            trackingToken: generated.rawToken,
            updatedAt: nowIso,
            trackingTokenRecords: [newRecord, ...revokedPrior],
          };
        })
      );
      showToast({
        variant: 'success',
        title: 'New tracking link generated',
        description: 'Prior active links have been revoked immediately.',
      });
      return {
        rawToken: generated.rawToken,
        expiresAt: generated.expiresAt,
        tokenId: generated.tokenId,
      };
    }

    const rawToken = generateRawTrackingToken(32);
    const tokenHash = await hashTrackingToken(rawToken);
    const safeDays = Math.min(365, Math.max(1, Math.floor(expiresInDays)));
    const nowIso = new Date().toISOString();
    const expiresAt = new Date(Date.now() + safeDays * 86_400_000).toISOString();
    const tokenId = `tok-${Date.now()}`;
    const newRecord: TrackingTokenRecord = {
      id: tokenId,
      jobId,
      tokenHash,
      expiresAt,
      revokedAt: null,
      createdAt: nowIso,
      rawTokenPreview: `${rawToken.slice(0, 6)}…${rawToken.slice(-4)}`,
    };

    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) => {
        if (job.id !== jobId) return job;
        const prior = (job.trackingTokenRecords ?? []).map((t) =>
          t.revokedAt ? t : { ...t, revokedAt: nowIso }
        );
        return {
          ...job,
          trackingToken: rawToken,
          updatedAt: nowIso,
          trackingTokenRecords: [newRecord, ...prior],
        };
      }),
    }));
    showToast({
      variant: 'success',
      title: 'New tracking link generated',
      description: 'Prior active links have been revoked.',
    });
    return { rawToken, expiresAt, tokenId };
  };

  const revokeJobTrackingToken = async (
    jobId: string,
    tokenId?: string
  ): Promise<void> => {
    const nowIso = new Date().toISOString();
    if (isLiveDatabase && tokenId) {
      await dbRevokeTrackingToken(tokenId);
      setLiveJobs((prev) =>
        prev.map((job) =>
          job.id === jobId
            ? {
                ...job,
                updatedAt: nowIso,
                trackingTokenRecords: (job.trackingTokenRecords ?? []).map((t) =>
                  t.id === tokenId ? { ...t, revokedAt: nowIso } : t
                ),
              }
            : job
        )
      );
      showToast({
        variant: 'warning',
        title: 'Tracking link revoked',
        description: 'Customers can no longer access the job with that link.',
      });
      return;
    }

    setState((prev) => ({
      ...prev,
      jobs: prev.jobs.map((job) => {
        if (job.id !== jobId) return job;
        const records = job.trackingTokenRecords ?? [];
        const updatedRecords =
          records.length > 0
            ? records.map((t) =>
                !tokenId || t.id === tokenId ? { ...t, revokedAt: nowIso } : t
              )
            : [
                {
                  id: `tok-rev-${Date.now()}`,
                  jobId,
                  tokenHash: 'revoked-local-token',
                  expiresAt: addDaysIso(nowIso, 30),
                  revokedAt: nowIso,
                  createdAt: job.createdAt,
                },
              ];
        return {
          ...job,
          updatedAt: nowIso,
          trackingTokenRecords: updatedRecords,
        };
      }),
    }));
    showToast({
      variant: 'warning',
      title: 'Tracking link revoked',
      description: 'Customers can no longer access the job with that link.',
    });
  };

  const respondToEstimate = (
    jobId: string,
    decision: 'approved' | 'rejected',
    customerName: string,
    note?: string
  ) => {
    const now = new Date().toISOString();
    const updater = (list: RepairJob[]) =>
      list.map((job) => {
        if (job.id !== jobId) return job;
        const nextStatus: RepairStatus = decision === 'approved' ? 'Approved' : 'Cancelled';
        const cleanNote = note?.trim() || undefined;
        const updatedVersions =
          job.estimateVersions && job.estimateVersions.length > 0
            ? job.estimateVersions.map((v, idx) =>
                idx === 0
                  ? {
                      ...v,
                      decision,
                      decidedAt: now,
                      customerNote: cleanNote,
                    }
                  : v
              )
            : undefined;
        return {
          ...job,
          status: nextStatus,
          updatedAt: now,
          approval: {
            ...job.approval,
            status: decision,
            respondedAt: now,
            approvedByName: customerName,
            customerNote: cleanNote,
          },
          ...(updatedVersions ? { estimateVersions: updatedVersions } : {}),
          warranty:
            decision === 'rejected'
              ? { ...job.warranty, status: 'expired' as const }
              : job.warranty,
          updates: [
            ...job.updates,
            {
              id: `upd-${Date.now()}`,
              jobId,
              status: nextStatus,
              note:
                decision === 'approved'
                  ? `Estimate approved by ${customerName}${cleanNote ? ` — "${cleanNote}"` : ''}.`
                  : `Estimate declined by ${customerName}${cleanNote ? ` — "${cleanNote}"` : ''}.`,
              updatedBy: 'Customer Portal',
              timestamp: now,
              visibleToCustomer: true,
            },
          ],
        };
      });
    if (isLiveDatabase) {
      setLiveJobs(updater);
    } else {
      setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
    }
    showToast({
      variant: decision === 'approved' ? 'success' : 'warning',
      title: decision === 'approved' ? 'Estimate approved' : 'Estimate declined',
    });
  };

  const recordPayment = (
    jobId: string,
    payment: { amount: number; method: PaymentMethod; referenceNumber?: string; note?: string }
  ) => {
    const now = new Date().toISOString();
    const updater = (list: RepairJob[]) =>
      list.map((job) => {
        if (job.id !== jobId) return job;
        return {
          ...job,
          updatedAt: now,
          payments: [
            ...job.payments,
            {
              id: `pay-${Date.now()}`,
              jobId,
              amount: Math.max(0, payment.amount),
              method: payment.method,
              referenceNumber: payment.referenceNumber?.trim() || undefined,
              paidAt: now,
              recordedBy: activeActorName,
              note: payment.note?.trim() || undefined,
            },
          ],
        };
      });
    if (isLiveDatabase) {
      setLiveJobs(updater);
    } else {
      setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
    }
    showToast({
      variant: 'success',
      title: `Payment recorded (${payment.method})`,
    });
  };

  const updateWarranty = (
    jobId: string,
    patch: Partial<Pick<Warranty, 'durationDays' | 'startDate' | 'endDate' | 'coverage' | 'exclusions' | 'status'>>
  ) => {
    const now = new Date().toISOString();
    const updater = (list: RepairJob[]) =>
      list.map((job) => {
        if (job.id !== jobId) return job;
        const duration = patch.durationDays ?? job.warranty.durationDays;
        const startDate = patch.startDate ?? job.warranty.startDate;
        return {
          ...job,
          updatedAt: now,
          warranty: {
            ...job.warranty,
            ...patch,
            startDate,
            durationDays: duration,
            endDate: patch.endDate ?? addDaysIso(startDate, duration),
          },
        };
      });
    if (isLiveDatabase) {
      setLiveJobs(updater);
    } else {
      setState((prev) => ({ ...prev, jobs: updater(prev.jobs) }));
    }
    showToast({ variant: 'success', title: 'Warranty details updated' });
  };

  const addCustomer = async (input: CreateCustomerInput): Promise<Customer> => {
    if (isLiveDatabase && activeBusiness?.id) {
      const created = await dbCreateCustomer(activeBusiness.id, input);
      setLiveCustomers((prev) => [created, ...prev]);
      showToast({
        variant: 'success',
        title: 'Customer added',
        description: `${created.name} saved to workspace.`,
      });
      return created;
    }

    const newCustomer: Customer = {
      id: `cust-${Date.now()}`,
      name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      address: input.address?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, customers: [newCustomer, ...prev.customers] }));
    showToast({ variant: 'success', title: 'Customer added', description: newCustomer.name });
    return newCustomer;
  };

  const updateCustomer = async (
    customerId: string,
    input: UpdateCustomerInput
  ): Promise<Customer> => {
    if (isLiveDatabase && activeBusiness?.id) {
      const updated = await dbUpdateCustomer(activeBusiness.id, customerId, input);
      setLiveCustomers((prev) => prev.map((c) => (c.id === customerId ? updated : c)));
      showToast({ variant: 'success', title: 'Customer updated', description: updated.name });
      return updated;
    }

    let updatedCustomer: Customer | null = null;
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => {
        if (c.id !== customerId) return c;
        updatedCustomer = {
          ...c,
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
          ...(input.email !== undefined ? { email: input.email.trim() } : {}),
          ...(input.address !== undefined ? { address: input.address.trim() || undefined } : {}),
          ...(input.notes !== undefined ? { notes: input.notes.trim() || undefined } : {}),
        };
        return updatedCustomer;
      }),
    }));
    showToast({ variant: 'success', title: 'Customer updated' });
    return (
      updatedCustomer ??
      customers.find((c) => c.id === customerId) ?? {
        id: customerId,
        name: input.name ?? '',
        phone: input.phone ?? '',
        email: input.email ?? '',
        createdAt: new Date().toISOString(),
      }
    );
  };

  const addTechnician = async (input: CreateTechnicianInput): Promise<Technician> => {
    if (isLiveDatabase && activeBusiness?.id) {
      const created = await dbCreateTechnician(activeBusiness.id, input);
      setLiveTechnicians((prev) => [...prev, created]);
      showToast({
        variant: 'success',
        title: 'Technician added',
        description: `${created.name} added to team.`,
      });
      return created;
    }

    const newTech: Technician = {
      id: `tech-${Date.now()}`,
      name: input.name.trim(),
      phone: input.phone.trim(),
      email: input.email.trim(),
      specialty: input.specialty.trim() || 'General Device Diagnostics',
      active: true,
      joinedDate: new Date().toISOString().slice(0, 10),
    };
    setState((prev) => ({ ...prev, technicians: [...prev.technicians, newTech] }));
    showToast({ variant: 'success', title: 'Technician added', description: newTech.name });
    return newTech;
  };

  const updateTechnician = async (
    techId: string,
    input: UpdateTechnicianInput
  ): Promise<Technician> => {
    if (isLiveDatabase && activeBusiness?.id) {
      const updated = await dbUpdateTechnician(activeBusiness.id, techId, {
        name: input.name,
        phone: input.phone,
        email: input.email,
        specialty: input.specialty,
        isActive: input.active,
      });
      setLiveTechnicians((prev) => prev.map((t) => (t.id === techId ? updated : t)));
      showToast({ variant: 'success', title: 'Technician updated', description: updated.name });
      return updated;
    }

    let updatedTech: Technician | null = null;
    setState((prev) => ({
      ...prev,
      technicians: prev.technicians.map((t) => {
        if (t.id !== techId) return t;
        updatedTech = {
          ...t,
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
          ...(input.email !== undefined ? { email: input.email.trim() } : {}),
          ...(input.specialty !== undefined ? { specialty: input.specialty.trim() } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
        };
        return updatedTech;
      }),
    }));
    showToast({ variant: 'success', title: 'Technician updated' });
    return (
      updatedTech ??
      technicians.find((t) => t.id === techId) ?? {
        id: techId,
        name: input.name ?? '',
        phone: input.phone ?? '',
        email: input.email ?? '',
        specialty: input.specialty ?? '',
        active: input.active ?? true,
        joinedDate: new Date().toISOString().slice(0, 10),
      }
    );
  };

  const toggleTechnicianActive = async (techId: string): Promise<void> => {
    const existing = technicians.find((t) => t.id === techId);
    if (!existing) return;
    await updateTechnician(techId, { active: !existing.active });
  };

  const updateBusinessSettings = (patch: Partial<Business>) => {
    setState((prev) => ({
      ...prev,
      business: { ...prev.business, ...patch },
    }));
    showToast({ variant: 'success', title: 'Business settings saved' });
  };

  const resetDemoData = () => {
    const fresh: PersistedState = {
      business: INITIAL_BUSINESS,
      customers: INITIAL_CUSTOMERS,
      technicians: INITIAL_TECHNICIANS,
      jobs: INITIAL_JOBS,
    };
    setState(fresh);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore storage errors
    }
    showToast({ variant: 'info', title: 'Demo data reset' });
  };

  return (
    <AppContext.Provider
      value={{
        business: mergedBusiness,
        customers,
        technicians,
        jobs,
        isLiveDatabase,
        dataLoading,
        dataError,
        refreshData,
        currentRole,
        activeActorName,
        createJob,
        updateJobStatus,
        updateJobTechnician,
        updateJobDiagnosis,
        addJobPhoto,
        setJobPhotos,
        attachJobPhoto,
        togglePhotoVisibility,
        setPhotoVisibility,
        removeJobPhoto,
        updateJobEstimate,
        createEstimateVersionEntry,
        setJobEstimateVersions,
        setJobTrackingTokenRecords,
        rotateJobTrackingToken,
        revokeJobTrackingToken,
        respondToEstimate,
        recordPayment,
        updateWarranty,
        addCustomer,
        updateCustomer,
        addTechnician,
        updateTechnician,
        toggleTechnicianActive,
        updateBusinessSettings,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppState(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppState must be used within AppProvider');
  }
  return ctx;
}

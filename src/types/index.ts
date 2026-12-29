export type UserRole = 'owner' | 'technician';

export type RepairStatus =
  | 'Received'
  | 'Inspection Pending'
  | 'Diagnosed'
  | 'Estimate Sent'
  | 'Awaiting Approval'
  | 'Approved'
  | 'In Progress'
  | 'Waiting for Parts'
  | 'Quality Check'
  | 'Ready for Pickup'
  | 'Delivered'
  | 'Cancelled';

export const ALL_REPAIR_STATUSES: RepairStatus[] = [
  'Received',
  'Inspection Pending',
  'Diagnosed',
  'Estimate Sent',
  'Awaiting Approval',
  'Approved',
  'In Progress',
  'Waiting for Parts',
  'Quality Check',
  'Ready for Pickup',
  'Delivered',
  'Cancelled',
];

export type RepairPriority = 'Low' | 'Normal' | 'High' | 'Urgent';

export type PhotoCategory =
  | 'before'
  | 'damage'
  | 'in-progress'
  | 'replaced-part'
  | 'after';

export type PaymentMethod = 'UPI' | 'Cash' | 'Card' | 'Bank Transfer';

export type PaymentStatus = 'Unpaid' | 'Partial' | 'Paid';

export interface Business {
  id: string;
  name: string;
  ownerName: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  pincode?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string;
  gstNumber: string;
  currency: 'INR';
  currencySymbol: '₹';
  defaultGstRate: number;
  defaultWarrantyDays: number;
  receiptTerms: string;
  warrantyTerms: string;
  logoInitials: string;
  upiId: string;
  isListedPublicly?: boolean;
}

export interface Technician {
  id: string;
  name: string;
  phone: string;
  email: string;
  specialty: string;
  active: boolean;
  joinedDate: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string;
  address?: string;
  notes?: string;
  createdAt: string;
}

export interface EstimateItem {
  id: string;
  description: string;
  type: 'part' | 'labor' | 'diagnostic';
  quantity: number;
  unitPrice: number;
}

export interface JobPhoto {
  id: string;
  jobId: string;
  category: PhotoCategory;
  caption: string;
  url: string;
  uploadedBy: string;
  uploadedAt: string;
  visibleToCustomer: boolean;
  storagePath?: string;
  fileSizeBytes?: number | null;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | null;
  uploadedByUserId?: string | null;
  signedUrlExpiresAt?: string;
}

export interface JobUpdate {
  id: string;
  jobId: string;
  status: RepairStatus;
  note: string;
  updatedBy: string;
  timestamp: string;
  visibleToCustomer: boolean;
}

export interface JobApproval {
  id: string;
  jobId: string;
  status: 'pending' | 'approved' | 'rejected';
  items: EstimateItem[];
  subtotal: number;
  gstRate: number;
  gstAmount: number;
  totalAmount: number;
  sentAt?: string;
  respondedAt?: string;
  customerNote?: string;
  approvedByName?: string;
}

export interface Payment {
  id: string;
  jobId: string;
  amount: number;
  method: PaymentMethod;
  referenceNumber?: string;
  paidAt: string;
  recordedBy: string;
  note?: string;
}

export interface Warranty {
  id: string;
  jobId: string;
  certificateNumber: string;
  durationDays: number;
  startDate: string;
  endDate: string;
  coverage: string;
  exclusions: string;
  status: 'active' | 'expired' | 'pending-delivery';
}

export interface EstimateVersion {
  id: string;
  jobId: string;
  estimateVersion: number;
  lineItems: EstimateItem[];
  estimatedAmount: number;
  decision: 'pending' | 'approved' | 'rejected';
  customerNote?: string;
  decidedAt?: string;
  createdAt: string;
}

export interface TrackingTokenRecord {
  id: string;
  jobId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt?: string | null;
  createdAt: string;
  rawTokenPreview?: string;
}

export type TrackingPortalErrorCode = 'invalid' | 'expired' | 'revoked';

export interface PortalPaymentSummary {
  totalBillable: number;
  totalPaid: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  payments: Array<{
    id: string;
    amount: number;
    method: string;
    status: string;
    referenceNote?: string;
    paidAt: string;
  }>;
}

export interface PortalWarrantyInfo {
  id: string;
  durationDays: number;
  startDate: string;
  expiryDate: string;
  coveredComponents: string;
  exclusions?: string;
  terms?: string;
  status: 'active' | 'expired';
}

export interface TrackingPortalPayload {
  customerName?: string;
  business: {
    name: string;
    phone: string;
    logoUrl?: string | null;
    address: string;
    city?: string;
    state?: string;
    pincode?: string;
    latitude?: number | null;
    longitude?: number | null;
    googleMapsUrl?: string | null;
    gstNumber?: string | null;
    taxRatePercent?: number;
    upiId?: string;
  };
  job: {
    repairNumber: string;
    deviceType: 'Smartphone' | 'Laptop';
    deviceName: string;
    brand: string;
    model: string;
    reportedIssue: string;
    accessoriesReceived: string[];
    status: RepairStatus;
    estimatedCost: number;
    finalCost?: number | null;
    expectedCompletionAt: string | null;
    createdAt: string;
    isWarrantyClaim?: boolean;
  };
  latestApproval: EstimateVersion | null;
  updates: Array<{
    id: string;
    status: RepairStatus;
    note: string;
    createdAt: string;
  }>;
  photos: Array<{
    id: string;
    category: PhotoCategory;
    description: string;
    mimeType?: string | null;
    createdAt: string;
    signedUrl?: string;
  }>;
  paymentSummary?: PortalPaymentSummary;
  warranty?: PortalWarrantyInfo | null;
  review?: ShopReview | null;
  expiresAt: string;
}

export interface CustomerPortalRepair extends Omit<TrackingPortalPayload, 'expiresAt'> {
  repairJobId: string;
}

export interface BusinessReportPayload {
  totalJobs: number;
  completedJobs: number;
  pendingJobs: number;
  cancelledJobs: number;
  totalRevenue: number;
  pendingPayments: number;
  avgTurnaroundHours: number;
  statusCounts: Array<{ status: string; count: number }>;
  paymentMethods: Array<{ method: string; amount: number; count: number }>;
  categories: Array<{ category: string; count: number; value: number }>;
  technicianWorkload: Array<{
    technicianId: string;
    name: string;
    specialization: string;
    assigned: number;
    active: number;
    waitingParts: number;
    completed: number;
    collected: number;
  }>;
}

export interface RepairJob {
  id: string;
  repairId: string; // e.g. RP-2026-0001
  trackingToken: string;
  customerId: string;
  technicianId: string | null;
  deviceType: 'Smartphone' | 'Laptop';
  deviceName: string;
  brand: string;
  model: string;
  serialOrImei: string;
  reportedIssue: string;
  diagnosisNotes: string;
  physicalCondition: string;
  accessoriesReceived: string[];
  status: RepairStatus;
  priority: RepairPriority;
  estimatedCost: number;
  finalCost?: number;
  expectedCompletionDate: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  approval: JobApproval;
  estimateVersions?: EstimateVersion[];
  trackingTokenRecords?: TrackingTokenRecord[];
  photos: JobPhoto[];
  updates: JobUpdate[];
  payments: Payment[];
  warranty: Warranty;
  isWarrantyClaim?: boolean;
  parentRepairJobId?: string | null;
  warrantyClaimReason?: string | null;
}

export interface DashboardKPIs {
  totalJobs: number;
  activeRepairs: number;
  completed: number;
  pendingApprovals: number;
  pendingPayments: number;
  totalRevenue: number;
  pendingPaymentAmount: number;
}

export type BrandCategory = 'smartphone' | 'laptop' | 'both';

export interface Brand {
  id: string;
  name: string;
  category: BrandCategory;
  logoSlug: string | null;
  isActive: boolean;
}

export interface PublicRepairShop {
  id: string;
  name: string;
  phone: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  googleMapsUrl: string | null;
  distanceKm: number | null;
  avgRating?: number;
  reviewCount?: number;
  supportedBrands: Array<{
    id: string;
    name: string;
    category: BrandCategory;
    logoSlug?: string | null;
  }>;
}

export type BookingStatus = 'Pending' | 'Confirmed' | 'Checked In' | 'Cancelled';

export interface RepairBooking {
  id: string;
  businessId: string;
  shopName?: string;
  shopAddress?: string;
  shopPhone?: string;
  shopGoogleMapsUrl?: string | null;
  customerUserId?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  deviceType: 'smartphone' | 'laptop';
  brandName: string;
  model: string;
  reportedIssue: string;
  preferredDropoffDate: string;
  preferredDropoffSlot: string;
  status: BookingStatus;
  convertedRepairJobId?: string | null;
  createdAt: string;
}

export interface BookingConfirmation {
  id: string;
  referenceCode: string;
  status: BookingStatus;
  preferredDropoffDate: string;
  preferredDropoffSlot: string;
  createdAt: string;
  shop: {
    id: string;
    name: string;
    phone: string;
    addressLine: string;
    city: string;
    state: string;
    pincode: string;
    latitude: number | null;
    longitude: number | null;
    googleMapsUrl: string | null;
  };
}

export type SparePartCategory =
  | 'Screen'
  | 'Battery'
  | 'Charging Port'
  | 'SSD/RAM'
  | 'Motherboard'
  | 'Body/Hinge'
  | 'Accessory'
  | 'Other';

export interface SparePart {
  id: string;
  businessId: string;
  sku: string | null;
  name: string;
  category: SparePartCategory;
  compatibleBrands: string[];
  stockQty: number;
  lowStockThreshold: number;
  unitCost: number;
  sellingPrice: number;
  updatedAt: string;
  createdAt: string;
}

export interface JobPartUsed {
  id: string;
  businessId: string;
  repairJobId: string;
  sparePartId: string;
  partName: string;
  sku?: string | null;
  category: SparePartCategory;
  qtyUsed: number;
  unitPrice: number;
  createdAt: string;
}

export interface ShopReview {
  id: string;
  businessId?: string;
  repairJobId?: string;
  rating: number;
  feedback?: string | null;
  customerDisplayName: string;
  createdAt: string;
}

export interface ShopRatingSummary {
  avgRating: number;
  reviewCount: number;
}

export type AccountStatus = 'active' | 'pending_review' | 'paused' | 'suspended' | 'rejected';
export type PlanId = 'free' | 'starter' | 'pro' | 'enterprise';
export type SubscriptionPaymentStatus = 'pending' | 'approved' | 'rejected';
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved';

export interface PlatformSettings {
  id: number;
  paymentQrUrl: string | null;
  upiId: string | null;
  supportPhone: string | null;
  supportWhatsapp: string | null;
  supportEmail: string | null;
  paymentInstructions: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  id: PlanId;
  name: string;
  priceInr: number;
  monthlyJobLimit: number | null;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}

export interface SubscriptionPayment {
  id: string;
  businessId: string;
  businessName?: string;
  planId: PlanId;
  amountInr: number;
  utrReference: string;
  paymentNote: string | null;
  status: SubscriptionPaymentStatus;
  adminRemark: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  submittedBy: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  businessId: string;
  businessName?: string;
  userId: string | null;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessSubscriptionInfo {
  accountStatus: AccountStatus;
  planTier: PlanId;
  monthlyJobLimit: number | null;
  subscriptionExpiresAt: string | null;
  isVerified: boolean;
  isFeatured: boolean;
  jobsUsedThisMonth: number;
}

export interface AdminBusinessSummary {
  id: string;
  name: string;
  city: string;
  phone: string;
  email: string;
  accountStatus: AccountStatus;
  planTier: PlanId;
  monthlyJobLimit: number | null;
  subscriptionExpiresAt: string | null;
  isVerified: boolean;
  isFeatured: boolean;
  createdAt: string;
  monthlyJobsUsed?: number;
  totalJobsAllTime?: number | null;
}


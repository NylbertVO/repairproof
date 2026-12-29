export type MembershipRole = 'owner' | 'technician';

export type DbPriority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type DbRepairStatus =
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

export type DbDeviceType = 'Smartphone' | 'Laptop';

export type DbPhotoCategory =
  | 'before'
  | 'damage'
  | 'in_progress'
  | 'replaced_part'
  | 'after';

export type DbBusiness = {
  id: string;
  name: string;
  slug: string;
  phone: string;
  email: string;
  address: string;
  address_line?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  google_maps_url?: string | null;
  gst_number?: string | null;
  tax_rate_percent?: number | null;
  is_listed_publicly?: boolean;
  account_status?: 'active' | 'pending_review' | 'paused' | 'suspended' | 'rejected';
  plan_tier?: 'free' | 'starter' | 'pro' | 'enterprise';
  monthly_job_limit?: number | null;
  subscription_expires_at?: string | null;
  is_verified?: boolean;
  is_featured?: boolean;
  parent_business_id?: string | null;
  branch_label?: string | null;
  logo_url: string | null;
  currency: 'INR';
  created_at: string;
};

export type DbBusinessMember = {
  id: string;
  business_id: string;
  user_id: string;
  role: MembershipRole;
  created_at: string;
};

export type DbCustomer = {
  id: string;
  business_id: string;
  auth_user_id?: string | null;
  name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  created_at: string;
};

export type DbTechnician = {
  id: string;
  business_id: string;
  user_id: string | null;
  name: string;
  phone: string;
  email: string;
  specialization: string;
  is_active: boolean;
  created_at: string;
};

export type DbRepairJob = {
  id: string;
  business_id: string;
  customer_id: string;
  assigned_technician_id: string | null;
  repair_number: string;
  device_type: DbDeviceType;
  device_name: string;
  brand: string;
  model: string;
  serial_number: string;
  reported_issue: string;
  physical_condition: string;
  accessories_received: string[];
  diagnosis: string;
  estimated_cost: number;
  final_cost: number | null;
  status: DbRepairStatus;
  priority: DbPriority;
  received_at: string;
  expected_completion_at: string | null;
  completed_at: string | null;
  created_at: string;
  is_warranty_claim?: boolean;
  parent_repair_job_id?: string | null;
  warranty_claim_reason?: string | null;
};

export type DbJobUpdate = {
  id: string;
  business_id: string;
  repair_job_id: string;
  updated_by: string | null;
  updated_by_name: string;
  old_status: DbRepairStatus | null;
  new_status: DbRepairStatus;
  description: string;
  visible_to_customer: boolean;
  created_at: string;
};

export type DbJobPhoto = {
  id: string;
  business_id: string;
  repair_job_id: string;
  uploaded_by: string | null;
  storage_path: string;
  category: DbPhotoCategory;
  description: string | null;
  file_size_bytes: number | null;
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp' | null;
  is_customer_visible: boolean;
  created_at: string;
};

export type DbEstimateLineItem = {
  id: string;
  description: string;
  type: 'part' | 'labor' | 'diagnostic';
  quantity: number;
  unit_price: number;
};

export type DbApprovalDecision = 'pending' | 'approved' | 'rejected';

export type DbJobTrackingToken = {
  id: string;
  business_id: string;
  repair_job_id: string;
  token_hash: string;
  expires_at: string;
  revoked_at: string | null;
  created_by: string | null;
  created_at: string;
};

export type DbJobApproval = {
  id: string;
  business_id: string;
  repair_job_id: string;
  estimate_version: number;
  line_items: DbEstimateLineItem[];
  estimated_amount: number;
  decision: DbApprovalDecision;
  customer_note: string | null;
  decided_at: string | null;
  created_at: string;
};

export type DbPaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Bank Transfer' | 'Other';
export type DbPaymentStatus = 'Pending' | 'Partial' | 'Paid' | 'Refunded';

export type DbPayment = {
  id: string;
  business_id: string;
  repair_job_id: string;
  amount: number;
  method: DbPaymentMethod;
  status: DbPaymentStatus;
  reference_note: string | null;
  paid_at: string;
  recorded_by: string | null;
  created_at: string;
};

export type DbWarranty = {
  id: string;
  business_id: string;
  repair_job_id: string;
  duration_days: number;
  start_date: string;
  expiry_date: string;
  covered_components: string;
  exclusions: string | null;
  terms: string | null;
  created_at: string;
};

export type DbBrandCategory = 'smartphone' | 'laptop' | 'both';

export type DbBrand = {
  id: string;
  name: string;
  category: DbBrandCategory;
  logo_slug: string | null;
  is_active: boolean;
};

export type DbBusinessBrand = {
  id: string;
  business_id: string;
  brand_id: string;
  created_at: string;
};

export type DbBookingStatus = 'Pending' | 'Confirmed' | 'Checked In' | 'Cancelled';

export type DbRepairBooking = {
  id: string;
  business_id: string;
  customer_user_id: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  device_type: 'smartphone' | 'laptop';
  brand_name: string;
  model: string;
  reported_issue: string;
  preferred_dropoff_date: string;
  preferred_dropoff_slot: string;
  status: DbBookingStatus;
  converted_repair_job_id: string | null;
  created_at: string;
};

export type DbSparePartCategory =
  | 'Screen'
  | 'Battery'
  | 'Charging Port'
  | 'SSD/RAM'
  | 'Motherboard'
  | 'Body/Hinge'
  | 'Accessory'
  | 'Other';

export type DbSparePart = {
  id: string;
  business_id: string;
  sku: string | null;
  name: string;
  category: DbSparePartCategory;
  compatible_brands: string[];
  stock_qty: number;
  low_stock_threshold: number;
  unit_cost: number;
  selling_price: number;
  updated_at: string;
  created_at: string;
};

export type DbJobPartUsed = {
  id: string;
  business_id: string;
  repair_job_id: string;
  spare_part_id: string;
  qty_used: number;
  unit_price: number;
  created_at: string;
};

export type DbShopReview = {
  id: string;
  business_id: string;
  repair_job_id: string;
  rating: number;
  feedback: string | null;
  customer_display_name: string;
  created_at: string;
};

export type DbAccountStatus = 'active' | 'pending_review' | 'paused' | 'suspended' | 'rejected';
export type DbPlanId = 'free' | 'starter' | 'pro' | 'enterprise';
export type DbSubscriptionPaymentStatus = 'pending' | 'approved' | 'rejected';
export type DbSupportTicketStatus = 'open' | 'in_progress' | 'resolved';

export type DbPlatformAdmin = {
  user_id: string;
  note: string | null;
  created_at: string;
};

export type DbPlatformSettings = {
  id: number;
  payment_qr_url: string | null;
  upi_id: string | null;
  support_phone: string | null;
  support_whatsapp: string | null;
  support_email: string | null;
  payment_instructions: string;
  updated_at: string;
};

export type DbSubscriptionPlan = {
  id: DbPlanId;
  name: string;
  price_inr: number;
  monthly_job_limit: number | null;
  features: string[];
  is_active: boolean;
  sort_order: number;
  updated_at: string;
};

export type DbSubscriptionPayment = {
  id: string;
  business_id: string;
  plan_id: DbPlanId;
  amount_inr: number;
  utr_reference: string;
  payment_note: string | null;
  status: DbSubscriptionPaymentStatus;
  admin_remark: string | null;
  period_start: string | null;
  period_end: string | null;
  submitted_by: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export type DbSupportTicket = {
  id: string;
  business_id: string;
  user_id: string | null;
  subject: string;
  message: string;
  status: DbSupportTicketStatus;
  admin_reply: string | null;
  created_at: string;
  updated_at: string;
};

export type DbReminderType =
  | 'warranty_expiring'
  | 'pickup_followup'
  | 'battery_check'
  | 'service_due'
  | 'payment_followup'
  | 'custom';

export type DbReminderChannel = 'whatsapp' | 'phone' | 'email' | 'sms' | 'in_app';
export type DbReminderStatus = 'pending' | 'sent' | 'completed' | 'dismissed';
export type DbPurchasePaymentStatus = 'unpaid' | 'partial' | 'paid';

export type DbServiceReminder = {
  id: string;
  business_id: string;
  repair_job_id: string | null;
  customer_id: string | null;
  reminder_type: DbReminderType;
  title: string;
  message: string | null;
  due_date: string;
  channel: DbReminderChannel;
  status: DbReminderStatus;
  sent_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type DbDailyClosing = {
  id: string;
  business_id: string;
  closing_date: string;
  opening_cash: number;
  cash_collected: number;
  upi_collected: number;
  card_collected: number;
  bank_transfer_collected: number;
  other_collected: number;
  total_expenses: number;
  expected_closing_cash: number;
  actual_closing_cash: number;
  cash_variance: number;
  notes: string | null;
  closed_by: string | null;
  closed_at: string;
  created_at: string;
  updated_at: string;
};

export type DbSupplier = {
  id: string;
  business_id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  gst_number: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type DbSupplierPurchase = {
  id: string;
  business_id: string;
  supplier_id: string;
  spare_part_id: string | null;
  invoice_number: string | null;
  purchase_date: string;
  item_description: string;
  quantity: number;
  unit_cost: number;
  gst_amount: number;
  total_amount: number;
  payment_status: DbPurchasePaymentStatus;
  amount_paid: number;
  payment_method: DbPaymentMethod;
  notes: string | null;
  recorded_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      businesses: {
        Row: DbBusiness;
        Insert: {
          id?: string;
          name: string;
          slug: string;
          phone?: string;
          email?: string;
          address?: string;
          address_line?: string | null;
          city?: string | null;
          state?: string | null;
          pincode?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          google_maps_url?: string | null;
          gst_number?: string | null;
          tax_rate_percent?: number | null;
          is_listed_publicly?: boolean;
          account_status?: DbAccountStatus;
          plan_tier?: DbPlanId;
          monthly_job_limit?: number | null;
          subscription_expires_at?: string | null;
          is_verified?: boolean;
          is_featured?: boolean;
          parent_business_id?: string | null;
          branch_label?: string | null;
          logo_url?: string | null;
          currency?: 'INR';
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          phone?: string;
          email?: string;
          address?: string;
          address_line?: string | null;
          city?: string | null;
          state?: string | null;
          pincode?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          google_maps_url?: string | null;
          gst_number?: string | null;
          tax_rate_percent?: number | null;
          is_listed_publicly?: boolean;
          account_status?: DbAccountStatus;
          plan_tier?: DbPlanId;
          monthly_job_limit?: number | null;
          subscription_expires_at?: string | null;
          is_verified?: boolean;
          is_featured?: boolean;
          parent_business_id?: string | null;
          branch_label?: string | null;
          logo_url?: string | null;
          currency?: 'INR';
          created_at?: string;
        };
        Relationships: [];
      };
      business_members: {
        Row: DbBusinessMember;
        Insert: {
          id?: string;
          business_id: string;
          user_id: string;
          role: MembershipRole;
          created_at?: string;
        };
        Update: {
          id?: string;
          business_id?: string;
          user_id?: string;
          role?: MembershipRole;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'business_members_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      customers: {
        Row: DbCustomer;
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          phone: string;
          email?: string;
          address?: string;
          notes?: string;
          created_at?: string;
        };
        Update: {
          name?: string;
          phone?: string;
          email?: string;
          address?: string;
          notes?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'customers_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      technicians: {
        Row: DbTechnician;
        Insert: {
          id?: string;
          business_id: string;
          user_id?: string | null;
          name: string;
          phone?: string;
          email?: string;
          specialization?: string;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          user_id?: string | null;
          name?: string;
          phone?: string;
          email?: string;
          specialization?: string;
          is_active?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'technicians_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      repair_jobs: {
        Row: DbRepairJob;
        Insert: {
          id?: string;
          business_id: string;
          customer_id: string;
          assigned_technician_id?: string | null;
          repair_number?: string;
          device_type?: DbDeviceType;
          device_name: string;
          brand?: string;
          model?: string;
          serial_number?: string;
          reported_issue?: string;
          physical_condition?: string;
          accessories_received?: string[];
          diagnosis?: string;
          estimated_cost?: number;
          final_cost?: number | null;
          status?: DbRepairStatus;
          priority?: DbPriority;
          received_at?: string;
          expected_completion_at?: string | null;
          completed_at?: string | null;
          created_at?: string;
          is_warranty_claim?: boolean;
          parent_repair_job_id?: string | null;
          warranty_claim_reason?: string | null;
        };
        Update: {
          customer_id?: string;
          assigned_technician_id?: string | null;
          device_type?: DbDeviceType;
          device_name?: string;
          brand?: string;
          model?: string;
          serial_number?: string;
          reported_issue?: string;
          physical_condition?: string;
          accessories_received?: string[];
          diagnosis?: string;
          estimated_cost?: number;
          final_cost?: number | null;
          status?: DbRepairStatus;
          priority?: DbPriority;
          expected_completion_at?: string | null;
          completed_at?: string | null;
          is_warranty_claim?: boolean;
          parent_repair_job_id?: string | null;
          warranty_claim_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'repair_jobs_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'repair_jobs_customer_id_fkey';
            columns: ['customer_id'];
            isOneToOne: false;
            referencedRelation: 'customers';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'repair_jobs_assigned_technician_id_fkey';
            columns: ['assigned_technician_id'];
            isOneToOne: false;
            referencedRelation: 'technicians';
            referencedColumns: ['id'];
          },
        ];
      };
      job_updates: {
        Row: DbJobUpdate;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id: string;
          updated_by?: string | null;
          updated_by_name?: string;
          old_status?: DbRepairStatus | null;
          new_status: DbRepairStatus;
          description?: string;
          visible_to_customer?: boolean;
          created_at?: string;
        };
        Update: {
          description?: string;
          visible_to_customer?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'job_updates_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_updates_repair_job_id_fkey';
            columns: ['repair_job_id'];
            isOneToOne: false;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      job_photos: {
        Row: DbJobPhoto;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id: string;
          uploaded_by?: string | null;
          storage_path: string;
          category: DbPhotoCategory;
          description?: string | null;
          file_size_bytes?: number | null;
          mime_type?: 'image/jpeg' | 'image/png' | 'image/webp' | null;
          is_customer_visible?: boolean;
          created_at?: string;
        };
        Update: {
          category?: DbPhotoCategory;
          description?: string | null;
          is_customer_visible?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'job_photos_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_photos_repair_job_id_fkey';
            columns: ['repair_job_id'];
            isOneToOne: false;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      job_tracking_tokens: {
        Row: DbJobTrackingToken;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id: string;
          token_hash: string;
          expires_at: string;
          revoked_at?: string | null;
          created_by?: string | null;
          created_at?: string;
        };
        Update: {
          expires_at?: string;
          revoked_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'job_tracking_tokens_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_tracking_tokens_repair_job_id_fkey';
            columns: ['repair_job_id'];
            isOneToOne: false;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      job_approvals: {
        Row: DbJobApproval;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id: string;
          estimate_version: number;
          line_items: DbEstimateLineItem[];
          estimated_amount: number;
          decision?: DbApprovalDecision;
          customer_note?: string | null;
          decided_at?: string | null;
          created_at?: string;
        };
        Update: {
          line_items?: DbEstimateLineItem[];
          estimated_amount?: number;
          decision?: DbApprovalDecision;
          customer_note?: string | null;
          decided_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'job_approvals_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_approvals_repair_job_id_fkey';
            columns: ['repair_job_id'];
            isOneToOne: false;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      payments: {
        Row: DbPayment;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id: string;
          amount: number;
          method: DbPaymentMethod;
          status?: DbPaymentStatus;
          reference_note?: string | null;
          paid_at?: string;
          recorded_by?: string | null;
          created_at?: string;
        };
        Update: {
          amount?: number;
          method?: DbPaymentMethod;
          status?: DbPaymentStatus;
          reference_note?: string | null;
          paid_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'payments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'payments_repair_job_id_fkey';
            columns: ['repair_job_id'];
            isOneToOne: false;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      warranties: {
        Row: DbWarranty;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id: string;
          duration_days: number;
          start_date: string;
          expiry_date: string;
          covered_components: string;
          exclusions?: string | null;
          terms?: string | null;
          created_at?: string;
        };
        Update: {
          duration_days?: number;
          start_date?: string;
          expiry_date?: string;
          covered_components?: string;
          exclusions?: string | null;
          terms?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'warranties_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'warranties_repair_job_id_fkey';
            columns: ['repair_job_id'];
            isOneToOne: true;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      brands: {
        Row: DbBrand;
        Insert: {
          id?: string;
          name: string;
          category: DbBrandCategory;
          logo_slug?: string | null;
          is_active?: boolean;
        };
        Update: {
          name?: string;
          category?: DbBrandCategory;
          logo_slug?: string | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      business_brands: {
        Row: DbBusinessBrand;
        Insert: {
          id?: string;
          business_id: string;
          brand_id: string;
          created_at?: string;
        };
        Update: {
          business_id?: string;
          brand_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'business_brands_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'business_brands_brand_id_fkey';
            columns: ['brand_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id'];
          },
        ];
      };
      repair_bookings: {
        Row: DbRepairBooking;
        Insert: {
          id?: string;
          business_id: string;
          customer_user_id?: string | null;
          customer_name: string;
          customer_phone: string;
          customer_email?: string | null;
          device_type: 'smartphone' | 'laptop';
          brand_name: string;
          model: string;
          reported_issue: string;
          preferred_dropoff_date: string;
          preferred_dropoff_slot: string;
          status?: DbBookingStatus;
          converted_repair_job_id?: string | null;
          created_at?: string;
        };
        Update: {
          status?: DbBookingStatus;
          converted_repair_job_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'repair_bookings_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'repair_bookings_converted_repair_job_id_fkey';
            columns: ['converted_repair_job_id'];
            isOneToOne: false;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      spare_parts: {
        Row: DbSparePart;
        Insert: {
          id?: string;
          business_id: string;
          sku?: string | null;
          name: string;
          category: DbSparePartCategory;
          compatible_brands?: string[];
          stock_qty?: number;
          low_stock_threshold?: number;
          unit_cost?: number;
          selling_price?: number;
          updated_at?: string;
          created_at?: string;
        };
        Update: {
          sku?: string | null;
          name?: string;
          category?: DbSparePartCategory;
          compatible_brands?: string[];
          stock_qty?: number;
          low_stock_threshold?: number;
          unit_cost?: number;
          selling_price?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'spare_parts_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      job_parts_used: {
        Row: DbJobPartUsed;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id: string;
          spare_part_id: string;
          qty_used: number;
          unit_price: number;
          created_at?: string;
        };
        Update: {
          qty_used?: number;
          unit_price?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'job_parts_used_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_parts_used_repair_job_id_fkey';
            columns: ['repair_job_id'];
            isOneToOne: false;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_parts_used_spare_part_id_fkey';
            columns: ['spare_part_id'];
            isOneToOne: false;
            referencedRelation: 'spare_parts';
            referencedColumns: ['id'];
          },
        ];
      };
      shop_reviews: {
        Row: DbShopReview;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id: string;
          rating: number;
          feedback?: string | null;
          customer_display_name: string;
          created_at?: string;
        };
        Update: {
          rating?: number;
          feedback?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'shop_reviews_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'shop_reviews_repair_job_id_fkey';
            columns: ['repair_job_id'];
            isOneToOne: true;
            referencedRelation: 'repair_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      platform_admins: {
        Row: DbPlatformAdmin;
        Insert: {
          user_id: string;
          note?: string | null;
          created_at?: string;
        };
        Update: {
          note?: string | null;
        };
        Relationships: [];
      };
      platform_settings: {
        Row: DbPlatformSettings;
        Insert: {
          id?: number;
          payment_qr_url?: string | null;
          upi_id?: string | null;
          support_phone?: string | null;
          support_whatsapp?: string | null;
          support_email?: string | null;
          payment_instructions?: string;
          updated_at?: string;
        };
        Update: {
          payment_qr_url?: string | null;
          upi_id?: string | null;
          support_phone?: string | null;
          support_whatsapp?: string | null;
          support_email?: string | null;
          payment_instructions?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      subscription_plans: {
        Row: DbSubscriptionPlan;
        Insert: {
          id: DbPlanId;
          name: string;
          price_inr: number;
          monthly_job_limit?: number | null;
          features: string[];
          is_active?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          name?: string;
          price_inr?: number;
          monthly_job_limit?: number | null;
          features?: string[];
          is_active?: boolean;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      subscription_payments: {
        Row: DbSubscriptionPayment;
        Insert: {
          id?: string;
          business_id: string;
          plan_id: DbPlanId;
          amount_inr: number;
          utr_reference: string;
          payment_note?: string | null;
          status?: DbSubscriptionPaymentStatus;
          admin_remark?: string | null;
          period_start?: string | null;
          period_end?: string | null;
          submitted_by?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          status?: DbSubscriptionPaymentStatus;
          admin_remark?: string | null;
          period_start?: string | null;
          period_end?: string | null;
          reviewed_by?: string | null;
          reviewed_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'subscription_payments_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'subscription_payments_plan_id_fkey';
            columns: ['plan_id'];
            isOneToOne: false;
            referencedRelation: 'subscription_plans';
            referencedColumns: ['id'];
          },
        ];
      };
      support_tickets: {
        Row: DbSupportTicket;
        Insert: {
          id?: string;
          business_id: string;
          user_id?: string | null;
          subject: string;
          message: string;
          status?: DbSupportTicketStatus;
          admin_reply?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: DbSupportTicketStatus;
          admin_reply?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'support_tickets_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      service_reminders: {
        Row: DbServiceReminder;
        Insert: {
          id?: string;
          business_id: string;
          repair_job_id?: string | null;
          customer_id?: string | null;
          reminder_type?: DbReminderType;
          title: string;
          message?: string | null;
          due_date?: string;
          channel?: DbReminderChannel;
          status?: DbReminderStatus;
          sent_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          repair_job_id?: string | null;
          customer_id?: string | null;
          reminder_type?: DbReminderType;
          title?: string;
          message?: string | null;
          due_date?: string;
          channel?: DbReminderChannel;
          status?: DbReminderStatus;
          sent_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'service_reminders_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      daily_closings: {
        Row: DbDailyClosing;
        Insert: {
          id?: string;
          business_id: string;
          closing_date: string;
          opening_cash?: number;
          cash_collected?: number;
          upi_collected?: number;
          card_collected?: number;
          bank_transfer_collected?: number;
          other_collected?: number;
          total_expenses?: number;
          expected_closing_cash?: number;
          actual_closing_cash?: number;
          cash_variance?: number;
          notes?: string | null;
          closed_by?: string | null;
          closed_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          opening_cash?: number;
          cash_collected?: number;
          upi_collected?: number;
          card_collected?: number;
          bank_transfer_collected?: number;
          other_collected?: number;
          total_expenses?: number;
          expected_closing_cash?: number;
          actual_closing_cash?: number;
          cash_variance?: number;
          notes?: string | null;
          closed_by?: string | null;
          closed_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'daily_closings_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      suppliers: {
        Row: DbSupplier;
        Insert: {
          id?: string;
          business_id: string;
          name: string;
          contact_person?: string | null;
          phone?: string | null;
          email?: string | null;
          gst_number?: string | null;
          address?: string | null;
          notes?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          contact_person?: string | null;
          phone?: string | null;
          email?: string | null;
          gst_number?: string | null;
          address?: string | null;
          notes?: string | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'suppliers_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
      supplier_purchases: {
        Row: DbSupplierPurchase;
        Insert: {
          id?: string;
          business_id: string;
          supplier_id: string;
          spare_part_id?: string | null;
          invoice_number?: string | null;
          purchase_date?: string;
          item_description: string;
          quantity?: number;
          unit_cost?: number;
          gst_amount?: number;
          total_amount?: number;
          payment_status?: DbPurchasePaymentStatus;
          amount_paid?: number;
          payment_method?: DbPaymentMethod;
          notes?: string | null;
          recorded_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          supplier_id?: string;
          spare_part_id?: string | null;
          invoice_number?: string | null;
          purchase_date?: string;
          item_description?: string;
          quantity?: number;
          unit_cost?: number;
          gst_amount?: number;
          total_amount?: number;
          payment_status?: DbPurchasePaymentStatus;
          amount_paid?: number;
          payment_method?: DbPaymentMethod;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'supplier_purchases_business_id_fkey';
            columns: ['business_id'];
            isOneToOne: false;
            referencedRelation: 'businesses';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_business_member: {
        Args: { target_business_id: string };
        Returns: boolean;
      };
      has_business_role: {
        Args: { target_business_id: string; allowed_roles: string[] };
        Returns: boolean;
      };
      is_assigned_technician: {
        Args: { target_business_id: string; target_technician_id: string };
        Returns: boolean;
      };
      can_access_repair_job: {
        Args: { target_business_id: string; target_job_id: string };
        Returns: boolean;
      };
      parse_uuid_safe: {
        Args: { raw_value: string };
        Returns: string | null;
      };
      is_job_assigned_to_current_user: {
        Args: { target_business_id: string; target_job_id: string };
        Returns: boolean;
      };
      job_belongs_to_business: {
        Args: { target_business_id: string; target_job_id: string };
        Returns: boolean;
      };
      create_business_workspace: {
        Args: {
          p_name: string;
          p_phone?: string;
          p_email?: string;
          p_address?: string;
        };
        Returns: DbBusiness;
      };
      generate_repair_number: {
        Args: { p_business_id: string };
        Returns: string;
      };
      transition_repair_job_status: {
        Args: {
          p_job_id: string;
          p_new_status: DbRepairStatus;
          p_description?: string;
          p_updated_by_name?: string;
          p_visible_to_customer?: boolean;
        };
        Returns: DbRepairJob;
      };
      get_tracking_portal_data: {
        Args: {
          p_token: string;
        };
        Returns: Record<string, unknown>;
      };
      submit_estimate_decision: {
        Args: {
          p_token: string;
          p_estimate_version: number;
          p_decision: 'approved' | 'rejected';
          p_customer_note?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      get_my_customer_repairs: {
        Args: Record<string, never>;
        Returns: Record<string, unknown>[];
      };
      customer_submit_estimate_decision: {
        Args: {
          p_repair_job_id: string;
          p_estimate_version: number;
          p_decision: 'approved' | 'rejected';
          p_customer_note?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      get_business_reports: {
        Args: {
          p_business_id: string;
          p_days?: number | null;
        };
        Returns: Record<string, unknown>;
      };
      find_nearby_repair_shops: {
        Args: {
          p_lat: number;
          p_lng: number;
          p_radius_km?: number;
          p_brand?: string | null;
          p_category?: string | null;
        };
        Returns: Record<string, unknown>[];
      };
      search_public_repair_shops: {
        Args: {
          p_query?: string | null;
          p_brand?: string | null;
          p_category?: string | null;
        };
        Returns: Record<string, unknown>[];
      };
      get_public_shop_detail: {
        Args: {
          p_business_id: string;
        };
        Returns: Record<string, unknown> | null;
      };
      create_repair_booking: {
        Args: {
          p_business_id: string;
          p_customer_name: string;
          p_customer_phone: string;
          p_customer_email?: string | null;
          p_device_type: 'smartphone' | 'laptop';
          p_brand_name: string;
          p_model: string;
          p_reported_issue: string;
          p_preferred_dropoff_date: string;
          p_preferred_dropoff_slot: string;
        };
        Returns: Record<string, unknown>;
      };
      convert_booking_to_job: {
        Args: {
          p_booking_id: string;
        };
        Returns: Record<string, unknown>;
      };
      use_spare_part_on_job: {
        Args: {
          p_business_id: string;
          p_job_id: string;
          p_part_id: string;
          p_qty: number;
        };
        Returns: Record<string, unknown>;
      };
      submit_job_review: {
        Args: {
          p_token: string;
          p_rating: number;
          p_feedback?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      is_platform_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      approve_subscription_payment: {
        Args: {
          p_payment_id: string;
          p_days?: number;
        };
        Returns: Record<string, unknown>;
      };
      reject_subscription_payment: {
        Args: {
          p_payment_id: string;
          p_remark?: string | null;
        };
        Returns: Record<string, unknown>;
      };
      get_business_monthly_job_count: {
        Args: {
          p_business_id: string;
        };
        Returns: number;
      };
      get_daybook_summary: {
        Args: {
          p_business_id: string;
          p_date?: string;
        };
        Returns: Record<string, unknown>;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

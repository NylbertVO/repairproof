# RepairProof

A B2B2C multi-tenant SaaS platform built for mobile and laptop repair shops, featuring a standalone Platform Super Admin console, manual UPI QR subscription billing, shop-floor operations, live customer tracking, and nearby repair shop discovery.

- **Platform URL:** `https://repairproof.ai.studio`
- **Repository:** `NylbertVO/repairproof`
- **Tech Stack:** React, Vite, Tailwind CSS, Framer Motion, Supabase (Auth, Postgres, RLS, Storage, RPCs)
- **Design System:** Light River palette (`#E5F1F9`, `#9AC44B`, `#5FA1CF`, `#5E8647`, `#193924`)

---

## Business Model (B2B2C)

1. **Platform Owner (Super Admin):** Controls all registered shops, edits monthly subscription pricing, configures manual UPI QR & support settings, approves/rejects UTR payments, toggles verification/featured status, and pauses/suspends/rejects non-paying accounts. Does not operate a shop.
2. **Repair Shop Owners & Technicians (Paying B2B Customers):** Subscribe to monthly plans, manage repair jobs, inventory, QR stickers, warranties, day-book closings, supplier ledgers, health checkup reminders, and multi-branch workspaces.
3. **End-Customers (Free):** Discover nearby shops on `/shops`, book drop-offs, track repairs live via `/track/:token`, view receipts/warranties, and leave verified 1–5 star ratings after delivery.

---

## Core Routes & Modules

| Route | Role | Purpose |
| :--- | :--- | :--- |
| `/` | Public | Landing page & product overview |
| `/login` | Auth | Email/password sign-in with role-aware routing |
| `/super-admin` | Platform Super Admin | Businesses control, UTR payment approvals, plans/pricing, QR & support settings, support tickets |
| `/dashboard` | Shop Owner / Staff | Workspace overview, KPIs, and account-status gating |
| `/dashboard/jobs/new` | Shop Owner / Staff | Job intake (`RP-2026-XXXX`) with IMEI/serial camera barcode scanner & monthly limit check |
| `/dashboard/jobs/:id` | Shop Owner / Staff | Photos, versioned estimates, spare-parts deduction, ₹0 warranty claims, 50mm × 30mm thermal QR sticker print, receipts, health checkup scheduling |
| `/dashboard/bookings` | Shop Owner / Staff | Incoming customer drop-off bookings & one-click conversion to jobs |
| `/dashboard/inventory` | Shop Owner / Staff | Spare parts stock management & low-stock alerts |
| `/dashboard/daybook` | Shop Owner / Staff | Evening cash counter closing (`Cash`, `UPI`, `Card`, `Bank Transfer`, pending balance, variance) |
| `/dashboard/suppliers` | Shop Owner / Staff | Distributor directory, purchase invoices, balance due, and payment tracking |
| `/dashboard/reminders` | Shop Owner / Staff | Upcoming, overdue, and completed health checkup reminders with `wa.me` links |
| `/dashboard/billing` | Shop Owner / Staff | Plan usage, manual UPI QR payment modal, UTR submission, and payment history |
| `/dashboard/support` | Shop Owner / Staff | Direct WhatsApp/phone/email support links & ticket desk |
| `/dashboard/settings` | Shop Owner / Staff | Shop profile, GPS coordinates, brands, and multi-branch creation/switching |
| `/shops` | Public / Customer | Nearby repair shop finder with Featured/Verified badges & ratings |
| `/track/:token` | Public / Customer | Live status, evidence photos, estimate approvals, receipts, warranty, and Delivered-only reviews (`/track/demo` & `/track/preview` render read-only sample data) |
| `/customer/login` | Customer | Customer portal entry |

---

## Default Monthly Subscription Tiers (Editable in `/super-admin`)

| Plan | Monthly Price | Monthly Job Limit | Highlights |
| :--- | :--- | :--- | :--- |
| **Free** | ₹0 | 30 jobs | Intake, basic status tracking, customer tracking link |
| **Starter** | ₹499 | 150 jobs | Evidence photos, estimates/approvals, GST receipts, warranties, QR sticker print |
| **Pro** | ₹999 | Unlimited | Inventory auto-deduction, Day-Book, reminders, ₹0 warranty claims, supplier ledger, barcode scanner, reviews |
| **Enterprise** | ₹1,999 | Unlimited | Multi-branch support, Featured & Verified listing on `/shops`, priority support |

---

## Database Migrations & Setup

Run migrations in order in **Supabase Dashboard → SQL Editor** (never expose `service_role` or `sb_secret` keys in frontend code):

1. `001_phase2_auth_rls.sql`
2. `002_phase3_core_tables.sql`
3. `003_phase4_evidence_storage.sql`
4. `004_phase5_tracking_approvals.sql`
5. `005_phase6_receipts_warranties_location_customer_portal.sql`
6. `006_phase8_nearby_shops_brands_bookings.sql`
7. `007_phase9_inventory_warranty_qr_reviews.sql`
8. `008_phase10_enterprise_and_super_admin.sql`
9. `009_phase11_subscriptions_qr_support.sql`

### Grant Platform Super Admin Access

Create the account via `/login` first (e.g., `nylbertvo@gmail.com`), then run:

```sql
INSERT INTO public.platform_admins (user_id)
SELECT id
FROM auth.users
WHERE email = 'nylbertvo@gmail.com'
ON CONFLICT (user_id) DO NOTHING;

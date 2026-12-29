# RepairProof

[![React](https://img.shields.io/badge/React-Vite-5FA1CF?style=flat-square&logo=react&logoColor=white)](https://reactjs.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-Light_River-9AC44B?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_RLS-193924?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)

A **B2B2C multi-tenant SaaS platform** built for smartphone and laptop repair shops. Shop owners subscribe to monthly plans via manual UPI QR payments, manage their entire shop floor, and offer live repair tracking to their end-customers — while the Platform Owner controls every shop, plan, and approval from a standalone **Super Admin Console**.

- **Live App:** `https://repairproof.ai.studio`
- **Repository:** `https://github.com/NylbertVO/repairproof`
- **Design System:** Light River (`#E5F1F9`, `#9AC44B`, `#5FA1CF`, `#5E8647`, `#193924`)

---

## Platform Architecture (3-Role B2B2C Model)

| Role | Access | What They Do |
| :--- | :--- | :--- |
| **Platform Owner (Super Admin)** | `/super-admin` | Manages all registered shops, approves/rejects manual UPI QR payments, edits monthly plan pricing & limits, toggles Verified/Featured badges, pauses/suspends non-paying shops, and answers support tickets. Does not run a repair shop. |
| **Shop Owners & Technicians** | `/dashboard/*` | Subscribes to a monthly plan, manages repair jobs, evidence photos, estimates, spare parts inventory, QR sticker printing, day-book closing, supplier ledger, reminders, and multi-branch workspaces. |
| **End-Customers (Free)** | `/shops`, `/track/:token` | Discovers nearby active repair shops, books drop-offs, tracks repairs live, approves estimates, views receipts/warranties, and leaves verified 1–5 star reviews. |

---

## Key Features

### Platform Super Admin (`/super-admin`)
- **Businesses Control:** Activate, Pause (non-payment), Suspend, Reject, Verify, or Feature any shop, plus plan and expiry overrides.
- **Manual UPI QR Approvals:** Review submitted UTR / Transaction IDs and click **Approve (+30 Days)** or **Reject** with admin remarks.
- **Dynamic Plans & Pricing:** Edit monthly ₹ rates, job limits, and feature lists live.
- **QR & Support Settings:** Configure your UPI QR image URL (with fallback SVG QR generation), UPI ID, WhatsApp, phone, and support email.
- **Support Tickets:** Reply to incoming shop-owner queries and track ticket status.

### Shop Operations (`/dashboard/*`)
- **Repair Intake & Barcode Scanner (`/dashboard/jobs/new`):** Create `RP-2026-XXXX` jobs with mobile camera IMEI/serial barcode scanning (plus manual fallback) and monthly job-limit enforcement.
- **Job Detail Workspace (`/dashboard/jobs/:id`):** Evidence photos, versioned estimates & customer approvals, atomic spare-parts deduction (with low-stock alerts), linked **₹0 Warranty Claim** tickets, **50mm × 30mm thermal QR sticker print**, and digital receipts.
- **Drop-Off Bookings (`/dashboard/bookings`):** Review customer bookings from `/shops` and convert them into repair jobs in one click.
- **Inventory Tracker (`/dashboard/inventory`):** Manage screens, batteries, SSDs, charging ports, and low-stock thresholds.
- **Day-Book Closing (`/dashboard/daybook`):** Daily `Cash`, `UPI`, `Card`, `Bank Transfer`, pending balance, and cash variance history.
- **Supplier & Purchase Ledger (`/dashboard/suppliers`):** Manage distributors, purchase invoices (`Paid` / `Partial` / `Pending`), and balance due.
- **Service Reminders (`/dashboard/reminders`):** Upcoming, overdue, and completed 30/90/180-day health checkup reminders with one-click `wa.me` WhatsApp links.
- **Multi-Branch Support:** Add branches in `/dashboard/settings` and switch active workspaces from the header dropdown.
- **Billing & Support (`/dashboard/billing`, `/dashboard/support`):** Track monthly usage, pay via the platform owner's UPI QR, submit UTRs, and contact platform support.

### Customer Experience (`/shops` & `/track/:token`)
- **Nearby Shop Finder (`/shops`):** Filter by location/radius, brand, and device type. Featured and Verified active shops appear on top with average star ratings.
- **Live Tracking Portal (`/track/:token`):** Real-time status, evidence photos, estimate approvals, receipts, warranty cards, and Delivered-only 1–5 star verified reviews.
- **Read-Only Demo Links:** `/track/demo`, `/track/preview`, and `/track/rp-2026-0002` render sample repair data without touching live records.

---

## Default Monthly Subscription Tiers

Editable anytime inside **`/super-admin` → Plans & Pricing**:

| Plan | Price / Month | Monthly Job Limit | Highlights |
| :--- | :--- | :--- | :--- |
| **Free** | ₹0 | 30 jobs | Repair intake, basic status tracking, customer tracking link |
| **Starter** | ₹499 | 150 jobs | Evidence photos, versioned estimates, GST receipts, warranties, QR sticker print |
| **Pro** | ₹999 | Unlimited | Spare parts inventory, Day-Book, reminders, ₹0 warranty claims, supplier ledger, barcode scanner, reviews |
| **Enterprise** | ₹1,999 | Unlimited | Multi-branch support, Featured & Verified listing on `/shops`, priority support |

---

## Tech Stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Framer Motion
- **Backend:** Supabase (Auth, PostgreSQL, Row Level Security, Storage, RPCs)
- **QR & Scanning:** `qrcode.react` (`QRCodeSVG`) + native `BarcodeDetector` API with graceful camera fallback
- **Testing:** Unit tests (56/56 passing), TypeScript (`tsc --noEmit`), Playwright route & responsive checks

---

## Getting Started

### 1. Clone & Install

```bash
git clone [https://github.com/NylbertVO/repairproof.git](https://github.com/NylbertVO/repairproof.git)
cd repairproof
npm install

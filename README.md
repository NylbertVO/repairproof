# RepairProof

[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://nylbertvo-repairproof.vercel.app/)
[![React](https://img.shields.io/badge/React-Vite-5FA1CF?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-Light_River-9AC44B?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_RLS-193924?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)

A **B2B2C multi-tenant SaaS platform** built for smartphone and laptop repair shops. Shop owners choose and subscribe to monthly plans via manual UPI QR payments, run their entire shop floor, and offer live repair tracking to end-customers — while the Platform Owner monitors live usage, approves UTR payments, and controls shop access from a standalone **Super Admin Console**.

- 🌐 **Live App:** [nylbertvo-repairproof.vercel.app](https://nylbertvo-repairproof.vercel.app/)
- 💻 **Repository:** [github.com/NylbertVO/repairproof](https://github.com/NylbertVO/repairproof)
- 🎨 **Design System:** Light River (`#E5F1F9`, `#9AC44B`, `#5FA1CF`, `#5E8647`, `#193924`)

---

## 🏗️ Platform Architecture (3-Role B2B2C Model)

| Role | Route | Responsibilities |
| :--- | :--- | :--- |
| 🛡️ **Platform Owner (Super Admin)** | `/super-admin` | Monitors each shop's live plan & monthly order count, approves/rejects manual UPI QR UTR payments, edits plan pricing & limits, toggles Verified/Featured badges, pauses/suspends/rejects non-paying shops, and answers support tickets. Does not operate a shop. |
| 🏪 **Shop Owners & Technicians** | `/dashboard/*` | Selects a monthly plan, tracks live usage against plan limits, receives automatic upgrade prompts at 100% quota, manages jobs, inventory, QR stickers, warranties, day-book, suppliers, reminders, and multi-branch workspaces. |
| 👤 **End-Customers (Free)** | `/shops`, `/track/:token` | Discovers nearby active repair shops, books drop-offs, tracks repairs live, approves estimates, views receipts/warranties, and leaves verified 1–5 star reviews after delivery. |

---

## ✨ Key Features

### 🛡️ Platform Super Admin (`/super-admin`)
- 📊 **Live Businesses Table:** Real-time visibility of each shop's active plan, **Orders This Month** with progress bar, **All-Time Jobs**, **Limit Status** (`OK`, `Near Limit`, `Limit Reached`), and **Expiry Date** (with `Expired` badge).
- 🔒 **Access & Non-Payment Controls:** One-click **Pause**, **Activate**, **Suspend**, and **Reject**, plus an **Edit** modal for manual plan overrides, expiry updates, and directory badges.
- 💳 **Manual UPI QR Approvals:** Verify submitted UTR / Transaction IDs and **Approve (+30 Days)** (auto-refreshing payments and business status immediately) or **Reject** with admin remarks.
- 🏷️ **Dynamic Plans & Pricing:** Edit monthly ₹ rates, job limits, and feature lists live.
- 📲 **QR & Support Settings:** Configure UPI QR image URLs (with live load-error warning and fallback), UPI ID, WhatsApp, phone, and support email.
- 🎫 **Support Tickets:** Track and reply to incoming shop-owner requests.

### 🏪 Shop Operations & Enforcement (`/dashboard/*`)
- 📈 **Usage Meter & Automatic Upgrade Prompts:** Live monthly job meter on `/dashboard` (amber warning at `80%+`, red upgrade alert at `100%`) plus an automatic **Upgrade Required** modal on `/dashboard/jobs/new` linking to **Pay via UPI QR** (`/dashboard/billing`).
- ⛔ **Non-Payment Pause Lock:** Paused, suspended, or rejected shops see a full-width lock banner across Dashboard, Inventory, Bookings, and New Job with **Pay via UPI QR** and **Contact Admin** actions, disabling job creation, inventory edits, and bookings until reactivated.
- 🧾 **Job Intake & Barcode Scanner (`/dashboard/jobs/new`):** `RP-2026-XXXX` intake with duplicate-submission guard and mobile camera IMEI/serial barcode scanning (with safe `MediaStream` cleanup and manual fallback).
- 🔧 **Job Detail Workspace (`/dashboard/jobs/:id`):** Evidence photos, versioned estimates & approvals, atomic spare-parts deduction (with low-stock alerts), **₹0 Warranty Claim** tickets, **50mm × 30mm thermal QR sticker print**, digital receipts, and 30/90/180-day health checkup scheduling.
- 🏢 **Enterprise Modules:** Drop-off bookings conversion (`/dashboard/bookings`), spare parts inventory (`/dashboard/inventory`), Day-Book closing (`/dashboard/daybook`), supplier & purchase ledger (`/dashboard/suppliers`), service reminders with `wa.me` deep-links (`/dashboard/reminders`), and multi-branch creation/switching in `/dashboard/settings` and the header.
- 💰 **Billing & Support (`/dashboard/billing`, `/dashboard/support`):** Plan comparison, UPI QR display with `QRCodeSVG` fallback on broken image URLs, UTR submission, and ticket support.

### 👤 Customer Experience (`/shops` & `/track/:token`)
- 📍 **Nearby Shop Finder (`/shops`):** Location/radius, brand, and device filters; hides paused/suspended shops and surfaces Featured/Verified active shops with average star ratings.
- 🔍 **Live Tracking Portal (`/track/:token`):** Real-time status, evidence photos, estimate approvals, receipts, warranties, and Delivered-only 1–5 star reviews.
- 🧪 **Demo Previews:** `/track/demo`, `/track/preview`, and `/track/rp-2026-0002` render read-only sample data without mutating live records; all other invalid/expired/revoked tokens remain strictly verified via RPC.

---

## 💳 Default Monthly Subscription Tiers

Editable anytime inside **`/super-admin` → Plans & Pricing**:

| Plan | Price / Month | Monthly Job Limit | Highlights |
| :--- | :--- | :--- | :--- |
| **Free** | ₹0 | 30 jobs | Intake, basic status tracking, customer tracking link |
| **Starter** | ₹499 | 150 jobs | Evidence photos, versioned estimates, GST receipts, warranties, QR sticker print |
| **Pro** | ₹999 | Unlimited | Inventory auto-deduction, Day-Book, reminders, ₹0 warranty claims, supplier ledger, barcode scanner, reviews |
| **Enterprise** | ₹1,999 | Unlimited | Multi-branch support, Featured & Verified listing on `/shops`, priority support |

---

## 🛠️ Tech Stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Framer Motion
- **Deployment:** Vercel
- **Backend:** Supabase (Auth, PostgreSQL, Row Level Security, Storage, RPCs)
- **QR & Scanning:** `qrcode.react` (`QRCodeSVG`) + native `BarcodeDetector` API with graceful camera fallback
- **Quality Checks:** 56/56 unit tests, TypeScript (`tsc --noEmit`), production build, and Playwright route/responsive checks

---

## 🚀 Getting Started

### 1. Clone & Install

```bash
git clone [https://github.com/NylbertVO/repairproof.git](https://github.com/NylbertVO/repairproof.git)
cd repairproof
npm install

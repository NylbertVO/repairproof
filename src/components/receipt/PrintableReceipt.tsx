import React from 'react';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';
import type { EstimateItem, PortalWarrantyInfo } from '../../types';

export interface PrintableReceiptPayment {
  id: string;
  amount: number;
  method: string;
  paidAt: string;
  referenceNote?: string;
}

interface PrintableReceiptProps {
  business: {
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    pincode?: string;
    gstNumber?: string | null;
    receiptTerms?: string;
  };
  customer: {
    name: string;
    phone?: string;
    email?: string;
  };
  job: {
    repairNumber: string;
    deviceName: string;
    deviceType?: string;
    serialOrImei?: string;
    reportedIssue?: string;
    createdAt: string;
    status: string;
  };
  lineItems: EstimateItem[];
  taxRatePercent?: number;
  totalBillable: number;
  totalPaid: number;
  balanceDue: number;
  payments: PrintableReceiptPayment[];
  warranty?: PortalWarrantyInfo | null;
  /** 'preview' renders visible on screen AND print; 'print-only' hides on screen until printed */
  mode?: 'preview' | 'print-only';
}

function fmtInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const PrintableReceipt: React.FC<PrintableReceiptProps> = ({
  business,
  customer,
  job,
  lineItems,
  taxRatePercent = 0,
  totalBillable,
  totalPaid,
  balanceDue,
  payments,
  warranty,
  mode = 'preview',
}) => {
  const itemsSum = lineItems.reduce(
    (sum, item) => sum + (Number(item.quantity) || 1) * (Number(item.unitPrice) || 0),
    0
  );
  const taxAmount = Math.max(0, totalBillable - itemsSum);
  const showTaxRow = taxAmount > 0.5 || (taxRatePercent > 0 && itemsSum > 0);
  const effectiveGst =
    taxAmount > 0.5
      ? taxAmount
      : Math.round((itemsSum * taxRatePercent) / 100);

  const cityLine = [business.city, business.state, business.pincode]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(', ');
  const fullAddress = [business.address, cityLine]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(', ');

  const isPaid = balanceDue <= 0 && totalBillable > 0;
  const wrapperClass =
    mode === 'print-only'
      ? 'hidden print:block print-receipt-surface'
      : 'print-receipt-surface rounded-2xl border border-[#CBD5E1] bg-white text-[#0F172A] shadow-xl';

  return (
    <article className={`${wrapperClass} p-6 sm:p-8 print:p-0 print:border-0 print:shadow-none print:rounded-none`}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-[#E2E8F0] pb-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#193924]">
            Digital Service Receipt
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#0F172A] tracking-tight">
            {business.name}
          </h2>
          {fullAddress && (
            <p className="mt-1 text-xs text-[#475569] max-w-md leading-relaxed">
              {fullAddress}
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-[#475569]">
            {business.phone && <span>Tel: {business.phone}</span>}
            {business.email && <span>{business.email}</span>}
            {business.gstNumber && (
              <span className="font-mono font-semibold text-[#0F172A]">
                GSTIN: {business.gstNumber}
              </span>
            )}
          </div>
        </div>

        <div className="sm:text-right space-y-1 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 text-xs font-semibold text-[#0F172A] font-mono">
            {job.repairNumber}
          </div>
          <p className="text-xs text-[#475569]">
            Issued: <span className="font-medium text-[#0F172A]">{fmtDate(new Date().toISOString())}</span>
          </p>
          <p className="text-xs text-[#475569]">
            Intake: <span className="font-medium text-[#0F172A]">{fmtDate(job.createdAt)}</span>
          </p>
          <div className="pt-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                isPaid
                  ? 'bg-[#DCFCE7] text-[#166534] border border-[#86EFAC]'
                  : totalPaid > 0
                  ? 'bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D]'
                  : 'bg-[#F1F5F9] text-[#334155] border border-[#CBD5E1]'
              }`}
            >
              {isPaid && <CheckCircle2 className="w-3 h-3" />}
              {isPaid ? 'Paid in Full' : totalPaid > 0 ? 'Partial Payment' : 'Payment Pending'}
            </span>
          </div>
        </div>
      </div>

      {/* Customer & Device Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-b border-[#E2E8F0] py-5 text-sm">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748B]">
            Billed To
          </p>
          <p className="mt-1 font-semibold text-[#0F172A]">{customer.name}</p>
          {customer.phone && <p className="text-xs text-[#475569] tabular-nums">{customer.phone}</p>}
          {customer.email && <p className="text-xs text-[#475569]">{customer.email}</p>}
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748B]">
            Device Serviced
          </p>
          <p className="mt-1 font-semibold text-[#0F172A]">{job.deviceName}</p>
          <div className="text-xs text-[#475569] space-y-0.5 mt-0.5">
            {job.deviceType && <p>Category: {job.deviceType}</p>}
            {job.serialOrImei && (
              <p className="font-mono">Serial/IMEI: {job.serialOrImei}</p>
            )}
            {job.reportedIssue && <p>Issue: {job.reportedIssue}</p>}
          </div>
        </div>
      </div>

      {/* Itemized Table */}
      <div className="py-5">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="border-b border-[#CBD5E1] text-[10px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
              <th className="py-2 text-left">Description</th>
              <th className="py-2 text-left w-24 hidden sm:table-cell">Type</th>
              <th className="py-2 text-right w-14">Qty</th>
              <th className="py-2 text-right w-28">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {lineItems.length > 0 ? (
              lineItems.map((item) => {
                const rowTotal = (Number(item.quantity) || 1) * (Number(item.unitPrice) || 0);
                return (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 text-[#0F172A] font-medium">
                      {item.description}
                    </td>
                    <td className="py-2.5 capitalize text-xs text-[#64748B] hidden sm:table-cell">
                      {item.type}
                    </td>
                    <td className="py-2.5 text-right text-[#475569] tabular-nums">
                      {item.quantity}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-[#0F172A] tabular-nums">
                      {fmtInr(rowTotal)}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td className="py-2.5 text-[#0F172A] font-medium" colSpan={3}>
                  Repair &amp; service charge ({job.deviceName})
                </td>
                <td className="py-2.5 text-right font-semibold text-[#0F172A] tabular-nums">
                  {fmtInr(totalBillable)}
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Totals */}
        <div className="mt-4 flex justify-end">
          <div className="w-full sm:w-72 space-y-1.5 text-sm border-t border-[#E2E8F0] pt-3">
            {lineItems.length > 0 && showTaxRow && (
              <>
                <div className="flex justify-between text-[#475569]">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{fmtInr(itemsSum)}</span>
                </div>
                <div className="flex justify-between text-[#475569]">
                  <span>
                    GST {taxRatePercent > 0 ? `(${taxRatePercent}%)` : '& Taxes'}
                  </span>
                  <span className="tabular-nums">{fmtInr(effectiveGst)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between text-base font-bold text-[#0F172A] pt-1 border-t border-[#CBD5E1]">
              <span>Total Amount</span>
              <span className="tabular-nums">{fmtInr(totalBillable)}</span>
            </div>
            <div className="flex justify-between text-[#166534] font-medium">
              <span>Amount Paid</span>
              <span className="tabular-nums">{fmtInr(totalPaid)}</span>
            </div>
            <div className="flex justify-between font-semibold text-[#0F172A]">
              <span>Balance Due</span>
              <span className="tabular-nums">{fmtInr(Math.max(0, balanceDue))}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Payments Recorded */}
      {payments.length > 0 && (
        <div className="border-t border-[#E2E8F0] py-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#64748B] mb-2">
            Payment Transactions
          </p>
          <div className="space-y-1.5 text-xs">
            {payments.map((pm) => (
              <div
                key={pm.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2"
              >
                <div className="flex items-center gap-2 text-[#0F172A]">
                  <span className="font-semibold">{pm.method}</span>
                  <span className="text-[#64748B]">• {fmtDate(pm.paidAt)}</span>
                  {pm.referenceNote && (
                    <span className="font-mono text-[11px] text-[#475569]">
                      Ref: {pm.referenceNote}
                    </span>
                  )}
                </div>
                <span className="font-bold text-[#166534] tabular-nums">
                  {fmtInr(pm.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Warranty Summary */}
      {warranty && warranty.durationDays > 0 && (
        <div className="border-t border-[#E2E8F0] py-4">
          <div className="flex items-start gap-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] px-3.5 py-3">
            <ShieldCheck className="w-4 h-4 text-[#166534] shrink-0 mt-0.5" />
            <div className="text-xs text-[#14532D] leading-relaxed">
              <p className="font-bold">
                {warranty.durationDays}-Day Service Warranty ({warranty.status === 'active' ? 'Active' : 'Expired'})
              </p>
              <p className="mt-0.5">
                Valid from {fmtDate(warranty.startDate)} to {fmtDate(warranty.expiryDate)}.
                {warranty.coveredComponents ? ` Covers: ${warranty.coveredComponents}` : ''}
              </p>
              {warranty.exclusions && (
                <p className="mt-0.5 text-[#166534]/85">
                  Exclusions: {warranty.exclusions}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Footer Terms */}
      <div className="border-t border-[#E2E8F0] pt-4 text-[11px] text-[#64748B] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <p className="max-w-lg leading-relaxed">
          {business.receiptTerms ||
            'Please retain this digital receipt for warranty validation. Subject to inspection of physical and liquid damage exclusions.'}
        </p>
        <p className="font-semibold text-[#0F172A] shrink-0">
          Verified Digital Copy
        </p>
      </div>
    </article>
  );
};

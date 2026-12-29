import { motion } from 'framer-motion';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSearch,
  FileText,
  PackageCheck,
  PauseCircle,
  Send,
  ShieldCheck,
  Wrench,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import type { RepairStatus } from '../../types';

interface StatusStyle {
  label: string;
  classes: string;
  Icon: LucideIcon;
}

const STATUS_MAP: Record<RepairStatus, StatusStyle> = {
  Received: {
    label: 'Received',
    classes: 'bg-[#E5F1F9]/10 text-[#E5F1F9] border-[#E5F1F9]/22',
    Icon: PackageCheck,
  },
  'Inspection Pending': {
    label: 'Inspection Pending',
    classes: 'bg-[#5FA1CF]/18 text-[#E5F1F9] border-[#5FA1CF]/40',
    Icon: FileSearch,
  },
  Diagnosed: {
    label: 'Diagnosed',
    classes: 'bg-[#5FA1CF]/22 text-[#F8FCFF] border-[#5FA1CF]/45',
    Icon: ClipboardCheck,
  },
  'Estimate Sent': {
    label: 'Estimate Sent',
    classes: 'bg-[#5E8647]/30 text-[#E5F1F9] border-[#9AC44B]/38',
    Icon: Send,
  },
  'Awaiting Approval': {
    label: 'Awaiting Approval',
    classes: 'bg-amber-500/18 text-amber-200 border-amber-400/45',
    Icon: Clock,
  },
  Approved: {
    label: 'Approved',
    classes: 'bg-[#9AC44B]/22 text-[#F8FCFF] border-[#9AC44B]/50',
    Icon: CheckCircle2,
  },
  'In Progress': {
    label: 'In Progress',
    classes: 'bg-[#5E8647]/38 text-[#F8FCFF] border-[#9AC44B]/48 shadow-[0_0_12px_rgba(154,196,75,0.16)]',
    Icon: Wrench,
  },
  'Waiting for Parts': {
    label: 'Waiting for Parts',
    classes: 'bg-amber-500/14 text-amber-200 border-amber-400/38',
    Icon: PauseCircle,
  },
  'Quality Check': {
    label: 'Quality Check',
    classes: 'bg-[#5FA1CF]/22 text-[#E5F1F9] border-[#5FA1CF]/48',
    Icon: ShieldCheck,
  },
  'Ready for Pickup': {
    label: 'Ready for Pickup',
    classes: 'bg-[#9AC44B]/24 text-[#F8FCFF] border-[#9AC44B]/55',
    Icon: FileText,
  },
  Delivered: {
    label: 'Delivered',
    classes: 'bg-[#9AC44B]/28 text-[#F8FCFF] border-[#9AC44B]/60 shadow-[0_0_12px_rgba(154,196,75,0.2)]',
    Icon: CheckCircle2,
  },
  Cancelled: {
    label: 'Cancelled',
    classes: 'bg-rose-500/18 text-rose-200 border-rose-400/45',
    Icon: XCircle,
  },
};

interface StatusBadgeProps {
  status: RepairStatus;
  compact?: boolean;
}

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const style = STATUS_MAP[status] ?? STATUS_MAP.Received;
  const { Icon } = style;

  return (
    <motion.span
      key={status}
      initial={{ opacity: 0.72, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ scale: 1.04 }}
      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
      className={`inline-flex items-center gap-1.5 rounded-full border backdrop-blur-md font-medium whitespace-nowrap shrink-0 ${
        compact ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      } ${style.classes}`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
      <span>{style.label}</span>
    </motion.span>
  );
}

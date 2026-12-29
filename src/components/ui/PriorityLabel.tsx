import type { RepairPriority } from '../../types';

const PRIORITY_STYLES: Record<RepairPriority, { dot: string; text: string }> = {
  Low: { dot: 'bg-[#E5F1F9]/45', text: 'text-[#E5F1F9]/60' },
  Normal: { dot: 'bg-[#5FA1CF]', text: 'text-[#E5F1F9]/85' },
  High: { dot: 'bg-amber-400', text: 'text-amber-300' },
  Urgent: { dot: 'bg-rose-400', text: 'text-rose-300 font-semibold' },
};

export function PriorityLabel({ priority }: { priority: RepairPriority }) {
  const style = PRIORITY_STYLES[priority] ?? PRIORITY_STYLES.Normal;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs whitespace-nowrap ${style.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{priority}</span>
    </span>
  );
}

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  Icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6 bg-[#193924]/50 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl">
      <div className="w-12 h-12 rounded-xl bg-[#0E2115]/60 border border-[#E5F1F9]/[0.14] flex items-center justify-center mb-4">
        <Icon className="w-5 h-5 text-[#9AC44B]" />
      </div>
      <h3 className="font-display text-base font-semibold text-[#F8FCFF] tracking-tight">{title}</h3>
      <p className="text-sm text-[#E5F1F9]/70 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

import { useState } from 'react';
import type { PhotoCategory } from '../../types';
import { isRenderableEvidenceUrl } from '../../utils/evidenceHelpers';
import { EvidenceCard } from './EvidenceCard';

interface EvidenceImageProps {
  src: string;
  alt: string;
  category?: PhotoCategory;
  timestamp?: string;
  deviceTag?: string;
  className?: string;
  aspectClassName?: string;
}

/**
 * Renders Supabase signed URLs, local blob previews, and data URLs safely.
 * Falls back to a styled Light River EvidenceCard for demo paths or broken loads.
 */
export function EvidenceImage({
  src,
  alt,
  category = 'before',
  timestamp,
  deviceTag,
  className = '',
  aspectClassName = 'aspect-video',
}: EvidenceImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const canRender = isRenderableEvidenceUrl(src) && failedSrc !== src;

  if (!canRender) {
    return (
      <EvidenceCard
        variant={category}
        timestamp={timestamp}
        deviceTag={deviceTag}
        className={className}
      />
    );
  }

  return (
    <div
      className={`relative ${aspectClassName} w-full overflow-hidden rounded-xl border border-[#E5F1F9]/[0.14] bg-[#0B1B11] ${className}`}
    >
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
  );
}

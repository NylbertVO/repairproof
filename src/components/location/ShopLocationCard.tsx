import React, { useState } from 'react';
import { MapPin, Navigation, Phone, ExternalLink } from 'lucide-react';
import { buildDirectionsUrl, buildOsmEmbedUrl } from '../../utils/phase6Helpers';

interface ShopLocationCardProps {
  name: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  latitude?: number | null;
  longitude?: number | null;
  googleMapsUrl?: string | null;
  compact?: boolean;
}

export const ShopLocationCard: React.FC<ShopLocationCardProps> = ({
  name,
  phone,
  address,
  city,
  state,
  pincode,
  latitude,
  longitude,
  googleMapsUrl,
  compact = false,
}) => {
  const [mapFailed, setMapFailed] = useState(false);

  const cityStatePin = [city, state, pincode]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(', ');
  const fullAddress = [address, cityStatePin]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(', ');

  const directionsUrl = buildDirectionsUrl({
    googleMapsUrl,
    latitude,
    longitude,
    address,
    city,
    pincode,
  });

  const osmEmbedUrl = buildOsmEmbedUrl(latitude, longitude);
  const hasCoordinates =
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude);

  if (!fullAddress && !hasCoordinates && !directionsUrl) {
    return null;
  }

  return (
    <section
      aria-label="Service center location"
      className="rounded-2xl border border-[#E5F1F9]/14 bg-[#0E2115]/80 p-5 sm:p-6 backdrop-blur-xl shadow-[0_18px_50px_rgba(0,0,0,0.28)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5FA1CF]">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            Service Center Location
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-[#E5F1F9] leading-snug">
            {name}
          </h3>
          {fullAddress && (
            <p className="text-sm text-[#E5F1F9]/75 leading-relaxed max-w-xl">
              {fullAddress}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-[#E5F1F9]/65">
            {phone && (
              <a
                href={`tel:${phone}`}
                className="inline-flex items-center gap-1.5 text-[#E5F1F9]/80 hover:text-[#9AC44B] transition-colors tabular-nums"
              >
                <Phone className="w-3.5 h-3.5 text-[#5FA1CF]" />
                {phone}
              </a>
            )}
            {hasCoordinates && (
              <span className="font-mono text-[11px] text-[#E5F1F9]/55 tabular-nums">
                {latitude!.toFixed(4)}° N, {longitude!.toFixed(4)}° E
              </span>
            )}
          </div>
        </div>

        {directionsUrl && (
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#9AC44B] px-4 py-2.5 text-sm font-semibold text-[#0B1B11] shadow-[0_0_24px_rgba(154,196,75,0.28)] hover:bg-[#A9D259] transition-all"
          >
            <Navigation className="w-4 h-4" />
            Get Directions
            <ExternalLink className="w-3.5 h-3.5 opacity-75" />
          </a>
        )}
      </div>

      {!compact && (
        <div className="mt-4 overflow-hidden rounded-xl border border-[#E5F1F9]/12 bg-[#0B1B11]">
          {osmEmbedUrl && !mapFailed ? (
            <div className="relative h-48 sm:h-56 w-full">
              <iframe
                title={`Map preview for ${name}`}
                src={osmEmbedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                sandbox="allow-scripts allow-same-origin"
                onError={() => setMapFailed(true)}
                className="h-full w-full border-0 grayscale-[20%] contrast-[1.04]"
              />
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-4 bg-gradient-to-r from-[#193924]/70 to-[#0E2115]/90">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#5FA1CF]/15 border border-[#5FA1CF]/30 flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4 text-[#5FA1CF]" />
                </div>
                <div>
                  <p className="text-sm font-medium text-[#E5F1F9]">
                    {hasCoordinates ? 'Coordinates pinned' : 'Pickup address ready'}
                  </p>
                  <p className="text-xs text-[#E5F1F9]/60 mt-0.5">
                    {hasCoordinates
                      ? `${latitude!.toFixed(5)}, ${longitude!.toFixed(5)} — open directions for turn-by-turn navigation.`
                      : fullAddress || 'Tap Get Directions to navigate to the shop.'}
                  </p>
                </div>
              </div>
              {directionsUrl && (
                <a
                  href={directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-[#5FA1CF] hover:text-[#E5F1F9] transition-colors whitespace-nowrap"
                >
                  Open in Maps →
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

import { motion } from 'framer-motion';
import {
  ArrowRight,
  Crosshair,
  ExternalLink,
  Laptop,
  MapPin,
  Navigation,
  Phone,
  Search,
  Smartphone,
  Star,
  Store,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ChipAssemblyBackdrop } from '../components/ui/ChipAssemblyBackdrop';
import { AuroraBackdrop } from '../components/ui/MotionPrimitives';
import { RepairProofLogo } from '../components/ui/RepairProofLogo';
import { discoverRepairShops, listBrands } from '../services/phase8Service';
import type { Brand, PublicRepairShop } from '../types';
import { buildDirectionsUrl } from '../utils/phase6Helpers';
import {
  formatDistanceKm,
  lookupCityCoordinates,
  RADIUS_OPTIONS_KM,
} from '../utils/phase8Helpers';
import { formatRatingBadge } from '../utils/phase9Helpers';

export function ShopsFinderPage() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [shops, setShops] = useState<PublicRepairShop[]>([]);
  const [loading, setLoading] = useState(true);
  const [isFallback, setIsFallback] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [deviceFilter, setDeviceFilter] = useState<'all' | 'smartphone' | 'laptop'>('all');
  const [brandFilter, setBrandFilter] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(25);

  const [searchInput, setSearchInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number; label: string } | null>(
    null
  );
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    listBrands()
      .then((res) => {
        if (!cancelled) setBrands(res.brands);
      })
      .catch(() => {
        // brand dropdown remains safely populated with empty/fallback
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg('');
    discoverRepairShops({
      coords: userCoords ? { lat: userCoords.lat, lng: userCoords.lng } : null,
      radiusKm,
      query: userCoords ? undefined : appliedQuery,
      brand: brandFilter || undefined,
      category: deviceFilter,
    })
      .then((res) => {
        if (cancelled) return;
        setShops(res.shops);
        setIsFallback(res.isFallback);
        if (res.error) setErrorMsg(res.error);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : 'Unable to search nearby shops.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [userCoords, radiusKm, appliedQuery, brandFilter, deviceFilter]);

  const filteredBrandsForDropdown = useMemo(() => {
    if (deviceFilter === 'all') return brands;
    return brands.filter((b) => b.category === deviceFilter || b.category === 'both');
  }, [brands, deviceFilter]);

  const handleUseMyLocation = () => {
    setGeoNotice('');
    if (!navigator.geolocation) {
      setGeoNotice('Geolocation is unavailable in this browser. Search by city or pincode instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: 'Your current location',
        });
        setAppliedQuery('');
        setLocating(false);
      },
      () => {
        setGeoNotice(
          'Location permission denied. Enter a city or pincode (e.g. Bengaluru, 560038, Mumbai).'
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleManualSearch = (e: FormEvent) => {
    e.preventDefault();
    setGeoNotice('');
    const q = searchInput.trim();
    if (!q) {
      setUserCoords(null);
      setAppliedQuery('');
      return;
    }
    const matchedCoords = lookupCityCoordinates(q);
    if (matchedCoords) {
      setUserCoords(matchedCoords);
      setAppliedQuery(q);
    } else {
      setUserCoords(null);
      setAppliedQuery(q);
    }
  };

  const clearLocationFilter = () => {
    setUserCoords(null);
    setSearchInput('');
    setAppliedQuery('');
    setGeoNotice('');
  };

  const clearAllFilters = () => {
    setDeviceFilter('all');
    setBrandFilter('');
    setRadiusKm(25);
    clearLocationFilter();
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#193924] via-[#0B1B11] to-[#0B1B11] text-[#E5F1F9] overflow-x-clip relative">
      <ChipAssemblyBackdrop />
      <AuroraBackdrop subtle />

      {/* Public Navbar */}
      <header className="sticky top-0 z-40 h-16 border-b border-[#E5F1F9]/[0.14] bg-[#0E2115]/82 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <RepairProofLogo size="sm" />
          </Link>
          <nav className="hidden md:flex items-center gap-7 text-sm text-[#E5F1F9]/75">
            <Link to="/" className="hover:text-[#F8FCFF] transition-colors">
              Home
            </Link>
            <Link to="/track/rp-2026-0002" className="hover:text-[#5FA1CF] transition-colors">
              Tracking Demo
            </Link>
            <Link to="/customer/login" className="hover:text-[#5FA1CF] transition-colors">
              Customer Portal
            </Link>
            <Link to="/login" className="hover:text-[#F8FCFF] transition-colors">
              Shop Login
            </Link>
          </nav>
          <Link
            to="/customer/login"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#5FA1CF]/40 bg-[#5FA1CF]/15 hover:bg-[#5FA1CF]/25 text-xs font-semibold text-[#F8FCFF] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Customer Login</span>
          </Link>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 py-10 sm:py-14 space-y-8">
        {/* Hero Header */}
        <div className="max-w-3xl space-y-3">
          <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#9AC44B]">
            <MapPin className="w-3.5 h-3.5" />
            Verified Smartphone &amp; Laptop Centers
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#F8FCFF] leading-[1.08]">
            Find a trusted repair shop{' '}
            <span className="bg-gradient-to-r from-[#5FA1CF] to-[#9AC44B] bg-clip-text text-transparent">
              near you.
            </span>
          </h1>
          <p className="text-sm sm:text-base text-[#E5F1F9]/74 leading-relaxed">
            Filter by exact brand support, compare distance, get Google Maps directions, and book a
            drop-off slot with zero device passwords or PINs ever required.
          </p>
        </div>

        {/* Search & Filters Panel */}
        <section className="rounded-2xl border border-[#E5F1F9]/[0.16] bg-[#0E2115]/82 backdrop-blur-2xl p-4 sm:p-6 space-y-4 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.75)]">
          <div className="flex flex-col lg:flex-row gap-3">
            <form onSubmit={handleManualSearch} className="flex-1 flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#E5F1F9]/48 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Enter city or pincode (e.g. Bengaluru, 560038, Mumbai)…"
                  aria-label="Search city or pincode"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0B1B11] border border-[#E5F1F9]/[0.16] text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/44 focus:border-[#5FA1CF] focus:ring-2 focus:ring-[#5FA1CF]/30 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#193924] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.18] text-xs font-semibold text-[#F8FCFF] cursor-pointer transition-colors whitespace-nowrap"
              >
                Search Area
              </button>
            </form>

            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#5FA1CF]/18 hover:bg-[#5FA1CF]/28 border border-[#5FA1CF]/45 text-xs font-semibold text-[#F8FCFF] cursor-pointer transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <Crosshair className="w-4 h-4 text-[#5FA1CF]" />
              {locating ? 'Detecting GPS…' : 'Use My Location'}
            </button>
          </div>

          {userCoords && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#5FA1CF]/15 border border-[#5FA1CF]/40 text-[#E5F1F9]">
                <Navigation className="w-3 h-3 text-[#5FA1CF]" />
                Centered near: <strong>{userCoords.label}</strong>
                <button
                  type="button"
                  onClick={clearLocationFilter}
                  aria-label="Clear location"
                  className="ml-1 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            </div>
          )}

          {geoNotice && (
            <p className="text-xs text-amber-200 bg-amber-500/12 border border-amber-400/30 rounded-lg px-3 py-2">
              {geoNotice}
            </p>
          )}

          {/* Filter Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 pt-3 border-t border-[#E5F1F9]/[0.1]">
            {/* Device Type chips */}
            <div className="lg:col-span-5 flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: 'All Devices', icon: Store },
                  { id: 'smartphone', label: 'Smartphone', icon: Smartphone },
                  { id: 'laptop', label: 'Laptop', icon: Laptop },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = deviceFilter === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setDeviceFilter(id);
                      setBrandFilter('');
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium border cursor-pointer transition-all ${
                      active
                        ? 'bg-[#9AC44B] text-[#0B1B11] border-[#9AC44B] font-semibold'
                        : 'bg-[#0B1B11]/70 text-[#E5F1F9]/78 border-[#E5F1F9]/[0.14] hover:border-[#5FA1CF]/50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Brand dropdown */}
            <div className="lg:col-span-4">
              <label htmlFor="shop-brand-filter" className="sr-only">
                Filter by Brand
              </label>
              <select
                id="shop-brand-filter"
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-[#0B1B11] border border-[#E5F1F9]/[0.16] text-xs text-[#F8FCFF] focus:border-[#5FA1CF] focus:outline-none"
              >
                <option value="">All Supported Brands</option>
                {filteredBrandsForDropdown.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Radius chips */}
            <div className="lg:col-span-3 flex items-center gap-1.5">
              <label htmlFor="shop-radius-filter" className="sr-only">
                Search Radius
              </label>
              <select
                id="shop-radius-filter"
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-xl bg-[#0B1B11] border border-[#E5F1F9]/[0.16] text-xs text-[#F8FCFF] font-mono focus:border-[#5FA1CF] focus:outline-none"
              >
                {RADIUS_OPTIONS_KM.map((r) => (
                  <option key={r} value={r}>
                    Within {r} km
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {isFallback && (
          <div className="p-3.5 rounded-xl bg-[#5FA1CF]/12 border border-[#5FA1CF]/30 text-xs text-[#E5F1F9]/88">
            Showing verified preview shops while database migration{' '}
            <span className="font-mono">006_phase8_nearby_shops_brands_bookings.sql</span> is
            pending. Once executed in Supabase SQL Editor, live listed RepairProof shops appear
            automatically.
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/35 text-xs text-rose-200"
          >
            {errorMsg}
          </div>
        )}

        {/* Shop Cards Grid */}
        {loading ? (
          <div className="py-20 flex flex-col items-center gap-3 text-sm text-[#E5F1F9]/70">
            <div className="w-8 h-8 rounded-full border-2 border-[#5FA1CF]/30 border-t-[#9AC44B] animate-spin" />
            <span>Searching nearby verified repair centers…</span>
          </div>
        ) : shops.length === 0 ? (
          <div className="rounded-2xl border border-[#E5F1F9]/[0.14] bg-[#0E2115]/80 backdrop-blur-xl p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#5FA1CF]/15 border border-[#5FA1CF]/35 flex items-center justify-center mx-auto">
              <MapPin className="w-6 h-6 text-[#5FA1CF]" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-xl font-bold text-[#F8FCFF]">
                No repair shops found in this range
              </h2>
              <p className="text-sm text-[#E5F1F9]/68 max-w-md mx-auto">
                Try expanding your search radius, clearing the brand filter, or searching a major
                city like Bengaluru, Mumbai, New Delhi, or Hyderabad.
              </p>
            </div>
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-xs font-bold text-[#0B1B11] cursor-pointer transition-colors"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-[#E5F1F9]/60">
              Showing <strong className="text-[#F8FCFF] font-mono">{shops.length}</strong>{' '}
              verified repair {shops.length === 1 ? 'center' : 'centers'}
              {userCoords ? ` within ${radiusKm} km` : ''}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {shops.map((shop) => {
                const distanceLabel = formatDistanceKm(shop.distanceKm);
                const mapsUrl = buildDirectionsUrl({
                  googleMapsUrl: shop.googleMapsUrl,
                  latitude: shop.latitude,
                  longitude: shop.longitude,
                  address: shop.addressLine,
                  city: shop.city,
                  pincode: shop.pincode,
                });
                const displayedBrands = shop.supportedBrands.slice(0, 6);
                const overflowCount = Math.max(0, shop.supportedBrands.length - displayedBrands.length);

                return (
                  <motion.article
                    key={shop.id}
                    whileHover={{ y: -3 }}
                    className="rounded-2xl border border-[#E5F1F9]/[0.14] hover:border-[#9AC44B]/45 bg-[#0E2115]/84 backdrop-blur-xl p-5 flex flex-col justify-between gap-4 transition-colors shadow-[0_18px_40px_-24px_rgba(0,0,0,0.75)]"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0">
                          <h2 className="font-display text-lg font-bold text-[#F8FCFF] leading-snug">
                            {shop.name}
                          </h2>
                          <p className="text-xs text-[#E5F1F9]/65 mt-0.5 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#5FA1CF] shrink-0 mt-0.5" />
                            <span>
                              {[shop.addressLine, shop.city, shop.pincode]
                                .filter(Boolean)
                                .join(', ')}
                            </span>
                          </p>
                        </div>
                        {distanceLabel && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#5FA1CF]/18 border border-[#5FA1CF]/45 text-[11px] font-mono font-semibold text-[#5FA1CF] whitespace-nowrap shrink-0">
                            {distanceLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#9AC44B]/40 bg-[#9AC44B]/12 px-2.5 py-0.5 font-medium text-[#9AC44B]">
                          <Star className="w-3 h-3 fill-[#9AC44B] text-[#9AC44B]" />
                          {formatRatingBadge(shop.avgRating, shop.reviewCount)}
                        </span>
                        {shop.phone && (
                          <span className="text-[#E5F1F9]/70 inline-flex items-center gap-1.5 font-mono">
                            <Phone className="w-3.5 h-3.5 text-[#5FA1CF]" />
                            {shop.phone}
                          </span>
                        )}
                      </div>

                      {displayedBrands.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {displayedBrands.map((br) => (
                            <span
                              key={br.id}
                              className="px-2.5 py-0.5 rounded-full bg-[#193924]/80 border border-[#E5F1F9]/[0.12] text-[11px] text-[#E5F1F9]/85"
                            >
                              {br.name}
                            </span>
                          ))}
                          {overflowCount > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-[#193924]/45 text-[11px] font-mono text-[#E5F1F9]/60">
                              +{overflowCount} more
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#E5F1F9]/[0.1]">
                      {mapsUrl ? (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#193924]/70 hover:bg-[#1F472D] border border-[#E5F1F9]/[0.16] text-xs font-medium text-[#E5F1F9] transition-colors"
                        >
                          <span>Get Directions</span>
                          <ExternalLink className="w-3 h-3 text-[#5FA1CF]" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center justify-center px-3 py-2.5 rounded-xl bg-[#0B1B11]/50 border border-[#E5F1F9]/[0.08] text-xs text-[#E5F1F9]/40">
                          Address Only
                        </span>
                      )}

                      <Link
                        to={`/shops/${shop.id}/book`}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#9AC44B] hover:bg-[#A9D259] text-xs font-bold text-[#0B1B11] shadow-[0_0_20px_rgba(154,196,75,0.28)] transition-all whitespace-nowrap"
                      >
                        <span>Book Drop-off</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

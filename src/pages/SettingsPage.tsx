import { CheckCircle2, Crosshair, MapPin, RotateCcw, Shield } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { ShopLocationCard } from '../components/location/ShopLocationCard';
import { BrandSelectionCard } from '../components/settings/BrandSelectionCard';
import { BranchesCard } from '../components/settings/BranchesCard';
import { useAppState } from '../context/AppContext';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

export function SettingsPage() {
  const { business, currentRole, updateBusinessSettings, resetDemoData } = useAppState();
  const { activeBusiness, refreshWorkspace } = useAuth();
  const [form, setForm] = useState(business);
  const [saved, setSaved] = useState(false);
  const [saveNotice, setSaveNotice] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');

  useEffect(() => {
    setForm(business);
  }, [business]);

  if (currentRole !== 'owner') {
    return (
      <DashboardLayout>
        <div className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-10 text-center max-w-xl mx-auto mt-8">
          <Shield className="w-8 h-8 text-[#9AC44B] mx-auto mb-3" />
          <h2 className="font-display text-xl font-bold text-[#F8FCFF]">Owner Access Required</h2>
          <p className="text-sm text-[#E5F1F9]/72 mt-2">
            Business profile, shop location, GST settings, and warranty defaults can only be
            modified by verified workspace owners.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  const handleUseCurrentLocation = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 1_000_000) / 1_000_000;
        const lng = Math.round(pos.coords.longitude * 1_000_000) / 1_000_000;
        setForm((p) => ({
          ...p,
          latitude: lat,
          longitude: lng,
          googleMapsUrl:
            p.googleMapsUrl && p.googleMapsUrl.trim().length > 0
              ? p.googleMapsUrl
              : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`,
        }));
        setLocating(false);
      },
      (err) => {
        setGeoError(err.message || 'Unable to access current location.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError('');
    setSaveNotice('');
    setSaving(true);

    const safeLat =
      typeof form.latitude === 'number' && Number.isFinite(form.latitude) ? form.latitude : null;
    const safeLng =
      typeof form.longitude === 'number' && Number.isFinite(form.longitude)
        ? form.longitude
        : null;
    const safeMapsUrl = form.googleMapsUrl?.trim() || null;

    if (safeMapsUrl && !/^https?:\/\//i.test(safeMapsUrl)) {
      setSaveError('Google Maps link must start with https:// or http://');
      setSaving(false);
      return;
    }

    if (supabase && activeBusiness) {
      const extendedPayload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        address_line: form.address.trim() || null,
        city: form.city.trim() || null,
        state: form.state.trim() || null,
        pincode: form.pincode?.trim() || null,
        latitude: safeLat,
        longitude: safeLng,
        google_maps_url: safeMapsUrl,
        gst_number: form.gstNumber.trim() || null,
        tax_rate_percent: Number(form.defaultGstRate) || 0,
        is_listed_publicly: form.isListedPublicly !== false,
      };

      const { error } = await supabase
        .from('businesses')
        .update(extendedPayload)
        .eq('id', activeBusiness.id);

      if (error) {
        const msg = (error.message ?? '').toLowerCase();
        const isMissingCol =
          error.code === 'PGRST204' ||
          error.code === '42703' ||
          msg.includes('column') ||
          msg.includes('schema cache');

        if (isMissingCol) {
          const { error: fallbackError } = await supabase
            .from('businesses')
            .update({
              name: form.name.trim(),
              phone: form.phone.trim(),
              email: form.email.trim(),
              address: form.address.trim(),
            })
            .eq('id', activeBusiness.id);

          if (fallbackError) {
            setSaveError(fallbackError.message);
            setSaving(false);
            return;
          }
          setSaveNotice(
            'Profile saved. Run migrations 005 & 006 in Supabase SQL Editor to persist map coordinates, GST, and Nearby Finder listing status.'
          );
        } else {
          setSaveError(error.message);
          setSaving(false);
          return;
        }
      }
      await refreshWorkspace();
    }

    updateBusinessSettings({
      ...form,
      latitude: safeLat,
      longitude: safeLng,
      googleMapsUrl: safeMapsUrl ?? '',
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2800);
  };

  const handleReset = () => {
    resetDemoData();
    setSaved(false);
    setSaveError('');
    setSaveNotice('');
  };

  const inputCls =
    'w-full px-3.5 py-2 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-xl text-sm text-[#F8FCFF] placeholder-[#E5F1F9]/45 focus:ring-2 focus:ring-[#5FA1CF]/35 focus:border-[#5FA1CF] focus:outline-none transition-all';

  return (
    <DashboardLayout>
      <div className="max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F8FCFF] tracking-tight">
              Business Settings
            </h2>
            <p className="text-sm text-[#E5F1F9]/72 mt-1">
              Configure your shop identity, pickup directions, INR GST defaults, and warranty terms.
            </p>
          </div>
          {saved && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#9AC44B]/18 border border-[#9AC44B]/45 text-xs font-medium text-[#9AC44B]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Settings saved
            </span>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          {saveError && (
            <div
              className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-xs text-rose-300"
              role="alert"
            >
              {saveError}
            </div>
          )}

          {saveNotice && (
            <div className="p-3.5 rounded-xl bg-[#5FA1CF]/12 border border-[#5FA1CF]/30 text-xs text-[#E5F1F9]/90">
              {saveNotice}
            </div>
          )}

          {/* Identity & Logo Placeholder */}
          <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-5">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">Business Profile</h3>

            <div className="flex items-center gap-4 pb-4 border-b border-[#E5F1F9]/[0.14]">
              <div className="w-16 h-16 rounded-2xl bg-[#9AC44B]/15 border border-[#9AC44B]/30 flex items-center justify-center font-display text-xl font-bold text-[#9AC44B] shrink-0">
                {form.logoInitials || 'RP'}
              </div>
              <div>
                <p className="text-sm font-medium text-[#F8FCFF]">Shop Logo Placeholder</p>
                <p className="text-xs text-[#E5F1F9]/72 mt-0.5">
                  Shown on customer tracking links, printed receipts, and warranty certificates.
                </p>
                <div className="mt-2">
                  <label htmlFor="s-initials" className="sr-only">
                    Logo Initials
                  </label>
                  <input
                    id="s-initials"
                    type="text"
                    maxLength={3}
                    value={form.logoInitials}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, logoInitials: e.target.value.toUpperCase() }))
                    }
                    className="w-20 px-2.5 py-1 bg-[#0E2115] border border-[#E5F1F9]/[0.14] rounded-lg text-xs font-mono text-[#F8FCFF] text-center"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="s-name" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Business Name
                </label>
                <input
                  id="s-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="s-owner" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Owner Name
                </label>
                <input
                  id="s-owner"
                  type="text"
                  value={form.ownerName}
                  onChange={(e) => setForm((p) => ({ ...p, ownerName: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="s-phone" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Phone Number
                </label>
                <input
                  id="s-phone"
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="s-email" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Contact Email
                </label>
                <input
                  id="s-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* Shop Location & Directions */}
          <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-[#F8FCFF] flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#5FA1CF]" />
                  Shop Location &amp; Directions
                </h3>
                <p className="text-xs text-[#E5F1F9]/65 mt-0.5">
                  Displayed on customer tracking links and the Customer Portal for easy pickup.
                </p>
              </div>
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                disabled={locating}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5FA1CF]/15 hover:bg-[#5FA1CF]/25 border border-[#5FA1CF]/35 text-xs font-medium text-[#E5F1F9] disabled:opacity-60 cursor-pointer transition-colors"
              >
                <Crosshair className="w-3.5 h-3.5 text-[#5FA1CF]" />
                {locating ? 'Locating…' : 'Use My Current Location'}
              </button>
            </div>

            {geoError && (
              <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-3 py-2">
                {geoError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2 lg:col-span-3">
                <label htmlFor="s-addr" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Street Address
                </label>
                <input
                  id="s-addr"
                  type="text"
                  placeholder="Shop 14, 1st Floor, Tech Plaza, 100 Feet Road"
                  value={form.address}
                  onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="s-city" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  City
                </label>
                <input
                  id="s-city"
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="s-state" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  State
                </label>
                <input
                  id="s-state"
                  type="text"
                  value={form.state}
                  onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="s-pin" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Pincode
                </label>
                <input
                  id="s-pin"
                  type="text"
                  placeholder="560038"
                  value={form.pincode ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, pincode: e.target.value }))}
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div>
                <label htmlFor="s-lat" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Latitude (optional)
                </label>
                <input
                  id="s-lat"
                  type="number"
                  step="any"
                  placeholder="12.9716"
                  value={form.latitude ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      latitude: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="s-lng" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Longitude (optional)
                </label>
                <input
                  id="s-lng"
                  type="number"
                  step="any"
                  placeholder="77.6412"
                  value={form.longitude ?? ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      longitude: e.target.value === '' ? null : Number(e.target.value),
                    }))
                  }
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-1">
                <label htmlFor="s-maps" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Google Maps Share URL
                </label>
                <input
                  id="s-maps"
                  type="url"
                  placeholder="https://maps.google.com/..."
                  value={form.googleMapsUrl ?? ''}
                  onChange={(e) => setForm((p) => ({ ...p, googleMapsUrl: e.target.value }))}
                  className={inputCls}
                />
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#193924]/45 border border-[#E5F1F9]/[0.12] cursor-pointer">
              <input
                type="checkbox"
                checked={form.isListedPublicly !== false}
                onChange={(e) =>
                  setForm((p) => ({ ...p, isListedPublicly: e.target.checked }))
                }
                className="mt-0.5 h-4 w-4 accent-[#9AC44B] rounded cursor-pointer"
              />
              <div>
                <p className="text-xs font-semibold text-[#F8FCFF]">
                  List shop publicly on Nearby Repair Shop Finder
                </p>
                <p className="text-[11px] text-[#E5F1F9]/65 mt-0.5">
                  Shares only shop name, address, phone, map pin, and supported brands so local
                  customers can book drop-offs. Private emails, financials, and customer data stay
                  hidden.
                </p>
              </div>
            </label>

            <ShopLocationCard
              name={form.name || 'RepairProof Service Center'}
              phone={form.phone}
              address={form.address}
              city={form.city}
              state={form.state}
              pincode={form.pincode}
              latitude={form.latitude}
              longitude={form.longitude}
              googleMapsUrl={form.googleMapsUrl}
              compact
            />
          </section>

          {/* Billing, Currency & GST */}
          <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
              Currency, GST &amp; UPI Defaults
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="s-currency" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Currency
                </label>
                <input
                  id="s-currency"
                  type="text"
                  readOnly
                  value="INR (₹)"
                  className="w-full px-3.5 py-2 bg-[#0E2115]/60 border border-[#E5F1F9]/[0.14] rounded-xl text-sm font-mono text-[#E5F1F9]/72"
                />
              </div>
              <div>
                <label htmlFor="s-gst-rate" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  Default GST (%)
                </label>
                <input
                  id="s-gst-rate"
                  type="number"
                  min="0"
                  max="28"
                  value={form.defaultGstRate}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, defaultGstRate: Number(e.target.value) || 0 }))
                  }
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="s-gstin" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  GSTIN
                </label>
                <input
                  id="s-gstin"
                  type="text"
                  value={form.gstNumber}
                  onChange={(e) => setForm((p) => ({ ...p, gstNumber: e.target.value }))}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="s-upi" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                  UPI ID
                </label>
                <input
                  id="s-upi"
                  type="text"
                  value={form.upiId}
                  onChange={(e) => setForm((p) => ({ ...p, upiId: e.target.value }))}
                  className={`${inputCls} font-mono`}
                />
              </div>
            </div>
          </section>

          {/* Receipt & Warranty Defaults */}
          <section className="bg-[#0E2115]/80 backdrop-blur-xl border border-[#E5F1F9]/[0.14] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#F8FCFF]">
              Receipt &amp; Warranty Defaults
            </h3>
            <div className="max-w-xs">
              <label htmlFor="s-wardays" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Default Warranty Duration (days)
              </label>
              <input
                id="s-wardays"
                type="number"
                min="0"
                value={form.defaultWarrantyDays}
                onChange={(e) =>
                  setForm((p) => ({ ...p, defaultWarrantyDays: Number(e.target.value) || 0 }))
                }
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label htmlFor="s-recterms" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Receipt Terms &amp; Conditions
              </label>
              <textarea
                id="s-recterms"
                rows={3}
                value={form.receiptTerms}
                onChange={(e) => setForm((p) => ({ ...p, receiptTerms: e.target.value }))}
                className={inputCls}
              />
            </div>

            <div>
              <label htmlFor="s-warterms" className="block text-xs font-medium text-[#E5F1F9]/85 mb-1.5">
                Default Warranty Exclusions
              </label>
              <textarea
                id="s-warterms"
                rows={3}
                value={form.warrantyTerms}
                onChange={(e) => setForm((p) => ({ ...p, warrantyTerms: e.target.value }))}
                className={inputCls}
              />
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0E2115] hover:bg-[#1F472D] border border-[#E5F1F9]/[0.14] text-xs font-medium text-[#E5F1F9]/85 rounded-xl cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Data</span>
            </button>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-[#9AC44B] hover:bg-[#A9D259] disabled:opacity-60 text-[#0E2115] text-sm font-semibold rounded-xl shadow-[0_0_24px_rgba(154,196,75,0.35)] cursor-pointer transition-all"
            >
              {saving ? 'Saving…' : 'Save Business Settings'}
            </button>
          </div>
        </form>

        {/* Independent owner-only Brands We Repair selector */}
        <BrandSelectionCard businessId={activeBusiness?.id ?? null} />

        {/* Multi-Branch Management */}
        <BranchesCard />
      </div>
    </DashboardLayout>
  );
}

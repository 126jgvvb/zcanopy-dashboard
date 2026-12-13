"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ErrorState, LoadingState, Panel, useAdminData } from "@/components/ui";
import { adminApi } from "@/lib/api";
import { COLORS } from "@/lib/theme";
import {
  AMENITY_OPTIONS,
  PROPERTY_TYPES,
  WEIGHT_LABELS,
  parseWeights,
} from "@/lib/recommendationDefaults";
import { Play, RotateCcw, Sparkles } from "lucide-react";

interface SimResult {
  listingId: string;
  score: number;
  breakdown: Record<string, number>;
  reasons: Array<{ code: string; tone: string; text: string }>;
  listing: Record<string, unknown>;
}

interface SimResponse {
  items?: SimResult[];
  meta?: { candidates: number; passedHardFilters: number; passedThreshold?: number; returned: number; minScore: number };
}

interface ProfileResponse {
  templateKey?: string;
  hasHistory?: boolean;
  recentRecords?: number;
  effectiveWeights?: Record<string, number>;
  minScore?: number;
  historyLimit?: number;
}

function parseList(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function optionalNumber(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function scoreColor(score: number): string {
  if (score >= 85) return "text-green-700 bg-green-50";
  if (score >= 65) return "text-[var(--zcanopy-primary)] bg-amber-50";
  return "text-red-600 bg-red-50";
}

function text(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

function numberText(value: unknown): string {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? num.toLocaleString("en-UG") : "0";
}

function toggleList(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export default function RecommendationLabPage() {
  const { admin } = useAuth();
  const settingsQuery = useAdminData((token) => adminApi.recommendationSettings(token));
  const templatesQuery = useAdminData((token) => adminApi.recommendationTemplates(token));

  const [weights, setWeights] = useState<Record<string, number>>({});
  const [templateKey, setTemplateKey] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [listingType, setListingType] = useState<"all" | "rent" | "sale">("all");
  const [query, setQuery] = useState("");
  const [propertyTypes, setPropertyTypes] = useState<string[]>([]);
  const [amenities, setAmenities] = useState<string[]>([]);
  const [mustHaveAmenities, setMustHaveAmenities] = useState<string[]>([]);
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [bedrooms, setBedrooms] = useState("");
  const [bathrooms, setBathrooms] = useState("");
  const [minSizeSqm, setMinSizeSqm] = useState("");
  const [locationAreas, setLocationAreas] = useState("");
  const [district, setDistrict] = useState("");
  const [city, setCity] = useState("");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [radiusKm, setRadiusKm] = useState("");
  // The stored admin setting, shown as the default. The lab only sends a
  // minScore when the override box is ticked, so a simulation matches what real
  // clients get instead of silently pinning a number.
  const [serverMinScore, setServerMinScore] = useState(40);
  const [minScore, setMinScore] = useState(40);
  const [overrideMinScore, setOverrideMinScore] = useState(false);
  const [limit, setLimit] = useState(12);
  const [personalize, setPersonalize] = useState(true);
  const [strictPropertyType, setStrictPropertyType] = useState(true);
  const [strictMinPrice, setStrictMinPrice] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<SimResponse | null>(null);
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const data = settingsQuery.data as
      | { weightsJson?: string; minScore?: number; historyLimit?: number; enabled?: boolean }
      | undefined;
    if (!data) return;
    setWeights(parseWeights(data.weightsJson));
    const configured = Number(data.minScore ?? 40);
    setServerMinScore(configured);
    // Keep the slider in sync with the setting unless the admin has overridden it.
    if (!overrideMinScore) setMinScore(configured);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQuery.data]);

  // Prefill from the customer drill-down, e.g.
  // /dashboard/recommendation-lab?customerId=482913&deviceId=...&run=1
  // Read off window.location (not useSearchParams) so this static page keeps
  // prerendering instead of needing a Suspense boundary.
  const [prefilled, setPrefilled] = useState(false);
  const [pendingRun, setPendingRun] = useState(false);
  useEffect(() => {
    if (prefilled || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const nextCustomer = (params.get("customerId") ?? "").trim();
    const nextDevice = (params.get("deviceId") ?? "").trim();
    if (!nextCustomer && !nextDevice) {
      setPrefilled(true);
      return;
    }
    if (nextCustomer) setCustomerId(nextCustomer);
    if (nextDevice) setDeviceId(nextDevice);
    if (params.get("personalize") === "1") setPersonalize(true);
    if (params.get("templateKey")) setTemplateKey(params.get("templateKey")!.trim());
    if (params.get("run") === "1") setPendingRun(true);
    setPrefilled(true);
  }, [prefilled]);

  const templates = templatesQuery.data?.templates ?? [];
  const effectiveLimit = Math.max(1, Math.min(200, Number(limit || 10)));
  const results = useMemo(() => result?.items ?? [], [result]);

  const buildPayload = (): Record<string, unknown> => {
    const parsedLat = optionalNumber(lat);
    const parsedLon = optionalNumber(lon);
    const parsedRadius = optionalNumber(radiusKm);
    const areas = parseList(locationAreas);
    const hasLocation =
      parsedLat !== undefined ||
      parsedLon !== undefined ||
      areas.length > 0 ||
      district.trim() ||
      city.trim();

    return {
      deviceId: deviceId.trim() || undefined,
      customerId: customerId.trim() || undefined,
      templateKey: templateKey.trim() || undefined,
      currency: "UGX",
      listingType: listingType === "all" ? undefined : listingType,
      query: query.trim() || undefined,
      propertyTypes: propertyTypes.length ? propertyTypes : undefined,
      amenities: amenities.length ? amenities : undefined,
      mustHaveAmenities: mustHaveAmenities.length ? mustHaveAmenities : undefined,
      budgetMin: optionalNumber(budgetMin),
      budgetMax: optionalNumber(budgetMax),
      bedrooms: optionalNumber(bedrooms),
      bathrooms: optionalNumber(bathrooms),
      minSizeSqm: optionalNumber(minSizeSqm),
      location: hasLocation
        ? {
            lat: parsedLat,
            lon: parsedLon,
            hasPoint: parsedLat !== undefined && parsedLon !== undefined,
            radiusKm: parsedRadius,
            hasRadius: parsedRadius !== undefined,
            areas: areas.length ? areas : undefined,
            district: district.trim() || undefined,
            city: city.trim() || undefined,
          }
        : undefined,
      weights,
      minScore: overrideMinScore ? minScore : undefined,
      limit: effectiveLimit,
      offset: 0,
      personalize,
      strictPropertyType,
      strictMinPrice,
    };
  };

  const runSimulation = async (): Promise<void> => {
    setRunning(true);
    setError(null);
    try {
      const [simulation, loadedProfile] = await Promise.all([
        adminApi.simulateRecommendations(admin!.token, buildPayload()),
        adminApi.recommendationProfile(admin!.token, deviceId.trim(), customerId.trim()).catch(() => null),
      ]);
      setResult(simulation);
      setProfile(loadedProfile as ProfileResponse | null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed.");
    } finally {
      setRunning(false);
    }
  };

  // The drill-down can ask for an immediate run (?run=1); fire it once the
  // prefilled identity has committed.
  useEffect(() => {
    if (!pendingRun) return;
    setPendingRun(false);
    void runSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRun, customerId, deviceId]);

  const resetToDefaults = () => {
    settingsQuery.reload();
    setTemplateKey("");
    setPropertyTypes([]);
    setAmenities([]);
    setMustHaveAmenities([]);
    setBudgetMin("");
    setBudgetMax("");
    setBedrooms("");
    setBathrooms("");
    setMinSizeSqm("");
    setLocationAreas("");
    setDistrict("");
    setCity("");
    setLat("");
    setLon("");
    setRadiusKm("");
    setPersonalize(true);
    setStrictPropertyType(true);
    setStrictMinPrice(true);
    setResult(null);
    setProfile(null);
  };

  if (settingsQuery.loading || templatesQuery.loading) {
    return <LoadingState label="Loading recommendation lab" />;
  }
  if (settingsQuery.error) return <ErrorState message={settingsQuery.error} />;
  if (templatesQuery.error) return <ErrorState message={templatesQuery.error} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-[var(--zcanopy-card-brown)]">
            <Sparkles className="h-6 w-6 text-[var(--zcanopy-primary)]" />
            Recommendation Lab
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Simulate what a device, customer or onboarding template sees and tune every scoring variable before applying it.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={resetToDefaults}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm hover:bg-gray-50"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
          <button
            type="button"
            onClick={() => void runSimulation()}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-md hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: COLORS.primary }}
          >
            <Play className="h-4 w-4" />
            {running ? "Running..." : "Run simulation"}
          </button>
        </div>
      </div>

      {error && <ErrorState message={error} />}

      {profile && (
        <Panel title="Current device/customer profile">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-[var(--zcanopy-border)] p-3">
              <div className="text-xs uppercase tracking-wide text-gray-500">Template</div>
              <div className="mt-1 font-semibold">{profile.templateKey || "None"}</div>
            </div>
            <div className="rounded-xl border border-[var(--zcanopy-border)] p-3">
              <div className="text-xs uppercase tracking-wide text-gray-500">History</div>
              <div className="mt-1 font-semibold">
                {profile.hasHistory ? "Available" : "Not enough"} · {Number(profile.recentRecords ?? 0)} records
              </div>
            </div>
            <div className="rounded-xl border border-[var(--zcanopy-border)] p-3">
              <div className="text-xs uppercase tracking-wide text-gray-500">Min score</div>
              <div className="mt-1 font-semibold">{Number(profile.minScore ?? minScore)}</div>
            </div>
            <div className="rounded-xl border border-[var(--zcanopy-border)] p-3">
              <div className="text-xs uppercase tracking-wide text-gray-500">History limit</div>
              <div className="mt-1 font-semibold">{Number(profile.historyLimit ?? 12)}</div>
            </div>
          </div>
        </Panel>
      )}

      <div className="grid gap-5 xl:grid-cols-[380px_1fr]">
        <Panel title="Variables">
          <div className="space-y-5">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Device ID</label>
              <input
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder="Paste a mobile device id"
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-primary)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Customer ID</label>
              <input
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                placeholder="Optional"
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-primary)]"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Template</label>
              <select
                value={templateKey}
                onChange={(e) => setTemplateKey(e.target.value)}
                className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-primary)]"
              >
                <option value="">Use device/customer/default</option>
                {templates.map((template) => (
                  <option key={template.key} value={template.key}>
                    {template.name || template.key}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Listing</span>
                <select
                  value={listingType}
                  onChange={(e) => setListingType(e.target.value as "all" | "rent" | "sale")}
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-white px-3 py-2 text-sm"
                >
                  <option value="all">Any</option>
                  <option value="rent">Rent</option>
                  <option value="sale">Sale</option>
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Limit</span>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm"
                />
              </label>
            </div>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Search text</span>
              <textarea
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                rows={2}
                placeholder="2 bedroom gated security Kololo parking"
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Min budget", value: budgetMin, setter: setBudgetMin },
                { label: "Max budget", value: budgetMax, setter: setBudgetMax },
                { label: "Bedrooms", value: bedrooms, setter: setBedrooms },
                { label: "Bathrooms", value: bathrooms, setter: setBathrooms },
                { label: "Min size sqm", value: minSizeSqm, setter: setMinSizeSqm },
                { label: "Radius km", value: radiusKm, setter: setRadiusKm },
              ].map((field) => (
                <label key={field.label} className="text-sm">
                  <span className="mb-1 block font-medium text-gray-700">{field.label}</span>
                  <input
                    value={field.value}
                    onChange={(e) => field.setter(e.target.value)}
                    className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Latitude</span>
                <input value={lat} onChange={(e) => setLat(e.target.value)} className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Longitude</span>
                <input value={lon} onChange={(e) => setLon(e.target.value)} className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm" />
              </label>
            </div>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Areas (comma separated)</span>
              <input
                value={locationAreas}
                onChange={(e) => setLocationAreas(e.target.value)}
                placeholder="Kololo, Ntinda"
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">District</span>
                <input value={district} onChange={(e) => setDistrict(e.target.value)} className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">City</span>
                <input value={city} onChange={(e) => setCity(e.target.value)} className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm" />
              </label>
            </div>

            <fieldset className="rounded-xl border border-[var(--zcanopy-border)] p-3">
              <legend className="px-1 text-sm font-medium text-gray-700">Property types</legend>
              <div className="grid max-h-40 gap-1 overflow-auto text-sm sm:grid-cols-2">
                {PROPERTY_TYPES.map((type) => (
                  <label key={type} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={propertyTypes.includes(type)}
                      onChange={() => setPropertyTypes((prev) => toggleList(prev, type))}
                    />
                    <span className="truncate">{type}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="rounded-xl border border-[var(--zcanopy-border)] p-3">
              <legend className="px-1 text-sm font-medium text-gray-700">Amenities</legend>
              <div className="grid gap-1 text-sm sm:grid-cols-2">
                {AMENITY_OPTIONS.map((amenity) => (
                  <label key={amenity} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={amenities.includes(amenity)}
                      onChange={() => setAmenities((prev) => toggleList(prev, amenity))}
                    />
                    <span className="truncate">{amenity.replaceAll("_", " ")}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="space-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={personalize} onChange={(e) => setPersonalize(e.target.checked)} />
                Use device/customer personalization
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={strictPropertyType} onChange={(e) => setStrictPropertyType(e.target.checked)} />
                Strict property type filter
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={strictMinPrice} onChange={(e) => setStrictMinPrice(e.target.checked)} />
                Strict minimum price
              </label>
            </div>

            <div className="rounded-xl border border-[var(--zcanopy-border)] p-3">
              <div className="mb-2 flex items-center justify-between text-sm font-medium text-gray-700">
                <span>
                  Minimum score{" "}
                  {!overrideMinScore && (
                    <span className="ml-1 text-xs font-normal text-gray-400">
                      (server setting: {serverMinScore})
                    </span>
                  )}
                </span>
                <span>{overrideMinScore ? minScore : serverMinScore}</span>
              </div>
              <label className="mb-2 flex items-center gap-2 text-xs font-normal text-gray-500">
                <input
                  type="checkbox"
                  checked={overrideMinScore}
                  onChange={(e) => setOverrideMinScore(e.target.checked)}
                />
                Override for this run only
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                disabled={!overrideMinScore}
                className={`w-full ${overrideMinScore ? "" : "opacity-40"}`}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
              />
            </div>

            <div>
              <div className="mb-2 text-sm font-medium text-gray-700">Weights</div>
              <div className="space-y-3">
                {Object.entries(WEIGHT_LABELS).map(([key, label]) => (
                  <div key={key}>
                    <div className="flex justify-between text-xs text-gray-600">
                      <span>{label}</span>
                      <span>{Number(weights[key] ?? 0).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={Number(weights[key] ?? 0)}
                      onChange={(e) => setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                      className="w-full"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title="Simulation result">
            {!result ? (
              <div className="rounded-xl border border-dashed border-[var(--zcanopy-border)] px-4 py-12 text-center text-sm text-gray-500">
                Run a simulation to see the exact listings and scoring breakdown a user would receive.
              </div>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-5">
                  {[
                    ["Candidates", result.meta?.candidates ?? 0],
                    ["Passed filters", result.meta?.passedHardFilters ?? 0],
                    ["Passed min score", result.meta?.passedThreshold ?? result.meta?.returned ?? 0],
                    ["Returned", result.meta?.returned ?? results.length],
                    ["Applied min score", result.meta?.minScore ?? (overrideMinScore ? minScore : serverMinScore)],
                  ].map(([label, value]) => (
                    <div key={String(label)} className="rounded-xl border border-[var(--zcanopy-border)] p-3 text-sm">
                      <div className="text-xs uppercase tracking-wide text-gray-500">{label}</div>
                      <div className="mt-1 font-semibold text-gray-900">{value}</div>
                    </div>
                  ))}
                </div>

                {results.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
                    No listings passed the current scoring variables.
                  </div>
                ) : (
                  <div className="mt-5 space-y-4">
                    {results.map((item, index) => {
                      const listing = item.listing;
                      return (
                        <div key={item.listingId} className="rounded-2xl border border-[var(--zcanopy-border)] p-4">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-gray-400">#{index + 1}</span>
                                <h3 className="font-semibold text-gray-900">{text(listing.title) || "Untitled property"}</h3>
                              </div>
                              <p className="mt-1 text-sm text-gray-500">
                                {text(listing.propertyType) || "Unknown"} · {text(listing.location || listing.subCounty)}
                              </p>
                              <p className="mt-1 text-xs text-gray-400">
                                {text(listing.bedrooms)} bed · {text(listing.bathrooms)} bath ·{" "}
                                {text(listing.areaSqm)} sqm · UGX {numberText(listing.price)}
                              </p>
                            </div>
                            <div className={`rounded-2xl px-4 py-3 text-right ${scoreColor(item.score)}`}>
                              <div className="text-xs font-medium uppercase tracking-wide opacity-70">Score</div>
                              <div className="text-2xl font-bold">{item.score.toFixed(1)}</div>
                            </div>
                          </div>

                          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {Object.entries(item.breakdown).map(([key, value]) => (
                              <div key={key} className="rounded-xl bg-gray-50 p-2">
                                <div className="flex justify-between text-xs text-gray-600">
                                  <span>{WEIGHT_LABELS[key] ?? key}</span>
                                  <span>{Number(value ?? 0).toFixed(2)}</span>
                                </div>
                                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-200">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.max(0, Math.min(100, Number(value || 0) * 100))}%`,
                                      backgroundColor: COLORS.accentGold,
                                    }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>

                          {item.reasons.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {item.reasons.map((reason) => (
                                <span
                                  key={reason.code}
                                  className={`rounded-full border px-2 py-1 text-xs ${
                                    reason.tone === "good"
                                      ? "border-green-200 bg-green-50 text-green-700"
                                      : "border-amber-200 bg-amber-50 text-amber-700"
                                  }`}
                                >
                                  {reason.text}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

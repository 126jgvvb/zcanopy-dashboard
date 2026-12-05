export const PROPERTY_TYPES = [
  "Bungalow",
  "Townhouse",
  "Condominium",
  "Studio",
  "Single Room",
  "Double Room",
  "Self-contained",
  "Shop Unit",
  "Stall",
  "Mall",
  "Plaza",
  "Corporate Tower",
  "Storage",
  "Depot",
  "Plot of Land",
  "Farmland",
  "Acreage",
  "Mailo Land",
  "Hotel",
  "Guest House",
  "Safari Lodge",
  "Lodge",
  "Shops Below, Flats Above",
  "Apartment",
  "House",
  "Villa",
  "Land",
] as const;

export const TEMPLATE_GROUP_CATEGORIES = [
  "general",
  "Rooms",
  "Houses",
  "Apartments",
  "Commercial",
  "Land",
] as const;

export const AMENITY_OPTIONS = [
  "parking",
  "security",
  "water_heater",
  "furnished",
  "generator",
  "borehole",
  "swimming_pool",
  "gym",
  "elevator",
  "balcony",
  "garden",
  "tiled_floor",
  "air_conditioning",
  "internet",
  "storage",
] as const;

export const WEIGHT_LABELS: Record<string, string> = {
  location: "Location",
  price: "Price / budget",
  bedrooms: "Bedrooms",
  propertyType: "Property type",
  bathrooms: "Bathrooms",
  size: "Size",
  amenities: "Amenities",
  textSearch: "Text search",
  personalization: "Personalization",
};

export const DEFAULT_WEIGHTS: Record<string, number> = {
  location: 0.25,
  price: 0.24,
  bedrooms: 0.15,
  propertyType: 0.09,
  bathrooms: 0.03,
  size: 0.05,
  amenities: 0.08,
  textSearch: 0.06,
  personalization: 0.05,
};

export interface AlertSettings {
  customerMatchesEnabled: boolean;
  dropOffAfterMinutes: number;
  demandMaxAgeHours: number;
  matchMinScore: number;
  matchLimitPerAlert: number;
  maxAlertsPerCustomerPerDay: number;
  alertCooldownMinutes: number;
  dedupeDays: number;
  includeAnonymousDevices: boolean;
  demandAlertsEnabled: boolean;
  weakScoreThreshold: number;
  weakRatio: number;
  minSearchesPerGap: number;
  gapWindowDays: number;
  minTypeSimilarity: number;
  priceTolerancePct: number;
  minBrokerRating: number;
  minBrokerProperties: number;
  maxBrokersPerGap: number;
  brokerCooldownDays: number;
  auditBatchSize: number;
  dryRun: boolean;
}

/** Mirrors DEFAULT_ALERT_SETTINGS in apps/property/src/app/matching/settings.service.ts */
export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  customerMatchesEnabled: true,
  dropOffAfterMinutes: 45,
  demandMaxAgeHours: 72,
  matchMinScore: 65,
  matchLimitPerAlert: 3,
  maxAlertsPerCustomerPerDay: 3,
  alertCooldownMinutes: 360,
  dedupeDays: 14,
  includeAnonymousDevices: true,
  demandAlertsEnabled: true,
  weakScoreThreshold: 50,
  weakRatio: 0.6,
  minSearchesPerGap: 5,
  gapWindowDays: 7,
  minTypeSimilarity: 0.6,
  priceTolerancePct: 15,
  minBrokerRating: 3.5,
  minBrokerProperties: 1,
  maxBrokersPerGap: 25,
  brokerCooldownDays: 7,
  auditBatchSize: 40,
  dryRun: false,
};

export const ALERT_LABELS: Record<keyof AlertSettings, string> = {
  customerMatchesEnabled: "Send match alerts to customers",
  dropOffAfterMinutes: "Alert after idle (minutes)",
  demandMaxAgeHours: "Treat demand as fresh for (hours)",
  matchMinScore: "Minimum match score to alert (0-100)",
  matchLimitPerAlert: "Properties per alert",
  maxAlertsPerCustomerPerDay: "Max alerts per customer / 24h",
  alertCooldownMinutes: "Cooldown between alerts (minutes)",
  dedupeDays: "Never re-alert same property for (days)",
  includeAnonymousDevices: "Include anonymous devices",
  demandAlertsEnabled: "Send demand alerts to brokers",
  weakScoreThreshold: "Weak result score threshold (N)",
  weakRatio: "Soft gap: share of results below N",
  minSearchesPerGap: "Min distinct searchers per gap",
  gapWindowDays: "Aggregation window (days)",
  minTypeSimilarity: "Min category similarity for broker",
  priceTolerancePct: "Price band tolerance (%)",
  minBrokerRating: "Min broker rating (0-5)",
  minBrokerProperties: "Min active listings in area",
  maxBrokersPerGap: "Max brokers alerted per gap",
  brokerCooldownDays: "Re-alert same gap after (days)",
  auditBatchSize: "Searches audited per run",
  dryRun: "Dry run (compute, do not send)",
};

export const DEFAULT_TEMPLATE_PAYLOAD = `{
  "listingType": "rent",
  "propertyTypes": [],
  "budgetMin": null,
  "budgetMax": null,
  "bedrooms": null,
  "bathrooms": null,
  "minSizeSqm": null,
  "areas": [],
  "district": "",
  "city": "",
  "amenities": [],
  "mustHaveAmenities": []
}`;

export function safeParseJson(value: string | undefined | null): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function parseWeights(value: string | undefined | null): Record<string, number> {
  const parsed = safeParseJson(value);
  return Object.fromEntries(
    Object.entries(parsed).map(([key, item]) => {
      const parsedNumber = Number(item);
      return [key, Number.isFinite(parsedNumber) ? parsedNumber : 0];
    }),
  );
}

export function parseTemplatePayload(payloadJson: string | undefined | null): Record<string, unknown> | null {
  if (!payloadJson || !payloadJson.trim()) {
    return JSON.parse(DEFAULT_TEMPLATE_PAYLOAD) as Record<string, unknown>;
  }
  try {
    const parsed = JSON.parse(payloadJson);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function payloadPropertyTypes(payloadJson: string | undefined | null): string[] {
  const value = parseTemplatePayload(payloadJson)?.propertyTypes;
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function withPayloadPropertyTypes(payloadJson: string | undefined | null, types: string[]): string | null {
  const parsed = parseTemplatePayload(payloadJson);
  if (!parsed) return null;
  return JSON.stringify({ ...parsed, propertyTypes: sortPropertyTypes(types) }, null, 2);
}

export function sortPropertyTypes(types: readonly string[]): string[] {
  const rank: Map<string, number> = new Map(PROPERTY_TYPES.map((type, index) => [type, index] as const));
  return [...types].sort(
    (a, b) => (rank.get(a) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b) ?? Number.MAX_SAFE_INTEGER) || a.localeCompare(b),
  );
}

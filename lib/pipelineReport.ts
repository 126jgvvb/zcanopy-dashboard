export interface SkipReason {
  key: string;
  label: string;
  count: number;
  tone: "neutral" | "warn" | "bad";
}

export interface FailureRow {
  status: string;
  error: string;
  count: number;
}

export interface NearestGap {
  areaKey: string;
  deviceCount: number;
  searchCount: number;
  severity: string;
}

export interface PipelineSummary {
  closedSessions: number;
  matchQueued: { enqueued: number; scanned: number; skipped: Record<string, number>; errors: string[] };
  matchDispatched: { sent: number; failed: number };
  audited: { audited: number; failed: number; waiting: number; searchesInWindow: number };
  gaps: { gaps: number; qualifying: number; auditedSearches: number; nearest: NearestGap[] };
  brokerAlerts: { gaps: number; alerts: number; sent: number; failed: number };
  retried: number;
  matchFailures: FailureRow[];
  alertFailures: FailureRow[];
  elapsedMs: number;
}

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parsePipelineSummary(raw: string | null | undefined): PipelineSummary | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    const queued = (parsed.matchQueued ?? {}) as Record<string, unknown>;
    const dispatched = (parsed.matchDispatched ?? {}) as Record<string, unknown>;
    const audited = (parsed.audited ?? {}) as Record<string, unknown>;
    const gaps = (parsed.gaps ?? {}) as Record<string, unknown>;
    const broker = (parsed.brokerAlerts ?? {}) as Record<string, unknown>;

    return {
      closedSessions: num(parsed.closedSessions),
      matchQueued: {
        enqueued: num(queued.enqueued),
        scanned: num(queued.scanned),
        skipped: (queued.skipped ?? {}) as Record<string, number>,
        errors: Array.isArray(queued.errors) ? queued.errors.map(String) : [],
      },
      matchDispatched: { sent: num(dispatched.sent), failed: num(dispatched.failed) },
      audited: {
        audited: num(audited.audited),
        failed: num(audited.failed),
        waiting: num(audited.waiting),
        searchesInWindow: num(audited.searchesInWindow),
      },
      gaps: {
        gaps: num(gaps.gaps),
        qualifying: num(gaps.qualifying),
        auditedSearches: num(gaps.auditedSearches),
        nearest: Array.isArray(gaps.nearest)
          ? (gaps.nearest as Array<Record<string, unknown>>).map((row) => ({
              areaKey: String(row.areaKey ?? ""),
              deviceCount: num(row.deviceCount),
              searchCount: num(row.searchCount),
              severity: String(row.severity ?? "soft"),
            }))
          : [],
      },
      brokerAlerts: {
        gaps: num(broker.gaps),
        alerts: num(broker.alerts),
        sent: num(broker.sent),
        failed: num(broker.failed),
      },
      retried: num(parsed.retried),
      matchFailures: Array.isArray(parsed.matchFailures)
        ? (parsed.matchFailures as Array<Record<string, unknown>>).map((row) => ({
            status: String(row.status ?? ""),
            error: String(row.error ?? ""),
            count: num(row.count),
          }))
        : [],
      alertFailures: Array.isArray(parsed.alertFailures)
        ? (parsed.alertFailures as Array<Record<string, unknown>>).map((row) => ({
            status: String(row.status ?? ""),
            error: String(row.error ?? ""),
            count: num(row.count),
          }))
        : [],
      elapsedMs: num(parsed.elapsedMs),
    };
  } catch {
    return null;
  }
}

const SKIP_REASONS: Array<{ match: RegExp; label: (m: RegExpMatchArray) => string; tone: SkipReason["tone"] }> = [
  {
    match: /^cooldown-(\d+)min$/,
    label: (m) => `Waiting out a ${m[1]}-minute cooldown`,
    tone: "neutral",
  },
  { match: /^daily-cap-(\d+)$/, label: (m) => `Already at the daily limit of ${m[1]}`, tone: "neutral" },
  {
    match: /^no-match-above-(\d+)$/,
    label: (m) => `No listing scored above ${m[1]} for this visitor`,
    tone: "warn",
  },
  { match: /^all-already-seen-or-alerted$/, label: () => "Only listings they had already seen or been sent", tone: "warn" },
  { match: /^anonymous-excluded$/, label: () => "Anonymous devices are switched off", tone: "warn" },
  { match: /^disabled-by-setting$/, label: () => "Customer match alerts are turned off", tone: "bad" },
  { match: /^error$/, label: () => "Errored during evaluation", tone: "bad" },
];

export function describeSkipReason(key: string): { label: string; tone: SkipReason["tone"] } {
  for (const entry of SKIP_REASONS) {
    const matched = key.match(entry.match);
    if (matched) return { label: entry.label(matched), tone: entry.tone };
  }
  return { label: key.replace(/[-_]/g, " "), tone: "neutral" };
}

export function skipReasons(skipped: Record<string, number>): SkipReason[] {
  return Object.entries(skipped)
    .map(([key, count]) => ({ key, count, ...describeSkipReason(key) }))
    .sort((a, b) => b.count - a.count);
}

/** "kampala|single room|rent" -> "Single room · Kampala · to rent" */
export function describeAreaKey(areaKey: string): string {
  const [area, type, kind] = areaKey.split("|");
  const titleize = (value: string) =>
    value
      .split(" ")
      .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
      .join(" ");

  const parts = [type && type !== "any" ? titleize(type) : "Any category", area ? titleize(area) : "Unknown area"];
  if (kind) parts.push(kind === "sale" ? "to buy" : "to rent");
  return parts.join(" · ");
}

export function headline(summary: PipelineSummary): string {
  const problems = [...summary.matchFailures, ...summary.alertFailures];
  if (problems.length) {
    const total = problems.reduce((sum, row) => sum + row.count, 0);
    return `${total} send${total === 1 ? "" : "s"} failed — ${problems[0].error}`;
  }
  if (summary.matchQueued.enqueued > 0 || summary.matchDispatched.sent > 0) {
    return `${summary.matchQueued.enqueued} match alert(s) queued, ${summary.matchDispatched.sent} delivered`;
  }
  if (summary.brokerAlerts.sent > 0 || summary.brokerAlerts.alerts > 0) {
    return `${summary.brokerAlerts.sent} broker demand alert(s) delivered`;
  }
  const reasons = skipReasons(summary.matchQueued.skipped);
  if (summary.matchQueued.scanned > 0 && reasons.length) {
    return `${summary.matchQueued.scanned} dropped-off visitor(s) reviewed — ${reasons[0].label.toLowerCase()}`;
  }
  if (summary.audited.searchesInWindow > 0 && summary.gaps.qualifying === 0) {
    return `No unmet demand yet — need ${summary.gaps.nearest[0] ? `${summary.gaps.nearest[0].deviceCount} of 5+ distinct seekers in one area` : "more search volume"}`;
  }
  return "Nothing to send this run";
}

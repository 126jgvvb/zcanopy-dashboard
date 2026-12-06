"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, Code2 } from "lucide-react";
import { COLORS } from "@/lib/theme";
import {
  describeAreaKey,
  parsePipelineSummary,
  skipReasons,
  type FailureRow,
} from "@/lib/pipelineReport";

/**
 * Renders the opportunity pipeline result as a short status report instead of a
 * JSON blob: what was looked at, what was sent, and — in plain language — the
 * reason nothing else went out.
 */
export function PipelineRunReport({
  summaryJson,
  ranAt,
  minSearchesPerGap,
}: {
  summaryJson: string;
  ranAt?: string;
  minSearchesPerGap?: number;
}) {
  const [showRaw, setShowRaw] = useState(false);
  const summary = parsePipelineSummary(summaryJson);

  if (!summary) {
    return (
      <div className="mb-4 rounded-xl border border-[var(--zcanopy-border)] bg-gray-950 p-3 font-mono text-xs text-green-100">
        {summaryJson}
      </div>
    );
  }

  const reasons = skipReasons(summary.matchQueued.skipped);
  const failures = [...summary.matchFailures, ...summary.alertFailures];
  const delivered = summary.matchDispatched.sent + summary.brokerAlerts.sent;
  const bar = minSearchesPerGap ?? 5;

  return (
    <div className="mb-4 rounded-2xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
              failures.length ? "bg-red-50 text-red-600" : delivered ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"
            }`}
          >
            {failures.length ? <AlertTriangle className="h-4 w-4" /> : delivered ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}
          </span>
          <div>
            <p className="text-sm font-semibold text-gray-900">
              {failures.length
                ? `${failures.reduce((sum, row) => sum + row.count, 0)} send(s) failed`
                : delivered
                  ? `${delivered} notification(s) delivered`
                  : "Nothing went out this run"}
            </p>
            <p className="mt-0.5 text-xs text-gray-500">
              {failures.length ? failures[0].error : reasons.length ? reasons[0].label : "Every candidate was eligible or already handled"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-400">
          {ranAt && <span>{new Date(ranAt).toLocaleTimeString()}</span>}
          <span>{summary.elapsedMs} ms</span>
          <button
            onClick={() => setShowRaw((current) => !current)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--zcanopy-border)] px-2 py-1 text-gray-500 hover:bg-gray-50"
          >
            <Code2 className="h-3 w-3" />
            {showRaw ? "Hide JSON" : "Raw"}
          </button>
        </div>
      </div>

      {showRaw && (
        <pre className="mt-3 overflow-x-auto rounded-xl bg-gray-950 p-3 font-mono text-[11px] text-green-100">{summaryJson}</pre>
      )}

      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        <Column
          title="Customers"
          caption="Visitors who searched, viewed and left without booking"
          metric={{ value: summary.matchQueued.scanned, label: "dropped-off visitors reviewed" }}
        >
          <Line ok={summary.matchQueued.enqueued > 0} label={`${summary.matchQueued.enqueued} alert(s) queued`} />
          <Line ok={summary.matchDispatched.sent > 0} label={`${summary.matchDispatched.sent} delivered to devices`} />
          {summary.matchQueued.enqueued === 0 && reasons.length > 0 && (
            <div className="mt-2 space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">Why nothing was queued</p>
              {reasons.map((reason) => (
                <ReasonBar
                  key={reason.key}
                  label={reason.label}
                  count={reason.count}
                  total={summary.matchQueued.scanned || 1}
                  tone={reason.tone}
                />
              ))}
            </div>
          )}
          <Failures rows={summary.matchFailures} />
        </Column>

        <Column
          title="Demand audit"
          caption="Searches re-scored to find areas where results were weak"
          metric={{ value: summary.audited.audited, label: `searches audited this run` }}
        >
          <Line ok={summary.audited.searchesInWindow > 0} label={`${summary.audited.searchesInWindow} searches in the window`} />
          <Line
            ok={summary.audited.waiting > 0}
            muted={summary.audited.waiting === 0}
            label={
              summary.audited.waiting > 0
                ? `${summary.audited.waiting} still waiting to be scored`
                : "Nothing new to score — everything already audited"
            }
          />
          <Line ok={summary.gaps.qualifying > 0} label={`${summary.gaps.qualifying} area(s) now qualify as unmet demand`} />
          {summary.gaps.qualifying === 0 && summary.gaps.nearest.length > 0 && (
            <div className="mt-2 space-y-1.5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-gray-400">
                Closest areas — need {bar}+ distinct seekers
              </p>
              {summary.gaps.nearest.map((gap) => (
                <ReasonBar
                  key={gap.areaKey}
                  label={describeAreaKey(gap.areaKey)}
                  count={gap.deviceCount}
                  total={Math.max(bar, gap.deviceCount)}
                  tone={gap.deviceCount >= bar ? "neutral" : "warn"}
                  suffix={`of ${bar}`}
                />
              ))}
            </div>
          )}
        </Column>

        <Column
          title="Brokers"
          caption="Anonymous demand signals sent to agents who could serve them"
          metric={{ value: summary.brokerAlerts.sent, label: "broker alert(s) delivered" }}
        >
          <Line ok={summary.gaps.gaps > 0} label={`${summary.gaps.gaps} gap(s) tracked`} />
          <Line ok={summary.brokerAlerts.gaps > 0} label={`${summary.brokerAlerts.gaps} ready to alert now`} muted={summary.brokerAlerts.gaps === 0} />
          <Line ok={summary.brokerAlerts.alerts > 0} label={`${summary.brokerAlerts.alerts} new alert(s) created`} />
          {summary.brokerAlerts.gaps === 0 && summary.gaps.qualifying === 0 && (
            <p className="mt-2 rounded-lg bg-gray-50 px-3 py-2 text-[11px] text-gray-500">
              Nothing qualifies yet: no area has {bar}+ distinct seekers with mostly weak results. Lower
              <span className="mx-1 font-medium text-gray-700">Min distinct searchers per gap</span>
              to see it fire sooner.
            </p>
          )}
          <Failures rows={summary.alertFailures} />
        </Column>
      </div>

      {(summary.closedSessions > 0 || summary.retried > 0) && (
        <p className="mt-3 text-[11px] text-gray-400">
          {summary.closedSessions > 0 && `${summary.closedSessions} idle session(s) closed · `}
          {summary.retried > 0 && `${summary.retried} stuck recipient(s) re-queued`}
        </p>
      )}
    </div>
  );
}

function Column({
  title,
  caption,
  metric,
  children,
}: {
  title: string;
  caption: string;
  metric: { value: number; label: string };
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[var(--zcanopy-border)] p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      <p className="mt-0.5 text-[11px] text-gray-400">{caption}</p>
      <p className="mt-2 flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums text-[var(--zcanopy-card-brown)]">{metric.value}</span>
        <span className="text-xs text-gray-500">{metric.label}</span>
      </p>
      <div className="mt-2 space-y-1">{children}</div>
    </div>
  );
}

function Line({ label, ok, muted }: { label: string; ok?: boolean; muted?: boolean }) {
  return (
    <p className={`flex items-center gap-1.5 text-xs ${muted ? "text-gray-400" : "text-gray-600"}`}>
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: ok ? "#3F6B4F" : muted ? "#D8D2C6" : "#C9C2B6" }}
      />
      {label}
    </p>
  );
}

function ReasonBar({
  label,
  count,
  total,
  tone,
  suffix,
}: {
  label: string;
  count: number;
  total: number;
  tone: "neutral" | "warn" | "bad";
  suffix?: string;
}) {
  const pct = Math.max(6, Math.min(100, Math.round((count / Math.max(1, total)) * 100)));
  const color = tone === "bad" ? "#C0392B" : tone === "warn" ? COLORS.accentGold : COLORS.primary;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="truncate text-gray-600">{label}</span>
        <span className="shrink-0 tabular-nums text-gray-400">
          {count}
          {suffix ? ` ${suffix}` : ""}
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}

function Failures({ rows }: { rows: FailureRow[] }) {
  if (!rows.length) return null;
  return (
    <div className="mt-2 space-y-1">
      <p className="text-[11px] font-medium uppercase tracking-wide text-red-500">Send failures</p>
      {rows.map((row) => (
        <div key={`${row.status}-${row.error}`} className="rounded-lg bg-red-50 px-2.5 py-1.5">
          <p className="flex items-center gap-1.5 text-[11px] font-medium text-red-700">
            <ChevronRight className="h-3 w-3" />
            {row.error}
            <span className="ml-auto tabular-nums font-normal text-red-500">×{row.count}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

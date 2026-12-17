"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { PipelineRunReport } from "@/components/PipelineRunReport";
import { ErrorState, LoadingState, Panel, useAdminData } from "@/components/ui";
import { MultiSelect } from "@/components/MultiSelect";
import { adminApi } from "@/lib/api";
import { COLORS } from "@/lib/theme";
import {
  ALERT_LABELS,
  DEFAULT_ALERT_SETTINGS,
  type AlertSettings,
  DEFAULT_TEMPLATE_PAYLOAD,
  PROPERTY_TYPES,
  TEMPLATE_GROUP_CATEGORIES,
  WEIGHT_LABELS,
  parseTemplatePayload,
  payloadPropertyTypes,
  parseWeights,
  withPayloadPropertyTypes,
} from "@/lib/recommendationDefaults";
import { Save, Trash2, Plus, Zap, TrendingUp, Send, Megaphone } from "lucide-react";

interface WeightRecord {
  [key: string]: number;
}

const BOOL_ALERT_KEYS: Array<keyof AlertSettings> = [
  "customerMatchesEnabled",
  "includeAnonymousDevices",
  "demandAlertsEnabled",
  "dryRun",
];

function safeParseAlerts(raw: string): AlertSettings | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    return { ...DEFAULT_ALERT_SETTINGS, ...(parsed as Partial<AlertSettings>) };
  } catch {
    return null;
  }
}

const CATEGORY_GROUPINGS = TEMPLATE_GROUP_CATEGORIES as readonly string[];
const CATEGORY_PROPERTY_TYPES = PROPERTY_TYPES as readonly string[];

export default function RecommendationsAdminPage() {
  const { admin } = useAuth();
  const settingsQuery = useAdminData((token) => adminApi.recommendationSettings(token));
  const templatesQuery = useAdminData((token) => adminApi.recommendationTemplates(token));
  const gapsQuery = useAdminData((token) => adminApi.demandGaps(token, { limit: 12 }));
  const funnelQuery = useAdminData((token) => adminApi.funnelSummary(token, { withinDays: 30 }));
  const matchAlertsQuery = useAdminData((token) => adminApi.matchAlerts(token, { limit: 12 }));

  const [weights, setWeights] = useState<WeightRecord>({});
  const [minScore, setMinScore] = useState(40);
  const [historyLimit, setHistoryLimit] = useState(12);
  const [enabled, setEnabled] = useState(true);
  const [alerts, setAlerts] = useState<AlertSettings>(DEFAULT_ALERT_SETTINGS);
  const [savingAlerts, setSavingAlerts] = useState(false);
  const [alertsMessage, setAlertsMessage] = useState<string | null>(null);
  const [alertsError, setAlertsError] = useState<string | null>(null);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [pipelineSummary, setPipelineSummary] = useState<{ json: string; ranAt: string } | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [templateForm, setTemplateForm] = useState({
    key: "",
    name: "",
    category: "general",
    description: "",
    active: true,
    sortOrder: 0,
    payloadJson: DEFAULT_TEMPLATE_PAYLOAD,
  });
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [templateMessage, setTemplateMessage] = useState<string | null>(null);

  useEffect(() => {
    const data = settingsQuery.data as {
      weightsJson?: string;
      minScore?: number;
      historyLimit?: number;
      enabled?: boolean;
      alertsJson?: string;
    } | undefined;
    if (!data) return;
    setWeights(parseWeights(data.weightsJson));
    setMinScore(Number(data.minScore ?? 40));
    if (data.alertsJson) {
      const parsed = safeParseAlerts(data.alertsJson);
      if (parsed) setAlerts(parsed);
    }
    setHistoryLimit(Number(data.historyLimit ?? 12));
    setEnabled(data.enabled !== false);
  }, [settingsQuery.data]);

  const templates = useMemo(() => {
    const rows = templatesQuery.data?.templates ?? [];
    return [...rows].sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0) || a.name.localeCompare(b.name));
  }, [templatesQuery.data]);

  const weightTotal = useMemo(
    () => Object.values(weights).reduce((sum, value) => sum + Number(value || 0), 0),
    [weights],
  );

  const selectedPropertyTypes = useMemo(() => payloadPropertyTypes(templateForm.payloadJson), [templateForm.payloadJson]);

  const payloadIsValid = useMemo(
    () => !templateForm.payloadJson.trim() || parseTemplatePayload(templateForm.payloadJson) !== null,
    [templateForm.payloadJson],
  );

  const customTemplateCategory = useMemo(() => {
    const current = templateForm.category.trim();
    if (!current) return null;
    return CATEGORY_GROUPINGS.includes(current) || CATEGORY_PROPERTY_TYPES.includes(current) ? null : current;
  }, [templateForm.category]);

  const updatePropertyTypes = (types: string[]) => {
    const nextPayload = withPayloadPropertyTypes(templateForm.payloadJson, types);
    if (nextPayload === null) return;
    setTemplateForm((prev) => ({ ...prev, payloadJson: nextPayload }));
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    setSettingsError(null);
    setSettingsMessage(null);
    try {
      await adminApi.updateRecommendationSettings(admin!.token, {
        weightsJson: JSON.stringify(weights),
        minScore,
        historyLimit,
        enabled,
      });
      setSettingsMessage("Recommendation settings saved.");
      settingsQuery.reload();
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const saveAlerts = async () => {
    setSavingAlerts(true);
    setAlertsError(null);
    setAlertsMessage(null);
    try {
      await adminApi.updateRecommendationSettings(admin!.token, { alerts });
      setAlertsMessage("Alert thresholds saved.");
      settingsQuery.reload();
    } catch (err) {
      setAlertsError(err instanceof Error ? err.message : "Failed to save alert thresholds.");
    } finally {
      setSavingAlerts(false);
    }
  };

  const runPipeline = async () => {
    setRunningPipeline(true);
    setAlertsError(null);
    try {
      const result = await adminApi.runOpportunityPipeline(admin!.token);
      setPipelineSummary({ json: result.summaryJson, ranAt: new Date().toISOString() });
      gapsQuery.reload();
      funnelQuery.reload();
      matchAlertsQuery.reload();
    } catch (err) {
      setAlertsError(err instanceof Error ? err.message : "Pipeline run failed.");
    } finally {
      setRunningPipeline(false);
    }
  };

  const resetWeightDraft = () => {
    settingsQuery.reload();
  };

  const openTemplate = (key?: string) => {
    if (!key) {
      setEditingKey(null);
      setTemplateForm({
        key: "",
        name: "",
        category: "general",
        description: "",
        active: true,
        sortOrder: templates.length * 10,
        payloadJson: DEFAULT_TEMPLATE_PAYLOAD,
      });
      setTemplateError(null);
      setTemplateMessage(null);
      return;
    }
    const template = templates.find((item) => item.key === key);
    if (!template) return;
    setEditingKey(key);
    setTemplateForm({
      key: template.key,
      name: template.name,
      category: template.category,
      description: template.description,
      active: template.active,
      sortOrder: Number(template.sortOrder || 0),
      payloadJson: template.payloadJson || DEFAULT_TEMPLATE_PAYLOAD,
    });
    setTemplateError(null);
    setTemplateMessage(null);
  };

  const saveTemplate = async () => {
    setSavingTemplate(true);
    setTemplateError(null);
    setTemplateMessage(null);
    try {
      try {
        JSON.parse(templateForm.payloadJson);
      } catch {
        throw new Error("Payload JSON is not valid JSON.");
      }
      if (!templateForm.key.trim()) {
        throw new Error("Template key is required.");
      }
      await adminApi.saveRecommendationTemplate(admin!.token, {
        ...templateForm,
        key: templateForm.key.trim().toLowerCase(),
        name: templateForm.name.trim() || templateForm.key.trim().toLowerCase(),
        category: templateForm.category.trim() || "general",
      });
      setTemplateMessage("Template saved.");
      setEditingKey(templateForm.key.trim().toLowerCase());
      templatesQuery.reload();
    } catch (err) {
      setTemplateError(err instanceof Error ? err.message : "Failed to save template.");
    } finally {
      setSavingTemplate(false);
    }
  };

  const deleteTemplate = async (key: string) => {
    if (!confirm(`Delete template "${key}"?`)) return;
    setTemplateError(null);
    try {
      await adminApi.deleteRecommendationTemplate(admin!.token, key);
      if (editingKey === key) openTemplate();
      templatesQuery.reload();
    } catch (err) {
      setTemplateError(err instanceof Error ? err.message : "Failed to delete template.");
    }
  };

  if (settingsQuery.loading || templatesQuery.loading) return <LoadingState label="Loading recommendations" />;
  if (settingsQuery.error) return <ErrorState message={settingsQuery.error} />;
  if (templatesQuery.error) return <ErrorState message={templatesQuery.error} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[var(--zcanopy-card-brown)]">Recommendations</h1>
        <p className="mt-1 text-sm text-gray-500">
          Tune the property matching algorithm and manage onboarding templates consumed by the mobile app.
        </p>
      </div>

      <Panel
        title="Algorithm Settings"
        action={
          <button
            type="button"
            onClick={resetWeightDraft}
            className="rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            Reload
          </button>
        }
      >
        {settingsMessage && (
          <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {settingsMessage}
          </div>
        )}
        {settingsError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {settingsError}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Minimum accepted score</label>
            <input
              type="number"
              min={0}
              max={100}
              value={minScore}
              onChange={(e) => setMinScore(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-[var(--zcanopy-primary)] focus:ring-2 focus:ring-[var(--zcanopy-primary)]/30"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">History limit</label>
            <input
              type="number"
              min={1}
              max={50}
              value={historyLimit}
              onChange={(e) => setHistoryLimit(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-[var(--zcanopy-primary)] focus:ring-2 focus:ring-[var(--zcanopy-primary)]/30"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Engine enabled</label>
            <select
              value={enabled ? "true" : "false"}
              onChange={(e) => setEnabled(e.target.value === "true")}
              className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-[var(--zcanopy-primary)] focus:ring-2 focus:ring-[var(--zcanopy-primary)]/30"
            >
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">Weight sum</label>
            <div className="rounded-xl border border-[var(--zcanopy-border)] bg-gray-50 px-4 py-2.5 text-sm text-gray-700">
              {weightTotal.toFixed(2)}
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {Object.entries(WEIGHT_LABELS).map(([key, label]) => (
            <div key={key} className="rounded-2xl border border-[var(--zcanopy-border)] p-4">
              <div className="mb-2 flex items-center justify-between text-sm font-medium text-gray-700">
                <span>{label}</span>
                <span className="tabular-nums text-gray-500">{Number(weights[key] ?? 0).toFixed(2)}</span>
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

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={saveSettings}
            disabled={savingSettings}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: COLORS.primary }}
          >
            <Save className="h-4 w-4" />
            {savingSettings ? "Saving..." : "Save Settings"}
          </button>
        </div>
      </Panel>

      <Panel
        title="Opportunity Alerts"
        action={
          <button
            type="button"
            onClick={runPipeline}
            disabled={runningPipeline}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            <Zap className="h-4 w-4" />
            {runningPipeline ? "Running..." : "Run pipeline now"}
          </button>
        }
      >
        <p className="-mt-2 mb-4 text-sm text-gray-500">
          Two automated flows run off this scoring engine: customers who searched, viewed and left without booking get
          matched listings pushed to their inbox and device; and where searches keep returning weak results, the brokers
          who already list in that area are told about the demand — always aggregate, never naming the searcher.
        </p>

        {alertsMessage && (
          <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {alertsMessage}
          </div>
        )}
        {alertsError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {alertsError}
          </div>
        )}
        {pipelineSummary && (
          <PipelineRunReport summaryJson={pipelineSummary.json} ranAt={pipelineSummary.ranAt} minSearchesPerGap={alerts.minSearchesPerGap} />
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <section>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
              <TrendingUp className="h-4 w-4" style={{ color: COLORS.primary }} />
              Customer match alerts
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["customerMatchesEnabled", "includeAnonymousDevices"] as Array<keyof AlertSettings>).map((key) => (
                <label key={key} className="flex items-start gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={Boolean(alerts[key])}
                    onChange={(e) => setAlerts((prev) => ({ ...prev, [key]: e.target.checked }))}
                    className="mt-0.5"
                  />
                  {ALERT_LABELS[key]}
                </label>
              ))}
              {(["dropOffAfterMinutes", "demandMaxAgeHours", "matchMinScore", "matchLimitPerAlert", "maxAlertsPerCustomerPerDay", "alertCooldownMinutes", "dedupeDays"] as Array<keyof AlertSettings>)
                .filter((key) => !BOOL_ALERT_KEYS.includes(key))
                .map((key) => (
                  <NumberField
                    key={key}
                    label={ALERT_LABELS[key]}
                    value={alerts[key] as number}
                    onChange={(value) => setAlerts((prev) => ({ ...prev, [key]: value }))}
                  />
                ))}
            </div>
          </section>

          <section>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
              <TrendingUp className="h-4 w-4" style={{ color: COLORS.primary }} />
              Broker demand alerts
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex items-start gap-2 text-sm text-gray-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(alerts.demandAlertsEnabled)}
                  onChange={(e) => setAlerts((prev) => ({ ...prev, demandAlertsEnabled: e.target.checked }))}
                  className="mt-0.5"
                />
                {ALERT_LABELS.demandAlertsEnabled}
              </label>
              <NumberField
                label={ALERT_LABELS.weakScoreThreshold}
                hint="N: results scoring below this count as a poor match"
                value={alerts.weakScoreThreshold}
                onChange={(value) => setAlerts((prev) => ({ ...prev, weakScoreThreshold: value }))}
              />
              <NumberField
                label={ALERT_LABELS.weakRatio}
                hint="0-1 — share below N that makes a 'soft' gap"
                step={0.05}
                value={alerts.weakRatio}
                onChange={(value) => setAlerts((prev) => ({ ...prev, weakRatio: value }))}
              />
              {(["minSearchesPerGap", "gapWindowDays", "minTypeSimilarity", "priceTolerancePct", "minBrokerRating", "minBrokerProperties", "maxBrokersPerGap", "brokerCooldownDays", "auditBatchSize"] as Array<keyof AlertSettings>).map((key) => (
                <NumberField
                  key={key}
                  label={ALERT_LABELS[key]}
                  step={key === "minTypeSimilarity" || key === "minBrokerRating" ? 0.1 : 1}
                  value={alerts[key] as number}
                  onChange={(value) => setAlerts((prev) => ({ ...prev, [key]: value }))}
                />
              ))}
              <label className="flex items-start gap-2 text-sm text-gray-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(alerts.dryRun)}
                  onChange={(e) => setAlerts((prev) => ({ ...prev, dryRun: e.target.checked }))}
                  className="mt-0.5"
                />
                {ALERT_LABELS.dryRun}
              </label>
            </div>
          </section>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={saveAlerts}
            disabled={savingAlerts}
            className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md hover:opacity-90 disabled:opacity-50"
            style={{ backgroundColor: COLORS.primary }}
          >
            <Save className="h-4 w-4" />
            {savingAlerts ? "Saving..." : "Save Thresholds"}
          </button>
        </div>
      </Panel>

      <ManualSendsPanel
        gaps={gapsQuery.data?.gaps ?? []}
        onDone={() => {
          gapsQuery.reload();
          matchAlertsQuery.reload();
        }}
      />

      <Panel
        title="Unmet Demand Gaps"
        action={
          <button
            type="button"
            onClick={() => gapsQuery.reload()}
            className="rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            Reload
          </button>
        }
      >
        {funnelQuery.data?.stages?.length ? (
          <div className="mb-4 flex flex-wrap gap-2">
            {funnelQuery.data.stages.map((stage) => (
              <span
                key={stage.stage}
                className="rounded-full border border-[var(--zcanopy-border)] bg-gray-50 px-3 py-1 text-xs text-gray-600"
              >
                {stage.stage.replace(/_/g, " ")}
                <span className="ml-1 font-semibold text-gray-900">{stage.sessions}</span>
              </span>
            ))}
          </div>
        ) : null}

        {!gapsQuery.data?.gaps?.length ? (
          <div className="rounded-xl border border-dashed border-[var(--zcanopy-border)] px-4 py-8 text-center text-sm text-gray-500">
            No gaps yet. The pipeline audits searches every few minutes — use Run pipeline now to force a pass.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="py-2 pr-4">Area</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">Severity</th>
                  <th className="py-2 pr-4">Searchers</th>
                  <th className="py-2 pr-4">Searches</th>
                  <th className="py-2 pr-4">Best score</th>
                  <th className="py-2 pr-4">Weak share</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Brokers told</th>
                  <th className="py-2">Send</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {gapsQuery.data.gaps.map((gap) => (
                  <tr key={gap.id}>
                    <td className="py-2 pr-4 font-medium text-gray-900">
                      {gap.areaLabel || gap.district || "—"}
                      <span className="ml-1 text-xs text-gray-400">{gap.listingKind}</span>
                    </td>
                    <td className="py-2 pr-4 text-gray-700">{gap.propertyType || "any"}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          gap.severity === "hard" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {gap.severity}
                      </span>
                    </td>
                    <td className="py-2 pr-4 tabular-nums text-gray-700">{gap.deviceCount}</td>
                    <td className="py-2 pr-4 tabular-nums text-gray-700">{gap.searchCount}</td>
                    <td className="py-2 pr-4 tabular-nums text-gray-700">{gap.bestScore.toFixed(0)}</td>
                    <td className="py-2 pr-4 tabular-nums text-gray-700">{Math.round(gap.weakRatio * 100)}%</td>
                    <td className="py-2 pr-4 text-gray-600">{gap.status}</td>
                    <td className="py-2 pr-2 tabular-nums text-gray-600">{gap.notifiedBrokerCount}</td>
                    <td className="py-2">
                      <GapAlertButton gapId={gap.id} label={gap.areaLabel || gap.district || "this area"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title="Customer Match Alerts"
        action={
          <button
            type="button"
            onClick={() => matchAlertsQuery.reload()}
            className="rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
          >
            Reload
          </button>
        }
      >
        {!matchAlertsQuery.data?.alerts?.length ? (
          <div className="rounded-xl border border-dashed border-[var(--zcanopy-border)] px-4 py-8 text-center text-sm text-gray-500">
            Nothing queued yet. Alerts appear here after a visitor searches, views listings and leaves without booking.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="py-2 pr-4">Who</th>
                  <th className="py-2 pr-4">Property</th>
                  <th className="py-2 pr-4">Score</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Sent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {matchAlertsQuery.data.alerts.map((alert) => (
                  <tr key={alert.id}>
                    <td className="py-2 pr-4 font-mono text-xs text-gray-500">{alert.identityKey}</td>
                    <td className="py-2 pr-4 text-gray-800">{alert.propertyTitle || alert.propertyId}</td>
                    <td className="py-2 pr-4 tabular-nums text-gray-700">{alert.score.toFixed(0)}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          alert.status === "sent"
                            ? "bg-green-50 text-green-700"
                            : alert.status === "failed"
                              ? "bg-red-50 text-red-700"
                              : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {alert.status}
                        {alert.attemptCount > 1 ? ` x${alert.attemptCount}` : ""}
                      </span>
                    </td>
                    <td className="py-2 text-xs text-gray-500">
                      {alert.dispatchedAt ? new Date(alert.dispatchedAt).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel
        title="Onboarding Templates"
        action={
          <button
            type="button"
            onClick={() => openTemplate()}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm hover:bg-gray-50"
          >
            <Plus className="h-4 w-4" />
            New template
          </button>
        }
      >
        {templateMessage && (
          <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {templateMessage}
          </div>
        )}
        {templateError && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {templateError}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[1fr_1.15fr]">
          <div className="space-y-2">
            {templates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--zcanopy-border)] px-4 py-8 text-center text-sm text-gray-500">
                No templates saved yet. Built-in fallback templates are used automatically.
              </div>
            ) : (
              templates.map((template) => (
                <button
                  key={template.key}
                  type="button"
                  onClick={() => openTemplate(template.key)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    editingKey === template.key
                      ? "border-[var(--zcanopy-primary)] bg-[var(--zcanopy-primary)]/5"
                      : "border-[var(--zcanopy-border)] hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-gray-900">{template.name || template.key}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs ${
                        template.active ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"
                      }`}
                    >
                      {template.active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">{template.category || "general"} · {template.key}</p>
                  {template.description && <p className="mt-2 line-clamp-2 text-sm text-gray-600">{template.description}</p>}
                </button>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-[var(--zcanopy-border)] p-4">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-[var(--zcanopy-card-brown)]">
                {editingKey ? "Edit template" : "Create template"}
              </h3>
              {editingKey && (
                <button
                  type="button"
                  onClick={() => deleteTemplate(editingKey)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Key</span>
                <input
                  value={templateForm.key}
                  onChange={(e) => setTemplateForm((prev) => ({ ...prev, key: e.target.value }))}
                  placeholder="family_home"
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Name</span>
                <input
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Family home"
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Category</span>
                <select
                  value={templateForm.category || "general"}
                  onChange={(e) => setTemplateForm((prev) => ({ ...prev, category: e.target.value }))}
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-white px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
                >
                  {customTemplateCategory && (
                    <option value={customTemplateCategory}>{customTemplateCategory} (custom)</option>
                  )}
                  <optgroup label="Groupings">
                    {CATEGORY_GROUPINGS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Property categories">
                    {CATEGORY_PROPERTY_TYPES.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Sort order</span>
                <input
                  type="number"
                  value={templateForm.sortOrder}
                  onChange={(e) => setTemplateForm((prev) => ({ ...prev, sortOrder: Number(e.target.value) }))}
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
                />
              </label>
            </div>

            <div className="mt-3">
              <span className="mb-1 block text-sm font-medium text-gray-700">Property types</span>
              <MultiSelect
                value={selectedPropertyTypes}
                onChange={updatePropertyTypes}
                options={CATEGORY_PROPERTY_TYPES}
                placeholder="No filter — all property categories"
                searchPlaceholder="Search property categories..."
                disabled={!payloadIsValid}
              />
              <p className="mt-1 text-xs text-gray-500">
                {payloadIsValid
                  ? "Included in the template payload. Leave empty to match every category."
                  : "Fix the Payload JSON below to edit property types here."}
              </p>
            </div>

            <label className="mt-3 block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Description</span>
              <textarea
                value={templateForm.description}
                onChange={(e) => setTemplateForm((prev) => ({ ...prev, description: e.target.value }))}
                rows={2}
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
              />
            </label>

            <label className="mt-3 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={templateForm.active}
                onChange={(e) => setTemplateForm((prev) => ({ ...prev, active: e.target.checked }))}
              />
              Active
            </label>

            <label className="mt-3 block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Payload JSON</span>
              <textarea
                value={templateForm.payloadJson}
                onChange={(e) => setTemplateForm((prev) => ({ ...prev, payloadJson: e.target.value }))}
                rows={13}
                spellCheck={false}
                className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-gray-950 p-3 font-mono text-xs text-green-100 outline-none focus:border-[var(--zcanopy-primary)]"
              />
            </label>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={saveTemplate}
                disabled={savingTemplate}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: COLORS.primary }}
              >
                <Save className="h-4 w-4" />
                {savingTemplate ? "Saving..." : "Save Template"}
              </button>
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
  hint,
  step = 1,
  min,
  max,
  allowEmpty = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  hint?: string;
  step?: number;
  min?: number;
  max?: number;
  allowEmpty?: boolean;
}) {
  return (
    <label className="text-sm">
      <span className="mb-1 block font-medium text-gray-700">{label}</span>
      <input
        type="number"
        step={step}
        min={min}
        max={max}
        value={Number.isNaN(value) ? "" : value}
        onChange={(e) => {
          if (allowEmpty && e.target.value.trim() === "") {
            onChange(NaN);
            return;
          }
          const next = Number(e.target.value);
          onChange(Number.isNaN(next) ? next : Math.max(min ?? -Infinity, Math.min(max ?? Infinity, next)));
        }}
        className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-white px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
      />
      {hint ? <span className="mt-1 block text-xs text-gray-400">{hint}</span> : null}
    </label>
  );
}

type TriggerItem = {
  propertyId?: string;
  title?: string;
  score?: number;
  status: string;
  detail?: string;
  brokerCode?: string;
  area?: string;
  propertyType?: string;
  severity?: string;
  fitScore?: number;
};

function parseItems(raw: string | undefined): TriggerItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TriggerItem[]) : [];
  } catch {
    return [];
  }
}

/**
 * Manual equivalents of the two automated jobs, for when an admin wants to send
 * now instead of waiting for the pipeline: recommendation alerts to one customer
 * or device, and anonymous demand alerts to a broker. Both report every item and
 * its outcome, which is also how you confirm the channels actually work.
 */
function ManualSendsPanel({ gaps, onDone }: { gaps: Array<{ id: number; areaLabel: string; district: string; propertyType: string; severity: string; deviceCount: number }>; onDone: () => void }) {
  const { admin } = useAuth();
  const [customerId, setCustomerId] = useState("");
  const [deviceId, setDeviceId] = useState("");
  const [limit, setLimit] = useState(3);
  const [minScore, setMinScore] = useState(65);
  const [customerDryRun, setCustomerDryRun] = useState(true);
  const [sendingCustomer, setSendingCustomer] = useState(false);
  const [customerResult, setCustomerResult] = useState<{ summary: string; items: TriggerItem[]; error?: string } | null>(null);

  const [brokerCode, setBrokerCode] = useState("");
  const [gapId, setGapId] = useState("");
  const [brokerDryRun, setBrokerDryRun] = useState(true);
  const [sendingBroker, setSendingBroker] = useState(false);
  const [brokerResult, setBrokerResult] = useState<{ summary: string; items: TriggerItem[]; error?: string } | null>(null);

  async function sendToCustomer() {
    if (!customerId.trim() && !deviceId.trim()) {
      setCustomerResult({ summary: "", items: [], error: "Enter a customer id or a device id." });
      return;
    }
    setSendingCustomer(true);
    setCustomerResult(null);
    try {
      const result = await adminApi.triggerMatchAlerts(admin!.token, {
        customerId: customerId.trim(),
        deviceId: deviceId.trim(),
        limit: Number.isFinite(limit) ? limit : undefined,
        minScore: Number.isFinite(minScore) ? minScore : undefined,
        dryRun: customerDryRun,
      });
      setCustomerResult({
        summary: result.success
          ? `${result.identityKey} · evaluated ${result.evaluated} · ${customerDryRun ? "would send" : "sent"} ${result.sent} · failed ${result.failed}${result.message ? ` — ${result.message}` : ""}`
          : result.message || "The send failed.",
        items: parseItems(result.itemsJson),
        error: result.success ? undefined : result.message,
      });
      if (!customerDryRun) onDone();
    } catch (err) {
      setCustomerResult({ summary: "", items: [], error: err instanceof Error ? err.message : "Request failed." });
    } finally {
      setSendingCustomer(false);
    }
  }

  async function sendToBrokers() {
    setSendingBroker(true);
    setBrokerResult(null);
    try {
      const result = await adminApi.triggerDemandAlerts(admin!.token, {
        brokerCode: brokerCode.trim(),
        gapId: gapId ? Number(gapId) : undefined,
        dryRun: brokerDryRun,
      });
      setBrokerResult({
        summary: result.success
          ? `gaps ${result.gaps} · queued ${result.queued} · ${brokerDryRun ? "dry run" : `sent ${result.sent}`} · failed ${result.failed}`
          : result.message || "The alert run failed.",
        items: parseItems(result.itemsJson),
        error: result.success ? undefined : result.message,
      });
      if (!brokerDryRun) onDone();
    } catch (err) {
      setBrokerResult({ summary: "", items: [], error: err instanceof Error ? err.message : "Request failed." });
    } finally {
      setSendingBroker(false);
    }
  }

  return (
    <Panel title="Manual Sends">
      <p className="-mt-2 mb-4 text-sm text-gray-500">
        The same two flows the background pipeline runs, on demand. Use a dry run first: it resolves exactly who would
        be reached and why, without sending anything.
      </p>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--zcanopy-border)] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Send className="h-4 w-4" style={{ color: COLORS.primary }} />
            Recommendation alerts to a customer
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-gray-700">Customer id</span>
              <input
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                placeholder="482913"
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--zcanopy-primary)]"
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium text-gray-700">or device id</span>
              <input
                value={deviceId}
                onChange={(event) => setDeviceId(event.target.value)}
                placeholder="b8cb0f0a-…"
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--zcanopy-primary)]"
              />
            </label>
            <NumberField label="Properties to send" value={limit} min={1} max={10} onChange={setLimit} />
            <NumberField
              label="Minimum match score"
              value={minScore}
              min={0}
              max={100}
              allowEmpty
              onChange={setMinScore}
              hint="Blank = use saved alert setting"
            />
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={customerDryRun} onChange={(event) => setCustomerDryRun(event.target.checked)} />
            Dry run
          </label>
          <div className="mt-3 flex justify-end">
            <button
              onClick={sendToCustomer}
              disabled={sendingCustomer}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-md hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: COLORS.primary }}
            >
              {sendingCustomer ? "Scoring…" : customerDryRun ? "Preview send" : "Send now"}
            </button>
          </div>
          <ResultList result={customerResult} kind="customer" />
        </section>

        <section className="rounded-2xl border border-[var(--zcanopy-border)] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Megaphone className="h-4 w-4" style={{ color: COLORS.primary }} />
            Demand alerts to brokers
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-gray-700">Broker code (optional)</span>
              <input
                value={brokerCode}
                onChange={(event) => setBrokerCode(event.target.value)}
                placeholder="leave empty for all eligible"
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 font-mono text-xs outline-none focus:border-[var(--zcanopy-primary)]"
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium text-gray-700">Limit to one gap</span>
              <select
                value={gapId}
                onChange={(event) => setGapId(event.target.value)}
                className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-primary)]"
              >
                <option value="">All alertable gaps</option>
                {gaps.map((gap) => (
                  <option key={gap.id} value={gap.id}>
                    {gap.areaLabel || gap.district || `gap ${gap.id}`} · {gap.propertyType || "any"} · {gap.severity}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={brokerDryRun} onChange={(event) => setBrokerDryRun(event.target.checked)} />
            Dry run
          </label>
          <div className="mt-3 flex justify-end">
            <button
              onClick={sendToBrokers}
              disabled={sendingBroker}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-md hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: COLORS.primary }}
            >
              {sendingBroker ? "Evaluating…" : brokerDryRun ? "Preview alerts" : "Send alerts"}
            </button>
          </div>
          <ResultList result={brokerResult} kind="broker" />
        </section>
      </div>
    </Panel>
  );
}

function ResultList({
  result,
  kind,
}: {
  result: { summary: string; items: TriggerItem[]; error?: string } | null;
  kind: "customer" | "broker";
}) {
  if (!result) return null;
  return (
    <div className="mt-4">
      {result.error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">{result.error}</p>
      ) : (
        <p className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700">{result.summary}</p>
      )}
      {result.items.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {result.items.map((item, index) => (
            <li
              key={`${item.propertyId ?? item.brokerCode ?? index}`}
              className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-xs"
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] ${
                  item.status === "sent" || item.status === "queued"
                    ? "bg-green-50 text-green-700"
                    : item.status === "would-send"
                      ? "bg-[#D1A054]/15 text-[#85621D]"
                      : item.status === "not-eligible" || item.status === "already-seen"
                        ? "bg-gray-100 text-gray-600"
                        : item.status === "no-matches" || item.status === "engine-disabled"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-red-50 text-red-700"
                }`}
              >
                {item.status}
              </span>
              <span className="font-medium text-gray-800">
                {kind === "customer" ? item.title || item.propertyId : item.brokerCode}
              </span>
              {typeof item.score === "number" && item.score > 0 && (
                <span className="tabular-nums text-gray-500">{Math.round(item.score)}/100</span>
              )}
              {typeof item.fitScore === "number" && item.fitScore > 0 && (
                <span className="tabular-nums text-gray-500">fit {Math.round(item.fitScore * 100)}%</span>
              )}
              {item.area && <span className="text-gray-500">{item.area}</span>}
              {item.detail && <span className="ml-auto max-w-[16rem] truncate text-[11px] text-gray-400" title={item.detail}>{item.detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function GapAlertButton({ gapId, label }: { gapId: number; label: string }) {
  const { admin } = useAuth();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);

  return (
    <span className="inline-flex items-center gap-2">
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setOutcome(null);
          try {
            const result = await adminApi.triggerDemandAlerts(admin!.token, { gapId, limit: 20 });
            setOutcome(`queued ${result.queued} · sent ${result.sent} · failed ${result.failed}`);
          } catch (err) {
            setOutcome(err instanceof Error ? err.message : "failed");
          } finally {
            setBusy(false);
          }
        }}
        className="rounded-lg border border-[var(--zcanopy-border)] px-2.5 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        title={`Send demand alerts to eligible brokers for ${label}`}
      >
        {busy ? "Sending…" : "Alert brokers"}
      </button>
      {outcome && <span className="text-[11px] text-gray-500">{outcome}</span>}
    </span>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ErrorState, LoadingState, Panel, useAdminData } from "@/components/ui";
import { MultiSelect } from "@/components/MultiSelect";
import { adminApi } from "@/lib/api";
import { COLORS } from "@/lib/theme";
import {
  DEFAULT_TEMPLATE_PAYLOAD,
  PROPERTY_TYPES,
  TEMPLATE_GROUP_CATEGORIES,
  WEIGHT_LABELS,
  parseTemplatePayload,
  payloadPropertyTypes,
  parseWeights,
  withPayloadPropertyTypes,
} from "@/lib/recommendationDefaults";
import { Save, Trash2, Plus } from "lucide-react";

interface WeightRecord {
  [key: string]: number;
}

const CATEGORY_GROUPINGS = TEMPLATE_GROUP_CATEGORIES as readonly string[];
const CATEGORY_PROPERTY_TYPES = PROPERTY_TYPES as readonly string[];

export default function RecommendationsAdminPage() {
  const { admin } = useAuth();
  const settingsQuery = useAdminData((token) => adminApi.recommendationSettings(token));
  const templatesQuery = useAdminData((token) => adminApi.recommendationTemplates(token));

  const [weights, setWeights] = useState<WeightRecord>({});
  const [minScore, setMinScore] = useState(40);
  const [historyLimit, setHistoryLimit] = useState(12);
  const [enabled, setEnabled] = useState(true);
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
    } | undefined;
    if (!data) return;
    setWeights(parseWeights(data.weightsJson));
    setMinScore(Number(data.minScore ?? 40));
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

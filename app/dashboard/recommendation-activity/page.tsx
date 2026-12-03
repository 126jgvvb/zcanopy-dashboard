"use client";

import { useState } from "react";
import { ErrorState, LoadingState, Panel, useAdminData } from "@/components/ui";
import { adminApi, formatDate } from "@/lib/api";
import { COLORS } from "@/lib/theme";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";

const PAGE_SIZE = 20;

export default function RecommendationActivityPage() {
  const [deviceId, setDeviceId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [profilePage, setProfilePage] = useState(1);
  const [viewPage, setViewPage] = useState(1);
  const [templateKey, setTemplateKey] = useState("");
  const [linkedOnly, setLinkedOnly] = useState(false);
  const [propertyId, setPropertyId] = useState("");
  const [source, setSource] = useState("");

  const profiles = useAdminData(
    (token) =>
      adminApi.recommendationDeviceProfiles(token, profilePage, PAGE_SIZE, {
        deviceId,
        customerId,
        templateKey,
        linkedOnly,
      }),
    [profilePage, deviceId, customerId, templateKey, linkedOnly],
  );

  const views = useAdminData(
    (token) =>
      adminApi.recentPropertyViews(token, viewPage, PAGE_SIZE, {
        deviceId,
        customerId,
        propertyId,
        source,
      }),
    [viewPage, deviceId, customerId, propertyId, source],
  );

  const totalProfiles = profiles.data?.total ?? 0;
  const totalViews = views.data?.total ?? 0;
  const lastProfilePage = Math.max(1, Math.ceil(totalProfiles / PAGE_SIZE));
  const lastViewPage = Math.max(1, Math.ceil(totalViews / PAGE_SIZE));

  if (profiles.loading || views.loading) return <LoadingState label="Loading recommendation activity" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--zcanopy-card-brown)]">Recommendation Activity</h1>
          <p className="mt-1 text-sm text-gray-500">
            Inspect viewed-property history, search volume and device profiles attached to accounts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            profiles.reload();
            views.reload();
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 text-sm hover:bg-gray-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      <Panel title="Filters">
        <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Device ID</span>
            <input
              value={deviceId}
              onChange={(e) => {
                setDeviceId(e.target.value);
                setProfilePage(1);
                setViewPage(1);
              }}
              className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Customer ID</span>
            <input
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setProfilePage(1);
                setViewPage(1);
              }}
              className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Template</span>
            <input
              value={templateKey}
              onChange={(e) => {
                setTemplateKey(e.target.value);
                setProfilePage(1);
              }}
              className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Property ID</span>
            <input
              value={propertyId}
              onChange={(e) => {
                setPropertyId(e.target.value);
                setViewPage(1);
              }}
              className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-gray-700">Source</span>
            <input
              value={source}
              onChange={(e) => {
                setSource(e.target.value);
                setViewPage(1);
              }}
              placeholder="public_details"
              className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2"
            />
          </label>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={linkedOnly} onChange={(e) => setLinkedOnly(e.target.checked)} />
          Linked devices only
        </label>
      </Panel>

      {profiles.error && <ErrorState message={profiles.error} />}
      <Panel title={`Device profiles (${totalProfiles})`}>
        {profiles.data?.profiles?.length ? (
          <div className="overflow-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left">
                <tr>
                  <th className="px-3 py-2">Device</th>
                  <th className="px-3 py-2">Customer</th>
                  <th className="px-3 py-2">Template</th>
                  <th className="px-3 py-2">Views</th>
                  <th className="px-3 py-2">Searches</th>
                  <th className="px-3 py-2">Last seen</th>
                  <th className="px-3 py-2">Linked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {profiles.data.profiles.map((profile) => (
                  <tr key={profile.deviceId}>
                    <td className="max-w-[260px] truncate px-3 py-2 font-mono text-xs">{profile.deviceId}</td>
                    <td className="px-3 py-2">{profile.customerId || <span className="text-gray-400">Not linked</span>}</td>
                    <td className="px-3 py-2">{profile.templateKey || <span className="text-gray-400">None</span>}</td>
                    <td className="px-3 py-2 tabular-nums">{profile.viewCount ?? 0}</td>
                    <td className="px-3 py-2 tabular-nums">{profile.searchCount ?? 0}</td>
                    <td className="px-3 py-2">{formatDate(profile.lastSeenAt)}</td>
                    <td className="px-3 py-2">{profile.linkedAt ? formatDate(profile.linkedAt) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--zcanopy-border)] px-4 py-8 text-center text-sm text-gray-500">
            No device profiles match these filters.
          </div>
        )}
        <Pager page={profilePage} lastPage={lastProfilePage} onChange={setProfilePage} />
      </Panel>

      {views.error && <ErrorState message={views.error} />}
      <Panel title={`Recent property views (${totalViews})`}>
        {views.data?.views?.length ? (
          <div className="overflow-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left">
                <tr>
                  <th className="px-3 py-2">Property</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Location</th>
                  <th className="px-3 py-2">GPS</th>
                  <th className="px-3 py-2">Details</th>
                  <th className="px-3 py-2">Device/Customer</th>
                  <th className="px-3 py-2">Viewed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {views.data.views.map((view) => (
                  <tr key={view.id}>
                    <td className="px-3 py-2">
                      <div className="font-medium text-gray-900">{view.title || view.propertyId}</div>
                      <div className="font-mono text-xs text-gray-400">{view.propertyId}</div>
                    </td>
                    <td className="px-3 py-2">{view.propertyType}</td>
                    <td className="px-3 py-2">
                      {view.location || "—"}
                      {(view.subCounty || view.district) && (
                        <div className="text-xs text-gray-500">{[view.subCounty, view.district].filter(Boolean).join(" · ")}</div>
                      )}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">
                      {view.lat || view.lng ? `${view.lat ?? 0}, ${view.lng ?? 0}` : "—"}
                    </td>
                    <td className="px-3 py-2">
                      <div>{view.bedrooms ?? 0} bd · {view.bathrooms ?? 0} ba</div>
                      <div className="text-xs text-gray-500">
                        {view.measurement ? `${view.measurement} · ` : ""}
                        {view.areaSqm ? `${view.areaSqm} sqm · ` : ""}
                        UGX {(view.price ?? 0).toLocaleString("en-UG")}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <div>{view.customerId ? `Customer ${view.customerId}` : "Device only"}</div>
                      <div className="max-w-[180px] truncate font-mono text-gray-500">{view.deviceId || "—"}</div>
                    </td>
                    <td className="px-3 py-2">{formatDate(view.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--zcanopy-border)] px-4 py-8 text-center text-sm text-gray-500">
            No property views recorded yet.
          </div>
        )}
        <Pager page={viewPage} lastPage={lastViewPage} onChange={setViewPage} />
      </Panel>
    </div>
  );
}

function Pager({
  page,
  lastPage,
  onChange,
}: {
  page: number;
  lastPage: number;
  onChange: (page: number) => void;
}) {
  if (lastPage <= 1) return null;
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        className="inline-flex items-center gap-1 rounded-lg border border-[var(--zcanopy-border)] px-3 py-1.5 disabled:opacity-40"
      >
        <ChevronLeft className="h-4 w-4" /> Prev
      </button>
      <span className="text-gray-600">Page {page} / {lastPage}</span>
      <button
        type="button"
        disabled={page >= lastPage}
        onClick={() => onChange(page + 1)}
        className="inline-flex items-center gap-1 rounded-lg border border-[var(--zcanopy-border)] px-3 py-1.5 disabled:opacity-40"
        style={{ color: COLORS.primary }}
      >
        Next <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

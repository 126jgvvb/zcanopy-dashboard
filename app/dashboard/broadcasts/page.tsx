"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { ErrorState, LoadingState, Panel, useAdminData } from "@/components/ui";
import { RecipientPicker, type RecipientOption } from "@/components/RecipientPicker";
import { adminApi } from "@/lib/api";
import { COLORS, can } from "@/lib/theme";
import {
  Bell,
  Mail,
  Megaphone,
  MessageSquare,
  RefreshCw,
  Smartphone,
  StopCircle,
  Users,
  X,
} from "lucide-react";

type Audience = "all" | "customers" | "brokers" | "individuals";
type Channel = "inbox" | "push" | "email" | "sms";

const CHANNELS: Array<{ id: Channel; label: string; icon: typeof Bell; hint: string }> = [
  { id: "inbox", label: "In-app inbox", icon: MessageSquare, hint: "Listed in the notification centre, with the thumbnail and deep link" },
  { id: "push", label: "Push (FCM / APNs)", icon: Smartphone, hint: "Delivered to every registered device for the recipient" },
  { id: "email", label: "Email", icon: Mail, hint: "Sent through Resend" },
  { id: "sms", label: "SMS", icon: Bell, hint: "Billed per message — limited to a short individual list" },
];

const AUDIENCES: Array<{ id: Audience; label: string; hint: string }> = [
  { id: "all", label: "Everyone", hint: "All customers and all brokers" },
  { id: "customers", label: "Customers only", hint: "Every registered customer" },
  { id: "brokers", label: "Brokers only", hint: "Every registered broker" },
  { id: "individuals", label: "Specific people", hint: "Pick customers and/or brokers by name" },
];

const SMS_INDIVIDUAL_CAP = 100;

export default function BroadcastsPage() {
  const { admin } = useAuth();
  // Deep link support (/dashboard/broadcasts?customer=482913). This page is
  // statically prerendered, so the query is read off the location in the browser
  // instead of useSearchParams, which would need a Suspense boundary.
  const params = useMemo(
    () => (typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search)),
    [],
  );
  const canManage = can(admin?.role, "manage_messages");

  const [audience, setAudience] = useState<Audience>("customers");
  const [channels, setChannels] = useState<Channel[]>(["inbox", "push"]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [type, setType] = useState("announcement");
  const [deepLink, setDeepLink] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [dryRun, setDryRun] = useState(false);
  // Sends are delivered inline by default. This only matters for very large
  // audiences, where the HTTP request would outlive the platform's timeout.
  const [background, setBackground] = useState(false);
  const [results, setResults] = useState<Array<{ recipientKey: string; name: string; status: string; error: string; channels: Record<string, { ok: boolean; detail?: string }> }>>([]);
  const [customers, setCustomers] = useState<RecipientOption[]>([]);
  const [brokers, setBrokers] = useState<RecipientOption[]>([]);
  const [pickedCustomers, setPickedCustomers] = useState<RecipientOption[]>([]);
  const [pickedBrokers, setPickedBrokers] = useState<RecipientOption[]>([]);
  const [pickerKind, setPickerKind] = useState<"customer" | "broker">("customer");
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const history = useAdminData((token) => adminApi.broadcasts(token, { limit: 25 }));
  const detail = useAdminData(
    (token) => (openId ? adminApi.broadcastDetail(token, openId, { limit: 40 }) : Promise.resolve(null)),
    [openId],
  );

  // Deep link from the customer drill-down: /dashboard/broadcasts?customer=482913
  useEffect(() => {
    const preset = params.get("customer");
    if (!preset) return;
    setAudience("individuals");
    setChannels(["inbox", "push"]);
    setPickedCustomers((current) =>
      current.some((row) => row.id === preset)
        ? current
        : [...current, { id: preset, name: `Customer ${preset}`, type: "customer" }],
    );
  }, [params]);

  const loadRecipients = useCallback(async () => {
    if (!admin) return;
    setLoadingRecipients(true);
    try {
      const [brokerRes, customerRes] = await Promise.all([
        adminApi.brokers(admin.token, 1, 100).catch(() => ({ brokers: [] })),
        adminApi.customers(admin.token, 1, 100).catch(() => ({ customers: [] })),
      ]);
      setBrokers(
        ((brokerRes as any).brokers ?? []).map((b: any) => ({
          id: String(b.brokerCode ?? b.id),
          name: b.brokerBrandName || b.username || b.email || "Broker",
          email: b.email ?? "",
          phone: b.phoneNumber ?? "",
          type: "broker" as const,
        })),
      );
      setCustomers(
        ((customerRes as any).customers ?? []).map((c: any) => ({
          id: String(c.id),
          name: `${c.firstName ?? ""} ${c.lastName ?? ""}`.trim() || c.email || "Customer",
          email: c.email ?? "",
          phone: c.phoneNumber ?? "",
          type: "customer" as const,
        })),
      );
    } finally {
      setLoadingRecipients(false);
    }
  }, [admin]);

  useEffect(() => {
    if (audience === "individuals" && !customers.length && !brokers.length) void loadRecipients();
  }, [audience, customers.length, brokers.length, loadRecipients]);

  const individualCount = pickedCustomers.length + pickedBrokers.length;
  const smsAllowed = audience === "individuals" && individualCount <= SMS_INDIVIDUAL_CAP;

  const toggleChannel = (channel: Channel) => {
    setChannels((current) =>
      current.includes(channel) ? current.filter((item) => item !== channel) : [...current, channel],
    );
  };

  async function handleSend(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (!title.trim() || !body.trim()) {
      setError("Title and message are both required.");
      return;
    }
    if (!channels.length) {
      setError("Pick at least one channel.");
      return;
    }
    if (channels.includes("sms") && !smsAllowed) {
      setError(
        `SMS is metered by the carrier, so it is limited to ${SMS_INDIVIDUAL_CAP} individually selected recipients. Remove SMS or switch the audience to specific people.`,
      );
      return;
    }
    if (audience === "individuals" && individualCount === 0) {
      setError("Select at least one customer or broker.");
      return;
    }

    const label =
      audience === "individuals"
        ? `${individualCount} selected recipient(s)`
        : AUDIENCES.find((item) => item.id === audience)?.label ?? audience;

    if (!dryRun && !window.confirm(`Send "${title}" to ${label} via ${channels.join(", ")}?`)) return;

    setSubmitting(true);
    setResults([]);
    try {
      const result = await adminApi.createBroadcast(admin!.token, {
        title: title.trim(),
        body: body.trim(),
        type: type.trim() || "announcement",
        audience,
        channels,
        imageUrl: imageUrl.trim(),
        deepLink: deepLink.trim(),
        dryRun,
        async: background,
        targets:
          audience === "individuals"
            ? {
                customers: pickedCustomers.map((row) => row.id),
                brokers: pickedBrokers.map((row) => row.id),
              }
            : {},
      });

      let items: typeof results = [];
      try {
        items = JSON.parse(result.itemsJson || "[]");
      } catch {
        items = [];
      }
      setResults(items);

      const channelList = JSON.parse(result.channelsJson || "[]").join(", ");
      if (dryRun) {
        setNotice(`Dry run: ${result.recipients} recipient(s) matched. Nothing was sent.`);
      } else if (result.asyncMode) {
        setNotice(
          `Queued ${result.recipients} recipient(s) on ${channelList} for background delivery — open the ledger below to watch progress.`,
        );
      } else {
        const failures = result.partial + result.failed;
        setNotice(
          `Delivered to ${result.delivered} of ${result.recipients} recipient(s) on ${channelList}` +
            (failures ? ` — ${result.partial} partial, ${result.failed} failed. See the per-recipient detail below for why.` : "."),
        );
        if (!failures) {
          setTitle("");
          setBody("");
        }
      }
      setOpenId(result.broadcastId);
      history.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send the broadcast.");
    } finally {
      setSubmitting(false);
    }
  }

  const rows = history.data?.broadcasts ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--zcanopy-card-brown)]">Broadcasts</h1>
          <p className="mt-1 text-sm text-gray-500">
            Announce to a user category or to named individuals, choosing exactly which channels carry the message.
            Each recipient is queued and delivered independently, so one failed device or address never blocks the rest.
          </p>
        </div>
        <button
          onClick={() => history.reload()}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {canManage ? (
        <Panel title="New broadcast">
          <form onSubmit={handleSend} className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-medium text-gray-700">Audience</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {AUDIENCES.map((option) => (
                  <button
                    type="button"
                    key={option.id}
                    onClick={() => setAudience(option.id)}
                    className={`rounded-xl border p-3 text-left transition ${
                      audience === option.id
                        ? "border-[var(--zcanopy-primary)] bg-[var(--zcanopy-primary)]/5"
                        : "border-[var(--zcanopy-border)] hover:bg-gray-50"
                    }`}
                  >
                    <span className="flex items-center gap-2 text-sm font-medium text-gray-900">
                      <Users className="h-4 w-4 text-gray-400" />
                      {option.label}
                    </span>
                    <span className="mt-1 block text-xs text-gray-500">{option.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {audience === "individuals" ? (
              <div className="rounded-xl border border-[var(--zcanopy-border)] p-4">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <div className="flex rounded-lg border border-[var(--zcanopy-border)] p-0.5">
                    {(["customer", "broker"] as const).map((kind) => (
                      <button
                        type="button"
                        key={kind}
                        onClick={() => setPickerKind(kind)}
                        className={`rounded-md px-3 py-1 text-xs capitalize ${
                          pickerKind === kind ? "bg-gray-900 text-white" : "text-gray-600"
                        }`}
                      >
                        Add {kind}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs text-gray-500">
                    {individualCount} selected
                    {channels.includes("sms") ? ` · SMS cap ${SMS_INDIVIDUAL_CAP}` : ""}
                  </span>
                </div>
                <RecipientPicker
                  recipientType={pickerKind}
                  value=""
                  onChange={(_id, option) => {
                    if (!option) return;
                    if (option.type === "broker") {
                      setPickedBrokers((current) =>
                        current.some((row) => row.id === option.id) ? current : [...current, option],
                      );
                    } else {
                      setPickedCustomers((current) =>
                        current.some((row) => row.id === option.id) ? current : [...current, option],
                      );
                    }
                  }}
                  options={pickerKind === "broker" ? brokers : customers}
                  loading={loadingRecipients}
                />
                {(pickedCustomers.length > 0 || pickedBrokers.length > 0) && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {pickedCustomers.map((row) => (
                      <Chip
                        key={`customer-${row.id}`}
                        label={row.name || row.id}
                        onRemove={() => setPickedCustomers((c) => c.filter((item) => item.id !== row.id))}
                      />
                    ))}
                    {pickedBrokers.map((row) => (
                      <Chip
                        key={`broker-${row.id}`}
                        label={row.name || row.id}
                        onRemove={() => setPickedBrokers((c) => c.filter((item) => item.id !== row.id))}
                      />
                    ))}
                  </div>
                )}
              </div>
            ) : null}

            <div>
              <p className="mb-2 text-sm font-medium text-gray-700">Channels</p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {CHANNELS.map((channel) => {
                  const active = channels.includes(channel.id);
                  const blocked = channel.id === "sms" && !smsAllowed;
                  const Icon = channel.icon;
                  return (
                    <button
                      type="button"
                      key={channel.id}
                      onClick={() => toggleChannel(channel.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? blocked
                            ? "border-red-200 bg-red-50"
                            : "border-[var(--zcanopy-primary)] bg-[var(--zcanopy-primary)]/5"
                          : "border-[var(--zcanopy-border)] hover:bg-gray-50"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-sm font-medium text-gray-900">
                        <Icon className="h-4 w-4 text-gray-400" />
                        {channel.label}
                        <span
                          className={`ml-auto h-4 w-4 rounded border ${
                            active ? "border-[var(--zcanopy-primary)] bg-[var(--zcanopy-primary)]" : "border-gray-300"
                          }`}
                        />
                      </span>
                      <span className="mt-1 block text-xs text-gray-500">
                        {blocked ? `Individual list of up to ${SMS_INDIVIDUAL_CAP} only` : channel.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Title</span>
                <input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={120}
                  placeholder="Weekend viewing slots are open"
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
                />
                <span className="mt-1 block text-xs text-gray-400">{title.length}/120</span>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Type tag</span>
                <input
                  value={type}
                  onChange={(event) => setType(event.target.value)}
                  placeholder="announcement"
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
                />
                <span className="mt-1 block text-xs text-gray-400">
                  Lets the app group and icon the alert (booking, payment, announcement…)
                </span>
              </label>
            </div>

            <label className="block text-sm">
              <span className="mb-1 block font-medium text-gray-700">Message</span>
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                rows={4}
                maxLength={2000}
                placeholder="Write the announcement the recipients will see."
                className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
              />
              <span className="mt-1 block text-xs text-gray-400">{body.length}/2000</span>
            </label>

            <div className="grid gap-3 lg:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Image URL (optional)</span>
                <input
                  value={imageUrl}
                  onChange={(event) => setImageUrl(event.target.value)}
                  placeholder="https://…/promotion.jpg"
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
                />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Deep link (optional)</span>
                <input
                  value={deepLink}
                  onChange={(event) => setDeepLink(event.target.value)}
                  placeholder="zcanopy://properties?tag=new-listings"
                  className="w-full rounded-xl border border-[var(--zcanopy-border)] px-3 py-2 outline-none focus:border-[var(--zcanopy-primary)]"
                />
              </label>
            </div>

            {!dryRun && !background ? (
              <p className="text-xs text-gray-500">
                Delivered while you wait: each recipient is sent on every selected channel and the per-channel outcome
                is listed below the moment it finishes.
              </p>
            ) : null}
            {notice ? (
              <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</div>
            ) : null}
            {error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">{error}</div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-3">
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input type="checkbox" checked={dryRun} onChange={(event) => setDryRun(event.target.checked)} />
                Dry run (resolve recipients, send nothing)
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <input
                  type="checkbox"
                  checked={background}
                  onChange={(event) => setBackground(event.target.checked)}
                />
                Background for large audiences
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-md hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: COLORS.primary }}
              >
                <Megaphone className="h-4 w-4" />
                {submitting ? "Queueing..." : dryRun ? "Preview queue" : "Queue broadcast"}
              </button>
            </div>
          </form>
        </Panel>
      ) : null}

      {results.length > 0 ? (
        <Panel title="Delivery results">
          <div className="max-h-[26rem] space-y-1.5 overflow-y-auto">
            {results.map((item, index) => (
              <div
                key={`${item.recipientKey}-${index}`}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-xs"
              >
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    item.status === "sent"
                      ? "bg-green-50 text-green-700"
                      : item.status === "partial"
                        ? "bg-amber-50 text-amber-700"
                        : item.status === "would-send"
                          ? "bg-[#D1A054]/15 text-[#85621D]"
                          : "bg-red-50 text-red-700"
                  }`}
                >
                  {item.status}
                </span>
                <span className="font-medium text-gray-800">{item.name || item.recipientKey}</span>
                <span className="font-mono text-[11px] text-gray-400">{item.recipientKey}</span>
                {Object.entries(item.channels ?? {}).map(([channel, outcome]) => (
                  <span
                    key={channel}
                    title={outcome.detail || ""}
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      outcome.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"
                    }`}
                  >
                    {channel} {outcome.ok ? "ok" : "✕"}
                  </span>
                ))}
                {item.error ? (
                  <span className="ml-auto max-w-[22rem] truncate text-[11px] text-red-600" title={item.error}>
                    {item.error}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      {openId && detail.data?.broadcast ? (
        <Panel
          title={`Ledger — ${detail.data.broadcast.title}`}
          action={
            <div className="flex gap-2">
              <button
                onClick={() => detail.reload()}
                className="rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
              >
                Refresh
              </button>
              {detail.data.broadcast.status === "running" || detail.data.broadcast.status === "queued" ? (
                <button
                  onClick={async () => {
                    await adminApi.cancelBroadcast(admin!.token, detail.data!.broadcast.id);
                    detail.reload();
                    history.reload();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                >
                  <StopCircle className="h-4 w-4" />
                  Cancel
                </button>
              ) : null}
              {(detail.data.broadcast.failedCount ?? 0) > 0 ? (
                <button
                  onClick={async () => {
                    await adminApi.retryBroadcast(admin!.token, detail.data!.broadcast.id);
                    detail.reload();
                    history.reload();
                  }}
                  className="rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                >
                  Retry failures
                </button>
              ) : null}
              <button onClick={() => setOpenId(null)} className="text-gray-400 hover:text-gray-700">
                <X className="h-4 w-4" />
              </button>
            </div>
          }
        >
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            <Counter label="Recipients" value={detail.data.broadcast.recipientTotal} />
            <Counter label="Delivered" value={detail.data.broadcast.sentCount} tone="green" />
            <Counter label="Partial" value={countOf(detail.data.breakdownJson, "partial")} tone="amber" />
            <Counter label="Failed" value={detail.data.broadcast.failedCount} tone="red" />
          </div>

          {detail.loading ? (
            <LoadingState label="Loading recipients" />
          ) : (detail.data.recipients ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">No recipients queued yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="py-2 pr-4">Recipient</th>
                    <th className="py-2 pr-4">Contact</th>
                    <th className="py-2 pr-4">Channels</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">When</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(detail.data.recipients ?? []).map((recipient) => (
                    <tr key={recipient.id}>
                      <td className="py-2 pr-4">
                        <p className="font-medium text-gray-900">{recipient.name || recipient.recipientKey}</p>
                        <p className="font-mono text-[11px] text-gray-400">{recipient.recipientKey}</p>
                      </td>
                      <td className="py-2 pr-4 text-xs text-gray-500">
                        {recipient.email || "—"}
                        <br />
                        {recipient.phone || "—"}
                      </td>
                      <td className="py-2 pr-4">
                        <ChannelChips channelsJson={recipient.channelsJson} />
                      </td>
                      <td className="py-2 pr-4">
                        <StatusBadge status={recipient.status} error={recipient.lastError} attempts={recipient.attemptCount} />
                      </td>
                      <td className="py-2 text-xs text-gray-500">
                        {recipient.dispatchedAt ? new Date(recipient.dispatchedAt).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      ) : null}

      <Panel title="Recent broadcasts">
        {history.loading ? (
          <LoadingState label="Loading broadcasts" />
        ) : history.error ? (
          <ErrorState message={history.error} />
        ) : rows.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">Nothing sent yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="py-2 pr-4">Title</th>
                  <th className="py-2 pr-4">Audience</th>
                  <th className="py-2 pr-4">Channels</th>
                  <th className="py-2 pr-4">Progress</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">By</th>
                  <th className="py-2">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((row) => {
                  const done = row.sentCount + row.failedCount + row.skippedCount;
                  const pct = row.recipientTotal ? Math.round((done / row.recipientTotal) * 100) : 0;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => setOpenId(row.id)}
                      className="cursor-pointer hover:bg-[#D1A054]/5"
                    >
                      <td className="py-2 pr-4">
                        <p className="font-medium text-gray-900">{row.title}</p>
                        <p className="line-clamp-1 text-xs text-gray-500">{row.body}</p>
                      </td>
                      <td className="py-2 pr-4 text-gray-600">{row.audience}</td>
                      <td className="py-2 pr-4">
                        <ChannelChips channelsJson={row.channelsJson} pending />
                      </td>
                      <td className="py-2 pr-4">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${pct}%`, backgroundColor: COLORS.primary }}
                            />
                          </div>
                          <span className="text-xs tabular-nums text-gray-500">
                            {done}/{row.recipientTotal}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-gray-400">
                          {row.sentCount} sent · {row.failedCount} failed · {row.skippedCount} skipped
                        </p>
                      </td>
                      <td className="py-2 pr-4">
                        <StatusBadge status={row.dryRun ? `dry run · ${row.status}` : row.status} />
                      </td>
                      <td className="py-2 pr-4 text-xs text-gray-500">{row.createdByEmail || "—"}</td>
                      <td className="py-2 text-xs text-gray-500">{new Date(row.createdAt).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <button
        onClick={async () => {
          const result = await adminApi.runBroadcastPipeline(admin!.token);
          setNotice(`Dispatcher pass: ${result.summaryJson}`);
          history.reload();
          detail.reload();
        }}
        className="text-xs text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline"
      >
        Force a dispatcher pass now
      </button>
    </div>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--zcanopy-border)] bg-white px-2.5 py-1 text-xs text-gray-700">
      {label}
      <button type="button" onClick={onRemove} className="text-gray-400 hover:text-red-500">
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function ChannelChips({ channelsJson, pending = false }: { channelsJson: string; pending?: boolean }) {
  const list = useMemo<string[]>(() => {
    try {
      const parsed = JSON.parse(channelsJson || "[]");
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }, [channelsJson]);

  if (!list.length) return <span className="text-xs text-gray-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {list.map((channel) => (
        <span
          key={channel}
          className={`rounded-full px-2 py-0.5 text-[11px] ${
            pending ? "bg-gray-100 text-gray-600" : "bg-[#D1A054]/15 text-[#85621D]"
          }`}
        >
          {channel}
        </span>
      ))}
    </span>
  );
}

function StatusBadge({ status, error, attempts }: { status: string; error?: string; attempts?: number }) {
  const tone =
    status.includes("sent") || status.includes("completed")
      ? "bg-green-50 text-green-700"
      : status.includes("fail")
        ? "bg-red-50 text-red-700"
        : status.includes("partial")
          ? "bg-amber-50 text-amber-700"
          : "bg-gray-100 text-gray-600";
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className={`w-fit rounded-full px-2 py-0.5 text-[11px] ${tone}`}>
        {status}
        {attempts && attempts > 1 ? ` ×${attempts}` : ""}
      </span>
      {error ? <span className="max-w-[16rem] truncate text-[11px] text-gray-400" title={error}>{error}</span> : null}
    </span>
  );
}

function Counter({ label, value, tone }: { label: string; value: number; tone?: "green" | "amber" | "red" }) {
  const color =
    tone === "green" ? "text-green-700" : tone === "amber" ? "text-amber-700" : tone === "red" ? "text-red-600" : "text-gray-900";
  return (
    <div className="rounded-xl border border-[var(--zcanopy-border)] bg-white px-4 py-3">
      <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${color}`}>{value}</p>
    </div>
  );
}

function countOf(breakdownJson: string, key: string): number {
  try {
    const parsed = JSON.parse(breakdownJson || "{}");
    return Number(parsed?.[key] ?? 0);
  } catch {
    return 0;
  }
}

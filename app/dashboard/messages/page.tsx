 
"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useAdminData, Panel, LoadingState, ErrorState } from "@/components/ui";
import { adminApi, ApiError } from "@/lib/api";
import { can, COLORS } from "@/lib/theme";
import { RecipientPicker, type RecipientOption } from "@/components/RecipientPicker";
import { Search } from "lucide-react";

const RATING_FILTERS = ["all", "5", "4", "3", "2", "1"] as const;

export default function MessagesPage() {
  const { admin } = useAuth();
  const [liveTick, setLiveTick] = useState(0);
  const [brokers, setBrokers] = useState<RecipientOption[]>([]);
  const [customers, setCustomers] = useState<RecipientOption[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [ratingFilter, setRatingFilter] = useState<(typeof RATING_FILTERS)[number]>("all");
  const [commentSearch, setCommentSearch] = useState("");
  const [notifSearch, setNotifSearch] = useState("");
  const [notifType, setNotifType] = useState("all");
  const [notifChannel, setNotifChannel] = useState("all");
  const [supportSearch, setSupportSearch] = useState("");
  const [selectedSupportMessage, setSelectedSupportMessage] = useState<any | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setLiveTick((t) => t + 1), 180000);
    return () => clearInterval(interval);
  }, []);

  const system = useAdminData((token) => adminApi.systemMessages(token, 1, 15), [liveTick]);
  const comments = useAdminData((token) => adminApi.comments(token, 1, 15), [liveTick]);
  const notifications = useAdminData((token) => adminApi.notifications(token, { limit: 15 }), [liveTick]);
  // Inbound support emails recorded by the notification service. Previously this
  // panel showed property reviews instead, so support messages were never listed.
  const clientMessages = useAdminData((token) => adminApi.clientMessages(token, 1, 15), [liveTick]);

  const supportMessages = (
    (clientMessages.data as { messages?: any[] } | undefined)?.messages ?? []
  ).filter((m: any) => {
    const q = supportSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(m.customerEmail ?? "").toLowerCase().includes(q) ||
      String(m.subject ?? "").toLowerCase().includes(q) ||
      String(m.textContent ?? "").toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    setLoadingRecipients(true);
    Promise.all([
      adminApi.brokers(admin!.token, 1, 100).catch(() => ({ brokers: [] })),
      adminApi.comments(admin!.token, 1, 100).catch(() => ({ comments: [] })),
    ]).then(([brokersData, commentsData]) => {
      const brokerOptions: RecipientOption[] = (brokersData.brokers ?? []).map((b: any) => ({
        id: b.id,
        name: b.username,
        email: b.email,
        phone: b.phoneNumber,
        type: "broker" as const,
      }));
      const customerOptions: RecipientOption[] = (commentsData.comments ?? []).map((c: any) => ({
        id: c.id,
        name: c.customerName,
        phone: c.customerPhone,
        type: "customer" as const,
      }));
      setBrokers(brokerOptions);
      setCustomers(customerOptions);
      setLoadingRecipients(false);
    });
  }, [admin]);

  const canManage = can(admin?.role, "manage_messages");

  const filteredComments = (comments.data?.comments ?? []).filter((c: any) => {
    if (ratingFilter !== "all" && String(c.rating ?? "") !== ratingFilter) return false;
    const query = commentSearch.trim().toLowerCase();
    if (!query) return true;
    return (
      (c.customerName ?? "").toLowerCase().includes(query) ||
      (c.comment ?? "").toLowerCase().includes(query) ||
      (c.customerPhone ?? "").toLowerCase().includes(query)
    );
  });

  const notifTypes: string[] = Array.from(new Set((notifications.data?.notifications ?? []).map((n: any) => n.type).filter(Boolean)));
  const notifChannels: string[] = Array.from(new Set((notifications.data?.notifications ?? []).map((n: any) => n.channel).filter(Boolean)));

  const filteredNotifications = (notifications.data?.notifications ?? []).filter((n: any) => {
    if (notifType !== "all" && n.type !== notifType) return false;
    if (notifChannel !== "all" && n.channel !== notifChannel) return false;
    const query = notifSearch.trim().toLowerCase();
    if (!query) return true;
    return (
      (n.title ?? "").toLowerCase().includes(query) ||
      (n.content ?? "").toLowerCase().includes(query) ||
      (n.recipient ?? "").toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold text-[var(--zcanopy-card-brown)]">
          Messages
        </h2>
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400/30" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
        </span>
        <span className="text-xs text-[var(--zcanopy-muted)]">Live updates every 15s</span>
      </div>

      <Panel title="System Messages">
        {system.loading ? (
          <LoadingState label="Loading messages" />
        ) : system.error ? (
          <ErrorState message={system.error} />
        ) : (system.data?.messages?.length ?? 0) === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--zcanopy-muted)]">No system messages.</p>
        ) : (
          <ul className="space-y-2">
            {(system.data?.messages ?? []).map((m: any, i: number) => (
              <li key={i} className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-4 shadow-sm transition-colors hover:border-[var(--zcanopy-border-strong)] hover:shadow-[var(--zcanopy-shadow-sm)]">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-[var(--zcanopy-card-brown)]">{m.title}</p>
                  <span className="text-xs text-[var(--zcanopy-muted)]">
                    {m.createdAt ? new Date(m.createdAt).toLocaleString() : ""}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--zcanopy-muted)]">{m.message}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-[var(--zcanopy-muted-strong)] uppercase tracking-wide">Client Messages</h3>
        <div className="flex gap-2">
          {RATING_FILTERS.map((r) => (
            <button
              key={r}
              onClick={() => setRatingFilter(r)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize transition-all ${
                ratingFilter === r
                  ? "text-white shadow-md"
                  : "bg-[var(--zcanopy-surface)] text-[var(--zcanopy-card-brown)] hover:bg-[var(--zcanopy-surface-hover)] border border-[var(--zcanopy-border)]"
              }`}
              style={ratingFilter === r ? { backgroundColor: COLORS.primary } : {}}
            >
              {r === "all" ? "All" : `${r} ★`}
            </button>
          ))}
        </div>
      </div>

      <Panel title={`Support Messages (${supportMessages.length})`}>
        {clientMessages.loading ? (
          <LoadingState />
        ) : clientMessages.error ? (
          <ErrorState message={clientMessages.error} />
        ) : supportMessages.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--zcanopy-muted)]">No support messages.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-2 rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2">
              <Search className="h-4 w-4 text-[var(--zcanopy-muted)]" />
              <input
                value={supportSearch}
                onChange={(e) => setSupportSearch(e.target.value)}
                placeholder="Search by sender, subject or body..."
                className="w-full bg-transparent text-sm outline-none text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
              />
            </div>
            <div className="responsive-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-[var(--zcanopy-muted-strong)]">
                  <tr>
                    <th className="py-3 pr-4">From</th>
                    <th className="py-3 pr-4">Subject</th>
                    <th className="py-3 pr-4">Message</th>
                    <th className="py-3 pr-4">Inbox</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Received</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--zcanopy-border)]">
                  {supportMessages.map((m: any) => (
                    <tr
                      key={m.id}
                      className="cursor-pointer align-top transition-colors hover:bg-white/[0.02]"
                      onClick={() => setSelectedSupportMessage(m)}
                    >
                      <td className="py-3 pr-4 font-medium text-[var(--zcanopy-card-brown)]">{m.customerEmail || "—"}</td>
                      <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{m.subject || "—"}</td>
                      <td className="max-w-md py-3 pr-4 text-[var(--zcanopy-muted)]">
                        <p className="whitespace-pre-wrap break-words">
                          {m.textContent || m.htmlContent || "—"}
                        </p>
                      </td>
                       <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{m.recipientInbox || "—"}</td>
                       <td className="py-3 pr-4">
                         <span
                           className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                             m.status === "new"
                               ? "bg-[var(--zcanopy-accent-gold-subtle)] text-[var(--zcanopy-accent-gold)]"
                               : "badge-neutral"
                           }`}
                         >
                           {m.status || "new"}
                         </span>
                       </td>
                       <td className="py-3 text-[var(--zcanopy-muted)]">
                         {m.receivedAt ? new Date(m.receivedAt).toLocaleString() : "—"}
                       </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
              {selectedSupportMessage ? (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
                  <div className="w-full max-w-2xl rounded-2xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-6 shadow-[var(--zcanopy-shadow-md)]">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-semibold text-[var(--zcanopy-card-brown)]">Support Message</h3>
                      <button
                        type="button"
                        onClick={() => setSelectedSupportMessage(null)}
                        className="rounded-full bg-[var(--zcanopy-surface-hover)] px-3 py-1 text-xs font-semibold text-[var(--zcanopy-card-brown)] hover:bg-[var(--zcanopy-border)]"
                      >
                        Close
                      </button>
                    </div>
                    <div className="mt-4 space-y-3 text-sm text-[var(--zcanopy-muted)]">
                      <div>
                        <p className="text-xs uppercase tracking-wide text-[var(--zcanopy-muted-strong)]">From</p>
                        <p className="mt-1 font-medium text-[var(--zcanopy-card-brown)]">{selectedSupportMessage.customerEmail || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide text-[var(--zcanopy-muted-strong)]">Subject</p>
                        <p className="mt-1 font-medium text-[var(--zcanopy-card-brown)]">{selectedSupportMessage.subject || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide text-[var(--zcanopy-muted-strong)]">Text Content</p>
                        <p className="mt-1 whitespace-pre-wrap break-words text-[var(--zcanopy-card-brown)]">{selectedSupportMessage.textContent || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide text-[var(--zcanopy-muted-strong)]">HTML Content</p>
                        <p className="mt-1 whitespace-pre-wrap break-words text-[var(--zcanopy-card-brown)]">{selectedSupportMessage.htmlContent || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs uppercase tracking-wide text-[var(--zcanopy-muted-strong)]">Recipient Inbox</p>
                        <p className="mt-1 font-medium text-[var(--zcanopy-card-brown)]">{selectedSupportMessage.recipientInbox || "—"}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div>
                          <p className="text-xs uppercase tracking-wide text-[var(--zcanopy-muted-strong)]">Status</p>
                          <p className="mt-1 font-medium text-[var(--zcanopy-card-brown)]">{selectedSupportMessage.status || "—"}</p>
                        </div>
                        <div>
                          <p className="text-xs uppercase tracking-wide text-[var(--zcanopy-muted-strong)]">Received At</p>
                          <p className="mt-1 font-medium text-[var(--zcanopy-card-brown)]">
                            {selectedSupportMessage.receivedAt ? new Date(selectedSupportMessage.receivedAt).toLocaleString() : "—"}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </Panel>

      <Panel title={`Property Reviews (${filteredComments.length})`}>
        {comments.loading ? (
          <LoadingState />
        ) : filteredComments.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--zcanopy-muted)]">No property reviews.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2">
                <Search className="h-4 w-4 text-[var(--zcanopy-muted)]" />
                <input
                  value={commentSearch}
                  onChange={(e) => setCommentSearch(e.target.value)}
                  placeholder="Search comments..."
                  className="w-full bg-transparent text-sm outline-none text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
                />
              </div>
              <select
                value={ratingFilter}
                onChange={(e) => setRatingFilter(e.target.value as any)}
                className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-accent-gold)] text-[var(--zcanopy-card-brown)]"
              >
                <option value="all">All ratings</option>
                <option value="5">5 ★</option>
                <option value="4">4 ★</option>
                <option value="3">3 ★</option>
                <option value="2">2 ★</option>
                <option value="1">1 ★</option>
              </select>
            </div>
            <div className="responsive-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-[var(--zcanopy-muted-strong)]">
                  <tr>
                    <th className="py-3 pr-4">Customer</th>
                    <th className="py-3 pr-4">Phone</th>
                    <th className="py-3 pr-4">Comment</th>
                    <th className="py-3 pr-4">Rating</th>
                    <th className="py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--zcanopy-border)]">
                  {filteredComments.map((c: any) => (
                    <tr key={c.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-medium text-[var(--zcanopy-card-brown)]">{c.customerName || "—"}</td>
                      <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{c.customerPhone || "—"}</td>
                      <td className="py-3 pr-4 text-[var(--zcanopy-card-brown)]">{c.comment || "—"}</td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex items-center rounded-full bg-[var(--zcanopy-accent-gold-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--zcanopy-accent-gold)]">
                          {c.rating ?? 0} / 5
                        </span>
                      </td>
                      <td className="py-3 text-[var(--zcanopy-muted)]">
                        {c.createdAt ? new Date(c.createdAt).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>

      <Panel title="Sent Notifications">
        {notifications.loading ? (
          <LoadingState />
        ) : filteredNotifications.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--zcanopy-muted)]">No notifications yet.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2">
                <Search className="h-4 w-4 text-[var(--zcanopy-muted)]" />
                <input
                  value={notifSearch}
                  onChange={(e) => setNotifSearch(e.target.value)}
                  placeholder="Search notifications..."
                  className="w-full bg-transparent text-sm outline-none text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
                />
              </div>
              <select
                value={notifType}
                onChange={(e) => setNotifType(e.target.value)}
                className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-accent-gold)] text-[var(--zcanopy-card-brown)]"
              >
                <option value="all">All types</option>
                {notifTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <select
                value={notifChannel}
                onChange={(e) => setNotifChannel(e.target.value)}
                className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-accent-gold)] text-[var(--zcanopy-card-brown)]"
              >
                <option value="all">All channels</option>
                {notifChannels.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="responsive-table-wrap">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-[var(--zcanopy-muted-strong)]">
                  <tr>
                    <th className="py-3 pr-4">Title</th>
                    <th className="py-3 pr-4">Type</th>
                    <th className="py-3 pr-4">Channel</th>
                    <th className="py-3 pr-4">Recipient</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Sent At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--zcanopy-border)]">
                  {filteredNotifications.map((n: any) => (
                    <tr key={n.id} className="transition-colors hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-medium text-[var(--zcanopy-card-brown)] truncate max-w-[200px]">{n.title || n.type || "—"}</td>
                      <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{n.type || "—"}</td>
                      <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{n.channel || "—"}</td>
                      <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{n.recipient || "—"}</td>
                      <td className="py-3 pr-4">
                        <span className="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-medium badge-neutral">
                          {n.status || "—"}
                        </span>
                      </td>
                      <td className="py-3 text-[var(--zcanopy-muted)]">
                        {n.createdAt ? new Date(n.createdAt).toLocaleString() : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>

      {canManage ? <SendMessageComposer brokers={brokers} customers={customers} loadingRecipients={loadingRecipients} /> : null}
    </div>
  );
}

type RecipientSelection = "broker" | "customer" | "brokers" | "customers" | "both";

const AUDIENCE_LABELS: Record<"brokers" | "customers" | "both", string> = {
  brokers: "all brokers",
  customers: "all customers",
  both: "all brokers and all customers",
};

function isAudienceSelection(value: RecipientSelection): value is "brokers" | "customers" | "both" {
  return value === "brokers" || value === "customers" || value === "both";
}

function SendMessageComposer({ brokers, customers, loadingRecipients }: { brokers: RecipientOption[]; customers: RecipientOption[]; loadingRecipients: boolean }) {
  const { admin } = useAuth();
  const [recipientType, setRecipientType] = useState<RecipientSelection>("broker");
  const [selectedRecipient, setSelectedRecipient] = useState<RecipientOption | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [channel, setChannel] = useState<"email" | "sms">("email");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // SMS is metered and must only be sent to a single person at a time — so
  // when the channel is SMS the multi-recipient options disappear and the
  // admin is limited to one selected broker or customer.
  useEffect(() => {
    if (channel === "sms" && isAudienceSelection(recipientType)) {
      setRecipientType("broker");
      setSelectedRecipient(null);
    }
  }, [channel, recipientType]);

  const isBroadcast = isAudienceSelection(recipientType);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    setSubmitting(true);
    try {
      if (isBroadcast) {
        const audience = recipientType as "brokers" | "customers" | "both";
        const audienceLabel = AUDIENCE_LABELS[audience];
        const confirmed = window.confirm(
          channel === "sms"
            ? `Send this SMS to ${audienceLabel}? SMS delivery is metered by the carrier and cannot be undone.`
            : `Send this email to ${audienceLabel}?`,
        );
        if (!confirmed) {
          setSubmitting(false);
          return;
        }
        const result = await adminApi.sendMessageToAudience(admin!.token, {
          audience,
          channel,
          subject,
          body,
          messageType: "broadcast",
        });
        setDone(
          result?.message ||
            `Broadcast queued: ${result?.sent ?? 0} sent${result?.failed ? `, ${result.failed} failed` : ""}.`,
        );
        setSubject("");
        setBody("");
        return;
      }

      await adminApi.sendMessage(admin!.token, {
        adminId: admin!.id,
        adminUsername: admin!.username,
        recipientType,
        recipientEmail: channel === "email" ? selectedRecipient?.email : undefined,
        recipientPhone: channel === "sms" ? selectedRecipient?.phone : undefined,
        recipientName: selectedRecipient?.name || selectedRecipient?.id || "",
        messageType: "custom",
        subject,
        body,
        channel,
      });
      setDone("Message queued successfully.");
      setSubject("");
      setBody("");
      setSelectedRecipient(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send.");
    } finally {
      setSubmitting(false);
    }
  }

  const recipientOptions = recipientType === "broker" ? brokers : customers;
  const singleRecipientType: "broker" | "customer" = recipientType === "customer" ? "customer" : "broker";

  return (
    <Panel title="Send Message">
      <form onSubmit={handleSend} className="max-w-xl space-y-3">
        <div className="flex gap-3">
          <select
            value={recipientType}
            onChange={(e) => {
              setRecipientType(e.target.value as RecipientSelection);
              setSelectedRecipient(null);
            }}
            className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-accent-gold)] text-[var(--zcanopy-card-brown)]"
          >
            <option value="broker">Broker</option>
            <option value="customer">Customer</option>
            {channel === "email" && (
              <>
                <option value="brokers">All brokers</option>
                <option value="customers">All customers</option>
                <option value="both">Brokers &amp; customers (everyone)</option>
              </>
            )}
          </select>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as "email" | "sms")}
            className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-accent-gold)] text-[var(--zcanopy-card-brown)]"
          >
            <option value="email">Email</option>
            <option value="sms">SMS</option>
          </select>
        </div>

        {channel === "sms" && (
          <p className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-3 text-xs text-[var(--zcanopy-muted)]">
            SMS can only be sent to one selected broker or customer at a time. Use email to broadcast
            to many recipients.
          </p>
        )}

        {isBroadcast && channel === "email" ? (
          <div className="rounded-xl border border-[var(--zcanopy-warning-text)] bg-[var(--zcanopy-warning-bg)] p-3 text-xs text-[var(--zcanopy-warning-text)]">
            This queues the message for{" "}
            <strong>{AUDIENCE_LABELS[recipientType as "brokers" | "customers" | "both"]}</strong> via{" "}
            {channel === "email" ? "email" : "SMS (metered by the carrier)"}. There is no
            per-recipient preview — double-check the subject and body before sending.
          </div>
        ) : (
          <RecipientPicker
            recipientType={singleRecipientType}
            value={selectedRecipient?.id || ""}
            onChange={(id, option) => setSelectedRecipient(option)}
            options={recipientOptions}
            loading={loadingRecipients}
          />
        )}

        <input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject"
          className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-input-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-primary)] transition-colors text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
        />
        <textarea
          required
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
          placeholder="Message body"
          className="w-full rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-input-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-primary)] transition-colors text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)] resize-y min-h-[110px]"
        />
        {error ? <p className="text-sm text-[var(--zcanopy-error-text)]">{error}</p> : null}
        {done ? <p className="text-sm text-[var(--zcanopy-success-text)]">{done}</p> : null}
        <button
          type="submit"
          disabled={submitting || (!isBroadcast && !selectedRecipient)}
          className="rounded-xl px-4 py-2 text-sm font-semibold text-white shadow hover:opacity-90 disabled:opacity-60"
          style={{ backgroundColor: COLORS.primary }}
        >
          {submitting ? "Sending…" : isBroadcast ? "Send Broadcast" : "Send"}
        </button>
      </form>
    </Panel>
  );
}

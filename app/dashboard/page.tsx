 
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  useAdminData,
  Panel,
  StatCard,
  LoadingState,
  ErrorState,
} from "@/components/ui";
import { adminApi } from "@/lib/api";
import { COLORS } from "@/lib/theme";
import { Search, ChevronDown, ChevronUp } from "lucide-react";

const currency = (n: number) =>
  `UGX ${Number(n || 0).toLocaleString("en-UG")}`;

function AreaChart({ entries }: { entries: { month: string; income: number }[] }) {
  if (entries.length === 0) return <p className="py-6 text-center text-sm text-[var(--zcanopy-muted)]">No monthly income data yet.</p>;

  if (typeof window !== "undefined") {
  }

  const width = 600;
  const height = 220;
  const padding = { top: 20, right: 20, bottom: 30, left: 50 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;

  const maxIncome = Math.max(...entries.map((e) => e.income));
  const minIncome = Math.min(...entries.map((e) => e.income));

  const effectiveMax = Math.max(1000, Math.ceil(Math.max(...entries.map((e) => e.income), 1000) / 1000) * 1000);
  const yTickValues = Array.from({ length: 5 }, (_, i) => Math.round((i + 1) * (effectiveMax / 5)));

  const points = entries.map((e, i) => ({
    x: padding.left + (i / Math.max(1, entries.length - 1)) * innerW,
    y: padding.top + innerH - (Math.min(e.income, effectiveMax) / effectiveMax) * innerH,
    income: e.income,
    month: e.month,
  }));

  const pathD = points
    .map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`))
    .join(" ");

  const areaD = `${pathD} L ${points[points.length - 1].x} ${padding.top + innerH} L ${points[0].x} ${padding.top + innerH} Z`;

  return (
    <div className="relative w-full overflow-hidden">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto max-w-full" preserveAspectRatio="none">
        <defs>
          <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={COLORS.accentGold} stopOpacity="0.18" />
            <stop offset="100%" stopColor={COLORS.accentGold} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines */}
        {yTickValues.map((v) => (
          <line
            key={v}
            x1={padding.left}
            y1={padding.top + innerH - (v / effectiveMax) * innerH}
            x2={width - padding.right}
            y2={padding.top + innerH - (v / effectiveMax) * innerH}
            stroke="var(--zcanopy-border)"
            strokeDasharray="4 4"
          />
        ))}

        {/* Y-axis labels */}
        {yTickValues.map((v) => (
          <text
            key={v}
            x={padding.left - 8}
            y={padding.top + innerH - (v / effectiveMax) * innerH + 4}
            textAnchor="end"
            className="text-[10px] fill-[var(--zcanopy-muted-strong)]"
          >
            {(v / 1000).toFixed(0)}k
          </text>
        ))}

        {/* Area fill */}
        <path d={areaD} fill="url(#areaGrad)" />

        {/* Line */}
        <path
          d={pathD}
          fill="none"
          stroke={COLORS.accentGold}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Points */}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r="4" fill="var(--zcanopy-surface)" stroke={COLORS.accentGold} strokeWidth="2" />
            <text x={p.x} y={padding.top + innerH + 16} textAnchor="middle" className="text-[10px] fill-[var(--zcanopy-muted-strong)]">
              {entries[i].month}
            </text>
          </g>
        ))}
      </svg>

      <HoverTooltip points={points} width={width} height={height} />
    </div>
  );
}

function HoverTooltip({ points, width, height }: { points: { x: number; y: number; income: number; month: string }[]; width: number; height: number }) {
  const [active, setActive] = useState<{ x: number; y: number; income: number; month: string } | null>(null);

  return (
    <div
      className="absolute inset-0"
      onMouseLeave={() => setActive(null)}
    >
      {points.map((p, i) => (
        <div
          key={i}
          className="absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-pointer"
          style={{ left: `${(p.x / width) * 100}%`, top: `${(p.y / height) * 100}%` }}
          onMouseEnter={() => setActive(p)}
          onMouseMove={(e) => {
            const rect = e.currentTarget.parentElement?.getBoundingClientRect();
            if (!rect) return;
            setActive({
              ...p,
              x: e.clientX - rect.left,
              y: e.clientY - rect.top,
            });
          }}
        />
      ))}

      {active ? (
        <div
          className="absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-[var(--zcanopy-surface-elevated)] border border-[var(--zcanopy-border)] px-3 py-2 text-xs text-[var(--zcanopy-card-brown)] shadow-[var(--zcanopy-shadow-md)] pointer-events-none"
          style={{ left: active.x, top: active.y - 8 }}
        >
          <p className="font-semibold text-[var(--zcanopy-card-brown)]">{active.month}</p>
          <p className="text-[var(--zcanopy-accent-gold)]">{`UGX ${Number(active.income || 0).toLocaleString("en-UG")}`}</p>
          <div className="absolute left-1/2 top-full -translate-x-1/2 border-4 border-transparent border-t-[var(--zcanopy-surface-elevated)]" />
        </div>
      ) : null}
    </div>
  );
}

export default function OverviewPage() {
  const router = useRouter();
  const [liveTick, setLiveTick] = useState(0);
  const [notifSearch, setNotifSearch] = useState("");
  const [notifType, setNotifType] = useState("all");
  const [notifChannel, setNotifChannel] = useState("all");
  const [clientSearch, setClientSearch] = useState("");
  const [clientReadFilter, setClientReadFilter] = useState("all");

  const commission = useAdminData((token) =>
    adminApi.currentCommission(token),
  );
  const income = useAdminData((token) => adminApi.monthlyIncome(token), [liveTick]);
  const signups = useAdminData((token) => adminApi.recentSignups(token, 5), [liveTick]);
  const pending = useAdminData((token) =>
    adminApi.pendingVerifications(token, 1, 5),
    [liveTick],
  );
  const messages = useAdminData((token) => adminApi.systemMessages(token, 1, 5), [liveTick]);
  const notifications = useAdminData((token) => adminApi.notifications(token, { limit: 5 }), [liveTick]);
  const comments = useAdminData((token) => adminApi.comments(token, 1, 5), [liveTick]);
  const totalCustomers = useAdminData((token) => adminApi.customers(token, 1, 1), [liveTick]);
  const totalBrokers = useAdminData((token) => adminApi.brokers(token, 1, 1), [liveTick]);

  useEffect(() => {
    const interval = setInterval(() => setLiveTick((t) => t + 1), 180000);
    return () => clearInterval(interval);
  }, []);

  if (commission.loading) return <LoadingState label="Loading overview" />;
  if (commission.error) return <ErrorState message={commission.error} />;

  const c = commission.data ?? {
    platformCommission: 0,
    bookingCommission: 0,
    totalEarnings: 0,
  };
  const entries = income.data?.entries ?? [];

  if (typeof window !== "undefined") {
  }

  const pendingCount = (pending.data?.brokers?.length ?? 0) + (pending.data?.total ?? 0 > 0 ? 0 : 0);

  return (
    <div className="space-y-6">
      <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total Earnings" value={currency(c.totalEarnings)} hint="Platform + booking" />
        <StatCard label="Platform Commission" value={currency(c.platformCommission)} />
        <StatCard label="Booking Commission" value={currency(c.bookingCommission)} />
        <StatCard
          label="Pending Verifications"
          value={pendingCount}
          hint={`${pending.data?.total ?? 0} awaiting review`}
        />
        <StatCard label="Total Customers" value={totalCustomers.data?.total ?? 0} />
        <StatCard label="Total Brokers" value={totalBrokers.data?.total ?? 0} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Monthly Income</span>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400/30" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
              </span>
            </div>
          }
        >
          {income.loading ? (
            <LoadingState />
          ) : income.error ? (
            <ErrorState message={income.error} />
          ) : entries.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--zcanopy-muted)]">No income data yet.</p>
          ) : (
            <div>
              <AreaChart entries={entries} />
              <div className="mt-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-[var(--zcanopy-muted)]">Total this period</p>
                  <p className="text-lg font-bold text-[var(--zcanopy-card-brown)] tabular-nums">
                    {currency(entries.reduce((s, e) => s + e.income, 0))}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--zcanopy-muted)]">Peak month</p>
                  <p className="text-lg font-bold text-[var(--zcanopy-accent-gold)] tabular-nums">
                    {entries.reduce((a, b) => (a.income > b.income ? a : b)).month}
                  </p>
                </div>
              </div>
            </div>
          )}
        </Panel>

        <Panel
          title="Recent Broker Signups"
          action={
            <button
              onClick={() => router.push("/dashboard/brokers")}
              className="text-xs font-semibold hover:underline text-[var(--zcanopy-accent-gold)]"
            >
              View all
            </button>
          }
        >
          {signups.loading ? (
            <LoadingState />
          ) : (signups.data?.brokers?.length ?? 0) === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--zcanopy-muted)]">No recent signups.</p>
          ) : (
            <ul className="divide-y divide-[var(--zcanopy-border)]">
              {(signups.data?.brokers ?? []).map((b: any) => (
                <li key={b.id} className="flex items-center justify-between py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--zcanopy-accent-gold-subtle)] text-[var(--zcanopy-accent-gold)] font-semibold text-sm">
                      {b.username?.charAt(0)?.toUpperCase() ?? "B"}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-[var(--zcanopy-card-brown)]">{b.username || "—"}</p>
                      <p className="text-xs text-[var(--zcanopy-muted)]">{b.email || "—"}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-[var(--zcanopy-muted)]">{b.brokerCode || "—"}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>System Messages</span>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400/30" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
              </span>
            </div>
          }
          action={
            <button
              onClick={() => router.push("/dashboard/messages")}
              className="text-xs font-semibold hover:underline text-[var(--zcanopy-accent-gold)]"
            >
              View all
            </button>
          }
        >
          {messages.loading ? (
            <LoadingState />
          ) : (messages.data?.messages?.length ?? 0) === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--zcanopy-muted)]">No messages.</p>
          ) : (
            <ul className="space-y-2">
              {(messages.data?.messages ?? []).map((m: any, i: number) => (
                <li
                  key={i}
                  className="flex items-start gap-3 rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-4 transition-all hover:border-[var(--zcanopy-border-strong)] hover:shadow-[var(--zcanopy-shadow-sm)]"
                >
                  <span
                    className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: m.read ? COLORS.accentGold : COLORS.primary }}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-[var(--zcanopy-card-brown)] truncate">{m.title || "—"}</p>
                      <span className="text-[10px] text-[var(--zcanopy-muted)] shrink-0 ml-2">
                        {m.createdAt ? new Date(m.createdAt).toLocaleString() : ""}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--zcanopy-muted)] truncate">{m.message || "—"}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Sent Notifications</span>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400/30" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
              </span>
            </div>
          }
          action={
            <button
              onClick={() => router.push("/dashboard/messages")}
              className="text-xs font-semibold hover:underline text-[var(--zcanopy-accent-gold)]"
            >
              View all
            </button>
          }
        >
          {notifications.loading ? (
            <LoadingState />
          ) : (notifications.data?.notifications?.length ?? 0) === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--zcanopy-muted)]">No notifications yet.</p>
          ) : (
            <NotificationsTable
              items={(notifications.data?.notifications ?? []) as any[]}
              search={notifSearch}
              onSearchChange={setNotifSearch}
              typeFilter={notifType}
              onTypeChange={setNotifType}
              channelFilter={notifChannel}
              onChannelChange={setNotifChannel}
            />
          )}
        </Panel>
      </div>

      <Panel
        title={
          <div className="flex items-center gap-2">
            <span>Client Messages</span>
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400/30" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
            </span>
          </div>
        }
        action={
          <button
            onClick={() => router.push("/dashboard/messages")}
            className="text-xs font-semibold hover:underline text-[var(--zcanopy-accent-gold)]"
          >
            View all
          </button>
        }
      >
        {comments.loading ? (
          <LoadingState />
        ) : (comments.data?.comments?.length ?? 0) === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--zcanopy-muted)]">No client comments yet.</p>
        ) : (
          <ClientMessagesTable
            items={(comments.data?.comments ?? []) as any[]}
            search={clientSearch}
            onSearchChange={setClientSearch}
            readFilter={clientReadFilter}
            onReadFilterChange={setClientReadFilter}
          />
        )}
      </Panel>
    </div>
  );
}

function NotificationsTable({
  items,
  search,
  onSearchChange,
  typeFilter,
  onTypeChange,
  channelFilter,
  onChannelChange,
}: {
  items: any[];
  search: string;
  onSearchChange: (value: string) => void;
  typeFilter: string;
  onTypeChange: (value: string) => void;
  channelFilter: string;
  onChannelChange: (value: string) => void;
}) {
  const types: string[] = Array.from(new Set(items.map((n: any) => n.type).filter(Boolean)));
  const channels: string[] = Array.from(new Set(items.map((n: any) => n.channel).filter(Boolean)));

  const filtered = items.filter((n) => {
    if (typeFilter !== "all" && n.type !== typeFilter) return false;
    if (channelFilter !== "all" && n.channel !== channelFilter) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return (
      (n.title ?? "").toLowerCase().includes(query) ||
      (n.content ?? "").toLowerCase().includes(query) ||
      (n.recipient ?? "").toLowerCase().includes(query)
    );
  });

  const getStatusBadge = (status: string) => {
    const base = "inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-medium";
    const variants: Record<string, string> = {
      sent: "badge-success",
      delivered: "badge-info",
      failed: "badge-error",
      pending: "badge-warning",
      read: "badge-success",
      unread: "badge-neutral",
    };
    return `${base} ${variants[status?.toLowerCase()] || variants.pending}`;
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2">
          <Search className="h-4 w-4 text-[var(--zcanopy-muted)]" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notifications..."
            className="w-full bg-transparent text-sm outline-none text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => onTypeChange(e.target.value)}
          className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-accent-gold)] text-[var(--zcanopy-card-brown)]"
        >
          <option value="all">All types</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={channelFilter}
          onChange={(e) => onChannelChange(e.target.value)}
          className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-accent-gold)] text-[var(--zcanopy-card-brown)]"
        >
          <option value="all">All channels</option>
          {channels.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--zcanopy-muted)]">No matching notifications.</p>
      ) : (
        <div className="responsive-table-wrap">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-[var(--zcanopy-muted-strong)]">
              <tr>
                <th className="py-3 pr-4">Subject</th>
                <th className="py-3 pr-4">Type</th>
                <th className="py-3 pr-4">Channel</th>
                <th className="py-3 pr-4">Recipient</th>
                <th className="py-3 pr-4">Status</th>
                <th className="py-3">Sent At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--zcanopy-border)]">
              {filtered.map((n) => (
                <tr key={n.id} className="transition-colors hover:bg-white/[0.02]">
                  <td className="py-3 pr-4 font-medium text-[var(--zcanopy-card-brown)] truncate max-w-[200px]">{n.title ?? n.type}</td>
                  <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{n.type}</td>
                  <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{n.channel}</td>
                  <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">
                    {n.recipient || "—"}
                  </td>
                  <td className="py-3 pr-4">
                    <span className={getStatusBadge(n.status)}>
                      {n.status}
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
      )}
    </div>
  );
}

function ClientMessagesTable({
  items,
  search,
  onSearchChange,
  readFilter,
  onReadFilterChange,
}: {
  items: any[];
  search: string;
  onSearchChange: (value: string) => void;
  readFilter: string;
  onReadFilterChange: (value: string) => void;
}) {
  const filtered = items.filter((c) => {
    if (readFilter !== "all" && String(c.rating ?? "") !== readFilter) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return (
      (c.customerName ?? "").toLowerCase().includes(query) ||
      (c.comment ?? "").toLowerCase().includes(query) ||
      (c.customerPhone ?? "").toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2">
          <Search className="h-4 w-4 text-[var(--zcanopy-muted)]" />
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search comments..."
            className="w-full bg-transparent text-sm outline-none text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
          />
        </div>
        <select
          value={readFilter}
          onChange={(e) => onReadFilterChange(e.target.value)}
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

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--zcanopy-muted)]">No matching comments.</p>
      ) : (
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
              {filtered.map((c) => (
                <tr key={c.id} className="transition-colors hover:bg-white/[0.02]">
                  <td className="py-3 pr-4 font-medium text-[var(--zcanopy-card-brown)]">{c.customerName || "—"}</td>
                  <td className="py-3 pr-4 text-[var(--zcanopy-muted)]">{c.customerPhone || "—"}</td>
                  <td className="py-3 pr-4 text-[var(--zcanopy-card-brown)] max-w-[300px] truncate">{c.comment || "—"}</td>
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
      )}
    </div>
  );
}

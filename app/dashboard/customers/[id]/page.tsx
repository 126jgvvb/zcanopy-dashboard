"use client";

import { useState } from "react";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import {
  useAdminData,
  Panel,
  LoadingState,
  ErrorState,
} from "@/components/ui";
import { adminApi, formatDate } from "@/lib/api";
import { COLORS, can } from "@/lib/theme";
import {
  ArrowLeft,
  Download,
  Eye,
  CreditCard,
  FileText,
  Calendar,
  Heart,
  FileType,
  Activity as ActivityIcon,
  Smartphone,
  Sparkles,
  ChevronRight,
  Bell,
  Search as SearchIcon,
  Home as HomeIcon,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export default function CustomerDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { admin } = useAuth();
  const customerId = params.id as string;
  const [activeTab, setActiveTab] = useState<
    "overview" | "transactions" | "invoices" | "bookings" | "favorites" | "activity"
  >("overview");
  const [activity, setActivity] = useState<ActivityGraph | null>(null);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [openDevice, setOpenDevice] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);

  const customer = useAdminData((token) => adminApi.customerDetails(token, customerId));
  const transactions = useAdminData((token) => adminApi.customerTransactions(token, customerId, 1, 50));
  const invoices = useAdminData((token) => adminApi.customerInvoices(token, customerId, 1, 50));
  const bookings = useAdminData((token) => adminApi.customerBookings(token, customerId, 1, 50));
  const favorites = useAdminData((token) => adminApi.customerFavorites(token, customerId, 1, 50));

  // The activity graph joins four tables across two services, so it is fetched
  // when the tab is first opened instead of on every page load.
  const loadActivity = async () => {
    if (activity || activityLoading) return;
    setActivityLoading(true);
    setActivityError(null);
    try {
      const data = await adminApi.customerActivity(admin!.token, customerId, { perSection: 200 });
      setActivity(data as ActivityGraph);
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : "Failed to load activity");
    } finally {
      setActivityLoading(false);
    }
  };

  const canManage = can(admin?.role, "manage_customers");

  const handleExport = async () => {
    setExporting(true);
    try {
      const result = await adminApi.exportCustomers(admin!.token);
      const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8;" });
      const link = document.createElement("a");
      const url = URL.createObjectURL(blob);
      link.setAttribute("href", url);
      link.setAttribute("download", `customer-${customerId}-report-${new Date().toISOString().split("T")[0]}.csv`);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error("Export failed:", err);
    } finally {
      setExporting(false);
    }
  };

  const handleGeneratePDF = async () => {
    if (!c) return;
    setPdfGenerating(true);
    try {
      const doc = new jsPDF();
      const primaryColor: [number, number, number] = [169, 113, 14];
      const accentGold: [number, number, number] = [209, 160, 84];

      // Helper to add a section title
      const addSectionTitle = (title: string, y: number) => {
        doc.setFontSize(14);
        doc.setTextColor(...primaryColor);
        doc.setFont("helvetica", "bold");
        doc.text(title, 14, y);
        return y + 8;
      };

      // Helper to add key-value pairs
      const addKeyValue = (key: string, value: string, y: number) => {
        doc.setFontSize(10);
        doc.setTextColor(80, 80, 80);
        doc.setFont("helvetica", "bold");
        doc.text(`${key}:`, 14, y);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(40, 40, 40);
        doc.text(value, 60, y);
        return y + 6;
      };

      // Title
      doc.setFontSize(22);
      doc.setTextColor(...primaryColor);
      doc.setFont("helvetica", "bold");
      doc.text("ZCanopy Admin Dashboard", 14, 22);
      doc.setFontSize(16);
      doc.text("Customer Detail Report", 14, 30);

      // Line separator
      doc.setDrawColor(...accentGold);
      doc.setLineWidth(0.5);
      doc.line(14, 34, 196, 34);

      let y = 42;

      // Customer Info
      y = addSectionTitle("Customer Information", y);
      y = addKeyValue("Customer ID", c.id, y);
      y = addKeyValue("Name", `${c.firstName} ${c.lastName}`, y);
      y = addKeyValue("Email", c.email, y);
      y = addKeyValue("Phone", c.phoneNumber || "—", y);
      y = addKeyValue("Auth Provider", c.authProvider.charAt(0).toUpperCase() + c.authProvider.slice(1), y);
      y = addKeyValue("Status", c.isActive ? "Active" : "Inactive", y);
      y = addKeyValue("Joined", c.createdAt ? new Date(c.createdAt).toLocaleDateString() : "—", y);

      y += 6;

      // Overview Stats
      y = addSectionTitle("Overview Statistics", y);
      const stats = [
        ["Total Transactions", transactions.data?.total ?? 0],
        ["Total Invoices", invoices.data?.total ?? 0],
        ["Total Bookings", bookings.data?.total ?? 0],
        ["Favorites", favorites.data?.total ?? 0],
      ];
autoTable(doc, {
          startY: y,
          head: [["Metric", "Count"]],
          body: stats,
          theme: "striped",
          headStyles: { fillColor: primaryColor, textColor: 255 },
          margin: { left: 14, right: 14 },
        });
      y = (doc as any).lastAutoTable.finalY + 8;

      // Transactions
      const txRows = (transactions.data?.transactions ?? []).map((t: { date: string; type: string; propertyTitle: string; brokerName: string; amount: number; status: string; referenceNumber: string; transactionCode: string }) => [
        new Date(t.date).toLocaleDateString(),
        t.type.charAt(0).toUpperCase() + t.type.slice(1),
        t.propertyTitle,
        t.brokerName,
        `UGX ${t.amount.toLocaleString()}`,
        t.status.charAt(0).toUpperCase() + t.status.slice(1),
        t.referenceNumber,
        t.transactionCode,
      ]);
      if (txRows.length > 0) {
        y = addSectionTitle("Transactions", y);
        autoTable(doc, {
          startY: y,
          head: [["Date", "Type", "Property", "Broker", "Amount", "Status", "Reference", "Txn Code"]],
          body: txRows,
          theme: "striped",
          headStyles: { fillColor: primaryColor, textColor: 255, fontSize: 8 },
          margin: { left: 14, right: 14 },
          styles: { fontSize: 8 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Invoices
      const invRows = (invoices.data?.invoices ?? []).map((i: { invoiceNumber: string; issueDate: string; dueDate: string; amount: number; currency: string; status: string; description: string }) => [
        i.invoiceNumber,
        new Date(i.issueDate).toLocaleDateString(),
        new Date(i.dueDate).toLocaleDateString(),
        `${i.currency} ${i.amount.toLocaleString()}`,
        i.status.charAt(0).toUpperCase() + i.status.slice(1),
        i.description,
      ]);
      if (invRows.length > 0) {
        y = addSectionTitle("Invoices", y);
        autoTable(doc, {
          startY: y,
          head: [["Invoice #", "Issue Date", "Due Date", "Amount", "Status", "Description"]],
          body: invRows,
          theme: "striped",
          headStyles: { fillColor: primaryColor, textColor: 255, fontSize: 8 },
          margin: { left: 14, right: 14 },
          styles: { fontSize: 8 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Bookings
      const bkRows = (bookings.data?.bookings ?? []).map((b: { bookingDate: string; propertyTitle: string; brokerName: string; brokerCode: string; amount: number; status: string; transactionCode: string }) => [
        new Date(b.bookingDate).toLocaleDateString(),
        b.propertyTitle,
        `${b.brokerName} (${b.brokerCode})`,
        `UGX ${b.amount.toLocaleString()}`,
        b.status.charAt(0).toUpperCase() + b.status.slice(1),
        b.transactionCode,
      ]);
      if (bkRows.length > 0) {
        y = addSectionTitle("Bookings", y);
        autoTable(doc, {
          startY: y,
          head: [["Booking Date", "Property", "Broker", "Amount", "Status", "Txn Code"]],
          body: bkRows,
          theme: "striped",
          headStyles: { fillColor: primaryColor, textColor: 255, fontSize: 8 },
          margin: { left: 14, right: 14 },
          styles: { fontSize: 8 },
        });
        y = (doc as any).lastAutoTable.finalY + 8;
      }

      // Favorites
      const favRows = (favorites.data?.favorites ?? []).map((f: { propertyTitle: string; propertyType: string; location: string; price: number; addedAt: string }) => [
        f.propertyTitle,
        f.propertyType.charAt(0).toUpperCase() + f.propertyType.slice(1),
        f.location,
        `UGX ${f.price.toLocaleString()}`,
        new Date(f.addedAt).toLocaleDateString(),
      ]);
      if (favRows.length > 0) {
        y = addSectionTitle("Favorites", y);
        autoTable(doc, {
          startY: y,
          head: [["Property", "Type", "Location", "Price", "Added"]],
          body: favRows,
          theme: "striped",
          headStyles: { fillColor: primaryColor, textColor: 255, fontSize: 8 },
          margin: { left: 14, right: 14 },
          styles: { fontSize: 8 },
        });
      }

      // Footer
      const pageCount = doc.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(150, 150, 150);
        doc.text(
          `Generated on ${new Date().toLocaleString()} | ZCanopy Admin Dashboard | Page ${i} of ${pageCount}`,
          14,
          285
        );
      }

      doc.save(`customer-${c.id}-report-${new Date().toISOString().split("T")[0]}.pdf`);
    } catch (err) {
      console.error("PDF generation failed:", err);
    } finally {
      setPdfGenerating(false);
    }
  };

  const c = customer.data?.customer;

  if (customer.loading) {
    return <LoadingState label="Loading customer details" />;
  }

  if (customer.error || !c) {
    return <ErrorState message={customer.error || "Customer not found"} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => router.back()}
          className="hover-gold flex items-center gap-2 rounded-lg bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        <div className="flex gap-2">
          {canManage && (
            <>
              <button
                onClick={handleExport}
                disabled={exporting}
                className="hover-gold flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-md disabled:opacity-60"
                style={{ backgroundColor: COLORS.primary }}
              >
                <Download className="h-4 w-4" />
                {exporting ? "Exporting..." : "Download CSV"}
              </button>
              <button
                onClick={handleGeneratePDF}
                disabled={pdfGenerating}
                className="hover-gold flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white shadow-md disabled:opacity-60"
                style={{ backgroundColor: COLORS.accentGold }}
              >
                <FileType className="h-4 w-4" />
                {pdfGenerating ? "Generating..." : "Download PDF"}
              </button>
            </>
          )}
        </div>
      </div>

      <Panel title={`${c.firstName} ${c.lastName}`} action={
        <div className="flex items-center gap-3">
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
            c.isActive
              ? "bg-green-100 text-green-700"
              : "bg-red-100 text-red-700"
          }`}>
            {c.isActive ? "Active" : "Inactive"}
          </span>
          <span className="text-sm text-gray-500">Joined {formatDate(c.createdAt)}</span>
        </div>
      }>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--zcanopy-muted)]">Email</p>
            <p className="mt-1 text-lg font-semibold text-[var(--zcanopy-card-brown)]">{c.email}</p>
          </div>
          <div className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--zcanopy-muted)]">Phone</p>
            <p className="mt-1 text-lg font-semibold text-[var(--zcanopy-card-brown)]">{c.phoneNumber || "—"}</p>
          </div>
          <div className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--zcanopy-muted)]">Auth Provider</p>
            <p className="mt-1 text-lg font-semibold text-[var(--zcanopy-card-brown)] capitalize">{c.authProvider}</p>
          </div>
        </div>
      </Panel>

      <div className="border-b border-[var(--zcanopy-border)]">
        <nav className="flex gap-1 -mb-px" aria-label="Tabs">
          {([
            { id: "overview", label: "Overview", icon: Eye },
            { id: "transactions", label: "Transactions", icon: CreditCard },
            { id: "invoices", label: "Invoices", icon: FileText },
            { id: "bookings", label: "Bookings", icon: Calendar },
            { id: "favorites", label: "Favorites", icon: Heart },
            { id: "activity", label: "Activity & Devices", icon: ActivityIcon },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === "activity") void loadActivity();
              }}
              className={`flex items-center gap-1.5 rounded-t-xl px-4 py-2.5 text-sm font-medium transition-all border-b-2 ${
                activeTab === tab.id
                  ? "border-[var(--zcanopy-accent-gold)] text-[var(--zcanopy-card-brown)]"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {activeTab === "overview" && (
        <Panel title="Overview">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Transactions"
              value={transactions.data?.total ?? 0}
              icon={<CreditCard className="h-5 w-5" />}
            />
            <StatCard
              label="Total Invoices"
              value={invoices.data?.total ?? 0}
              icon={<FileText className="h-5 w-5" />}
            />
            <StatCard
              label="Total Bookings"
              value={bookings.data?.total ?? 0}
              icon={<Calendar className="h-5 w-5" />}
            />
            <StatCard
              label="Favorites"
              value={favorites.data?.total ?? 0}
              icon={<Heart className="h-5 w-5" />}
            />
          </div>
        </Panel>
      )}

      {activeTab === "transactions" && (
        <Panel title="Transactions">
          {transactions.loading ? (
            <LoadingState label="Loading transactions" />
          ) : transactions.error ? (
            <ErrorState message={transactions.error} />
          ) : (
            <TransactionTable rows={transactions.data?.transactions ?? []} />
          )}
        </Panel>
      )}

      {activeTab === "invoices" && (
        <Panel title="Invoices">
          {invoices.loading ? (
            <LoadingState label="Loading invoices" />
          ) : invoices.error ? (
            <ErrorState message={invoices.error} />
          ) : (
            <InvoiceTable rows={invoices.data?.invoices ?? []} />
          )}
        </Panel>
      )}

      {activeTab === "bookings" && (
        <Panel title="Bookings">
          {bookings.loading ? (
            <LoadingState label="Loading bookings" />
          ) : bookings.error ? (
            <ErrorState message={bookings.error} />
          ) : (
            <BookingTable rows={bookings.data?.bookings ?? []} />
          )}
        </Panel>
      )}

      {activeTab === "activity" && (
        <ActivityPanel
          data={activity}
          loading={activityLoading}
          error={activityError}
          customerId={customerId}
          customerName={`${c.firstName ?? ""} ${c.lastName ?? ""}`.trim()}
          openDevice={openDevice}
          onToggleDevice={(deviceId) => setOpenDevice((current) => (current === deviceId ? null : deviceId))}
          onReload={() => {
            setActivity(null);
            void loadActivity();
          }}
        />
      )}

      {activeTab === "favorites" && (
        <Panel title="Favorites">
          {favorites.loading ? (
            <LoadingState label="Loading favorites" />
          ) : favorites.error ? (
            <ErrorState message={favorites.error} />
          ) : (
            <FavoriteTable rows={favorites.data?.favorites ?? []} />
          )}
        </Panel>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-5 shadow-[var(--zcanopy-shadow-sm)]">
      <span aria-hidden className="absolute inset-y-0 left-0 w-0.5 bg-[var(--zcanopy-accent-gold)]" />
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--zcanopy-muted)]">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-[var(--zcanopy-card-brown)]">{value}</p>
        </div>
        <div className="text-[var(--zcanopy-accent-gold)]">{icon}</div>
      </div>
    </div>
  );
}

function TransactionTable({
  rows,
}: {
  rows: Array<{
    id: string;
    type: string;
    date: string;
    propertyTitle: string;
    propertyId: string;
    brokerName: string;
    amount: number;
    status: string;
    referenceNumber: string;
    transactionCode: string;
  }>;
}) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">No transactions found.</p>;
  }
  return (
    <div className="responsive-table-wrap">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-gray-400">
          <tr>
            <th className="py-3 pr-4">Date</th>
            <th className="py-2 pr-4">Type</th>
            <th className="py-2 pr-4">Property</th>
            <th className="py-2 pr-4">Broker</th>
            <th className="py-2 pr-4">Amount</th>
            <th className="py-2 pr-4">Status</th>
            <th className="py-2 pr-4">Reference</th>
            <th className="py-2">Transaction Code</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((t) => (
            <tr key={t.id} className="hover:bg-[#D1A054]/5">
              <td className="py-3 pr-4 text-gray-500">{new Date(t.date).toLocaleDateString()}</td>
              <td className="py-2 pr-4 capitalize">{t.type}</td>
              <td className="py-2 pr-4 font-medium">{t.propertyTitle}</td>
              <td className="py-2 pr-4 text-gray-500">{t.brokerName}</td>
              <td className="py-2 pr-4 font-semibold text-[var(--zcanopy-card-brown)]">UGX {t.amount.toLocaleString()}</td>
              <td className="py-2 pr-4">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    t.status === "completed"
                      ? "bg-green-100 text-green-700"
                      : t.status === "pending"
                      ? "bg-amber-100 text-amber-700"
                      : t.status === "failed"
                      ? "bg-red-100 text-red-700"
                      : "bg-gray-100 text-gray-700"
                  }`}
                >
                  {t.status}
                </span>
              </td>
              <td className="py-2 pr-4 font-mono text-sm">{t.referenceNumber}</td>
              <td className="py-2 font-mono text-sm">{t.transactionCode}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InvoiceTable({
  rows,
}: {
  rows: Array<{
    id: string;
    invoiceNumber: string;
    issueDate: string;
    dueDate: string;
    amount: number;
    currency: string;
    status: string;
    description: string;
  }>;
}) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">No invoices found.</p>;
  }
  return (
    <div className="responsive-table-wrap">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-gray-400">
          <tr>
            <th className="py-3 pr-4">Invoice #</th>
            <th className="py-2 pr-4">Issue Date</th>
            <th className="py-2 pr-4">Due Date</th>
            <th className="py-2 pr-4">Amount</th>
            <th className="py-2 pr-4">Status</th>
            <th className="py-2">Description</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((i) => (
            <tr key={i.id} className="hover:bg-[#D1A054]/5">
              <td className="py-3 pr-4 font-mono">{i.invoiceNumber}</td>
              <td className="py-2 pr-4 text-gray-500">{new Date(i.issueDate).toLocaleDateString()}</td>
              <td className="py-2 pr-4 text-gray-500">{new Date(i.dueDate).toLocaleDateString()}</td>
              <td className="py-2 pr-4 font-semibold text-[var(--zcanopy-card-brown)]">{i.currency} {i.amount.toLocaleString()}</td>
              <td className="py-2 pr-4">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    i.status === "paid"
                      ? "bg-green-100 text-green-700"
                      : i.status === "pending"
                      ? "bg-amber-100 text-amber-700"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {i.status}
                </span>
              </td>
              <td className="py-2 text-gray-500">{i.description}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BookingTable({
  rows,
}: {
  rows: Array<{
    id: string;
    propertyId: string;
    propertyTitle: string;
    brokerName: string;
    brokerCode: string;
    bookingDate: string;
    status: string;
    amount: number;
    transactionCode: string;
  }>;
}) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">No bookings found.</p>;
  }
  return (
    <div className="responsive-table-wrap">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-gray-400">
          <tr>
            <th className="py-3 pr-4">Booking Date</th>
            <th className="py-2 pr-4">Property</th>
            <th className="py-2 pr-4">Broker</th>
            <th className="py-2 pr-4">Amount</th>
            <th className="py-2 pr-4">Status</th>
            <th className="py-2">Transaction Code</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((b) => (
            <tr key={b.id} className="hover:bg-[#D1A054]/5">
              <td className="py-3 pr-4 text-gray-500">{new Date(b.bookingDate).toLocaleDateString()}</td>
              <td className="py-2 pr-4 font-medium">{b.propertyTitle}</td>
              <td className="py-2 pr-4 text-gray-500">{b.brokerName} ({b.brokerCode})</td>
              <td className="py-2 pr-4 font-semibold text-[var(--zcanopy-card-brown)]">UGX {b.amount.toLocaleString()}</td>
              <td className="py-2 pr-4">
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    b.status === "confirmed" || b.status === "completed"
                      ? "bg-green-100 text-green-700"
                      : b.status === "pending"
                      ? "bg-amber-100 text-amber-700"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {b.status}
                </span>
              </td>
              <td className="py-2 font-mono text-sm">{b.transactionCode}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function FavoriteTable({
  rows,
}: {
  rows: Array<{
    id: string;
    propertyId: string;
    propertyTitle: string;
    propertyType: string;
    location: string;
    price: number;
    imageUrl: string;
    addedAt: string;
  }>;
}) {
  if (rows.length === 0) {
    return <p className="py-8 text-center text-sm text-gray-400">No favorites found.</p>;
  }
  return (
    <div className="responsive-table-wrap">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-gray-400">
          <tr>
            <th className="py-3 pr-4">Property</th>
            <th className="py-2 pr-4">Type</th>
            <th className="py-2 pr-4">Location</th>
            <th className="py-2 pr-4">Price</th>
            <th className="py-2 pr-4">Added</th>
            <th className="py-2">Image</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {rows.map((f) => (
            <tr key={f.id} className="hover:bg-[#D1A054]/5">
              <td className="py-3 pr-4 font-medium">{f.propertyTitle}</td>
              <td className="py-2 pr-4 capitalize">{f.propertyType}</td>
              <td className="py-2 pr-4 text-gray-500">{f.location}</td>
              <td className="py-2 pr-4 font-semibold text-[var(--zcanopy-card-brown)]">UGX {f.price.toLocaleString()}</td>
              <td className="py-2 pr-4 text-gray-500">{new Date(f.addedAt).toLocaleDateString()}</td>
              <td className="py-2">
                <Image
                  src={f.imageUrl}
                  alt={f.propertyTitle}
                  width={64}
                  height={48}
                  sizes="64px"
                  className="h-12 w-16 object-cover rounded-lg"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type ActivityGraph = {
  customerId: string;
  totalsJson: string;
  devices: Array<{
    deviceId: string;
    firstSeenAt: string;
    lastSeenAt: string;
    linkedAt: string;
    templateKey: string;
    sessionCount: number;
    searchCount: number;
    viewCount: number;
    eventCount: number;
    convertedSessions: number;
    stagesJson: string;
    hasPush: boolean;
    activePushTokens: number;
    pushPlatformsJson: string;
  }>;
  sessions: Array<{
    id: string;
    deviceId: string;
    stageReached: string;
    searchCount: number;
    clickCount: number;
    viewCount: number;
    contactCount: number;
    converted: boolean;
    bookingPropertyId: string;
    intentJson: string;
    area: string;
    city: string;
    startedAt: string;
    lastSeenAt: string;
  }>;
  searches: Array<{
    id: string;
    deviceId: string;
    sessionId: string;
    query: string;
    location: string;
    propertyType: string;
    listingKind: string;
    subCounty: string;
    district: string;
    minPrice: number;
    maxPrice: number;
    resultCount: number;
    bestScore: number;
    weakRatio: number;
    gapSeverity: string;
    createdAt: string;
  }>;
  views: Array<{
    id: string;
    deviceId: string;
    propertyId: string;
    title: string;
    propertyType: string;
    location: string;
    price: number;
    source: string;
    createdAt: string;
  }>;
  events: Array<{
    id: string;
    sessionId: string;
    deviceId: string;
    stage: string;
    propertyId: string;
    score: number;
    rank: number;
    metadataJson: string;
    createdAt: string;
  }>;
  pushDevices: Array<{
    deviceId: string;
    platform: string;
    tokenPrefix: string;
    isActive: boolean;
    lastUsedAt: string;
  }>;
  unlinkedDeviceIds: string[];
};

const STAGE_LABELS: Record<string, string> = {
  session_start: "Opened",
  search: "Searched",
  result_click: "Clicked",
  details_view: "Viewed",
  favorite: "Saved",
  contact: "Contacted",
  booking_started: "Checkout",
  booking_completed: "Booked",
};

function parseJsonArray<T>(raw: string | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function parseJsonObject<T>(raw: string | undefined): T {
  if (!raw) return {} as T;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as T) : ({} as T);
  } catch {
    return {} as T;
  }
}

function whenMissing(value: string | undefined): string {
  return value ? new Date(value).toLocaleString() : "—";
}

function priceBand(min: number, max: number): string {
  const fmt = (value: number) => `${Math.round(value / 1000)}k`;
  if (min && max) return `${fmt(min)}–${fmt(max)}`;
  if (max) return `≤ ${fmt(max)}`;
  if (min) return `≥ ${fmt(min)}`;
  return "any price";
}

function ActivityPanel({
  data,
  loading,
  error,
  customerId,
  customerName,
  openDevice,
  onToggleDevice,
  onReload,
}: {
  data: ActivityGraph | null;
  loading: boolean;
  error: string | null;
  customerId: string;
  customerName: string;
  openDevice: string | null;
  onToggleDevice: (deviceId: string) => void;
  onReload: () => void;
}) {
  const router = useRouter();
  if (loading) return <LoadingState label="Loading activity graph" />;
  if (error) return <ErrorState message={error} />;
  if (!data) {
    return (
      <Panel title="Activity & Devices">
        <p className="text-sm text-gray-500">No data loaded yet.</p>
      </Panel>
    );
  }

  const totals = parseJsonObject<Record<string, number>>(data.totalsJson);
  const devices = data.devices ?? [];
  const timeline = (data.events ?? [])
    .filter((event) => !openDevice || event.deviceId === openDevice)
    .slice(0, 60);

  return (
    <>
      <Panel
        title="Activity link tree"
        action={
          <div className="flex gap-2">
            <button
              onClick={onReload}
              className="rounded-lg border border-[var(--zcanopy-border)] px-3 py-2 text-sm text-gray-600 hover:bg-gray-50"
            >
              Refresh
            </button>
            <button
              onClick={() =>
                router.push(`/dashboard/recommendation-lab?customerId=${encodeURIComponent(customerId)}&personalize=1`)
              }
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-white hover:opacity-90"
              style={{ backgroundColor: COLORS.primary }}
            >
              <Sparkles className="h-4 w-4" />
              Simulate for customer
            </button>
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap gap-2 text-xs">
          {Object.entries({
            Devices: totals.devices ?? devices.length,
            Sessions: totals.sessions ?? 0,
            Searches: totals.searches ?? 0,
            Views: totals.views ?? 0,
            Events: totals.events ?? 0,
            Booked: totals.converted ?? 0,
          }).map(([label, value]) => (
            <span key={label} className="rounded-full border border-[var(--zcanopy-border)] bg-gray-50 px-3 py-1 text-gray-600">
              {label} <span className="font-semibold text-gray-900">{value}</span>
            </span>
          ))}
        </div>

        {/* Root node */}
        <div className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white"
              style={{ backgroundColor: COLORS.primary }}
            >
              {customerName.charAt(0).toUpperCase() || "?"}
            </div>
            <div>
              <p className="text-sm font-semibold text-gray-900">{customerName || `Customer ${customerId}`}</p>
              <p className="font-mono text-xs text-gray-500">customer:{customerId}</p>
            </div>
          </div>

          {/* Device branches */}
          <div className="mt-4 space-y-2 border-l-2 border-dashed border-[var(--zcanopy-border)] pl-4">
            {devices.length === 0 && (
              <p className="text-sm text-gray-500">
                No devices linked yet — this account has no recorded browsing activity.
              </p>
            )}
            {devices.map((device) => {
              const stages = parseJsonObject<Record<string, number>>(device.stagesJson);
              const platforms = parseJsonArray<string>(device.pushPlatformsJson);
              const isOpen = openDevice === device.deviceId;
              return (
                <div key={device.deviceId} className="relative">
                  {/* connector into the branch */}
                  <span className="absolute -left-4 top-6 h-px w-4 border-t border-dashed border-[var(--zcanopy-border)]" />
                  <button
                    onClick={() => onToggleDevice(device.deviceId)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isOpen
                        ? "border-[var(--zcanopy-accent-gold)] bg-[#D1A054]/5"
                        : "border-[var(--zcanopy-border)] hover:bg-gray-50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Smartphone className="h-4 w-4 shrink-0 text-gray-400" />
                          <span className="truncate font-mono text-xs text-gray-700">{device.deviceId}</span>
                          {device.hasPush ? (
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-[#D1A054]/15 px-2 py-0.5 text-[11px] text-[#85621D]"
                              title={`${device.activePushTokens} active push token(s): ${platforms.join(", ") || "unknown platform"}`}
                            >
                              <Bell className="h-3 w-3" />
                              reachable
                            </span>
                          ) : (
                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500">no push</span>
                          )}
                          {device.convertedSessions > 0 && (
                            <span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-medium text-green-700">
                              booked {device.convertedSessions}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-500">
                          <span>{device.sessionCount} sessions</span>
                          <span>{device.searchCount} searches</span>
                          <span>{device.viewCount} views</span>
                          <span>{device.eventCount} events</span>
                          {device.templateKey && <span>persona: {device.templateKey}</span>}
                          <span>last seen {whenMissing(device.lastSeenAt)}</span>
                        </p>
                        {Object.keys(stages).length > 0 && (
                          <p className="mt-2 flex flex-wrap gap-1">
                            {Object.entries(stages).map(([stage, count]) => (
                              <span
                                key={stage}
                                className="rounded-full border border-[var(--zcanopy-border)] px-2 py-0.5 text-[11px] text-gray-600"
                              >
                                {STAGE_LABELS[stage] ?? stage} {count}
                              </span>
                            ))}
                          </p>
                        )}
                      </div>
                      <ChevronRight className={`h-4 w-4 shrink-0 text-gray-400 transition ${isOpen ? "rotate-90" : ""}`} />
                    </div>
                  </button>

                  {isOpen && (
                    <DeviceDrilldown
                      device={device}
                      data={data}
                      customerId={customerId}
                    />
                  )}
                </div>
              );
            })}
            {(data.unlinkedDeviceIds?.length ?? 0) > 0 && (
              <p className="text-xs text-gray-400">
                Push registrations with no linked activity: {data.unlinkedDeviceIds.join(", ")}
              </p>
            )}
          </div>
        </div>
      </Panel>

      <Panel
        title={openDevice ? `Timeline — device ${openDevice.slice(0, 14)}…` : "Timeline — all devices"}
        action={
          openDevice ? (
            <button onClick={() => onToggleDevice(openDevice)} className="text-sm text-gray-500 hover:text-gray-800">
              Clear filter
            </button>
          ) : null
        }
      >
        {timeline.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">
            No funnel events recorded yet. Events start accumulating once the app build with session tracking ships.
          </p>
        ) : (
          <ol className="space-y-1">
            {timeline.map((event) => (
              <li key={event.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50">
                <span className="w-24 shrink-0 text-xs text-gray-400">{new Date(event.createdAt).toLocaleString()}</span>
                <span className="inline-flex w-28 shrink-0 items-center gap-1.5 text-xs font-medium text-gray-700">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: COLORS.primary }} />
                  {STAGE_LABELS[event.stage] ?? event.stage}
                </span>
                <span className="truncate text-gray-600">
                  {event.propertyId ? (
                    <button
                      onClick={() => router.push(`/dashboard/properties/${encodeURIComponent(event.propertyId)}`)}
                      className="text-[var(--zcanopy-card-brown)] underline-offset-2 hover:underline"
                    >
                      {data.views.find((view) => view.propertyId === event.propertyId)?.title ?? event.propertyId}
                    </button>
                  ) : (
                    "—"
                  )}
                </span>
                {event.score > 0 && (
                  <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] tabular-nums text-gray-600">
                    {Math.round(event.score)}/100
                  </span>
                )}
                <span className="ml-auto shrink-0 font-mono text-[11px] text-gray-400">{event.deviceId.slice(0, 8)}</span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </>
  );
}

function DeviceDrilldown({
  device,
  data,
  customerId,
}: {
  device: NonNullable<ActivityGraph["devices"][number]>;
  data: ActivityGraph;
  customerId: string;
}) {
  const router = useRouter();
  const sessions = (data.sessions ?? []).filter((session) => session.deviceId === device.deviceId).slice(0, 6);
  const searches = (data.searches ?? []).filter((search) => search.deviceId === device.deviceId).slice(0, 6);
  const views = (data.views ?? []).filter((view) => view.deviceId === device.deviceId).slice(0, 6);

  return (
    <div className="mt-2 space-y-3 rounded-xl border border-[var(--zcanopy-border)] bg-gray-50/60 p-3">
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() =>
            router.push(
              `/dashboard/recommendation-lab?customerId=${encodeURIComponent(customerId)}&deviceId=${encodeURIComponent(
                device.deviceId,
              )}&personalize=1`,
            )
          }
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
          style={{ backgroundColor: COLORS.primary }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          Run recommendation simulator on this device
        </button>
        <button
          onClick={() => router.push(`/dashboard/broadcasts?customer=${encodeURIComponent(customerId)}`)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--zcanopy-border)] bg-white px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
        >
          <Bell className="h-3.5 w-3.5" />
          Notify this customer
        </button>
      </div>

      {sessions.length > 0 && (
        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-500">Sessions</p>
          <div className="space-y-1.5">
            {sessions.map((session) => {
              const intent = parseJsonObject<{ propertyType?: string; area?: string; maxPrice?: number; minPrice?: number }>(
                session.intentJson,
              );
              return (
                <div key={session.id} className="rounded-lg border border-[var(--zcanopy-border)] bg-white px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-gray-800">{STAGE_LABELS[session.stageReached] ?? session.stageReached}</span>
                    {session.converted && (
                      <span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] text-green-700">booked</span>
                    )}
                    <span className="text-gray-400">{new Date(session.lastSeenAt).toLocaleString()}</span>
                    <span className="ml-auto text-gray-500">
                      {session.searchCount}s · {session.clickCount}c · {session.viewCount}v · {session.contactCount}contact
                    </span>
                  </div>
                  {(intent.propertyType || intent.area) && (
                    <p className="mt-1 text-gray-500">
                      wanted {intent.propertyType || "any category"}
                      {intent.area ? ` near ${intent.area}` : ""} at {priceBand(intent.minPrice ?? 0, intent.maxPrice ?? 0)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {searches.length > 0 && (
        <div>
          <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            <SearchIcon className="h-3 w-3" /> Searches
          </p>
          <div className="space-y-1.5">
            {searches.map((search) => (
              <div key={search.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--zcanopy-border)] bg-white px-3 py-2 text-xs">
                <span className="font-medium text-gray-800">{search.propertyType || search.query || "any"}</span>
                <span className="text-gray-500">{search.subCounty || search.location || search.district || "anywhere"}</span>
                <span className="text-gray-400">{priceBand(search.minPrice, search.maxPrice)}</span>
                <span className="ml-auto text-gray-500">{search.resultCount} results</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] ${
                    search.bestScore >= 65 ? "bg-green-50 text-green-700" : search.bestScore > 0 ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"
                  }`}
                  title="Best recommendation score among the results this search returned"
                >
                  best {Math.round(search.bestScore)}
                </span>
                {search.gapSeverity && (
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] text-red-700">{search.gapSeverity} gap</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {views.length > 0 && (
        <div>
          <p className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            <HomeIcon className="h-3 w-3" /> Properties opened
          </p>
          <div className="space-y-1.5">
            {views.map((view) => (
              <button
                key={view.id}
                onClick={() => router.push(`/dashboard/properties/${encodeURIComponent(view.propertyId)}`)}
                className="flex w-full items-center gap-2 rounded-lg border border-[var(--zcanopy-border)] bg-white px-3 py-2 text-left text-xs hover:bg-gray-50"
              >
                <span className="truncate font-medium text-gray-800">{view.title || view.propertyId}</span>
                <span className="text-gray-500">{view.location}</span>
                <span className="ml-auto shrink-0 text-gray-400">{view.source}</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-400" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

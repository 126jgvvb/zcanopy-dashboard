"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import {
  LayoutGrid,
  Briefcase,
  Home,
  ArrowLeftRight,
  Percent,
  Wallet,
  FileText,
  Mail,
  Megaphone,
  UserCog,
  Gauge,
  PanelBottomOpen,
  Search,
  Sparkles,
  Activity,
  MessageSquare,
  History,
  Users,
  Tag,
  ScrollText,
  X,
} from "lucide-react";
import { COLORS, can, type AdminCapability } from "@/lib/theme";

interface NavItem {
  href: string;
  label: string;
  capability?: AdminCapability;
  icon: React.ReactNode;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Core",
    items: [
      { href: "/dashboard", label: "Overview", capability: "view_dashboard", icon: <LayoutGrid className="h-4 w-4" /> },
      { href: "/dashboard/brokers", label: "Brokers", capability: "manage_brokers", icon: <Briefcase className="h-4 w-4" /> },
      { href: "/dashboard/landlord-verifications", label: "Landlord Verifications", capability: "manage_brokers", icon: <ScrollText className="h-4 w-4" /> },
      { href: "/dashboard/customers", label: "Customers", capability: "manage_customers", icon: <Users className="h-4 w-4" /> },
    ],
  },
  {
    title: "Finance",
    items: [
      { href: "/dashboard/transactions", label: "Transactions", capability: "manage_finances", icon: <ArrowLeftRight className="h-4 w-4" /> },
      { href: "/dashboard/commissions", label: "Commissions", capability: "manage_finances", icon: <Percent className="h-4 w-4" /> },
      { href: "/dashboard/tiers", label: "Tiers", capability: "manage_finances", icon: <Tag className="h-4 w-4" /> },
      { href: "/dashboard/wallet", label: "Wallet", capability: "manage_finances", icon: <Wallet className="h-4 w-4" /> },
      { href: "/dashboard/invoices", label: "Invoices", capability: "manage_finances", icon: <FileText className="h-4 w-4" /> },
    ],
  },
  {
    title: "Engagement",
    items: [
      { href: "/dashboard/properties", label: "Properties", capability: "manage_brokers", icon: <Home className="h-4 w-4" /> },
      { href: "/dashboard/messages", label: "Messages", capability: "manage_messages", icon: <Mail className="h-4 w-4" /> },
      { href: "/dashboard/broadcasts", label: "Broadcasts", capability: "manage_messages", icon: <Megaphone className="h-4 w-4" /> },
      { href: "/dashboard/comments", label: "Reviews", capability: "view_dashboard", icon: <MessageSquare className="h-4 w-4" /> },
      { href: "/dashboard/searches", label: "Searches", capability: "view_dashboard", icon: <History className="h-4 w-4" /> },
      { href: "/dashboard/recommendations", label: "Recommendations", capability: "manage_recommendations", icon: <Sparkles className="h-4 w-4" /> },
    ],
  },
  {
    title: "System / AI",
    items: [
      { href: "/dashboard/admins", label: "Admins", capability: "manage_admins", icon: <UserCog className="h-4 w-4" /> },
      { href: "/dashboard/sessions", label: "Sessions", capability: "view_sessions", icon: <Gauge className="h-4 w-4" /> },
      { href: "/dashboard/logs", label: "System Logs", capability: "view_logs", icon: <PanelBottomOpen className="h-4 w-4" /> },
      { href: "/dashboard/recommendation-lab", label: "Recommendation Lab", capability: "manage_recommendations", icon: <Gauge className="h-4 w-4" /> },
      { href: "/dashboard/recommendation-activity", label: "Recommendation Activity", capability: "manage_recommendations", icon: <Activity className="h-4 w-4" /> },
    ],
  },
];

export default function Sidebar({
  admin,
  open = false,
  onClose,
}: {
  admin: { username: string; role: string };
  open?: boolean;
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { logout } = useAuth();

  const visibleSections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.capability || can(admin.role, item.capability)),
  })).filter((section) => section.items.length > 0);

  return (
    <>
      {open && onClose && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        className={`flex w-64 flex-col border-r border-[var(--zcanopy-border-strong)] bg-[var(--zcanopy-surface-elevated)] text-[var(--zcanopy-card-brown)] shadow-[var(--zcanopy-shadow-md)] transition-transform duration-300 ease-out md:translate-x-0 md:static md:inset-auto ${open ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-50`}
      >
        <div className="flex items-center justify-between px-6 py-7 border-b border-[var(--zcanopy-border-strong)]">
          <div className="flex items-center gap-3">
            <Image
              src="/logo.svg"
              alt="ZCanopy"
              className="h-10 w-10 object-contain"
              width={40}
              height={40}
              style={{ mixBlendMode: 'multiply' }}
            />
            <div>
              <span className="text-lg font-semibold tracking-tight">ZCanopy</span>
              <span className="block text-[10px] uppercase tracking-[0.18em] text-[var(--zcanopy-muted)]">Admin Console</span>
            </div>
          </div>
          {onClose && (
            <button
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--zcanopy-muted)] hover:bg-[var(--zcanopy-surface-hover)] hover:text-[var(--zcanopy-card-brown)]"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-0.5 px-3 py-4 overflow-y-auto">
          {visibleSections.map((section, sectionIndex) => (
            <div key={section.title} className={sectionIndex > 0 ? "mt-6 pt-6 border-t border-[var(--zcanopy-border)]" : ""}>
              <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--zcanopy-muted-strong)]">
                {section.title}
              </p>
              {section.items.map((item) => {
                const active =
                  pathname === item.href ||
                  (item.href !== "/dashboard" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zcanopy-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--zcanopy-surface-elevated)] ${
                      active
                        ? "bg-[var(--zcanopy-accent-gold-subtle)] font-semibold text-[var(--zcanopy-accent-gold)] shadow-sm"
                        : "text-[var(--zcanopy-muted-strong)] hover:bg-[var(--zcanopy-surface-hover)] hover:text-[var(--zcanopy-card-brown)]"
                    }`}
                  >
                    {item.icon}
                    {item.label}
                    {item.capability === "manage_messages" && (
                      <span className="ml-auto flex h-2 w-2 rounded-full bg-green-400 ring-2 ring-[var(--zcanopy-surface-elevated)]" />
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--zcanopy-border)] p-3 space-y-2">
          <div className="rounded-xl bg-[var(--zcanopy-surface)] p-3 ring-1 ring-[var(--zcanopy-border)]">
            <p className="text-sm font-semibold tracking-tight text-[var(--zcanopy-card-brown)]">{admin.username}</p>
            <p className="text-xs capitalize text-[var(--zcanopy-muted)]">{admin.role.replace("_", " ")}</p>
          </div>
          <button
            onClick={() => {
              logout();
              router.replace("/login");
            }}
            className="w-full rounded-xl px-3 py-2.5 text-left text-sm text-[var(--zcanopy-muted-strong)] hover:bg-[var(--zcanopy-surface-hover)] hover:text-[var(--zcanopy-card-brown)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--zcanopy-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--zcanopy-surface-elevated)]"
          >
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}

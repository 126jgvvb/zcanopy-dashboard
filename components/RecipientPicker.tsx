"use client";

import { useState, useEffect, useRef } from "react";

export interface RecipientOption {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  type: "broker" | "customer";
}

interface RecipientPickerProps {
  recipientType: "broker" | "customer";
  value: string;
  onChange: (value: string, option: RecipientOption | null) => void;
  options: RecipientOption[];
  loading: boolean;
}

export function RecipientPicker({ recipientType, value, onChange, options, loading }: RecipientPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selected = options.find((o) => o.id === value) ?? null;

  const filtered = options.filter((o) =>
    o.name.toLowerCase().includes(search.toLowerCase()) ||
    (o.email && o.email.toLowerCase().includes(search.toLowerCase())) ||
    (o.phone && o.phone.includes(search))
  );

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="hover-gold w-full rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-input-bg)] px-3 py-2 text-left text-sm outline-none focus:border-[var(--zcanopy-primary)] text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
      >
        {selected ? (
          <span>
            <span className="font-medium">{selected.name}</span>
            <span className="ml-2 text-xs text-[var(--zcanopy-muted)]">
              ({selected.email || selected.phone || "—"})
            </span>
          </span>
        ) : (
          <span className="text-[var(--zcanopy-muted)]">
            {recipientType === "broker" ? "Select a broker..." : "Select a customer..."}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] shadow-[var(--zcanopy-shadow-md)]">
          <input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${recipientType}...`}
            className="w-full rounded-t-xl border-b border-[var(--zcanopy-border)] px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-primary)] bg-[var(--zcanopy-input-bg)] text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
          />
          <div className="max-h-48 overflow-y-auto">
            {loading ? (
              <div className="px-3 py-4 text-center text-xs text-[var(--zcanopy-muted)]">Loading...</div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-[var(--zcanopy-muted)]">No results found.</div>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id, opt);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm transition-colors hover:bg-white/[0.02]"
                >
                  <div>
                    <p className="font-medium text-[var(--zcanopy-card-brown)]">{opt.name}</p>
                    <p className="text-xs text-[var(--zcanopy-muted)]">{opt.email || opt.phone || "—"}</p>
                  </div>
                  <span className="rounded-full bg-[var(--zcanopy-surface-hover)] px-2 py-0.5 text-xs capitalize text-[var(--zcanopy-muted)]">
                    {opt.type}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

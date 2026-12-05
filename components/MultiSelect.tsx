"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, X } from "lucide-react";

export interface MultiSelectGroup {
  label: string;
  options: readonly string[];
}

interface MultiSelectProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: readonly string[];
  groups?: MultiSelectGroup[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
}

export function MultiSelect({
  value,
  onChange,
  options,
  groups,
  placeholder = "Select options...",
  searchPlaceholder = "Search...",
  emptyLabel = "No results found.",
  disabled = false,
}: MultiSelectProps) {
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

  useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const allOptions = useMemo<string[]>(
    () => (groups && groups.length ? groups.flatMap((group) => [...group.options]) : [...options]),
    [groups, options],
  );

  const visibleGroups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const source: MultiSelectGroup[] = groups && groups.length ? groups : [{ label: "", options }];
    return source
      .map((group) => ({
        label: group.label,
        options: needle ? group.options.filter((opt) => opt.toLowerCase().includes(needle)) : [...group.options],
      }))
      .filter((group) => group.options.length > 0);
  }, [groups, options, search]);

  const selectedCount = value.filter((item) => allOptions.includes(item)).length;

  const toggle = (option: string) => {
    if (value.includes(option)) {
      onChange(value.filter((item) => item !== option));
    } else {
      onChange([...value, option]);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(!open)}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--zcanopy-border)] bg-white px-3 py-2 text-left text-sm outline-none focus:border-[var(--zcanopy-primary)] ${
          disabled ? "cursor-not-allowed opacity-60" : ""
        }`}
      >
        {value.length === 0 ? (
          <span className="text-gray-400">{placeholder}</span>
        ) : (
          <span className="flex flex-wrap items-center gap-1">
            {value.slice(0, 4).map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1 rounded-full bg-[var(--zcanopy-primary)]/10 px-2 py-0.5 text-xs text-gray-700"
              >
                {item}
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label={`Remove ${item}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    onChange(value.filter((entry) => entry !== item));
                  }}
                  className="cursor-pointer text-gray-400 hover:text-red-500"
                >
                  <X className="h-3 w-3" />
                </span>
              </span>
            ))}
            {value.length > 4 && <span className="text-xs text-gray-500">+{value.length - 4} more</span>}
          </span>
        )}
        <ChevronDown className="h-4 w-4 shrink-0 text-gray-400" />
      </button>

      {open && !disabled && (
        <div className="absolute z-50 mt-1 w-full rounded-xl border border-gray-200 bg-white shadow-lg">
          <input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full rounded-t-xl border-b border-gray-100 px-3 py-2 text-sm outline-none focus:border-[var(--zcanopy-primary)]"
          />
          <div className="flex items-center justify-between border-b border-gray-100 px-3 py-1.5 text-xs">
            <span className="text-gray-400">
              {selectedCount} of {allOptions.length} selected
            </span>
            <div className="flex gap-3">
              <button type="button" onClick={() => onChange(allOptions)} className="text-gray-600 hover:text-[var(--zcanopy-primary)]">
                Select all
              </button>
              <button type="button" onClick={() => onChange([])} className="text-gray-600 hover:text-red-500">
                Clear
              </button>
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {visibleGroups.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-gray-400">{emptyLabel}</div>
            ) : (
              visibleGroups.map((group) => (
                <div key={group.label || "options"}>
                  {group.label && (
                    <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                      {group.label}
                    </p>
                  )}
                  {group.options.map((option) => {
                    const checked = value.includes(option);
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => toggle(option)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-[#D1A054]/5"
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                            checked ? "border-[var(--zcanopy-primary)] bg-[var(--zcanopy-primary)] text-white" : "border-gray-300"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                        <span className={checked ? "font-medium text-gray-900" : "text-gray-700"}>{option}</span>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

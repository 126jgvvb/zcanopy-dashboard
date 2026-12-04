"use client";

import { useState, useMemo } from "react";
import { useAdminData, Panel, LoadingState, ErrorState } from "@/components/ui";
import { adminApi } from "@/lib/api";
import { Search, Star } from "lucide-react";

const RATINGS = ["all", "5", "4", "3", "2", "1"] as const;

export default function CommentsPage() {
  const [search, setSearch] = useState("");
  const [rating, setRating] = useState<(typeof RATINGS)[number]>("all");

  const comments = useAdminData(
    (token) => adminApi.comments(token, 1, 50),
    [],
  );

  const properties = useAdminData(
    (token) => adminApi.properties(token, 1, 100),
    [],
  );

  // Build a map of propertyId -> property for quick lookup
  const propertyMap = useMemo(() => {
    const map = new Map();
    (properties.data?.properties ?? []).forEach((p: any) => {
      map.set(p.id, {
        id: p.id,
        title: p.title,
        imageUrl: p.imageUrl?.[0] || null,
        location: p.location,
      });
    });
    return map;
  }, [properties.data?.properties]);

  const items = (comments.data?.comments ?? []).map((c: any) => {
    const prop = propertyMap.get(c.propertyId);
    return {
      id: c.id,
      comment: c.comment,
      customerName: c.customerName,
      propertyId: c.propertyId,
      propertyTitle: prop?.title || c.propertyTitle,
      propertyImage: prop?.imageUrl,
      propertyLocation: prop?.location,
      rating: c.rating,
      createdAt: c.createdAt,
    };
  });

  const filtered = items.filter((c: typeof items[0]) => {
    if (rating !== "all" && String(c.rating ?? "") !== rating) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return (
      c.comment.toLowerCase().includes(query) ||
      (c.customerName || "").toLowerCase().includes(query) ||
      (c.propertyTitle || "").toLowerCase().includes(query)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-[var(--zcanopy-card-brown)]">
          Property Reviews & Comments
        </h2>
        <div className="flex gap-2">
          {RATINGS.map((r) => (
            <button
              key={r}
              onClick={() => setRating(r)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize transition-all ${
                rating === r
                  ? "text-white shadow-md"
                  : "bg-[var(--zcanopy-surface)] text-[var(--zcanopy-card-brown)] hover:bg-[var(--zcanopy-surface-hover)] border border-[var(--zcanopy-border)]"
              }`}
              style={rating === r ? { backgroundColor: "var(--zcanopy-primary)" } : {}}
            >
              {r === "all" ? "All" : (
                <>
                  <Star className="h-4 w-4 inline mr-1" /> {r}
                </>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] px-3 py-2">
        <Search className="h-4 w-4 text-[var(--zcanopy-muted)]" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search comments, customers, or properties..."
          className="w-full bg-transparent text-sm outline-none text-[var(--zcanopy-card-brown)] placeholder-[var(--zcanopy-muted)]"
        />
      </div>

      <Panel title={`All Reviews (${filtered.length})`}>
        {comments.loading || properties.loading ? (
          <LoadingState label="Loading reviews" />
        ) : comments.error ? (
          <ErrorState message={comments.error} />
        ) : filtered.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--zcanopy-muted)]">No reviews found.</p>
        ) : (
          <div className="space-y-4">
            {filtered.map((c: typeof filtered[0]) => (
              <div
                key={c.id}
                className="rounded-xl border border-[var(--zcanopy-border)] bg-[var(--zcanopy-surface)] p-4 shadow-[var(--zcanopy-shadow-sm)]"
              >
                <div className="flex gap-4">
                  {c.propertyImage ? (
                    <div className="flex-shrink-0 w-24 h-24 rounded-lg overflow-hidden bg-[var(--zcanopy-surface-elevated)] border border-[var(--zcanopy-border)]">
                      <img
                        src={c.propertyImage}
                        alt={c.propertyTitle || "Property"}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex-shrink-0 w-24 h-24 rounded-lg bg-[var(--zcanopy-surface-elevated)] border border-[var(--zcanopy-border)] flex items-center justify-center">
                      <span className="text-[var(--zcanopy-muted)] text-xs">No image</span>
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-[var(--zcanopy-card-brown)]">
                          {c.customerName || "Anonymous"}
                        </p>
                        <p className="text-xs text-[var(--zcanopy-muted)]">
                          {c.propertyTitle ? `Property: ${c.propertyTitle}` : c.propertyId ? `Property ID: ${c.propertyId}` : "Unknown property"}
                          {c.propertyLocation && ` · ${c.propertyLocation}`}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-[var(--zcanopy-muted)]">Rating</p>
                        <p className="text-sm font-semibold text-[var(--zcanopy-accent-gold)]">
                          {c.rating ?? 0} / 5
                        </p>
                      </div>
                    </div>
                    <p className="mt-2 text-sm text-[var(--zcanopy-card-brown)]">{c.comment}</p>
                    <p className="mt-2 text-[10px] text-[var(--zcanopy-muted)]">
                      {c.createdAt ? new Date(c.createdAt).toLocaleString() : ""}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}

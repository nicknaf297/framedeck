"use client";

import { useMemo, useState } from "react";
import type { Inspiration } from "@/types/database";

interface VaultTabProps {
  inspirations: Inspiration[];
  loading: boolean;
  onSelectInspiration: (item: Inspiration) => void;
}

export default function VaultTab({
  inspirations,
  loading,
  onSelectInspiration,
}: VaultTabProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredInspirations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return inspirations;

    return inspirations.filter((item) => {
      const allTags = [...item.ai_tags, ...item.custom_tags];
      const inTags = allTags.some((t) => t.includes(q));
      const inNote = item.setup_note?.toLowerCase().includes(q);
      return inTags || inNote;
    });
  }, [inspirations, searchQuery]);

  return (
    <main className="max-w-5xl mx-auto px-4 pt-5 space-y-5">
      <input
        type="search"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Search tags or camera setup (e.g. graduation, slow shutter)..."
        className="w-full border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:outline-none"
      />

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {[...Array(6)].map((_, idx) => (
            <div
              key={idx}
              className="aspect-[3/4] border border-zinc-200 bg-zinc-100 animate-pulse"
            />
          ))}
        </div>
      ) : filteredInspirations.length === 0 ? (
        <div className="border border-zinc-300 bg-white text-center py-20 px-4">
          <p className="text-zinc-600 text-sm">
            {inspirations.length === 0
              ? "Your vault is empty. Tap '+ Add Pose' to upload your first reference."
              : "No inspirations match your search."}
          </p>
        </div>
      ) : (
        <div className="columns-2 sm:columns-3 md:columns-4 gap-3.5 space-y-3.5">
          {filteredInspirations.map((item) => {
            const label =
              item.setup_note ||
              [...item.custom_tags, ...item.ai_tags].join(", ") ||
              "Pose inspiration";

            return (
              <article
                key={item.id}
                onClick={() => onSelectInspiration(item)}
                className="break-inside-avoid cursor-pointer group border border-zinc-200 bg-white hover:border-zinc-950 transition"
              >
                <img
                  src={item.image_url}
                  alt={label}
                  className="w-full h-auto object-cover"
                  loading="lazy"
                />

                {item.setup_note && (
                  <div className="p-3 border-t border-zinc-100">
                    <p className="text-xs text-zinc-800 line-clamp-2 leading-relaxed">
                      {item.setup_note}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
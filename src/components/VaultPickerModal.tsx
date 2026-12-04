"use client";

import { useMemo, useState } from "react";
import type { Inspiration } from "@/types/database";

interface VaultPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  vaultItems: Inspiration[];
  attachedInspirationIds: Set<string>;
  addingId: string | null;
  onAddInspiration: (inspiration: Inspiration) => Promise<void>;
}

export default function VaultPickerModal({
  isOpen,
  onClose,
  vaultItems,
  attachedInspirationIds,
  addingId,
  onAddInspiration,
}: VaultPickerModalProps) {
  const [vaultSearch, setVaultSearch] = useState("");

  const filteredVault = useMemo(() => {
    const q = vaultSearch.trim().toLowerCase();
    if (!q) return vaultItems;

    return vaultItems.filter((item) => {
      const tags = [...item.ai_tags, ...item.custom_tags];
      const tagMatch = tags.some((t) => t.includes(q));
      const noteMatch = item.setup_note?.toLowerCase().includes(q);
      return tagMatch || noteMatch;
    });
  }, [vaultItems, vaultSearch]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col border border-zinc-950 bg-white overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-zinc-200 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-block w-2 h-2 bg-yellow-400 border border-zinc-950" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-950">
                Add Poses From Vault
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="border border-zinc-950 bg-zinc-950 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white hover:bg-yellow-400 hover:text-zinc-950 transition"
            >
              Done
            </button>
          </div>

          <input
            type="search"
            value={vaultSearch}
            onChange={(e) => setVaultSearch(e.target.value)}
            placeholder="Filter vault by tag or setup note..."
            className="w-full border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-zinc-950 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="p-4 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-3 bg-zinc-50">
          {filteredVault.length === 0 ? (
            <p className="col-span-full py-10 text-center text-xs text-zinc-500">
              No vault references match your search.
            </p>
          ) : (
            filteredVault.map((item) => {
              const alreadyAdded = attachedInspirationIds.has(item.id);
              const tags = [...item.custom_tags, ...item.ai_tags].slice(0, 3);

              return (
                <div
                  key={item.id}
                  className="border border-zinc-300 bg-white overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="w-full h-36 border-b border-zinc-100 bg-zinc-100 flex items-center justify-center p-1">
                      <img
                        src={item.image_url}
                        alt={tags.join(", ") || "Vault pose"}
                        className="max-w-full max-h-full object-contain"
                        loading="lazy"
                      />
                    </div>
                    <div className="p-2.5 space-y-1">
                      {item.setup_note && (
                        <p className="text-[11px] text-zinc-800 line-clamp-2">
                          {item.setup_note}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-1">
                        {tags.map((t) => (
                          <span
                            key={t}
                            className="text-[10px] font-medium text-zinc-500"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 pt-0">
                    <button
                      type="button"
                      disabled={alreadyAdded || addingId === item.id}
                      onClick={() => onAddInspiration(item)}
                      className={`w-full border py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                        alreadyAdded
                          ? "border-red-600 bg-red-50 text-red-700 cursor-default"
                          : "border-zinc-950 bg-yellow-400 text-zinc-950 hover:bg-yellow-300"
                      }`}
                    >
                      {alreadyAdded
                        ? "In Checklist"
                        : addingId === item.id
                        ? "Adding..."
                        : "+ Add Shot"}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}